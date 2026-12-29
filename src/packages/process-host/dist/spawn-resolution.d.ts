import type { SpawnOptions as NodeSpawnOptions } from 'node:child_process'
import { type NativeExecutableSelection } from './native-executable-resolution'
import type { ProcessSpec } from './process-spec'
export type ResolvedSpawn = {
  file: string
  args: readonly string[]
  options: NodeSpawnOptions
}
/** Host-independent for Windows tests; recognized shim I/O failures fall back to cmd.exe. */
export declare function resolveSpawn(spec: ProcessSpec, platform: NodeJS.Platform): ResolvedSpawn
export type AsyncSpawnExecutable = {
  selection?: NativeExecutableSelection
  program?: string
}
/** Async pre-spawn PATH resolution for macOS and bare Windows executables so slow dirs block no other launches. */
export declare function resolveSpawnExecutableAsync(
  program: string,
  env?: NodeJS.ProcessEnv
): Promise<AsyncSpawnExecutable> | null
//# sourceMappingURL=spawn-resolution.d.ts.map
