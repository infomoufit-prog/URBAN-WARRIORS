# KOMBAX — Corporate cover video 123391.mp4 (2026-12-27)

## Status: asset pending, video-ready component prepared — not GO

The CEO requested the supplied silent, 16-second file `123391.mp4` (original 1920×1080; another conversation reports an optimized 1280×720 version of ~2.17 MB). No blob SHA or accessible attachment metadata was present in that conversation. Exact authorized Library and Drive searches returned no copy; cloud/local accessible workspace has no source, the laptop was offline and the authorized browser could not open the original conversation. Do **not** substitute the earlier KOMBAX introduction MP4 or fabricate another video.

This branch keeps the existing corporate still assets, adding the same corporate still to member/family dashboards that had no corporate cover. The future playback controller applies only to the anonymous gateway, shared signed-in Home, default covers in club and all managed identity dashboards (competitor, professional, federation, media, brand, spectator) and the member/family portal. Personalized profile/club banners and avatars are unchanged. Existing separate introductory video and its controls remain untouched.

## Release gate

- Obtain the exact user-provided file (or the previously uploaded GitHub blob SHA) and verify its identity/duration/size/resolution and that it has no audio.
- Optimize if necessary, with no change to duration, and save the exact authorized derivative at `web/assets/brand/kombax-corporate-123391.mp4`.
- Verify binary digest and sample frames against the original. Only then change `CORPORATE_COVER.ready` to `true` in `web/js/core/corporate-video-model.js`.
- Rebuild generated web/PWA/Android distribution assets using the project build, and rerun full release QA. No production push or feature activation from this branch alone.

The component uses muted, looping, inline playback with lazy loading and no playback or source request under data-saving/reduced motion preferences. It pauses outside the viewport, in background tabs and during pagehide; a user pause control is accessible. Existing still remains when media fails or the app is offline. Service worker leaves the future MP4 out of static cache and preserves Range behavior.

## Validation

- Executed Node isolated model/lifecycle test (53 assertions PASS in the read-only workspace using the same source in module data URLs): blocked source, identity selectors, custom banner guard, no fetch until intersection, mute/loop/playsinline, user pause, offscreen and page visibility, reduced data/motion, error and cleanup.
- Added five-width actual-browser fixture `node scripts/test-corporate-cover-video-browser.cjs` using a local silent canvas recording; it requires Playwright/Chromium. Read-only subagent sandbox could not launch Chromium because browser profiles require filesystem writes; browser test pending parent execution. Synthetic fixture is not certification of the original media.
- `node scripts/test-corporate-cover-video.mjs` reruns the isolated test. No production, Netlify, Stripe or Supabase changes.

**Independent parent QA:** actual Chromium headless fixtures passed 360/390/430/768/1280, including real synthetic silent media playback plus routes, fallback and preferences. Build 989 files synchronized. Original 123391.mp4 is still missing, ready remains false.

## Update: CEO-authorized replacement 123392.mp4

Original replaced by the file explicitly authorized in the current conversation. Original 13,043,836 bytes, SHA-256 eed89eabe2c052a8b44c9a4cfd0db8cbbe609a144ac537315f42a9d96bbce993. Web derivative 960×540, 16 seconds, silent H.264, Git blob d26f8a9920356d347e2967303348c92b3fe063be, verified in separate branch commit 6df1cd2583c4b27a2abb04c176645062a4b467ae. Kept the existing 123391.mp4 destination for compatibility. Ready flag enabled only in review candidate. Added real asset playback and loop assertions to the responsive CI test, preserving all prior synthetic tests. New CI result pending; this is not production certification.
