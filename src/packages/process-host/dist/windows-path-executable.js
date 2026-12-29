'use strict'
Object.defineProperty(exports, '__esModule', { value: true })
exports.clearWindowsPathExecutableCache = clearWindowsPathExecutableCache
exports.isBareWindowsExecutable = isBareWindowsExecutable
exports.resolveWindowsPathExecutableIfPresent = resolveWindowsPathExecutableIfPresent
exports.resolveWindowsPathExecutable = resolveWindowsPathExecutable
exports.resolveWindowsPathExecutableDetailedAsync = resolveWindowsPathExecutableDetailedAsync
exports.resolveWindowsPathExecutableIfPresentAsync = resolveWindowsPathExecutableIfPresentAsync
exports.resolveWindowsPathExecutableAsync = resolveWindowsPathExecutableAsync
const node_fs_1 = require('node:fs')
const node_path_1 = require('node:path')
const windows_path_probe_async_1 = require('./windows-path-probe-async')
const windows_system_binary_1 = require('./windows-system-binary')
// Match libuv uv__search_path: only native .com/.exe binaries (never .bat/.cmd, which Node rejects without a shell).
const LIBUV_WINDOWS_EXTENSIONS = ['.com', '.exe']
// cmd.exe runs these and also searches cwd first, so an explicit bare shim name resolves by its exact name.
const CMD_SHIM_EXTENSIONS = ['.cmd', '.bat']
const CACHE_LIMIT = 256
const POSITIVE_CACHE_TTL_MS = 5_000
const NEGATIVE_CACHE_TTL_MS = 5_000
const DEFAULT_PROBE_TIMEOUT_MS = 3_000
const executableCache = new Map()
const inFlightAsync = new Map()
let cacheGeneration = 0
// Clearing cached results cannot cancel filesystem work that still occupies a probe slot.
function clearWindowsPathExecutableCache() {
  cacheGeneration += 1
  executableCache.clear()
  inFlightAsync.clear()
}
function pruneExecutableCache(now) {
  for (const [key, entry] of executableCache) {
    if (now >= entry.expiresAt) {
      executableCache.delete(key)
    }
  }
  if (executableCache.size >= CACHE_LIMIT) {
    executableCache.clear()
  }
}
function firstEnvKey(env, name) {
  const lower = name.toLowerCase()
  return Object.keys(env).find((key) => key.toLowerCase() === lower && env[key] !== undefined)
}
function resolveEffectivePathValue(env) {
  const pathKey = firstEnvKey(env, 'PATH')
  const fallbackPathKey = pathKey ? undefined : firstEnvKey(process.env, 'PATH')
  return (pathKey ? env[pathKey] : fallbackPathKey ? process.env[fallbackPathKey] : undefined) ?? ''
}
function storeExecutableCache(cacheKey, resolved, now) {
  if (executableCache.size >= CACHE_LIMIT) {
    pruneExecutableCache(now)
  }
  executableCache.set(cacheKey, {
    resolved,
    expiresAt: now + (resolved !== null ? POSITIVE_CACHE_TTL_MS : NEGATIVE_CACHE_TTL_MS)
  })
}
function defaultIsFile(filePath) {
  try {
    return (0, node_fs_1.statSync)(filePath).isFile()
  } catch (error) {
    const code = error instanceof Error && 'code' in error ? error.code : undefined
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      return false
    }
    // Store app aliases (WindowsApps\python.exe, winget.exe) are reparse points libuv launches but stat cannot follow.
    try {
      return !(0, node_fs_1.lstatSync)(filePath).isDirectory()
    } catch {
      return false
    }
  }
}
function isBareWindowsExecutable(program) {
  return (
    program.length > 0 &&
    !program.includes('/') &&
    !program.includes('\\') &&
    !program.includes(':') &&
    !program.includes('\0')
  )
}
function candidateNames(program) {
  const lower = program.toLowerCase()
  if ([...LIBUV_WINDOWS_EXTENSIONS, ...CMD_SHIM_EXTENSIONS].some((ext) => lower.endsWith(ext))) {
    return [program]
  }
  return LIBUV_WINDOWS_EXTENSIONS.map((ext) => `${program}${ext}`)
}
function probeWindowsPath(program, pathValue, env, isFile) {
  const names = candidateNames(program)
  for (const dir of (0, windows_path_probe_async_1.searchWindowsPathDirectories)(pathValue, env)) {
    for (const name of names) {
      const candidate = node_path_1.win32.join(dir, name)
      if (isFile(candidate)) {
        return candidate
      }
    }
  }
  return null
}
async function probeWindowsPathAsync(program, pathValue, env, isFile, probeTimeoutMs) {
  const names = candidateNames(program)
  let timedOut = false
  for (const dir of (0, windows_path_probe_async_1.searchWindowsPathDirectories)(pathValue, env)) {
    const dirKey = (0, windows_path_probe_async_1.normalizeWindowsDirKey)(dir)
    for (const name of names) {
      const candidate = node_path_1.win32.join(dir, name)
      const outcome = await (0, windows_path_probe_async_1.probeCandidateAsync)(
        candidate,
        dirKey,
        isFile,
        probeTimeoutMs
      )
      if (outcome === 'found') {
        return { resolved: candidate, timedOut }
      }
      if (outcome === 'timeout') {
        timedOut = true
        break
      }
    }
  }
  return { resolved: null, timedOut }
}
/**
 * Resolve a bare Windows executable strictly from absolute PATH entries and System32.
 * Returns null when absent (on win32 for bare names) so callers can fall back to shims or sentinels.
 */
