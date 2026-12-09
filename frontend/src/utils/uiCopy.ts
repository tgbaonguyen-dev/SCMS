/** Rule codes such as `(BR-10)` belong to the SRS, not to the screen. Removes them from server messages. */
export function stripRuleCodes(message: string): string {
  return message
    .replace(/\s*\((?:FR|BR|NFR|UC)-?\d+(?:\.\d+)?\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}
