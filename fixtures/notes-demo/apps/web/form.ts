const box = () => document.querySelector('#errors')!

export function showErrors(errors: string[]) {
  box().textContent = errors.includes('text') ? 'La note doit contenir 1 à 140 caractères.' : ''
}

export function clearErrors() {
  box().textContent = ''
}
