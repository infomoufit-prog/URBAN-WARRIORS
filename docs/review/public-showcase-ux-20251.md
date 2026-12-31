# Review 20251: public navigation and Showcase

Scope: exact 20250 source `fba5d48e388859d6e2ce33453039f296f90b9be6` → isolated review. No database, payment, eligibility, public catalog visibility, authentication, seller permissions, analytics collection or production changes.

## Observed issue and fix

- Exact 20250 homepage with committed poster fallback: four viewport sizes (360×800, 390×844, 844×390, 1280×900), center and inset corner hit-tests after scroll to top, bottom and middle. Assist intercepted 17/120, 16/123, 0/111, and 4/105 respectively, 37 of 459. This establishes the issue against 20250, not its release of introduction (20247 archive comparison was interrupted; no regression attribution).
- Reserve idle launcher in page flow on public homepage and anonymous main-app exploration areas. Existing top help button remains as fallback and on short landscape; do not duplicate it where invitation is visible. Dismiss X retains existing collapse preference, avatar restores and explicitly opens, large panel and close/focus behavior remain; sensitive modal guards unchanged. No floating interception. Explicitly opened chat still takes deliberate space.
- Timer: upper action opens same free local timer and settings as existing card. Full media layout, playback source/controller and text ordering unchanged. No persistence outside existing local preference.
- Showcase: a top search shortcut focuses the existing catalog search rather than opening a different screen; narrow public catalog uses one column and compact imagery/large controls. Existing commercial state and read contract unchanged. DEMO always shows no seller contact/no messages/no purchase and no free-text storage, with one accessible details disclosure for selected sample lifetime and context scope. Only fixed presets can persist in same tab; no change to official chat or seller/payment contracts.
- Identity Messaging: explicit personal activity button switches to the account context using existing navigation primitives, then opens account Messaging. No account data/read/unread in identity scope, and stale/detached controls cannot switch accounts. Media seller route appears once under Showcase when actionable; legacy restricted preview or standalone seller route retained if no Showcase destination.

## Acceptance commands

Use Chromium/Playwright on a local browser with synthetic fixture data and blocked external requests. `node scripts/test-public-entry-ux-20251-browser.cjs` and `node scripts/test-personal-inbox-ux-20251-browser.cjs` cover exact user entry and identity selector. `KX_UX_SCREENSHOTS=/path` optional private synthetic visual evidence. Historical baseline check `KX_UX_BASELINE=1` was recorded on the original 20250 candidate before further UX edits; the test's baseline override covers only the original launcher source/CSS, not later public CTA layout changes. Actual MP4 playback is covered by the existing corporate-media browser test, not the poster-fallback UX test; physical PWA, actual account and transactions are not certified by these synthetic checks.

## Funnel measurement definitions (proposal only; no new tracking)

- Public acquisition: sessions reaching homepage → direct registration form opens → confirmed account registrations, aggregate only. Distinguish existing sign-in from registrations; don't count retries as unique users.
- Timer: public sessions using timer → repeat use within 7 days, if lawful aggregate measurement is available; local settings carry no account identification and do not imply any measured recurrence.
- Showcase: catalog visits → product opens or search → eligible official consultation starts → confirmed seller inquiry; exclude all DEMO practice and sale-pending checkout from commerce conversion. No free text in metrics.
- Messaging: identity-to-personal activity transitions and confirmed account inbox route entry, aggregate only; no unread contents, buyer/seller identities or message payload.
- Before measuring, inventory existing authorized event counters and consent/purpose. Current actual conversion rates are unknown; synthetic interactions verify UI behavior only.
