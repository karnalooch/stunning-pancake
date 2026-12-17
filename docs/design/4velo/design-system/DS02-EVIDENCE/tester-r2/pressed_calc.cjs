const f=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4};const L=c=>.2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2]);
const cr=(a,b)=>{const x=L(a),y=L(b);return +((Math.max(x,y)+.05)/(Math.min(x,y)+.05)).toFixed(2)};
const h=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16));const br=c=>c.map(v=>Math.round(v*.91));const hx=c=>'#'+c.map(v=>v.toString(16).padStart(2,'0')).join('');
const bgs={'#22272c (top)':h('#22272c'),'#14181b (bottom)':h('#14181b'),'#15191c (measured at buttons)':h('#15191c')};
const sets={Pauza_Wznow:{edge:'#857459',face:'#6a4f37',ink:'#fff5e6'},Zakoncz:{edge:'#986953',face:'#653224',ink:'#ffe0cc'}};
const res={};
for(const [n,s] of Object.entries(sets))for(const [bn,bg] of Object.entries(bgs)){
 const e=h(s.edge),fc=h(s.face),i=h(s.ink);
 console.log(n,'bg',bn,'| IDLE edge/bg',cr(e,bg),'face/bg',cr(fc,bg),'text/face',cr(i,fc),'| PRESSED(.91) edge/bg',cr(br(e),bg),hx(br(e)),'face/bg',cr(br(fc),bg),hx(br(fc)),'text/face',cr(br(i),br(fc)),hx(br(i)),'edge/face',cr(br(e),br(fc)))}
