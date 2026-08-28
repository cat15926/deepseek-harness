/** Materializing one template into a user-root agent preset directory. */

import { mkdir, readdir, rm } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { writeFileAtomic } from '@deepseek-ai/dsh-atomic-write'
import { renderPresetMetadata } from '@deepseek-ai/dsh-agent-presets'
import type { TeamAgentTemplate } from './types.ts'
import { addSkillDir, disableRows, replacePersonaRow } from './transform.ts'
import { rowsForFilter } from './tool-rows.ts'

/** Marker file naming this directory a template materialization product. */
export const MATERIALIZE_MARKER = '.team-agent.json'

/** How an existing preset directory relates to this template system. */
export type CollisionKind = 'free' | 'ours' | 'foreign'

/**
 * Compose the preset's `agent.cordis.yml` text from a base composition.
 * @param template - source template record.
 * @param baseText - base preset composition text (loader dialect, kept verbatim).
 * @param skillsDir - absolute path of the directory carrying the bundled skills.
 * @returns the transformed composition text.
 */
export function composeComposition(
  template: TeamAgentTemplate,
  baseText: string,
  skillsDir: string | undefined,
): string {
  const { disableRowIds } = rowsForFilter(template.tools)
  let text = replacePersonaRow(baseText, template.personaPrompt)
  if (disableRowIds.length > 0) text = disableRows(text, disableRowIds)
  if (skillsDir !== undefined && (template.skills ?? []).length > 0) {
    text = addSkillDir(text, skillsDir)
  }
  return text
}

/**
 * Classify one preset directory's marker against this template system.
 * @param marker - the marker file's parsed content, `undefined` when absent.
 * @returns free when absent, ours when our marker names this system, foreign otherwise.
 */
export function collisionOf(marker: unknown): CollisionKind {
  if (marker === undefined) return 'free'
  if (marker !== null && typeof marker === 'object' && 'system' in marker
    && marker.system === 'team-agents') {
    return 'ours'
  }
  return 'foreign'
}

/**
 * Read one preset directory's marker content, `undefined` when absent or
 * unreadable.
 * @param presetDir - absolute preset directory.
 * @returns the parsed marker, or undefined.
 */
export function readMarker(presetDir: string): unknown {
  try {
    return JSON.parse(readFileSync(join(presetDir, MATERIALIZE_MARKER), 'utf8')) as unknown
  } catch {
    return undefined
  }
}

/**
 * Materialize one template into a preset directory: composition, display
 * metadata, marker, and every bundled skill document. Existing bundled
 * skills are cleared first so the directory reflects exactly the template.
 * @param template - source template record.
 * @param templateId - template id; the preset directory's name.
 * @param baseText - base preset composition text.
 * @param presetDir - absolute target directory under the user preset root.
 * @returns the list of written files, directory-relative and sorted.
 */
export async function materializeTemplate(
  template: TeamAgentTemplate,
  templateId: string,
  baseText: string,
  presetDir: string,
): Promise<readonly string[]> {
  const written: string[] = []
  const skills = template.skills ?? []
  const skillsDir = join(presetDir, 'skills')
  await mkdir(skillsDir, { recursive: true, mode: 0o700 })
  for (const entry of await readdir(skillsDir, { withFileTypes: true })) {
    await rm(join(skillsDir, entry.name), { recursive: true, force: true })
  }
  for (const skill of skills) {
    await writeFileAtomic(
      join(skillsDir, skill.name, 'SKILL.md'),
      `${skill.content}\n`,
      { mode: 0o600 },
    )
    written.push(`skills/${skill.name}/SKILL.md`)
  }
  const composition = composeComposition(
    template,
    baseText,
    skills.length > 0 ? skillsDir : undefined,
  )
  await writeFileAtomic(join(presetDir, 'agent.cordis.yml'), `${composition}\n`, { mode: 0o600 })
  written.push('agent.cordis.yml')
  const metadata = renderPresetMetadata({ name: template.name, description: template.description })
  if (metadata !== undefined) {
    await writeFileAtomic(join(presetDir, 'preset.yml'), `${metadata}\n`, { mode: 0o600 })
    written.push('preset.yml')
  }
  await writeFileAtomic(
    join(presetDir, MATERIALIZE_MARKER),
    `${JSON.stringify({ system: 'team-agents', templateId }, undefined, 2)}\n`,
    { mode: 0o600 },
  )
  written.push(MATERIALIZE_MARKER)
  return written.sort()
}
