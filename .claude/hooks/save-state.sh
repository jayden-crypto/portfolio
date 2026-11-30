#!/usr/bin/env bash
# PreCompact hook. Writes .claude/state/snapshot.md (auto-generated, git-ignored).
# Never touches handoff.md. Always exits 0, so it can never block a compaction.
trap 'exit 0' EXIT
set -u

input="$(cat 2>/dev/null || true)"
dir="${CLAUDE_PROJECT_DIR:-$PWD}"
state="$dir/.claude/state"
mkdir -p "$state" 2>/dev/null || exit 0
cd "$dir" 2>/dev/null || exit 0

# Trigger from the hook JSON ("manual" or "auto"); jq if present, sed otherwise.
if command -v jq >/dev/null 2>&1; then
  trigger="$(printf '%s' "$input" | jq -r '.trigger // empty' 2>/dev/null)"
else
  trigger="$(printf '%s' "$input" | sed -n 's/.*"trigger"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1)"
fi
[ -n "${trigger:-}" ] || trigger="unknown"

# symbolic-ref also works on an unborn branch (no commits yet); detached HEAD falls back to the short hash.
branch="$(git symbolic-ref --short -q HEAD 2>/dev/null || git rev-parse --short HEAD 2>/dev/null || echo "(not a git repo)")"

# handoff.md age, human-readable.
handoff="$state/handoff.md"
if [ -f "$handoff" ]; then
  mtime="$(stat -f %m "$handoff" 2>/dev/null || stat -c %Y "$handoff" 2>/dev/null || echo 0)"
  age=$(( $(date +%s) - mtime ))
  if   [ "$age" -lt 60 ];    then ago="just now"
  elif [ "$age" -lt 3600 ];  then n=$((age / 60));    ago="$n minute$([ "$n" -eq 1 ] || echo s) ago"
  elif [ "$age" -lt 86400 ]; then n=$((age / 3600));  ago="$n hour$([ "$n" -eq 1 ] || echo s) ago"
  else                            n=$((age / 86400)); ago="$n day$([ "$n" -eq 1 ] || echo s) ago"
  fi
  handoff_line="Handoff last updated: $ago"
else
  handoff_line="Handoff last updated: never (no .claude/state/handoff.md)"
fi

porcelain="$(git status --porcelain 2>/dev/null || true)"
tracked="$(printf '%s\n' "$porcelain" | grep -v '^??' | grep -v '^$' || true)"
tracked_count="$(printf '%s' "$tracked" | grep -c . || true)"
untracked_count="$(printf '%s\n' "$porcelain" | grep -c '^??' || true)"

tmp="$state/.snapshot.md.$$"
# Compact layout: worst case (10 tracked changes listed) is 19 lines, inside rehydrate's 20-line cap.
{
  echo "# Snapshot $(date '+%Y-%m-%d %H:%M %Z') | trigger: $trigger | branch: $branch"
  echo "$handoff_line"
  if [ "${tracked_count:-0}" -eq 0 ]; then
    echo "Tracked changes: none | untracked files: ${untracked_count:-0}"
  else
    shown=$(( tracked_count > 10 ? 10 : tracked_count ))
    echo "Tracked changes: $tracked_count (showing $shown) | untracked files: ${untracked_count:-0}"
    printf '%s\n' "$tracked" | head -n 10
  fi
  echo "Recent commits:"
  git log --oneline -5 2>/dev/null || echo "(no commits)"
} > "$tmp" 2>/dev/null && mv -f "$tmp" "$state/snapshot.md" 2>/dev/null
rm -f "$tmp" 2>/dev/null
exit 0
