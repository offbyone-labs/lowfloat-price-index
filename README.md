# AI Model Price Index — Lowfloat Labs

A sortable, filterable table of AI model API prices (USD per 1M tokens, standard tier) across OpenAI, Anthropic, Google, xAI, Mistral and DeepSeek, plus a cost calculator that shows daily and monthly cost for up to four models side by side.

Static site: plain HTML/CSS/JS, no build step, no backend, no analytics. Coin: `$PIDX` (placeholder ticker, set in `config.js`).

## Files

| Path | What it is |
|---|---|
| `index.html` | The app: top bar, CA strip, live strip, table, calculator, sample card, marquee, how it works, stats, status, footer |
| `docs/index.html` | Public docs: methodology, verified/unverified rules, calculator math, data schema, sources |
| `config.js` | **The only place the coin details live**: `window.COIN = { ticker, ca, ponsUrl, explorerBase }` and `window.LINKS = { x, github }` |
| `data/prices.json` | All prices, each with `source_url`, `checked` date and `status` |
| `js/app.js` | Loads the JSON and renders everything (table, filters, sorting, calculator, share links, stats, marquee) |
| `js/coin.js` | CA strip and social links, driven by `config.js` |
| `css/style.css` | All styles |
| `_headers` | Cloudflare Pages headers (security, `no-cache` on config.js, open CORS on prices.json) |

## Run locally

```bash
python3 -m http.server 8744
```

Then open http://127.0.0.1:8744/. A server is needed because the page fetches `data/prices.json`.

## Deploy (Cloudflare Pages)

```bash
./deploy.sh
```

`deploy.sh` copies only the public files (`index.html`, `404.html`, `config.js`, `_headers`, `css/`, `js/`, `data/`, `docs/`) to a temp folder and runs `wrangler pages deploy` on it, so README, STATUS, scripts and git files are never uploaded. Live URL: https://price-index.quintelagent.com (custom domain on the Pages project; https://lowfloat-price-index.pages.dev serves the same site)

## Launch day: set the contract address

One command:

```bash
./scripts/set-ca.sh 0xYOURCONTRACTADDRESS
```

It sets `ca` and `ponsUrl` (`https://ponsfamily.com/launchpad/<ca>`) in `config.js`, runs `./deploy.sh`, waits until both live addresses serve the CA, and commits locally. Add `--dry-run` to test it on a temp copy without deploying.

By hand: edit `ca` and `ponsUrl` in `config.js`, run `./deploy.sh`, then check on the live site that the CA shows and that Copy CA, Buy on Pons and Explorer work. `explorerBase` is already set to Blockscout (`https://robinhoodchain.blockscout.com/address/`).

While `ca` is `null`, the strip says "launching today on Pons" and Copy / Buy / Explorer are disabled. GitHub and X links stay hidden until set in `window.LINKS` (X is set; GitHub stays hidden while the repo is private).

## Updating prices

1. Open each provider's official pricing page (URLs are in `providers` and each row's `source_url`).
2. Update the numbers and set `checked` to today's date (UTC).
3. `status` is `"VERIFIED"` only if every number in the row was read from the official page. Otherwise use `"UNVERIFIED"` and say why in `notes`.
4. Never add a price that wasn't read from a page. If it can't be read, leave the model out.

## Data sources

All prices come from the providers' own pages, read on 2026-11-30:

- OpenAI: https://developers.openai.com/api/docs/pricing (context windows: developers.openai.com/api/docs/models)
- Anthropic: https://platform.claude.com/docs/en/about-claude/pricing (context windows: /docs/en/about-claude/models/overview)
- Google: https://aistudio.google.com/docs/pricing (context windows: aistudio.google.com/docs/models)
- xAI: https://docs.grok.com/docs/models
- Mistral: https://docs.mistral.ai/inference/pricing (context windows: per-model pages on docs.mistral.ai)
- DeepSeek: https://api-docs.deepseek.com/quick_start/pricing

Not financial advice. Experimental software.
