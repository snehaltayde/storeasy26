#!/usr/bin/env bash
# Production deploy with warm-up (1.2.1). The first request to a new Vercel
# deployment takes ~20-25 s while Vercel starts it; every request after that is
# normal. This deploys, then requests the key pages straight away so no visitor
# is ever that first request. Run the deploy gate first (docs/operations.md):
# tenant migrations applied and `tenant-migrate --check` clean.
#   pnpm deploy:prod
#   WARM_URLS="https://a https://b" pnpm deploy:prod   # extra pages to warm
set -euo pipefail
vercel deploy --prod --yes >/dev/null
echo "deployed; warming up"
URLS="https://storeasy.in/ https://storeasy.in/pricing https://storeasy.in/signup https://storeasy.in/platform ${WARM_URLS:-}"
for u in $URLS; do
  curl -s -o /dev/null --max-time 60 -w "  %{http_code} %{time_starttransfer}s $u\n" "$u" || echo "  warm-up failed: $u"
done
