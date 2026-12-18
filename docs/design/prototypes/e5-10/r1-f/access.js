'use strict'

const authFixtures = new URLSearchParams(location.search)
const neutralReset = 'Jeśli istnieje konto z tym adresem, instrukcja resetu pojawi się w skrzynce. W tej próbce nie wysłano wiadomości.'
const accessViews = Object.freeze({
  login: { title: 'Zaloguj się', submit: 'Sprawdź logowanie', fields: ['identity','password'], note: 'Nie pamiętasz hasła?' },
  request: { title: 'Odzyskaj dostęp', submit: 'Sprawdź prośbę o reset', fields: ['email'] },
  change: { title: 'Ustaw nowe hasło', submit: 'Sprawdź zmianę hasła', fields: ['newpass','confirm'] },
  reset: { title: 'Sprawdź skrzynkę', detail: neutralReset },
  invalid: { title: 'Link już nie działa', detail: 'Link jest nieważny lub wygasł. Poproś o nowy.' },
  changed: { title: 'Hasło zmienione w symulacji', detail: 'Wróć do logowania. Zmiana hasła nie uruchamia sesji.' },
  verified: { title: 'Sesja potwierdzona w symulacji', detail: 'Zanim uzyskasz dostęp, sprawdź warunki konta.' }
})
const accessFields = Object.freeze({
  identity:['Identyfikator konta','text','username'],
  password:['Hasło','password','current-password'],
  email:['Adres e-mail','email','email'],
  newpass:['Nowe hasło','password','new-password'],
  confirm:['Powtórz nowe hasło','password','new-password']
})
function mountAccess(panel) {
  let loginAttempts = 0
  let freshLink = false
  let generation = 0
  let loginNotice = authFixtures.get('sesja') === 'wygasla'
    ? 'Sesja wygasła. Zaloguj się ponownie. Samo wygaśnięcie nie oznacza utraty danych.'
    : ''
  function render(view, keepHeadingFocus = false) {
    const turn = ++generation
    const model = accessViews[view]
    const controls = model.fields ? `
      <form novalidate aria-describedby="c-note">
        <fieldset aria-label="Dane dostępu">
          ${model.fields.map(id=>{
            const [label,type,auto] = accessFields[id]
            return `<div><label for="c-${id}">${label}</label><input class="av-field av-field--input" id="c-${id}" type="${type}" autocomplete="${auto}" aria-describedby="c-error-${id}" required><small id="c-error-${id}" class="field-error"></small></div>`
          }).join('')}
          <button type="submit" class="primary">${model.submit}</button>
        </fieldset>
      </form>` : ''
    const go = (page,text,cls='secondary') => `<button type="button" class="${cls}" data-access="${page}">${text}</button>`
    const back = '<button type="button" class="secondary" data-id="back">Wróć do powitania</button>'
    const actions = {
      login:go('request','Nie pamiętam hasła','access-link') + back,
      request:go('login','Wróć do logowania'),
      change:go('login','Wróć do logowania'),
      reset:go('test-link','Otwórz symulowany link') + go('login','Wróć do logowania'),
      invalid:go('request','Poproś o nowy link','primary') + go('login','Wróć do logowania'),
      changed:go('login','Wróć do logowania','primary'),
      verified:(alreadyAcceptedExample() ? go("use-today","Przejdź do Dzisiaj","primary") : '<button type="button" class="primary" data-id="D">' + (pendingConditions() ? "Przejdź do sprawdzenia próby" : "Przejdź do warunków") + '</button>') + back
    }
    panel.innerHTML = `
      <section>
        <small>4VELO · Dostęp</small>
        <h1 class="boundary" tabindex="-1">${model.title}</h1>
        <p class="registration-note" id="c-note">Tryb testowy. Użyj fikcyjnych danych. Nic nie jest wysyłane ani zapisywane.</p>
        ${model.detail ? '<p>' + model.detail + '</p>' : ''}
      </section>
      ${controls}
      <p class="registration-status" role="status" aria-atomic="true" tabindex="-1"></p>
      <div class="access-actions">${actions[view]}</div>`
    const status = panel.querySelector('[role=status]')
    if (view === 'verified' && alreadyAcceptedExample()) {
      panel.querySelector('section p:last-child').textContent = 'W scenariuszu powrotu bieżące warunki konta są już potwierdzone.'
    }
    if (view === 'login' && loginNotice) {
      status.textContent = loginNotice
      loginNotice = ''
    }
    if (!keepHeadingFocus) {
      window.scrollTo(0,0)
      panel.querySelector('h1').focus({preventScroll:true})
    }
    panel.onkeydown = event => {
      if (event.key === 'Escape' && view !== 'login' && view !== 'verified') {
        event.stopPropagation()
        render('login')
      }
    }
    panel.onclick = event => {
      if (event.target.closest('[data-retry]')) {
        status.textContent = ''
        delete status.dataset.state
        panel.querySelector('#c-password').focus()
        return
      }
      const button = event.target.closest('button[data-access]')
      if (!button) return
      const next = button.dataset.access
      if (next === 'use-today' && view === 'verified' && alreadyAcceptedExample()) {
        openToday()
      } else if (next === 'test-link') {
        const expired = authFixtures.get('link') === 'wygasly' && !freshLink
        freshLink = true
        render(expired ? 'invalid' : 'change')
      } else {
        render(next)
      }
    }
    const form = panel.querySelector('form')
    if (!form) return
    const fieldset = form.querySelector('fieldset')
    form.addEventListener('submit',async event=>{
      event.preventDefault()
      if (fieldset.disabled) return
      const field = id => panel.querySelector('#c-' + id)
      const val = id => field(id).value
      const flags = {}
      for (const id of model.fields) if (!val(id).trim()) flags[id] = 'Uzupełnij to pole.'
      if (view === 'request' && val('email') && !field('email').validity.valid) flags.email = 'Sprawdź adres e-mail.'
      if (view === 'change' && val('newpass').length < 8) flags.newpass = 'Użyj co najmniej 8 znaków w próbie.'
      if (view === 'change' && val('newpass') !== val('confirm')) flags.confirm = 'Hasła muszą być takie same.'
      for (const id of model.fields) {
        panel.querySelector('#c-error-' + id).textContent = flags[id] || ''
        if (flags[id]) field(id).setAttribute('aria-invalid','true')
        else field(id).removeAttribute('aria-invalid')
      }
      const invalid = Object.keys(flags)[0]
      if (invalid) {
        status.textContent = 'Sprawdź zaznaczone pola.'
        field(invalid).focus()
        return
      }
      fieldset.disabled = true
      fieldset.setAttribute('aria-busy', 'true')
      status.textContent = 'Sprawdzam w symulacji…'
      status.dataset.state = 'loading'
      status.focus()
      await new Promise(resolve=>setTimeout(resolve,350))
      if (turn !== generation || !panel.isConnected) return
      if (view === 'request') {
        render('reset')
      } else if (view === 'change') {
        render('changed')
      } else {
        const result = loginAttempts++ === 0 ? authFixtures.get('logowanie') : null
        const failure = result === 'odmowa' ? 'Nie udało się zalogować. Sprawdź identyfikator i hasło.'
          : result === 'brak' ? 'Nie udało się potwierdzić logowania. Sprawdź połączenie i spróbuj ponownie.'
          : result === 'profil' ? 'Nie udało się potwierdzić profilu. Dostęp nie jest otwarty.'
          : ''
        if (failure) {
          fieldset.disabled = false
          fieldset.removeAttribute('aria-busy')
          delete status.dataset.state
          status.textContent = failure
          status.dataset.state = 'error'
          status.insertAdjacentHTML('beforeend', '<button type="button" class="secondary" data-retry>Spróbuj ponownie</button>')
          field('password').value = ''
        } else {
          render('verified')
        }
      }
    })
  }
  render(authFixtures.get('sesja') === 'wazna' ? 'verified' : 'login', true)
}
