# QA 20254 — Showcase compact card actions and Social duplicate exits

Base: published 20253 `d37ee28094da6638b7af13cb2221f422347bcacd`, tree `00a13c1972d0dcc5dc0e1e7ac3ddf4d6f2c0c33f`. Independent review-only fix. No production changes, roles, data, payment gates, seller eligibility, or transport changes.

## Showcase

The guest catalog uses a different, full-width action layout; actual public guest at 1348×936 showed the DEMO CTA 356×44 px. The signed-in catalog defaults to compact grid with cards as small as 170 px, but used two CTA columns based only on viewport above 620 px. Actual signed-in gateway fixture at 1536×743 (same browser geometry reported by QA): compact 36/36 flawed, buttons 79 px wide and height up to 238 px, word splits in `Más información` and `Preguntar información · DEMO local`; large 31/36 flawed, widths 124 px, max height118 px; list 0/36 flawed.

The CTA grid now adapts to actual card width with an intrinsic minimum of 160 px, preserving compact card density. Narrow compact mode reserves text width and hides only decorative SVGs; labels, hit areas, keyboard controls, seller/product authority and DEMO disclaimers remain intact. Large/list retain decorative icons. At 1536×743 compact width165 px, max height78 px; large width256 px, max58 px; list no word splits. The six-card compact row is preserved.

## Social

Actual authenticated global Social produced two outer exit controls plus two redundant generic inner controls injected into `.page-head`. Only the exact authenticated global Social shell now declares its existing context-aware outer exit as authoritative; the generic inner pair is not injected. The original outer Back/Close, return callback, Social tabs, explicit nested controls and club-only inner controls remain. No generic navigation behavior changed outside that marked shell.

## Evidence

`node scripts/test-showcase-social-layout-20254-browser.cjs` renders actual authenticated gateway (synthetic account/catalog) 360×800, 390×844, 844×390, 1280×900, 1536×743. All 540 CTA geometry checks (36 ×3 views ×5 layouts), no midword wrapping/overflow/clipping/undersized control; representative center-hit, keyboard detail, DEMO local practice (not submitted), sale/escaparate authority unchanged, Social outer2/inner0, profile→feed→home, club-only inner2. No external data or writes. `KX_LAYOUT_BASELINE=1` intentionally reproduces defects on exact old source; do not make that mode a release-success test.

No separately implemented or documented `Showcase TV`/`KOMBAX TV` route, capability or user flow was found in the exact source/docs. Not treated as a bug or activated by this patch; product scope/expected destination requires explicit direction.
