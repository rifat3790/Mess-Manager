#!/usr/bin/env bash
# Fails if tracked files contain signs of the July 2026 malware injection or
# committed secrets. Only reads files; never runs project code.
set -u
fail=0
flag() { echo "BLOCKED: $1"; fail=1; }

# Every pattern uses a [x] class so that this script does not match itself.
skip=(':!package-lock.json' ':!*.svg' ':!*.ico')

# 1. Files the attacker dropped, and env files, must never be tracked.
bad=$(git ls-files | grep -E '(^|/)(init|config\.bat|temp_auto_push\.bat)$|(^|/)\.env($|\.)' | grep -vE '\.env\.example$')
[ -n "$bad" ] && flag "forbidden file(s): $bad"

# 2. Code hidden off-screen behind whitespace, or packed into one huge line.
hits=$(git grep -lIP '[ \t]{100,}\S|^.{2000,}' -- "${skip[@]}")
[ -n "$hits" ] && flag "hidden or packed code in: $hits"

# 3. Known obfuscator marks.
hits=$(git grep -lIE 'hAJAes[q]_|_0x[0-9a-f]{4,}[(]|global\[.!.[]]' -- "${skip[@]}")
[ -n "$hits" ] && flag "obfuscated code in: $hits"

# 4. npm scripts must match the known list exactly, with no install hooks.
expected='{"dev":"next dev","build":"next build","start":"next start","lint":"eslint"}'
actual=$(node -p 'JSON.stringify(JSON.parse(require("fs").readFileSync("package.json","utf8")).scripts)')
[ "$actual" = "$expected" ] || flag "package.json scripts changed: $actual"

# 5. Secrets. File names only, so that the secret is not printed in the log.
hits=$(git grep -lIE 'mongodb(\+srv)?://[^:/ ]+:[^@ ]+[@]|BEGIN [A-Z ]*PRIVATE KE[Y]|gh[pousr]_[A-Za-z0-9]{30,}|github_pa[t]_[A-Za-z0-9_]{30,}|AIz[a][0-9A-Za-z_-]{30,}')
[ -n "$hits" ] && flag "possible secret in: $hits"

[ "$fail" -eq 0 ] && echo "Security check passed."
exit "$fail"
