/** Teammate spawn modal over the template library. */

import { useState } from 'react'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import type { TeamAgentTemplate } from '@deepseek-ai/dsh-experimental-team-agents'
import css from './TeamTemplates.module.css'

/** CSS-module classes are always defined strings in the client build. */
const dialogClass = css.spawnDialog as string
const contentClass = css.spawnContent as string

/** Spawn-modal props. */
export interface TeamSpawnModalProps extends PropsLocale<'teamConsole'> {
  readonly open: boolean
  readonly templates: readonly (readonly [string, TeamAgentTemplate])[]
  readonly onClose: () => void
  readonly spawn: (templateId: string, asName: string) => void
}

/** Render the template picker for adding a teammate. */
export function TeamSpawnModal({ open, templates, onClose, spawn, t }: TeamSpawnModalProps) {
  const [selected, setSelected] = useState('')
  const [asName, setAsName] = useState('')
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('spawn.title')}
      className={dialogClass}
      contentClassName={contentClass}
      footer={(
        <>
          <Button variant="outline" className={css.modalAction} onClick={onClose}>
            {t('templates.cancel')}
          </Button>
          <Button
            variant="primary"
            className={css.modalAction}
            disabled={selected === ''}
            onClick={() => {
              spawn(selected, asName.trim())
              setSelected('')
              setAsName('')
              onClose()
            }}
          >
            {t('spawn.confirm')}
          </Button>
        </>
      )}
    >
      <div className={css.editorColumn}>
        {templates.length === 0
          ? <div className={css.empty}>{t('spawn.empty')}</div>
          : (
            <div className={css.spawnCards}>
              {templates.map(([id, template]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={selected === id}
                  className={[
                    css.card, css.selectable,
                    ...selected === id ? [css.cardSelected] : [],
                  ].join(' ').trim()}
                  data-template-id={id}
                  onClick={() => { setSelected(id) }}
                >
                  <span className={css.cardHead}>
                    <span className={css.cardName}>{template.name}</span>
                    <span className={css.cardId}>{id}</span>
                  </span>
                  <span className={css.cardDesc}>{template.description}</span>
                </button>
              ))}
            </div>
          )}
        <label className={css.field}>
          <span className={css.fieldLabel}>{t('spawn.as')}</span>
          <input
            className={css.input}
            value={asName}
            onChange={(event) => { setAsName(event.target.value) }}
          />
        </label>
      </div>
    </Modal>
  )
}
