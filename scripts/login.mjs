import { TelegramClient, Api } from 'telegram'
import { StringSession } from 'telegram/sessions/index.js'
import { Logger, LogLevel } from 'telegram/extensions/Logger.js'
import { createInterface } from 'node:readline'

if (process.stdin.isTTY || process.stdout.isTTY) process.exit(1)
const lines = createInterface({ input: process.stdin })[Symbol.asyncIterator]()
const send = v => process.stdout.write('DM:' + JSON.stringify(v) + '\n')
const ask = async field => {
  send({ field })
  const line = await lines.next()
  if (line.done) throw Error()
  return JSON.parse(line.value)
}
let client
let error = 'LOGIN'
try {
  const { id, hash, vault } = await ask('config')
  const session = new StringSession('')
  client = new TelegramClient(session, id, hash, {
    baseLogger: new Logger(LogLevel.NONE),
    connectionRetries: 2,
    requestRetries: 2,
    floodSleepThreshold: 0,
    deviceModel: 'Dota Market Vault'
  })
  client.setLogLevel(LogLevel.NONE)
  await client.start({
    phoneNumber: () => ask('phone'),
    phoneCode: () => ask('code'),
    password: () => ask('password'),
    firstAndLastNames: async () => {
      error = 'SIGNUP'
      throw Error()
    },
    onError: e => {
      if (e.seconds) error = 'FLOOD'
      if (
        [
          'PHONE_CODE_EXPIRED',
          'PHONE_CODE_INVALID',
          'PASSWORD_HASH_INVALID',
          'PHONE_NUMBER_INVALID',
          'API_ID_INVALID'
        ].includes(e.errorMessage)
      )
        error = e.errorMessage
      return true
    }
  })
  const me = await client.getMe()
  if (me.bot || me.username?.toLowerCase() !== vault.toLowerCase()) {
    error = 'VAULT'
    await client.invoke(new Api.auth.LogOut())
    throw Error()
  }
  send({ session: session.save() })
} catch {
  send({ error })
  process.exitCode = 1
} finally {
  await client?.destroy().catch(() => {})
  process.stdin.destroy()
}
