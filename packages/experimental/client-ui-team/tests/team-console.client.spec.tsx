// @vitest-environment jsdom
import { Context } from '@deepseek-ai/cordis'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ConversationEventRegistry, ConversationNodeAssembler, SlotRegistry,
} from '@deepseek-ai/dsh-client-runtime/client'
import type {
  ChatConversationViewNode, ConversationEventInput, ConversationMatch, ConversationNodeDefinition,
  ConversationViewDefinition, SessionId,
} from '@deepseek-ai/dsh-client-runtime/client'
import type {
  TeamMemberPhase, TeamMemberSnapshot, TeamMessageId, TeamMessageSnapshot, TeamTaskId, TeamTaskSnapshot,
} from '@deepseek-ai/dsh-experimental-agent-team'
import { apply as applyLocale, inject as localeInject } from '@deepseek-ai/dsh-client-locale/client'
import { makeTranslate, stubSettingsScope } from '@deepseek-ai/dsh-client-test-runtime'
import { TeamMemberCard, type TeamMemberCardProps } from '../src/client/TeamMemberCard.tsx'
import { TeamMessageCard, type TeamMessageCardProps } from '../src/client/TeamMessageCard.tsx'
import { TeamTaskCard, type TeamTaskCardProps } from '../src/client/TeamTaskCard.tsx'
import { apply, inject } from '../src/client/index.ts'
import { TeamDock, type TeamDockProps } from '../src/client/TeamDock.tsx'
import { deriveTeamPanel } from '../src/client/team-panel.ts'
import { zh } from '../src/client/locales.ts'
import {
  projectTeamMessage, type TeamMemberChatData, type TeamMessageChatData, type TeamTaskChatData,
} from '../src/client/team-events.ts'
import { teamMemberDefinition } from '../src/client/definitions/team-member.ts'
import { teamMessageDefinition, type TeamMessageState } from '../src/client/definitions/team-message.ts'
import { teamTaskDefinition } from '../src/client/definitions/team-task.ts'
import { apply as applyNode } from '../src/index.ts'
import { apply as applyInvariant } from '../src/invariant.ts'
import type {} from '@deepseek-ai/dsh-experimental-agent-team'

afterEach(cleanup)

const LEAD_ID = 'lead-session' as SessionId

interface ChatSnapshot {
  readonly nodes: ReadonlyMap<string, ChatConversationViewNode>
}

class TestEventDefinitions {
  entries(): readonly ConversationNodeDefinition[] {
    return [teamMemberDefinition, teamTaskDefinition, teamMessageDefinition]
  }
  fallbackEntry(): undefined { return undefined }
}

