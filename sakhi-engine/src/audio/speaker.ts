import { ElevenLabsClient, play } from '@elevenlabs/elevenlabs-js';
import { spawn, exec, ChildProcess } from 'child_process';
import path from 'path';
import fs from 'fs';
import util from 'util';
import 'dotenv/config';

const execPromise = util.promisify(exec);

// Voice ID Configuration
const PRIMARY_VOICE_ID = 'hpp4J3VqNfWAUOO0d1Us';

// Lazy-loaded Kokoro / Local ONNX TTS instance
let kokoroTTSInstance: any = null;
let kokoroWarmingUp = false;

// Track active playback process for abort
let activePlaybackProcess: ChildProcess | null = null;

export function cleanTextForTTS(text: string): string {
  return text
    .replace(/[*_~`#]/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/^[\s\-*+]+/gm, '')
    .replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '')
    .replace(/\n+/g, '. ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Pre-warm the Kokoro TTS model into memory on engine startup.
 * Call this once during initialization to avoid cold-start delays.
 */
export async function prewarmTTS(): Promise<void> {
  if (kokoroTTSInstance || kokoroWarmingUp) return;
  kokoroWarmingUp = true;
  
  try {
    const { KokoroTTS } = await import('kokoro-js');
    console.log("⚙️ Pre-warming Kokoro TTS model into memory...");
    kokoroTTSInstance = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", {
      dtype: "q8"
    });
    console.log("✅ Kokoro TTS model loaded and ready.");
  } catch (err: any) {
    console.warn(`⚠️ Kokoro TTS pre-warm failed (${err.message}). Will use Piper fallback.`);
  } finally {
    kokoroWarmingUp = false;
  }
}

/**
 * Split text into speakable sentences for streaming TTS
 */
function splitIntoSentences(text: string): string[] {
  // Split on sentence-ending punctuation, keeping the delimiter
  const raw = text.match(/[^.!?]+[.!?]+|[^.!?]+$/g);
  if (!raw) return [text];
  return raw.map(s => s.trim()).filter(s => s.length > 0);
}

/**
 * Play a WAV file asynchronously using PowerShell SoundPlayer (non-blocking to Node)
 * Returns a ChildProcess so we can kill it for abort
 */
function playWavAsync(wavPath: string): { promise: Promise<void>; process: ChildProcess } {
  const ps = spawn('powershell', [
    '-NoProfile', '-Command',
    `$p = New-Object System.Media.SoundPlayer '${wavPath}'; $p.PlaySync()`
  ], {
    stdio: 'ignore',
    windowsHide: true,
  });

  activePlaybackProcess = ps;

  const promise = new Promise<void>((resolve, reject) => {
    ps.on('close', (code) => {
      if (activePlaybackProcess === ps) activePlaybackProcess = null;
      resolve();
    });
    ps.on('error', (err) => {
      if (activePlaybackProcess === ps) activePlaybackProcess = null;
      reject(err);
    });
  });

  return { promise, process: ps };
}

/**
 * Kill any active playback immediately
 */
export function killPlayback(): void {
  if (activePlaybackProcess) {
    try {
      activePlaybackProcess.kill('SIGTERM');
    } catch {}
    activePlaybackProcess = null;
  }
  // Also kill any orphaned processes
  exec('taskkill /IM mpv.exe /F /T 2>nul', () => {});
  exec('taskkill /IM ffplay.exe /F /T 2>nul', () => {});
}

/**
 * High-quality offline speech synthesis using Kokoro 82M ONNX
 * Now with sentence-level streaming: speaks first sentence while generating the rest
 */
export async function playLocalTTS(text: string, voice: string = 'af_heart', signal?: AbortSignal): Promise<void> {
  const sentences = splitIntoSentences(text);
  
  const tempDir = path.resolve(process.cwd(), '.temp');
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }

  try {
    const { KokoroTTS } = await import('kokoro-js');
    const { WaveFile } = await import('wavefile');

    if (!kokoroTTSInstance) {
      console.log("⚙️ Initializing local device ONNX TTS model into memory...");
      kokoroTTSInstance = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", {
        dtype: "q8"
      });
    }

    // Stream sentences: generate and play concurrently
    for (let i = 0; i < sentences.length; i++) {
      if (signal?.aborted) return;

      const sentence = sentences[i];
      if (!sentence || sentence.trim().length < 2) continue;

      console.log(`🧠 TTS [${i + 1}/${sentences.length}]: "${sentence.substring(0, 50)}..."`);

      const audio = await kokoroTTSInstance.generate(sentence, {
        voice: voice,
        speed: 1.05
      });

      if (signal?.aborted) return;

      const wav = new WaveFile();
      wav.fromScratch(1, audio.sampling_rate, '32f', audio.audio);
      wav.toBitDepth('16');

      const tempWav = path.join(tempDir, `tts_sentence_${i}.wav`);
      fs.writeFileSync(tempWav, wav.toBuffer());

      if (signal?.aborted) return;

      const { promise } = playWavAsync(tempWav);
      await promise;
    }

    return;
  } catch (err: any) {
    console.warn(`⚠️ Local ONNX TTS engine notice (${err.message}). Attempting Piper fallback speaker...`);
    return await playFallbackPiper(text, signal);
  }
}

/**
 * Fallback Piper executable player if ONNX model is uninitialized
 */
async function playFallbackPiper(text: string, signal?: AbortSignal): Promise<void> {
  const piperExecutable = path.resolve(process.cwd(), 'assets', 'piper', 'piper.exe');
  const voiceModel = path.resolve(process.cwd(), 'assets', 'piper', 'voice.onnx');
  const tempDir = path.resolve(process.cwd(), '.temp');
  const tempWav = path.join(tempDir, 'piper_output.wav');

  if (!fs.existsSync(piperExecutable) || !fs.existsSync(voiceModel)) {
    console.warn("⚠️ Local Piper binary not found. Speech completed.");
    return;
  }

  return new Promise((resolve, reject) => {
    const piper = spawn(piperExecutable, [
      '--model', voiceModel,
      '--output_file', tempWav
    ]);

    if (signal) {
      signal.addEventListener('abort', () => {
        piper.kill('SIGTERM');
        resolve();
      }, { once: true });
    }

    piper.stdin.write(text);
    piper.stdin.end();

    piper.on('close', async (code) => {
      if (signal?.aborted) return resolve();
      if (code !== 0) return reject(new Error(`Piper TTS exited with code ${code}`));
      try {
        const { promise } = playWavAsync(tempWav);
        await promise;
        resolve();
      } catch (e: any) {
        reject(new Error(`Windows audio playback failed: ${e.message}`));
      }
    });
  });
}

export async function speak(text: string, signal?: AbortSignal): Promise<void> {
  const cleanText = cleanTextForTTS(text);
  if (!cleanText) return;

  // Abort handler — kill active playback immediately
  if (signal) {
    signal.addEventListener('abort', () => {
      console.log("⏹️ Abort signal received. Terminating speech playback...");
      killPlayback();
    }, { once: true });
  }

  if (signal?.aborted) return;

  const ttsProvider = (process.env.TTS_PROVIDER || 'local').toLowerCase().trim();
  const apiKey = (process.env.ELEVENLABS_API_KEY || '').trim().replace(/^["']|["']$/g, '');

  // Default to local device TTS (Kokoro/Qwen ONNX) unless explicitly requested ElevenLabs cloud
  if (ttsProvider !== 'elevenlabs' || !apiKey || apiKey.length === 0) {
    return await playLocalTTS(cleanText, 'af_heart', signal);
  }

  try {
    console.log(`🗣️ Synthesizing (ElevenLabs Cloud): "${cleanText.substring(0, 50)}..."`);
    const elevenlabs = new ElevenLabsClient({ apiKey });

    const audio = await elevenlabs.textToSpeech.convert(
      PRIMARY_VOICE_ID,
      {
        text: cleanText,
        modelId: 'eleven_flash_v2_5',
        outputFormat: 'mp3_44100_128',
      }
    );

    if (signal?.aborted) return;
    await play(audio);

  } catch (error: any) {
    console.error(`⚠️ Cloud audio synthesis unavailable (${error.message}). Switching to local device TTS engine...`);
    await playLocalTTS(cleanText, 'af_heart', signal);
  }
}