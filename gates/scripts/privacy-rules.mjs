// The rules behind the privacy scan (docs/specs/SPEC-0001-privacy-scan.md). No input or
// output here, so gates/scripts/privacy-rules.test.mjs can test them directly.

/** @typedef {"sa-id" | "card"} Kind */

const HASH_LENGTHS = new Set([32, 40, 64, 96, 128]);
// One space, dash (of any kind), dot, slash or underscore. U+FFFD stands for a byte that isn't
// valid UTF-8, such as the non-breaking space or dash of an older Windows file.
const SEPARATOR = /^[\p{Zs}\p{Pd}\u2212./_\ufffd]$/u;

// Prefixes used by current card networks, kept broad on purpose: a false alarm costs a
// minute, a published card number can't be taken back. Numbers that start with 1 are left
// out, apart from 15-digit travel cards, because timestamps look like that.
const CARD_PREFIXES = [
  /^[34689]\d{12,18}$/,
  /^[56]\d{11,18}$/, // Maestro can have 12 digits
  /^2(?:[2-6]\d\d|7[01]\d|720)\d{9,15}$/, // Mir, Mastercard 2-series
  /^1\d{14}$/, // UATP travel cards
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
  return CARD_PREFIXES.some((prefix) => prefix.test(digits)) ? "card" : null;
}

/** True if the digits at this position sit inside a commit or content hash. */
function insideHash(line, start, end) {
  let from = start;
  let to = end;
  // One character more than the longest hash is enough to know that this isn't one.
  while (from > 0 && end - from <= 128 && /[0-9a-f]/i.test(line[from - 1])) from--;
  while (to < line.length && to - start <= 128 && /[0-9a-f]/i.test(line[to])) to++;
  // The word may start with the end of an escape, such as \xa0, %u00A0 or \f. It may also be a hash in
  // a Windows path, or a database's \x and a hash. So these characters count for the length, but
  // the letter that makes it a hash must come after them.
  const before = line.slice(Math.max(0, from - 2), from);
  const escaped = { "\\x": 2, "\\u": 4, "%u": 4, "\\U": 8 }[before] ?? (before.endsWith("\\") ? 1 : 0);
  // Digits in groups have separators between them, and a hash has none.
  return HASH_LENGTHS.has(to - from) && /^\d*[a-f][0-9a-f]*$/i.test(line.slice(from + escaped, to));
}

// Escapes, as web addresses, HTML, JSON, program code and Markdown write them. Which character
// they stand for doesn't matter.
const HEX = "[0-9a-fA-F]";
const ESCAPE = [
  `%(?:25)*(?:u${HEX}{4}|${HEX}{2})`, // %20 %2520 %u00A0
  `&(?:amp;)*(?:#[xX]${HEX}+|#\\d+|emsp1[34]|[a-zA-Z]+);?`, // &nbsp; &#160; &#xA0;
  `\\\\+(?:u\\{${HEX}+\\}|U${HEX}{8}|u${HEX}{4}|x${HEX}{2}|[0-3][0-7]{2}|[^\\p{L}\\p{N}])`, // \u{a0} \U000000a0 \u00a0 \xa0 \240 \/
].join("|");
const ONE_ESCAPE = new RegExp(ESCAPE, "uy");
// The limit of 20 stops a long row of escapes from taking forever.
const ESCAPES = new RegExp(`(?:${ESCAPE}){1,20}`, "uy");
const DIGITS = /\d+/y;

/** Where a match of this pattern that starts at this position ends, or -1. */
function matchEnd(pattern, line, at) {
  pattern.lastIndex = at;
  return pattern.test(line) ? pattern.lastIndex : -1;
}

/** Where a group of digits can start: at the first digit of a run, or right after an escape. */
function groupStarts(line) {
  const starts = new Set([...line.matchAll(/\d+/g)].map((m) => m.index));
  for (const { index } of line.matchAll(/[%&]|(?<!\\)\\/g)) {
    const end = matchEnd(ONE_ESCAPE, line, index);
    if (end !== -1) starts.add(end);
  }
  return starts;
}

