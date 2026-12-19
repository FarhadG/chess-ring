# chess-ring

**ChessRing.com** — a progressive, local-first PWA for learning blindfold chess in 90 days.

## Features
- **6-Stage Progressive Curriculum (16 drills):** Board coordinates, square colors, diagonals, sister squares, blind piece walks, shortest paths, colliding pieces, safe navigation, reduced-piece mini-games, token & fade-out games, memory/textual & stepback tactics, classical master miniatures, and incremental full blindfold play.
- **Prerequisite Ladder & Spaced Repetition (SRS):** Drills unlock in order; mastered skills enter a `1d → 3d → 7d → 14d → 30d` spaced-repetition review queue with automatic lapse drop-back.
- **Offline Audio & Voice Input:** Pre-generated Neural TTS (`en-US-AndrewNeural`) chess notation sprite, eyes-closed commute mode, one-handed SAN keypad, and browser speech recognition for moves and lifelines.
- **Offline Scaled Engine:** Client-side `chess.js` + single-threaded Stockfish 19 WASM (`400–1800 Elo`) with deterministic verbal position anchors and square/piece queries.
- **90-Day Log:** Local IndexedDB storage with 64-square latency heatmap, SRS retention deck, JSON backup/import for cross-device sync, and Markdown progress export.

## Local Development

```bash
npm install
npm run dev
```

## Scripts
- `npm run dev` — start Vite dev server (`npm run dev -- --host` for LAN mobile testing)
- `npm run typecheck` — run TypeScript checks
- `npm run test:run` — run Vitest suite (geometry, puzzles, miniatures, SRS, audio sprite, voice parser)
- `npm run build` — build production PWA into `dist/`
