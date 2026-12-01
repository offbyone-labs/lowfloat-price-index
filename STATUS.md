# STATUS — Product 4: AI Model Price Index

**Live:** https://price-index.quintelagent.com (custom domain; same site also at https://lowfloat-price-index.pages.dev, Cloudflare Pages project `lowfloat-price-index`)
**Docs:** https://price-index.quintelagent.com/docs/
**Data:** https://price-index.quintelagent.com/data/prices.json
**Brand / coin:** Lowfloat Labs · `$PIDX` (placeholder ticker; change in `config.js`)
**State:** Ready to launch. `ca: null`, so the CA strip shows "launching today on Pons". X link and Blockscout explorer are set. The local launch kit (Pons form fields, X posts, logo, banners) is in `launch/`, which is gitignored.

## What works (all real data, no sample data anywhere)

- **Price table:** 33 models from 6 providers (OpenAI 9, Anthropic 5, Google 8, xAI 4, Mistral 5, DeepSeek 2). Columns: input, cached input, output, blend 3:1, context window, status, source link.
  - Sort by any column header or the sort menu.
  - Search, provider chips, minimum-context filter and a "verified only" toggle.
  - Long-prompt price tiers are shown under the base price, marked `*`.
  - Phone width: rows become stacked cards.
- **VERIFIED / UNVERIFIED** badge and an official source link on every row. The "checked" date is per row and shown in the live strip and stats.
- **Calculator:** up to 4 models, in requests/day or tokens/day mode.
  - Shows per request, per day and per month (30 days) side by side, with bars and a CHEAPEST highlight (ties are all highlighted).
  - Applies long-prompt tiers by prompt size and a cache-share slider at the cached-input price.
  - Marks **EXCEEDS CONTEXT** when a request won't fit a model.
  - Workload presets and a shareable link (state lives in the URL `#`).
- **Sample input → output card:** a 10K req/day chat app. Cheapest vs priciest verified model per month, computed live from the JSON.
- **Marquee** of every model's input/output price, with a Pause button. It also pauses on hover/focus and respects reduced-motion.
- **Stats row**, computed from the JSON: models tracked (33), providers (6), verified (32/33), last checked (2026-11-30).
- **Live strip:** UTC clock and the DeepSeek peak/off-peak window, worked out from DeepSeek's published UTC hours. Nothing in it is a fake number.
- **CA strip** reads `config.js`. Tested both ways:
  - `ca: null`: placeholder shown; Copy, Buy and Explorer disabled.
  - Dummy CA: address shown, Copy copies, Buy opens `ponsUrl` in a new tab.
- **Docs page:** methodology, verified/unverified rules, calculator formula, JSON schema, and a sources table built from the data.
- Public JSON with open CORS, and a 404 page. Security headers (CSP, nosniff, frame deny) and `no-cache` on `config.js`, so launch-morning CA updates show at once.

## Which prices are UNVERIFIED

| Model | Why |
|---|---|
| **gpt-5.6-sol** ($4.00 in / $20.00 out) | OpenAI's page says this is promotional pricing "available until November 30, 2026" and gives no post-promo price. The number is real but may be stale from Dec 1. |

All other 32 rows are VERIFIED. Each number was read from the provider's official page, then re-read by a second, independent check that compared every value. Both passes were done 2026-11-30 (US Pacific).

### Prices that change soon (shown with notes)

- **gemini-4-carbon / gemini-4-argon**: shown at **$4.00 / $20.00**, the rate Google lists from **Dec 1, 2026** (launch day). It was $2.00 / $10.00 through Nov 30. I chose the launch-day price because the site goes public on Dec 1.
- **gemini-3.8-flash**: $0.75 / $3.75 now; Google lists $1.50 / $7.50 from Jan 1, 2027 (stated in the row note).
- **DeepSeek**: shown at the **peak-hour** price. Off-peak is half (row note and calculator note).

## Choices made (logged per the brief)

1. **Providers:** OpenAI, Anthropic, Google, xAI, Mistral, DeepSeek. I left out deprecated models: o3 and gpt-5.4-nano are marked deprecated on OpenAI's pages. Mistral Medium 3.5 and Codestral are deprecated and have no listed price. Magistral wasn't on the pricing table I read.
2. **Sources:** several URLs in the brief now redirect. I used the final official URLs:
   - developers.openai.com (from platform.openai.com)
   - platform.claude.com (from docs.anthropic.com)
   - aistudio.google.com (from ai.google.dev)
   - docs.grok.com (from docs.x.ai)
