import express from 'express'
import path from 'path'
import http from 'http'
import tsEnv from '@lpgera/ts-env'
import { WebSocket, WebSocketServer } from 'ws'
import bodyParser from 'body-parser'
import compression from 'compression'
import type { Socket } from 'net'
import { expressMiddleware } from '@as-integrations/express5'
import { getClient } from './dirigera.ts'
import { apolloServer } from './graphql/server.ts'
import { getContextFunction } from './graphql/context.ts'
import { verify } from './jwt.ts'

const app = express()
app.use(compression())
app.use(
  express.static(path.join(import.meta.dirname, '..', 'frontend'), {
    maxAge: '30 days',
  })
)
app.get('/', function (_, res) {
  res.sendFile(path.join(__dirname, '..', 'frontend', 'index.html'))
})

const httpServer = http.createServer(app)
const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 })
const authenticatedClients = new WeakSet<WebSocket>()
const UNAUTHORIZED_CLOSE_CODE = 4401

wss.on('connection', (ws) => {
  ws.on('error', console.error)

  const authTimeout = setTimeout(() => ws.terminate(), 10_000)

  ws.once('message', (data, isBinary) => {
    clearTimeout(authTimeout)
    if (isBinary || !verify(data.toString())) {
      ws.close(UNAUTHORIZED_CLOSE_CODE, 'Unauthorized')
      return
    }
    authenticatedClients.add(ws)
  })

  ws.on('close', () => clearTimeout(authTimeout))
})

httpServer.on(
  'upgrade',
  (request: http.IncomingMessage, socket: Socket, head: Buffer) => {
    socket.on('error', console.error)

    wss.handleUpgrade(request, socket, head, function done(ws) {
      wss.emit('connection', ws, request)
    })
  }
)

const port = tsEnv.number('PORT') ?? 4000

const client = await getClient()
client.startListeningForUpdates((updateEvent) => {
  if (updateEvent.type !== 'pong') {
    wss.clients.forEach((ws) => {
      if (authenticatedClients.has(ws)) {
        ws.send('update')
      }
    })
  }
})

const graphqlServer = apolloServer(httpServer)
await graphqlServer.start()

app.use(
  '/graphql',
  bodyParser.json(),
  expressMiddleware(graphqlServer, {
    context: getContextFunction(client),
  })
)

httpServer.listen(port, () => {
  console.log(`Server is listening on port ${port}`)
})

const exitSignalHandler = (signal: NodeJS.Signals) => {
  console.log(`Received ${signal}, shutting down server...`)
  client.stopListeningForUpdates()
  wss.clients.forEach((ws) => ws.terminate())
  httpServer.close()
}

process.once('SIGINT', exitSignalHandler)
process.once('SIGTERM', exitSignalHandler)
