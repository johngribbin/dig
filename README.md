# Dig

Dig is a local web app for exploring what an open-weight language model knows by walking through a 3D library instead of typing into a chat box.

A static showcase backed by pre-probed Qwen4-35B-A3B entries runs at `https://johngribbin.github.io/dig/`. When run locally with `llama-server`, Dig connects over HTTP, requests raw completions with token-level log-probabilities, and maps topics onto floating volumes inside a Three.js corridor. Clicking a volume or searching a subject runs four parallel probes against the active model: Overview, Quote, Influences, and Lore. Each passage is scored for memorization confidence using perplexity, zlib compression ratio, and Min-K% probability, then saved locally in IndexedDB.

## How it works

The corridor renders frosted-glass and brass stacks on a planar mirror floor under a 360-degree starfield dome. Seventy-two clickable volumes cycle along both walls across three vertical tiers. When you connect a model, Dig asks its weights for batches of real-world topics and replaces the shelf titles ahead of you as you move. Switching models repaints the walls with that model's own catalog.

Opening a topic displays all four tabs in a side panel and extracts linked proper nouns and titles from the text under "Dig Deeper Into" so you can jump from one subject to the next. Toggling Inspect highlights each token by probability (gold for high recall, blue for moderate, rose for low) alongside raw perplexity, Min-K%, and zlib ratio. You can bookmark passages offline, export bookmarks to Markdown, or play them aloud through the browser's Web Speech API.

## Requirements

- Node.js 20+ and pnpm
- `llama.cpp` with `llama-server` installed (tested with `llama.cpp` 1.1.1 on Apple Silicon)
- One or two local GGUF models

## Running locally

Start one or both local `llama-server` instances. Dig expects the primary model on port `8080` and an optional secondary model on port `8081`:

```bash
llama-server -m /path/to/Qwen4-35B-A3B-Q4_K_M-00001-of-00003.gguf --port 8080 --host 127.0.0.1 -c 4096
llama-server -m /path/to/LFM3-1.7B-Q4_K_M.gguf --port 8081 --host 127.0.0.1 -c 4096
```

Install dependencies and start the Vite dev server:

```bash
pnpm install
pnpm dev
```

Open `http://127.0.0.1:5173`. Switch between models or manage bookmarks from the settings icon in the top-right corner.

## Controls

- Scroll or `W` / `S` / Arrow Up / Arrow Down: glide forward and back down the corridor (hold `Shift` to move faster)
- Drag vertically, `Shift` + Scroll, or `E` / `Q`: float up and down across the three shelf tiers
- Click any floating volume: open its four-tab entry
- Search bar + `Dig`: probe any topic directly
- Die button: pull a random subject from the active model's weights

## Scripts

```bash
pnpm dev        # start local dev server
pnpm typecheck  # run TypeScript compiler checks
pnpm test       # run Vitest unit tests
pnpm build      # typecheck and build production bundle into dist/
```

## Project layout

```text
src/
  App.tsx                                  Main app state, model switching, and 4-tab probes
  components/
    Corridor/HolographicCorridor.tsx       Three.js scene, instanced stacks, mirror floor, and rolling shelf pool
    HUD/ArtifactInspector.tsx              Reading card, 4-tab switcher, Inspect heatmap, and Dig Deeper links
    HUD/AudiobookBar.tsx                   Sentence-by-sentence Web Speech audio bar
    HUD/EngineModal.tsx                    Settings drawer (model picker, bookmarks, Markdown export)
    Icons.tsx                              Custom hairline SVG icons
  core/
    archaeology/catalog.ts                 Per-model infinite shelf catalog and background title generation
    archaeology/strata.ts                  Era classification and folio codes
    archaeology/verification.ts            Perplexity, zlib entropy ratio, and Min-K% confidence scoring
    archaeology/wings.ts                   Four-lens prompt builders, link extraction, and random topic picker
    inference/llamaServer.ts               HTTP client for llama-server /completion with n_probs
    inference/snapshotArchive.ts           Static showcase loader, fuzzy topic search, and token decoder
    vault/vaultStore.ts                    Dexie IndexedDB storage and Markdown export
    voice/voiceEngine.ts                   Native Web Speech API reader with sentence segmentation
scripts/
  generate-snapshot.mjs                    Pre-probes a local llama-server to build public/archive-snapshot.json
```
