// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SettingsScope } from '@deepseek-ai/dsh-client-runtime/client'
import { makeTranslate } from '@deepseek-ai/dsh-client-test-runtime'
import { TeamSpawnModal } from '../src/client/TeamSpawnModal.tsx'
import { TeamTemplatesSection } from '../src/client/TeamTemplatesSection.tsx'
import {
  draftProblem, TemplateLibraryController, templateOfDraft, type TemplateDraft,
} from '../src/client/template-store.ts'
import { emptyDraft } from '../src/client/TeamTemplateEditor.tsx'
import { zh } from '../src/client/locales.ts'
import type { TeamAgentTemplate, TeamAgentsSettings } from '@deepseek-ai/dsh-experimental-team-agents'

afterEach(cleanup)

/** Fake settings scope the controller reads and writes. */
class FakeScope implements SettingsScope<TeamAgentsSettings> {
  records: Record<string, TeamAgentTemplate> = {}
  readonly listeners: (() => void)[] = []

  getSnapshot(): {
    status: 'ready'
    value: TeamAgentsSettings
    base: unknown
    user: unknown
    revision: number
    writable: boolean
    mode: 'host'
  } {
    return {
      status: 'ready',
      value: { templates: this.records },
      base: undefined,
      user: undefined,
      revision: 1,
      writable: true,
      mode: 'host',
    }
  }

  subscribe(listener: () => void): () => void {
    this.listeners.push(listener)
    return () => {
      const index = this.listeners.indexOf(listener)
      if (index >= 0) this.listeners.splice(index, 1)
    }
  }

  async set(field: string, value: unknown): Promise<void> {
    expect(field).toBe('templates')
    this.records = value as Record<string, TeamAgentTemplate>
    for (const listener of [...this.listeners]) listener()
  }

  async unset(field: string): Promise<void> {
    expect(field).toBe('templates')
  }
}

const draft = (extra: Partial<TemplateDraft> = {}): TemplateDraft => ({
  ...emptyDraft(),
  name: 'Code Reviewer',
  description: 'reviews code changes',
  personaPrompt: 'You are a meticulous reviewer.',
  ...extra,
})

describe('template drafts', () => {
  it('derives records with optionals omitted and lists carried', () => {
    const plain = templateOfDraft(draft())
    expect(plain).toEqual({
      name: 'Code Reviewer',
      description: 'reviews code changes',
      personaPrompt: 'You are a meticulous reviewer.',
      sessionUse: true,
    })
    const full = templateOfDraft(draft({
      toolMode: 'deny',
      toolNames: ['bash'],
      skills: [{ name: 'checklist', content: 'read twice' }],
      modelProvider: 'deepseek-official',
      modelName: 'deepseek-chat',
      basePreset: 'code',
      spawnPrompt: 'begin',
    }))
    expect(full).toEqual({
      name: 'Code Reviewer',
      description: 'reviews code changes',
      personaPrompt: 'You are a meticulous reviewer.',
      tools: { deny: ['bash'] },
      skills: [{ name: 'checklist', content: 'read twice' }],
      model: { provider: 'deepseek-official', model: 'deepseek-chat' },
      basePreset: 'code',
      spawnPrompt: 'begin',
      sessionUse: true,
    })
  })

  it('names the client-side validation violations', () => {
    expect(draftProblem('Bad Id', templateOfDraft(draft()))).toContain('kebab-case')
    expect(draftProblem('lead', templateOfDraft(draft()))).toContain('"lead"')
    expect(draftProblem('ok', templateOfDraft(draft({ personaPrompt: 'see {{x}}' })))).toContain('"{{"')
    expect(draftProblem('ok', templateOfDraft(draft({ skills: [{ name: 'Bad', content: 'x' }] }))))
      .toContain('kebab-case')
    expect(draftProblem('ok', templateOfDraft(draft({ skills: [{ name: 'ok', content: '{{}}' }] }))))
      .toContain('"{{"')
    expect(draftProblem('ok', templateOfDraft(draft({ name: '  ' })))).toContain('name is required')
    expect(draftProblem('ok', templateOfDraft(draft({ description: '' })))).toContain('description')
    expect(draftProblem('ok', templateOfDraft(draft()))).toBeUndefined()
  })
})

