'use strict'
Object.defineProperty(exports, '__esModule', { value: true })
exports.resolveSpawn = resolveSpawn
exports.resolveSpawnExecutableAsync = resolveSpawnExecutableAsync
const windows_command_line_1 = require('./windows-command-line')
const windows_cmd_shim_resolution_1 = require('./windows-cmd-shim-resolution')
const native_executable_resolution_1 = require('./native-executable-resolution')
const windows_path_executable_1 = require('./windows-path-executable')
const windows_system_binary_1 = require('./windows-system-binary')
const wsl_distro_allowlist_1 = require('./wsl-distro-allowlist')
const wsl_not_installed_latch_1 = require('./wsl-not-installed-latch')
/** Host-independent for Windows tests; recognized shim I/O failures fall back to cmd.exe. */
function resolveSpawn(spec, platform) {
  const args = spec.args ?? []
  ;(0, wsl_not_installed_latch_1.assertWslNotLatchedAbsent)(spec.program)
  ;(0, wsl_distro_allowlist_1.assertWslDistroAllowed)(spec.program, args)
  const base = {
    cwd: spec.cwd,
    env: spec.env,
    stdio: spec.stdio ?? ['pipe', 'pipe', 'pipe'],
    serialization: spec.serialization,
    // GUI-subsystem parents otherwise spawn visible consoles that steal foreground input.
    windowsHide: true,
    detached: spec.detached,
    windowsVerbatimArguments: spec.windowsVerbatimArguments,
    // shell:true loses argument escaping and disables windowsHide.
    shell: false,
    ...(spec.terminationBarrier && platform !== 'win32' ? { detached: true } : {})
  }
  const program = (0, windows_path_executable_1.resolveWindowsPathExecutable)(
    spec.program,
    spec.env ?? process.env,
    platform
  )
  if (platform !== 'win32' || !(0, windows_command_line_1.isCmdInterpretedProgram)(program)) {
    return { file: program, args, options: base }
  }
  // Direct shim resolution avoids cmd escaping, EDR obfuscation flags, and multiline-argument limits.
  const shim = (0, windows_cmd_shim_resolution_1.resolveWindowsCmdShim)(
    program,
    spec.env ?? process.env
  )
  if (shim) {
    return {
      file: shim.program,
      args: [...shim.prefixArgs, ...args],
      options: {
        ...base,
        ...(shim.env ? { env: shim.env } : {}),
        // Node must quote argv normally after replacing the caller-owned cmd line.
        windowsVerbatimArguments: undefined
      }
    }
  }
  // Node rejects direct .cmd/.bat spawns; build the cmd line ourselves to preserve quoting and hiding.
  const comSpec = (0, windows_system_binary_1.windowsComSpec)(spec.env ?? process.env, process.env)
  return {
    file: comSpec,
    args: [(0, windows_command_line_1.buildWindowsCmdShimCommandLine)(program, args)],
    options: { ...base, windowsVerbatimArguments: true }
  }
}
/** Async pre-spawn PATH resolution for macOS and bare Windows executables so slow dirs block no other launches. */
function resolveSpawnExecutableAsync(program, env) {
  if (
    process.platform === 'win32' &&
    (0, windows_path_executable_1.isBareWindowsExecutable)(program)
  ) {
    return (0, windows_path_executable_1.resolveWindowsPathExecutableAsync)(
      program,
      env ?? process.env
    ).then(
      (resolved) => ({ program: resolved }),
      () => ({})
    )
  }
  if (process.platform === 'darwin') {
    return native_executable_resolution_1.nativeExecutableResolver.resolveAsync(program, env).then(
      (selection) => ({ selection }),
      () => ({})
    )
  }
  return null
}
//# sourceMappingURL=spawn-resolution.js.map
