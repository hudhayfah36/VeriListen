# VeriListen — Privacy-Protected Proof of Listening LMS

A university blockchain course project demonstrating **off-chain biometric verification with on-chain cryptographic proof settlement**. Students listen to lectures or podcasts while a lightweight local computer-vision model checks active focus (3D head pose + eye gaze) entirely in the browser—automatically pausing playback when attention drifts, queueing signed Merkle proofs offline, and minting `ATTN` participation tokens through smart-contract rules.

---

## Features

- **On-Device Attention Verification (`MediaPipe FaceLandmarker`):** Runs a self-hosted 3.6 MB float16 model via WebAssembly inside the browser. Tracks **478 3D facial landmarks**, **head yaw/pitch/roll**, and **eye-gaze / blink blendshapes** so turning your head, looking down, glancing sideways, or closing your eyes pauses audio automatically—even if your face remains centered.
- **Privacy by Design:** Zero raw video frames or biometric vectors ever leave browser memory. Only quantized 15-second focus outcomes are hashed with a fresh random salt (`SHA-256`) into blinded commitments.
- **Real-Time Alerts & Anti-Cheat:** Instant auto-pause alerts on gaze drift, viewer absence, or browser tab switches.
- **Offline-First & PWA Support:** Includes a Service Worker (Workbox) and localStorage offline proof queue so commuting students can complete modules offline and sync proofs later.
- **Blockchain Proof Layer:**
  - `SHA-256` salted epoch commitments (Web Crypto API)
  - Binary Merkle trees & logarithmic inclusion proofs
  - Nullifier registry to block replay / double-claim attacks
  - Hash-chained block ledger (`prevHash`) with live integrity verification
  - Solidity `^0.8.20` smart contracts (`ProofOfListening.sol` & `AttentionToken.sol`)
- **Teacher Attention Desk:** Class KPIs, aggregate attention retention curve, searchable/filterable student roster, CSV export, live contract threshold slider, and Publish Lecture form.

> **Note on the ledger:** Out of the box, smart contract execution and block mining run inside a **local deterministic EVM simulator** so you can demonstrate everything without MetaMask or testnet gas. The real Solidity contracts are included in the **Contracts** tab (and below) for optional deployment to Hardhat, Sepolia, or Polygon Amoy.

---

## Prerequisites

- **Node.js** `20.x` or `22.x` (Node 22 recommended so the built-in `node:test` runner and Web Crypto API work identically)
- **npm** `10+`
- A modern desktop or mobile browser (**Chrome**, **Edge**, **Brave**, or **Safari**)
- *(Optional)* A webcam to test live MediaPipe tracking (simulated gaze buttons work without a camera)
- *(Optional)* A Firebase project if you want Google Sign-In and cross-device proof syncing

---

## Local Setup & Running

### 1. Clone or extract the project

```bash
cd <your-project-folder>
```

### 2. Install dependencies

```bash
npm install
```

### 3. Verify MediaPipe local model & WASM assets

The app loads `FaceLandmarker` 100% locally from `public/mediapipe/` (no external CDN required at runtime). Confirm these files exist:

- `public/mediapipe/face_landmarker.task` (~3.6 MB)
- `public/mediapipe/wasm/vision_wasm_internal.js`
- `public/mediapipe/wasm/vision_wasm_internal.wasm`
- `public/mediapipe/wasm/vision_wasm_module_internal.js`
- `public/mediapipe/wasm/vision_wasm_module_internal.wasm`

If any of those files are missing after a fresh clone, restore them with:

```bash
mkdir -p public/mediapipe/wasm
cp node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_* public/mediapipe/wasm/
curl -fsSL "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task" \
  -o public/mediapipe/face_landmarker.task
```

### 4. Start the development server

```bash
npm run dev
```

Open **`http://localhost:3000`** in your browser.  
*(Use `localhost` rather than a plain LAN IP like `http://192.168.x.x` so browser webcam permissions work over a secure context. For mobile phone testing, use HTTPS via a tunnel or deployed host.)*

---

## Useful Commands

| Command | Description |
| --- | --- |
| `npm run dev` | Starts Vite dev server on `http://localhost:3000` |
| `npm run lint` | Runs TypeScript type checking (`tsc --noEmit`) |
| `npm run build` | Builds production bundle and PWA service worker into `dist/` |
| `npm run preview` | Serves the production build locally to test offline PWA caching |
| `npx tsx --test src/utils/headPose.test.ts src/utils/proofLogic.test.ts` | Runs all 13 unit tests (head pose, eye gaze, Merkle proofs, ledger, replay protection) |

---

## Optional: Firebase Auth & Firestore Setup

The app works immediately in local/offline demo mode without signing in. If you want to connect your own Firebase project for Google Sign-In and cloud proof sync:

