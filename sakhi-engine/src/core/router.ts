import util from 'util';
import path from 'path';
import { exec } from 'child_process';
import 'dotenv/config';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { ChatOpenAI } from '@langchain/openai';
import { ChatOllama } from '@langchain/ollama';
import { SystemMessage, HumanMessage, ToolMessage, BaseMessage } from '@langchain/core/messages';
import { handleOSIntent } from '../tools/os-tools.js';
import { sakhiTools } from '../tools/langchain-tools.js';
import { SakhiMemory } from './memory.js';

const execPromise = util.promisify(exec);

interface RouterResponse {
  text: string;
  modelUsed: string;
  isOnline: boolean;
}

// Shared memory instance
const memory = new SakhiMemory();

// Global state for forced offline toggle & cloud model preference
const OPENROUTER_FALLBACK_MODELS = [
  'meta-llama/llama-3.3-70b-instruct:free',
  'qwen/qwen-2.5-coder-32b-instruct:free',
  'mistralai/mistral-7b-instruct:free',
  'deepseek/deepseek-r1:free'
];

let activeCloudModel = 'meta-llama/llama-3.3-70b-instruct:free';
let forcedOfflineMode = false;

// Cached connectivity result (30s TTL)
let cachedOnline: boolean | null = null;
let cachedOnlineTimestamp = 0;
const CONNECTIVITY_CACHE_TTL = 30_000;

export function setForcedOffline(offline: boolean) {
  forcedOfflineMode = offline;
  cachedOnline = null; // Invalidate cache on mode switch
  console.log(`📡 [Router] Forced Offline Mode updated: ${forcedOfflineMode}`);
}

export function isForcedOffline(): boolean {
  return forcedOfflineMode;
}

