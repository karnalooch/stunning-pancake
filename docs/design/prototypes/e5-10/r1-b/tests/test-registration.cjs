const assert = require('node:assert/strict')
const test = require('node:test')
const { readFileSync } = require('node:fs')
const { runInNewContext } = require('node:vm')
const { join } = require('node:path')
const source = readFileSync(join(__dirname, '../registration.js'), 'utf8')
const { registrationAttempt } = runInNewContext(source + '\n;({registrationAttempt})')
const values = { username: 'testowy', email: 'test@example.org', password: 'Test-tylko-123', confirm: 'Test-tylko-123' }
test('B-01, B-02: częściowe wyniki nie uruchamiają rejestracji ponownie', async () => {
  for (const fixture of ['login', 'profile']) {
    let calls = 0
    const send = registrationAttempt(async () => { calls++; return fixture })
    const result = await send(values)
    assert.equal(result.outcome.login, true)
    assert.match(result.outcome.message, /^Konto utworzone/)
    assert.equal((await send(values)).kind, 'ignored')
    assert.equal(calls, 1)
  }
})
test('B-03: brak odpowiedzi nie potwierdza konta', async () => {
  const send = registrationAttempt(async () => { throw Error('timeout') })
  assert.match((await send(values)).outcome.message, /^Nie udało się potwierdzić/)
  assert.equal((await send(values)).kind, 'ignored')
})
test('B-04: jedna operacja przed odpowiedzią i bez pola powtórzenia w danych', async () => {
  let finish
  let calls = 0
  const send = registrationAttempt(payload => {
    calls++
    assert.equal(Object.keys(payload).sort().join(','), 'email,password,username')
    return new Promise(resolve => { finish = resolve })
  })
  const pending = send(values)
  assert.equal((await send(values)).kind, 'ignored')
  finish('ok')
  assert.match((await pending).outcome.message, /^Symulacja zakończona/)
  assert.equal(calls, 1)
})
test('B-05: zwalidowane odrzucenie pozwala poprawić dane', async () => {
  let calls = 0
  const send = registrationAttempt(async () => (++calls === 1 ? 'rejected' : 'ok'))
  assert.equal((await send({ ...values, confirm: '' })).kind, 'invalid')
  assert.equal(calls, 0)
  assert.equal((await send(values)).outcome.field, 'username')
  assert.match((await send({ ...values, username: 'inny-test' })).outcome.message, /^Symulacja zakończona/)
  assert.equal(calls, 2)
})
