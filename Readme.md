# VoiceAgent (Sakhi System)

## Current Phase: Phase 5 (UI & Visual Presence / Holographic Core) Active

### Overview
This workspace contains the implementation for **Sakhi (Jarvis)**, an intelligent local voice agent. The system prioritizes lightweight execution, robust offline triage, and dynamic routing to local or cloud LLMs. With the completion of Phase 5, Sakhi now features a true "Jarvis-like" interactive visual presence, bridging a Node.js backend engine with a high-performance React + Three.js frontend via WebSockets.

### Architecture
* **Backend Environment:** Node.js (TypeScript, ES Modules)
* **Frontend Environment:** React, Vite, Tailwind CSS, Three.js
* **LLM Engine:** Ollama (`gemma4:e2b`, `qwen2.5-coder:3b`) and cloud APIs via OpenRouter
* **Tool Bridge:** Model Context Protocol (MCP) server for local actions
* **State Bridge:** Real-time WebSocket broadcasting (`ws`) for UI syncing

### Implemented Components

#### 1. Core Engine Setup (`sakhi-engine`)
* Initialized Node.js project with `tsconfig.json` (ES2022, NodeNext resolution).
* **WebSocket Broadcaster:** Injected `ws` server into the main event loop (`index.ts`) to stream Sakhi's internal state (listening, thinking, speaking, idle) instantly to the frontend while preserving wake-word and standby functionality.

#### 2. Persistent Local Memory (`sakhi-engine/src/core/memory.ts`)
* Implemented a sliding-window context manager.
* Appends conversation strictly to local `history.json`.

#### 3. Multi-Tier LangChain Model Router (`sakhi-engine/src/core/router.ts`)
* **Connectivity Check:** Automatically pings Google's 204 endpoint to detect internet availability.
* **LangChain Integration:** Uses `@langchain/google-genai` (`ChatGoogleGenerativeAI`), `@langchain/openai` (`ChatOpenAI` for OpenRouter), and `@langchain/ollama` (`ChatOllama`) for smooth model routing and dynamic tool binding.
* **Clean API Key Management:** Sanitizes environment variables and dynamic key updates from UI, removing quote artifacts and instantly reflecting readiness in HUD pills.
* **Offline Triage:** Routes to local small models via Ollama (`gemma4:e2b` / `qwen2.5-coder:3b`).

#### 4. System & MCP LangChain Tools (`sakhi-engine/src/tools/langchain-tools.ts`)
* **System Automation Tools:** Wraps OS capabilities (launching/closing applications, hardware stats, desktop screenshots, PowerShell execution) into native LangChain `DynamicStructuredTool`s.
* **Live Web Scraping (`web_scrape`):** Fetches instant top search results using `cheerio` over DuckDuckGo's HTML structure.

#### 5. Audio Pipeline (`sakhi-engine/src/audio`)
* **Listener & Speaker:** Captures microphone input (Whisper) and synthesizes text (Piper TTS) via local binaries.

#### 6. Audio-Reactive UI Dashboard (`sakhi-ui`)
* **Next.js + Three.js + MediaPipe:** Bootstrapped an Iron Man-inspired control center running independently from the backend with webcam-based hands-free gesture control.
* **The State-Driven Jarvis Orb:** Built a layered 3D wireframe orb using Three.js postprocessing (bloom, chromatic aberration, and noise grain). It dynamically changes color, speed, and size based on WebSocket status updates from the backend:
  - **Idle**: Amber/Orange (default theme)
  - **Listening**: Cyan (slow breathing scale, speed 0.6)
  - **Thinking**: Purple (compressed scale, speed 3.0 spinning)
  - **Speaking**: Emerald Green (expanded scale, rapid speed 1.6 vibration)
  - **Error**: Red (static error state, speed 0.2)
* **Cinematic Live Captions:** Real-time transcription overlay displaying user voice input and AI answers on the HUD.

### Workspace File Structure
```text
VoiceAgent/
├── Readme.md
├── Instructions.md
├── sakhi-engine/                     # BACKEND NODE.JS ENGINE
│   ├── src/
│   │   ├── audio/                    # Whisper STT & Piper TTS scripts
│   │   ├── core/
│   │   │   ├── router.ts             # Multi-tier routing & OpenRouter API
│   │   │   └── memory.ts             # Context management
│   │   ├── tools/
│   │   │   └── mcp-server.ts         # PowerShell & Web Scraping MCP Server
│   │   └── index.ts                  # Main loop & WebSocket Server (Port 8080)
│   ├── assets/                       # Piper TTS binaries & .onnx models
│   ├── history.json                  # Local memory persistence
│   ├── package.json
│   └── tsconfig.json
│
└── sakhi-ui/                         # FRONTEND NEXT.JS + THREE.JS DASHBOARD
    ├── app/
    │   ├── globals.css               # Global Styles & Animations
    │   ├── layout.tsx                # Main Layout wrapper
    │   └── page.tsx                  # Home route (renders JarvisOrb)
    ├── components/
    │   └── JarvisOrb.tsx             # WebSocket connection, HUD UI, and Gesture controls
    ├── lib/
    │   ├── handTracker.ts            # MediaPipe hands-free tracking
    │   └── orbScene.ts               # Core Three.js Orb engine
    ├── package.json
    └── tsconfig.json
```

### Setup Instructions
1. **Backend Engine:**
   - Navigate to `sakhi-engine`, run `npm install`.
   - Setup `assets/piper` binaries and ensure `sox` is installed on your OS.
   - Run `npm run start`.
2. **Frontend UI:**
   - Navigate to `sakhi-ui`, run `npm install`.
   - Run `npm run dev` to launch the Next.js UI dashboard (running on `http://localhost:3000`).

### Next Steps
- Implement Phase 6: Deep OS Automation (`@nut-tree/nut-js` / Computer Use Capabilities).