describe('template library controller', () => {
  it('saves a draft under its slug, rejects collisions, and removes records', async () => {
    const scope = new FakeScope()
    const library = new TemplateLibraryController(scope)
    const saved = await library.save(draft())
    expect(saved).toEqual({ ok: true, id: 'code-reviewer' })
    expect(Object.keys(scope.records)).toEqual(['code-reviewer'])
    const again = await library.save(draft({ name: 'code reviewer' }))
    expect(again).toEqual({ ok: false, error: 'template id "code-reviewer" is already in use' })
    await library.remove('code-reviewer')
    expect(scope.records).toEqual({})
  })

  it('reports templates reactively to subscribers', async () => {
    const scope = new FakeScope()
    const library = new TemplateLibraryController(scope)
    let notified = 0
    library.subscribe(() => { notified += 1 })
    await library.save(draft())
    expect(notified).toBe(1)
    expect(library.templates()['code-reviewer']?.name).toBe('Code Reviewer')
    expect(library.writable()).toBe(true)
  })
})

describe('team spawn modal', () => {
  it('spawns a selected template with the as-name and resets', () => {
    const spawn = vi.fn()
    const templates: readonly (readonly [string, TeamAgentTemplate])[] = [
      ['researcher', { name: 'Researcher', description: 'researches', personaPrompt: 'p' }],
    ]
    render(<TeamSpawnModal
      open
      templates={templates}
      onClose={() => {}}
      spawn={spawn}
      t={makeTranslate(zh)}
    />)
    expect(screen.getByText('researches')).toBeTruthy()
    expect(screen.getByRole('button', { name: '拉起' }).getAttribute('disabled')).not.toBeNull()
    fireEvent.click(screen.getByText('Researcher'))
    fireEvent.change(screen.getByDisplayValue(''), { target: { value: 'scout' } })
    fireEvent.click(screen.getByRole('button', { name: '拉起' }))
    expect(spawn).toHaveBeenCalledWith('researcher', 'scout')
  })

  it('shows the empty note without templates', () => {
    render(<TeamSpawnModal
      open
      templates={[]}
      onClose={() => {}}
      spawn={() => {}}
      t={makeTranslate(zh)}
    />)
    expect(screen.getByText('没有可用模板；先在设置中创建。')).toBeTruthy()
  })
})

describe('team templates section', () => {
  it('renders cards and removes through the confirm modal', async () => {
    const scope = new FakeScope()
    scope.records = {
      'code-reviewer': {
        name: 'Code Reviewer',
        description: 'reviews code changes',
        personaPrompt: 'You are a meticulous reviewer.',
        tools: { deny: ['bash'] },
      },
    }
    const library = new TemplateLibraryController(scope)
    render(<TeamTemplatesSection
      close={() => {}}
      useSessions={() => undefined as never}
      useWorkspaces={() => undefined as never}
      library={library}
      presets={() => []}
      models={() => []}
      t={makeTranslate(zh) as never}
    />)
    expect(screen.getByText('reviews code changes')).toBeTruthy()
    expect(screen.getByText('deny: bash')).toBeTruthy()
    expect(screen.getByText('已同步为预设')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '删除' }))
    const deleteButtons = screen.getAllByRole('button', { name: '删除' })
    fireEvent.click(deleteButtons[deleteButtons.length - 1] as HTMLElement)
    await act(async () => {})
    expect(screen.queryByText('reviews code changes')).toBeNull()
  })

  it('shows the empty state and opens the editor for a new template', () => {
    const scope = new FakeScope()
    const library = new TemplateLibraryController(scope)
    render(<TeamTemplatesSection
      close={() => {}}
      useSessions={() => undefined as never}
      useWorkspaces={() => undefined as never}
      library={library}
      presets={() => []}
      models={() => []}
      t={makeTranslate(zh) as never}
    />)
    expect(screen.getByText('还没有模板')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '新建模板' }))
    expect(screen.getByText('人格提示词')).toBeTruthy()
  })
})
