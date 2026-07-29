import { DynamicStructuredTool } from "@langchain/core/tools";
import { z } from "zod";
import {
  launchApp,
  closeApp,
  openURL,
  getSystemStats,
  getRunningProcesses,
  takeDesktopScreenshot,
  executePowerShell,
  typeText,
  sendKeyboardShortcut,
} from "./os-tools.js";
import axios from "axios";
import * as cheerio from "cheerio";

/**
 * Web Scraper tool using Cheerio and DuckDuckGo HTML
 */
export async function scrapeWeb(query: string): Promise<string> {
  try {
    const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    const response = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
      timeout: 6000,
    });

    const $ = cheerio.load(response.data);
    const results: string[] = [];

    $('.result__body').slice(0, 3).each((_, element) => {
      const title = $(element).find('.result__title').text().trim();
      const snippet = $(element).find('.result__snippet').text().trim();
      if (title && snippet) {
        results.push(`Title: ${title}\nSnippet: ${snippet}`);
      }
    });

    if (results.length === 0) {
      return `No detailed search results found for "${query}".`;
    }

    return results.join('\n---\n');
  } catch (error: any) {
    return `Web search failed: ${error.message}`;
  }
}

// 1. System Command Tool
export const executeSystemCommandTool = new DynamicStructuredTool({
  name: "execute_system_command",
  description: "Execute a Windows system command or PowerShell command to fetch system information, run scripts, or perform system operations.",
  schema: z.object({
    command: z.string().describe("The exact Windows command or PowerShell code to execute."),
  }),
  func: async ({ command }) => {
    const res = await executePowerShell(command);
    return res.message;
  },
});

// 2. Launch Application Tool
export const launchApplicationTool = new DynamicStructuredTool({
  name: "launch_application",
  description: "Open or launch a desktop application, website, folder, or document on Windows OS. Use this when the user asks to open, launch, start, or run something.",
  schema: z.object({
    target: z.string().describe("The name of the app (e.g. 'chrome', 'notepad', 'calc', 'spotify', 'discord') or file/url path."),
  }),
  func: async ({ target }) => {
    const res = await launchApp(target);
    return res.message;
  },
});

// 3. Close Application Tool
export const closeApplicationTool = new DynamicStructuredTool({
  name: "close_application",
  description: "Close or kill a running desktop application process on Windows. Use when the user asks to close, kill, stop, or quit an app.",
  schema: z.object({
    target: z.string().describe("Process name or app name to terminate (e.g. 'chrome', 'notepad', 'spotify')."),
  }),
  func: async ({ target }) => {
    const res = await closeApp(target);
    return res.message;
  },
});

// 4. Open URL Tool
export const openURLTool = new DynamicStructuredTool({
  name: "open_url",
  description: "Open a URL or website in the default web browser. Use when the user wants to visit a specific website or URL.",
  schema: z.object({
    url: z.string().describe("The URL to open in the browser (e.g. 'https://youtube.com', 'google.com')."),
  }),
  func: async ({ url }) => {
    const res = await openURL(url);
    return res.message;
  },
});

// 5. Get System Stats Tool
export const getSystemStatsTool = new DynamicStructuredTool({
  name: "get_system_stats",
  description: "Retrieve CPU, RAM usage percentage, free memory, and C: drive disk space. Use when user asks about system performance or resource usage.",
  schema: z.object({}),
  func: async () => {
    const res = await getSystemStats();
    return res.message;
  },
});

// 6. Take Desktop Screenshot Tool
export const takeScreenshotTool = new DynamicStructuredTool({
  name: "take_desktop_screenshot",
  description: "Capture a full desktop screenshot and save it locally.",
  schema: z.object({}),
  func: async () => {
    const res = await takeDesktopScreenshot();
    return res.message;
  },
});

// 7. Live Web Search Tool
export const webSearchTool = new DynamicStructuredTool({
  name: "web_search",
  description: "Search the web for up-to-date live information, news, current events, weather, sports scores, or documentation. Use this when you need to look something up that you don't know.",
  schema: z.object({
    query: z.string().describe("Search query term."),
  }),
  func: async ({ query }) => {
    return await scrapeWeb(query);
  },
});

// 8. Type Text Tool
export const typeTextTool = new DynamicStructuredTool({
  name: "type_text",
  description: "Type text into the currently focused application using keyboard automation. Use when the user asks you to type something.",
  schema: z.object({
    text: z.string().describe("The text to type into the active application."),
  }),
  func: async ({ text }) => {
    const res = await typeText(text);
    return res.message;
  },
});

// 9. Keyboard Shortcut Tool
export const keyboardShortcutTool = new DynamicStructuredTool({
  name: "send_keyboard_shortcut",
  description: "Send a keyboard shortcut like Alt+Tab, Win+D (show desktop), Win+E (file explorer), Win+L (lock). Use when the user asks to switch windows, show desktop, etc.",
  schema: z.object({
    shortcut: z.string().describe("The keyboard shortcut to send (e.g. 'alt+tab', 'show desktop', 'win+e', 'lock')."),
  }),
  func: async ({ shortcut }) => {
    const res = await sendKeyboardShortcut(shortcut);
    return res.message;
  },
});

export const sakhiTools = [
  executeSystemCommandTool,
  launchApplicationTool,
  closeApplicationTool,
  openURLTool,
  getSystemStatsTool,
  takeScreenshotTool,
  webSearchTool,
  typeTextTool,
  keyboardShortcutTool,
];
