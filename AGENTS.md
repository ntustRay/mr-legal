# MR Legal Center

## Project & repository

This repository builds the bilingual static site at /mr-legal/. Keep the Astro route thin. src/model.ts validates the bilingual copy and project JSON. src/view.ts builds the directory, dashboard, history and document pages. src/releases.ts checks immutable policy snapshots.

## Setup & commands

Use Node 24 and Bun 1.4.4. Run `bun install --frozen-lockfile`, `bun run dev` and `bun run check`. Run `bun run review` for an offline reviewer copy. Do not deploy the review folder.

## Engineering rules

- Save files in UTF-8. Keep paired strings in Traditional Chinese, English order.
- Prefer narrow types and simple functions. Validate external inputs with Zod. Escape inserted copy and URLs. Do not add tracking or remote fonts.
- Keep the site usable without JavaScript for reading and switching languages. Test navigation at 390px and desktop widths.
- Record the actual production configuration. Never infer collection, retention, identity or consent from a sample or a default.

## Restricted files

- Never commit credentials, user submissions, confidential project data or internal review notes. This repository is public.
- No overwrites of released snapshots. Change approved copy by adding a new version and a bilingual change note.
- Only dist goes to Pages. Do not remove release checks to fix a failing build.

## Validation & delivery

Run typecheck, tests, static build and link checks with `bun run check`. Inspect both languages, the dashboard, the consent disclosures and the affected archive. Report the CI run and which sites are summaries versus effective documents.
