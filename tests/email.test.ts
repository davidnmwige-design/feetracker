import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import nodemailer from 'nodemailer'
import { sendEmail } from '@/lib/email'

// The real nodemailer composes the message; only the network is replaced, by
// its own stream transport, so these tests read exactly what Gmail would get.
type Captured = { envelope: { from: string; to: string[] }; raw: string }

function captureTransport(sent: Captured[]) {
  const real = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'unix' })
  return {
    verify: async () => true,
    sendMail: async (opts: Parameters<typeof real.sendMail>[0]) => {
      const info = await real.sendMail(opts)
      sent.push({ envelope: info.envelope as Captured['envelope'], raw: String(info.message) })
      return info
    },
  }
}

describe('sendEmail on nodemailer 11', () => {
  const sent: Captured[] = []

  beforeEach(() => {
    sent.length = 0
    vi.stubEnv('EMAIL_USER', 'receipts@elimupay.test')
    vi.stubEnv('EMAIL_PASS', 'not-a-real-password')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the test double only has the two methods sendEmail calls
    vi.spyOn(nodemailer, 'createTransport').mockReturnValue(captureTransport(sent) as any)
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('sends from the school name and the configured address, to the parent', async () => {
    await sendEmail({ to: 'parent@example.com', subject: 'Payment received', html: '<p>Thanks</p>', fromName: 'Green Hills Academy' })
    expect(sent).toHaveLength(1)
    expect(sent[0].envelope).toEqual({ from: 'receipts@elimupay.test', to: ['parent@example.com'] })
    expect(sent[0].raw).toMatch(/^From: Green Hills Academy <receipts@elimupay\.test>$/m)
    expect(sent[0].raw).toMatch(/^Subject: Payment received$/m)
  })

  it('keeps a quote mark in a school name inside the display name', async () => {
    await sendEmail({ to: 'parent@example.com', subject: 'Receipt', html: '<p>x</p>', fromName: 'St. Mary\'s "Kilimani" School' })
    expect(sent[0].envelope.from).toBe('receipts@elimupay.test')
    expect(sent[0].raw).toMatch(/^From: "St\. Mary's \\"Kilimani\\" School" <receipts@elimupay\.test>$/m)
  })

  it('attaches the PDF receipt', async () => {
    const pdf = Buffer.from('%PDF-1.4 test').toString('base64')
    await sendEmail({ to: 'parent@example.com', subject: 'Receipt', html: '<p>x</p>', pdfBase64: pdf, pdfFilename: 'receipt.pdf' })
    expect(sent[0].raw).toMatch(/Content-Type: application\/pdf; name=receipt\.pdf/)
    expect(sent[0].raw).toContain(pdf)
  })

  it('fails, rather than sending, when the parent address is not an address', async () => {
    await expect(
      sendEmail({ to: 'parent at example dot com', subject: 'Receipt', html: '<p>x</p>' }),
    ).rejects.toThrow(/Email send failed/)
    expect(sent).toHaveLength(0)
  })
})
