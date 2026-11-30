#!/usr/bin/env bash
# Enforce <type>/<short-description> and block pushing protected branches.
set -euo pipefail

while read -r local_ref local_sha remote_ref remote_sha || [[ -n "${remote_ref:-}" ]]; do
  case "$remote_ref" in
    refs/heads/main|refs/heads/dev)
      branch=${remote_ref#refs/heads/}
      echo "pre-push: do not push '$branch' directly; open a pull request" >&2
      exit 1
      ;;
  esac
done

branch=$(git rev-parse --abbrev-ref HEAD)
case "$branch" in
  main|dev) echo "pre-push: do not push '$branch' directly; open a pull request" >&2; exit 1 ;;
  HEAD) exit 0 ;;
esac
desc=${branch#*/}
types='feat|fix|docs|refactor|test|perf|build|ci|chore|style|revert'
if ! [[ "$branch" =~ ^($types)/[a-z0-9]+(-[a-z0-9]+)*$ ]] || (( ${#desc} > 50 )); then
  echo "pre-push: branch '$branch' must be <type>/<kebab-description> (ASCII, max 50 chars after the slash)" >&2
  echo "  types: ${types//|/, }   e.g. feat/identity-otp-login" >&2
  exit 1
fi
