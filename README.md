# Looplab

A local-first animation studio for product design portfolios. Start with an original reusable scene or a blank composition, upload your own screenshots, adjust layered motion, and export a real looping video.

## Run locally

Requires Node.js 20.19+ or 22.12+ and npm.

```sh
npm install
npm run dev
```

Open the localhost URL printed by Vite. For a production bundle, run `npm run build`; `npm run preview` serves the result locally.

## What works

- A thumbnail-led discovery library with live hover previews, search, category filters, and sorting.
- Six reusable scenes: Floating interface, Screen duet, Pocket showcase, Design statement, After hours, and A new perspective.
- A freeform canvas with image, sample-interface, text, and shape layers.
- Screenshot upload and replacement (PNG, JPEG, WebP; up to 20 MB and 40 megapixels).
- Layer dragging and keyboard nudging, size, rotation, opacity, corners, shadows, visibility, ordering, duplication, and undo/redo.
- Five motion options with adjustable intensity, integer cycles, and phase. All motion is periodic; no entrance/exit discontinuity.
- Landscape, square, and portrait canvases, playback, scrubbing, and adjustable loop duration.
- Frame-exact VP9 WebM video export at 720p, 1080p, or 2160p, 30 or 60 fps, and one to three baked-in repetitions. A lossless PNG export captures the current frame.
- Auto-saved projects in localStorage and image blobs in IndexedDB. Starting another scene preserves your previous project.
- An Assets view containing all 123 portfolio images from `alisonchenco/portfolio`, with project filters, search, optimized lazy-loaded thumbnails, and original downloads. Select an asset to replace the selected image/interface or add an image layer, then animate it with the same controls.

## Portfolio assets

The imported image snapshot is recorded in `src/portfolio-assets.json` with the source repository, commit, and paths. Original image files are preserved under `public/portfolio/originals/`; this includes duplicate source paths. Thumbnails are generated locally. No portfolio requests happen at runtime.

GIFs are imported as **static first frames** for composing new animations; their original animated files remain downloadable. One source named `work/design/google.png` is actually HEIC, so an additional browser-compatible PNG is generated. Images over 40 megapixels use an editing copy bounded to 6144 pixels per side; native-resolution originals remain downloadable. Font SVG atlases and resume PDFs are not image assets and are excluded.

To refresh the snapshot:

```sh
npm run import:portfolio
```

The importer validates each original against its GitHub blob hash, reuses matching local files, and writes a manifest only after every image is prepared. The current snapshot's HEIC conversion requires macOS `sips`; using the app itself does not. Originals total about 119 MiB, so the repository and production bundle include those files; thumbnails keep browsing lightweight.

### Additional private assets

The original portfolio catalog remains available. To add assets from `alisonchenco/alisonchenco` alongside it, authenticate the GitHub CLI with an account that can read that repository, then run:

```sh
npm run import:local
```

Private originals, editing copies, thumbnails, and their catalog are stored only in ignored `.local/portfolio/`. The local Vite server serves them through `/local-portfolio/`; they are **not committed or copied into production bundles**. Do not expose the local server publicly. The Assets source filter distinguishes both repositories. Saved compositions and uploaded images are unchanged.

The local importer supports PNG, JPEG, WebP, AVIF, SVG, GIF, MP4, MOV, WebM, and M4V. SVGs are rasterized for the editor. GIFs use their first frame; videos use a poster frame, with original media available to download. Playing video/GIF layers and audio are not supported. Video poster preparation requires `ffmpeg` and `ffprobe`. Source files remain read-only; downloads are pinned to a source commit and verified against GitHub blob hashes.

## Rendering and export

`src/renderer.ts` draws the same composition for previews, thumbnails, PNGs, and videos. `src/model.ts` defines periodic motion independently of wall-clock time. Video export uses WebCodecs through Mediabunny with explicit frame timestamps, a pixel/frame-scaled target bitrate (about 12.4 Mbps at 1920 × 1080 / 30 fps), and keyframes at loop boundaries. Every cycle samples `[0, duration)`; it does not duplicate the endpoint. Repeat cycles are rendered into the file, but the video player or portfolio embed must also enable looping for infinite playback.

The UI uses bundled fonts, while canvas text uses a deterministic system Arial/Helvetica stack. Sample product interfaces are original canvas drawings, not external screenshots or fetched assets.

## Current limits

- Video encoding requires a secure context (localhost or HTTPS), WebCodecs, and a browser-supported VP9 configuration. Current desktop Chrome and Edge are recommended. Capability is checked per resolution and frame rate; unsupported video export is disabled and PNG remains available.
- No MP4 or GIF export, audio, custom keyframes, device perspective, accounts, publishing integration, or cloud/project-file backup in this version.
- Images are contained without distortion inside each layer; resizing an image's layer height can add empty space. Sample vector interfaces adapt to the layer dimensions.
- Projects live in this browser and origin. Clearing site data, using a different port/browser, or ending a private session may remove or hide saved work. Exported downloads are portable, but do not contain editable project data.
- High-resolution videos are encoded frame by frame and buffered in memory. 4K, 60 fps, or long multi-cycle exports may be slow or exceed your device's memory. Reduce resolution or duration when necessary.
- Undo/redo covers the active project's editing session (up to 50 checkpoints); it does not survive project switches or reloads.

## Verify

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

The end-to-end suite requires `ffmpeg` and `ffprobe` on PATH. It uploads an original screenshot, edits and drags layers, reloads persisted images, exports and downloads a real 1080p video, probes VP9/dimensions/frame count/duration, and compares decoded frames at the loop seam. It also covers portfolio asset decoding and animation, freeform composition, PNG export, unsupported video encoding, and mobile layout.
