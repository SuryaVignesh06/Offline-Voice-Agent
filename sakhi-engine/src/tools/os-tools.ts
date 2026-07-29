import { exec } from 'child_process';
import util from 'util';
import path from 'path';
import fs from 'fs';
import screenshot from 'screenshot-desktop';

const execPromise = util.promisify(exec);

export interface OSToolResult {
  success: boolean;
  message: string;
  data?: any;
}

// Extended application registry with URLs
const KNOWN_APPS: Record<string, string> = {
  'notepad': 'notepad',
  'calculator': 'calc',
  'calc': 'calc',
  'chrome': 'chrome',
  'google chrome': 'chrome',
  'browser': 'chrome',
  'edge': 'msedge',
  'microsoft edge': 'msedge',
  'firefox': 'firefox',
  'code': 'code',
  'vs code': 'code',
  'vscode': 'code',
  'visual studio code': 'code',
  'explorer': 'explorer',
  'file explorer': 'explorer',
  'cmd': 'cmd',
  'command prompt': 'cmd',
  'powershell': 'powershell',
  'terminal': 'wt',
  'windows terminal': 'wt',
  'paint': 'mspaint',
  'mspaint': 'mspaint',
  'settings': 'start ms-settings:',
  'control panel': 'control',
  'task manager': 'taskmgr',
  'spotify': 'spotify',
  'discord': 'discord',
  'slack': 'slack',
  'teams': 'msteams',
  'microsoft teams': 'msteams',
  'whatsapp': 'start shell:AppsFolder\\5319275A.WhatsAppDesktop_cv1g1gnamwwy4!App',
  'word': 'winword',
  'excel': 'excel',
  'powerpoint': 'powerpnt',
  'outlook': 'outlook',
  'snipping tool': 'snippingtool',
  'snip': 'snippingtool',
  'photos': 'start ms-photos:',
  'clock': 'start ms-clock:',
  'store': 'start ms-windows-store:',
  'maps': 'start bingmaps:',
  'camera': 'start microsoft.windows.camera:',
  'magnifier': 'magnify',
};

// URL shortcuts for common voice commands
const URL_SHORTCUTS: Record<string, string> = {
  'youtube': 'https://www.youtube.com',
  'google': 'https://www.google.com',
  'gmail': 'https://mail.google.com',
  'github': 'https://github.com',
  'chatgpt': 'https://chatgpt.com',
  'twitter': 'https://x.com',
  'x': 'https://x.com',
  'reddit': 'https://www.reddit.com',
  'linkedin': 'https://www.linkedin.com',
  'instagram': 'https://www.instagram.com',
  'facebook': 'https://www.facebook.com',
  'whatsapp web': 'https://web.whatsapp.com',
  'netflix': 'https://www.netflix.com',
  'amazon': 'https://www.amazon.in',
  'flipkart': 'https://www.flipkart.com',
  'stack overflow': 'https://stackoverflow.com',
  'stackoverflow': 'https://stackoverflow.com',
  'notion': 'https://www.notion.so',
  'figma': 'https://www.figma.com',
  'wikipedia': 'https://en.wikipedia.org',
  'drive': 'https://drive.google.com',
  'google drive': 'https://drive.google.com',
  'docs': 'https://docs.google.com',
  'google docs': 'https://docs.google.com',
  'sheets': 'https://sheets.google.com',
  'google sheets': 'https://sheets.google.com',
};

/**
 * Launch an application or open a file/folder path on Windows
 */