class TestViewDefinitions {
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

function at(seq: number, type: string, data: unknown): ConversationEventInput {
  return { event: { seq, time: seq * 100, type, data } as ConversationEventInput['event'], view: undefined }
}

function assembler(entries: readonly ConversationEventInput[], hasMore = false): ConversationNodeAssembler {
  const value = new ConversationNodeAssembler(new TestEventDefinitions(), new TestViewDefinitions())
  value.replaceWindow(entries, hasMore)
  value.flush()
  return value
}

function nodes(value: ConversationNodeAssembler): ChatConversationViewNode[] {
  return [...(value.snapshot('chat') as ChatSnapshot).nodes.values()]
}

function nodeByKind(value: ConversationNodeAssembler, kind: string): ChatConversationViewNode {
  const found = nodes(value).find(node => node.kind === kind)
  if (found === undefined) throw new Error(`missing ${kind} node`)
  return found
}

const memberSnapshot = (
  id: string,
  phase: TeamMemberPhase,
  extra: Partial<TeamMemberSnapshot> = {},
): { version: 1; teamId: string; member: TeamMemberSnapshot } => ({
  version: 1,
  teamId: 'team-1',
  member: {
    id: id as SessionId,
    name: `teammate-${id}`,
    description: 'implements features',
    provider: 'spawn',
    context: 'fresh',
    phase,
    ...extra,
  },
})

const taskSnapshot = (
  id: string,
  revision: number,
  extra: Partial<TeamTaskSnapshot> = {},
): { version: 1; teamId: string; task: TeamTaskSnapshot } => ({
  version: 1,
  teamId: 'team-1',
  task: {
    id: id as TeamTaskId,
    revision,
    subject: `subject ${id}`,
    description: 'the work',
    status: 'pending',
    blockedBy: [],
    writeScopes: [],
    ...extra,
  },
})

const messageSnapshot = (
  id: string,
  extra: Partial<TeamMessageSnapshot> = {},
): { version: 1; teamId: string; message: TeamMessageSnapshot } => ({
  version: 1,
  teamId: 'team-1',
  message: {
    id: id as TeamMessageId,
    senderId: LEAD_ID,
    senderName: 'lead',
    targetId: 'm-1' as SessionId,
    delivery: 'quiet',
    content: [{ type: 'text', text: 'please start' }],
    ...extra,
  },
})

function completeEvents(): ConversationEventInput[] {
  return [
    at(1, 'turn/start', { turn: 1 }),
    at(2, 'team/member', memberSnapshot('m-1', 'provisioning')),
    at(3, 'team/member', memberSnapshot('m-1', 'active')),
    at(4, 'team/member', memberSnapshot('m-2', 'provisioning')),
    at(5, 'team/task', taskSnapshot('task-1', 1)),
    at(6, 'team/task', taskSnapshot('task-1', 2, {
      status: 'in_progress',
      ownerId: 'm-1' as SessionId,
    })),
    at(7, 'team/message/queued', messageSnapshot('msg-1')),
    at(8, 'team/message/delivered', {
      version: 1, teamId: 'team-1', messageId: 'msg-1', targetId: 'm-1' as SessionId,
    }),
    at(9, 'team/task', taskSnapshot('task-1', 3, {
      status: 'completed',
      ownerId: 'm-1' as SessionId,
    })),
    at(10, 'team/member', memberSnapshot('m-2', 'failed', { error: 'spawn rejected' })),
    at(11, 'turn/end', { turn: 1, reason: { kind: 'completed' } }),
  ]
}

describe('team Conversation Definitions', () => {
  it('assembles one node per member, task, and message with whole-snapshot replacement', () => {
    const value = assembler(completeEvents())
    expect(nodes(value).map(node => node.kind).sort()).toEqual([
      'team-member', 'team-member', 'team-message', 'team-task',
    ])

    const first = nodeByKind(value, 'team-member')
    const member = first.data as { phase: string }
    expect(first.anchorSeq).toBe(2)
    expect(member.phase).toBe('active')

    const task = nodeByKind(value, 'team-task').data as { revision: number; status: string; ownerId?: string }
    expect(nodeByKind(value, 'team-task').anchorSeq).toBe(5)
    expect(task.status).toBe('completed')
    expect(task.revision).toBe(3)
    expect(task.ownerId).toBe('m-1')

    const message = nodeByKind(value, 'team-message').data as { delivered: boolean; text: string }
    expect(nodeByKind(value, 'team-message').anchorSeq).toBe(7)
    expect(message.delivered).toBe(true)
    expect(message.text).toBe('please start')
  })

  it('keeps an update-only member tail pending until prepend supplies its start', () => {
    // From event 3 on, m-1 has only updates (its provisioning start is event
    // 2); m-2, the task, and the message each still carry their own starts.
    const tail = completeEvents().slice(2)
    const value = assembler(tail, true)
    expect(nodes(value).map(node => node.id)).toEqual(['m-2', 'task-1', 'msg-1'])
    value.prepend(completeEvents().slice(0, 2), false)
    value.flush()
    const replayed = assembler(completeEvents())
    const memberOf = (assembled: ConversationNodeAssembler) =>
      nodes(assembled).find(node => node.id === 'm-1')
    expect(memberOf(value)?.data).toEqual(memberOf(replayed)?.data)
    expect(memberOf(value)?.anchorSeq).toBe(2)
  })

  it('produces the same final nodes through live append as complete replay', () => {
    const events = completeEvents()
    const value = assembler(events.slice(0, 2))
    for (const event of events.slice(2)) value.append(event)
    value.flush()
    const replayed = assembler(events)
    expect(nodes(value).map(node => [node.kind, node.data]))
      .toEqual(nodes(replayed).map(node => [node.kind, node.data]))
  })

  it('preserves keyed identity across incremental updates', () => {
    const events = completeEvents()
    const value = assembler(events.slice(0, 5))
    const taskKey = nodeByKind(value, 'team-task').key
    for (const event of events.slice(5)) value.append(event)
    value.flush()
    expect(nodeByKind(value, 'team-task').key).toBe(taskKey)
  })

  it('handles defensive Definition calls and unrelated events', () => {
    expect(teamMemberDefinition.match(at(1, 'turn/start', { turn: 1 }).event)).toBeNull()
    expect(teamTaskDefinition.match(at(1, 'user/message', {}).event)).toBeNull()
    expect(teamMessageDefinition.match(at(1, 'team/task', taskSnapshot('task-1', 1)).event)).toBeNull()

    const taskContext = emptyContextOf<TeamTaskSnapshot>('team-task', 'task-1')
    const memberContext = emptyContextOf<TeamMemberSnapshot>('team-member', 'm-1')
    const messageContext = emptyContextOf<TeamMessageState>('team-message', 'msg-1')
    const reader: Parameters<typeof teamTaskDefinition.start>[2] = { previous: () => undefined }
    const invalidTaskStart = matched(at(1, 'user/message', {}), 'start')
    expect(() => teamTaskDefinition.start(taskContext, invalidTaskStart, reader))
      .toThrow('team-task start requires team/task')
    expect(() => teamMemberDefinition.start(
      memberContext,
      matched(at(1, 'turn/start', { turn: 1 }), 'start'),
      reader,
    )).toThrow('team-member start requires team/member')
    expect(() => teamMessageDefinition.start(
      messageContext,
      matched(at(1, 'team/message/delivered', {
        version: 1, teamId: 'team-1', messageId: 'msg-1', targetId: 'm-1' as SessionId,
      }), 'start'),
      reader,
    )).toThrow('team-message start requires team/message/queued')

    const start = matched(at(2, 'team/task', taskSnapshot('task-9', 1)), 'start')
    const state = teamTaskDefinition.start({ ...taskContext, matches: [start], start }, start, reader)
    const updateContext: Parameters<typeof teamTaskDefinition.update>[0] =
      { ...taskContext, matches: [start], start, state }
    const unrelated = matched(at(3, 'turn/start', { turn: 1 }), 'update')
    expect(teamTaskDefinition.update(updateContext, unrelated)).toBe(state)

    const memberStart = matched(at(4, 'team/member', memberSnapshot('m-1', 'provisioning')), 'start')
    const memberState = teamMemberDefinition.start(
      { ...memberContext, matches: [memberStart], start: memberStart },
      memberStart,
      reader,
    )
    expect(teamMemberDefinition.update(
      { ...memberContext, state: memberState },
      matched(at(5, 'team/task', taskSnapshot('task-1', 1)), 'update'),
    )).toBe(memberState)

    const messageStart = matched(at(6, 'team/message/queued', messageSnapshot('msg-1')), 'start')
    const messageState = teamMessageDefinition.start(
      { ...messageContext, matches: [messageStart], start: messageStart },
      messageStart,
      reader,
    )
    expect(teamMessageDefinition.update(
      { ...messageContext, state: messageState },
      matched(at(7, 'team/message/queued', messageSnapshot('msg-2')), 'update'),
    )).toBe(messageState)
    expect(teamTaskDefinition.buildViewNode?.({ ...updateContext, start: undefined })).toBeNull()
    expect(teamMemberDefinition.buildViewNode?.({ ...memberContext, state: memberState, start: undefined })).toBeNull()
    expect(teamMessageDefinition.buildViewNode?.({ ...messageContext, state: messageState, start: undefined })).toBeNull()
  })

  it('projects message text from text blocks only', () => {
    const snapshot = messageSnapshot('msg-2', {
      content: [
        { type: 'text', text: 'part one' },
        { type: 'reasoning' } as never,
        { type: 'text', text: 'part two' },
      ],
    }).message
    expect(projectTeamMessage(snapshot, false)).toMatchObject({
      text: 'part one\npart two',
      delivered: false,
    })
  })
})

function matched(input: ConversationEventInput, role: ConversationMatch['role']): ConversationMatch {
  return { ...input, role, location: { kind: 'unresolved' } }
}

/** Definition-start context stub for one State type. */
function emptyContextOf<State>(
  kind: string,
  id: string,
): Parameters<ConversationNodeDefinition<State>['start']>[0] {
  const invalid = matched(at(1, 'user/message', {}), 'start')
  return {
    key: `${kind}:${id}`, kind, id,
    matches: [invalid], start: invalid, state: undefined, current: new Map(),
  }
}

function cardProps(
  kind: 'team-member' | 'team-task' | 'team-message',
  data: ChatConversationViewNode['data'],
): Record<string, unknown> {
  return {
    node: {
      key: `12:${kind}x`,
      kind,
      id: 'x',
      target: 'chat',
      anchorSeq: 2,
      location: { kind: 'unresolved' },
      visibility: 'visible',
      data,
    },
    sessionId: LEAD_ID,
    useSessions: () => undefined,
    useSession: () => undefined,
    useProjection: () => undefined,
    useInput: () => undefined,
    inputActions: { setDraft: () => {}, submit: () => {} },
    useWorkspaces: () => undefined,
    useTurnData: () => undefined,
    selectedCallId: undefined,
    cwd: undefined,
    openFile: () => {},
    inspectCall: () => {},
    forkAt: () => {},
    renderMessageImages: () => null,
    fileMentions: () => undefined,
    t: makeTranslate(zh),
  }
}

/** Typed member-card props over the shared stub. */
function memberProps(
  data: TeamMemberChatData,
  actions: { openSession: (id: string) => void; runCommand: (sessionId: string, line: string) => void } = {
    openSession: () => {},
    runCommand: () => {},
  },
): TeamMemberCardProps {
  return {
    ...cardProps('team-member', data),
    openSession: actions.openSession,
    runCommand: actions.runCommand,
  } as unknown as TeamMemberCardProps
}

/** Typed task-card props over the shared stub. */
function taskProps(data: TeamTaskChatData): TeamTaskCardProps {
  return cardProps('team-task', data) as unknown as TeamTaskCardProps
}

/** Typed message-card props over the shared stub. */
function messageProps(data: TeamMessageChatData): TeamMessageCardProps {
  return cardProps('team-message', data) as unknown as TeamMessageCardProps
}

describe('team cards', () => {
  it('renders each teammate phase with its badge and error line', () => {
    const { rerender } = render(
      <TeamMemberCard {...memberProps({
        memberSessionId: 'm-1' as SessionId, name: 'teammate-m-1',
        description: 'implements features', provider: 'spawn', context: 'fresh',
        phase: 'provisioning',
      })} />,
    )
    expect(screen.getByText('teammate-m-1')).toBeTruthy()
    expect(screen.getByText('创建中')).toBeTruthy()
    expect(document.querySelector('[data-member-phase="provisioning"]')).toBeTruthy()
    expect(screen.queryByRole('button', { name: '打断' })).toBeNull()

    rerender(<TeamMemberCard {...memberProps({
      memberSessionId: 'm-1' as SessionId, name: 'teammate-m-1',
      description: 'implements features', provider: 'fork', context: 'fork',
      phase: 'active',
    })} />)
    expect(screen.getByText('已就绪')).toBeTruthy()
    expect(screen.getByRole('button', { name: '打断' })).toBeTruthy()

    rerender(<TeamMemberCard {...memberProps({
      memberSessionId: 'm-2' as SessionId, name: 'teammate-m-2',
      description: 'reviews code', provider: 'spawn', context: 'fresh',
      phase: 'failed', error: 'spawn rejected',
    })} />)
    expect(screen.getByText('失败')).toBeTruthy()
    expect(screen.getByText('spawn rejected')).toBeTruthy()
    expect(document.querySelector('[data-member-phase="failed"]')).toBeTruthy()
    expect(screen.queryByRole('button', { name: '打断' })).toBeNull()
  })

  it('opens a teammate transcript and dispatches a Lead interrupt through the action face', () => {
    const openSession = vi.fn()
    const runCommand = vi.fn()
    render(<TeamMemberCard {...memberProps({
      memberSessionId: 'm-1' as SessionId, name: 'researcher',
      description: '', provider: 'spawn', context: 'fresh',
      phase: 'active',
    }, { openSession, runCommand })} />)
    fireEvent.click(screen.getByRole('button', { name: '打开' }))
    expect(openSession).toHaveBeenCalledWith('m-1')
    fireEvent.click(screen.getByRole('button', { name: '打断' }))
    expect(runCommand).toHaveBeenCalledWith('lead-session', '/team interrupt researcher')
  })

  it('renders task ownership, blockers, write scopes, and the deleted style', () => {
    const { rerender } = render(
      <TeamTaskCard {...taskProps({
        taskId: 'task-1', subject: 'subject task-1', description: '',
        status: 'pending', blockedBy: [], writeScopes: [], revision: 1,
      })} />,
    )
    expect(screen.getByText('待认领')).toBeTruthy()
    expect(screen.getByText('无负责人 · 版本 1')).toBeTruthy()
    expect(screen.queryByText('the work')).toBeNull()

    rerender(<TeamTaskCard {...taskProps({
      taskId: 'task-1', subject: 'subject task-1', description: 'the work',
      status: 'in_progress', ownerId: 'm-1' as SessionId,
      blockedBy: ['task-0'], writeScopes: ['src/a/'], revision: 2,
    })} />)
    expect(screen.getByText('进行中')).toBeTruthy()
    expect(screen.getByText('m-1 · 版本 2 · 阻塞于 task-0 · 写入范围 src/a/')).toBeTruthy()
    expect(screen.getByText('the work')).toBeTruthy()

    rerender(<TeamTaskCard {...taskProps({
      taskId: 'task-1', subject: 'subject task-1', description: '',
      status: 'completed', blockedBy: [], writeScopes: [], revision: 3,
      ownerId: 'm-1' as SessionId,
    })} />)
    expect(screen.getByText('已完成')).toBeTruthy()

    rerender(<TeamTaskCard {...taskProps({
      taskId: 'task-1', subject: 'subject task-1', description: '',
      status: 'deleted', blockedBy: [], writeScopes: [], revision: 4,
    })} />)
    expect(screen.getByText('已删除')).toBeTruthy()
    expect(document.querySelector('[data-task-status="deleted"]')).toBeTruthy()
  })

  it('renders mailbox delivery states, modes, and empty text', () => {
    const { rerender } = render(
      <TeamMessageCard {...messageProps({
        messageId: 'msg-1', senderId: LEAD_ID, senderName: 'lead',
        targetId: 'm-1' as SessionId, delivery: 'quiet',
        text: 'please start', delivered: false,
      })} />,
    )
    expect(screen.getByText('lead')).toBeTruthy()
    expect(screen.getByText('待投递')).toBeTruthy()
    expect(screen.getByText('静默')).toBeTruthy()
    expect(screen.getByText('please start')).toBeTruthy()
    expect(screen.getByText('发给 m-1')).toBeTruthy()

    rerender(<TeamMessageCard {...messageProps({
      messageId: 'msg-1', senderId: 'm-1' as SessionId, senderName: 'teammate-m-1',
      targetId: LEAD_ID, delivery: 'wakeup',
      text: '', delivered: true,
    })} />)
    expect(screen.getByText('已投递')).toBeTruthy()
    expect(screen.getByText('唤醒')).toBeTruthy()
    expect(screen.getByText('（无文本内容）')).toBeTruthy()
    expect(document.querySelector('[data-message-delivered="true"]')).toBeTruthy()
  })
})

describe('team panel derivation', () => {
  it('returns null without team nodes and categorizes the rest', () => {
    expect(deriveTeamPanel([])).toBeNull()
    expect(deriveTeamPanel([{ kind: 'assistant/message', data: {} }])).toBeNull()
    const panel = deriveTeamPanel([
      { kind: 'team-member', data: { memberSessionId: 'm-1' as SessionId, name: 'a', description: '', provider: 'spawn', context: 'fresh', phase: 'active' } },
      { kind: 'team-task', data: { taskId: 'task-1', subject: 'one', description: '', status: 'pending', blockedBy: [], writeScopes: [], revision: 1 } },
      { kind: 'team-task', data: { taskId: 'task-2', subject: 'two', description: '', status: 'in_progress', blockedBy: [], writeScopes: [], revision: 2 } },
      { kind: 'team-task', data: { taskId: 'task-3', subject: 'three', description: '', status: 'completed', blockedBy: [], writeScopes: [], revision: 3 } },
      { kind: 'team-task', data: { taskId: 'task-4', subject: 'four', description: '', status: 'deleted', blockedBy: [], writeScopes: [], revision: 4 } },
      { kind: 'team-message', data: { messageId: 'msg-1', senderId: LEAD_ID, senderName: 'lead', targetId: 'm-1' as SessionId, delivery: 'quiet', text: 'queued', delivered: false } },
      { kind: 'team-message', data: { messageId: 'msg-2', senderId: LEAD_ID, senderName: 'lead', targetId: 'm-1' as SessionId, delivery: 'quiet', text: 'done', delivered: true } },
    ])
    expect(panel).toMatchObject({
      members: [{ name: 'a' }],
      pending: [{ taskId: 'task-1' }],
      inProgress: [{ taskId: 'task-2' }],
      completed: [{ taskId: 'task-3' }],
      pendingMessages: [{ messageId: 'msg-1' }],
    })
  })
})

describe('team dock', () => {
  let spawnLine = ''
  const dockNodes = (): Map<string, { kind: string; data: unknown }> => new Map([
    ['k1', { kind: 'team-member', data: { memberSessionId: 'm-1' as SessionId, name: 'runner', description: '', provider: 'spawn', context: 'fresh', phase: 'active' } }],
    ['k2', { kind: 'team-member', data: { memberSessionId: 'm-2' as SessionId, name: 'sleeper', description: '', provider: 'spawn', context: 'fresh', phase: 'active' } }],
    ['k3', { kind: 'team-member', data: { memberSessionId: 'm-3' as SessionId, name: 'ghost', description: '', provider: 'spawn', context: 'fresh', phase: 'active' } }],
    ['k4', { kind: 'team-task', data: { taskId: 'task-1', subject: 'one', description: '', status: 'pending', blockedBy: [], writeScopes: [], revision: 1 } }],
    ['k5', { kind: 'team-message', data: { messageId: 'msg-1', senderId: LEAD_ID, senderName: 'lead', targetId: 'm-1' as SessionId, delivery: 'quiet', text: 'queued mail', delivered: false } }],
  ])

  const listState = (): Record<string, unknown> => ({
    byId: {
      'm-1': { running: true },
      'm-2': { running: false },
    },
  })

  const teamTemplates: readonly (readonly [string, unknown])[] = [
    ['researcher', { name: 'Researcher', description: 'researches' }],
  ]

  function dockProps(
    nodes: Map<string, { kind: string; data: unknown }>,
    _spawn: (_templateId: string, _asName: string) => void = () => {},
  ): TeamDockProps {
    const session = { chat: { nodes } }
    const sessions = listState()
    const useSessionStub = (selector: (snapshot: typeof session) => unknown): unknown =>
      selector(session)
    const useSessionsStub = (selector: (snapshot: typeof sessions) => unknown): unknown =>
      selector(sessions)
    return {
      sessionId: LEAD_ID,
      useSession: useSessionStub as unknown as TeamDockProps['useSession'],
      useSessions: useSessionsStub as unknown as TeamDockProps['useSessions'],
      openSession: () => {},
      runCommand: (_sessionId: string, line: string) => { spawnLine = line },
      subscribeTeams: (_listener: () => void) => () => {},
      getTeams: () => teamTemplates as unknown as ReturnType<TeamDockProps['getTeams']>,
      t: makeTranslate(zh),
    } as unknown as TeamDockProps
  }

  it('renders nothing without team nodes', () => {
    const { container } = render(<TeamDock {...dockProps(new Map())} />)
    expect(container.querySelector('[data-team-dock-open]')).toBeNull()
  })

  it('shows the collapsed summary and expands into roster, board, and mailbox', () => {
    const view = render(<TeamDock {...dockProps(dockNodes())} />)
    expect(screen.getByText('成员 3 · 待认领 1 · 进行中 0 · 已完成 0 · 待投递 1')).toBeTruthy()
    expect(screen.queryByText('runner')).toBeNull()

    fireEvent.click(screen.getByRole('button'))
    expect(document.querySelector('[data-team-dock-open="true"]')).toBeTruthy()
    expect(document.querySelector('[data-member-activity="running"]')?.textContent)
      .toContain('runner')
    expect(document.querySelector('[data-member-activity="idle"]')?.textContent)
      .toContain('sleeper')
    expect(document.querySelector('[data-member-activity="notResident"]')?.textContent)
      .toContain('ghost')
    expect(screen.getByText('任务看板')).toBeTruthy()
    expect(screen.getByText('待投递消息')).toBeTruthy()
    expect(screen.getByText('queued mail')).toBeTruthy()
    view.unmount()
  })

  it('dispatches a template spawn from the dock through the command line', () => {
    const nodes = dockNodes()
    render(<TeamDock {...dockProps(nodes)} />)
    fireEvent.click(screen.getByRole('button'))
    fireEvent.click(screen.getByRole('button', { name: '添加队友' }))
    fireEvent.click(screen.getByText('Researcher'))
    fireEvent.click(screen.getByRole('button', { name: '拉起' }))
    expect(spawnLine).toBe('/team spawn researcher')
  })

  it('shows the empty mailbox note when all mail is delivered', () => {
    const nodes = dockNodes()
    nodes.set('k5', { kind: 'team-message', data: { messageId: 'msg-1', senderId: LEAD_ID, senderName: 'lead', targetId: 'm-1' as SessionId, delivery: 'quiet', text: 'done', delivered: true } })
    render(<TeamDock {...dockProps(nodes)} />)
    expect(screen.getByText('成员 3 · 待认领 1 · 进行中 0 · 已完成 0 · 待投递 0')).toBeTruthy()
    fireEvent.click(screen.getByRole('button'))
    expect(screen.getByText('没有待投递消息')).toBeTruthy()
  })
})

class TestSessions {
  readonly opened: SessionId[] = []
  open(id: SessionId): void { this.opened.push(id) }
}

describe('plugin lifecycle', () => {
  it('registers and removes the Definitions and keyed renderers with its fiber', async () => {
    const ctx = new Context()
    await ctx.plugin(SlotRegistry).await()
    ctx.provide('connection', { api: { settings: {} }, isLoopback: false } as never)
    ctx.provide('remote', { $on: () => () => {} } as never)
    ctx.provide('remote.commands', { execute: vi.fn() } as never)
    ctx.provide('settingsScope', { bind: () => stubSettingsScope().scope } as never)
    await ctx.plugin(ConversationEventRegistry).await()
    ctx.slots.register({
      name: 'root',
      children: {
        'conversation.chat.node': { kind: 'keyed', scope: 'session' },
        'conversation.input.dock': { kind: 'list', scope: 'session' },
        'settings.section': { kind: 'list', scope: 'root' },
      },
    } as never, () => null)
    const sessions = new TestSessions()
    ctx.provide('sessions', sessions as never)
    ctx.set('sessions', sessions as never)
    await ctx.plugin({ inject: localeInject, apply: applyLocale }).await()
    const fiber = ctx.plugin({ inject: [...inject], apply })
    await fiber.await()
    expect(ctx.conversationEvents.entries().map(entry => entry.kind)).toEqual([
      'team-member', 'team-task', 'team-message',
    ])
    expect(ctx.slots.entries('conversation.chat.node')
      .map(entry => (entry.options as { key?: string }).key))
      .toEqual(['team-member', 'team-task', 'team-message'])
    expect(ctx.slots.entries('conversation.input.dock')
      .map(entry => (entry.options as { id?: string }).id))
      .toEqual(['team'])
    const entry = ctx.slots.entries('conversation.chat.node')[0]
    if (entry === undefined) throw new Error('team-member slot entry missing')
    const face = entry.inject?.() as unknown as { openSession: (id: SessionId) => void }
    face.openSession('child-1' as SessionId)
    expect(sessions.opened).toEqual(['child-1' as SessionId])
    await fiber.dispose()
    expect(ctx.conversationEvents.entries()).toEqual([])
    expect(ctx.slots.entries('conversation.chat.node')).toEqual([])
    expect(ctx.slots.entries('conversation.input.dock')).toEqual([])

    const replacement = ctx.plugin({ inject: [...inject], apply })
    await replacement.await()
    expect(ctx.conversationEvents.entries()).toHaveLength(3)
    expect(ctx.slots.entries('conversation.chat.node')).toHaveLength(3)
    expect(ctx.slots.entries('conversation.input.dock')).toHaveLength(1)
    await replacement.dispose()
  })

  it('keeps the node half inert and registers invariant ownership', async () => {
    applyNode()
    const registered: string[] = []
    const ctx = new Context()
    ctx.provide('invariants')
    ctx.set('invariants', {
      register: (pkg: string) => { registered.push(pkg); return () => {} },
    } as never)
    await applyInvariant(ctx)
    expect(registered).toEqual(['@deepseek-ai/dsh-experimental-client-ui-team'])
  })
})
