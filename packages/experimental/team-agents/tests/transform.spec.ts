import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  addSkillDir, disableRows, personaRowLines, replacePersonaRow, rowBlocks,
} from '../src/transform.ts'

const STANDARD = await readFile(fileURLToPath(
  new URL('../../../../apps/cli/config/agent-presets/standard/agent.cordis.yml', import.meta.url),
), 'utf8')

/** Minimal composition exercising every transform shape. */
const MINIMAL = [
  '# leading comment',
  '- id: persona',
  "  name: '@deepseek-ai/dsh-persona'",
  '  config:',
  '    text: >-',
  '      base persona',
  '- id: tool-fs',
  "  name: '@deepseek-ai/dsh-tool-fs'",
  '- id: delegation',
  '  name: cordis:group',
  '  group: true',
  '  isolate:',
  '    workflowEngine: true',
  '  config:',
  '    - id: tool-bash',
  "      name: '@deepseek-ai/dsh-tool-bash'",
  '      disabled: !!js process.platform === "win32"',
  '    - id: tool-subagent',
  "      name: '@deepseek-ai/dsh-tool-subagent'",
  '      config:',
  '        provider: spawn',
  '- id: skill-filesystem',
  "  name: '@deepseek-ai/dsh-skill-filesystem'",
  '',
].join('\n')

describe('row blocks', () => {
  it('finds rows at both nesting levels with their spans', () => {
    const blocks = rowBlocks(MINIMAL.split('\n'))
    expect(blocks.map(block => [block.id, block.indent])).toEqual([
      ['persona', 0], ['tool-fs', 0], ['delegation', 0],
      ['tool-bash', 4], ['tool-subagent', 4], ['skill-filesystem', 0],
    ])
  })

  it('spans the shipped standard composition without crossing groups', () => {
    const blocks = rowBlocks(STANDARD.split('\n'))
    expect(blocks.map(block => block.id)).toContain('persona')
    expect(blocks.map(block => block.id)).toContain('tool-subagent')
    expect(blocks.map(block => block.id)).toContain('skill-filesystem')
  })
})

describe('persona replacement', () => {
  it('splices a canonical persona row over the base one', () => {
    const transformed = replacePersonaRow(MINIMAL, 'You review code.\nLine two.')
    expect(transformed).toContain('- id: persona')
    expect(transformed).not.toContain('base persona')
    expect(transformed).toContain('      You review code.\n      Line two.')
    expect(transformed).toContain('- id: tool-fs')
    const lines = transformed.split('\n')
    const persona = lines.slice(
      lines.findIndex(line => line === '- id: persona'),
      lines.findIndex(line => line === '- id: tool-fs'),
    )
    expect(persona).toEqual(personaRowLines('You review code.\nLine two.'))
  })

  it('rejects a base without a persona row', () => {
    expect(() => replacePersonaRow('- id: tool-fs\n', 'x')).toThrow('no persona row')
  })
})

describe('row disabling', () => {
  it('inserts disabled after name when absent, replaces literal and js values', () => {
    const transformed = disableRows(MINIMAL, ['tool-fs', 'tool-bash', 'tool-subagent'])
    const lines = transformed.split('\n')
    const fs = lines.findIndex(line => line === '- id: tool-fs')
    expect(lines[fs + 1]).toBe("  name: '@deepseek-ai/dsh-tool-fs'")
    expect(lines[fs + 2]).toBe('  disabled: true')
    expect(transformed).not.toContain('!!js')
    expect(transformed).toContain('      disabled: true')
    const subagent = lines.findIndex(line => line.includes('tool-subagent') && line.includes('- id'))
    expect(lines[subagent + 2]).toBe('      disabled: true')
    expect(transformed).toContain('        provider: spawn')
  })

  it('is a no-op for unknown ids and an empty list', () => {
    expect(disableRows(MINIMAL, [])).toBe(MINIMAL)
    expect(disableRows(MINIMAL, ['does-not-exist'])).toBe(MINIMAL)
  })

  it('disables the shipped standard shell pair and web row', () => {
    const transformed = disableRows(STANDARD, ['tool-bash', 'tool-pwsh', 'tool-web'])
    expect(transformed).not.toContain('!!js process.platform')
    expect(transformed.match(/disabled: true/gu)?.length).toBeGreaterThanOrEqual(3)
  })
})

describe('skill directory wiring', () => {
  it('creates the config block on a bare row', () => {
    const transformed = addSkillDir(MINIMAL, '/abs/skills')
    expect(transformed).toContain(
      '- id: skill-filesystem\n'
      + "  name: '@deepseek-ai/dsh-skill-filesystem'\n"
      + '  config:\n'
      + '    customSkillDirs:\n'
      + '    - /abs/skills',
    )
  })

  it('appends into an existing customSkillDirs list without duplicating', () => {
    const withDirs = MINIMAL.replace(
      "  name: '@deepseek-ai/dsh-skill-filesystem'",
      "  name: '@deepseek-ai/dsh-skill-filesystem'\n  config:\n    customSkillDirs:\n      - /other",
    )
    const appended = addSkillDir(withDirs, '/abs/skills')
    expect(appended).toContain('      - /other\n      - /abs/skills')
    expect(addSkillDir(appended, '/abs/skills')).toBe(appended)
  })

  it('rejects a base without the skill row', () => {
    expect(() => addSkillDir('- id: persona\n', '/x')).toThrow('no skill-filesystem row')
  })
})
