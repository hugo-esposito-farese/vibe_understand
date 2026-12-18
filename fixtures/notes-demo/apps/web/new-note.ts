import { api } from './api-client'
import { refreshNotes } from './notes-list'
import { showErrors, clearErrors } from './form'

// Envoi du formulaire « Nouvelle note »
export async function submitNote(form: HTMLFormElement) {
  clearErrors()
  const text = String(new FormData(form).get('text') ?? '')

  const response = await api.post('/notes', { text })
  if (response.status === 201) await refreshNotes()
  else if (response.status === 422) showErrors(response.body.errors)
}
