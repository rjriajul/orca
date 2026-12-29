import fs from 'node:fs'
import { join } from 'node:path'
import { removeTreeSync } from '../src/shared/file-write/windows-transient-lock-removal'
import { done, has, put, root, say } from './kit'
const fill = (n: string) => {
  for (const k of ['junction', 'dirlink', 'top']) {
    put(n, 'person', k, 'a b', 'ü.md')
  }
  put(n, 'data', 'sub', 'own.txt')
  put(n, 'data', 'sub', 'two.txt')
  fs.symlinkSync(
    join(root, n, 'person', 'junction'),
    join(root, n, 'data', 'sub', 'junction'),
    'junction'
  )
  fs.symlinkSync(
    join(root, n, 'person', 'junction'),
    join(root, n, 'data', 'zz broken'),
    'junction'
  )
  fs.symlinkSync(join(root, n, 'person', 'dirlink'), join(root, n, 'data', 'sub', 'dirlink'), 'dir')
  fs.symlinkSync(join(root, n, 'person', 'top'), join(root, n, 'toplink'), 'junction')
}
const report = (n: string, e = '') =>
  say(n, {
    junction: has(n, 'person', 'junction', 'a b', 'ü.md'),
    dirlink: has(n, 'person', 'dirlink', 'a b', 'ü.md'),
    top: has(n, 'person', 'top', 'a b', 'ü.md'),
    dataLeft: has(n, 'data'),
    topLeft: has(n, 'toplink'),
    e
  })
const go = async (n: string, rm: (p: string) => unknown) => {
  fill(n)
  let e = ''
  try {
    await rm(join(root, n, 'data'))
    await rm(join(root, n, 'toplink'))
  } catch (x) {
    e = String(x)
  }
  report(n, e)
}
void done(async () => {
  await go('raw rmSync', (p) => fs.rmSync(p, { recursive: true, force: true }))
  await go('fs.promises.rm', (p) => fs.promises.rm(p, { recursive: true, force: true }))
  await go(
    'callback rm',
    (p) =>
      new Promise<void>((r, j) =>
        fs.rm(p, { recursive: true, force: true }, (e) => (e ? j(e) : r()))
      )
  )
  await go('removeTreeSync', removeTreeSync)
  await go('missing', () => removeTreeSync(join(root, 'nope')))
})