/** The separator at this position, with every escape read as the same one, and where it ends. */
function separatorAt(line, at) {
  if (SEPARATOR.test(line[at] ?? "")) return { separator: line[at], end: at + 1 };
  return { separator: "\ufffd", end: matchEnd(ESCAPES, line, at) };
}

/**
 * Every run of digits in a line that could be one number: a single group, or neighbouring
 * groups joined by one and the same separator. At most one group may be a single digit, so
 * that counting ("5 6 7 8 9") isn't read as a number. The line itself is never changed, so a
 * reading of an escape can't take digits away from a number beside it.
 * @param {string} line
 */
function* candidates(line) {
  for (const start of groupStarts(line)) {
    let digits = "";
    let singles = 0;
    let joinedBy = null;
    for (let from = start, end = matchEnd(DIGITS, line, from); end !== -1; ) {
      digits += line.slice(from, end).replace(/^0+(?=\d{19})/, ""); // padding, however wide
      if (end - from === 1) singles++;
      // The limit of 40 stops a long row of zeros from taking forever.
      const bare = digits.replace(/^0+/, "");
      if (bare.length > 19 || digits.length > 40 || singles > 1) break;
      // Bank files pad fields with zeros, so read the value without them. Only an ID number can
      // itself start with zeros (born in 2000 to 2009), and it has 13 digits.
      if (bare.length >= 12) yield { digits: bare, start, end };
      if (bare.length < 13 && digits.length >= 13) yield { digits: digits.slice(-13), start, end };
      const next = separatorAt(line, end);
      if (next.end === -1 || (joinedBy !== null && next.separator !== joinedBy)) break;
      joinedBy = next.separator;
      from = next.end;
      end = matchEnd(DIGITS, line, from);
    }
  }
}

/**
 * The ways a line can read: as it is, with full-width digits made plain, and after each round
 * of decoding web address and JSON escapes (an escape can itself be escaped).
 * @param {string} line
 */
function readings(line) {
  let text = line.normalize("NFKC").replaceAll("+", " ");
  const all = new Set([line, line.normalize("NFKC"), text]);
  for (let round = 0; round < 5 && /[%\\]/.test(text); round++) {
    text = text
      .replace(/(?:%[0-9a-f]{2})+/gi, (escapes) =>
        Buffer.from(escapes.replaceAll("%", ""), "hex").toString("utf8"),
      )
      .replace(/\\u([0-9a-f]{4})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
      .normalize("NFKC")
      .replaceAll("+", " ");
    all.add(text);
  }
  return all;
}

/**
 * Finds every possible ID or card number in a text.
 * @param {string} text
 * @param {Set<string>} [allowed] permitted values: skipped, with anything that overlaps them,
 *   so that a date or amount beside a permitted value doesn't raise an alarm
 * @returns {{ digits: string, kind: Kind, line: number }[]}
 */
export function findPersonalNumbers(text, allowed = new Set()) {
  return text.split("\n").flatMap((raw, i) => {
    const found = new Map();
    for (const line of readings(raw)) {
      // Only possible numbers are kept, so a long row of zeros can't fill the memory.
      const possible = [];
      for (const candidate of candidates(line)) {
        const kind = classify(candidate.digits);
        if (kind) possible.push({ ...candidate, kind });
      }
      const permitted = possible.filter(({ digits }) => allowed.has(digits));
      for (const { digits, kind, start, end } of possible) {
        if (insideHash(line, start, end)) continue;
        if (permitted.some((p) => start < p.end && p.start < end)) continue;
        found.set(digits, { digits, kind, line: i + 1 });
      }
    }
    return [...found.values()];
  });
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
    } else if (entry.value.length < 13) {
      // It would fit inside an ID number or an ordinary card, and hide it.
      problems.push(`${at}: a 12-digit card can't be permitted; use a longer one`);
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
