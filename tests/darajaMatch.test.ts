import { describe, it, expect } from 'vitest'
import { matchDarajaPayment, normaliseAdmNo, phoneKey, type MatchCandidate } from '@/lib/darajaMatch'

const student = (id: number, admNo: string | null, parentPhone: string | null = null, parent2Phone: string | null = null): MatchCandidate => ({
  id,
  admNo,
  parentPhone,
  parent2Phone,
})

describe('matching an M-Pesa paybill payment to a student', () => {
  it('never credits a student with a blank admission number for someone else\'s payment', () => {
    const school = [student(1, ''), student(2, '   '), student(3, null), student(4, '500')]
    expect(matchDarajaPayment(school, '999', null).student).toBeNull()
    expect(matchDarajaPayment(school, 'JOHN KAMAU', null).student).toBeNull()
  })

  it('does not credit student 123 for a payment to admission 1234', () => {
    const school = [student(1, '123')]
    expect(matchDarajaPayment(school, '1234', null).student).toBeNull()
  })

  it('does not credit student 1234 for a payment to admission 123', () => {
    const school = [student(1, '1234')]
    expect(matchDarajaPayment(school, '123', null).student).toBeNull()
  })

  it('credits the student whose admission number is the whole reference', () => {
    const school = [student(1, '122'), student(2, '123')]
    expect(matchDarajaPayment(school, '123', null)).toEqual({ student: school[1], matchedBy: 'admission number' })
  })

  it('treats "adm 0123", "ADM-123" and "123" as the same admission number', () => {
    const school = [student(1, 'ADM123')]
    for (const ref of ['adm 0123', 'ADM-123', '123', ' 123 ']) {
      expect(matchDarajaPayment(school, ref, null).student).toBe(school[0])
    }
  })

  it('keeps admission numbers that differ only by a letter apart', () => {
    const school = [student(1, '12A'), student(2, '12B')]
    expect(matchDarajaPayment(school, '12B', null).student).toBe(school[1])
  })

  it('finds the admission number when a parent adds the child\'s name to the reference', () => {
    const school = [student(1, '123'), student(2, '456')]
    expect(matchDarajaPayment(school, '123 John', null)).toEqual({
      student: school[0],
      matchedBy: 'admission number in reference',
    })
  })

  it('leaves a reference naming two students\' numbers unmatched', () => {
    const school = [student(1, '123'), student(2, '456')]
    expect(matchDarajaPayment(school, '123 456', null).student).toBeNull()
  })

  it('leaves a payment unmatched when two students share the admission number', () => {
    const school = [student(1, '123'), student(2, 'ADM123')]
    expect(matchDarajaPayment(school, '123', null).student).toBeNull()
  })

  it('credits the only student whose parent paid from their own phone', () => {
    const school = [student(1, '1', '0722 111 222'), student(2, '2', '0733444555')]
    expect(matchDarajaPayment(school, 'school fees', '254733444555')).toEqual({
      student: school[1],
      matchedBy: 'parent phone',
    })
  })

  it('matches the second parent\'s phone too', () => {
    const school = [student(1, '1', null, '+254 711 222 333')]
    expect(matchDarajaPayment(school, '', '254711222333').student).toBe(school[0])
  })

  it('leaves a payment from a parent with two children at the school for the school to place', () => {
    const school = [student(1, '1', '0722111222'), student(2, '2', '0722111222')]
    expect(matchDarajaPayment(school, 'fees', '254722111222').student).toBeNull()
  })

  it('does not match a short stored phone against every payer ending in the same digits', () => {
    const school = [student(1, '1', '7')]
    expect(matchDarajaPayment(school, '', '254722111227').student).toBeNull()
  })

  it('never matches on a hashed MSISDN, whatever digits it holds', () => {
    const school = [student(1, '1', '0722111222')]
    const hashed = 'a1b2c3d4e5f6722111222b7c8d9e0f1a2b3c4d5e6f708192a3b4c5d6e7f8091a2'
    expect(matchDarajaPayment(school, '', hashed).student).toBeNull()
  })

  it('prefers the admission number over the phone', () => {
    const school = [student(1, '123', '0700000000'), student(2, '456', '0722111222')]
    expect(matchDarajaPayment(school, '123', '254722111222').student).toBe(school[0])
  })

  it('leaves an empty payment unmatched', () => {
    expect(matchDarajaPayment([student(1, '1', '0722111222')], null, null).student).toBeNull()
  })
})

describe('normalising what parents type', () => {
  it('turns a bare "ADM" or punctuation into nothing, never a match key', () => {
    expect(normaliseAdmNo('ADM')).toBe('')
    expect(normaliseAdmNo(' - ')).toBe('')
    expect(normaliseAdmNo(null)).toBe('')
  })

  it('keeps a lone zero as an admission number', () => {
    expect(normaliseAdmNo('000')).toBe('0')
  })

  it('reads a phone number only when it looks like one', () => {
    expect(phoneKey('+254 722-111-222')).toBe('722111222')
    expect(phoneKey('12345')).toBe('')
    expect(phoneKey('abc722111222')).toBe('')
  })
})
