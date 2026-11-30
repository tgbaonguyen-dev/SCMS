#!/usr/bin/env bash
# Enforce <type>/<short-description> and block pushing protected branches.
# Git feeds pre-push one line per ref: <local ref> <local sha> <remote ref> <remote sha>.
# Checks the remote refs being pushed, so "git push origin HEAD:main" is caught too.
set -euo pipefail
types='feat|fix|docs|refactor|test|perf|build|ci|chore|style|revert'
status=0

check() {
  local branch=$1 desc=${1#*/}
  case "$branch" in
    main|dev)
      echo "pre-push: do not push '$branch' directly; open a pull request" >&2
      return 1 ;;
  esac
  if ! [[ "$branch" =~ ^($types)/[a-z0-9]+(-[a-z0-9]+)*$ ]] || (( ${#desc} > 50 )); then
    echo "pre-push: branch '$branch' must be <type>/<kebab-description> (ASCII, max 50 chars after the slash)" >&2
    echo "  types: ${types//|/, }   e.g. feat/identity-otp-login" >&2
    return 1
  fi
}

refs=0
# Manual runs ("lefthook run pre-push") have a terminal on stdin; do not wait on it.
[ -t 0 ] && exec </dev/null
while read -r _local_ref local_sha remote_ref _remote_sha; do
  refs=$((refs + 1))
  [[ "$remote_ref" == refs/heads/* ]] || continue        # tags and other refs
  [[ "$local_sha" =~ ^0+$ ]] && continue                 # branch deletion
  # Release sync: fast-forwarding dev to the exact commit of origin/main is allowed.
  if [ "$remote_ref" = refs/heads/dev ] && [ "$local_sha" = "$(git rev-parse -q --verify refs/remotes/origin/main)" ]; then
    continue
  fi
  check "${remote_ref#refs/heads/}" || status=1
done

# No stdin (e.g. "lefthook run pre-push"): fall back to the current branch.
if (( refs == 0 )); then
  current=$(git rev-parse --abbrev-ref HEAD)
  [ "$current" = HEAD ] || check "$current" || status=1
fi
exit $status
