#!/usr/bin/env bash
# SessionStart hook. On exit 0, stdout is injected into Claude's context.
# Prints handoff.md, then snapshot.md, each capped separately at 20 lines with a visible cut notice.
# Prints nothing at all if neither file exists. Always exits 0.
trap 'exit 0' EXIT
set -u

cat >/dev/null 2>&1 || true   # drain the hook JSON; not needed here
dir="${CLAUDE_PROJECT_DIR:-$PWD}"
state="$dir/.claude/state"
MAX=20

section() {  # $1 = file name in .claude/state, $2 = heading
  local f="$state/$1"
  [ -s "$f" ] || return 0
  local total
  total="$(awk 'END { print NR }' "$f" 2>/dev/null || echo 0)"
  echo "## $2 (.claude/state/$1)"
  head -n "$MAX" "$f"
  if [ "$total" -gt "$MAX" ]; then
    echo "… ($((total - MAX)) more lines cut; see .claude/state/$1)"
  fi
  echo
}

[ -s "$state/handoff.md" ] || [ -s "$state/snapshot.md" ] || exit 0
echo "# Restored project state"
echo
section handoff.md "Handoff (hand-written)"
section snapshot.md "Snapshot (auto-generated at last compaction)"
exit 0
