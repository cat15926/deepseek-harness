import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import {
  collisionOf, composeComposition, MATERIALIZE_MARKER, materializeTemplate, readMarker,
} from '../src/materialize.ts'
import type { TeamAgentTemplate } from '../src/types.ts'

const STANDARD = await readFile(fileURLToPath(
  new URL('../../../../apps/cli/config/agent-presets/standard/agent.cordis.yml', import.meta.url),
), 'utf8')

const reviewer: TeamAgentTemplate = {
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

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'team-agents-'))
  roots.push(dir)
  return dir
}

describe('collision classification', () => {
  it('classifies absent, ours, and foreign markers', () => {
    expect(collisionOf(undefined)).toBe('free')
    expect(collisionOf({ system: 'team-agents', templateId: 'x' })).toBe('ours')
    expect(collisionOf(null)).toBe('foreign')
    expect(collisionOf({ other: true })).toBe('foreign')
  })

  it('reads markers from disk with undefined for absence', () => {
    const dir = tempDir()
    expect(readMarker(dir)).toBeUndefined()
    writeFileSync(join(dir, MATERIALIZE_MARKER), '{"system":"team-agents","templateId":"x"}')
    expect(readMarker(dir)).toEqual({ system: 'team-agents', templateId: 'x' })
    writeFileSync(join(dir, MATERIALIZE_MARKER), 'not json')
    expect(readMarker(dir)).toBeUndefined()
  })
})

describe('composition', () => {
  it('chains persona, tool disabling, and the skill directory over standard', () => {
    const text = composeComposition(reviewer, STANDARD, '/presets/code-reviewer/skills')
    expect(text).toContain('You are a meticulous reviewer.')
    expect(text).not.toContain('!!js process.platform')
    expect(text.match(/disabled: true/gu)?.length).toBeGreaterThanOrEqual(3)
    expect(text).toContain('- /presets/code-reviewer/skills')
    expect(text).toContain('- id: tool-fs')
  })

  it('skips the skill directory without bundled skills', () => {
    const bare: TeamAgentTemplate = {
      name: 'Plain', description: 'plain', personaPrompt: 'You are plain.',
    }
    const text = composeComposition(bare, STANDARD, '/presets/plain/skills')
    expect(text).not.toContain('customSkillDirs')
  })
})

describe('materialization', () => {
  it('writes the full preset directory with sorted manifest', async () => {
    const root = tempDir()
    const dir = join(root, 'code-reviewer')
    const written = await materializeTemplate(reviewer, 'code-reviewer', STANDARD, dir)
    expect(written).toEqual([
      MATERIALIZE_MARKER,
      'agent.cordis.yml',
      'preset.yml',
      'skills/checklist/SKILL.md',
    ])
    expect(readFileSync(join(dir, 'skills', 'checklist', 'SKILL.md'), 'utf8')).toBe('read twice\n')
    expect(readFileSync(join(dir, 'preset.yml'), 'utf8')).toContain('name: Code Reviewer')
    expect(readMarker(dir)).toEqual({ system: 'team-agents', templateId: 'code-reviewer' })
    const composition = readFileSync(join(dir, 'agent.cordis.yml'), 'utf8')
    expect(composition).toContain('You are a meticulous reviewer.')
    expect(composition).toContain('customSkillDirs')
  })

  it('rewrites idempotently and clears removed skills', async () => {
    const root = tempDir()
    const dir = join(root, 'code-reviewer')
    await materializeTemplate(reviewer, 'code-reviewer', STANDARD, dir)
    mkdirSync(join(dir, 'skills', 'stale'), { recursive: true })
    writeFileSync(join(dir, 'skills', 'stale', 'SKILL.md'), 'old')
    const edited: TeamAgentTemplate = { ...reviewer, skills: [] }
    await materializeTemplate(edited, 'code-reviewer', STANDARD, dir)
    expect(existsSync(join(dir, 'skills', 'checklist'))).toBe(false)
    expect(existsSync(join(dir, 'skills', 'stale'))).toBe(false)
    expect(readFileSync(join(dir, 'agent.cordis.yml'), 'utf8')).not.toContain('customSkillDirs')
  })
})
