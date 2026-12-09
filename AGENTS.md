# Repository Guidelines

## Project Structure & Module Organization

`index.html` and `assets/` form a static browser application. Keep styles in `assets/css/` and feature modules in `assets/js/`: `app.js` coordinates the interface, `detectionEngine.js` handles findings, `docxProcessor.js` and `pdfProcessor.js` parse/export documents, and `zip.js` handles DOCX archives. Browser tests live in `tests/`; requirements live in `docs/prompt.md`.

## Build, Test, and Development Commands

There is no build step or package manager. Run locally with `python -m http.server 8000` and open `http://localhost:8000`. Open `tests/index.html` in the same local server to run the browser-based detection checks.

## Coding Style & Naming Conventions

Use modern JavaScript, two-space indentation, semicolons, `camelCase` for functions/variables, and descriptive module boundaries. Production scripts are classic scripts loaded in dependency order from `index.html` so direct `file://` use does not trigger module CORS blocking. Keep all document processing client-side and all dependencies local. Do not log document text or persist it in browser storage.

## Testing Guidelines

Add regression checks to `tests/detectionEngine.test.js` and run `tests/index.html` in a modern browser. Use fictional document data. Verify output text and format behavior when changing parsers or exporters. No automated coverage threshold is configured.

## Commit & Pull Request Guidelines

No Git history was available to establish an existing convention. Use short imperative commit subjects such as `Add DOCX text extraction`. Describe user-visible changes and verification in pull requests, and call out document structure losses or privacy implications.

## Security & Document Handling

Uploaded documents may contain sensitive information. Do not add server uploads, external APIs, analytics, or persistent browser storage. DOCX and PDF exports are reconstructed as text-only files and lose layout, images, metadata, and other structure. Keep this limitation clear in the interface and documentation; do not describe heuristic detection as a guarantee.