function resolveWindowsPathExecutableIfPresent(
  program,
  env = process.env,
  platform = process.platform,
  isFile = defaultIsFile,
  options
) {
  if (platform !== 'win32' || !isBareWindowsExecutable(program)) {
    return program
  }
  const pathValue = resolveEffectivePathValue(env)
  const systemRootValue = (0, windows_system_binary_1.windowsSystemRoot)(env)
  const useCache = options?.cache ?? isFile === defaultIsFile
  const now = useCache ? (options?.now ? options.now() : Date.now()) : 0
  const cacheKey = useCache ? `${program}\0${pathValue}\0${systemRootValue}` : ''
  if (useCache) {
    const cached = executableCache.get(cacheKey)
    if (cached !== undefined) {
      if (now < cached.expiresAt) {
        if (cached.resolved === null) {
          return null
        }
        if (isFile(cached.resolved)) {
          return cached.resolved
        }
      }
      executableCache.delete(cacheKey)
    }
  }
  const resolved = probeWindowsPath(program, pathValue, env, isFile)
  // Bound both positive and negative entries: avoids repeated sync PATH scans while still picking up
  // newly installed or higher-priority earlier-PATH binaries within the TTL.
  if (useCache) {
    cacheGeneration += 1
    storeExecutableCache(cacheKey, resolved, now)
  }
  return resolved
}
/**
 * Resolve a bare Windows executable strictly from absolute PATH entries and System32.
 * Never returns a bare name on win32: libuv searches cwd before PATH for bare names,
 * which would execute a repository-planted git.exe / git.com.
 */
function resolveWindowsPathExecutable(
  program,
  env = process.env,
  platform = process.platform,
  isFile = defaultIsFile,
  options
) {
  const resolved = resolveWindowsPathExecutableIfPresent(program, env, platform, isFile, options)
  // Absent from PATH/System32: return a non-bare path so libuv fails with ENOENT instead of searching cwd.
  return resolved ?? (0, windows_system_binary_1.windowsSystem32Binary)(program, env)
}
/**
 * Async counterpart of `resolveWindowsPathExecutableIfPresent` that also reports whether any
 * earlier PATH probe timed out so security-sensitive callers (e.g. system gitconfig signing) can stay conservative.
 */
async function resolveWindowsPathExecutableDetailedAsync(
  program,
  env = process.env,
  platform = process.platform,
  isFile = windows_path_probe_async_1.defaultIsFileAsync,
  options
) {
  if (platform !== 'win32' || !isBareWindowsExecutable(program)) {
    return { resolved: program, timedOut: false }
  }
  const pathValue = resolveEffectivePathValue(env)
  const systemRootValue = (0, windows_system_binary_1.windowsSystemRoot)(env)
  const useCache = options?.cache ?? isFile === windows_path_probe_async_1.defaultIsFileAsync
  const now = useCache ? (options?.now ? options.now() : Date.now()) : 0
  const cacheKey = useCache ? `${program}\0${pathValue}\0${systemRootValue}` : ''
  const probeTimeoutMs = options?.probeTimeoutMs ?? DEFAULT_PROBE_TIMEOUT_MS
  if (useCache) {
    const pending = inFlightAsync.get(cacheKey)
    if (pending) {
      return pending
    }
  }
  const startGeneration = cacheGeneration
  const run = async () => {
    if (useCache) {
      const cached = executableCache.get(cacheKey)
      if (cached !== undefined) {
        if (now < cached.expiresAt) {
          if (cached.resolved === null) {
            return { resolved: null, timedOut: false }
          }
          const cachedDirKey = (0, windows_path_probe_async_1.normalizeWindowsDirKey)(
            node_path_1.win32.dirname(cached.resolved)
          )
          const outcome = await (0, windows_path_probe_async_1.probeCandidateAsync)(
            cached.resolved,
            cachedDirKey,
            isFile,
            probeTimeoutMs
          )
          if (outcome === 'found') {
            return { resolved: cached.resolved, timedOut: false }
          }
          if (outcome === 'timeout') {
            return { resolved: cached.resolved, timedOut: true }
          }
        }
        if (cacheGeneration === startGeneration && executableCache.get(cacheKey) === cached) {
          executableCache.delete(cacheKey)
        }
      }
    }
    const result = await probeWindowsPathAsync(program, pathValue, env, isFile, probeTimeoutMs)
    if (useCache && !result.timedOut && cacheGeneration === startGeneration) {
      storeExecutableCache(cacheKey, result.resolved, now)
    }
    return result
  }
  const promise = run()
  if (useCache) {
    inFlightAsync.set(cacheKey, promise)
    const cleanup = () => {
      if (inFlightAsync.get(cacheKey) === promise) {
        inFlightAsync.delete(cacheKey)
      }
    }
    void promise.then(cleanup, cleanup)
  }
  return promise
}
/** Async counterpart of `resolveWindowsPathExecutableIfPresent`. */
async function resolveWindowsPathExecutableIfPresentAsync(...args) {
  return (await resolveWindowsPathExecutableDetailedAsync(...args)).resolved
}
/** Async counterpart of `resolveWindowsPathExecutable`. */
async function resolveWindowsPathExecutableAsync(...args) {
  return (
    (await resolveWindowsPathExecutableIfPresentAsync(...args)) ??
    (0, windows_system_binary_1.windowsSystem32Binary)(args[0], args[1])
  )
}
//# sourceMappingURL=windows-path-executable.js.map
