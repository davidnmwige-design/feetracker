import { describe, it, expect } from 'vitest'
import * as XLSX from 'xlsx'

// Schools upload spreadsheets (student rosters, bank statements), so SheetJS
// reads untrusted files on the server. These tests pin the two things the
// app relies on: the version is one without the 2023 advisories, and a
// roster reads back the way the upload routes expect.

// The read options every upload route passes.
const READ_OPTIONS = { cellFormula: false, cellHTML: false } as const

function workbookBuffer(rows: unknown[][]): Buffer {
  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), 'Sheet1')
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer
}

function versionAtLeast(version: string, floor: string): boolean {
  const a = version.split('.').map(Number)
  const b = floor.split('.').map(Number)
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]
  return true
}

describe('reading uploaded spreadsheets', () => {
  it('does not run a SheetJS version with the prototype pollution or ReDoS advisories', () => {
    // Prototype pollution is fixed from 0.19.3, the ReDoS from 0.20.2.
    expect(versionAtLeast(XLSX.version, '0.20.2')).toBe(true)
  })

  it('reads a student roster into one object per row, keyed by the header', () => {
    const buffer = workbookBuffer([
      ['Name', 'Adm No', 'Class', 'Parent Phone', 'Fee Required'],
      ['Wanjiru Kamau', 'ADM101', 'Grade 4', '0722111222', 15000],
      ['Otieno Ochieng', 'ADM102', 'Grade 5', '0733444555', 18000],
    ])
    const book = XLSX.read(buffer, { type: 'buffer', ...READ_OPTIONS })
    const rows = XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]]) as Record<string, unknown>[]
    expect(rows).toEqual([
      { Name: 'Wanjiru Kamau', 'Adm No': 'ADM101', Class: 'Grade 4', 'Parent Phone': '0722111222', 'Fee Required': 15000 },
      { Name: 'Otieno Ochieng', 'Adm No': 'ADM102', Class: 'Grade 5', 'Parent Phone': '0733444555', 'Fee Required': 18000 },
    ])
  })

  it('reads the same roster from an ArrayBuffer, as the roster upload route passes it', () => {
    const buffer = workbookBuffer([['Name', 'Adm No'], ['Wanjiru Kamau', 'ADM101']])
    const array = new Uint8Array(buffer).buffer
    const book = XLSX.read(array, { type: 'array', ...READ_OPTIONS })
    expect(XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]])).toEqual([{ Name: 'Wanjiru Kamau', 'Adm No': 'ADM101' }])
  })

  it('does not let a header named __proto__ change every object in the server', () => {
    const buffer = workbookBuffer([['__proto__', 'constructor'], ['polluted', 'polluted']])
    const book = XLSX.read(buffer, { type: 'buffer', ...READ_OPTIONS })
    XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]])
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    expect(Object.prototype).not.toHaveProperty('0')
  })

  it('does not evaluate formulas in an uploaded file', () => {
    const sheet = XLSX.utils.aoa_to_sheet([['Amount'], [1]])
    sheet.A2 = { t: 'n', v: 1, f: 'HYPERLINK("https://example.invalid","x")' }
    const book = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(book, sheet, 'Sheet1')
    const buffer = XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer
    const read = XLSX.read(buffer, { type: 'buffer', ...READ_OPTIONS })
    expect(read.Sheets[read.SheetNames[0]].A2.f).toBeUndefined()
  })
})

describe('the bank statement upload', () => {
  it('still opens an Excel statement through the parser\'s own import of SheetJS', async () => {
    const { parseStatement } = await import('@/lib/statementParser')
    const buffer = workbookBuffer([
      ['Date', 'Description', 'Credit'],
      ['01/12/2026', 'ADM101 school fees', 5000],
    ])
    const result = await parseStatement(buffer, 'xlsx', [])
    expect(result.totalRows).toBeGreaterThan(0)
  })
})
