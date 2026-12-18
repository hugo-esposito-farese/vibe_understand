import { api } from './api-client'
import { render } from './render'

export async function refreshNotes() {
  const response = await api.get('/notes')
  render(document.querySelector('#notes')!, response.body)
}