export async function launchApp(target: string): Promise<OSToolResult> {
  const cleanTarget = target.trim().toLowerCase().replace(/[.!?]+$/, '');
  
  // Check URL shortcuts first
  if (URL_SHORTCUTS[cleanTarget]) {
    const url = URL_SHORTCUTS[cleanTarget];
    try {
      await execPromise(`start ${url}`);
      return { success: true, message: `Opening ${target} for you.` };
    } catch (error: any) {
      return { success: false, message: `Could not open ${target}: ${error.message}` };
    }
  }

  // Check known apps
  if (KNOWN_APPS[cleanTarget]) {
    try {
      const execCmd = KNOWN_APPS[cleanTarget].startsWith('start') 
        ? KNOWN_APPS[cleanTarget] 
        : `start ${KNOWN_APPS[cleanTarget]}`;
      await execPromise(execCmd);
      return { success: true, message: `Opened ${target} for you.` };
    } catch (error: any) {
      return { success: false, message: `Could not open ${target}: ${error.message}` };
    }
  }

  // Check if it's a URL
  if (cleanTarget.includes('.com') || cleanTarget.includes('.org') || cleanTarget.includes('.net') || cleanTarget.includes('.io') || cleanTarget.startsWith('http')) {
    const url = cleanTarget.startsWith('http') ? cleanTarget : `https://${cleanTarget}`;
    try {
      await execPromise(`start ${url}`);
      return { success: true, message: `Opening ${target} in your browser.` };
    } catch (error: any) {
      return { success: false, message: `Could not open ${target}: ${error.message}` };
    }
  }

  // Generic launch using start
  try {
    await execPromise(`cmd /c start "" "${target}"`);
    return { success: true, message: `Opened ${target}.` };
  } catch (error: any) {
    return { success: false, message: `Could not open ${target}: ${error.message}` };
  }
}

/**
 * Open a URL in the default browser
 */
export async function openURL(url: string): Promise<OSToolResult> {
  try {
    const fullUrl = url.startsWith('http') ? url : `https://${url}`;
    await execPromise(`start ${fullUrl}`);
    return { success: true, message: `Opened ${url} in your browser.` };
  } catch (error: any) {
    return { success: false, message: `Failed to open URL: ${error.message}` };
  }
}

/**
 * Close/Kill an application by process name
 */
export async function closeApp(target: string): Promise<OSToolResult> {
  const cleanTarget = target.trim().replace(/\.exe$/i, '').replace(/[.!?]+$/, '');
  try {
    await execPromise(`taskkill /IM "${cleanTarget}.exe" /F /T`);
    return { success: true, message: `Closed ${cleanTarget}.` };
  } catch (error: any) {
    return { success: false, message: `Failed to close ${cleanTarget}. It might not be running.` };
  }
}

/**
 * Mute or unmute volume using PowerShell WScript.Shell
 */
export async function toggleMuteVolume(): Promise<OSToolResult> {
  try {
    await execPromise(`powershell -c "(New-Object -ComObject WScript.Shell).SendKeys([char]173)"`);
    return { success: true, message: "Toggled system volume mute." };
  } catch (error: any) {
    return { success: false, message: `Mute operation failed: ${error.message}` };
  }
}

/**
 * Adjust volume up or down
 */
export async function adjustVolume(direction: 'up' | 'down', steps: number = 5): Promise<OSToolResult> {
  try {
    const keyChar = direction === 'up' ? 175 : 174;
    const psScript = `$w = New-Object -ComObject WScript.Shell; 1..${steps} | % { $w.SendKeys([char]${keyChar}) }`;
    await execPromise(`powershell -c "${psScript}"`);
    return { success: true, message: `Turned volume ${direction}.` };
  } catch (error: any) {
    return { success: false, message: `Failed to adjust volume: ${error.message}` };
  }
}

/**
 * Lock the Windows Workstation
 */
export async function lockWorkstation(): Promise<OSToolResult> {
  try {
    await execPromise('rundll32.exe user32.dll,LockWorkStation');
    return { success: true, message: "Workstation locked." };
  } catch (error: any) {
    return { success: false, message: `Failed to lock workstation: ${error.message}` };
  }
}

/**
 * Get core system hardware status (CPU, RAM, Disk, Uptime)
 */
