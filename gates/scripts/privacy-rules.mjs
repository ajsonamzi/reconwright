// The rules behind the privacy scan (docs/specs/SPEC-0001-privacy-scan.md). No input or
// output here, so gates/scripts/privacy-rules.test.mjs can test them directly.

/** @typedef {"sa-id" | "card"} Kind */

const HASH_LENGTHS = new Set([32, 40, 64, 96, 128]);

// Ways people group the digits. Unbroken runs are matched separately.
const GROUPINGS = [
  [4, 4, 4, 4],
  [4, 4, 4, 4, 3],
  [4, 6, 5],
  [4, 6, 4],
  [6, 4, 3],
  [6, 4, 2, 1],
  [6, 4, 1, 2],
  [2, 2, 2, 4, 3],
];

// Every pattern sits in a lookahead, so overlapping candidates are all tried: in
// "2026 1234 1234 1234 1234" the value starts at the second group, not the first.
const PATTERNS = [
  /(?<!\d)(?=(\d{12,19})(?!\d))/g,
  ...GROUPINGS.map(([first, ...rest]) => {
    const tail = rest.map((n, i) => (i === 0 ? `([ \\u00a0._-])\\d{${n}}` : `\\2\\d{${n}}`));
    return new RegExp(`(?<!\\d)(?=(\\d{${first}}${tail.join("")})(?!\\d))`, "g");
  }),
];

const CARD_SCHEMES = [
  /^4(?:\d{12}|\d{15}|\d{18})$/, // Visa
  /^5[1-5]\d{14}$/, // Mastercard
  /^2(?:22[1-9]|2[3-9]\d|[3-6]\d\d|7[01]\d|720)\d{12}$/, // Mastercard, 2-series
  /^3[47]\d{13}$/, // American Express
  /^3(?:0[0-5]|[689]\d)\d{11}$/, // Diners Club
  /^35(?:2[89]|[3-8]\d)\d{12}$/, // JCB
  /^(?:5[06-9]|6\d)\d{10,17}$/, // Maestro, Discover, UnionPay
];

/** @param {string} digits */
export function luhnValid(digits) {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let n = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return sum % 10 === 0;
}

/** @param {string} yymmdd */
function possibleBirthDate(yymmdd) {
  const month = Number(yymmdd.slice(2, 4));
  const day = Number(yymmdd.slice(4, 6));
  if (month < 1 || month > 12 || day < 1) return false;
  // Year 2000 + YY decides 29 February. 1900 wasn't a leap year, but 2000 was, so this
  // accepts every date that is possible in either century.
  const year = 2000 + Number(yymmdd.slice(0, 2));
  return day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * What a string of digits could be.
 * @param {string} digits
 * @returns {Kind | null}
 */
export function classify(digits) {
  if (!/^\d{12,19}$/.test(digits) || !luhnValid(digits)) return null;
  if (digits.length === 13 && possibleBirthDate(digits.slice(0, 6))) return "sa-id";
  return CARD_SCHEMES.some((scheme) => scheme.test(digits)) ? "card" : null;
}

/** True if the digits at this position sit inside a commit or content hash. */
function insideHash(line, start, length) {
  let from = start;
  let to = start + length;
  while (from > 0 && /[0-9a-f]/i.test(line[from - 1])) from--;
  while (to < line.length && /[0-9a-f]/i.test(line[to])) to++;
  return HASH_LENGTHS.has(to - from) && /[a-f]/i.test(line.slice(from, to));
}

/**
 * Finds every possible ID or card number in a text.
 * @param {string} text
 * @returns {{ digits: string, kind: Kind, line: number }[]}
 */
export function findPersonalNumbers(text) {
  const found = [];
  text.split("\n").forEach((line, i) => {
    for (const pattern of PATTERNS) {
      for (const match of line.matchAll(pattern)) {
        const digits = match[1].replace(/\D/g, "");
        const kind = classify(digits);
        if (kind && !insideHash(line, match.index, match[1].length)) {
          found.push({ digits, kind, line: i + 1 });
        }
      }
    }
  });
  return found;
}

/**
 * Problems with the allowlist itself. Messages name an entry by position, never by value.
 * @param {unknown} list the parsed allowlist file
 * @returns {string[]}
 */
export function allowlistProblems(list) {
  const values = /** @type {any} */ (list)?.values;
  if (!Array.isArray(values)) return ['the allowlist needs a "values" list'];
  return values.flatMap((entry, i) => {
    const at = `allowlist entry ${i + 1}`;
    const problems = [];
    if (typeof entry?.value !== "string" || classify(entry.value) === null) {
      problems.push(`${at}: "value" must be the digits of a valid ID or card number`);
    } else if (classify(entry.value) !== entry.kind) {
      problems.push(`${at}: "kind" must be ${classify(entry.value)}`);
    }
    const reference = typeof entry?.reference === "string" ? entry.reference.trim() : "";
    if (entry?.source === "published") {
      if (!/^https:\/\/\S+$/.test(reference)) {
        problems.push(`${at}: a published value needs an https address in "reference"`);
      }
    } else if (entry?.source === "generator") {
      if (!reference) problems.push(`${at}: a generated value needs its seed and command in "reference"`);
    } else {
      problems.push(`${at}: "source" must be generator or published`);
    }
    return problems;
  });
}
