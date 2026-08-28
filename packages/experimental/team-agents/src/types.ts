/** Preset agent template value shapes shared by host and client surfaces. */

import type { AgentOptions } from '@deepseek-ai/dsh-agent'
import type { ContentBlock } from '@deepseek-ai/dsh-llm'
import type { ToolRestriction } from '@deepseek-ai/dsh-tools'

/** Template-state tool scoping; isomorphic to the runtime {@link ToolRestriction}. */
export interface TemplateToolFilter {
  allow?: string[]
  deny?: string[]
}

/** One bundled skill document: inlined into team personas, written under a materialized preset's skills/. */
export interface TemplateSkill {
  name: string
  content: string
}

/** Per-teammate model route; each field independently falls back to the Lead's route. */
export interface TemplateModel {
  provider?: string
  model?: string
}

/** One agent template record in the `team-agents` settings namespace. */
export interface TeamAgentTemplate {
  name: string
  description: string
  personaPrompt: string
  tools?: TemplateToolFilter
  skills?: TemplateSkill[]
  model?: TemplateModel
  basePreset?: string
  spawnPrompt?: string
  sessionUse?: boolean
  publishedPresetId?: string
}

/** Resolved value of the `team-agents` settings namespace. */
export interface TeamAgentsSettings {
  templates: Record<string, TeamAgentTemplate>
}

/** Fully assembled spawn inputs derived from one template. */
export interface SpawnPlan {
  readonly name: string
  readonly description: string
  readonly prompt: readonly ContentBlock[]
  readonly persona: string
  readonly toolFilter?: ToolRestriction
  readonly agentOptions?: AgentOptions
}
