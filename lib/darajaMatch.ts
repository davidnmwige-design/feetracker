/**
 * Decides which student an M-Pesa paybill payment belongs to.
 *
 * A wrong match is worse than no match: the money is credited to the wrong
 * child, the wrong parent is emailed a receipt, and the right family is
 * chased for fees they paid. So a payment is matched only when exactly one
 * student fits. Anything else is left unmatched for the school to place by
 * hand from the unmatched payments list.
 *
 * Pure: no database, no network. The confirmation route passes the school's
 * students in.
 */

export type MatchCandidate = {
  id: number
  admNo: string | null
  parentPhone: string | null
  parent2Phone: string | null
}

export type DarajaMatch<S extends MatchCandidate> =
  | { student: S; matchedBy: 'admission number' | 'admission number in reference' | 'parent phone' }
  | { student: null; matchedBy: null }

const NONE = { student: null, matchedBy: null } as const

/**
 * Admission numbers as parents type them: "adm 0123", "ADM-123" and "123"
 * are the same number. Letters other than a leading ADM are kept, so "12A"
 * and "12B" stay different.
 */
export function normaliseAdmNo(value: string | null | undefined): string {
  const compact = String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  const withoutPrefix = compact.replace(/^ADM/, '')
  // Leading zeros are dropped from all-digit numbers only: "0123" is "123".
  return /^[0-9]+$/.test(withoutPrefix) ? withoutPrefix.replace(/^0+(?=.)/, '') : withoutPrefix
}

/**
 * The last nine digits of a phone number, or '' when the value is not one.
 * Safaricom may send a hashed MSISDN instead of the number; a hash is not a
 * phone number, so it never matches, however many digits it happens to hold.
 */
export function phoneKey(value: string | null | undefined): string {
  const compact = String(value ?? '').replace(/[\s()-]/g, '')
  if (!/^\+?[0-9]{9,13}$/.test(compact)) return ''
  return compact.slice(-9)
}

/** The one student in the list, or null when there are none or several. */
function onlyOne<S extends MatchCandidate>(found: S[]): S | null {
  const unique = [...new Map(found.map((s) => [s.id, s])).values()]
  return unique.length === 1 ? unique[0] : null
}

export function matchDarajaPayment<S extends MatchCandidate>(
  students: S[],
  billRefNumber: string | null | undefined,
  msisdn: string | number | null | undefined,
): DarajaMatch<S> {
  // A student with no admission number can never be matched by one.
  const byAdmNo = students
    .map((s) => ({ s, key: normaliseAdmNo(s.admNo) }))
    .filter((x) => x.key !== '')

  // 1. The whole reference is an admission number.
  const ref = normaliseAdmNo(billRefNumber)
  if (ref) {
    const exact = onlyOne(byAdmNo.filter((x) => x.key === ref).map((x) => x.s))
    if (exact) return { student: exact, matchedBy: 'admission number' }

    // 2. One word of the reference is an admission number ("123 John"), and
    //    only one student's number appears among its words. Never a part of a
    //    word: "1234" must not credit student "123".
    const words = String(billRefNumber ?? '')
      .split(/[^A-Za-z0-9]+/)
      .map(normaliseAdmNo)
      .filter(Boolean)
    if (words.length > 1) {
      const inWords = onlyOne(byAdmNo.filter((x) => words.includes(x.key)).map((x) => x.s))
      if (inWords) return { student: inWords, matchedBy: 'admission number in reference' }
    }
  }

  // 3. The payer's phone is a parent's phone, for exactly one student. A
  //    parent with two children at the school is left for the school to place.
  const payer = phoneKey(msisdn == null ? '' : String(msisdn))
  if (payer) {
    const byPhone = onlyOne(
      students.filter((s) => phoneKey(s.parentPhone) === payer || phoneKey(s.parent2Phone) === payer),
    )
    if (byPhone) return { student: byPhone, matchedBy: 'parent phone' }
  }

  return NONE
}
