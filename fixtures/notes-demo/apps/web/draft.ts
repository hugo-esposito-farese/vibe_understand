// Retour immédiat pendant la saisie, avant tout envoi
import { parseNote } from '@notes/schema'
import { showErrors, clearErrors } from './form'

export function onDraftInput(input: HTMLTextAreaElement) {
  clearErrors()
  const parsed = parseNote({ text: input.value })
  if (!parsed.ok) showErrors(parsed.errors)
}
