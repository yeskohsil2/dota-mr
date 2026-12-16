export function ok(v: unknown, msg = 'Операция недоступна'): asserts v {
  if (!v) throw Object.assign(new Error(msg), { statusCode: 409 })
}
