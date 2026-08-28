/** Browser plugin for durable Agent Teams Conversation Nodes and templates. */

import type { ClientContext, SessionId } from '@deepseek-ai/dsh-client-runtime/client'
import type { SettingsScope } from '@deepseek-ai/dsh-client-runtime/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type { TeamAgentTemplate, TeamAgentsSettings } from '@deepseek-ai/dsh-experimental-team-agents'
import { TeamDock } from './TeamDock.tsx'
import { TeamMemberCard } from './TeamMemberCard.tsx'
import { TeamMessageCard } from './TeamMessageCard.tsx'
import { TeamTemplatesSection } from './TeamTemplatesSection.tsx'
import { TeamTaskCard } from './TeamTaskCard.tsx'
import type { TeamConsoleActions } from './actions.ts'
import type { TeamDockFace } from './TeamDock.tsx'
import { teamMemberDefinition } from './definitions/team-member.ts'
import { teamMessageDefinition } from './definitions/team-message.ts'
import { teamTaskDefinition } from './definitions/team-task.ts'
import { en, NS, type TeamConsoleKey, zh } from './locales.ts'
import type { ModelGroupFace, PresetOptionFace } from './TeamTemplateEditor.tsx'
import { TemplateLibraryController } from './template-store.ts'

export { teamMemberDefinition } from './definitions/team-member.ts'
export { teamMessageDefinition } from './definitions/team-message.ts'
export { teamTaskDefinition } from './definitions/team-task.ts'
export type { TeamConsoleActions } from './actions.ts'
export { TemplateLibraryController, templateOfDraft, draftProblem } from './template-store.ts'
export type { DraftSkill, SaveResult, TemplateDraft } from './template-store.ts'
export type { TeamDockFace } from './TeamDock.tsx'

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    /** Agent Teams console copy. */
    teamConsole: TeamConsoleKey
  }
}

/** Required services for Definitions, renderers, actions, settings, and copy. */
export const inject = [
  'conversationEvents', 'slots', 'locale', 'sessions', 'remote', 'remote.commands',
  'connection', 'settingsScope',
]

/** Narrowed client faces: the Host agent-team types also merge a `sessions` member. */
interface ClientSessionsFace {
  open(id: SessionId): void
}

/** Narrowed wire face: the remote registry lives in a program this package does not reference. */
interface ClientCommandsFace {
  commands: { execute(sessionId: SessionId, line: string, args: readonly unknown[]): Promise<unknown> }
}

/** Narrowed roster wire face for the base-composition select. */
interface ClientPresetsFace {
  agentPresets: { list(request: {}): Promise<{ result: { ok: boolean; value?: { presets?: { id: string; name?: string }[] } } }> }
}

/** Narrowed catalog wire face for the model selects. */
interface ClientLlmFace {
  llm: { models(request: {}): Promise<{ result: { ok: boolean; value?: { groups?: ModelGroupFace[] } } }> }
}

/** Build the shared renderer action face from this plugin's context access. */
function consoleActions(ctx: ClientContext): TeamConsoleActions {
  return {
    openSession: (id: SessionId) => {
      (ctx.sessions as unknown as ClientSessionsFace).open(id)
    },
    runCommand: (sessionId: SessionId, line: string) => {
      void (ctx.remote as unknown as ClientCommandsFace).commands.execute(sessionId, line, [])
    },
  }
}

/**
 * Bind the team-agents namespace scope. Reads `settingsScope` through the
 * narrowed service face: the providing plugin declares the Context member in
 * a program this package does not reference.
 */
function bindLibrary(ctx: ClientContext): TemplateLibraryController {
  const binder = (ctx as unknown as {
    settingsScope: { bind<T>(spec: { namespace: string }): SettingsScope<T> }
  }).settingsScope
  const scope = binder.bind<TeamAgentsSettings>({ namespace: 'team-agents' })
  return new TemplateLibraryController(scope)
}

/**
 * Stable snapshot getter over the template records for
 * `useSyncExternalStore`: `Object.entries` would mint a fresh array per call
 * and trip React's maximum-update-depth guard, so the derived pairs are
 * cached until the underlying record reference changes.
 * @param library - the template library.
 * @returns the memoized id/template pairs getter.
 */
function stableTeamsFace(library: TemplateLibraryController): {
  readonly getTeams: () => readonly (readonly [string, TeamAgentTemplate])[]
} {
  let source: Record<string, TeamAgentTemplate> | undefined
  let pairs: readonly (readonly [string, TeamAgentTemplate])[] = []
  return {
    getTeams: () => {
      const current = library.templates()
      if (current !== source) {
        source = current
        pairs = Object.entries(current)
      }
      return pairs
    },
  }
}

/**
 * Fetch the base-composition roster once per browser session for the editor
 * select; failures leave the select on `standard`.
 */
function presetsFace(ctx: ClientContext): () => readonly PresetOptionFace[] {
  let cache: readonly PresetOptionFace[] = []
  const api = (ctx as unknown as { connection?: { api?: ClientPresetsFace } }).connection?.api
  if (api?.agentPresets !== undefined) {
    void api.agentPresets.list({}).then((response) => {
      const presets = response.result.value?.presets
      if (presets !== undefined) {
        cache = presets.map(preset => ({ id: preset.id, name: preset.name }))
      }
    }).catch(() => {})
  }
  return () => cache
}

/**
 * Fetch the model catalog once per browser session for the editor selects;
 * failures leave them empty.
 */
function modelsFace(ctx: ClientContext): () => readonly ModelGroupFace[] {
  let cache: readonly ModelGroupFace[] = []
  const api = (ctx as unknown as { connection?: { api?: ClientLlmFace } }).connection?.api
  if (api?.llm !== undefined) {
    void api.llm.models({}).then((response) => {
      const groups = response.result.value?.groups
      if (groups !== undefined) cache = groups
    }).catch(() => {})
  }
  return () => cache
}

/** Register the Agent Teams Definitions, dictionary, renderers, and templates UI. */
export function apply(ctx: ClientContext): void {
  const library = bindLibrary(ctx)
  const stableTeams = stableTeamsFace(library)
  const presets = presetsFace(ctx)
  const models = modelsFace(ctx)
  ctx.conversationEvents.register(teamMemberDefinition)
  ctx.conversationEvents.register(teamTaskDefinition)
  ctx.conversationEvents.register(teamMessageDefinition)
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'client-ui-team: dictionaries')
  ctx.slots.inject('conversation.chat.node', () => ctx.slots.register({
    name: 'conversation.chat.node',
    key: 'team-member',
    locale: NS,
    inject: (): TeamConsoleActions => consoleActions(ctx),
  }, TeamMemberCard))
  ctx.slots.inject('conversation.chat.node', () => ctx.slots.register({
    name: 'conversation.chat.node',
    key: 'team-task',
    locale: NS,
  }, TeamTaskCard))
  ctx.slots.inject('conversation.chat.node', () => ctx.slots.register({
    name: 'conversation.chat.node',
    key: 'team-message',
    locale: NS,
  }, TeamMessageCard))
  ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
    name: 'conversation.input.dock',
    id: 'team',
    order: 5,
    locale: NS,
    inject: (): TeamDockFace => ({
      ...consoleActions(ctx),
      subscribeTeams: (listener: () => void) => library.subscribe(listener),
      getTeams: stableTeams.getTeams,
    }),
  }, TeamDock))
  ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section',
    id: 'team-templates',
    order: 25,
    label: () => ctx.locale.bind(NS)('templates.nav'),
    locale: NS,
    inject: () => ({ library, presets, models }),
  }, TeamTemplatesSection))
}
