import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  ConversationNodeAssembler,
} from '@deepseek-ai/dsh-client-runtime/client'
import type {
  ChatConversationViewNode, ConversationEventInput, ConversationNodeDefinition,
  ConversationViewDefinition,
} from '@deepseek-ai/dsh-client-runtime/client'
import { describe, expect, it } from 'vitest'
import { teamMemberDefinition } from '../src/client/definitions/team-member.ts'
import { teamMessageDefinition } from '../src/client/definitions/team-message.ts'
import { teamTaskDefinition } from '../src/client/definitions/team-task.ts'
import type {} from '@deepseek-ai/dsh-experimental-agent-team'

// Replays a real persisted Lead log harvested from the keyless headless Agent
// Teams composition (examples/headless-agent/team.cordis.snapshot.yml with its
// deterministic fixture LLM) through the console Definitions: the same durable
// events the browser assembles, pinned without a subprocess.
const fixturePath = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'lead-session.jsonl')

interface LogRow {
  readonly type: string
  readonly seq?: number
  readonly time?: number
  readonly data?: unknown
}

interface ChatSnapshot {
  readonly nodes: ReadonlyMap<string, ChatConversationViewNode>
}

class ConsoleEventDefinitions {
  entries(): readonly ConversationNodeDefinition[] {
    return [teamMemberDefinition, teamTaskDefinition, teamMessageDefinition]
  }
  fallbackEntry(): undefined { return undefined }
}

class ConsoleViewDefinitions {
  entries(): readonly ConversationViewDefinition[] { return [chatViewDefinition] }
}

const chatViewDefinition: ConversationViewDefinition<ChatConversationViewNode, ChatSnapshot> = {
  target: 'chat',
  create: () => {
    let nodes = new Map<string, ChatConversationViewNode>()
    const snapshot = (): ChatSnapshot => ({ nodes })
    return {
      empty: snapshot(),
      replace: ({ nodes: values }) => {
        nodes = new Map(values.map(node => [node.key, node]))
        return snapshot()
      },
      apply: ({ upserts }) => {
        nodes = new Map(nodes)
        for (const node of upserts) nodes.set(node.key, node)
        return snapshot()
      },
    }
  },
}

const UUID_GLOBAL = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g
const UUID_CONTAINS = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/

/**
 * Replace run-random UUIDs (session and message identities) with stable
 * first-appearance tokens so the committed projection replays identically.
 * @param value - projected node value.
 * @param tokens - first-appearance token map shared across one projection.
 * @returns the normalized value.
 */
function normalizeOpaqueIds(value: unknown, tokens: Map<string, string>): unknown {
  if (typeof value === 'string') {
    if (!UUID_CONTAINS.test(value)) return value
    return value.replace(UUID_GLOBAL, (match) => {
      const existing = tokens.get(match)
      if (existing !== undefined) return existing
      const token = `id-${tokens.size + 1}`
      tokens.set(match, token)
      return token
    })
  }
  if (Array.isArray(value)) return value.map(item => normalizeOpaqueIds(item, tokens))
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, normalizeOpaqueIds(item, tokens)]),
    )
  }
  return value
}

describe('team console fixture replay', () => {
  it('assembles the console projection from the persisted Lead log', async () => {
    const rows = (await readFile(fixturePath, 'utf8'))
      .split('\n')
      .filter(line => line !== '')
      .map(line => JSON.parse(line) as LogRow)
    expect(rows[0]?.type).toBe('session')
    const inputs = rows
      .filter((row): row is LogRow & { seq: number; time: number; data: unknown } =>
        typeof row.seq === 'number')
      .map(row => ({ event: row, view: undefined }) as ConversationEventInput)
    const assembler = new ConversationNodeAssembler(
      new ConsoleEventDefinitions(),
      new ConsoleViewDefinitions(),
    )
    assembler.replaceWindow(inputs, false)
    assembler.flush()
    const nodes = [...(assembler.snapshot('chat') as ChatSnapshot).nodes.values()]
    // Exact anchor positions drift between harvests (parallel settlement
    // order); the unit suite pins anchorSeq, so this projection asserts each
    // entity's final data on deterministic keys.
    const projected = nodes.map(node => ({ kind: node.kind, data: node.data }))
    const normalized = normalizeOpaqueIds(projected, new Map()) as {
      kind: string
      data: { name?: string; taskId?: string; senderName?: string }
    }[]
    const sorted = normalized.sort((left, right) => {
      const keyOf = (row: typeof left): string => row.kind === 'team-member'
        ? String(row.data.name)
        : row.kind === 'team-task' ? String(row.data.taskId) : String(row.data.senderName)
      return keyOf(left) < keyOf(right) ? -1 : keyOf(left) > keyOf(right) ? 1 : 0
    })
    expect(sorted.map(row => row.kind)).toEqual([
      'team-member', 'team-message', 'team-member', 'team-message',
      'team-task', 'team-task',
    ])
    expect(sorted).toMatchInlineSnapshot(`
      [
        {
          "data": {
            "context": "fresh",
            "description": "Own deterministic implementation.",
            "memberSessionId": "id-1",
            "name": "implementer",
            "phase": "active",
            "provider": "spawn",
          },
          "kind": "team-member",
        },
        {
          "data": {
            "delivered": true,
            "delivery": "quiet",
            "messageId": "team-message-id-4",
            "senderId": "id-1",
            "senderName": "implementer",
            "targetId": "main-session-id-5",
            "text": "Implementation complete and verified.",
          },
          "kind": "team-message",
        },
        {
          "data": {
            "context": "fresh",
            "description": "Own deterministic research.",
            "memberSessionId": "id-2",
            "name": "researcher",
            "phase": "active",
            "provider": "spawn",
          },
          "kind": "team-member",
        },
        {
          "data": {
            "delivered": true,
            "delivery": "quiet",
            "messageId": "team-message-id-3",
            "senderId": "id-2",
            "senderName": "researcher",
            "targetId": "id-1",
            "text": "Research complete: use the deterministic finding.",
          },
          "kind": "team-message",
        },
        {
          "data": {
            "blockedBy": [],
            "description": "Collect the deterministic finding.",
            "ownerId": "id-2",
            "revision": 3,
            "status": "completed",
            "subject": "Research",
            "taskId": "task-1",
            "writeScopes": [
              "research",
            ],
          },
          "kind": "team-task",
        },
        {
          "data": {
            "blockedBy": [
              "task-1",
            ],
            "description": "Apply the deterministic finding.",
            "ownerId": "id-1",
            "revision": 3,
            "status": "completed",
            "subject": "Implementation",
            "taskId": "task-2",
            "writeScopes": [
              "implementation",
            ],
          },
          "kind": "team-task",
        },
      ]
    `)
  })
})
