'use strict'

const registrationOutcomes = Object.freeze({
  ok: { message: 'Symulacja zakończona: konto i profil potwierdzone. Przed dostępem sprawdź warunki.', locked: true },
  login: { message: 'Konto utworzone. Nie udało się zalogować.', locked: true, login: true },
  profile: { message: 'Konto utworzone. Nie udało się jeszcze potwierdzić dostępu.', locked: true, login: true },
  timeout: { message: 'Nie udało się potwierdzić, czy konto zostało utworzone.', locked: true, login: true },
  rejected: { message: 'Sprawdź dane i spróbuj ponownie.', locked: false, field: 'username' }
})

function validateRegistration({ username, email, password, confirm }) {
  const errors = {}
  if (username.trim().length < 3 || username.trim().length > 150) errors.username = 'Wpisz nazwę od 3 do 150 znaków.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.email = 'Wpisz poprawny adres e-mail.'
  if (password.length < 8) errors.password = 'Wpisz co najmniej 8 znaków.'
  if (!confirm || password !== confirm) errors.confirm = 'Hasła muszą być takie same.'
  return errors
}

function registrationAttempt(simulate) {
  let phase = 'ready'
  return async values => {
    if (phase !== 'ready') return { kind: 'ignored' }
    const errors = validateRegistration(values)
    if (Object.keys(errors).length) return { kind: 'invalid', errors }
    phase = 'pending'
    let kind
    try {
      kind = await simulate({ username: values.username.trim(), email: values.email.trim(), password: values.password })
    } catch {
      kind = 'timeout'
    }
    const outcome = Object.hasOwn(registrationOutcomes, kind) ? registrationOutcomes[kind] : registrationOutcomes.timeout
    phase = outcome.locked ? 'finished' : 'ready'
    return { kind: 'result', outcome }
  }
}

function mountRegistration(panel) {
  const fields = [
    ['username', 'Nazwa użytkownika', 'text', 'username'],
    ['email', 'Adres e-mail', 'email', 'email'],
    ['password', 'Hasło', 'password', 'new-password'],
    ['confirm', 'Powtórz hasło', 'password', 'new-password']
  ]
  panel.innerHTML = `
    <section>
      <small>4VELO · Konto</small>
      <h1 tabindex="-1">Utwórz konto</h1>
      <p>Nie musisz należeć do klubu ani uzupełniać profilu sportowego.</p>
      <p class="registration-note" id="registration-note">Tryb testowy. Użyj fikcyjnych danych. Nic nie jest wysyłane ani zapisywane.</p>
    </section>
    <form novalidate aria-describedby="registration-note">
      <fieldset aria-label="Dane konta">
        ${fields.map(([id,label,type,auto])=>`<div><label for="reg-${id}">${label}</label><input class="av-field av-field--input" id="reg-${id}" type="${type}" autocomplete="${auto}" aria-describedby="error-${id}" required><small id="error-${id}" class="field-error"></small></div>`).join('')}
        <button type="submit" class="primary">Sprawdź rejestrację</button>
      </fieldset>
    </form>
    <p class="registration-status" role="status" aria-atomic="true" tabindex="-1"></p>
    <button type="button" class="secondary" data-id="C" hidden>Przejdź do logowania</button>
    <button type="button" class="secondary" data-id="back">Wróć</button>`
  const form = panel.querySelector('form')
  const fieldset = panel.querySelector('fieldset')
  const status = panel.querySelector('[role=status]')
  const login = panel.querySelector('[data-id=C]')
  const inputs = Object.fromEntries(fields.map(([id]) => [id, panel.querySelector('#reg-' + id)]))
  const fixture = new URLSearchParams(location.search).get('wynik')
  let serverRejectionShown = false
  const attempt = registrationAttempt(() => new Promise(resolve => setTimeout(() => {
    const current = fixture === 'rejected' && serverRejectionShown ? 'ok' : fixture
    if (current === 'rejected') serverRejectionShown = true
    resolve(Object.hasOwn(registrationOutcomes, current) ? current : 'ok')
  }, 450)))
  function errors(messages) {
    for (const [id, input] of Object.entries(inputs)) {
      panel.querySelector('#error-' + id).textContent = messages[id] || ''
      if (messages[id]) input.setAttribute('aria-invalid', 'true')
      else input.removeAttribute('aria-invalid')
    }
    if (Object.keys(messages).length) inputs[Object.keys(messages)[0]].focus()
  }
  form.addEventListener('submit', async event => {
    event.preventDefault()
    if (fieldset.disabled) return
    const values = Object.fromEntries(Object.entries(inputs).map(([id,input]) => [id,input.value]))
    const invalid = validateRegistration(values)
    if (Object.keys(invalid).length) {
      status.textContent = 'Sprawdź zaznaczone pola.'
      errors(invalid)
      return
    }
    errors({})
    fieldset.disabled = true
    fieldset.setAttribute('aria-busy', 'true')
    status.textContent = 'Sprawdzam dane w próbie…'
    status.dataset.state = 'loading'
    status.focus()
    const result = await attempt(values)
    if (!panel.isConnected || result.kind !== 'result') return
    const { outcome } = result
    status.textContent = outcome.message
    fieldset.removeAttribute('aria-busy')
    delete status.dataset.state
    if (outcome.locked) {
      form.reset()
      form.hidden = true
    } else {
      fieldset.disabled = false
      errors({ [outcome.field]: 'Ta nazwa jest niedostępna w tym scenariuszu testowym.' })
    }
    if (outcome === registrationOutcomes.ok) {
      login.dataset.id = 'D'
      login.textContent = 'Przejdź do warunków'
      login.hidden = false
    } else {
      login.hidden = !outcome.login
    }
  })
}
