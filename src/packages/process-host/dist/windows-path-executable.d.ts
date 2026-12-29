export type WindowsPathExecutableAsyncOptions = {
  now?: () => number
  cache?: boolean
  probeTimeoutMs?: number
}
export type WindowsPathExecutableAsyncResult = {
  resolved: string | null
  timedOut: boolean
}
export declare function clearWindowsPathExecutableCache(): void
export declare function isBareWindowsExecutable(program: string): boolean
/**
 * Resolve a bare Windows executable strictly from absolute PATH entries and System32.
 * Returns null when absent (on win32 for bare names) so callers can fall back to shims or sentinels.
 */
export declare function resolveWindowsPathExecutableIfPresent(
  program: string,
  env?: NodeJS.ProcessEnv,
  platform?: NodeJS.Platform,
  isFile?: (filePath: string) => boolean,
  options?: {
    now?: () => number
    cache?: boolean
  }
): string | null
/**
 * Resolve a bare Windows executable strictly from absolute PATH entries and System32.
 * Never returns a bare name on win32: libuv searches cwd before PATH for bare names,
 * which would execute a repository-planted git.exe / git.com.
 */
export declare function resolveWindowsPathExecutable(
  program: string,
  env?: NodeJS.ProcessEnv,
  platform?: NodeJS.Platform,
  isFile?: (filePath: string) => boolean,
  options?: {
    now?: () => number
    cache?: boolean
  }
): string
/**
 * Async counterpart of `resolveWindowsPathExecutableIfPresent` that also reports whether any
 * earlier PATH probe timed out so security-sensitive callers (e.g. system gitconfig signing) can stay conservative.
 */
export declare function resolveWindowsPathExecutableDetailedAsync(
  program: string,
  env?: NodeJS.ProcessEnv,
  platform?: NodeJS.Platform,
  isFile?: (filePath: string) => Promise<boolean>,
  options?: WindowsPathExecutableAsyncOptions
): Promise<WindowsPathExecutableAsyncResult>
/** Async counterpart of `resolveWindowsPathExecutableIfPresent`. */
export declare function resolveWindowsPathExecutableIfPresentAsync(
  ...args: Parameters<typeof resolveWindowsPathExecutableDetailedAsync>
): Promise<string | null>
/** Async counterpart of `resolveWindowsPathExecutable`. */
export declare function resolveWindowsPathExecutableAsync(
  ...args: Parameters<typeof resolveWindowsPathExecutableDetailedAsync>
): Promise<string>
//# sourceMappingURL=windows-path-executable.d.ts.map
