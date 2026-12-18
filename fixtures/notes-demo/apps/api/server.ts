import { createServer } from 'node:http'
import { createNote } from './create-note'
import { listNotes } from './list-notes'

// Aiguillage minimal des deux routes, port 3000
createServer(async (req, res) => {
  let reply
  if (req.method === 'POST' && req.url === '/notes') {
    let raw = ''
    for await (const chunk of req) raw += chunk
    reply = await createNote(JSON.parse(raw || '{}'))
  } else if (req.method === 'GET' && req.url === '/notes') {
    reply = await listNotes()
  } else {
    reply = { status: 404, body: { error: 'not found' } }
  }
  res.writeHead(reply.status, { 'content-type': 'application/json' }).end(JSON.stringify(reply.body))
}).listen(3000)
