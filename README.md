# ASCII Xmas Tree

A 3D Christmas tree made of glowing ASCII characters, controlled by hand gestures through your webcam. Everything runs entirely in your browser; camera images are never sent anywhere.

You can test it out here: [ascii-xmas-tree](https://ascii-xmas-tree-peach.vercel.app/)
## Gestures

Perform the gestures in the following order (names match those used in the app):

| Step | Gesture | Result |
|---|---|---|
| 1 | Open one hand: spread the fingers of one hand and hold for half a second | A water droplet falls and a seedling begins to grow |
| 2 | Open hand + circle: keep one hand open while tracing a circle with the other hand's index finger | The seedling grows into a Christmas tree |
| 3 | Pinch: bring the tips of your thumb and index finger together and hold for half a second | A star appears on top of the tree |
| 4 | Index circle: trace one complete circle with your index finger within 1.5 seconds | A string of lights wraps around the tree |
| 5 | Open both hands: spread both hands apart and hold for half a second | Gift boxes appear beneath the tree |
| 6 | Horns: raise your index and little fingers while folding your middle and ring fingers | An aurora appears |
| 7 | Two-hand heart: touch the tips of your index fingers together at the top and your thumbs together at the bottom | A surprise appears in the sky |

Starting from step 6, you can use the following gestures in any order:

| Gesture | Result |
|---|---|
| V sign: raise your index and middle fingers | Change the tree's colors |
| Sprinkle snow: hold your hand above the scene, palm facing down, and move it from side to side | Snow falls beneath your hand |
| Wrist shake: curl your fingers with them pointing upward, then shake your wrist | Make the tree spin faster |

## Keyboard Shortcuts

- `R`: replay. 
- `D`: open the debug panel. 
- `L`: save three seconds of hand-coordinate data to a JSON file.
- `0–7`: jump to a step. This is available only when debug mode is enabled or the camera cannot be used (permission denied, no camera available, or model failed to load).

## Requirements

- A webcam and a recent version of Chrome, Edge, Firefox, or Safari. A machine with a GPU will run the app more smoothly. On lower-end machines, the scene automatically reduces its detail once when the page loads.
- Camera access requires HTTPS (or `localhost`). If the app is opened over HTTP through a network address, it displays an error and switches to keyboard controls.

## Run Locally

```bash
npm install
npm run fetch-model   # Downloads the hand-recognition model (7.5 MB) to public/models; only needed once
npm run dev
```

Open the URL printed by Vite (usually `http://localhost:5173`), click **Start**, and allow camera access. If the model file is not present, the app downloads it from `storage.googleapis.com`.

`npm run dev` and `npm run build` automatically copy the MediaPipe WASM files from `node_modules` into `public/wasm`.

Checks: `npm test`, `npm run build`. Benchmark frame performance with `npm run bench:frames` (uses headless Chromium and is intended only for comparing versions).

## Deployment

The build output is a static site in `dist/`. Choose one of the following options:

- **Vercel:** Import the repository. `vercel.json` already contains the build command and output directory (`dist`).
- **Netlify:** Import the repository. `netlify.toml` is already configured.
- **GitHub Pages:** Go to **Settings > Pages**, set the source to **GitHub Actions**, then manually run the **Deploy to GitHub Pages** workflow (`.github/workflows/deploy-pages.yml`) from the Actions tab. The workflow automatically sets the base path to `/<repository-name>/`.

To deploy to a subdirectory elsewhere, run:

```bash
BASE_PATH=/subdirectory/ npm run build
```

## Tech Stack

Vite, TypeScript, Canvas 2D, MediaPipe Hand Landmarker, and the Web Audio API.
