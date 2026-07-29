import { listenForInput } from './audio/listener.js';
import { speak, prewarmTTS, killPlayback } from './audio/speaker.js';
import { routeIntent, setForcedOffline, isForcedOffline } from './core/router.js';
import { WebSocketServer, WebSocket } from 'ws';

import fs from 'fs';
import path from 'path';

// 🔒 FREEZE PROCESS WORKING DIRECTORY
const initialCwd = process.cwd();
process.cwd = () => initialCwd;

// 🛠️ ENSURE BINARY EXECUTABLES (whisper-cli.exe, sox.exe) ARE ON PATH
const whisperWin64 = path.resolve(initialCwd, 'node_modules/@lumen-labs-dev/whisper-node/lib/whisper.cpp/Win64');
const whisperBlasWin64 = path.resolve(initialCwd, 'node_modules/@lumen-labs-dev/whisper-node/lib/whisper.cpp/BlasWin64');
const soxDir = path.resolve(initialCwd, 'assets', 'sox');

process.env.PATH = `${whisperWin64};${whisperBlasWin64};${soxDir};${process.env.PATH || ''}`;

// 🛡️ SHOCK ABSORBER FOR BARGE-IN INTERRUPTIONS & UNCAUGHT EXCEPTIONS
process.on('uncaughtException', (err: any) => {
  if (err.code === 'EOF' || err.code === 'EPIPE') {
    console.log("⚡ [System] Audio stream cleanly severed by user interruption.");
    return;
  }
  console.error("Fatal Uncaught Exception:", err);
});

const PORT = Number(process.env.WS_PORT) || 8080;
const wss = new WebSocketServer({ port: PORT });
console.log(`📡 [WebSocket] Sakhi Voice Server started on port ${PORT}`);

// ============================================================
// UTILITY FUNCTIONS
// ============================================================

function getCleanEnv(key: string): string {
  const val = process.env[key] || '';
  return val.trim().replace(/^["']|["']$/g, '');
}

function updateDotEnv(keys: Record<string, string>) {
  try {
    const envPath = path.resolve(process.cwd(), '.env');
    let envContent = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';
    let envLines = envContent.split('\n');

    for (const [key, value] of Object.entries(keys)) {
      if (value === undefined || value === null) continue;
      const cleanVal = String(value).trim().replace(/^["']|["']$/g, '');

      // Prevent empty payload from wiping existing valid environment keys
      if (!cleanVal && getCleanEnv(key)) {
        continue;
      }

      process.env[key] = cleanVal;

      const keyRegex = new RegExp(`^${key}\\s*=`, 'i');
      const lineIndex = envLines.findIndex(l => keyRegex.test(l.trim()));
      const formattedLine = `${key}="${cleanVal}"`;

      if (lineIndex >= 0) {
        envLines[lineIndex] = formattedLine;
      } else {
        envLines.push(formattedLine);
      }
    }

    fs.writeFileSync(envPath, envLines.filter(l => l.trim()).join('\n') + '\n', 'utf8');
    console.log("🔑 [Config] Successfully saved updated API keys to .env");
  } catch (err: any) {
    console.error("⚠️ [Config] Error persisting keys to .env:", err.message);
  }
}

// ============================================================
// WEBSOCKET BROADCASTING
// ============================================================

function broadcastState(status: string, message: string = "") {
  const payload = JSON.stringify({ status, message, forcedOffline: isForcedOffline() });
  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      try {
        client.send(payload);
      } catch (e: any) {
        console.error("Broadcast state error:", e.message);
      }
    }
  });
}

/**
 * Stream partial transcript to UI for live captions
 */
function broadcastTranscript(text: string) {
  const payload = JSON.stringify({ type: 'transcript_partial', text });
  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      try { client.send(payload); } catch {}
    }
  });
}

/**
 * Stream AI response chunks to UI for live streaming display
 */
function broadcastAIChunk(chunk: string) {
  const payload = JSON.stringify({ type: 'ai_response_chunk', chunk });
  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      try { client.send(payload); } catch {}
    }
  });
}

function getKeyStatusPayload() {
  const gKey = getCleanEnv('GEMINI_API_KEY');
  const eKey = getCleanEnv('ELEVENLABS_API_KEY');
  const oKey = getCleanEnv('OPENROUTER_API_KEY') || getCleanEnv('OPEN_ROUTER_API_KEY');
  const sDur = getCleanEnv('VOICE_SILENCE_DURATION') || "0.35";

  return JSON.stringify({
    status: "key_status",
    forcedOffline: isForcedOffline(),
    keys: {
      gemini: Boolean(gKey.length > 0),
      elevenlabs: Boolean(eKey.length > 0),
      openrouter: Boolean(oKey.length > 0),
      silenceDuration: sDur
    },
    keyValues: {
      gemini: gKey,
      elevenlabs: eKey,
      openrouter: oKey,
      silenceDuration: sDur
    }
  });
}

function broadcastKeyStatus() {
  const payload = getKeyStatusPayload();
  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      try { client.send(payload); } catch (e: any) {
        console.error("Broadcast key status error:", e.message);
      }
    }
  });
}

// ============================================================
// TEXT INPUT QUEUE (from UI)
// ============================================================
let textInputQueue: string[] = [];

// ============================================================
// WEBSOCKET CONNECTION HANDLER
// ============================================================

