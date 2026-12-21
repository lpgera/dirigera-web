import React, { createContext, ReactElement, useContext } from 'react'
// https://github.com/robtaussig/react-use-websocket/issues/242#issuecomment-2646079836
import { useWebSocket } from 'react-use-websocket/src/lib/use-websocket'
import { AuthContext } from './AuthContext'

const WebSocketUpdateContext = createContext<{
  lastMessage: MessageEvent<any> | null
}>({
  lastMessage: null,
})

const UNAUTHORIZED_CLOSE_CODE = 4401

const wsUrl = () => {
  const { href, protocol, port } = window.location
  const url = new URL('websocket', href)
  url.protocol = protocol.replace('http', 'ws')
  url.port = port
  return url.toString()
}

const WebSocketUpdateProvider: React.FC<{ children: ReactElement }> = ({
  children,
}) => {
  const {
    state: { token },
  } = useContext(AuthContext)
  const { lastMessage } = useWebSocket(
    wsUrl(),
    {
      onOpen: (event) => {
        if (token) {
          const webSocket = event.target as WebSocket
          webSocket.send(token)
        }
      },
      shouldReconnect: (event) => event.code !== UNAUTHORIZED_CLOSE_CODE,
    },
    Boolean(token)
  )

  return (
    <WebSocketUpdateContext.Provider value={{ lastMessage }}>
      {children}
    </WebSocketUpdateContext.Provider>
  )
}

export { WebSocketUpdateContext, WebSocketUpdateProvider }
