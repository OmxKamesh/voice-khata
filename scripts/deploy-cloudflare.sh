#!/bin/sh
# One command to a free HTTPS URL on Cloudflare Pages (static app + /api voice proxy in functions/).
# The first time, the account owner runs: npx wrangler login   (free Cloudflare account, email kamesh@omxdigital.ai)
# Then set the keys as Pages secrets (they stay on Cloudflare; the browser never sees them):
#   npx wrangler pages secret put CARTESIA_API_KEY --project-name voice-khata
#   npx wrangler pages secret put SARVAM_API_KEY --project-name voice-khata
set -e
cd "$(dirname "$0")/.."
npm test
npm run build
npx --yes wrangler pages deploy dist --project-name voice-khata --commit-dirty=true
