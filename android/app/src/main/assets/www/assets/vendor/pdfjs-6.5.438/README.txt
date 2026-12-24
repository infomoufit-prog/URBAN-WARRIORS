Mozilla PDF.js (pdfjs-dist) 6.5.438, Apache-2.0. Local vendor subset:
- legacy/build/pdf.min.mjs
- legacy/build/pdf.worker.min.mjs
- LICENSE
Exact npm package and integrity in vendor-lock.json, SHA256SUMS binds copied files.
Installed in a temporary directory with npm install --ignore-scripts --save-exact --omit=optional pdfjs-dist@6.5.438. npm audit --omit=optional on 2026-12-24: 0 known vulnerabilities. Only the two browser modules are executed; no sandbox, renderer, WASM, image decoders, optional node packages, fonts, or external CMaps are shipped. Legacy browser build used because the installed test Chromium lacks Uint8Array.toHex. No change to production CSP.
This application uses getTextContent only, not rendering or annotations/actions. A dedicated same-origin Worker is explicitly terminated on cancellation, completion or timeout. Missing selectable text is reported; OCR is not provided. No external URL, image data, or model-provider submission by this parser. The authenticated reviewer may redact text before saving it in the document's own private index.
