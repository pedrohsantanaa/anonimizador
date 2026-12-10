# Repository Guidelines

## Project Structure & Module Organization

`index.html`, `assets/` and `libs/` form a static browser application. Keep styles in `assets/css/` and feature modules in `assets/js/`: `app.js` coordinates the interface, `compat.js` and `inflate.js` provide browser fallbacks, `detectionEngine.js` handles findings, `docxProcessor.js` and `pdfProcessor.js` parse/export documents, and `zip.js` handles DOCX archives. Browser tests live in `tests/`; requirements live in `docs/prompt.md`.

## Build, Test, and Development Commands

There is no build step or package manager. Run locally with `python serve.py` (adds security headers) and open `http://127.0.0.1:8000`, or use `python -m http.server 8000`. Open `tests/index.html` in the same local server to run the browser-based detection and document-processing checks.

## Coding Style & Naming Conventions

Use modern JavaScript, two-space indentation, semicolons, `camelCase` for functions/variables, and descriptive module boundaries. Production scripts are classic scripts loaded in dependency order from `index.html` so direct `file://` use does not trigger module CORS blocking. Keep all document processing client-side and all dependencies local. Do not log document text or persist it in browser storage.

## Testing Guidelines

Add regression checks to `tests/detectionEngine.test.js` and run `tests/index.html` in a modern browser. Use fictional document data. Verify output text and format behavior when changing parsers or exporters. No automated coverage threshold is configured.

## Commit & Pull Request Guidelines

No Git history was available to establish an existing convention. Use short imperative commit subjects such as `Add DOCX text extraction`. Describe user-visible changes and verification in pull requests, and call out document structure losses or privacy implications.

## Security & Document Handling

Uploaded documents may contain sensitive information. Do not add server uploads, external APIs, analytics, or persistent browser storage. DOCX exports are edited in place to preserve styles, tables, images, headers and footers while sanitizing metadata, comment authorship, tracked deletions and field instructions; embedded objects, altChunk and signatures are removed. PDF exports are redacted in place when text streams are compatible; annotations, forms, attachments, scripts or signatures force a text-only reconstruction, and unsupported streams fall back to it as well, losing layout, images, metadata and other structure. Enforce the documented size limits on expanded content to reduce archive and stream bombs, honor cancellation between processing steps, and keep warnings about unverified images, customXml, charts, macros and removed structures visible in the interface and documentation. Do not describe heuristic detection as a guarantee.
