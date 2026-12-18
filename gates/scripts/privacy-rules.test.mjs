// Tests of the privacy scan's rules. Values are joined at run time, so this file never
// contains an ID or card number. The card numbers are the schemes' published test numbers,
// and the ID number is the example South African developer documentation commonly uses.
import assert from "node:assert/strict";
import { test } from "node:test";
import { allowlistProblems, classify, findPersonalNumbers, luhnValid } from "./privacy-rules.mjs";

const ID = ["800101", "5009", "087"];
const VISA = ["4111", "1111", "1111", "1111"];
const CARDS = {
  visa: VISA,
  mastercard: ["5555", "5555", "5555", "4444"],
  "mastercard 2-series": ["2223", "0031", "2200", "3222"],
  "american express": ["3782", "822463", "10005"],
  diners: ["3056", "930902", "5904"],
  discover: ["6011", "1111", "1111", "1117"],
  jcb: ["3566", "0020", "2036", "0505"],
};
const kinds = (text) => findPersonalNumbers(text).map((f) => f.kind);

/** The digits plus the one that makes the Luhn check pass. */
const withCheckDigit = (digits) =>
  [..."0123456789"].map((d) => digits + d).find((candidate) => luhnValid(candidate));

test("flags an ID number, unbroken or grouped", () => {
  assert.deepEqual(kinds(`id,${ID.join("")},x`), ["sa-id"]);
  assert.deepEqual(kinds(ID.join(" ")), ["sa-id"]);
  assert.deepEqual(kinds(["800101", "5009", "08", "7"].join("-")), ["sa-id"]);
  assert.deepEqual(kinds(["80", "01", "01", "5009", "087"].join(" ")), ["sa-id"]);
  assert.deepEqual(kinds(["800101", "5009087"].join(" ")), ["sa-id"]);
});

for (const [name, groups] of Object.entries(CARDS)) {
  test(`flags a ${name} test number, unbroken or grouped`, () => {
    for (const separator of ["", " ", "-", ".", "_", "/", "\u00a0", "\u202f", "\u2011", "\u2013"]) {
      assert.deepEqual(kinds(`paid by ${groups.join(separator)}.`), ["card"], `separator "${separator}"`);
    }
  });
}

test("flags every card network's prefix and length", () => {
  const shapes = { 3095: 14, 3528: 19, 36: 19, 4: 13, 5018: 12, 62: 19, 8100: 16, 8600: 16, 9704: 16, 2200: 16, 2720: 16, 1: 15 };
  for (const [prefix, length] of Object.entries(shapes)) {
    const digits = withCheckDigit(prefix.padEnd(length - 1, "0"));
    assert.notEqual(classify(digits), null, `${prefix}, ${length} digits`);
  }
});

test("flags unusual groupings", () => {
  const twelve = withCheckDigit("5018".padEnd(11, "0")).match(/.{4}/g);
  const eighteen = withCheckDigit("62".padEnd(17, "0")).match(/.{1,4}/g);
  assert.ok(kinds(twelve.join(" ")).includes("card"));
  assert.ok(kinds(eighteen.join("-")).includes("card"));
});

test("finds a value padded with zeros or inside a web address", () => {
  for (const value of [ID.join(""), VISA.join("")]) {
    for (const text of [`00${value}`, `${"0".repeat(12)}${value}`, `${"0".repeat(30)}${value}`, `q=a%20${value}`, `%22${value}%22`]) {
      assert.ok(findPersonalNumbers(text).some((f) => f.digits === value), text.replace(value, "#"));
    }
  }
  const wide = [...VISA.join("")].map((d) => String.fromCharCode(0xff10 + Number(d))).join("");
  assert.deepEqual(kinds(wide), ["card"]);
  assert.ok(kinds(encodeURIComponent(wide)).includes("card"));
  assert.ok(kinds(`{\\u0022card\\u0022:\\u0022${VISA.join("")}\\u0022}`).includes("card"));
  assert.ok(kinds(`q=100%25${VISA.join("")}`).includes("card"));
  for (const escape of ["%20", "+", "%C2%A0", "%2520"]) {
    assert.ok(kinds(`?card=${VISA.join(escape)}`).includes("card"), escape);
  }
});

