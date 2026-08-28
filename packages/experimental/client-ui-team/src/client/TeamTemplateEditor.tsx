/** Template authoring form modal: wide two-column layout over the app vocabulary. */

import { useState } from 'react'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import type { TemplateDraft } from './template-store.ts'
import { TOOL_NAMES } from './tool-catalog.ts'
import css from './TeamTemplates.module.css'

/** CSS-module classes are always defined strings in the client build. */
const dialogClass = css.editorDialog as string
const contentClass = css.editorContent as string

/** One model-group option source for the model selects. */
export interface ModelGroupFace {
  readonly id: string
  readonly name: string
  readonly models: readonly { readonly id: string }[]
}

/** Selectable base composition row. */
export interface PresetOptionFace {
  readonly id: string
  readonly name: string | undefined
}

/** Face the editor consumes from the owning section. */
export interface TemplateEditorFace {
  readonly save: (draft: TemplateDraft) => Promise<{ ok: true; id: string } | { ok: false; error: string }>
  readonly presets: () => readonly PresetOptionFace[]
  readonly models: () => readonly ModelGroupFace[]
}

/** Editor modal props. */
export interface TeamTemplateEditorProps extends PropsLocale<'teamConsole'> {
  readonly open: boolean
  readonly draft: TemplateDraft
  readonly onClose: () => void
  readonly onSaved: (id: string) => void
  readonly face: TemplateEditorFace
}

/** Empty draft for a new template. */
export function emptyDraft(): TemplateDraft {
  return {
    editingId: undefined,
    name: '',
    description: '',
    personaPrompt: '',
    toolMode: 'off',
    toolNames: [],
    skills: [],
    modelProvider: '',
    modelName: '',
    basePreset: '',
    spawnPrompt: '',
    sessionUse: true,
  }
}

