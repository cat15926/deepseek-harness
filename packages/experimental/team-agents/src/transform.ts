/**
 * Row-oriented text transforms over loader-dialect composition files. The
 * input contains `!!js` expressions (platform rows), so transforms never
 * parse-and-reserialize: they splice whole row blocks and edited lines out
 * of the original text.
 */

/** One composition row block: its id, item indent, and line span [start, end). */
export interface RowBlock {
  readonly id: string
  readonly indent: number
  readonly start: number
  readonly end: number
}

const ROW_START = /^(\s*)-\s+id:\s*(\S+)\s*$/u

/**
 * Find the line after a row block's `name:` line (or right after the row's
 * `- id:` line when it carries none) — the canonical insert point for a new
 * key line inside the block.
 * @param lines - composition lines.
 * @param block - the row block receiving the insertion.
 * @param nameRe - block-indent-specific `name:` matcher.
 * @returns the splice index.
 */
function insertAfterName(
  lines: readonly string[],
  block: RowBlock,
  nameRe: RegExp,
): number {
  for (let index = block.start + 1; index < block.end; index += 1) {
    if (nameRe.test(lines[index] as string)) return index + 1
  }
  return block.start + 1
}

/**
 * Scan a composition's lines into row blocks. A block runs from its
 * `- id:` line until the next item line at the same or shallower indent.
 * @param lines - composition lines.
 * @returns every row block in document order, any nesting level.
 */
export function rowBlocks(lines: readonly string[]): RowBlock[] {
  const blocks: RowBlock[] = []
  for (let index = 0; index < lines.length; index += 1) {
    const match = ROW_START.exec(lines[index] as string)
    if (match === null) continue
    const indent = (match[1] as string).length
    let end = lines.length
    for (let scan = index + 1; scan < lines.length; scan += 1) {
      const item = /^(\s*)-/u.exec(lines[scan] as string)
      if (item !== null && (item[1] as string).length <= indent) {
        end = scan
        break
      }
    }
    blocks.push({ id: match[2] as string, indent, start: index, end })
  }
  return blocks
}

/**
 * Render the canonical persona row carrying one persona text.
 * @param persona - persona body; `{{…}}` interpolation is the caller's policy.
 * @returns the row's lines at top-level item indent.
 */
export function personaRowLines(persona: string): string[] {
  const body = persona.split('\n').map(line => line.trimEnd())
  return [
    '- id: persona',
    "  name: '@deepseek-ai/dsh-persona'",
    '  config:',
    '    text: >-',
    ...body.map(line => `      ${line}`),
  ]
}

/**
 * Replace the composition's persona row with a canonical block. A missing
 * persona row is an error: the derivation base is expected to carry one.
 * @param text - base composition text.
 * @param persona - replacement persona body.
 * @returns the transformed composition text.
 * @throws Error when no top-level persona row exists.
 */
export function replacePersonaRow(text: string, persona: string): string {
  const lines = text.split('\n')
  const block = rowBlocks(lines).find(candidate => candidate.id === 'persona')
  if (block === undefined) throw new Error('base composition has no persona row')
  const replacement = block.indent === 0
    ? personaRowLines(persona)
    : personaRowLines(persona).map(line => line === '- id: persona'
      ? `${' '.repeat(block.indent)}${line}`
      : line)
  lines.splice(block.start, block.end - block.start, ...replacement)
  return lines.join('\n')
}

/**
 * Disable named rows in place. An existing `disabled:` line keeps its
 * position — a `!!js` platform expression becomes the literal `true` — and a
 * row without one gains `disabled: true` right after its `name:` line.
 * Unknown row ids are ignored: the row catalog owns applicability.
 * @param text - base composition text.
 * @param rowIds - row ids to disable, any nesting level.
 * @returns the transformed composition text.
 */
export function disableRows(text: string, rowIds: readonly string[]): string {
  if (rowIds.length === 0) return text
  const wanted = new Set(rowIds)
  const lines = text.split('\n')
  // Reverse document order: every insert shifts later lines, so earlier
  // blocks keep their indices only while later blocks are edited first.
  const targets = rowBlocks(lines)
    .filter(block => wanted.has(block.id))
    .sort((left, right) => right.start - left.start)
  for (const block of targets) {
    const keyIndent = ' '.repeat(block.indent + 2)
    const disabledRe = new RegExp(`^\\s{${block.indent + 2}}disabled:\\s*(.+?)\\s*$`, 'u')
    let edited = false
    for (let index = block.start + 1; index < block.end && !edited; index += 1) {
      const line = lines[index] as string
      const existing = disabledRe.exec(line)
      if (existing !== null) {
        lines[index] = `${keyIndent}disabled: true`
        edited = true
      }
    }
    if (edited) continue
    const nameRe = new RegExp(`^\\s{${block.indent + 2}}name:`, 'u')
    const insertAt = insertAfterName(lines, block, nameRe)
    lines.splice(insertAt, 0, `${keyIndent}disabled: true`)
  }
  return lines.join('\n')
}

/**
 * Point the skill-filesystem row's `customSkillDirs` at one absolute
 * directory, creating the config block when the row carries none.
 * @param text - base composition text.
 * @param absoluteDir - directory containing the preset's bundled skills.
 * @returns the transformed composition text.
 * @throws Error when no skill-filesystem row exists.
 */
export function addSkillDir(text: string, absoluteDir: string): string {
  const lines = text.split('\n')
  const block = rowBlocks(lines).find(candidate => candidate.id === 'skill-filesystem')
  if (block === undefined) throw new Error('base composition has no skill-filesystem row')
  const listLine = `${' '.repeat(block.indent + 4)}- ${absoluteDir}`
  const configRe = new RegExp(`^\\s{${block.indent + 2}}config:`, 'u')
  const dirsRe = new RegExp(`^\\s{${block.indent + 4}}customSkillDirs:`, 'u')
  const dirsLine = (() => {
    for (let index = block.start + 1; index < block.end; index += 1) {
      if (dirsRe.test(lines[index] as string)) return index
    }
    return undefined
  })()
  if (dirsLine !== undefined) {
    const itemRe = /^(\s+)- /u
    let last = dirsLine
    let itemIndent = block.indent + 4
    for (let scan = dirsLine + 1; scan < block.end; scan += 1) {
      const candidate = lines[scan] as string
      const item = itemRe.exec(candidate)
      if (item !== null) {
        last = scan
        itemIndent = (item[1] as string).length
      } else if (candidate.trim() !== '') {
        break
      }
    }
    if (lines.slice(dirsLine + 1, last + 1).some(item => item.trim() === `- ${absoluteDir}`)) {
      return text
    }
    lines.splice(last + 1, 0, `${' '.repeat(itemIndent)}- ${absoluteDir}`)
    return lines.join('\n')
  }
  const nameRe = new RegExp(`^\\s{${block.indent + 2}}name:`, 'u')
  const configLine = (() => {
    for (let index = block.start + 1; index < block.end; index += 1) {
      if (configRe.test(lines[index] as string)) return index
    }
    return undefined
  })()
  if (configLine !== undefined) {
    lines.splice(configLine + 1, 0, `${' '.repeat(block.indent + 4)}customSkillDirs:`, listLine)
    return lines.join('\n')
  }
  const insertAt = insertAfterName(lines, block, nameRe)
  lines.splice(
    insertAt, 0,
    `${' '.repeat(block.indent + 2)}config:`,
    `${' '.repeat(block.indent + 4)}customSkillDirs:`,
    listLine,
  )
  return lines.join('\n')
}
