#!/usr/bin/env bash
# Installs the pinned CI tools into $TOOLS_DIR (default .tools/bin). Every download is
# checked against the SHA-256 recorded here before it runs. Linux x86_64 only: the
# standard GitHub-hosted runners. The tools are free: osv-scanner is Apache-2.0
# licensed, the others MIT.
set -euo pipefail

dir="${TOOLS_DIR:-$PWD/.tools/bin}"
mkdir -p "$dir"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

# fetch <url> <sha256> <file name>
fetch() {
  curl --fail --silent --show-error --location --retry 3 --output "$tmp/$3" "$1"
  echo "$2  $tmp/$3" | sha256sum --check --strict --quiet
}

# actionlint 1.7.12
fetch https://github.com/rhysd/actionlint/releases/download/v1.7.12/actionlint_1.7.12_linux_amd64.tar.gz \
  8aca8db96f1b94770f1b0d72b6dddcb1ebb8123cb3712530b08cc387b349a3d8 actionlint.tar.gz
tar -xzf "$tmp/actionlint.tar.gz" -C "$dir" actionlint

# gitleaks 8.30.1
fetch https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_linux_x64.tar.gz \
  551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb gitleaks.tar.gz
tar -xzf "$tmp/gitleaks.tar.gz" -C "$dir" gitleaks

# osv-scanner 2.8.1
fetch https://github.com/google/osv-scanner/releases/download/v2.8.1/osv-scanner_linux_amd64 \
  57f5f728d1d2e5fe74c38e9e900d3ce707316b206360cfc3a798eb997d183b1f osv-scanner
install -m 755 "$tmp/osv-scanner" "$dir/osv-scanner"

# zizmor 1.33.1, from PyPI, hash pinned in gates/tools/zizmor-requirements.txt
python3 -m venv "$tmp/zizmor"
"$tmp/zizmor/bin/pip" install --quiet --no-deps --require-hashes --only-binary :all: \
  -r gates/tools/zizmor-requirements.txt
cp "$tmp/zizmor/bin/zizmor" "$dir/zizmor"

# No "| head" here: it can stop reading while a tool still writes, and that would fail this script.
"$dir/actionlint" -version
"$dir/gitleaks" version
"$dir/osv-scanner" --version
"$dir/zizmor" --version