3. **Standard tier only.** Batch, flex, priority/fast, regional (+10%) and data-residency surcharges are excluded and stated on the page.
4. **Long-prompt tiers** are stored as `long.from` (first prompt size billed at the higher rate): OpenAI >272K, xAI ≥200K, Gemini 3.1 Pro >200K, Claude Haiku 5.5 >100K.
5. **Context windows** use the provider's figure ("1.05M" = 1,050,000; "1M" = 1,000,000; Gemini 3.x = 1,048,576). `max_input` is added where OpenAI lists a lower input cap (gpt-5.6-*: 922K, gpt-5.4-mini: 272K).
6. **Mistral Large 4:** the docs pricing table and model card agree ($0.70 / $2.10). A FAQ example on mistral.ai/pricing quotes a different "Mistral Large" price, so I used the docs table. This is noted in the row.
7. **Ticker `$PIDX`** is a placeholder. Change `ticker` in `config.js`.
8. **No `_shared/` folder existed,** so the shared layout (top bar, CA strip, footer) was built inside this folder. Nothing outside `price-index/` was touched.
9. **Deploy:** `deploy.sh` uploads only public files (README/STATUS/git aren't served; tested 404).
   - The `pages project create` command needed `--force`: wrangler 4.169 otherwise tries to create a Workers project.
   - Later deploys don't need it.
10. **Review:** an independent code review found 22 confirmed issues. All were fixed and re-tested:
    - share-link parsing, the context-limit check, keyboard focus loss, focus-ring contrast;
    - one 3.7:1 text pair, iOS input zoom, the marquee pause, ARIA fixes;
    - footnote wording and a missing row note.

## Known issues / needs you

- **GitHub link is hidden** on purpose. The code is in a **private** repo, `offbyone-labs/lowfloat-price-index` (commits signed "Lowfloat Labs" with a GitHub no-reply email, no personal name or email), and the owner chose to keep it private. A private repo link would open a 404 page for visitors. The X link (`https://x.com/LowFloatLabs`) is on.
- **Explorer** is Blockscout (`https://robinhoodchain.blockscout.com/address/` + CA). It turns on when `ca` is set.
- **Ticker** `$PIDX`: no Pons launch used this ticker or a similar name as of 2026-12-01 16:20 UTC (newest 480 launches checked).
- **Safari:** not tested on a real Safari or iPhone. The code avoids Safari-incompatible features (no `:has`, `Array.at`, etc.), inputs are 16px to stop iOS zoom, and it was tested in Chromium at 1366px and 375px. Worth a 1-minute check on your phone.
- **Python's default HTTP client gets 403** on `/data/prices.json` from a Cloudflare account-level bot setting. Browsers, curl and node get 200, and the site itself is unaffected.
- **No automatic re-check of prices.** That's listed as "Planned" on the site. Prices go stale as providers change them; re-check before big promotion pushes.

## Launch-morning steps for this coin

Full kit with the Pons form fields, X posts and images: `launch/LAUNCH-KIT.md` (local only).

1. Launch on Pons with `launch/pidx-logo-1000.png`, name `AI Model Price Index`, ticker `PIDX`, website `https://price-index.quintelagent.com`, X `https://x.com/LowFloatLabs`.
2. From this folder: `./scripts/set-ca.sh 0x<CA>`. It sets `ca` and `ponsUrl`, deploys, waits until both addresses serve the CA, and commits locally (then `git push`).
3. Open https://price-index.quintelagent.com and check: the CA shows, and Copy CA, Buy on Pons and Explorer work.
4. Post the launch post and add the row to `launch-tracker.csv`.

## QA checklist

- [x] Main feature works with real data (no sample data used)
- [x] No console errors (Chromium, desktop 1366px and phone 375px). Safari is code-reviewed only (see above).
- [x] CA strip tested with `ca: null` and a real-format CA
- [x] Docs link works. GitHub/X are hidden until set (see Known issues).
- [x] Nothing on the page claims more than it does (independent claims audit done)
- [x] Deployed URL loads over HTTPS
- [x] STATUS.md written
