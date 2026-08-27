/** Team console dock: aggregated roster, board, and mailbox above the composer. */

import { useState } from 'react'
import {
  DisclosureRow, IconChevronRightOutline14, StateDot,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { TeamConsoleKey } from './locales.ts'
import { deriveTeamPanel } from './team-panel.ts'
import type { TeamMessageChatData, TeamTaskChatData } from './team-events.ts'
import css from './TeamCards.module.css'

/** Complete input-dock renderer props. */
export type TeamDockProps =
  PropsRuntime<'conversation.input.dock'>
  & PropsLocale<'teamConsole'>

/** Live residency of one teammate row, joined from the session list. */
type MemberActivity = 'running' | 'idle' | 'notResident'

const ACTIVITY_KEY: Record<MemberActivity, TeamConsoleKey> = {
  running: 'dock.member.running',
  idle: 'dock.member.idle',
  notResident: 'dock.member.notResident',
}

/**
 * Join one roster row against the session list's live running flags.
 * @param running - whether the member's session is running now.
 * @param resident - whether the member's session is live at all.
 * @returns the live activity class for the row.
 */
function activityOf(running: boolean, resident: boolean): MemberActivity {
  if (running) return 'running'
  return resident ? 'idle' : 'notResident'
}

/** Render the collapsed summary plus the expandable team console. */
export function TeamDock({ useSession, useSessions, t }: TeamDockProps) {
  const panel = useSession(snapshot => deriveTeamPanel(snapshot.chat.nodes.values()))
  const [open, setOpen] = useState(false)
  if (panel === null) return null
  const sessions = useSessions(snapshot => snapshot)
  const columns: [label: string, rows: readonly TeamTaskChatData[]][] = [
    [t('task.status.pending'), panel.pending],
    [t('task.status.in_progress'), panel.inProgress],
    [t('task.status.completed'), panel.completed],
  ]
  return (
    <section className={css.dock} data-team-dock-open={open ? 'true' : 'false'}>
      <DisclosureRow
        expandable
        open={open}
        onToggle={() => { setOpen(!open) }}
        icon={<IconChevronRightOutline14 className={css.dockChevron} />}
        title={t('dock.title')}
        collapsedContent={t('dock.summary', {
          members: panel.members.length,
          pending: panel.pending.length,
          in_progress: panel.inProgress.length,
          completed: panel.completed.length,
          undelivered: panel.pendingMessages.length,
        })}
      >
        <div className={css.dockBody}>
          <div className={css.dockSection} data-dock-section="roster">
            <div className={css.dockSectionTitle}>{t('dock.roster')}</div>
            {panel.members.map((member) => {
              const row = sessions.byId[member.memberSessionId]
              const activity = activityOf(row?.running === true, row !== undefined)
              return (
                <div key={member.memberSessionId} className={css.dockRow} data-member-activity={activity}>
                  <StateDot state={activity === 'running' ? 'ongoing' : 'done'} />
                  <span className={css.dockRowTitle}>{member.name}</span>
                  <span className={css.dockRowMeta}>{t(ACTIVITY_KEY[activity])}</span>
                </div>
              )
            })}
          </div>
          <div className={css.dockSection} data-dock-section="board">
            <div className={css.dockSectionTitle}>{t('dock.board')}</div>
            {columns.map(([label, rows]) => (
              <div key={label} className={css.dockRow}>
                <span className={css.dockRowTitle}>{label}</span>
                <span className={css.dockRowMeta}>{rows.length}</span>
              </div>
            ))}
          </div>
          <div className={css.dockSection} data-dock-section="mailbox">
            <div className={css.dockSectionTitle}>{t('dock.mailbox')}</div>
            {panel.pendingMessages.length === 0
              ? <div className={css.dockRowMeta}>{t('dock.mailboxEmpty')}</div>
              : panel.pendingMessages.map((message: TeamMessageChatData) => (
                <div key={message.messageId} className={css.dockRow}>
                  <span className={css.dockRowTitle}>{message.senderName}</span>
                  <span className={css.dockRowMeta}>{message.text}</span>
                </div>
              ))}
          </div>
        </div>
      </DisclosureRow>
    </section>
  )
}
