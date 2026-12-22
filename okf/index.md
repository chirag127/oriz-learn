---
okf_version: "0.3"
title: "oriz-learn knowledge"
description: "Repository scope, commands, and navigation for oriz-learn within the ORIZ site family."
license: AGPL-3.0-or-later
---

# oriz-learn knowledge

ORIZ learn hub: study aids, flashcards and notes.

## Scope and ownership

- Checkout: `subs/oriz-learn` inside `oriz-site`.
- This repository owns its local source, commands, architecture, decisions, and review lessons. Family policy and routing belong to the [ORIZ umbrella](../../../okf/index.md).
- Catalog path: `/learn/`; declared category: `learn`. Manifest status is catalog metadata, not a fresh deployment check.
- This sub-umbrella records child Git pointers; commit and push a changed child first, then update the pointer here and in the next parent.

## Commands

Commands below are taken from the checked-out package manifests. Run them in the listed directory; deploy and publishing commands are not implied by a build.

### `site`

Source: [site/package.json](../site/package.json).

`pnpm install` installs this package.

| Command | Script |
| --- | --- |
| `pnpm run dev` | `astro dev` |
| `pnpm run build` | `node scripts/build.mjs` |
| `pnpm run preview` | `astro preview` |
| `pnpm run test` | `node --test tests/` |
| `pnpm run build:hub` | `astro build` |

## Child repositories

- [oriz-learn-study-aids-notes-solutions](../subs/oriz-learn-study-aids-notes-solutions/okf/index.md) - repository-owned bundle.
- [oriz-learn-study-aids-flashcards](../subs/oriz-learn-study-aids-flashcards/okf/index.md) - repository-owned bundle.
- [oriz-learn-study-aids-learning](../subs/oriz-learn-study-aids-learning/okf/index.md) - repository-owned bundle.

## Local sources

- [README.md](../README.md)
- [oriz.json](../oriz.json)
- [.gitmodules](../.gitmodules)

Package scripts and `.gitmodules` describe this checkout. Older README names and URLs may describe a retired deployment; use the umbrella route table before deploying.
