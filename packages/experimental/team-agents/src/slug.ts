/** Template id allocation from display names. */

/** Template ids follow the same shape as teammate names and preset ids. */
export const TEMPLATE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u

/**
 * Derive a template id from a display name: lowercase, every non-alphanumeric
 * run folds to one dash, leading and trailing dashes drop.
 * @param name - display name typed in the authoring form.
 * @returns the slug; possibly empty when the name has no alphanumeric characters.
 */
export function slugFromName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/gu, '-').replace(/^-+|-+$/gu, '')
}