wss.on('connection', (ws) => {
  console.log("🔌 UI Client connected to Sakhi WebSocket.");
  
  // Send current key status upon connection
  ws.send(getKeyStatusPayload());

  ws.on('message', (data) => {
    try {
      const parsed = JSON.parse(data.toString());
      
      if (parsed.type === 'SET_API_KEYS' && parsed.keys) {
        console.log("🔑 Dynamic API Key update received from UI");
        updateDotEnv(parsed.keys);
        broadcastKeyStatus();
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ status: "config_saved", message: "API keys updated successfully." }));
        }
      } else if (parsed.type === 'SET_OFFLINE_MODE') {
        const mode = Boolean(parsed.offline);
        setForcedOffline(mode);
        broadcastKeyStatus();
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ status: "config_saved", message: `Offline mode updated to ${mode}` }));
        }
      } else if (parsed.type === 'GET_KEY_STATUS') {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(getKeyStatusPayload());
        }
      } else if (parsed.type === 'TEXT_INPUT' && parsed.text) {
        // User typed a message from the UI text input
        console.log(`⌨️ [UI Text Input]: "${parsed.text}"`);
        textInputQueue.push(parsed.text.trim());
      } else if (parsed.type === 'STOP_SPEAKING') {
        // User wants to interrupt/stop current speech
        console.log("⏹️ [UI] Stop speaking requested");
        killPlayback();
      }
    } catch (e: any) {
      console.error("WebSocket payload error:", e.message);
    }
  });

  ws.on('error', (err) => {
    console.error("WebSocket client socket error:", err.message);
  });
});

wss.on('error', (err: any) => {
  console.error("⚡ WebSocket Server Error:", err.message);
});

// ============================================================
// SPEECH VALIDATION & ECHO CANCELLATION
// ============================================================

function isValidSpeech(text: string): boolean {
  if (!text) return false;
  const clean = text.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!clean || clean.length < 3) return false;
  if (clean.includes('blankaudio') || clean.includes('inaudible') || clean.includes('music') || clean.includes('noise')) return false;
  return true;
}

// ECHO CANCELLATION ALGORITHM
function isEcho(heardText: string, spokenText: string): boolean {
  const heardWords = heardText.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(w => w.length > 2);
  const spokenWords = spokenText.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(w => w.length > 2);

  if (heardWords.length === 0) return false;

  let matches = 0;
  for (const word of heardWords) {
    if (spokenWords.includes(word)) matches++;
  }

  const similarity = matches / heardWords.length;
  return similarity > 0.3;
}

// ============================================================
// MAIN AGENT LOOP
// ============================================================

async function startAgent() {
  console.log("⚡ Sakhi Voice Engine Active...");
  
  // Pre-warm TTS model in background (don't await — let it warm while waiting for first input)
  prewarmTTS().catch(err => console.warn("TTS prewarm warning:", err.message));

  let interruptedText = "";

  while (true) {
    try {
      let text = "";

      // Check text input queue first (from UI)
      if (textInputQueue.length > 0) {
        text = textInputQueue.shift()!;
        console.log(`⌨️ Processing UI text input: "${text}"`);
      } else if (interruptedText) {
        text = interruptedText;
        interruptedText = "";
      } else {
        broadcastState("listening");
        text = await listenForInput();
      }

      const cleaned = text.trim();
      if (!isValidSpeech(cleaned)) continue;

      console.log(`🗣️ Transcribed User Input: "${cleaned}"`);
      
      // Broadcast the full user transcript to UI
      broadcastTranscript(cleaned);
      broadcastState("thinking", cleaned);

      // Route intent with streaming callback to push AI chunks to UI
      let fullResponse = '';
      const response = await routeIntent(cleaned, (chunk: string) => {
        fullResponse += chunk;
        broadcastAIChunk(chunk);
      });

      // If streaming didn't populate fullResponse, use the final text
      if (!fullResponse) {
        fullResponse = response.text;
        broadcastAIChunk(response.text);
      }

      broadcastState("speaking", fullResponse);

      const abortController = new AbortController();
      let speechFinished = false;

      const speakTask = speak(fullResponse, abortController.signal)
        .then(() => {
          speechFinished = true;
          return "SPEECH_COMPLETED";
        })
        .catch(() => {
          speechFinished = true;
          return "SPEECH_COMPLETED";
        });

      const listenTask = async () => {
        while (!speechFinished) {
          const heard = await listenForInput();
          if (speechFinished) return "SPEECH_COMPLETED";
          if (!isValidSpeech(heard)) continue;

          if (isEcho(heard, fullResponse)) {
            console.log(`[Echo Filter] Ignored speaker echo: "${heard}"`);
            continue;
          } else {
            console.log(`🛑 [Barge-In] Interruption detected: "${heard}"`);
            return heard;
          }
        }
        return "SPEECH_COMPLETED";
      };

      const winner = await Promise.race([speakTask, listenTask()]);

      if (winner !== "SPEECH_COMPLETED" && !speechFinished) {
        abortController.abort();
        interruptedText = winner as string;
        broadcastState("thinking", "Interrupted. Processing new input...");
      } else {
        speechFinished = true;
        interruptedText = "";
        broadcastState("idle");
      }

    } catch (error: any) {
      console.error("Loop Error:", error);
      broadcastState("error", "System crash detected.");
      await new Promise(resolve => setTimeout(resolve, 3000));
    }
  }
}

startAgent();