// L6 ownership: the repository stays "all rights reserved" (docs/adr/ADR-0003) and earns
// nothing before the money gate opens (docs/adr/ADR-0006).
//
// 1. LICENSE is byte for byte identical to gates/ownership/LICENSE.txt.
// 2. Every package.json says "license": "UNLICENSED" and "private": true.
// 3. README.md ends with the copyright line.
// 4. No other licence files, and no open-source licence text anywhere.
// 5. No funding files or donation links.
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { fail, finish, marker, readText, repoFiles } from "./lib.mjs";

const APPROVED_LICENSE = "gates/ownership/LICENSE.txt";
const COPYRIGHT_LINE =
  "Copyright (c) 2026 Ayanda-Junior Sonamzi. All rights reserved. The code is public to read; see LICENSE.";

// Opening phrases of common open-source licences, compared with whitespace collapsed.
const LICENCE_TEXT = [
  ["MIT", marker("Permission is hereby granted, ", "free of charge, to any person")],
  ["Apache", marker("Apache License ", "Version 2.0, January 2004")],
  ["GPL family", marker("GNU ", "GENERAL PUBLIC LICENSE")],
  ["LGPL", marker("GNU LESSER ", "GENERAL PUBLIC LICENSE")],
  ["AGPL", marker("GNU AFFERO ", "GENERAL PUBLIC LICENSE")],
  ["GPL family", marker("Everyone is permitted to copy ", "and distribute verbatim copies")],
  ["BSD", marker("Redistribution and use in source ", "and binary forms")],
  ["ISC or 0BSD", marker("Permission to use, copy, modify, ", "and/or distribute this software")],
  ["Unlicense", marker("This is free and unencumbered ", "software released into the public domain")],
  ["MPL", marker("Mozilla Public ", "License Version 2.0")],
  ["Creative Commons", marker("Creative Commons ", "Legal Code")],
];

// Funding and donation links. Income waits for the money gate.
const FUNDING_LINKS = [
  marker("github.com/", "sponsors/"),
  marker("buymeacoffee", ".com"),
  marker("ko-fi", ".com"),
  marker("patreon", ".com"),
  marker("opencollective", ".com"),
  marker("paypal", ".me"),
  marker("liberapay", ".com"),
];

const LICENCE_FILE_NAME = /^(licen[cs]e|copying|unlicen[cs]e)([.-].*)?$/i;
const FUNDING_FILE_NAME = /^funding\.ya?ml$/i;

let failures = 0;
const files = repoFiles();

// 1. LICENSE identical to the approved copy.
try {
  const license = readFileSync("LICENSE");
  const approved = readFileSync(APPROVED_LICENSE);
  if (!license.equals(approved)) {
    failures++;
    fail(`LICENSE differs from ${APPROVED_LICENSE}; the licence text can't change`, {
      file: "LICENSE",
    });
  }
} catch (err) {
  failures++;
  fail(`LICENSE or ${APPROVED_LICENSE} is missing (${err.code ?? err.message})`);
}

// 2. Every package.json is UNLICENSED and private.
for (const file of files.filter((f) => basename(f) === "package.json")) {
  let pkg;
  try {
    pkg = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    failures++;
    fail("package.json isn't valid JSON", { file });
    continue;
  }
  if (pkg.license !== "UNLICENSED") {
    failures++;
    fail(`"license" must be "UNLICENSED", found ${JSON.stringify(pkg.license)}`, { file });
  }
  if ("licenses" in pkg) {
    failures++;
    fail('remove the "licenses" field; only "license": "UNLICENSED" is allowed', { file });
  }
  if (pkg.private !== true) {
    failures++;
    fail('"private" must be true', { file });
  }
  if ("funding" in pkg) {
    failures++;
    fail('remove the "funding" field; no funding before the money gate', { file });
  }
}

// 3. README.md ends with the copyright line.
try {
  const lines = readFileSync("README.md", "utf8").trimEnd().split("\n");
  if (lines[lines.length - 1] !== COPYRIGHT_LINE) {
    failures++;
    fail(`README.md must end with: ${COPYRIGHT_LINE}`, { file: "README.md" });
  }
} catch {
  failures++;
  fail("README.md is missing");
}

// 4 and 5. Licence files, licence text, funding files and links.
for (const file of files) {
  const name = basename(file);
  if (LICENCE_FILE_NAME.test(name) && file !== "LICENSE" && file !== APPROVED_LICENSE) {
    failures++;
    fail("licence file outside LICENSE; the repo has exactly one licence", { file });
  }
  if (FUNDING_FILE_NAME.test(name)) {
    failures++;
    fail("funding file found; no funding before the money gate (ADR-0006)", { file });
  }
  const text = readText(file);
  if (text === null) continue;
  const flat = text.replace(/\s+/g, " ");
  for (const [licence, phrase] of LICENCE_TEXT) {
    if (flat.includes(phrase)) {
      failures++;
      fail(`${licence} licence text found; this repo is all rights reserved`, { file });
    }
  }
  const lower = text.toLowerCase();
  for (const link of FUNDING_LINKS) {
    if (lower.includes(link)) {
      failures++;
      fail(`donation or sponsorship link found (${link}); none before the money gate`, { file });
    }
  }
}

finish("ownership check", failures);
