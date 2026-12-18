import { ok } from './http'
import { store } from './store'

// GET /notes
export async function listNotes() {
  const notes = await store.list()
  return ok(notes, 200)
}
