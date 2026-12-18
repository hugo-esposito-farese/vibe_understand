export type NoteInput = { text: string }
export type Parsed = { ok: true; value: NoteInput } | { ok: false; errors: string[] }
export function parseNote(body: any): Parsed {
  const text = typeof body?.text === 'string' ? body.text.trim() : ''
  if (text.length === 0 || text.length > 140) return { ok: false, errors: ['text'] }
  return { ok: true, value: { text } }
}
