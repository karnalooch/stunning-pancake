'use strict'

const activityFixture = new URLSearchParams(location.search).get('przyklad')
const examples = {
  FIT: { name:'Jazda z pliku FIT', state:'received', origin:'FIT' },
  GPX: { name:'Jazda z pliku GPX', state:'received', origin:'GPX' },
  manual: { name:'Wpis ręczny', state:'entered', origin:'Wpis ręczny · L0' }
}
const activityRecords = new Map()
if (returningExample) activityRecords.set('archive',{name:'Wcześniejsza jazda testowa',state:'processed',origin:'Zapis GPS (przykład)'})
const existing = activityFixture === 'duplikat'
if (existing) activityRecords.set('FIT',{ ...examples.FIT,state:'processed' })
function mountActivity(panel) {
  let source='FIT'
  let selected='FIT'
  let view='history'
  let notice=''
  function action(id, label, style='tile', extra='') {
    return `<button type="button" class="${style}" data-action="${id}" ${extra}>${label}</button>`
  }
  function status(record) {
    return record.state === 'received' ? 'Przyjęto · oczekuje na przetworzenie'
      : record.state === 'processed' ? 'Przetworzono · bez decyzji o kwalifikacji'
      : 'Dodano ręcznie · L0'
  }
  function render(focus=true) {
    const data=activityRecords.get(selected)
    const titles = { history:'Aktywności', choose:'Dodaj aktywność', file:'Import FIT / GPX', manual:'Wpis ręczny', duplicate:'Ta aktywność już istnieje', detail:data?.name }
    let body=''
    let actions=''
    if (view === 'history') {
      body = [...activityRecords].map(([key,row])=>`<div class="tile" data-entry="${key}">${action('open-'+key,row.name,'item')}<span>${status(row)}</span></div>`).join('')
      if (ride.record) body += '<div class="tile" data-entry="ride">'+action('ride','Jazda testowa','item')+'<span>'+rideLabel()+'</span></div>'
      if (!body) body = '<div class="tile">Brak aktywności w tej próbce.</div>'
      actions=action('choose','Dodaj aktywność','primary') + action('home','Wróć do Dzisiaj','secondary')
    } else if (view === 'choose') {
      body='<p class="lead">Wybierz, skąd pochodzą dane.</p>'
      actions=action('file','Importuj plik FIT lub GPX','primary') + action('manual','Dodaj wpis ręcznie','secondary') + action('history','Wróć do historii','access-link')
    } else if (view === 'file') {
      body=`<p class="lead">Tryb testowy. Nie wybieramy ani nie odczytujemy prawdziwego pliku.</p><label for="activity-source" class="field">Format przykładu</label><select class="av-field av-field--select" id="activity-source"><option${source==='FIT'?' selected':''}>FIT</option><option${source==='GPX'?' selected':''}>GPX</option></select><label class="check av-check-label"><input class="av-check av-check--activity" type="checkbox" id="file-rights">Mam prawo dodać ten plik do konta (symulacja).</label>`
      actions=action('send','Sprawdź import','primary') + action('choose','Wróć do wyboru źródła','secondary')
    } else if (view === 'duplicate') {
      body='<p class="lead">Nie dodano drugiej pozycji. Otwórz istniejący wpis.</p>'
      actions=action('open-'+selected,'Pokaż istniejącą aktywność','primary') + action('history','Wróć do historii','secondary')
    } else if (view === 'manual') {
      body='<p class="lead">Dodajesz przykładowy wpis ręczny, nie zapis trasy. W tej próbce nie ustalamy pól produkcyjnego formularza.</p><div class="tile"><strong>Pochodzenie: wpis ręczny · L0</strong><span>Brak śladu GPS. Brak danych o tętnie. Wpis nie zastępuje wymaganego dowodu indoor.</span></div>'
      actions=action('save','Dodaj przykładowy wpis','primary') + action('choose','Wróć do wyboru źródła','secondary')
    } else if (view === 'detail' && data) {
      body='<div class="tile" data-entry="'+selected+'"><strong>'+status(data)+'</strong><span>Pochodzenie: '+data.origin+'</span><span>Tętno: brak danych</span></div><p class="lead">Przyjęcie i przetworzenie nie są wynikiem kwalifikacji.</p>'
      actions=(data.state==='received'?action('status','Sprawdź przetworzenie','primary'):'')+action('history','Wróć do historii','secondary')
    }
    const header='<header><img class="logo" src="../assets/logo.png" alt="4VELO"><span class="demo">Próbka</span></header>'
    panel.innerHTML=header+`<section class="activity-page"><h1 tabindex="-1">${titles[view]}</h1>${body}<div role="status" tabindex="-1"${notice?' class="notice"':''}>${notice}</div><div class="activity-stack">${actions}</div></section>`
    if (focus) { window.scrollTo(0,0); panel.querySelector(notice?'[role=status]':'h1').focus({preventScroll:true}) }
  }
  panel.onclick=event=>{
    const id=event.target.closest('button[data-action]')?.dataset.action
    if (!id) return
    notice=''
    if (id==='send' && view==='file') {
      source=panel.querySelector('#activity-source').value
      if (!panel.querySelector('#file-rights').checked) {
        const status=panel.querySelector('[role=status]')
        status.className='notice'
        status.textContent='Próba nie została wysłana. Potwierdź prawo do dodania przykładowego pliku.'
        status.focus()
        return
      }
      if (activityFixture==='format') {
        const status=panel.querySelector('[role=status]')
        status.className='notice'
        status.textContent='Nie rozpoznano formatu w tym scenariuszu. Nie dodano pozycji.'
        status.focus()
        return
      }
      selected=source
      if (activityRecords.has(source)) view='duplicate'
      else { activityRecords.set(source,{...examples[source]}); view='detail' }
    } else if (id==='save' && view==='manual') {
      selected='manual'
      if (!activityRecords.has(selected)) activityRecords.set(selected,{...examples.manual})
      view='detail'
    } else if (id==='status' && view==='detail') {
      const row=activityRecords.get(selected)
      if (row?.state==='received') row.state='processed'
    } else if (id.startsWith('open-') && activityRecords.has(id.slice(5))) {
      selected=id.slice(5); view='detail'
    } else if (id==='ride' && ride.record) {
      mountRide(panel,'detail')
      panel.querySelector('h1')?.focus()
      return
    } else if (id==='home') {
      draw('today')
      return
    } else if (['history','choose','file','manual'].includes(id)) view=id
    render()
  }
  panel.onkeydown=event=>{
    if(event.key!=='Escape') return
    event.stopPropagation()
    if(view==='history') draw('today')
    else { view=['file','manual'].includes(view)?'choose':'history'; notice=''; render() }
  }
  render(false)
}
