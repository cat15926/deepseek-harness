/** Browser-side controller over the team-agents template library. */

import type { SettingsScope } from '@deepseek-ai/dsh-client-runtime/client'
import type {
  TeamAgentTemplate, TeamAgentsSettings, TemplateSkill,
} from '@deepseek-ai/dsh-experimental-team-agents'

/** Client-local copy of the template id pattern (host packages stay value-free here). */
const TEMPLATE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u

/**
 * Client-local copy of the id slug derivation.
 * @param name - display name typed in the form.
 * @returns the folded kebab-case id, possibly empty.
 */
function slugFromName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/gu, '-').replace(/^-+|-+$/gu, '')
}

/** One skill row in the editor's draft form. */
export interface DraftSkill {
  name: string
  content: string
}

/** Editor form state for one template being created or edited. */
export interface TemplateDraft {
  /** Template id when editing an existing record; undefined while creating. */
  readonly editingId: string | undefined
  name: string
  description: string
  personaPrompt: string
  /** Tool scoping mode chosen in the form; `off` leaves tools unset. */
  toolMode: 'off' | 'allow' | 'deny'
  toolNames: string[]
  skills: DraftSkill[]
  modelProvider: string
  modelName: string
  basePreset: string
  spawnPrompt: string
  sessionUse: boolean
}

/** Save outcome for the editor form. */
export type SaveResult = { ok: true; id: string } | { ok: false; error: string }

/**
 * Derive the record value from one editor draft.
 * @param draft - editor form state.
 * @returns the settings record, with empty optionals omitted.
 */
export function templateOfDraft(draft: TemplateDraft): TeamAgentTemplate {
  return {
    name: draft.name,
    description: draft.description,
    personaPrompt: draft.personaPrompt,
    ...draft.toolMode !== 'off' ? { tools: { [draft.toolMode]: draft.toolNames } } : {},
    ...draft.skills.length > 0
      ? { skills: draft.skills.map((skill): TemplateSkill => ({ name: skill.name, content: skill.content })) }
      : {},
    ...(draft.modelProvider !== '' || draft.modelName !== '')
      ? {
        model: {
          ...draft.modelProvider !== '' ? { provider: draft.modelProvider } : {},
          ...draft.modelName !== '' ? { model: draft.modelName } : {},
        },
      }
      : {},
    ...draft.basePreset !== '' ? { basePreset: draft.basePreset } : {},
    ...draft.spawnPrompt !== '' ? { spawnPrompt: draft.spawnPrompt } : {},
    sessionUse: draft.sessionUse,
  }
}

/**
 * Client-side mirror of the host validation: the cheap constraints the form
 * can name precisely. The host validate remains the authority.
 * @param id - template id.
 * @param template - record value.
 * @returns the first violation, or undefined.
 */
export function draftProblem(id: string, template: TeamAgentTemplate): string | undefined {
  if (!TEMPLATE_ID.test(id) || id === 'lead' || id.length > 64) {
    return 'id must be kebab-case, at most 64 characters, and not "lead"'
  }
  if (template.name.trim() === '') return 'name is required'
  if (template.description.trim() === '') return 'description is required'
  if (template.personaPrompt.includes('{{')) {
    return 'persona must not contain "{{": the persona section interpolates strictly'
  }
  for (const skill of template.skills ?? []) {
    if (!TEMPLATE_ID.test(skill.name)) return `skill "${skill.name}" must be kebab-case`
    if (skill.content.includes('{{')) return `skill "${skill.name}" must not contain "{{"`
  }
  return undefined
}

/**
 * Owns the browser view of the `team-agents` settings namespace: snapshot
 * reads, subscription, and template-record writes through the scope's
 * revision-fenced field write.
 */
export class TemplateLibraryController {
  private readonly scope: SettingsScope<TeamAgentsSettings>

  /**
   * @param scope - the bound settings scope for the `team-agents` namespace.
   */
  constructor(scope: SettingsScope<TeamAgentsSettings>) {
    this.scope = scope
  }

  /** @returns the current template records, empty before the first sync. */
  templates(): Record<string, TeamAgentTemplate> {
    return this.scope.getSnapshot().value?.templates ?? {}
  }

  /**
   * Observe template-record changes.
   * @param listener - invoked after each snapshot replacement.
   * @returns the disposer.
   */
  subscribe(listener: () => void): () => void {
    return this.scope.subscribe(listener)
  }

  /** @returns whether the host document accepts writes from this client. */
  writable(): boolean {
    return this.scope.getSnapshot().writable
  }

  /**
   * Save one draft as a template record.
   * @param draft - editor form state.
   * @returns the saved id, or the first violation.
   */
  async save(draft: TemplateDraft): Promise<SaveResult> {
    const current = this.templates()
    const id = draft.editingId ?? slugFromName(draft.name)
    const template = templateOfDraft(draft)
    const problem = draftProblem(id, template)
    if (problem !== undefined) return { ok: false, error: problem }
    if (draft.editingId === undefined && current[id] !== undefined) {
      return { ok: false, error: `template id "${id}" is already in use` }
    }
    await this.scope.set('templates', { ...current, [id]: template })
    return { ok: true, id }
  }

  /**
   * Remove one template record; materialized presets stay behind for the
   * presets page to delete deliberately.
   * @param id - template id.
   */
  async remove(id: string): Promise<void> {
    const next: Record<string, TeamAgentTemplate> = {}
    for (const [key, template] of Object.entries(this.templates())) {
      if (key !== id) next[key] = template
    }
    await this.scope.set('templates', next)
  }
}
