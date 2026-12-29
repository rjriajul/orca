export type AsyncProbeOutcome = 'found' | 'missing' | 'timeout'
export declare function normalizeWindowsDirKey(dir: string): string
export declare function searchWindowsPathDirectories(
  pathValue: string,
  env: NodeJS.ProcessEnv
): string[]
export declare function defaultIsFileAsync(filePath: string): Promise<boolean>
export declare function probeCandidateAsync(
  filePath: string,
  dirKey: string,
  isFile: (filePath: string) => Promise<boolean>,
  probeTimeoutMs: number
): Promise<AsyncProbeOutcome>
//# sourceMappingURL=windows-path-probe-async.d.ts.map
