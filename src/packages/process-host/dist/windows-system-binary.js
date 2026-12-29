'use strict'
Object.defineProperty(exports, '__esModule', { value: true })
exports.windowsSystemRoot = windowsSystemRoot
exports.windowsComSpec = windowsComSpec
exports.windowsPowerShellPath = windowsPowerShellPath
exports.windowsSystem32Binary = windowsSystem32Binary
// Use Windows separators even when planning commands or testing from a POSIX host.
const node_path_1 = require('node:path')
const WINDOWS_DRIVE_PREFIX = /^[a-z]:[\\/]/i
function readCaseInsensitiveEnv(env, lowerKey) {
  if (!env) {
    return undefined
  }
  for (const [key, value] of Object.entries(env)) {
    if (key.toLowerCase() === lowerKey && typeof value === 'string') {
      const trimmed = value.trim()
      if (trimmed) {
        return trimmed
      }
    }
  }
  return undefined
}
function driveRootedOrUndefined(value) {
  const trimmed = value?.trim()
  return trimmed && WINDOWS_DRIVE_PREFIX.test(trimmed) ? trimmed : undefined
}
// Absolute drive-rooted system paths avoid stripped/blank env vars and cwd-relative lookups.
function windowsSystemRoot(env = process.env, fallbackEnv) {
  return (
    driveRootedOrUndefined(readCaseInsensitiveEnv(env, 'systemroot')) ??
    driveRootedOrUndefined(readCaseInsensitiveEnv(env, 'windir')) ??
    driveRootedOrUndefined(readCaseInsensitiveEnv(fallbackEnv, 'systemroot')) ??
    driveRootedOrUndefined(readCaseInsensitiveEnv(fallbackEnv, 'windir')) ??
    'C:\\Windows'
  )
}
function windowsComSpec(env = process.env, fallbackEnv) {
  const candidate =
    readCaseInsensitiveEnv(env, 'comspec') ?? readCaseInsensitiveEnv(fallbackEnv, 'comspec')
  if (candidate && WINDOWS_DRIVE_PREFIX.test(candidate)) {
    return candidate
  }
  return node_path_1.win32.join(windowsSystemRoot(env, fallbackEnv), 'System32', 'cmd.exe')
}
function windowsPowerShellPath(env = process.env) {
  return node_path_1.win32.join(
    windowsSystemRoot(env),
    'System32',
    'WindowsPowerShell',
    'v1.0',
    'powershell.exe'
  )
}
function windowsSystem32Binary(fileName, env = process.env) {
  return node_path_1.win32.join(windowsSystemRoot(env), 'System32', fileName)
}
//# sourceMappingURL=windows-system-binary.js.map