export async function getSystemStats(): Promise<OSToolResult> {
  const psScript = `
    $os = Get-CimInstance Win32_OperatingSystem
    $totalRamGB = [math]::Round($os.TotalVisibleMemorySize / 1MB, 1)
    $freeRamGB = [math]::Round($os.FreePhysicalMemory / 1MB, 1)
    $usedRamGB = [math]::Round(($os.TotalVisibleMemorySize - $os.FreePhysicalMemory) / 1MB, 1)
    $ramPercent = [math]::Round(($usedRamGB / $totalRamGB) * 100, 0)
    $disk = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='C:'"
    $freeDiskGB = [math]::Round($disk.FreeSpace / 1GB, 1)
    $totalDiskGB = [math]::Round($disk.Size / 1GB, 1)
    
    [PSCustomObject]@{
      TotalRamGB = $totalRamGB
      UsedRamGB = $usedRamGB
      RamPercent = $ramPercent
      FreeDiskGB = $freeDiskGB
      TotalDiskGB = $totalDiskGB
    } | ConvertTo-Json -Compress
  `;

  try {
    const { stdout } = await execPromise(`powershell -NoProfile -Command "${psScript.replace(/\n/g, ' ')}"`);
    const data = JSON.parse(stdout.trim());
    const message = `System stats: RAM usage is at ${data.RamPercent}% (${data.UsedRamGB} GB of ${data.TotalRamGB} GB used). Free C drive disk space is ${data.FreeDiskGB} GB out of ${data.TotalDiskGB} GB.`;
    return { success: true, message, data };
  } catch (error: any) {
    return { success: false, message: `Could not retrieve system stats: ${error.message}` };
  }
}

/**
 * List top running processes by CPU usage
 */
export async function getRunningProcesses(limit: number = 5): Promise<OSToolResult> {
  const psScript = `Get-Process | Sort-Object CPU -Descending | Select-Object -First ${limit} Name, @{Name='CPU_Sec';Expression={[math]::Round($_.CPU,1)}} | ConvertTo-Json -Compress`;
  try {
    const { stdout } = await execPromise(`powershell -NoProfile -Command "${psScript}"`);
    const data = JSON.parse(stdout.trim());
    const processList = Array.isArray(data) ? data.map(p => `${p.Name}`).join(', ') : data.Name;
    return { success: true, message: `Top active processes are: ${processList}.`, data };
  } catch (error: any) {
    return { success: false, message: `Could not list processes: ${error.message}` };
  }
}

/**
 * Take desktop screenshot and save locally
 */
export async function takeDesktopScreenshot(): Promise<OSToolResult> {
  const tempDir = path.resolve(process.cwd(), '.temp');
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }
  const screenshotPath = path.join(tempDir, 'screenshot.png');
  try {
    await screenshot({ filename: screenshotPath });
    return { success: true, message: `Screenshot captured successfully. Saved to temp directory.`, data: { path: screenshotPath } };
  } catch (error: any) {
    return { success: false, message: `Failed to take screenshot: ${error.message}` };
  }
}

/**
 * Execute raw safe PowerShell command
 */
export async function executePowerShell(command: string): Promise<OSToolResult> {
  try {
    const { stdout, stderr } = await execPromise(`powershell -NoProfile -Command "${command.replace(/"/g, '\"')}"`, { timeout: 10000 });
    if (stderr && !stdout) {
      return { success: false, message: `PowerShell error: ${stderr}` };
    }
    return { success: true, message: stdout.trim() || "PowerShell command executed successfully." };
  } catch (error: any) {
    return { success: false, message: `PowerShell command failed: ${error.message}` };
  }
}

/**
 * Type text using keyboard automation (simulates typing via PowerShell SendKeys)
 */
export async function typeText(text: string): Promise<OSToolResult> {
  try {
    // Escape special SendKeys characters
    const escaped = text.replace(/[+^%~(){}[\]]/g, '{$&}');
    await execPromise(`powershell -NoProfile -c "$w = New-Object -ComObject WScript.Shell; Start-Sleep -Milliseconds 300; $w.SendKeys('${escaped}')"`);
    return { success: true, message: `Typed the text for you.` };
  } catch (error: any) {
    return { success: false, message: `Failed to type text: ${error.message}` };
  }
}

/**
 * Send keyboard shortcuts (Alt+Tab, Win+D, etc.)
 */
