// Stockage des notes du processus API
export type Note = { id: number; text: string }

let nextId = 1
const notes: Note[] = []

export const store = {
  async insert(input: { text: string }): Promise<Note> { const note = { id: nextId++, ...input }; notes.push(note); return note },
  async list(): Promise<Note[]> { return [...notes] },
}
