/**
 * Canonicalize outgoing Rule content line endings before a write: CRLF and bare
 * CR become `\n`. Legacy stored `<br>` text is left untouched and is never
 * converted automatically.
 */
export function normalizeOutgoingContent(content: string): string {
  return content.replace(/\r\n?/g, '\n')
}