/** Render one template authoring modal. */
export function TeamTemplateEditor({
  open, draft: initial, onClose, onSaved, face, t,
}: TeamTemplateEditorProps) {
  const [draft, setDraft] = useState<TemplateDraft>(initial)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const field = <T,>(key: keyof TemplateDraft): ((value: T) => void) =>
    (value: T) => { setDraft(current => ({ ...current, [key]: value })) }
  const save = (): void => {
    setSaving(true)
    setError('')
    void face.save(draft).then((result) => {
      setSaving(false)
      if (result.ok) {
        onSaved(result.id)
      } else {
        setError(result.error)
      }
    })
  }
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('templates.new')}
      description={t('templates.personaHint')}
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
            disabled={saving}
            onClick={save}
          >
            {saving ? t('templates.saving') : t('templates.save')}
          </Button>
        </>
      )}
    >
      <div className={css.editorGrid}>
        <div className={css.editorColumn} data-editor-column="identity">
          <div className={css.groupHead}>{t('templates.groupIdentity')}</div>
          <label className={css.field}>
            <span className={css.fieldLabel}>{t('templates.name')}</span>
            <input
              className={css.input}
              value={draft.name}
              disabled={draft.editingId !== undefined}
              onChange={(event) => { field<string>('name')(event.target.value) }}
            />
          </label>
          <label className={css.field}>
            <span className={css.fieldLabel}>{t('templates.description')}</span>
            <input
              className={css.input}
              value={draft.description}
              onChange={(event) => { field<string>('description')(event.target.value) }}
            />
          </label>
          <label className={css.field}>
            <span className={css.fieldLabel}>{t('templates.persona')}</span>
            <textarea
              className={css.textArea}
              style={{ minHeight: '120px' }}
              value={draft.personaPrompt}
              onChange={(event) => { field<string>('personaPrompt')(event.target.value) }}
            />
          </label>
          <label className={css.field}>
            <span className={css.fieldLabel}>{t('templates.spawnPrompt')}</span>
            <textarea
              className={css.textArea}
              value={draft.spawnPrompt}
              onChange={(event) => { field<string>('spawnPrompt')(event.target.value) }}
            />
          </label>
        </div>
        <div className={css.editorColumn} data-editor-column="capabilities">
          <div className={css.groupHead}>{t('templates.groupCapabilities')}</div>
          <div className={css.field}>
            <span className={css.fieldLabel}>{t('templates.tools')}</span>
            <div className={css.segmented} role="radiogroup" aria-label={t('templates.tools')}>
              {(['off', 'deny', 'allow'] as const).map(mode => (
                <button
                  key={mode}
                  type="button"
                  role="radio"
                  aria-checked={draft.toolMode === mode}
                  className={`${css.segment} ${draft.toolMode === mode ? css.segmentOn : ''}`.trim()}
                  onClick={() => {
                    setDraft(current => ({
                      ...current,
                      toolMode: mode,
                      ...mode === 'off' ? { toolNames: [] } : {},
                    }))
                  }}
                >
                  {mode === 'off' ? t('templates.toolsOff')
                    : mode === 'allow' ? t('templates.toolsAllow') : t('templates.toolsDeny')}
                </button>
              ))}
            </div>
            {draft.toolMode !== 'off' && (
              <div className={css.chips}>
                {TOOL_NAMES.map((name) => {
                  const on = draft.toolNames.includes(name)
                  return (
                    <button
                      key={name}
                      type="button"
                      aria-pressed={on}
                      className={`${css.chip} ${on ? css.chipOn : ''}`.trim()}
                      onClick={() => {
                        setDraft(current => ({
                          ...current,
                          toolNames: on
                            ? current.toolNames.filter(candidate => candidate !== name)
                            : [...current.toolNames, name],
                        }))
                      }}
                    >
                      {name}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
          <div className={css.field}>
            <span className={css.fieldLabel}>{t('templates.skills')}</span>
            {draft.skills.map((skill, index) => (
              <div key={index} className={css.skillCard}>
                <div className={css.skillHead}>
                  <input
                    className={css.input}
                    placeholder={t('templates.skillName')}
                    value={skill.name}
                    onChange={(event) => {
                      setDraft((current) => {
                        const skills = [...current.skills]
                        skills[index] = { ...skill, name: event.target.value }
                        return { ...current, skills }
                      })
                    }}
                  />
                  <button
                    type="button"
                    aria-label={t('templates.delete')}
                    className={`${css.iconButton} ${css.iconButtonDanger}`.trim()}
                    onClick={() => {
                      setDraft(current => ({
                        ...current,
                        skills: current.skills.filter((_skill, position) => position !== index),
                      }))
                    }}
                  >
                    ✕
                  </button>
                </div>
                <textarea
                  className={css.textArea}
                  placeholder={t('templates.skillContent')}
                  value={skill.content}
                  onChange={(event) => {
                    setDraft((current) => {
                      const skills = [...current.skills]
                      skills[index] = { ...skill, content: event.target.value }
                      return { ...current, skills }
                    })
                  }}
                />
              </div>
            ))}
            <button
              type="button"
              className={css.addButton}
              onClick={() => {
                setDraft(current => ({
                  ...current, skills: [...current.skills, { name: '', content: '' }],
                }))
              }}
            >
              {t('templates.addSkill')}
            </button>
          </div>
          <label className={css.field}>
            <span className={css.fieldLabel}>{t('templates.model')}</span>
            <select
              className={`${css.input} ${css.selectInput}`.trim()}
              value={draft.modelProvider}
              onChange={(event) => {
                const provider = event.target.value
                setDraft(current => ({ ...current, modelProvider: provider, modelName: '' }))
              }}
            >
              <option value="">{t('templates.followDefault')}</option>
              {face.models().map(group => (
                <option key={group.id} value={group.id}>{group.name}</option>
              ))}
            </select>
            {draft.modelProvider !== '' && (
              <select
                className={`${css.input} ${css.selectInput}`.trim()}
                value={draft.modelName}
                onChange={(event) => { field<string>('modelName')(event.target.value) }}
              >
                <option value="">{t('templates.followDefault')}</option>
                {face.models()
                  .find(group => group.id === draft.modelProvider)?.models
                  .map(model => <option key={model.id} value={model.id}>{model.id}</option>)}
              </select>
            )}
          </label>
          <label className={css.field}>
            <span className={css.fieldLabel}>{t('templates.basePreset')}</span>
            <select
              className={`${css.input} ${css.selectInput}`.trim()}
              value={draft.basePreset}
              onChange={(event) => { field<string>('basePreset')(event.target.value) }}
            >
              <option value="">standard</option>
              {face.presets().map(preset => (
                <option key={preset.id} value={preset.id}>{preset.name ?? preset.id}</option>
              ))}
            </select>
          </label>
          <label className={css.checkRow}>
            <input
              type="checkbox"
              checked={draft.sessionUse}
              onChange={(event) => { field<boolean>('sessionUse')(event.target.checked) }}
            />
            <span className={css.checkLabel}>{t('templates.sessionUse')}</span>
          </label>
          {error !== '' && <p className={css.error} role="alert">{error}</p>}
        </div>
      </div>
    </Modal>
  )
}
