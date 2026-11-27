# Noctis Finance

Private buy now, pay later on ME Network. One verified human gets one credit account through ME ID, and a zero-knowledge proof keeps that account unlinked from their identity.

This repository holds the landing page. The product concept lives in `../concept.md`.

## Run

```bash
pnpm install
pnpm dev
```

## How the landing works

- `app/page.tsx`: static markup and copy.
- `app/scene.ts`: the three.js scene (floating travertine island, marble obelisk, gold florins, clouds), built in code with no external assets.
- `app/story.tsx`: one `requestAnimationFrame` loop that maps scroll progress to the camera fly-in and every text beat.