test("a permitted value stays permitted beside a date or an amount", () => {
  const value = ID.join("");
  const allowed = new Set([value]);
  for (let cents = 0; cents < 100; cents++) {
    const text = `${cents} ${value}.${String(cents).padStart(2, "0")} 2026`;
    assert.deepEqual(findPersonalNumbers(text, allowed), [], `cents ${cents}`);
  }
  assert.equal(findPersonalNumbers(`${value}, ${VISA.join("")}`, allowed).length, 1);
});

test("a permitted card stays permitted beside any year", () => {
  const card = CARDS.mastercard;
  for (let year = 1990; year < 2050; year++) {
    assert.deepEqual(findPersonalNumbers(`${card.join(" ")} ${year}`, new Set([card.join("")])), []);
  }
});

test("a 12-digit card can't be permitted, because it fits inside an ID number or a card", () => {
  const value = withCheckDigit("50101500908");
  assert.equal(classify(value), "card");
  const entry = { value, kind: "card", source: "published", reference: "https://example.com" };
  assert.match(allowlistProblems({ values: [entry] }).join(), /12-digit card can't be permitted/);
});

test("a long row of zeros is scanned quickly", () => {
  // Processor time, because a busy computer stretches the time on the clock.
  const start = process.cpuUsage();
  assert.deepEqual(kinds("000 ".repeat(5000)), []);
  const { user, system } = process.cpuUsage(start);
  assert.ok(user + system < 5_000_000, "more than 5 seconds of processor time");
});

test("finds groups joined by a byte from an older Windows or Latin-1 file", () => {
  for (const byte of [0xa0, 0x96, 0x97]) {
    const file = Buffer.from(VISA.join(String.fromCharCode(byte)), "latin1");
    assert.deepEqual(kinds(file.toString("utf8")), ["card"], byte.toString(16));
    assert.ok(kinds(VISA.join(`%${byte.toString(16)}`)).includes("card"), `%${byte.toString(16)}`);
  }
});

test("finds groups joined by an escaped separator", () => {
  const web = ["%20", "+", "%2B", "%2520", "%A0", "%E2%80%93", "%252B", "%25252B", "%u00A0"];
  const html = ["&nbsp;", "&nbsp", "&dash;", "&NonBreakingSpace;", "&emsp13;", "&#45;", "&#xA0;", "&amp;nbsp;", "&amp;#43;"];
  const backslash = ["\\/", "\\_", "\\-", "\\ ", "\\\\\\/", "\\xa0", "\\xc2\\xa0", "\\\\xa0", "\\u{2013}", "\\u002b", "\\\\u00a0", "\\240", "\\302\\240", "\\U000000a0", "\\u0000"];
  for (const separator of [...web, ...html, ...backslash]) {
    // The year would make the number too long if the separators were lost.
    assert.ok(kinds([...VISA, "2026"].join(separator)).includes("card"), separator);
    // Read as an escape, the percent sign or backslash would take the first digits with it.
    for (const before of ["100%", "\\"]) {
      for (const groups of [VISA, CARDS.jcb]) {
        assert.ok(kinds(before + groups.join(separator)).includes("card"), before + separator);
      }
    }
  }
});

test("finds a value right after an escape that ends in a digit", () => {
  for (const escape of ["%20", "%u0020", "\\x20", "\\240", "\\u0020", "\\U00000020"]) {
    assert.ok(kinds(escape + VISA.join("")).includes("card"), escape);
  }
});

test("finds groups joined by an HTML escape inside a web address", () => {
  assert.ok(kinds(VISA.join("%26nbsp%3B")).includes("card"));
});

test("a space, a plus and their escapes can be mixed", () => {
  const [a, b, c, d] = VISA;
  for (const text of [`${a} ${b}+${c} ${d}`, `${a}+${b} ${c}\\u0020${d}`, `${a} ${b}+${c}%2520${d}`, `${a} ${b}%2B${c} ${d}`]) {
    assert.ok(kinds(text).includes("card"), text.replaceAll(/\d{4}/g, "#"));
  }
});

test("a permitted value stays permitted between escapes", () => {
  for (const value of [ID.join(""), CARDS["american express"].join("")]) {
    for (const [before, after] of [["%26", "%2C"], ["%2526", "%252C"], ["%252526", "%25252C"], ["&amp;", "&#44;"], ["\\x26", "\\054"]]) {
      assert.deepEqual(findPersonalNumbers(`${before}${value}${after}2026`, new Set([value])), [], before);
    }
  }
  const jcb = CARDS.jcb.join("");
  assert.deepEqual(findPersonalNumbers(`C:\\${jcb}-2026`, new Set([jcb])), []);
});

test("values with escaped quotes and commas between them aren't joined", () => {
  for (const gap of ['\\",\\"', "&quot;,&quot;", "%22,%22", "\\n", "&b="]) {
    assert.deepEqual(kinds(VISA.join(gap)), [], gap);
  }
});

test("long rows of escapes or hexadecimal digits are read quickly", () => {
  const start = process.cpuUsage();
  kinds(`${"\\".repeat(300_000)}!`);
  for (const text of ["%25", "&amp;", "&", "%", "\\u{", "&#1", "1%20", "1234\\xa0"]) {
    kinds(`${text.repeat(50000)}!`);
  }
  kinds(`${VISA.join("")}a`.repeat(8000));
  const { user, system } = process.cpuUsage(start);
  assert.ok(user + system < 5_000_000, "more than 5 seconds of processor time");
});

test("a long row of short groups of zeros is read quickly, without filling the memory", () => {
  const start = process.cpuUsage();
  kinds("00\\xa0".repeat(60_000));
  const { user, system } = process.cpuUsage(start);
  assert.ok(user + system < 5_000_000, "more than 5 seconds of processor time");
});

test("finds an ID number that starts with zeros, with or without padding", () => {
  for (const digits of [withCheckDigit("000229500908"), withCheckDigit("050101500908")]) {
    for (const text of [digits, `000${digits}`, `00 ${digits}`, `000-${digits.slice(0, 6)}-${digits.slice(6)}`]) {
      assert.ok(findPersonalNumbers(text).some((f) => f.digits === digits), text.replace(digits, "#"));
    }
  }
});

test("columns split by tabs or several spaces aren't joined", () => {
  assert.deepEqual(kinds(VISA.join("\t")), []);
  assert.deepEqual(kinds(VISA.join("  ")), []);
});

test("ignores counting, dates, times and timestamps", () => {
  for (const text of ["5 6 7 8 9 10 11 12 13", "2026-12-18-11-16-54", "1766052000000", "192.168.100.101"]) {
    assert.deepEqual(kinds(text), [], text);
  }
});

test("finds a value next to other numbers and letters", () => {
  const found = findPersonalNumbers(`2026 ${VISA.join(" ")} 42`).map((f) => f.digits);
  assert.ok(found.includes(VISA.join("")));
  assert.deepEqual(kinds(`ref${VISA.join("")}abc`), ["card"]);
});

test("reports every value, with its line", () => {
  const found = findPersonalNumbers(`a\n${VISA.join("")} ${ID.join("")}\n${ID.join(" ")}`);
  assert.deepEqual(found.map((f) => f.line), [2, 2, 3]);
  assert.equal(found[0].digits, VISA.join(""));
});

test("ignores a number with one digit changed", () => {
  for (const groups of [ID, ...Object.values(CARDS)]) {
    const digits = groups.join("");
    const last = (Number(digits.at(-1)) + 1) % 10;
    assert.equal(classify(digits.slice(0, -1) + last), null);
  }
});

test("ignores 13 digits that can't start with a date of birth", () => {
  // 70 and 01 aren't card prefixes, so nothing else can claim these.
  for (const yymmdd of ["701301", "700001", "700100", "700132", "700431", "010229"]) {
    assert.equal(classify(withCheckDigit(`${yymmdd}500908`)), null, yymmdd);
  }
});

test("accepts 29 February in a leap year", () => {
  for (const yymmdd of ["000229", "800229"]) {
    assert.equal(classify(withCheckDigit(`${yymmdd}500908`)), "sa-id", yymmdd);
  }
});

test("ignores part of a longer number, and mixed separators", () => {
  assert.deepEqual(kinds(`${VISA.join("")}00000`), []);
  assert.deepEqual(kinds("4111 1111-1111 1111"), []);
});

test("ignores commit hashes, but not any other hexadecimal-looking word", () => {
  const hash = `ab${VISA.join("")}`.padEnd(40, "c");
  assert.deepEqual(kinds(hash), []);
  assert.deepEqual(kinds(`${"ab".repeat(56)}${VISA.join("")}`), []);
  assert.deepEqual(kinds(`${VISA.join("")}${"ab".repeat(56)}`), []);
  assert.deepEqual(kinds(`${hash}c`), ["card"]);
  assert.deepEqual(kinds(VISA.join("").padStart(32, "0")), ["card"]);
  // Grouped digits with letters against them can add up to the length of a hash.
  for (const length of [32, 40, 64]) {
    assert.deepEqual(kinds(`abc${VISA.join("-")}`.padEnd(length, "d")), ["card"], `${length}`);
  }
});

test("an escape in front isn't read as part of a hash", () => {
  const value = VISA.join("");
  for (const escape of ["\\xa0", "\\xad", "\\\\xa0", "\\xc2\\xa0", "\\U000000a0", "\\U000000b7", "\\U0001f4b3", "\\f", "\\b", "%u00a0", "%25u00a0", "%a0", "\\u00a0", "\\u00b2"]) {
    const letters = escape.match(/[0-9a-f]+$/)[0].length;
    for (const length of [32, 40, 64]) {
      // Padded with zeros until the end of the escape would complete a hash.
      assert.ok(kinds(escape + value.padStart(length - letters, "0")).includes("card"), `${escape}, ${length}`);
    }
  }
  // The start of a hash after a backslash or an ampersand can look like an escape.
  for (const start of ["cache\\012abc", "cache\\abc", "?x&abc", "\\x2abc"]) {
    const word = start.match(/[0-9a-f]+$/)[0];
    assert.deepEqual(kinds(start + value.padEnd(40 - word.length, "c")), [], start);
  }
});

test("accepts well-formed allowlist entries", () => {
  const values = [
    { value: VISA.join(""), kind: "card", source: "published", reference: "https://example.com/cards" },
    { value: ID.join(""), kind: "sa-id", source: "generator", reference: "seed 1, pnpm synth" },
  ];
  assert.deepEqual(allowlistProblems({ values }), []);
  assert.deepEqual(allowlistProblems({ values: [] }), []);
});

test("rejects bad allowlist entries without printing the value", () => {
  const good = { value: VISA.join(""), kind: "card", source: "published", reference: "https://example.com" };
  const bad = [
    { ...good, value: "1234" },
    { ...good, value: Number(good.value) },
    { ...good, kind: "sa-id" },
    { ...good, source: "customer" },
    { ...good, reference: "a website" },
    { ...good, source: "generator", reference: " " },
    null,
  ];
  for (const entry of bad) {
    const problems = allowlistProblems({ values: [entry] });
    assert.ok(problems.length > 0, JSON.stringify(entry));
    assert.ok(!problems.join().includes(good.value));
  }
  assert.ok(allowlistProblems({}).length > 0);
  assert.ok(allowlistProblems(null).length > 0);
});
