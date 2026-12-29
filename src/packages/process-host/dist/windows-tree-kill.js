'use strict'
Object.defineProperty(exports, '__esModule', { value: true })
exports._setWindowsTaskkillLauncherForTests =
  exports.launchSystemTaskkill =
  exports.WINDOWS_TASKKILL_AFTER_ROOT_EXIT_MS =
  exports.WINDOWS_TASKKILL_DEADLINE_MS =
  exports.WINDOWS_TASKKILL_WAIT_MS =
    void 0
exports.trackedWindowsTreeKill = trackedWindowsTreeKill
exports.windowsTreeKillFor = windowsTreeKillFor
exports.inFlightWindowsTreeKill = inFlightWindowsTreeKill
exports.startWindowsTreeKill = startWindowsTreeKill
exports.waitForWindowsTreeKill = waitForWindowsTreeKill
exports.setDefaultWindowsTaskkillLauncher = setDefaultWindowsTaskkillLauncher
const node_child_process_1 = require('node:child_process')
const node_os_1 = require('node:os')
const windows_system_binary_1 = require('./windows-system-binary')
exports.WINDOWS_TASKKILL_WAIT_MS = 5_000
// Outlive the caller wait: killing the root before taskkill reads it can orphan descendants.
exports.WINDOWS_TASKKILL_DEADLINE_MS = 30_000
// Bound taskkill after root exit: Windows may reuse the PID once Node releases its handle.
exports.WINDOWS_TASKKILL_AFTER_ROOT_EXIT_MS = 2_000
const launchSystemTaskkill = (rootPid) =>
  (0, node_child_process_1.spawn)(
    (0, windows_system_binary_1.windowsSystem32Binary)('taskkill.exe'),
    ['/pid', String(rootPid), '/t', '/f'],
    {
      stdio: 'ignore',
      windowsHide: true,
      shell: false
    }
  )
exports.launchSystemTaskkill = launchSystemTaskkill
let launchTaskkill = exports.launchSystemTaskkill
// Keyed by handle, not pid: a reused pid must never join another tree's kill.
const treeKills = new WeakMap()
function trackedWindowsTreeKill(child) {
  const kill = treeKills.get(child)
  return kill && kill.verdict() !== 'unverifiable' ? kill : undefined
}
/** Any tree kill already started for this handle, settled or not: a second walk could hit a reused pid. */
function windowsTreeKillFor(child) {
  return treeKills.get(child)
}
function inFlightWindowsTreeKill(child) {
  const kill = treeKills.get(child)
  return kill?.verdict() === 'live' ? kill.settled : undefined
}
/** Delay the root fallback until taskkill fails or its deadline expires. */
function startWindowsTreeKill(child, rootPid, killRoot) {
  const existing = trackedWindowsTreeKill(child)
  if (existing) {
    return existing
  }
  let verdict = 'live'
  let resolveSettled = () => {}
  const settled = new Promise((resolve) => {
    resolveSettled = resolve
  })
  const kill = { verdict: () => verdict, settled }
  treeKills.set(child, kill)
  let killer
  let deadline
  let afterRootExit
  const abandon = () => {
    try {
      killer?.kill()
    } catch {
      /* already gone */
    }
    finish('unverifiable')
  }
  const onRootExit = () => {
    // A queued walk must not start against a pid Windows can now reuse.
    killer?.cancelPendingSpawn?.()
    afterRootExit ??= setTimeout(abandon, exports.WINDOWS_TASKKILL_AFTER_ROOT_EXIT_MS)
    afterRootExit.unref?.()
  }
  function finish(next) {
    if (verdict !== 'live') {
      return
    }
    verdict = next
    clearTimeout(deadline)
    clearTimeout(afterRootExit)
    child.off('exit', onRootExit)
    if (next === 'unverifiable') {
      if (killer?.fallback) {
        killer.fallback()
      } else {
        killRoot()
      }
    }
    resolveSettled(next)
  }
  try {
    killer = launchTaskkill(rootPid, child)
  } catch {
    finish('unverifiable')
    return kill
  }
  const prioritize = () => {
    if (process.platform !== 'win32' || killer?.pid === undefined) {
      return
    }
    try {
      // Tree termination must not inherit a background caller's scheduling penalty.
      if ((0, node_os_1.getPriority)(killer.pid) > node_os_1.constants.priority.PRIORITY_NORMAL) {
        ;(0, node_os_1.setPriority)(killer.pid, node_os_1.constants.priority.PRIORITY_NORMAL)
      }
    } catch {
      /* Priority changes are best effort; keep tracking the original termination. */
    }
  }
  const watch = (walk) => {
    killer = walk
    if (walk.pid === undefined) {
      walk.once('spawn', prioritize)
    } else {
      prioritize()
    }
    const onClose = (code) => finish(code === 0 ? 'exited' : 'unverifiable')
    walk.once('close', onClose)
    walk.once('error', (error) => {
      walk.off('close', onClose)
      if (verdict !== 'live' || !walk.recover) {
        finish('unverifiable')
        return
      }
      void walk
        .recover(error)
        .then((retry) => {
          const replacement = verdict === 'live' ? retry?.() : undefined
          if (replacement) {
            watch(replacement)
          } else {
            finish('unverifiable')
          }
        })
        .catch(() => finish('unverifiable'))
    })
  }
  watch(killer)
  deadline = setTimeout(abandon, exports.WINDOWS_TASKKILL_DEADLINE_MS)
  deadline.unref?.()
  child.once('exit', onRootExit)
  if (childProcessExited(child)) {
    onRootExit()
  }
  return kill
}
/** The tracked kill continues even if this caller stops waiting. */
function waitForWindowsTreeKill(kill, waitMs = exports.WINDOWS_TASKKILL_WAIT_MS) {
  if (kill.verdict() !== 'live') {
    return Promise.resolve(kill.verdict() === 'exited')
  }
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), waitMs)
    timer.unref?.()
    void kill.settled.then((verdict) => {
      clearTimeout(timer)
      resolve(verdict === 'exited')
    })
  })
}
function childProcessExited(child) {
  return (child.exitCode ?? null) !== null || (child.signalCode ?? null) !== null
}
function setDefaultWindowsTaskkillLauncher(launcher) {
  launchTaskkill = launcher ?? exports.launchSystemTaskkill
}
exports._setWindowsTaskkillLauncherForTests = setDefaultWindowsTaskkillLauncher
//# sourceMappingURL=windows-tree-kill.js.map
