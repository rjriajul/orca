'use strict'
Object.defineProperty(exports, '__esModule', { value: true })
exports.spawnProcess = spawnProcess
exports.setDefaultProcessLauncher = setDefaultProcessLauncher
exports.launchWithDefaultProcessLauncher = launchWithDefaultProcessLauncher
exports.launchOrSpawnProcess = launchOrSpawnProcess
exports.terminateChild = terminateChild
const spawn_resolution_1 = require('./spawn-resolution')
const spawn_observer_1 = require('./spawn-observer')
const native_process_spawn_1 = require('./native-process-spawn')
const windows_path_executable_1 = require('./windows-path-executable')
const process_spec_1 = require('./process-spec')
const wsl_distro_allowlist_1 = require('./wsl-distro-allowlist')
const wsl_not_installed_latch_1 = require('./wsl-not-installed-latch')
function spawnProcess(spec, selection) {
  const resolved = (0, spawn_resolution_1.resolveSpawn)(spec, process.platform)
  return (0, native_process_spawn_1.spawnNativeProcess)(
    resolved.file,
    resolved.args,
    resolved.options,
    selection?.program === resolved.file ? selection : undefined,
    (0, spawn_observer_1.hasSpawnObserver)() ? spawn_observer_1.notifySpawnObserver : undefined
  )
}
// Main installs this; daemon, relay, and CLI cannot depend on main code.
let defaultLauncher = null
/** runProcess uses it for specs without their own launch; returning null spawns on this thread. */
function setDefaultProcessLauncher(next) {
  defaultLauncher = next
}
function launchWithDefaultProcessLauncher(spec, outputCapture = 'head') {
  return spec.launch
    ? spec.launch(spec, outputCapture)
    : (defaultLauncher?.(spec, outputCapture) ?? null)
}
const directSpawnSpecs = new WeakSet()
function awaitPendingWindowsSpec(spec, pending, reportTerminated, runDirect) {
  const budgetMs =
    spec.timeoutMs === null ? null : (spec.timeoutMs ?? process_spec_1.DEFAULT_PROCESS_TIMEOUT_MS)
  const deadline = budgetMs === null ? null : Date.now() + budgetMs
  return new Promise((resolve, reject) => {
    let settled = false
    let timer
    const done = (act) => {
      if (settled) {
        return
      }
      settled = true
      clearTimeout(timer)
      spec.signal?.removeEventListener('abort', onAbort)
      act()
    }
    const finishEarly = (timedOut) =>
      done(() => {
        reportTerminated()
        resolve({ code: null, signal: null, stdout: '', stderr: '', timedOut })
      })
    const onAbort = () => finishEarly(false)
    spec.signal?.addEventListener('abort', onAbort, { once: true })
    if (spec.signal?.aborted) {
      return onAbort()
    }
    if (budgetMs !== null) {
      timer = setTimeout(() => finishEarly(true), budgetMs)
      timer.unref?.()
    }
    pending.then(
      (next) => {
        const remaining = deadline === null ? null : deadline - Date.now()
        if (remaining !== null && remaining <= 0) {
          return finishEarly(true)
        }
        done(() => {
          const directSpec = { ...next, timeoutMs: remaining }
          directSpawnSpecs.add(directSpec)
          resolve(runDirect(directSpec))
        })
      },
      (error) =>
        done(() => {
          reportTerminated()
          reject(error)
        })
    )
  })
}
function launchOrSpawnProcess(spec, outputCapture = 'head') {
  if (directSpawnSpecs.delete(spec)) {
    return { launched: null, child: spawnProcess(spec) }
  }
  const launched = launchWithDefaultProcessLauncher(spec, outputCapture)
  if (
    !launched &&
    process.platform === 'win32' &&
    (0, windows_path_executable_1.isBareWindowsExecutable)(spec.program)
  ) {
    ;(0, wsl_not_installed_latch_1.assertWslNotLatchedAbsent)(spec.program)
    ;(0, wsl_distro_allowlist_1.assertWslDistroAllowed)(spec.program, spec.args ?? [])
    const lookup = (0, windows_path_executable_1.resolveWindowsPathExecutableAsync)(
      spec.program,
      spec.env ?? process.env
    ).then((program) => ({ ...spec, program }))
    return {
      launched: null,
      pending: (reportTerminated, runDirect) =>
        awaitPendingWindowsSpec(spec, lookup, reportTerminated, runDirect)
    }
  }
  return { launched, child: launched?.child ?? spawnProcess(spec) }
}
/** Best-effort root termination; tree termination is handled separately. */
function terminateChild(child, signal) {
  try {
    child.kill(signal)
  } catch {
    /* already gone */
  }
}
//# sourceMappingURL=spawn-process.js.map