1. Create a Firebase project at [https://console.firebase.google.com](https://console.firebase.google.com).
2. Enable **Authentication → Sign-in method → Google** and add `localhost` under **Authorized domains**.
3. Create a **Firestore Database** and deploy the security rules in `firestore.rules`:
   ```bash
   npm install -g firebase-tools
   firebase login
   firebase init firestore
   firebase deploy --only firestore:rules
   ```
4. Update `firebase-applet-config.json` in the project root with your own web app configuration:
   ```json
   {
     "projectId": "YOUR_PROJECT_ID",
     "appId": "YOUR_APP_ID",
     "apiKey": "YOUR_WEB_API_KEY",
     "authDomain": "YOUR_PROJECT_ID.firebaseapp.com",
     "firestoreDatabaseId": "(default)",
     "storageBucket": "YOUR_PROJECT_ID.appspot.com",
     "messagingSenderId": "YOUR_SENDER_ID",
     "measurementId": "",
     "oAuthClientId": "",
     "recaptchaSiteKey": ""
   }
   ```
   *(Review and customize the admin email inside `firestore.rules` before sharing with a class.)*

---

## Optional: Deploying the Real Solidity Contracts

Open the **Contracts** tab in VeriListen to copy **`AttentionToken.sol`** and **`ProofOfListening.sol`**, or deploy them via **Remix IDE** / **Hardhat**:

1. Deploy `AttentionToken.sol` first.
2. Deploy `ProofOfListening.sol`, passing the deployed `AttentionToken` address to the constructor.
3. Call `AttentionToken.setMinter(<ProofOfListeningAddress>)` from the admin wallet so only the verifier contract can mint `ATTN` tokens.
4. Test calls to `submitListeningProof(...)` using the Merkle root, nullifier hash, and signature values printed by the **Interactive Proof Dry-Run** panel in the app.

---

## Project Structure

```text
├── public/
│   ├── mediapipe/               # Self-hosted FaceLandmarker model & WASM runtime
│   ├── icon.svg                 # Brand vector icon
│   └── pwa-*.png / apple-touch-icon.png
├── src/
│   ├── components/
│   │   ├── AttentionCamera.tsx  # Local MediaPipe FaceLandmarker + privacy viewport
│   │   ├── LecturePlayerView.tsx# Student lecture player, alerts & offline queue
│   │   ├── TeacherDashboard.tsx # Analytics, roster table, CSV export & publish modal
│   │   ├── ChainLedgerView.tsx  # Block explorer & SHA-256 chain integrity audit
│   │   ├── SmartContractsView.tsx # Solidity source viewer & interactive dry-run verifier
│   │   ├── Header.tsx           # 3-zone top navigation bar
│   │   ├── PWAInstallButton.tsx # Mobile install prompt & online status hook
│   │   └── ErrorBoundary.tsx
│   ├── data/seedData.ts         # Course modules, roster, Solidity contracts & genesis blocks
│   ├── lib/firebase.ts          # Firebase SDK init, connection test & error wrapper
│   ├── types/lms.ts             # Shared interfaces & validation constants
│   ├── utils/
│   │   ├── headPose.ts          # 3D head-pose matrix & eye-gaze blendshape math
│   │   ├── attentionEngine.ts   # Focus EMA smoother & auto-pause state machine
│   │   ├── proofCrypto.ts       # SHA-256 commitments, Merkle trees & signatures
│   │   ├── ledger.ts            # Deterministic smart contract & block-chain verifier
│   │   ├── audioSynth.ts        # Offline Web Audio lecture playback synthesizer
│   │   ├── storage.ts           # localStorage persistence & offline queue
│   │   ├── headPose.test.ts     # Unit tests for pose/gaze tracking
│   │   └── proofLogic.test.ts   # Unit tests for crypto, attention & ledger
│   ├── App.tsx
│   └── index.css
├── firebase-blueprint.json      # Firestore schema blueprint
├── firestore.rules              # Hardened Firestore security rules
├── vite.config.ts               # Vite + Tailwind v4 + Workbox PWA config
└── package.json
```

---

## Troubleshooting

- **Camera won't start:** Confirm you opened `http://localhost:3000` (not `file://` or plain HTTP IP), grant camera permissions in the browser address bar, and make sure no other app is locking the webcam.
- **Model stuck loading:** Check DevTools → Network to confirm `/mediapipe/face_landmarker.task` and `/mediapipe/wasm/vision_wasm_internal.wasm` return `200 OK`. If missing, re-run the asset commands in Setup Step 3.
- **Head-pose feels too strict or relaxed:** Click **Use Webcam** and switch the **Sensitivity** control between `Strict`, `Balanced`, and `Relaxed`.
- **Service Worker shows stale files:** Open DevTools → Application → Service Workers → **Unregister** and hard-refresh.
- **No sound during playback:** Click **Play Lecture** directly (browsers require a user gesture to start Web Audio) and confirm the mute button is off.
