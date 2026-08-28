import { describe, expect, it } from 'vitest'
import { rowsForFilter, TOOL_CATALOG } from '../src/tool-rows.ts'

describe('tool row mapping', () => {
  it('maps every catalog name to at least one row', () => {
    for (const entry of TOOL_CATALOG) {
      expect(entry.rows.length).toBeGreaterThan(0)
    }
  })

  it('resolves undefined to no rows', () => {
    expect(rowsForFilter(undefined)).toEqual({ disableRowIds: [], unapplicableTools: [] })
  })

  it('unions rows for a deny list and reports unknown names', () => {
    expect(rowsForFilter({ deny: ['bash', 'web_search'] })).toEqual({
      disableRowIds: ['tool-bash', 'tool-pwsh', 'tool-web'],
      unapplicableTools: [],
    })
    expect(rowsForFilter({ deny: ['mystery'] })).toEqual({
      disableRowIds: [],
      unapplicableTools: ['mystery'],
    })
  })

  it('disables every uncovered catalog row for an allow list', () => {
    const plan = rowsForFilter({ allow: ['fs', 'fs_search'] })
    expect(plan).toEqual({
      disableRowIds: [
        'tool-bash', 'tool-pwsh', 'tool-jobs', 'tool-skill', 'skill-filesystem',
        'tool-goal', 'tool-todo', 'tool-web', 'tool-ask-user',
        'tool-subagent', 'tool-subagent-fork', 'tool-workflow', 'tool-ralph',
      ],
      unapplicableTools: [],
    })
  })

  it('disables every catalog row for an empty allow list', () => {
    const plan = rowsForFilter({ allow: [] })
    expect(plan.disableRowIds).toHaveLength(
      new Set(TOOL_CATALOG.flatMap(entry => entry.rows)).size,
    )
    expect(plan.unapplicableTools).toEqual([])
  })
})
