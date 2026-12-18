export function render(list: Element, notes: { id: number; text: string }[]) {
  list.replaceChildren(...notes.map((n) => Object.assign(document.createElement('li'), { textContent: n.text })))
}
