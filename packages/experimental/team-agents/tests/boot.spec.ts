import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readFile } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Context } from '@deepseek-ai/cordis'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import Include from '@deepseek-ai/cordis-plugin-include'
import AgentPresets from '@deepseek-ai/dsh-agent-presets'
import FileSettingsProvider from '@deepseek-ai/dsh-settings-file'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as TeamAgents from '../src/index.ts'

// A real service composition (file-backed settings provider + the preset
// roster + this plugin), not the Loader: config-row assembly is covered by
// the keyless headless team snapshot, which composes the same plugins.
const STANDARD_COMPOSITION = await readFile(fileURLToPath(
  new URL('../../../../apps/cli/config/agent-presets/standard/agent.cordis.yml', import.meta.url),
), 'utf8')

const reviewerTemplate = {
  name: 'Code Reviewer',
  description: 'reviews code changes',
  personaPrompt: 'You are a meticulous reviewer.',
  tools: { deny: ['bash', 'web_search'] },
  skills: [{ name: 'checklist', content: 'read twice' }],
  model: { model: 'deepseek-chat' },
}

const roots: string[] = []

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

interface Harness {
  readonly ctx: Context
  readonly presetsRoot: string
}

async function harness(): Promise<Harness> {
  const home = mkdtempSync(join(tmpdir(), 'team-agents-boot-'))
  roots.push(home)
  const presetsRoot = join(home, 'user-presets')
  mkdirSync(join(presetsRoot, 'standard'), { recursive: true })
  writeFileSync(join(presetsRoot, 'standard', 'agent.cordis.yml'), STANDARD_COMPOSITION)
  writeFileSync(
    join(presetsRoot, 'standard', 'preset.yml'),
    'name: standard\ndescription: base for derivation\n',
  )
  const ctx = new Context()
  ctx.baseUrl = pathToFileURL(presetsRoot).href + '/'
  await ctx.plugin(Loader)
  ctx.loader.builtins.include = Include
  await ctx.plugin(FileSettingsProvider, { path: join(home, 'settings.yaml'), dshHome: home, watch: false })
  await ctx.plugin(AgentPresets, {
    default: 'standard',
    roots: [{ path: presetsRoot, trust: 'user' }],
    includeUserRoot: false,
  })
  await ctx.plugin(TeamAgents)
  await vi.waitFor(() => {
    expect((ctx.settings.describe() as { ns: string }[]).map(entry => entry.ns))
      .toContain('team-agents')
  })
  return { ctx, presetsRoot }
}

describe('team-agents boot composition', () => {
  it('materializes a template after a settings write and lists it on the roster', async () => {
    const { ctx, presetsRoot } = await harness()
    await ctx.settings.update(TeamAgents.TEAM_AGENTS_NS, { templates: { 'code-reviewer': reviewerTemplate } })
    const dir = join(presetsRoot, 'code-reviewer')
    await vi.waitFor(() => { expect(readFileSync(join(dir, 'agent.cordis.yml'), 'utf8')).toContain('meticulous reviewer') })
    expect(readFileSync(join(dir, 'skills', 'checklist', 'SKILL.md'), 'utf8')).toBe('read twice\n')
    const roster = await ctx.agentPresets.list()
    expect(roster.map(preset => preset.id)).toContain('code-reviewer')
  })

  it('regenerates on template edit and skips a foreign directory', async () => {
    const { ctx, presetsRoot } = await harness()
    await ctx.settings.update(TeamAgents.TEAM_AGENTS_NS, { templates: { 'code-reviewer': reviewerTemplate } })
    const dir = join(presetsRoot, 'code-reviewer')
    await vi.waitFor(() => { expect(readFileSync(join(dir, 'agent.cordis.yml'), 'utf8')).toContain('meticulous reviewer') })
    await ctx.settings.update(TeamAgents.TEAM_AGENTS_NS, {
      templates: { 'code-reviewer': { ...reviewerTemplate, personaPrompt: 'You are terser.' } },
    })
    await vi.waitFor(() => { expect(readFileSync(join(dir, 'agent.cordis.yml'), 'utf8')).toContain('You are terser.') })

    const foreignDir = join(presetsRoot, 'foreign-one')
    mkdirSync(foreignDir, { recursive: true })
    writeFileSync(join(foreignDir, 'agent.cordis.yml'), '- id: persona\n')
    await ctx.settings.update(TeamAgents.TEAM_AGENTS_NS, {
      templates: {
        'code-reviewer': reviewerTemplate,
        'foreign-one': { name: 'F', description: 'f', personaPrompt: 'You are F.' },
      },
    })
    await vi.waitFor(() => { expect(readFileSync(join(foreignDir, 'agent.cordis.yml'), 'utf8')).toBe('- id: persona\n') })
  })
})
