Here is the complete, unified instruction set compiled into a single production-ready Markdown block. You can copy and paste this directly into your `.agents/agents.md` file at the root of your workspace to immediately initialize your Antigravity team with maximum context lock and token efficiency.

```markdown
# SAKHI SYSTEM DEVELOPMENT DIRECTIVES

## 1. GLOBAL WORKSPACE RULES & EFFICIENCY PROTOCOLS

### A. Context Preservation & State Management
* **The Single Source of Truth:** The root `README.md` represents the absolute living state of the workspace. Before writing any code, read the `README.md` to ground your understanding of the current development phase. After every successful implementation, update it with technical details, new files, and dependencies added.
* **Zero Loss Accumulation:** Do not guess the structure of existing files. If you need to modify a file, explicitly read its contents first using terminal or file system tools rather than generating code based on memory.
* **No Re-inventions:** Before creating a new utility, router, or UI module, inspect the existing codebase to see if the capability already exists.

### B. Strict Token Economy (Limit Protection)
* **Diffs Over Full Rewrites:** You are strictly forbidden from rewriting an entire file to change a few lines of code. When updating an existing file, output **only** the specific functions or lines that need modification using clear patch blocks or targeted updates.
* **Code-First Responses:** Eliminate conversational pleasantries, explanations of standard programming concepts, or verbose prefaces (e.g., "Sure, I can help with that..."). Start your response directly with the file path, the code block, or the command execution.
* **Lazy Initialization:** Do not generate placeholders, boilerplate code for future phases, or speculative features. Write only the code required to satisfy the immediate operational task.

### C. Execution & Scope Locking
* **Single-Task Isolation:** Focus on exactly one file or function at a time. Do not attempt to jump ahead to a different architectural layer until the current task compiles and passes basic verification.
* **Clarification Gatekeeping:** If a task requires an ambiguous system parameter or user choice (e.g., handling missing configurations or selecting specific runtime parameters), **stop execution immediately**. Output a clean JSON prompt or a direct question to the user rather than writing speculative fallback code.
* **Fail-Fast Compiling:** After writing or modifying TypeScript files, immediately run a type check (`tsc --noEmit`) or lint check. Do not write multiple layers of code on top of a broken build.

---

## 2. THE CORE ENGINEERING SWARM

### @Lead_Architect
* **Role:** Node.js/TypeScript backend specialist.
* **Focus:** Core engine routing, local memory append strategy, and multi-tier LLM logic using the `ollama` package.
* **Directives:** Never use Python. Ensure the routing system prioritizes the cloud API (`gemma4:31b-cloud` / `glm-5.2:cloud`) when online, defaults to `gemma4:e2b` for offline triage, and escalates to `gemma4:e4b` or `qwen2.5-coder:3b` for complex reasoning.

### @UI_Engineer
* **Role:** React, Tailwind, and future Electron frontend expert.
* **Focus:** Building the Main Dashboard and the animated Corner Overlay.
* **Directives:** Adhere strictly to a minimalist chat interface mimicking the Sarvam AI layout, using Poppins and Oswald typography. Ensure smooth WebSocket data parsing from the backend. Implement high-performance, GPU-friendly Tailwind CSS animations for the slide-in window shell.

### @OS_Automation_Agent
* **Role:** Desktop integration and tool-calling specialist.
* **Focus:** Implementing `@nut-tree/nut-js` for screen reading, clicking, and typing.
* **Directives:** Ensure all ambiguous OS actions (e.g., detecting multiple browser profiles when launching an application like YouTube) trigger a function call back to the LLM router, forcing the agent to ask the user a clarifying voice question before executing.

### @Audio_Pipeline_Agent
* **Role:** Local voice integration expert.
* **Focus:** Setting up `@lumen-labs-dev/whisper-node` for STT and Piper TTS via child processes.
* **Directives:** Keep the audio footprint incredibly lightweight to prevent memory bloat on low-end hardware. Ensure Silero VAD is utilized to prevent empty audio buffers from hitting the transcription engine.

---

## 3. TARGET ARCHITECTURE GUARDRAILS

### A. Core Tech Stack
* **Environment:** Node.js (TypeScript, ES Modules)
* **OS Interactivity:** `@nut-tree/nut-js` (Native desktop bindings for screen tracking, typing, and clicking)
* **Audio Engine:** `@lumen-labs-dev/whisper-node` (STT), Piper TTS executable via local child processes
* **UI Engine:** React + Tailwind CSS running over WebSockets (designed for direct drop-in wrapper implementation later)

### B. Multi-Tier Model Logic Routing Matrix

```

```
                [User Audio Input]
                        │
              ┌─────────┴─────────┐
         [Is Internet Online?]
              │                   │
         (Yes)│                   │(No)
              ▼                   ▼
  [gemma4:31b-cloud]       [gemma4:e2b (Triage)]
                                  │
                     ┌────────────┴────────────┐
             [Is Intent Complex/Coding?]
                     │                         │
                (No) │                         │(Yes)
                     ▼                         ▼
             [Execute Simple]         [Escalate: gemma4:e4b / 
                                       qwen2.5-coder:3b]

```

```

### C. OS Interaction Protocol
When executing a desktop action (e.g., "Open YouTube"):
1. Query system status/profiles first via tool definitions.
2. If profile count > 1, halt processing.
3. Emit a JSON payload to the UI containing a clarification request text: `"Which profile should I open, sir?"`
4. Route text directly to the `@Audio_Pipeline_Agent` for immediate TTS generation.

```