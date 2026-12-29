import { mkdirSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
const person = process.env.RIG_PERSON!,
  data = process.env.RIG_DATA!
process.env.CODEX_HOME = join(person, '.codex')
process.env.HOME = process.env.USERPROFILE = person
const platform = process.platform
const put = (...p: string[]) => {
  const f = join(person, ...p)
  mkdirSync(dirname(f), { recursive: true })
  writeFileSync(f, 'keep')
}
put('.claude', 'projects', 'p1', 'chat.jsonl')
put('.claude', 'skills', 's1', 'SKILL.md')
put('.claude', 'plugins', 'x.json')
put('.claude', 'plans', 'a.md')
put('.codex', 'sessions', '2026', 'r.jsonl')
put('.codex', 'skills', 's1', 'SKILL.md')
put('.codex', 'prompts', 'a.md')
put('.gemini', 'config', 'skills', 's1', 'SKILL.md')
put('.gemini', 'antigravity-cli', 'skills', 's2', 'SKILL.md')
put('.config', 'opencode', 'agent', 'a.md')
put('.config', 'opencode', 'opencode.json')
const { setAppEnvironment } = await import('../src/shared/app-lifecycle/app-environment')
setAppEnvironment({ getPath: () => data } as never)
const { shareClaudeProfileHistory } =
  await import('../src/main/claude-accounts/profiles/setup/claude-profile-history')
const { linkClaudeProfileDirectory } =
  await import('../src/main/claude-accounts/profiles/setup/claude-profile-sharing')
const { shareCodexAccountHistory } =
  await import('../src/main/codex/history/shared-store/codex-account-history-links')
const { syncSystemCodexResourcesIntoManagedHome } =
  await import('../src/main/codex/configuration/homes/codex-home-paths')
const { linkAntigravityUserSkills } =
  await import('../src/main/antigravity/chat/antigravity-chat-user-skills')
const { writeOpenCodeInstructionsConfigDir } =
  await import('../src/main/opencode/opencode-instructions-config-dir')
const claude = join(data, 'claude-profiles', 'a1', 'home'),
  codex = join(data, 'codex-accounts', 'a1', 'home'),
  agy = join(data, 'antigravity-chat'),
  oc = join(data, 'acp-instructions', 's1')
for (const d of [claude, codex, agy, oc]) {
  mkdirSync(d, { recursive: true })
}
const run = async (n: string, f: () => unknown) => {
  try {
    await f()
  } catch (e) {
    console.log('STEP FAILED', n, String(e))
  }
}
const { writeFileSync: w } = await import('node:fs')
w(join(codex, '.orca-managed-home'), 'a1\n')
await run('1', () => shareClaudeProfileHistory({ profileHome: claude, userHome: person, platform }))
await run('2', async () => {
  for (const n of ['skills', 'plugins']) {
    await linkClaudeProfileDirectory(join(person, '.claude', n), join(claude, n), platform)
  }
})
await run('3', async () =>
  console.log(
    'OUT share',
    await shareCodexAccountHistory({
      accountHome: codex,
      storeHome: join(person, '.codex'),
      sqliteHome: null,
      indexPendingDir: join(data, 'idx'),
      platform,
      onWarning: (e) => console.log('warn', String(e))
    })
  )
)
await run('4', () => syncSystemCodexResourcesIntoManagedHome(codex))
await run('5', () => linkAntigravityUserSkills(agy, person, platform))
await run('6', () =>
  writeOpenCodeInstructionsConfigDir(oc, join(person, '.config', 'opencode'), 'x')
)
process.exit(0)
