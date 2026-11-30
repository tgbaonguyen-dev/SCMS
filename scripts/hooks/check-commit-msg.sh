#!/usr/bin/env bash
# Enforce Conventional Commits, English-only, no AI attribution.
set -euo pipefail
msg_file="$1"
first=$(grep -v '^#' "$msg_file" | head -n1)
types='feat|fix|docs|refactor|test|perf|build|ci|chore|style|revert'
scopes='identity|membership|scheduling|payments|training|support|ai|reporting|notifications|audit|db|srs|api|infra'
fail() { echo "commit-msg: $1" >&2; echo "  got: $first" >&2; exit 1; }

# Let git's own merge/revert messages through.
[[ "$first" =~ ^(Merge|Revert\ \") ]] && exit 0

[[ "$first" =~ ^($types)(\(($scopes)\))?!?:\ [a-z0-9].*[^.]$ ]] \
  || fail "use '<type>(<scope>): <subject>', lowercase subject, no trailing period. types: ${types//|/, }; scopes: ${scopes//|/, }"
(( ${#first} <= 72 )) || fail "first line is ${#first} chars, max 72"
if [ -n "$(grep -v '^#' "$msg_file" | LC_ALL=C tr -d '\000-\177')" ]; then
  fail "message must be ASCII English only (no Vietnamese or diacritics)"
fi
if grep -v '^#' "$msg_file" | grep -qiE '^(co-authored-by:|.*generated with )'; then
  fail "remove AI or tool attribution lines"
fi