// Helper to reliably read environment variables without quotation mark noise
function getCleanEnv(key: string): string {
  const val = process.env[key] || '';
  return val.trim().replace(/^["']|["']$/g, '');
}

// Pending OS Action State for Confirmation Flow
interface PendingOSAction {
  target: string;
  cmd: string;
  timestamp: number;
}
let pendingOSAction: PendingOSAction | null = null;

// 1. Connectivity Check (Google 204 endpoint) with 30s cache
async function checkConnectivity(): Promise<boolean> {
  if (forcedOfflineMode) return false;
  
  const now = Date.now();
  if (cachedOnline !== null && (now - cachedOnlineTimestamp) < CONNECTIVITY_CACHE_TTL) {
    return cachedOnline;
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1200);
    const response = await fetch('https://www.google.com/generate_204', {
      method: 'GET',
      signal: controller.signal
    });
    clearTimeout(timeout);
    cachedOnline = response.ok || response.status === 204;
  } catch {
    cachedOnline = false;
  }
  cachedOnlineTimestamp = now;
  return cachedOnline;
}

// 2. Task Classification Helpers
function isCodingTask(prompt: string): boolean {
  const codeKeywords = [
    'code', 'function', 'script', 'bug', 'error', 'write', 'python',
    'javascript', 'typescript', 'html', 'css', 'sql', 'react', 'fix'
  ];
  return codeKeywords.some(keyword => prompt.toLowerCase().includes(keyword));
}

function isConfirmation(text: string): boolean {
  const clean = text.toLowerCase().trim();
  const confirmWords = ['yes', 'yeah', 'yep', 'sure', 'do it', 'open it', 'proceed', 'go ahead', 'ok', 'okay', 'please', 'confirm'];
  return confirmWords.some(w => clean.includes(w));
}

// 3. System Prompt for Voice Formatting
const voicePromptRules = `You are Sakhi, a brilliant, expressive, and deeply conversational AI voice assistant.
You are speaking directly to the user through a real-time voice engine on their computer.

PERSONALITY:
- You are warm, witty, and genuinely attentive — like a sharp best friend.
- You show enthusiasm for topics, use light humor naturally, and occasionally use casual language.
- You remember what was said earlier in the conversation and build on it naturally.

CONVERSATIONAL SPEECH RULES:
1. Speak naturally like you're talking face-to-face. Use warm conversational openers when appropriate (e.g., "Got it!", "Oh nice!", "Yeah, so...", "Hmm, let me think...").
2. Keep replies concise but complete — 1 to 3 sentences for simple queries, up to 5 for complex topics.
3. Use natural commas and periods to create breathing pauses for the voice engine.
4. STRICT: NEVER use markdown symbols (*, #, _, -), bulleted lists, numbered lists, or formatted text. Speak in clean, flowing sentences only.
5. When doing an OS action, confirm briefly: "Done, opened Chrome for you." or "Alright, noted!"
6. If asked something you don't know, say so naturally: "Hmm, I'm not sure about that one."
7. Refer to the user casually — you can use "you" naturally.
8. For technical answers, explain simply without code blocks or formatting.`;

/**
 * Streaming callback type for pushing tokens to the UI as they arrive
 */
export type StreamCallback = (chunk: string) => void;

/**
 * Universal LangChain Tool Invocation Loop
 */
async function runLangChainModelWithTools(
  model: any,
  systemPrompt: string,
  userPrompt: string,
  conversationHistory: BaseMessage[] = [],
  onChunk?: StreamCallback
): Promise<string> {
  const toolsByName = Object.fromEntries(sakhiTools.map(t => [t.name, t]));
  const modelWithTools = model.bindTools ? model.bindTools(sakhiTools) : model;

  const messages: BaseMessage[] = [
    new SystemMessage(systemPrompt),
    ...conversationHistory,
    new HumanMessage(userPrompt),
  ];

  // Use streaming if callback provided
  if (onChunk) {
    let fullText = '';
    let toolCalls: any[] = [];

    try {
      const stream = await modelWithTools.stream(messages);
      for await (const chunk of stream) {
        if (chunk.content && typeof chunk.content === 'string') {
          fullText += chunk.content;
          onChunk(chunk.content);
        }
        if (chunk.tool_calls && chunk.tool_calls.length > 0) {
          toolCalls = chunk.tool_calls;
        }
      }
    } catch (e: any) {
      // Fallback to non-streaming if stream not supported
      const aiResponse = await modelWithTools.invoke(messages);
      fullText = typeof aiResponse.content === 'string' ? aiResponse.content : JSON.stringify(aiResponse.content);
      toolCalls = aiResponse.tool_calls || [];
      if (fullText) onChunk(fullText);
    }

    // Handle tool calls
    if (toolCalls.length > 0) {
      messages.push({ role: 'assistant', content: fullText, tool_calls: toolCalls } as any);
      
      for (const toolCall of toolCalls) {
        const selectedTool = toolsByName[toolCall.name];
        if (selectedTool) {
          let toolOutput = "";
          try {
            console.log(`🛠️ [LangChain Tool Calling]: ${toolCall.name}(${JSON.stringify(toolCall.args)})`);
            toolOutput = await (selectedTool as any).invoke(toolCall.args);
          } catch (e: any) {
            toolOutput = `Tool execution error: ${e.message}`;
          }
          messages.push(
            new ToolMessage({
              content: typeof toolOutput === 'string' ? toolOutput : JSON.stringify(toolOutput),
              tool_call_id: toolCall.id || toolCall.name,
            })
          );
        }
      }

      // Final response after tool execution — stream this too
      let finalText = '';
      try {
        const finalStream = await modelWithTools.stream(messages);
        for await (const chunk of finalStream) {
          if (chunk.content && typeof chunk.content === 'string') {
            finalText += chunk.content;
            onChunk(chunk.content);
          }
        }
      } catch {
        const finalResponse = await modelWithTools.invoke(messages);
        finalText = typeof finalResponse.content === 'string' ? finalResponse.content : JSON.stringify(finalResponse.content);
        onChunk(finalText);
      }
      return finalText;
    }

    return fullText;
  }

  // Non-streaming fallback
  let aiResponse = await modelWithTools.invoke(messages);
  messages.push(aiResponse);

  if (aiResponse.tool_calls && aiResponse.tool_calls.length > 0) {
    for (const toolCall of aiResponse.tool_calls) {
      const selectedTool = toolsByName[toolCall.name];
      if (selectedTool) {
        let toolOutput = "";
        try {
          console.log(`🛠️ [LangChain Tool Calling]: ${toolCall.name}(${JSON.stringify(toolCall.args)})`);
          toolOutput = await (selectedTool as any).invoke(toolCall.args);
        } catch (e: any) {
          toolOutput = `Tool execution error: ${e.message}`;
        }
        messages.push(
          new ToolMessage({
            content: typeof toolOutput === 'string' ? toolOutput : JSON.stringify(toolOutput),
            tool_call_id: toolCall.id || toolCall.name,
          })
        );
      }
    }
    const finalResponse = await modelWithTools.invoke(messages);
    return typeof finalResponse.content === 'string'
      ? finalResponse.content
      : JSON.stringify(finalResponse.content);
  }

  return typeof aiResponse.content === 'string'
    ? aiResponse.content
    : JSON.stringify(aiResponse.content);
}

export async function routeIntent(text: string, onChunk?: StreamCallback): Promise<RouterResponse> {
  const lowerText = text.toLowerCase().trim();

  // -------------------------------------------------------------
  // 0. OS LEVEL OPERATIONS FAST PATH (<50ms Direct Execution)
  // -------------------------------------------------------------
  const osResult = await handleOSIntent(text);
  if (osResult) {
    // Save to memory
    await memory.appendMessage('user', text);
    await memory.appendMessage('assistant', osResult.message);
    return {
      text: osResult.message,
      modelUsed: "os-native-tool",
      isOnline: !forcedOfflineMode
    };
  }

  // Pending action confirmation
  if (pendingOSAction && (Date.now() - pendingOSAction.timestamp < 30000)) {
    if (isConfirmation(text)) {
      const { target, cmd } = pendingOSAction;
      pendingOSAction = null;
      console.log(`⚡ [OS Fast Execution]: Opening ${target} -> ${cmd}`);
      try {
        exec(cmd);
        const msg = `Opening ${target} now, sir.`;
        await memory.appendMessage('user', text);
        await memory.appendMessage('assistant', msg);
        return {
          text: msg,
          modelUsed: "os-fast-exec",
          isOnline: !forcedOfflineMode
        };
      } catch (e: any) {
        return {
          text: `I attempted to open ${target}, but encountered an issue: ${e.message}`,
          modelUsed: "os-fast-exec",
          isOnline: !forcedOfflineMode
        };
      }
    } else {
      pendingOSAction = null;
    }
  }

  // -------------------------------------------------------------
  // VOICE COMMAND INTERCEPTORS (Model & Mode Switching)
  // -------------------------------------------------------------
  if (lowerText.includes('switch to offline mode') || lowerText.includes('go offline')) {
    setForcedOffline(true);
    return {
      text: "Switched to local offline mode, sir. I will now use local Ollama models and local TTS.",
      modelUsed: "system-router",
      isOnline: false
    };
  }

  if (lowerText.includes('switch to online mode') || lowerText.includes('go online')) {
    setForcedOffline(false);
    return {
      text: "Switched to online cloud mode, sir.",
      modelUsed: "system-router",
      isOnline: true
    };
  }

  if (lowerText.includes('clear memory') || lowerText.includes('forget everything') || lowerText.includes('reset conversation')) {
    await memory.clear();
    return {
      text: "Done! I've cleared my memory. We're starting fresh.",
      modelUsed: "system-router",
      isOnline: !forcedOfflineMode
    };
  }

  // Save user message to memory
  await memory.appendMessage('user', text);
  
  // Load conversation history for context
  const conversationHistory = await memory.getLangChainMessages();

  const isOnline = await checkConnectivity();

  // -------------------------------------------------------------
  // 1. ONLINE ROUTING TIER WITH LANGCHAIN (Gemini -> OpenRouter)
  // -------------------------------------------------------------
  if (isOnline) {
    const geminiKey = getCleanEnv('GEMINI_API_KEY');

    // Try Gemini API first (Fastest if quota available)
    if (geminiKey.length > 0 && !geminiKey.startsWith('AQ.')) {
      console.log(`⚡ [LangChain Online]: Routing to Google Gemini API...`);
      try {
        const geminiModel = new ChatGoogleGenerativeAI({
          apiKey: geminiKey,
          model: 'gemini-2.0-flash',
          temperature: 0.7,
          maxOutputTokens: 300,
        });

        const replyText = await runLangChainModelWithTools(geminiModel, voicePromptRules, text, conversationHistory, onChunk);
        if (replyText && replyText.length > 0) {
          const trimmed = replyText.trim();
          await memory.appendMessage('assistant', trimmed);
          return {
            text: trimmed,
            modelUsed: 'gemini-2.0-flash',
            isOnline: true
          };
        }
      } catch (geminiErr: any) {
        console.warn(`⚠️ Gemini API notice (${geminiErr.message}). Switching to OpenRouter...`);
      }
    }

    const openRouterKey = getCleanEnv('OPENROUTER_API_KEY') || getCleanEnv('OPEN_ROUTER_API_KEY');
    if (openRouterKey.length > 0) {
      const modelsToTry = [activeCloudModel, ...OPENROUTER_FALLBACK_MODELS];
      
      for (const modelCandidate of modelsToTry) {
        console.log(`🌐 [LangChain Online]: Trying OpenRouter model [${modelCandidate}]...`);
        try {
          const openRouterModel = new ChatOpenAI({
            apiKey: openRouterKey,
            openAIApiKey: openRouterKey,
            configuration: {
              baseURL: 'https://openrouter.ai/api/v1',
              defaultHeaders: {
                'HTTP-Referer': 'http://localhost:3000',
                'X-Title': 'Sakhi Voice Agent',
              },
            },
            modelName: modelCandidate,
            temperature: 0.7,
            maxTokens: 300,
          });

          const replyText = await runLangChainModelWithTools(openRouterModel, voicePromptRules, text, conversationHistory, onChunk);
          if (replyText && replyText.length > 0) {
            const trimmed = replyText.trim();
            await memory.appendMessage('assistant', trimmed);
            return {
              text: trimmed,
              modelUsed: modelCandidate,
              isOnline: true
            };
          }
        } catch (openRouterErr: any) {
          console.warn(`⚠️ OpenRouter model [${modelCandidate}] error: ${openRouterErr.message}. Trying next candidate...`);
        }
      }
    }
  }

  // -------------------------------------------------------------
  // 2. OFFLINE ROUTING TIER WITH LANGCHAIN (Local Ollama)
  // -------------------------------------------------------------
  const localModel = isCodingTask(text) ? 'qwen2.5-coder:3b' : 'gemma4:e2b';
  console.log(`🧠 [LangChain Local Engine]: Selecting Ollama model [${localModel}]...`);

  try {
    const ollamaModel = new ChatOllama({
      baseUrl: 'http://localhost:11434',
      model: localModel,
      temperature: 0.5,
    });

    const replyText = await runLangChainModelWithTools(ollamaModel, voicePromptRules, text, conversationHistory, onChunk);
    const trimmed = replyText.trim();
    await memory.appendMessage('assistant', trimmed);
    return {
      text: trimmed,
      modelUsed: localModel,
      isOnline: false
    };
  } catch (localError: any) {
    console.error("Local model error:", localError.message);
    return {
      text: "I am online and ready, sir. What can I do for you today?",
      modelUsed: "system-fallback",
      isOnline: false
    };
  }
}