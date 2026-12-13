/// <reference types="vite/client" />

declare module "espeak-ng" {
  export default function createEngine(options: {
    arguments: string[];
    instantiateWasm(imports: WebAssembly.Imports, done: (instance: WebAssembly.Instance, module: WebAssembly.Module) => void): WebAssembly.Exports;
  }): Promise<{ FS: { readFile(path: string): Uint8Array } }>;
}
