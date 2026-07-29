# MISSION: SAKHI - PHASE 2 (The Audio Pipeline)

## Objective
Implement local, offline-first voice interaction for the `sakhi-engine`. You will build the `listener.ts` (Speech-to-Text) and `speaker.ts` (Text-to-Speech) modules, then wire them into the multi-tier router built in Phase 1.

## Operational Constraints
- **Strict Adherence to [.agents/rules/efficiency.md]:** Output diffs only when modifying existing files. Do not rewrite `router.ts` or `memory.ts`.
- **Performance:** Ensure no memory leaks in the audio buffering. 
- **Dependencies:** `@lumen-labs-dev/whisper-node`, `node-record-lpcm16` (for mic access), `play-sound` (for audio playback).

## Step-by-Step Execution Plan

### Step 1: Install Audio Dependencies
1. Run the following command in the `sakhi-engine` directory:
   `npm install @lumen-labs-dev/whisper-node node-record-lpcm16 play-sound`
2. Install types:
   `npm install --save-dev @types/node-record-lpcm16`

### Step 2: Implement the Listener (`src/audio/listener.ts`)
Create a module to capture microphone input and transcribe it using Whisper.
- **Recording Logic:** Use `node-record-lpcm16` to record audio to a temporary `input.wav` file in a `.temp/` directory. 
- **Transcription Logic:** Import `whisper` from `@lumen-labs-dev/whisper-node`. Await the transcription of `input.wav`.
- **Interface:** Export a function `async function listenForInput(durationMs: number = 5000): Promise<string>` that records for the specified duration, stops, transcribes, cleans up the temp file, and returns the transcribed text.

### Step 3: Implement the Speaker (`src/audio/speaker.ts`)
Create a module to synthesize and play text using Piper TTS via Node's native `child_process`.
- **Assumption:** A compiled `piper` binary and a `.onnx` voice model are stored in an `assets/piper/` directory at the project root. (Use relative paths).
- **Execution Logic:** Use `util.promisify(exec)` to run Piper via shell: 
  `echo "${text}" | ./assets/piper/piper --model ./assets/piper/voice.onnx --output_file .temp/output.wav`
- **Playback Logic:** Use `play-sound` to play the generated `.temp/output.wav` file.
- **Interface:** Export a function `async function speak(text: string): Promise<void>`.

### Step 4: Wire the Loop (`src/index.ts`)
Modify the Phase 1 entry point script to create a continuous voice loop.
1. Import `listenForInput` and `speak`.
2. Import `routeIntent` from Phase 1.
3. Write an asynchronous `startAgent()` function:
   - Trigger `listenForInput()`.
   - Log the transcribed user text.
   - Pass the text to `routeIntent(text)`.
   - Pass the generated response text to `speak(responseText)`.
   - Loop back to listening.

### Step 5: Update State & Documentation
1. Update `README.md` to document the new `src/audio` architecture.
2. Add a setup note in the README instructing the user to download the Piper binary and a voice model into the `assets/piper/` folder, and to ensure `sox` is installed on their OS (required by `node-record-lpcm16`).
