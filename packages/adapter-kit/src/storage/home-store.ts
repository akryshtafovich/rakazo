import type { PortableFile, WorkspaceExportLimits } from "../computers.js";
import type { HomeExportOptions } from "../interfaces.js";
import type { AdapterContext, AdapterDescriptor } from "../types.js";

export interface AgentHomeStore {
  describe(): AdapterDescriptor<{ revisions: boolean }>;
  /** The most one computer save copies; unset means the default of 5 GiB and a million files. */
  readonly saveLimits?: WorkspaceExportLimits;
  checkout(botId: string, dest: string, context: AdapterContext): Promise<string>;
  commit(botId: string, src: string, context: AdapterContext): Promise<string>;
  restore(botId: string, revision: string, dest: string, context: AdapterContext): Promise<void>;
  /**
   * Paths are relative to `directory`; a missing or linked directory exports nothing.
   * `skipHidden` leaves out hidden entries at the top of the directory, also behind links.
   */
  exportHome(
    botId: string,
    context: AdapterContext,
    options?: HomeExportOptions,
  ): AsyncIterable<PortableFile>;
  /** Throws `SandboxFileTooLargeError` for a file over `maxBytes`. */
  readBytes(
    botId: string,
    path: string,
    context: AdapterContext,
    options?: { maxBytes?: number },
  ): Promise<Uint8Array>;
  /** `readBytes` as UTF-8 text. */
  readFile(
    botId: string,
    path: string,
    context: AdapterContext,
    options?: { maxBytes?: number },
  ): Promise<string>;
  writeFile(botId: string, path: string, content: string, context: AdapterContext): Promise<void>;
  list(
    botId: string,
    path: string,
    context: AdapterContext,
  ): Promise<Array<{ path: string; kind: "file" | "dir"; size: number }>>;
}
