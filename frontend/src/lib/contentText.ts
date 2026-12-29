/**
 * Released and Draft wire content currently encodes line breaks as `<br>`; the
 * reader displays newlines. One conversion keeps normalization, edits, and the
 * back-edit comparison from disagreeing about the saved text.
 */
export function toDisplayContent(content: string): string {
  return content.split('<br>').join('\n')
}

/** The inverse used when sending or mirroring edited content back to the API. */
export function toWireContent(content: string): string {
  return content.split('\n').join('<br>')
}
