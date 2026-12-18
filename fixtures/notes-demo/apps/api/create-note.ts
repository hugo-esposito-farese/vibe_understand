import { created, invalid } from './http'
import { store } from './store'
// POST /notes : validation, insertion, réponse
import { parseNote } from '@notes/schema'

// Le corps arrive déjà décodé en JSON par le serveur HTTP.
export async function createNote(body: unknown) {
  const parsed = parseNote(body)
  if (!parsed.ok) return invalid(422, parsed.errors)
  const note = await store.insert(parsed.value)
  return created(note, 201)
}
