Object.assign(process.env, {
  BOT_TOKEN: 'local:tests',
  JWT_KEY: 't'.repeat(32),
  HOOK_KEY: 'h'.repeat(32),
  WEB_URL: 'https://localhost',
  BOT_NAME: 'demo',
  VAULT: 'test',
  ADM: '1',
  SUPPORT: 'test',
  TON_ADDRESS: '0:' + '1'.repeat(64),
  TON_KEY: 'test',
  XTR_RATE: '180',
  USD_RATE: '3'
})
export {}
