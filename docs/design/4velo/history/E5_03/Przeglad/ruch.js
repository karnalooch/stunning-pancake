let frame=0,liveFrame=0,observer
function stopMotion(){
 observer?.disconnect()
 cancelAnimationFrame(frame);cancelAnimationFrame(liveFrame)
}
function animate(box,id,on){
 stopMotion();const demo=box.id==="fx";function schedule(){if(demo)liveFrame=requestAnimationFrame(tick);else frame=requestAnimationFrame(tick)}
 if(!on)return
 const size={C44:[262,60],C43:[454,302],C45:[55,55],C28:[156,44]}
 const [w,h]=size[id]||(id.startsWith('V')?[454,454*box.clientHeight/box.clientWidth]:[436,172])
 const d=h-964
 let svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 svg.setAttribute('viewBox','0 0 '+w+' '+h);svg.setAttribute('aria-hidden','true');box.append(svg)

 let forest
 if(['V01','V02','C43','C14','C15','C16'].includes(id)){
 const layer=document.createElement('canvas')
 layer.width=w;layer.height=h
 layer.setAttribute('aria-hidden','true')
 layer.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;image-rendering:pixelated'
 box.append(layer);forest=layer.getContext('2d')
 }
 const night=id==='C28'||/^V1/.test(id)
 let seed=performance.now(),last=-1,elapsed=0
 const mod=(x,m)=>((x%m)+m)%m,fade=x=>Math.sin(Math.PI*x)**2
 function draw(t){

 forest?.clearRect(0,0,w,h)
 let s=''
 function px(x,y,a,b,c,o=1){s+='<rect x="'+Math.round(x)+'" y="'+Math.round(y)+'" width="'+a+'" height="'+b+'" fill="'+c+'" opacity="'+o+'"/>'}
 function glint(x,y,time,len=3.8,scale=1){
 let p=mod(time,len)/len
 if(p>.42)return
 const a=fade(p/.42),k=scale*Math.round(a*5)
 px(x-k,y,2*k+scale,scale,'#fff6bd',a);px(x,y-k,scale,2*k+scale,'#fffdf4',a);px(x-scale,y-scale,scale*3,scale*3,'#ffffff',a*.8)
 }
 function birds(x,y,time,span){
 const p=mod(time,8)/8
 for(let j=0;j<3;j++){
 const u=mod(time+j*.69,4)
 // Dwa krótkie uderzenia skrzydeł, potem szybowanie.
 const lift=u<1.2?Math.sin(u*Math.PI/1.2)**2*Math.sin(u*Math.PI*4/1.2):0
 const a=x+span*p-[0,21,37][j],b=y-8*Math.sin(p*Math.PI)+[0,9,3][j]+1.7*Math.sin(p*4*Math.PI+j)
 const size=[1,.79,.64][j]*(span<100?.78:1)
 const top=-3.3-3.1*lift
 s+='<g transform="translate('+a+' '+b+') rotate('+(-6+6*Math.sin(p*6.28+j))+') scale('+size+')" opacity="'+(.94*Math.min(1,fade(p)*4))+'">'
 for(const side of [-1,1]){
 const tip=top+side*.6
 s+='<path transform="scale('+side+' 1)" fill="#223f53" d="M-.4 0 Q3 '+(top-2.2)+' 10 '+tip+' Q4 '+(top-.2)+' .45 1.4 L-.4 1Z"/>'
 }
 s+='</g>'
 }}
 function ripple(x,y,time,r){
 let phase=mod(time,4)/4
 s+='<circle cx="'+x+'" cy="'+y+'" r="'+(12+phase*r)+'" fill="none" stroke="#286e96" stroke-width="1.8" opacity="'+(.44*fade(phase))+'"/>'
 }
 function water(x,y,time){
 for(let j=0;j<9;j++){
 const p=mod(time*3/8+j*.38,1)
 px(x+Math.sin(j*3.8)*9+8*p,y+j*3,3+Math.round(9*fade(p)),1.6,'#ddffff',fade(p)*.98)
 }}
 function crest(x,y){
 let p=mod(t+.25,8)/2
 if(p>=1)return
 s+='<path d="M'+(x+162)+' '+(y+34)+'l20 -17 6 3 19 -19 20 17 7 -3 28 19" fill="none" stroke="#ffe0a2" stroke-width="1.8" pathLength="100" stroke-dasharray="17 120" stroke-dashoffset="'+(17-p*117)+'" opacity="'+fade(p)+'"/>'
 }
 function cloud(x,y,dist,offset,scale=1){
 const q=mod(t+offset,8)/8
 const alpha=.86*Math.min(1,fade(q)*3)
 s+='<g transform="translate('+Math.round(x+dist*q)+' '+y+') scale('+scale+')" opacity="'+alpha+'" shape-rendering="crispEdges">'
 s+='<path fill="#92bbd7" opacity=".8" d="M1 0h8v-3h14v-5h14v-2h10v5h9v4h12v3H47v2H27V2H1Z"/>'
 s+='<path fill="#fff9ed" d="M0 0v-2h8v-3h6v-3h10v-4h5v-4h11v3h5v4h8v5h8v2h9v2H50v-2H38v2H20v-1H9v1Z"/>'
 s+='<path fill="#dbeaf3" d="M13 -2v-2h10v-2h6v-4h9v3h-5v4h-9v2H13ZM43 -4h8v2h-8Z"/><path fill="#fffdf4" d="M-9 4H8v2H-9ZM56 5h21v2H56ZM20 -11h5v2h-5Z"/></g>'
 }
 // Dwie trasy między mgłą a linią lasu. Współrzędne w układzie ilustracji C43.
 function sailboat(x,y,from,to,level,size,offset,accent){
 const phase=mod(t+offset,16)/16
 const alpha=Math.min(1,phase*9,(1-phase)*9)
 const bob=Math.sin((t+offset)*Math.PI*.75)
 const X=x+from+(to-from)*phase,Y=y+level+.32*bob-phase
 s+='<g data-sail="1" opacity="'+(alpha*(size<1?.85:1))+'" transform="translate('+X+' '+Y+') scale('+size+')">'
 // Niewielki kilwater i odbicie masztu
 for(let k=0;k<3;k++){
 const u=mod(t/2+offset/16+k/3,1)
 px(-6-u*7,1+k*.7,6-u*3,.85,'#fffdee',.72*(1-u))
 }
 px(-4,2,9,1,'#1b7698',.53)
 px(-3+bob,3,5,1,'#fffae7',.65)
 px(-1-bob,5,3,.8,accent,.48)
 s+='<g transform="rotate('+(1.6*bob)+')" shape-rendering="geometricPrecision">'
 s+='<path d="M-7 -1.5H8L5 1H-5Z" fill="#133f56"/><path d="M-6 -2H7L5 -1H-5Z" fill="#f3bd72"/>'
 s+='<path d="M-.7 -2V-15" stroke="#304758" stroke-width=".92"/><path d="M-1 -15L-5 -14L-1 -13Z" fill="#ce5526"/>'
 s+='<path d="M-1.4 -13L-1.4 -3H-6Q-5 -7 -1.4 -13" fill="#fff9df" stroke="#688c99" stroke-width=".45"/>'
 s+='<path d="M0 -12L6 -3H0Z" fill="'+accent+'"/><path d="M0 -8L2.65 -8L3.8 -6H0Z" fill="#fff6da"/>'
 s+='</g></g>'
 }
 function lake(x,y){
 for(let j=0;j<13;j++){
 const u=mod(t/8*(3+j%3)+j*.618,1)
 const a=x+Math.sin(j*23)*16+6*u,b=y+(j*7%16)
 const width=2+Math.round(6*fade(u))
 px(a,b+2,width*.7,1,'#319fbc',.48*fade(u))
 px(a,b,width,j%4?1:2,j%3?'#fff9cc':'#dcffff',.62*fade(u))
 }
 sailboat(x,y,-7,30,4,.68,6,'#21668b')
 sailboat(x,y,-22,13,16,1,2.5,'#de6728')
 }
 // Podmuch przechodzi przez stok. Niższe gałęzie mają krótszy skok.
 function pine(x,y,height,delay,alpha=1){
 const c=forest
 function pixel(x,y,w,h,color){
 c.fillStyle=color;c.fillRect(x,y,w,h)
 }
 const phase=t*Math.PI/4-delay
 const wind=.8*Math.sin(phase)+.2*Math.sin(phase*2+.4)
 const scale=height/45
 c.save();c.globalAlpha=alpha*.57;c.translate(x,y);c.scale(scale,scale)
 const offset=r=>1.25*wind*r*r*r
 for(let j=0;j<9;j++){
 const r=j/8,dx=offset(r),dy=-r*39
 const len=9.8-r*7
 const sway=Math.sin(phase*2-j*.18)
 pixel(dx-1,dy-5,2.1,7,j>6?'#657d30':'#274c37')
 for(const side of [-1,1]){
 const l=len*(1+.21*Math.sin(j*23+side+delay*9))
 const dip=2.7+side*.24
 const angle=side*r*(wind*1.7+.6*sway)
 c.save();c.translate(dx,dy);c.scale(side,1);c.rotate(angle*Math.PI/180)
 const shadow=side<0?'#315a2b':'#163f35',light=side<0?'#b4b939':'#52802b'
 for(let q=0;q<5;q++){
 const a=q/4,X=a*l,Y=a*dip-2.5
 pixel(X,Y,l/4+1,4-a*1.5,shadow)
 pixel(X,Y-1.6+(q%2),l/4+1,2.5,side<0?'#6c942b':'#31622c')
 if(q%2===0)pixel(X,Y-2,1.8,1.7,light)
 }
 c.restore()
 }
 }
 c.restore()
 }
 function hero(x,y){
 cloud(x+192,y+46,92,5,.88);cloud(x+328,y+31,78,1,.65)
 birds(x+276,y+24,t+2,160)
 pine(x+430,y+62,51,.1,.76)
 pine(x+410,y+82,49,.24,.98)
 pine(x+395,y+84,27,.48,.96)
 pine(x+290,y+157,35,1.05,.65)
 pine(x+270,y+168,29,1.28,.57)
 pine(x+255,y+173,22,1.46,.51)
 lake(x+222,y+150)
 }
 function badge(x,y){glint(x+38,y+6,t-4.1,8,1)}
 function card(i,x,y){
 if(i===13)glint(x+361,y+69,t+.45,8,1.5)
 if(i===14){water(x+218,y+77,t);glint(x+227,y+80,t+1,4,1);cloud(x+239,y+25,44,2,.48);pine(x+403,y+41,35,.1);pine(x+393,y+44,27,.29);pine(x+248,y+93,21,1.27)}
 if(i===15){birds(x+265,y+25,t+1,55);pine(x+236,y+148,40,.44);pine(x+218,y+157,32,.61);pine(x+198,y+157,25,.75);pine(x+278,y+94,33,.19);water(x+221,y+92,t+2)}
 if(i===16){pine(x+357,y+154,34,.3);pine(x+339,y+155,25,.6);cloud(x+331,y+24,47,4,.63);glint(x+322,y+14,t-2.2,8,1.5);glint(x+272,y+51,t-2.95,8,1)}
 }
 if(night){
 const x=id==='C28'?25:301,y=id==='C28'?22:103
 s+='<circle cx="'+x+'" cy="'+y+'" r="7" fill="#283419" opacity="'+(.43*fade(t/4))+'"/>'
 }else if(id==='V01'){
 crest(26,86+d*.31);hero(0,140+d*.31);badge(380,69+d*.31)
 let p=mod(t-2.4,8)/1.9
 if(p<1)s+='<defs><clipPath id="button"><rect x="28" y="431" width="397" height="57" rx="26"/></clipPath><linearGradient id="sun"><stop stop-color="white" stop-opacity="0"/><stop offset=".5" stop-color="#fff9cd" stop-opacity=".26"/><stop offset="1" stop-color="white" stop-opacity="0"/></linearGradient></defs><g transform="translate(0 '+(d*.31)+')" clip-path="url(#button)"><path transform="translate('+(-110+610*p)+' 0)" d="M40 430 H134 L96 489 H0Z" fill="url(#sun)"/></g>'
 }else if(id==='V02'){for(let i=0;i<4;i++)card(i+13,9,177+i*169+d*(.41+i*.13))}
 else if(id==='V03')ripple(250,291+d*.45,t,24)
 else if(id==='C43')hero(0,0)
 else if(id==='C44')crest(0,0)
 else if(id==='C45')badge(0,0)
 else card(+id.slice(1),0,0)
 svg.innerHTML=demo?s.replaceAll("button","buttonLive").replaceAll("sun","sunLive"):s
 }
 function tick(now){if(!box.isConnected)return;let t=(now-seed)/1000;if(t-last>=1/24){draw(t);last=t}schedule()}
 draw(0)
 const currentObserver=observer=new IntersectionObserver(([entry])=>{
   if(observer!==currentObserver||entry.target!==box||!box.isConnected)return
   if(entry.isIntersecting){
    seed=performance.now()-elapsed;last=-1;schedule()
   }else{
    elapsed=1000*Math.max(last,0)
    cancelAnimationFrame(demo?liveFrame:frame)
   }
 })
 observer.observe(box)
}
