#!/usr/bin/env bash
# Launch day, one command:  ./scripts/set-ca.sh 0xYOURCONTRACTADDRESS
# Sets COIN.ca and COIN.ponsUrl in config.js, deploys with ./deploy.sh,
# checks that both live addresses serve the new CA, and commits locally.
# Dry run (edits a temp copy only, no deploy, no commit):  ./scripts/set-ca.sh 0x... --dry-run
set -euo pipefail
cd "$(dirname "$0")/.."

CA="${1:-}"
DRY="${2:-}"
if [[ ! "$CA" =~ ^0x[0-9a-fA-F]{40}$ ]]; then
  echo "Usage: ./scripts/set-ca.sh 0x<40 hex chars> [--dry-run]   (got: '${CA}')" >&2
  exit 1
fi
PONS="https://ponsfamily.com/launchpad/${CA}"
TARGET="config.js"
if [[ "$DRY" == "--dry-run" ]]; then
  TARGET="$(mktemp)"; cp config.js "$TARGET"
fi

python3 - "$CA" "$PONS" "$TARGET" <<'EOF'
import re, sys
ca, pons, p = sys.argv[1], sys.argv[2], sys.argv[3]
s = open(p).read()
s, n1 = re.subn(r'^(\s*ca:\s*)(null|"[^"]*")', lambda m: f'{m.group(1)}"{ca}"', s, count=1, flags=re.M)
s, n2 = re.subn(r'^(\s*ponsUrl:\s*)(null|"[^"]*")', lambda m: f'{m.group(1)}"{pons}"', s, count=1, flags=re.M)
if n1 != 1 or n2 != 1: sys.exit("could not find ca/ponsUrl in config.js")
open(p, "w").write(s)
EOF
echo "config.js now has:"; grep -nE '^\s*(ticker|ca|ponsUrl|explorerBase):' "$TARGET"

if [[ "$DRY" == "--dry-run" ]]; then
  node -e 'global.window={};require(process.argv[1]);const c=window.COIN;if(c.ca!==process.argv[2]||c.ponsUrl!==process.argv[3])process.exit(1);console.log("DRY RUN OK: config parses and holds the CA. Nothing deployed or committed.")' "$TARGET" "$CA" "$PONS"
  rm -f "$TARGET"; exit 0
fi

echo "Deploying…"
./deploy.sh

for host in https://price-index.quintelagent.com https://lowfloat-price-index.pages.dev; do
  ok=""
  for i in $(seq 1 12); do
    if curl -fsS -H 'Cache-Control: no-cache' "${host}/config.js?v=$(date +%s)" | grep -q "$CA"; then ok=1; break; fi
    sleep 5
  done
  if [[ -n "$ok" ]]; then echo "LIVE  ${host} serves the CA"; else echo "CHECK ${host} does not show the CA yet" >&2; fi
done

if git rev-parse --git-dir >/dev/null 2>&1; then
  git add config.js
  git commit -q -m "Launch: set PIDX contract address and Pons link" && echo "Committed locally. Run 'git push' to update the private repo."
fi
echo
echo "Next: open https://price-index.quintelagent.com and click Copy CA, Buy on Pons and Explorer."
