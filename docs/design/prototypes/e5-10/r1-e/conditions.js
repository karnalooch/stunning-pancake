'use strict'

const conditionsFixtures = new URLSearchParams(location.search)
function mountConditions(panel) {
  let version = pendingConditions() || 'TEST-1'
  let fixture = conditionsFixtures.get('warunki')
  let interrupt = Boolean(recoveryFixture)
  let pending = false
  let confirmed = ''
  let generation = 0

  function render(view, notice = '', focus = true) {
    const turn = ++generation
    const action = (id, name, style='secondary', disabled=false) =>
      `<button type="button" class="${style}" data-action="${id}"${disabled ? ' disabled' : ''}>${name}</button>`
    const back = '<button type="button" class="secondary" data-id="back">Wróć do powitania</button>'
    const titles = {
      required: ['Warunki konta', 'Żeby przejść dalej, potwierdź aktualną wersję wymaganego dokumentu.'],
      declined: ['Krok nieukończony', 'Nie zaakceptowano wymaganych warunków. Nie możesz przejść dalej, ale możesz wrócić do dokumentu.'],
      recovery: ['Przerwana próba', 'Nie udało się potwierdzić zapisu warunków. Najpierw sprawdź status. Nie wyślemy ponownie akceptacji.'],
      unknown: ['Zapis niepotwierdzony', 'Nie wiadomo jeszcze, czy akceptacja została zapisana. Sprawdź status zamiast wysyłać ją ponownie.'],
      optional: ['Dobrowolna zgoda', 'Wymagane warunki są potwierdzone w symulacji. Ten osobny wybór nie wpływa na dostęp do podstawowych funkcji.'],
      complete: ['Warunki potwierdzone', notice + ' Nie ma już blokady z powodu warunków konta. Próbka kończy się przed ekranem głównym.']
    }
    const [title,copy] = titles[view]
    const fields = view === 'required' ? `
      <details class="document av-disclosure">
        <summary>Przeczytaj dokument · ${version}</summary>
        <p>To fikcyjny dokument do testu interfejsu. Otwarcie nie oznacza akceptacji. W tej próbce nic nie jest wysyłane ani zapisywane.</p>
      </details>
      <label class="accept av-check-label"><input class="av-check av-check--terms" type="checkbox" id="accept-conditions"><span>Akceptuję testowe warunki konta · ${version}</span></label>`
      : view === 'optional'
      ? '<p class="registration-note">Przykładowy cel: wiadomości o nowościach. Próbka nie zbiera tej zgody i nie uruchamia wysyłki.</p>'
      : ''
    const actions = {
      required: action('accept','Potwierdź warunki','primary',true) + action('decline','Nie akceptuję','access-link'),
      declined: action('return','Wróć do dokumentu','primary') + back,
      recovery: action('check','Sprawdź status','primary') + back,
      unknown: action('check','Sprawdź status','primary') + back,
      optional: action('skip','Dalej bez zgody','primary') + action('allow','Zgadzam się w symulacji'),
      complete: back
    }
    panel.innerHTML = `
      <section>
        <small>4VELO · Konto · Symulacja</small>
        <h1 class="boundary" tabindex="-1">${title}</h1>
        <p>${copy}</p>
      </section>
      <p class="registration-status" role="status" aria-atomic="true" tabindex="-1">${['required','recovery'].includes(view) ? notice : ''}</p>
      ${fields}
      ${view === 'required' ? '<p class="av-reason" id="accept-reason">Zaznacz akceptację, aby potwierdzić.</p>' : ''}
      <div class="conditions-actions">${actions[view]}</div>`
    if (focus) {
      window.scrollTo(0,0)
      const target = notice && ['required','recovery'].includes(view) ? '[role=status]' : 'h1'
      panel.querySelector(target).focus({preventScroll:true})
    }
    const box = panel.querySelector('#accept-conditions')
    const submit = panel.querySelector('[data-action=accept]')
    if (box) {
      const reason = panel.querySelector('#accept-reason')
      submit.setAttribute('aria-describedby', 'accept-reason')
      box.addEventListener('change',()=> {
        submit.disabled = !box.checked || pending
        reason.textContent = box.checked ? '' : 'Zaznacz akceptację, aby potwierdzić.'
      })
    }
    panel.onclick = async event => {
      const button = event.target.closest('button[data-action]')
      if (!button || pending) return
      const id = button.dataset.action
      if (id === 'decline') render('declined')
      else if (id === 'return') render('required')
      else if (id === 'accept' && box?.checked) {
        if (!rememberConditions(version)) {
          const status = panel.querySelector('[role=status]')
          status.textContent = 'Nie rozpoczęto próby. Ta karta nie pozwala zapisać znacznika potrzebnego do wznowienia.'
          status.focus()
          return
        }
        pending = true
        const submittedVersion = version
        box.disabled = true
        panel.querySelectorAll('[data-action]').forEach(b=> { b.disabled = true })
        const status = panel.querySelector('[role=status]')
        status.textContent = 'Sprawdzam potwierdzenie w symulacji…'
        status.dataset.state = 'loading'
        status.focus()
        if (interrupt) {
          const pause = document.createElement('button')
          pause.type = 'button'
          pause.className = 'secondary'
          pause.dataset.id = 'back'
          pause.textContent = 'Wróć później'
          panel.querySelector('.conditions-actions').append(pause)
          return // Remains pending in the interruption fixture until status is checked.
        }
        await new Promise(resolve=>setTimeout(resolve,300))
        if (turn !== generation || !panel.isConnected) return
        pending = false
        if (fixture === 'zmiana') {
          fixture = null
          clearPendingConditions()
          version = 'TEST-2'
          render('required','Wersja zmieniła się na TEST-2. Przeczytaj aktualny dokument i zdecyduj jeszcze raz.')
        } else if (fixture === 'nieznany') {
          fixture = null
          render('unknown')
        } else {
          clearPendingConditions()
          confirmed = submittedVersion
          render('optional')
        }
      } else if (id === 'check') {
        const token = pendingConditions()
        if (!token) {
          render('recovery','Brak znacznika. Nie można potwierdzić wyniku.')
          return
        }
        const result = view === 'unknown' && !recoveryFixture
          ? { version, outcome: 'confirmed' } : readSimulatedConditions(token)
        if (result.outcome === 'different') {
          clearPendingConditions()
          version = result.version
          interrupt = false
          render('required','Aktualna wersja to TEST-2. Przeczytaj dokument i zdecyduj ponownie.')
        } else if (result.outcome === 'confirmed' && result.version === token && result.version === version) {
          clearPendingConditions()
          confirmed = version
          render('optional')
        } else {
          render('recovery','Nadal nie ma potwierdzenia. Niczego nie wysłano ponownie.')
        }
      } else if (confirmed === version && (id === 'skip' || id === 'allow')) {
        render('complete', id === 'skip' ? 'Pominięto dobrowolną zgodę.' : 'Wybrano przykładową zgodę w symulacji.')
      }
    }
  }

  render(pendingConditions() ? 'recovery' : 'required','',false)
}
