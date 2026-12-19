// Rama telefonu dla makiet "przed" i "po" (orientacyjny wyglad Androida).
function telefon({dark,kbd,focus,sys}){
 const root=document.documentElement,set=(k,v)=>root.style.setProperty(k,v)
 set('--c',dark?'#e8e8e8':'#3a3a3a');set('--b',dark?'transparent':'var(--av-bg-bottom,#f8faf0)');set('--t',dark?'transparent':'var(--av-bg-top,#f8faf0)')
 if(/^ladowanie/.test(root.dataset.e||''))set('--b','transparent')
 const add=(c,h)=>{const d=document.createElement('div');d.className='tf '+c;d.setAttribute('aria-hidden','true');d.innerHTML=h;document.body.append(d)}
 add('tf-st','<span>9:41</span><span>LTE 84%</span>')
 if(kbd){
  if(dark)set('--b','#222d33')
  root.dataset.kbd=1
  const r=(s,a='',b='')=>'<div>'+a+[...s].map(x=>'<span>'+x+'</span>').join('')+b+'</div>'
  add('tf-k',r('1234567890')+r('qwertyuiop')+r('asdfghjkl')+r('zxcvbnm','<span class="w">⇧</span>','<span class="w">⌫</span>')+'<div><span class="w">?123</span><span>,</span><span class="sp">polski</span><span>.</span><span class="w">Dalej</span></div>')
  const f=document.getElementById(focus)
  if(f)document.fonts.ready.then(()=>{f.focus({preventScroll:true});f.style.outline='3px solid var(--av-focus,#4E7A3A)';f.style.outlineOffset='2px'
   const free=innerHeight-268-48,b=f.getBoundingClientRect();if(b.bottom+84>free)scrollTo(0,b.bottom+84-free)})
 }
 if(sys=='powiadomienia')add('tf-s','<div class="tf-d"><b>Zezwolić aplikacji 4VELO na wysyłanie Ci powiadomień?</b><u>Zezwól</u><u>Nie zezwalaj</u></div>')
 if(sys=='lokalizacja')add('tf-s','<div class="tf-d"><b>Zezwolić aplikacji 4VELO na dostęp do lokalizacji tego urządzenia?</b><em><span>Dokładna</span><span>Przybliżona</span></em><u>Podczas używania aplikacji</u><u>Tylko tym razem</u><u>Nie zezwalaj</u></div>')
 if(sys=='tlo')add('tf-set','<h2>Dostęp aplikacji 4VELO do lokalizacji</h2><p>Zawsze zezwalaj</p><p class="on">Zezwalaj tylko podczas używania aplikacji</p><p>Zawsze pytaj</p><p>Nie zezwalaj</p>')
 add('tf-nav','<i></i><i></i><i></i>')
}
