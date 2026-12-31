<div align="center">
  <img src="docs/verilisten-banner.svg" alt="VeriListen — attention meets accountability" width="100%" />

  <p><strong>A proof-of-listening learning experience built for privacy, transparency, and exploration.</strong></p>
  <p>Listen to a lecture, observe attention signals locally, and explore how a verifiable participation record can be constructed.</p>

  [![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=101827)](https://react.dev/)
  [![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
  [![Vite](https://img.shields.io/badge/Vite-8-8B5CF6?logo=vite&logoColor=white)](https://vite.dev/)
  [![MediaPipe](https://img.shields.io/badge/MediaPipe-Face%20Landmarker-00A98F)](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker)
  [![License: MIT](https://img.shields.io/badge/License-MIT-2DBE9E.svg)](LICENSE)
</div>

---

## Overview

VeriListen is a university project exploring how attention-aware learning can be paired with verifiable participation records. It combines a browser-based lecture player, on-device face landmark detection, proof-building utilities, a teacher dashboard, and an interactive ledger and contract explorer.

> **Prototype scope:** The ledger, token rewards, and contract execution are simulated locally. The Solidity examples are displayed in the app; using a real blockchain requires separate deployment and integration. This project is a learning demonstration, not a production attendance or identity verification system.

## Highlights

| Experience | What it offers |
| --- | --- |
| **Attention-aware playback** | MediaPipe Face Landmarker estimates head pose and eye gaze in the browser; playback can pause when attention drifts. A simulated attention mode is also available. |
| **Privacy-oriented processing** | Camera frames and facial landmark processing stay in the browser. The proof workflow uses hashed attention outcomes rather than uploading raw camera footage. |
| **Proof exploration** | Inspect salted commitments, Merkle roots, nullifiers, and a hash-linked ledger through an interactive demonstration. |
| **Offline-friendly workflow** | A local queue stores proof submissions for later synchronization; PWA support enables an installable experience. |
| **Teacher dashboard** | Explore class metrics, retention charts, a searchable roster, CSV export, and lecture publishing controls. |
| **Contract viewer** | Read sample Solidity contracts and explore a proof-verification dry run without a wallet or testnet. |

## How it works

```mermaid
flowchart LR
    A[Listen to a lecture] --> B[Estimate attention in browser]
    B --> C[Record attention epochs]
    C --> D[Hash commitments and build Merkle root]
    D --> E{Online?}
    E -->|No| F[Queue proof locally]
    E -->|Yes| G[Local ledger simulation]
    F -->|Sync later| G
    G --> H[Explore results and simulated rewards]
```

The demo can use simulated attention without a webcam. With the webcam enabled, camera access requires browser permission and a secure context such as `localhost` or HTTPS. Blockchain settlement and rewards in the default application remain simulations.

## Tech stack

**Frontend:** React, TypeScript, Vite, Tailwind CSS, Recharts  
**Attention:** MediaPipe Face Landmarker, WebAssembly  
**Proofs:** Web Crypto API, Merkle trees, local ledger simulation  
**Platform:** PWA / Workbox, browser storage, optional Firebase Authentication and Firestore

## Getting started

### Requirements

- Node.js **20.19+** or **22.12+** (Node 24 recommended).
- npm and a modern browser.
- A webcam is optional; the app also supports simulated attention.

### Run locally

```bash
git clone https://github.com/hudhayfah36/VeriListen.git
cd VeriListen
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Use `localhost` for webcam access; testing from another device generally requires HTTPS.

The face model and WebAssembly assets are included under `public/mediapipe/`. If they are missing, restore them after installing dependencies:

```bash
mkdir -p public/mediapipe/wasm
cp node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_* public/mediapipe/wasm/
curl -fsSL https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task \
  -o public/mediapipe/face_landmarker.task
```

### Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server on port 3000. |
| `npm run lint` | Run TypeScript type checking. |
| `npm run build` | Create the production build in `dist/`. |
| `npm run preview` | Preview the production build locally. |
| `npx tsx --test src/utils/headPose.test.ts src/utils/proofLogic.test.ts` | Run the head-pose and proof-logic tests. |

## Firebase configuration

Firebase is optional for Google Sign-In and cloud synchronization. To use your own project:

1. Create a Firebase project, enable Google authentication, and authorize your development domain.
2. Create a Firestore database and review `firestore.rules`, including its administrator settings, before deploying the rules.
3. Replace the values in `firebase-applet-config.json` with your Firebase web app configuration.

Review the configuration and security rules for your own environment before deploying. The local demo can also be explored without signing in.

## Project structure

```text
src/
├── components/       # Player, camera, dashboard, ledger and contract views
├── data/             # Example lectures, roster and contract source
├── lib/              # Firebase initialization
├── types/            # Shared application types
├── utils/            # Attention, proofs, ledger, persistence and tests
├── App.tsx           # Application state and workflows
└── index.css         # Application styles
public/mediapipe/      # Face Landmarker model and WASM assets
docs/                 # Repository graphics
firestore.rules       # Firestore access rules
vite.config.ts        # Vite and PWA configuration
```

## Troubleshooting

- **Native binding missing:** Use a supported Node version and reinstall dependencies with optional dependencies enabled. If npm still reports a missing Rolldown binding, follow the reinstall instructions in its error message.
- **Camera unavailable:** Open the app on `localhost` or HTTPS, allow camera access, and check whether another application is using the webcam.
- **Model does not load:** Check that the model and WASM files exist under `public/mediapipe/` and are served successfully in the browser's Network panel.
- **No audio:** Start playback through the interface and check the browser and system volume.
- **Stale PWA content:** Unregister the service worker in browser developer tools and refresh the page.

## License

Distributed under the [MIT License](LICENSE).
