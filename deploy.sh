#!/bin/sh
# Deploy the site to Cloudflare Pages (project: lowfloat-price-index).
# Stages only the public files so README/STATUS/git internals are never uploaded.
set -eu
cd "$(dirname "$0")"
OUT="$(mktemp -d)"
trap 'rm -rf "$OUT"' EXIT
cp -R index.html 404.html config.js _headers css js data docs "$OUT"/
npx -y wrangler@4 pages deploy "$OUT" --project-name lowfloat-price-index --branch main --commit-dirty=true
