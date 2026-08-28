/** Template tool names mapped to the composition rows they control. */

import type { TemplateToolFilter } from './types.ts'

/** One template-selectable capability and the preset rows it maps onto. */
export interface ToolCatalogEntry {
  readonly tool: string
  readonly rows: readonly string[]
}

/**
 * The template tool catalog: user-facing names over the shipped standard
 * composition's rows. A name maps to every row that could provide it across
 * platforms (bash covers the platform-exclusive shell pair).
 */
export const TOOL_CATALOG: readonly ToolCatalogEntry[] = [
  { tool: 'bash', rows: ['tool-bash', 'tool-pwsh'] },
  { tool: 'fs', rows: ['tool-fs'] },
  { tool: 'fs_search', rows: ['tool-fs-search'] },
  { tool: 'jobs', rows: ['tool-jobs'] },
  { tool: 'skill', rows: ['tool-skill', 'skill-filesystem'] },
  { tool: 'goal', rows: ['tool-goal'] },
  { tool: 'todo', rows: ['tool-todo'] },
  { tool: 'web_search', rows: ['tool-web'] },
  { tool: 'ask_user', rows: ['tool-ask-user'] },
  { tool: 'subagent', rows: ['tool-subagent', 'tool-subagent-fork'] },
  { tool: 'workflow', rows: ['tool-workflow', 'tool-ralph'] },
]

const ROWS_BY_TOOL = new Map(TOOL_CATALOG.map(entry => [entry.tool, entry.rows]))

/** Outcome of resolving one template filter against the catalog. */
export interface RowFilterPlan {
  /** Composition rows to disable when materializing a preset. */
  readonly disableRowIds: readonly string[]
  /** Filtered tool names with no catalog mapping; team spawn still applies them. */
  readonly unapplicableTools: readonly string[]
}

/**
 * Resolve one template tool filter to the preset rows it disables.
 * A deny list disables its own rows; an allow list disables every catalog
 * row the list does not cover. Unknown names never disable anything and are
 * reported as unapplicable instead.
 * @param filter - template tool scoping; undefined means no rows disable.
 * @returns the row-disable plan for preset materialization.
 */
export function rowsForFilter(filter: TemplateToolFilter | undefined): RowFilterPlan {
  if (filter === undefined) return { disableRowIds: [], unapplicableTools: [] }
  const names = filter.allow ?? filter.deny ?? []
  const unapplicable = names.filter(name => !ROWS_BY_TOOL.has(name))
  if (filter.deny !== undefined) {
    return {
      disableRowIds: [...new Set(filter.deny.flatMap(name => ROWS_BY_TOOL.get(name) ?? []))],
      unapplicableTools: unapplicable,
    }
  }
  const allow = filter.allow ?? []
  const covered = new Set(allow.flatMap(name => ROWS_BY_TOOL.get(name) ?? []))
  const disableRowIds = TOOL_CATALOG.flatMap(entry => entry.rows)
    .filter(row => !covered.has(row))
  return { disableRowIds, unapplicableTools: unapplicable }
}
