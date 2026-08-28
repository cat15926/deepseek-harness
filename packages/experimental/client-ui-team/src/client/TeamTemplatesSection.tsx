/** Settings section listing the template library with authoring actions. */

import { useEffect, useState } from 'react'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { TeamAgentTemplate } from '@deepseek-ai/dsh-experimental-team-agents'
import {
  emptyDraft, TeamTemplateEditor, type ModelGroupFace, type PresetOptionFace,
} from './TeamTemplateEditor.tsx'
import type { TemplateDraft, TemplateLibraryController } from './template-store.ts'
import css from './TeamTemplates.module.css'

/** CSS-module classes are always defined strings in the client build. */
const deleteDialogClass = css.deleteDialog as string

/** Injected face the section consumes. */
export interface TemplateSectionFace {
  readonly library: TemplateLibraryController
  readonly presets: () => readonly PresetOptionFace[]
  readonly models: () => readonly ModelGroupFace[]
}

/** Complete settings.section renderer props. */
export type TeamTemplatesSectionProps =
  PropsRuntime<'settings.section'>
  & PropsLocale<'teamConsole'>
  & TemplateSectionFace

/** Render the team templates settings section. */
export function TeamTemplatesSection({ library, presets, models, t }: TeamTemplatesSectionProps) {
  const [version, setVersion] = useState(0)
  const [draft, setDraft] = useState<TemplateDraft | undefined>(undefined)
  const [deleting, setDeleting] = useState<string | undefined>(undefined)
  useEffect(() => library.subscribe(() => { setVersion(value => value + 1) }), [library])
  const templates: readonly [string, TeamAgentTemplate][] = Object.entries(library.templates())
  const metaPills = (template: TeamAgentTemplate): string[] => [
    ...template.model?.model !== undefined ? [template.model.model] : [],
    ...template.tools?.deny !== undefined ? [`deny: ${template.tools.deny.join(', ')}`] : [],
    ...template.tools?.allow !== undefined ? [`allow: ${template.tools.allow.join(', ')}`] : [],
    ...(template.skills ?? []).length > 0
      ? [`${(template.skills ?? []).length} skills`] : [],
    template.sessionUse === false ? t('templates.sessionOff') : t('templates.synced'),
  ]
  return (
    <div className={css.section} data-template-count={templates.length}>
      <div className={css.header}>
        <span className={css.intro}>{t('templates.intro')}</span>
        <Button variant="primary" onClick={() => { setDraft(emptyDraft()) }}>
          {t('templates.new')}
        </Button>
      </div>
      {templates.length === 0
        ? <div className={css.empty}>{t('templates.empty')}</div>
        : (
          <div className={css.cards}>
            {templates.map(([id, template]) => (
              <div key={id} className={css.card} data-template-id={id}>
                <div className={css.cardHead}>
                  <span className={css.cardName}>{template.name}</span>
                  <span className={css.cardId}>{id}</span>
                </div>
                <div className={css.cardDesc}>{template.description}</div>
                <div className={css.cardMeta}>
                  {metaPills(template).map(pill => <span key={pill} className={css.metaPill}>{pill}</span>)}
                </div>
                <div className={css.cardActions}>
                  <button
                    type="button"
                    className={css.action}
                    onClick={() => {
                      setDraft({
                        editingId: id,
                        name: template.name,
                        description: template.description,
                        personaPrompt: template.personaPrompt,
                        toolMode: template.tools?.deny !== undefined
                          ? 'deny' : template.tools?.allow !== undefined ? 'allow' : 'off',
                        toolNames: [...(template.tools?.deny ?? template.tools?.allow ?? [])],
                        skills: (template.skills ?? []).map(skill => ({ ...skill })),
                        modelProvider: template.model?.provider ?? '',
                        modelName: template.model?.model ?? '',
                        basePreset: template.basePreset ?? '',
                        spawnPrompt: template.spawnPrompt ?? '',
                        sessionUse: template.sessionUse !== false,
                      })
                    }}
                  >
                    {t('templates.edit')}
                  </button>
                  <button
                    type="button"
                    className={`${css.action} ${css.actionDanger}`.trim()}
                    onClick={() => { setDeleting(id) }}
                  >
                    {t('templates.delete')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      {draft !== undefined && (
        <TeamTemplateEditor
          key={draft.editingId ?? 'new'}
          open
          draft={draft}
          face={{
            save: async value => library.save(value),
            presets: () => presets(),
            models: () => models(),
          }}
          onClose={() => { setDraft(undefined) }}
          onSaved={() => { setDraft(undefined) }}
          t={t}
        />
      )}
      <Modal
        open={deleting !== undefined}
        onClose={() => { setDeleting(undefined) }}
        title={t('templates.deleteConfirm')}
        className={deleteDialogClass}
        footer={(
          <>
            <Button
              variant="outline"
              className={css.modalAction}
              onClick={() => { setDeleting(undefined) }}
            >
              {t('templates.cancel')}
            </Button>
            <Button
              variant="outline"
              className={`${css.modalAction} ${css.deleteConfirm}`.trim()}
              onClick={() => {
                const id = deleting
                setDeleting(undefined)
                if (id !== undefined) void library.remove(id)
              }}
            >
              {t('templates.delete')}
            </Button>
          </>
        )}
      >
        <span />
      </Modal>
      <span data-version={version} hidden />
    </div>
  )
}
