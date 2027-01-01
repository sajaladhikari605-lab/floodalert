import { Capacitor, registerPlugin } from '@capacitor/core'

const OfflineChat = registerPlugin('OfflineChat')

export const supportsOfflineChat = Capacitor.getPlatform() === 'android'

export const getOfflinePeerId = () => {
  let peerId = localStorage.getItem('flood_offline_peer_id')
  if (!peerId) {
    peerId = crypto.randomUUID()
    localStorage.setItem('flood_offline_peer_id', peerId)
  }
  return peerId
}

export const offlineChatService = {
  prepare: () => OfflineChat.prepare(),
  startHost: (options) => OfflineChat.startHost(options),
  discover: () => OfflineChat.discover(),
  connect: (options) => OfflineChat.connect(options),
  send: (message) => OfflineChat.send({ message }),
  stop: () => OfflineChat.stop(),
  addListener: (eventName, listener) => OfflineChat.addListener(eventName, listener),
}
