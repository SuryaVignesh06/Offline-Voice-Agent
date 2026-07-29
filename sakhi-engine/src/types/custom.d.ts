declare module 'node-record-lpcm16' {
  export function record(options?: any): any;
}
declare module 'play-sound' {
  export default function player(options?: any): any;
}
declare module '@lumen-labs-dev/whisper-node' {
  export function whisper(filePath: string, options?: any): Promise<any>;
}
declare module 'screenshot-desktop' {
  function screenshot(options?: any): Promise<any>;
  export = screenshot;
}
declare module 'kokoro-js' {
  export const KokoroTTS: any;
}
declare module 'wavefile' {
  export const WaveFile: any;
}
