# SPEC-0001: The privacy scan

- Status: accepted when the pull request that adds it is approved
- Check: `privacy-scan` (L1), script `gates/scripts/check-privacy.mjs`, rules `gates/scripts/privacy-rules.mjs`

## Purpose

This repository is public and holds synthetic data only. The scan fails the build when a value that could be a real South African ID number or payment card number appears anywhere in it, unless the value is on a reviewed list.

## What it reads

- Every text file a commit would contain, and every file's path.
- In CI, the pull request's title and body, and the message of each commit in it.

## What it flags

| Kind | Rule |
| --- | --- |
| `sa-id` | 13 digits that start with a possible date of birth (YYMMDD) and pass the Luhn check |
| `card` | 12 to 19 digits that match a major card scheme's prefix and length, and pass the Luhn check |

The digits can be unbroken, or grouped the way people write them, such as 4-4-4-4 for a card or 6-4-3 for an ID number. The separator can be a space, hyphen, dot or underscore, and must be the same throughout the value.

Commit and content hashes are skipped: a hexadecimal word of 32, 40, 64, 96 or 128 characters that contains at least one letter.

**When in doubt, the scan fails.** About one random number in ten passes the Luhn check, so a harmless number can be flagged. Change the number, or list it if it comes from a permitted source.

## What it prints

The place, the kind and the last four digits. Never the whole value, because CI logs are public too.

## The allowlist

`gates/privacy/allowlist.json` is the only way to permit a value. It sits under `gates/`, so a change to it needs the code owner's review. Each entry has:

- `value`: the digits, with no separators;
- `kind`: `sa-id` or `card`;
- `source`: `generator` (made by this repo's seeded generator) or `published` (a test number its card scheme or payment provider publishes);
- `reference`: the seed and command for `generator`, or an https address for `published`.

An entry with a missing or invalid field fails the check. The list starts empty.

## What it can't see

- Names, addresses, bank account numbers, phone numbers and email addresses. They have no checksum, so nothing separates a real one from a synthetic one. The rule that all data comes from the generator covers them.
- Binary files, including text saved as UTF-16.
- A value split across lines, or disguised on purpose.

## How it is proved

- `gate-tests` (L3) runs the rules against values that must be flagged and values that must not.
- Sabotage cases 07a, 07b and 07c break the repository and expect this check to fail. Cases 24, 25 and 26 break the rules, delete their tests and skip one, and expect `gate-tests` to fail.
