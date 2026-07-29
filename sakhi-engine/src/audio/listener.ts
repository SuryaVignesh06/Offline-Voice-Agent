import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import { whisper } from '@lumen-labs-dev/whisper-node';

export async function listenForInput(silenceSec?: number): Promise<string> {
  return new Promise((resolve, reject) => {
    // Configurable silence duration (default: 0.35s for ultra-fast response)
    const silenceDuration = silenceSec ?? parseFloat(process.env.VOICE_SILENCE_DURATION || '0.35');
    const silenceDurationStr = silenceDuration.toString();

    console.log(`🎙️ Listening continuously (silence threshold: ${silenceDurationStr}s)...`);

    const soxPath = path.join(process.cwd(), 'assets', 'sox', 'sox.exe');
    const outputPath = path.join(process.cwd(), '.temp', 'input.wav');

    const tempDir = path.join(process.cwd(), '.temp');
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }

    // SoX Silence Filter Arguments:
    // 'silence', '1', '0.04', '0.5%', '1', silenceDurationStr, '0.5%'
    const soxProcess = spawn(soxPath, [
      '-t', 'waveaudio', 'default',
      '-b', '16',
      '-c', '1',
      '-e', 'signed-integer',
      '-r', '16000',
      outputPath,
      'silence', '1', '0.04', '0.5%', '1', silenceDurationStr, '0.5%'
    ]);

    soxProcess.stderr.on('data', (data) => {
      const msg = data.toString().toLowerCase();
      if (msg.includes('error') || msg.includes('fail')) {
        console.error("SoX Engine Log:", msg);
      }
    });

    soxProcess.on('error', (err: Error) => {
      console.error("Failed to start SoX:", err.message);
      reject(err);
    });

    // Triggered automatically when silence is detected after speech
    soxProcess.on('close', async (code) => {
      if (code !== 0) {
        return reject(new Error(`SoX process exited with code ${code}`));
      }

      console.log("⚡ Voice pause detected. Processing audio...");

      try {
        // Resolve model path dynamically relative to node_modules or fallback
        const defaultModelPath = path.resolve(
          process.cwd(),
          'node_modules/@lumen-labs-dev/whisper-node/lib/whisper.cpp/models/ggml-base.en.bin'
        );
        const modelPath = process.env.WHISPER_MODEL_PATH || defaultModelPath;

        const transcript = await whisper(outputPath, {
          modelPath
        });

        let text = "";
        if (Array.isArray(transcript)) {
          text = transcript.map(t => t.speech).join(' ').trim();
        } else {
          text = String(transcript).trim();
        }

        resolve(text);
      } catch (err) {
        console.error("Whisper Transcription Error:", err);
        reject(err);
      }
    });
  });
}