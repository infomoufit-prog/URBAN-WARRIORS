# R334 — Public entry and conversion policy

## Public journey
- Home: retain four branded Explore tiles. Public access is read-only and free; account and public identity are separate from paid management. Contextual register, sign-in and profile CTA without a forced login overlay.
- Social: maximum 12 newest editorial records approved, explicitly public, adult-safe, published and not withdrawn. Both list and exact ID and media lookup use the same server cap. No promotion of existing private or unreviewed posts. Account required for full Social and participation; posting eligibility unchanged.
- Showcase: browse, filter and inspect public products without an account. Purchase and seller inquiry buttons return to the same selected product through authentication; no automatic order, contact or payment. Server eligibility/checkout remains unchanged. Exact detail mode enabled only for production.
- Events: public published upcoming and past calendar, date badges, search and pagination. No private, invitation-only, cancelled or draft events; no status mutations. Signed-in event actions remain subject to normal permissions.
- Discover: adult explicit opt-in directory only, public search and filters. CTA for public profile; direct directory contact remains closed until a verified mapping exists. Full opportunities and private contacts retain authentication and eligibility. No existing athlete consent inferred.
- Private messaging, club data, role grants and billing remain closed to guests.

## Production prerequisites and operational observations (20 Dec 2026)
- R334 public explorer SQL applied after six isolated contracts succeeded. The two mode rows are enabled. Readback: 3 published past events; 0 approved editorial posts; 0 opted-in directory records.
- Legacy Showcase returned 4 candidate rows; exact public detail returns 0 (3 demo-like rows and 1 incomplete description). Do not advertise those as live products. Seller/Owner must publish genuine products with complete public descriptions.
- Public media Netlify function remains default-deny. Site-level configuration lacks KX_PUBLIC_EXPLORER_R316_ENABLED, KX_PUBLIC_EXPLORER_SUPABASE_URL and KX_PUBLIC_EXPLORER_SERVICE_ROLE_KEY. Configure the key securely in function scope, never in source/browser; certify real approved WebP/MP4 media and revocation. No credential has been invented, copied or exposed.
- All four read-only frontend flags are declared in netlify.toml production context; isolated preview/local artifacts stay closed.
- Before a complete production certification: approve real editorial content, verify public media proxy; capture adult opt-in directory records, publish genuine catalog, validate live signup/confirmation/recovery/invitations, actual messages and push. Existing Resend configuration incident remains open. Do not equate mocked login or local SQL with live delivery.

## Evidence
- SQL contracts: https://github.com/infomoufit-prog/URBAN-WARRIORS/actions/runs/50649757853 (public-contracts successful).
- Browser R334: same run, first script passed desktop 1280×900, tablet 768×1024, mobile 390×844; separate exact-Showcase pagination test rerun with locale-independent selector.
- Accumulated release: https://github.com/infomoufit-prog/URBAN-WARRIORS/actions/runs/50649757866 (139 release controls, 0 known/new failures; 751 files; web/dist/Android compatibility; localization 0 unresolved).
- SQL rollback definitions in supabase/rollback/r334_public_entry_previous.sql; no existing content rows modified.
- Final merge to main / Netlify publish remains conditional on reviewed checks and open production prerequisites.
