const BASE = '/api'

export const api = {
  get: (path: string) => fetch(BASE + path).then(async (r) => ({ status: r.status, body: await r.json() })),
  post: (path: string, body: unknown) =>
    fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      .then(async (r) => ({ status: r.status, body: await r.json() })),
}
