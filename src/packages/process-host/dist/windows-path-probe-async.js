'use strict'
Object.defineProperty(exports, '__esModule', { value: true })
exports.normalizeWindowsDirKey = normalizeWindowsDirKey
exports.searchWindowsPathDirectories = searchWindowsPathDirectories
exports.defaultIsFileAsync = defaultIsFileAsync
exports.probeCandidateAsync = probeCandidateAsync
const promises_1 = require('node:fs/promises')
const node_path_1 = require('node:path')
const windows_system_binary_1 = require('./windows-system-binary')
// Cap unsettled probes below libuv's 4-thread default pool so hung drives cannot starve unrelated I/O.
const MAX_STALLED_DIRECTORY_PROBES = 2
function normalizeWindowsDirKey(dir) {
  const normalized = node_path_1.win32
    .normalize(dir)
    .replace(/[\\/]+$/, '')
    .toLowerCase()
  return normalized || dir.toLowerCase()
}
function searchWindowsPathDirectories(pathValue, env) {
  const dirs = []
  const seen = new Set()
  for (const rawEntry of pathValue.split(';')) {
    const trimmed = rawEntry.trim().replace(/^"(.*)"$/, '$1')
    // Skip empty and relative PATH entries (e.g. '.') so cwd is never searched.
    if (!trimmed || !node_path_1.win32.isAbsolute(trimmed)) {
      continue
    }
    const key = normalizeWindowsDirKey(trimmed)
    if (!seen.has(key)) {
      seen.add(key)
      dirs.push(trimmed)
    }
  }
  const system32Dir = node_path_1.win32.join(
    (0, windows_system_binary_1.windowsSystemRoot)(env),
    'System32'
  )
  if (!seen.has(normalizeWindowsDirKey(system32Dir))) {
    dirs.push(system32Dir)
  }
  return dirs
}
const stalledDirectories = new Set()
const activeDirectoryProbes = new Map()
const slotWaiters = []
async function defaultIsFileAsync(filePath) {
  try {
    return (await (0, promises_1.stat)(filePath)).isFile()
  } catch (error) {
    const code = error instanceof Error && 'code' in error ? error.code : undefined
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      return false
    }
    // Store app aliases (WindowsApps\python.exe, winget.exe) are reparse points libuv launches but stat cannot follow.
    try {
      return !(await (0, promises_1.lstat)(filePath)).isDirectory()
    } catch {
      return false
    }
  }
}
async function probeCandidateAsync(filePath, dirKey, isFile, probeTimeoutMs) {
  while (true) {
    if (stalledDirectories.has(dirKey)) {
      return 'timeout'
    }
    const active = activeDirectoryProbes.get(dirKey)
    if (active) {
      await active
      continue
    }
    if (stalledDirectories.size >= MAX_STALLED_DIRECTORY_PROBES) {
      return 'timeout'
    }
    if (activeDirectoryProbes.size + stalledDirectories.size >= MAX_STALLED_DIRECTORY_PROBES) {
      await new Promise((resolve) => {
        slotWaiters.push(resolve)
      })
      // Pass the slot on if this directory became busy or stalled while we waited.
      if (
        activeDirectoryProbes.has(dirKey) ||
        stalledDirectories.has(dirKey) ||
        stalledDirectories.size >= MAX_STALLED_DIRECTORY_PROBES
      ) {
        slotWaiters.shift()?.()
      }
      continue
    }
    break
  }
  let releaseGate
  const gate = new Promise((resolve) => {
    releaseGate = resolve
  })
  activeDirectoryProbes.set(dirKey, gate)
  let timer
  try {
    let probePromise
    try {
      probePromise = Promise.resolve(isFile(filePath))
    } catch {
      return 'missing'
    }
    return await new Promise((resolve) => {
      let settled = false
      const finish = (outcome) => {
        if (settled) {
          return
        }
        settled = true
        clearTimeout(timer)
        resolve(outcome)
      }
      timer = setTimeout(() => {
        stalledDirectories.add(dirKey)
        const clearStalled = () => {
          stalledDirectories.delete(dirKey)
          slotWaiters.shift()?.()
        }
        void probePromise.then(clearStalled, clearStalled)
        finish('timeout')
      }, probeTimeoutMs)
      timer.unref?.()
      probePromise.then(
        (exists) => finish(exists ? 'found' : 'missing'),
        () => finish('missing')
      )
    })
  } finally {
    clearTimeout(timer)
    activeDirectoryProbes.delete(dirKey)
    releaseGate()
    slotWaiters.shift()?.()
  }
}
//# sourceMappingURL=windows-path-probe-async.js.map
