import { parseWindowsCmdShim, type ParsedWindowsCmdShim } from './windows-cmd-shim-parser'
export { parseWindowsCmdShim, type ParsedWindowsCmdShim }
export type WindowsCmdShimResolution = {
  program: string
  prefixArgs: readonly string[]
  /** Set only when the shim itself mutates the environment (pnpm's NODE_PATH). */
  env?: NodeJS.ProcessEnv
}
/** Pass the actual child environment for PATH lookup and NODE_PATH prepending; null keeps cmd.exe. */
export declare function resolveWindowsCmdShim(
  program: string,
  env: NodeJS.ProcessEnv
): WindowsCmdShimResolution | null
/** Async counterpart to resolveWindowsCmdShim, keeping shim reads and PATH probes off the event loop. */
export declare function resolveWindowsCmdShimAsync(
  program: string,
  env: NodeJS.ProcessEnv
): Promise<WindowsCmdShimResolution | null>
//# sourceMappingURL=windows-cmd-shim-resolution.d.ts.map
