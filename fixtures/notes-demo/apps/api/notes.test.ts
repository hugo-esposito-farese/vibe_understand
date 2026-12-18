import { test, expect, vi, beforeEach } from 'vitest'
import { createNote } from './create-note'
import { store } from './store'

beforeEach(() => {
  vi.restoreAllMocks()
})

test("refuse une note faite d'espaces", async () => {
  const insert = vi.spyOn(store, 'insert')
  const res = await createNote({ text: '   ' })
  expect(res.status).toBe(422)
  expect(insert).toHaveBeenCalledTimes(0)
})

test('accepte la borne de 140 caractères', async () => {
  const insert = vi.spyOn(store, 'insert')
  const text = 'a'.repeat(140)
  // 140 caractères utiles : la borne haute du schéma

  const res = await createNote({ text })
  expect(res.status).toBe(201)
  expect(insert).toHaveBeenCalledTimes(1)
})
