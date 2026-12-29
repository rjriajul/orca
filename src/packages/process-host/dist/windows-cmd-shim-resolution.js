'use strict'
Object.defineProperty(exports, '__esModule', { value: true })
exports.parseWindowsCmdShim = void 0
exports.resolveWindowsCmdShim = resolveWindowsCmdShim
exports.resolveWindowsCmdShimAsync = resolveWindowsCmdShimAsync
// Resolve only exact known shims with verified targets; otherwise preserve cmd.exe fallback.
const node_fs_1 = require('node:fs')
const promises_1 = require('node:fs/promises')
const node_path_1 = require('node:path')
const windows_cmd_shim_parser_1 = require('./windows-cmd-shim-parser')
Object.defineProperty(exports, 'parseWindowsCmdShim', {
  enumerable: true,
  get: function () {
    return windows_cmd_shim_parser_1.parseWindowsCmdShim
  }
})
const DISABLE_FLAG = 'ORCA_DISABLE_CMD_SHIM_RESOLUTION'
// Bound reads of unrecognized or malformed shim files.
const MAX_SHIM_BYTES = 64 * 1024
// Extensionless and batch targets need cmd PATHEXT lookup, so cannot bypass cmd.exe.
const DIRECT_TARGET_EXTENSIONS = ['.exe', '.com']
// mtime and size invalidate parsed bodies after package upgrades.
const parseCache = new Map()
const PARSE_CACHE_LIMIT = 256
// Cache interpreter lookup to avoid a synchronous PATH walk on every spawn.
const nodeCache = new Map()
const pendingNodeProbes = new Map()
const NODE_CACHE_LIMIT = 256
function statFile(path) {
  try {
    const stats = (0, node_fs_1.statSync)(path)
    return stats.isFile() ? stats : null
  } catch {
    return null
  }
}
async function statFileAsync(path) {
  try {
    const stats = await (0, promises_1.stat)(path)
    return stats.isFile() ? stats : null
  } catch {
    return null
  }
}
function storeParsedShim(program, stats, parsed) {
  if (parseCache.size >= PARSE_CACHE_LIMIT) {
    parseCache.clear()
  }
  parseCache.set(program, { mtimeMs: stats.mtimeMs, size: stats.size, parsed })
  return parsed
}
function readParsedShim(program) {
  // A synchronous stat can block on network shares; interpreter probes run only for recognized shims.
  const stats = statFile(program)
  if (!stats || stats.size > MAX_SHIM_BYTES) {
    return null
  }
  const cached = parseCache.get(program)
  if (cached && cached.mtimeMs === stats.mtimeMs && cached.size === stats.size) {
    return cached.parsed
  }
  let contents
  try {
    contents = (0, node_fs_1.readFileSync)(program, 'utf8')
  } catch {
    return null
  }
  return storeParsedShim(
    program,
    stats,
    (0, windows_cmd_shim_parser_1.parseWindowsCmdShim)(contents)
  )
}
async function readParsedShimAsync(program) {
  const stats = await statFileAsync(program)
  if (!stats || stats.size > MAX_SHIM_BYTES) {
    return null
  }
  const cached = parseCache.get(program)
  if (cached && cached.mtimeMs === stats.mtimeMs && cached.size === stats.size) {
    return cached.parsed
  }
  let contents
  try {
    contents = await (0, promises_1.readFile)(program, 'utf8')
  } catch {
    return null
  }
  return storeParsedShim(
    program,
    stats,
    (0, windows_cmd_shim_parser_1.parseWindowsCmdShim)(contents)
  )
}
/** Win32 resolves environment names case-insensitively, picking the ASCII-first alias. */
function firstEnvKey(env, name) {
  const lower = name.toLowerCase()
  let winner
  for (const key of Object.keys(env)) {
    if (
      key.toLowerCase() === lower &&
      env[key] !== undefined &&
      (winner === undefined || key < winner)
    ) {
      winner = key
    }
  }
  return winner
}
// Preserve cmd PATHEXT order: node.com outranks node.exe.
const DEFAULT_PATHEXT = '.COM;.EXE;.BAT;.CMD;.VBS;.VBE;.JS;.JSE;.WSF;.WSH;.MSC'
function shimNodeLookupInputs(directory, env) {
  const pathKey = firstEnvKey(env, 'PATH')
  const pathValue = (pathKey ? env[pathKey] : undefined) ?? ''
  const pathExtKey = firstEnvKey(env, 'PATHEXT')
  const pathExtValue = (pathExtKey ? env[pathExtKey] : undefined) || DEFAULT_PATHEXT
  return { pathValue, pathExtValue, key: `${directory}\n${pathValue}\n${pathExtValue}` }
}
function parsePathextExtensions(pathExtValue) {
  return pathExtValue
    .split(';')
    .map((extension) => extension.trim().toLowerCase())
    .filter((extension) => extension.startsWith('.'))
}
function absoluteWindowsPathEntries(pathValue) {
  const entries = []
  for (const entry of pathValue.split(';')) {
    const trimmed = entry.trim().replace(/^"(.*)"$/, '$1')
    // Relative PATH entries depend on the child cwd, which is unknown here.
    if (trimmed && node_path_1.win32.isAbsolute(trimmed)) {
      entries.push(trimmed)
    }
  }
  return entries
}
function storeNodeCache(key, resolved) {
  if (nodeCache.size >= NODE_CACHE_LIMIT) {
    nodeCache.clear()
  }
  nodeCache.set(key, resolved)
  return resolved
}
/** Prefer sibling node.exe, then cmd PATH/PATHEXT order; deliberately exclude cwd lookup. */
function resolveShimNode(directory, env) {
  const { pathValue, pathExtValue, key } = shimNodeLookupInputs(directory, env)
  const cached = nodeCache.get(key)
  // Revalidate cached paths after uninstall; cached null safely retains the cmd.exe fallback.
  if (cached !== undefined && (cached === null || statFile(cached))) {
    return cached
  }
  return storeNodeCache(key, probeShimNode(directory, pathValue, pathExtValue))
}
async function resolveShimNodeAsync(directory, env) {
  const { pathValue, pathExtValue, key } = shimNodeLookupInputs(directory, env)
  const pending = pendingNodeProbes.get(key)
  if (pending) {
    return pending
  }
  const cached = nodeCache.get(key)
  // Revalidate cached paths after uninstall; cached null safely retains the cmd.exe fallback.
  if (cached !== undefined && (cached === null || (await statFileAsync(cached)))) {
    return cached
  }
  const existing = pendingNodeProbes.get(key)
  if (existing) {
    return existing
  }
  const probe = probeShimNodeAsync(directory, pathValue, pathExtValue)
    .then((resolved) => storeNodeCache(key, resolved))
    .finally(() => {
      if (pendingNodeProbes.get(key) === probe) {
        pendingNodeProbes.delete(key)
      }
    })
  pendingNodeProbes.set(key, probe)
  return probe
}
function probeShimNode(directory, pathValue, pathExtValue) {
  const sibling = node_path_1.win32.join(directory, 'node.exe')
  if (statFile(sibling)) {
    return sibling
  }
  const extensions = parsePathextExtensions(pathExtValue)
  for (const entry of absoluteWindowsPathEntries(pathValue)) {
    // Stop at any PATHEXT winner; skipping node.com for a later node.exe would run the wrong binary.
    for (const extension of extensions) {
      const candidate = node_path_1.win32.join(entry, `node${extension}`)
      if (!statFile(candidate)) {
        continue
      }
      return extension === '.exe' ? candidate : null
    }
  }
  return null
}
async function probeShimNodeAsync(directory, pathValue, pathExtValue) {
  const sibling = node_path_1.win32.join(directory, 'node.exe')
  if (await statFileAsync(sibling)) {
    return sibling
  }
  const extensions = parsePathextExtensions(pathExtValue)
  for (const entry of absoluteWindowsPathEntries(pathValue)) {
    // Stop at any PATHEXT winner; skipping node.com for a later node.exe would run the wrong binary.
    for (const extension of extensions) {
      const candidate = node_path_1.win32.join(entry, `node${extension}`)
      if (!(await statFileAsync(candidate))) {
        continue
      }
      return extension === '.exe' ? candidate : null
    }
  }
  return null
}
function withNodePath(env, prefix) {
  const key = firstEnvKey(env, 'NODE_PATH') ?? 'NODE_PATH'
  const existing = env[key]
  // `IF NOT DEFINED` is false for an empty value too — cmd has no empty variables.
  return { ...env, [key]: existing ? `${prefix};${existing}` : prefix }
}
function isShimResolutionDisabled(env) {
  const disableKey = firstEnvKey(env, DISABLE_FLAG)
  return Boolean(disableKey && env[disableKey])
}
function hasDirectTargetExtension(target) {
  const lower = target.toLowerCase()
  return DIRECT_TARGET_EXTENSIONS.some((extension) => lower.endsWith(extension))
}
/** Pass the actual child environment for PATH lookup and NODE_PATH prepending; null keeps cmd.exe. */
function resolveWindowsCmdShim(program, env) {
  if (isShimResolutionDisabled(env) || !node_path_1.win32.isAbsolute(program)) {
    return null
  }
  const parsed = readParsedShim(program)
  if (!parsed) {
    return null
  }
  const directory = node_path_1.win32.dirname(program)
  if (parsed.kind === 'direct') {
    const target = node_path_1.win32.resolve(directory, parsed.target)
    if (!hasDirectTargetExtension(target)) {
      return null
    }
    return statFile(target) ? { program: target, prefixArgs: [] } : null
  }
  const script = node_path_1.win32.resolve(directory, parsed.script)
  if (!statFile(script)) {
    return null
  }
  const node = resolveShimNode(directory, env)
  if (!node) {
    return null
  }
  return {
    program: node,
    prefixArgs: [script],
    ...(parsed.nodePathPrefix ? { env: withNodePath(env, parsed.nodePathPrefix) } : {})
  }
}
/** Async counterpart to resolveWindowsCmdShim, keeping shim reads and PATH probes off the event loop. */
async function resolveWindowsCmdShimAsync(program, env) {
  if (isShimResolutionDisabled(env) || !node_path_1.win32.isAbsolute(program)) {
    return null
  }
  const parsed = await readParsedShimAsync(program)
  if (!parsed) {
    return null
  }
  const directory = node_path_1.win32.dirname(program)
  if (parsed.kind === 'direct') {
    const target = node_path_1.win32.resolve(directory, parsed.target)
    if (!hasDirectTargetExtension(target)) {
      return null
    }
    return (await statFileAsync(target)) ? { program: target, prefixArgs: [] } : null
  }
  const script = node_path_1.win32.resolve(directory, parsed.script)
  if (!(await statFileAsync(script))) {
    return null
  }
  const node = await resolveShimNodeAsync(directory, env)
  if (!node) {
    return null
  }
  return {
    program: node,
    prefixArgs: [script],
    ...(parsed.nodePathPrefix ? { env: withNodePath(env, parsed.nodePathPrefix) } : {})
  }
}
//# sourceMappingURL=windows-cmd-shim-resolution.js.map