export async function sendKeyboardShortcut(shortcut: string): Promise<OSToolResult> {
  const shortcutMap: Record<string, string> = {
    'alt+tab': '%{TAB}',
    'alt tab': '%{TAB}',
    'win+d': '^{ESCAPE}',
    'show desktop': '#d',
    'minimize all': '#m',
    'screenshot': '#s',
    'win+e': '#e',
    'file explorer': '#e',
    'win+l': '#l',
    'lock': '#l',
    'win+r': '#r',
    'run': '#r',
  };

  const clean = shortcut.toLowerCase().trim();
  const sendKey = shortcutMap[clean];

  if (!sendKey) {
    return { success: false, message: `Unknown keyboard shortcut: ${shortcut}` };
  }

  try {
    await execPromise(`powershell -NoProfile -c "$w = New-Object -ComObject WScript.Shell; $w.SendKeys('${sendKey}')"`);
    return { success: true, message: `Sent keyboard shortcut: ${shortcut}` };
  } catch (error: any) {
    return { success: false, message: `Failed to send shortcut: ${error.message}` };
  }
}

/**
 * Fast OS Intent Classifier & Dispatcher
 * Enhanced with fuzzier matching and more natural language patterns
 */
export async function handleOSIntent(text: string): Promise<OSToolResult | null> {
  const lower = text.toLowerCase().trim().replace(/[.!?,]+$/, '');

  // 1. Lock screen
  if (/\b(lock)\b.*(pc|computer|screen|workstation|system)/i.test(lower) || lower === 'lock it') {
    return await lockWorkstation();
  }

  // 2. Mute / Unmute
  if (/\b(mute|unmute)\b.*(volume|audio|sound|speaker)?/i.test(lower) || lower.includes('toggle mute')) {
    return await toggleMuteVolume();
  }

  // 3. Volume controls
  if (/\b(volume up|increase volume|louder|turn.?up.?(the)?.?(volume|sound)?)\b/i.test(lower)) {
    return await adjustVolume('up', 6);
  }
  if (/\b(volume down|decrease volume|quieter|lower.?(the)?.?(volume|sound)?|turn.?down.?(the)?.?(volume|sound)?)\b/i.test(lower)) {
    return await adjustVolume('down', 6);
  }

  // 4. System stats / RAM / Disk
  if (/\b(system stats|ram usage|disk space|hardware status|system status|system info|how much ram|how much memory|storage)\b/i.test(lower)) {
    return await getSystemStats();
  }

  // 5. Processes
  if (/\b(running processes|top processes|what processes|list processes|active processes|what.?s running)\b/i.test(lower)) {
    return await getRunningProcesses(5);
  }

  // 6. Screenshot
  if (/\b(take.?(a)?.?screenshot|capture.?(the)?.?screen|screenshot)\b/i.test(lower)) {
    return await takeDesktopScreenshot();
  }

  // 7. Keyboard shortcuts
  if (/\b(alt.?tab|switch window|switch app)\b/i.test(lower)) {
    return await sendKeyboardShortcut('alt+tab');
  }
  if (/\b(show desktop|minimize (all|everything))\b/i.test(lower)) {
    return await sendKeyboardShortcut('show desktop');
  }

  // 8. App Launch (Direct) - Enhanced with more natural patterns
  const openPatterns = [
    /(?:can you |please |could you )?(?:open|launch|run|start|fire up|bring up|pull up|load)\s+(.+)/i,
  ];

  for (const pattern of openPatterns) {
    const match = lower.match(pattern);
    if (match && match[1]) {
      const target = match[1].trim().replace(/\b(for me|please|now|up|the app|application)\b/gi, '').trim();
      if (target && !['it', 'this', 'that', 'file', 'app', 'something', 'folder', 'screenshot'].includes(target)) {
        return await launchApp(target);
      }
    }
  }

  // 9. App Close - Enhanced
  const closePatterns = [
    /(?:can you |please |could you )?(?:close|kill|stop|terminate|shut down|exit|quit)\s+(.+)/i,
  ];

  for (const pattern of closePatterns) {
    const match = lower.match(pattern);
    if (match && match[1]) {
      const target = match[1].trim().replace(/\b(for me|please|now|the app|application)\b/gi, '').trim();
      if (target && !['it', 'this', 'that', 'file', 'app', 'something', 'my pc', 'computer', 'system', 'everything'].includes(target)) {
        return await closeApp(target);
      }
    }
  }

  return null;
}
