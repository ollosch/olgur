/**
 * Canonicalize outgoing Rule content line endings before a write: CRLF and bare
 * CR become `\n`.
 */
export function normalizeOutgoingContent(content: string): string {
  return content.replace(/\r\n?/g, '\n')
}
