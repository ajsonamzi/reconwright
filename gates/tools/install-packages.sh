#!/usr/bin/env bash
# Installs the npm packages in pnpm-lock.yaml, exactly as it lists them. pnpm itself is
# downloaded in a fixed version and checked against the SHA-256 recorded here before it runs.
# Linux x86_64 only: the standard GitHub-hosted runners. pnpm is MIT licensed and free.
set -euo pipefail

version=12.29.0
sha256=a53b536f534d100d1b1d7e7409495910bd52b2014a73156ae1dd463db8b61eaf

# pnpm would replace itself with a version package.json names, which nothing here has checked. It
# reads two fields for that, so one must name this version and the other may not be there.
if ! node -e '
  const { packageManager, devEngines } = JSON.parse(require("node:fs").readFileSync("package.json", "utf8"));
  process.exit(packageManager === `pnpm@${process.argv[1]}` && devEngines === undefined ? 0 : 1);
' "$version"; then
  echo "package.json must name pnpm@$version under packageManager, and may not hold devEngines" >&2
  exit 1
fi

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
curl --fail --silent --show-error --location --retry 3 --output "$tmp/pnpm.tar.gz" \
  "https://github.com/pnpm/pnpm/releases/download/v$version/pnpm-linux-x64.tar.gz"
echo "$sha256  $tmp/pnpm.tar.gz" | sha256sum --check --strict --quiet
tar -xzf "$tmp/pnpm.tar.gz" -C "$tmp"
if [ "$("$tmp/pnpm" --version)" != "$version" ]; then
  echo "package.json makes pnpm use another version than $version" >&2
  exit 1
fi

# No scripts and no hooks: they could change the tools that check the code.
"$tmp/pnpm" install --frozen-lockfile --ignore-scripts --ignore-pnpmfile
