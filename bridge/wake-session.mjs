// Count only authenticated wake HUD sockets. Give reloads time to reconnect.
export function wakeSession(onIdle, graceMs = 8000) {
  const clients = new Set()
  let timer
  return function track(socket) {
    clearTimeout(timer)
    clients.add(socket)
    socket.once('close', () => {
      clients.delete(socket)
      if (!clients.size) timer = setTimeout(onIdle, graceMs)
    })
  }
}
