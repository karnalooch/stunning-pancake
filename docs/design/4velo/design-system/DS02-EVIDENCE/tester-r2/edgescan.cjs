const {chromium}=require('./node/node_modules/playwright-core');const http=require('http'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'src/docs/design/prototypes');const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.png':'image/png','.ttf':'font/ttf'};
const srv=http.createServer((q,r)=>{let p=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(fs.existsSync(p)&&fs.statSync(p).isDirectory())p=path.join(p,'index.html');if(!fs.existsSync(p)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':mime[path.extname(p)]||'x/y'});fs.createReadStream(p).pipe(r)});
const f=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4};const L=c=>.2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2]);const cr=(a,b)=>{const x=L(a),y=L(b);return +((Math.max(x,y)+.05)/(Math.min(x,y)+.05)).toFixed(2)};
(async()=>{await new Promise(r=>srv.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${srv.address().port}`;
const br=await chromium.launch({executablePath:process.env.CHROMIUM});const ctx=await br.newContext({viewport:{width:390,height:844},deviceScaleFactor:1});const page=await ctx.newPage();
await page.goto(`${base}/e5-10/ride-flow/?sesja=wazna&osoba=wraca&tryb=noc`);await page.getByRole('button',{name:'Mam już konto'}).click();await page.getByRole('button',{name:'Przejdź do Dzisiaj'}).click();await page.getByRole('button',{name:'Rozpocznij jazdę'}).click();await page.getByRole('button',{name:'Rozpocznij zapis'}).click();await page.getByText('Zapis trwa',{exact:true}).waitFor();
const res=[];
for(const name of ['Pauza','Zakończ']){const el=page.getByRole('button',{name,exact:true});const b=await el.boundingBox();
 for(const state of ['idle','pressed']){ if(state==='pressed'){await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.waitForTimeout(150)}else{await page.mouse.move(0,0)}
  const y=Math.round(b.y+b.height/2);const buf=await page.screenshot({clip:{x:Math.floor(b.x)-8,y,width:16,height:1}});
  const p2=await ctx.newPage();const row=await p2.evaluate(async b64=>{const i=new Image();i.src='data:image/png;base64,'+b64;await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=1;const g=c.getContext('2d');g.drawImage(i,0,0);const d=g.getImageData(0,0,i.width,1).data;const o=[];for(let x=0;x<i.width;x++)o.push([d[x*4],d[x*4+1],d[x*4+2]]);return o},buf.toString('base64'));await p2.close();
  if(state==='pressed'){await page.mouse.move(0,0);await page.mouse.up()}
  const bg=row[0];const edgePx=row.slice(4,12).reduce((a,c)=>Math.abs(L(c)-L(bg))>Math.abs(L(a)-L(bg))&&false?c:a,row[8]);
  res.push({name,state,rowHex:row.map(c=>'#'+c.map(v=>v.toString(16).padStart(2,'0')).join('')).join(' '),bg,bx:b.x,by:b.y});}
}
for(const r of res)console.log(r.name,r.state,'bx',r.bx.toFixed(2),'y',r.by.toFixed(0),r.rowHex);
fs.writeFileSync(path.join(__dirname,'out/edge-rowscan.json'),JSON.stringify(res,null,1));await br.close();srv.close()})();
