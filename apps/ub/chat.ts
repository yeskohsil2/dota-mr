import { Api, type TelegramClient } from 'telegram'
export const chatPeer = (cl: TelegramClient) => {
  const peers = new Map<string, Api.InputPeerUser>()
  let scan: Promise<void> | undefined,
    full = 0,
    until = 0
  const load = async () => {
    const all = Date.now() >= full
    for await (const d of cl.iterDialogs(all ? {} : { limit: 100 })) {
      const p = d.inputEntity
      if (p instanceof Api.InputPeerUser && d.dialog.topMessage > 0) peers.set(p.userId.toString(), p)
    }
    if (all) full = Date.now() + 300000
  }
  return async (uId: string) => {
    if (Date.now() < until || !cl.connected) throw Error('Chat unavailable')
    try {
      if (!peers.has(uId))
        await (scan ??= load().finally(() => {
          scan = undefined
        }))
      const peer = peers.get(uId)
      if (!peer) return
      const r = await cl.invoke(new Api.messages.GetPeerDialogs({ peers: [new Api.InputDialogPeer({ peer })] }))
      if (
        r.dialogs.some(
          d =>
            d instanceof Api.Dialog && d.peer instanceof Api.PeerUser && d.peer.userId.toString() === uId && d.topMessage > 0
        )
      )
        return peer
      peers.delete(uId)
    } catch (e) {
      if (e instanceof Error && 'seconds' in e) until = Date.now() + Number(e.seconds) * 1000
      throw e
    }
  }
}
