export class ListenerVerificationError extends Error {}
export interface Listener {
  host: string
  port: number
  pids: number[]
}
type Exec = (cmd: string, args: string[]) => string
export function inspectListeners(port: number, options?: { exec?: Exec }): { tool: 'ss' | 'lsof'; listeners: Listener[] }
export function assertListenersOwned(options: { port: number; label: string; ownedPids: Iterable<number>; exec?: Exec }): number[]
export function processStartTime(pid: number, options?: { exec?: Exec }): string
export function parseSsListeners(output: string): Listener[]
export function parseLsofListeners(output: string): Listener[]
export function splitLocalAddress(text: string): { host: string; port: number } | null
