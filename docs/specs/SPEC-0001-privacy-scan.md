# SPEC-0001: The privacy scan

- Status: accepted when the pull request that adds it is approved
- Check: `privacy-scan` (L1), script `gates/scripts/check-privacy.mjs`, rules `gates/scripts/privacy-rules.mjs`

## Purpose

This repository is public and holds synthetic data only. The scan fails the build when a value that could be a real South African ID number or payment card number appears anywhere in it, unless the value is on a reviewed list. It also fails a commit whose times show a local time zone.

## What it reads

- Every text file a commit would contain, and every file's path. A name that isn't valid UTF-8 fails the check, and so does a symbolic link.
- On a pull request, its title and body, and for each commit its message, author and committer, and every file it adds or changes, even if a later commit removes it. Merges keep every commit in the public history. A commit message must be stored as UTF-8, git's default. Apart from its tree, parents, author and committer, a commit may have one more header, its signature. Any other fails, such as the one in which the merge of a signed tag keeps the whole tag. A value found there has to be taken out of the commit itself.

## What it flags

| Kind | Rule |
| --- | --- |
| `sa-id` | 13 digits that start with a possible date of birth (YYMMDD) and pass the Luhn check |
| `card` | 13 to 19 digits that start with 3, 4, 5, 6, 8 or 9, or with 2200 to 2720, and pass the Luhn check. Also 12 digits that start with 5 or 6, and 15 digits that start with 1 |

The card rule is broader than the [published ranges](https://en.wikipedia.org/wiki/Payment_card_number) (read on 18 December 2026), so that a new range doesn't slip past. It leaves out other numbers that start with 1, because timestamps look like that.

Zeros in front of a value are ignored, and web address and JSON escapes (such as `%34` or `\u0034`) are decoded. Full-width digits count as digits.

The digits can be unbroken or in any groups, as long as one separator (a space, dash, dot, slash or underscore) is used throughout and at most one group is a single digit. A `+` is read as a space, as in web addresses. Two other things count as a separator:

- up to 20 escapes in a row, whichever character they stand for. The forms are `%20` and `%u00A0` (also escaped again, as `%2520`), `&nbsp;`, `&#160;`, `&#xA0;`, `\xa0`, `\240`, `\u00a0`, `\u{a0}`, `\U000000a0`, and a backslash before a space or punctuation;
- a byte that isn't valid UTF-8, because older Windows files store a non-breaking space or a long dash that way.

Commit and content hashes are skipped: a hexadecimal word of 32, 40, 64, 96 or 128 characters that contains at least one letter and no separator. Digits with only an escape in front, such as `\xa0`, `%u00A0` or `\f`, aren't a hash, even when together they have that length.

**When in doubt, the scan fails.** About one random number in ten passes the Luhn check, so a harmless number can be flagged. Change the number, or list it if it comes from a permitted source.

## Times in UTC

Git stores the time zone with each commit's times, and a time zone hints at where somebody is. So on a pull request, the author's and the committer's time of every commit must be in UTC (`+0000`). To correct a branch, set `TZ=UTC` and run `git rebase --force-rebase --rebase-merges --reset-author-date <base>`.

The scan sees commits only on a pull request, so a run on a PC doesn't check them. Check the times before the first push: GitHub can still show a commit by its hash after a force push has replaced it.

## What it prints

For a value: the place, the kind and the last four digits. Never the whole value, because CI logs are public too. For a time: the commit, and not the time zone. For the same reason, the pull request's text reaches the scan through GitHub's event file, not through `env:`, which GitHub prints in the log.

## The allowlist

`gates/privacy/allowlist.json` is the only way to permit a value. It sits under `gates/`, so a change to it needs the code owner's review. Each entry has:

- `value`: the digits, with no separators;
- `kind`: `sa-id` or `card`;
- `source`: `generator` (made by this repo's seeded generator) or `published` (a test number its card scheme or payment provider publishes);
- `reference`: the seed and command for `generator`, or an https address for `published`.

An entry with a missing or invalid field fails the check, and the whole list then permits nothing. A permitted value stays permitted when a date or amount stands next to it. A 12-digit card can't be permitted, because it fits inside an ID number or an ordinary card and would hide it. The list starts empty.

## What it can't see

- Names, addresses, bank account numbers, phone numbers and email addresses. They have no checksum, so nothing separates a real one from a synthetic one. The rule that all data comes from the generator covers them.
- Binary files, including text saved as UTF-16.
- A value with other digits directly against it, apart from zeros in front.
- A longer number that contains or overlaps a permitted value.
- Digits that are themselves written as escapes, apart from `%34` and `\u0034`, escape forms not listed above, such as CSS's, and some separators that are escaped in two ways at once.
- A value split across lines, or by tabs, percent signs (`%25`) or several separators in a row (such as two spaces or `++`, but not a row of escapes), written with mixed separators, or disguised on purpose.
- Text typed into the pull request's conversation, such as comments and reviews.
- What a commit's signature holds, and tags. An annotated tag has a time and a message of its own, so make one with `TZ=UTC` set and read it before pushing.
- A place or a time zone written in text or in a file. The review looks for those.

## How it is proved

- `gate-tests` (L3) runs the rules against values that must be flagged and values that must not.
- Sabotage cases 07a, 07b and 07c break the repository and expect this check to fail. Cases 24 to 31 break the rules, or delete, empty, skip, excuse or cut short their tests, and expect `gate-tests` to fail.
- `gates/scripts/check-text.test.mjs` runs the real check on small repositories with a value in the title, the body, a commit message, a removed file and a file's path, and confirms that the value is never printed. It does the same with a commit whose time isn't in UTC.
