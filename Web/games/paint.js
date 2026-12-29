// 像素画板：16 / 24 / 32 格，画好的可以存进画廊（最多 12 张），也能导出放大的 PNG。
;(()=>{
"use strict"
const SIZES=[16,24,32],MAXG=12,MAXUNDO=100
// 调色板：0 透明；1–10 取自主题的浅色配色；11–18 是另加的颜色。全部固定不变，
// 这样同一幅画在深色模式下看、导出，颜色都和画的时候一样。
const THEME=['ink','mid','line','soft','panel','red','yellow','green','blue','hi']
const THEME_HEX={ink:'#3d3428',mid:'#6e6049',line:'#b8a988',soft:'#e9dfc3',panel:'#faf4e4',red:'#b5563c',yellow:'#d4a13f',green:'#5f7f4c',blue:'#4a6685',hi:'#f0d894'}
const FIXED=['#ffffff','#202020','#e8833a','#ec9bb4','#7d5a9c','#5bb8c9','#9bc94f','#8a5a3b']
const NCOL=1+THEME.length+FIXED.length
const CNAME=['透明','墨色','灰褐','茶色','浅米','纸色','红','黄','绿','蓝','淡黄','白','黑','橙','粉','紫','青','草绿','棕']
const enc=v=>v.toString(36),dec=c=>parseInt(c,36)
const TOOLS=[['pen','画笔','B'],['eraser','橡皮','E'],['fill','填充','G'],['picker','吸管','I'],['line','直线','L'],['rect','矩形','R']]
const TNAME=Object.fromEntries(TOOLS.map(t=>[t[0],t[1]]))
const TI={
 pen:['............','.........##.','........#rr#','.......#yy#.','......#yy#..','.....#yy#...','....#yy#....','...#yy#.....','..#mm#......','..#m#.......','..##........','............'],
 eraser:['............','............','............','.##########.','.#rrrr#www#.','.#rrrr#www#.','.#rrrr#www#.','.##########.','............','............','............','............'],
 fill:['............','....##......','...#ww#.....','..#wwww#....','.#wwwwww#...','#wwwwwww#b..','.#wwwww#.bb.','..#www#..bb.','...#w#...b..','....#.......','............','............'],
 picker:['............','.........##.','........####','.......####.','......#w##..','.....#ww#...','....#bw#....','...#bb#.....','..#bb#......','.#b#........','.#..........','............'],
 line:['............','.........##.','.........##.','........#...','.......#....','......#.....','.....#......','....#.......','...#........','.##.........','.##.........','............'],
 rect:['............','............','.##########.','.#........#.','.#........#.','.#........#.','.#........#.','.#........#.','.#........#.','.##########.','............','............'],
 mirror:['.....rr.....','............','..#..rr..#..','.##..rr..##.','###......###','###..rr..###','.##..rr..##.','..#......#..','.....rr.....','............','.....rr.....','............'],
 grid:['............','.##########.','.#..#..#..#.','.#..#..#..#.','.##########.','.#..#..#..#.','.#..#..#..#.','.##########.','.#..#..#..#.','.#..#..#..#.','.##########.','............']
}
const X_ICON=['............','............','............','..##....##..','...##..##...','....####....','....####....','...##..##...','..##....##..','............','............','............']

// ---------- 三张自带的画（16×16，字母对应调色板） ----------
const ART=k=>{const m={'.':0,'#':1,d:2,m:3,s:4,w:5,r:6,y:7,g:8,b:9,h:10,W:11,K:12,o:13,p:14,v:15,c:16,l:17,n:18};return k.join('').split('').map(ch=>enc(m[ch]||0)).join('')}
const STARTERS=[
 {name:'小鱼',rows:[
  '................',
  '...........c....',
  '..........c.c...',
  '...........c....',
  '.....#####......',
  '...##bbbbb##..##',
  '..#bbbbbbbbb##b#',
  '.#bWbbcbbcbbbbb#',
  '.#bKbbcbbcbbbb#.',
  '.#bbbbcbbcbbbbb#',
  '..#bbbbbbbbb##b#',
  '...##bbbbb##..##',
  '.....#####......',
  '................',
  '..l.......l.....',
  '..l..l....l..l..']},
 {name:'小猫',rows:[
  '................',
  '.##..........##.',
  '.#o#........#o#.',
  '.#pp#......#pp#.',
  '.#ooo######ooo#.',
  '#oooooooooooooo#',
  '#oooooooooooooo#',
  '#ooKKooooooKKoo#',
  '#ooKKooooooKKoo#',
  '#ooooooppoooooo#',
  '#ooooWWWWWWoooo#',
  '.#ooWWW##WWWoo#.',
  '..#ooWWWWWWoo#..',
  '...##########...',
  '................',
  '................']},
 {name:'一杯茶',rows:[
  '................',
  '.....m...m......',
  '......m...m.....',
  '.....m...m......',
  '................',
  '..###########...',
  '..#nnnnnnnnn#...',
  '..#WWWWWWWWW####',
  '..#WWWWWWWWW#..#',
  '..#WWWgWWWWW#..#',
  '..#WWggWWWWW####',
  '...#WWWWWWW#....',
  '.#############..',
  '..#mmmmmmmmm#...',
  '...#########....',
  '................']}
]

// ---------- 存档 ----------
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{}
const okPx=(s,n)=>typeof s==='string'&&s.length===n*n&&[...s].every(c=>{const v=dec(c);return v>=0&&v<NCOL})
function loadCur(){
 const d=obj(RestAnytime.store.get('paint',null))
 const size=SIZES.includes(d.size)?d.size:16
 return{
  size,px:okPx(d.px,size)?d.px:'0'.repeat(size*size),
  tool:TNAME[d.tool]?d.tool:'pen',color:Number.isInteger(d.color)&&d.color>=0&&d.color<NCOL?d.color:1,
  mirror:d.mirror===true,grid:d.grid!==false,cur:typeof d.cur==='string'?d.cur:null
 }
}
function loadGallery(){
 const g=RestAnytime.store.get('paint.gallery',null)
 if(!Array.isArray(g))return STARTERS.map((s,i)=>({id:'s'+i,size:16,px:ART(s.rows)}))
 return g.map(obj).filter(x=>typeof x.id==='string'&&SIZES.includes(x.size)&&okPx(x.px,x.size)).slice(0,MAXG)
  .map(x=>({id:x.id,size:x.size,px:x.px}))
}

function mount(root,api){
 const t=api.t
 const cur=loadCur()
 let gallery=loadGallery()
 let N=cur.size,px=Uint8Array.from(cur.px,dec)
 let tool=cur.tool,color=cur.color,mirror=cur.mirror,grid=cur.grid,openId=gallery.some(g=>g.id===cur.cur)?cur.cur:null
 let prevTool=tool==='picker'?'pen':tool
 let undo=[],redo=[],cell=20,wide=false,hover=-1,stroke=null,confirmDel=null,delTimer=0,confirmNew=false,newTimer=0
 let cols=[]
 const dpr=()=>Math.max(1,Math.round(window.devicePixelRatio||1))

 const el=document.createElement('div')
 el.className='pt'
 el.innerHTML=
  '<div class="pt-top"><div class="seg pt-size" role="tablist" aria-label="'+t('画布大小')+'">'+
   SIZES.map(s=>'<button role="tab" data-size="'+s+'">'+s+'×'+s+'</button>').join('')+'</div>'+
   '<div class="pt-hist"><button class="btn pt-undo" title="'+t('撤销（Ctrl+Z）')+'">'+t('撤销')+'</button><button class="btn pt-redo" title="'+t('重做（Ctrl+Shift+Z）')+'">'+t('重做')+'</button></div></div>'+
  '<div class="pt-tools">'+TOOLS.map(([k,n,key])=>'<button class="pt-tool" data-tool="'+k+'" title="'+t('{name}（{key}）',{name:t(n),key})+'" aria-label="'+t(n)+'">'+api.icon(TI[k],24)+'<span>'+t(n)+'</span></button>').join('')+
   '<button class="pt-tool pt-mirror" aria-pressed="false" title="'+t('左右镜像（M）')+'" aria-label="'+t('左右镜像')+'">'+api.icon(TI.mirror,24)+'<span>'+t('镜像')+'</span></button>'+
   '<button class="pt-tool pt-grid" aria-pressed="false" title="'+t('网格线')+'" aria-label="'+t('网格线')+'">'+api.icon(TI.grid,24)+'<span>'+t('网格')+'</span></button></div>'+
  '<div class="pt-boardwrap"><canvas class="pt-cv" aria-label="'+t('画布')+'"></canvas></div>'+
  '<div class="pt-side">'+
   '<div class="pt-pal" role="listbox" aria-label="'+t('颜色')+'">'+Array.from({length:NCOL},(_,i)=>'<button class="pt-sw" data-c="'+i+'" title="'+t(CNAME[i])+'" aria-label="'+t(CNAME[i])+'">'+(i?'':api.icon(['wmwm','mwmw','wmwm','mwmw'],24))+'</button>').join('')+'</div>'+
   '<div class="pt-acts"><button class="btn pt-new">'+t('新建')+'</button><button class="btn primary pt-save">'+t('保存')+'</button>'+
    '<a class="btn pt-exp" data-k="8" download>'+t('导出 ×{k}',{k:8})+'</a><a class="btn pt-exp" data-k="16" download>'+t('导出 ×{k}',{k:16})+'</a></div>'+
   '<div class="pt-galhead"><span class="g-label">'+t('画廊')+'</span><span class="g-label pt-gcount"></span></div>'+
   '<div class="pt-gal"></div>'+
  '</div>'+
  '<p class="pt-help">'+t('B 画笔 · E 橡皮 · G 填充 · I 吸管 · L 直线 · R 矩形 · M 镜像 · 右键擦除')+'</p>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const cv=q('.pt-cv'),ctx=cv.getContext('2d'),galEl=q('.pt-gal')

 // ---------- 颜色 ----------
 function readCols(){
  cols=[null,...THEME.map(k=>THEME_HEX[k]),...FIXED]
 }
 const colCss=i=>i===0?null:cols[i]

 // ---------- 存档 ----------
 const pxStr=a=>Array.from(a,enc).join('')
 function saveCur(){
  api.store.set('paint',{size:N,px:pxStr(px),tool,color,mirror,grid,cur:openId})
 }
 const saveGallery=()=>api.store.set('paint.gallery',gallery)

 // ---------- 撤销 ----------
 const snap=()=>({n:N,px:px.slice(),id:openId})
 function pushUndo(s){
  undo.push(s);if(undo.length>MAXUNDO)undo.shift()
  redo=[]
 }
 function restore(s){N=s.n;px=s.px.slice();openId=s.id}
 function doUndo(){
  if(!undo.length)return
  redo.push(snap());restore(undo.pop())
  api.sfx('erase');fit();saveCur();paint()
 }
 function doRedo(){
  if(!redo.length)return
  undo.push(snap());restore(redo.pop())
  api.sfx('tap');fit();saveCur();paint()
 }

 // ---------- 画 ----------
 const mx=x=>N-1-x
 function setPx(x,y,v,arr=px){
  if(x<0||y<0||x>=N||y>=N)return
  arr[y*N+x]=v
  if(mirror)arr[y*N+mx(x)]=v
 }
 function lineCells(x0,y0,x1,y1,f){
  const dx=Math.abs(x1-x0),dy=-Math.abs(y1-y0),sx=x0<x1?1:-1,sy=y0<y1?1:-1
  let err=dx+dy
  for(;;){
   f(x0,y0)
   if(x0===x1&&y0===y1)break
   const e2=2*err
   if(e2>=dy){err+=dy;x0+=sx}
   if(e2<=dx){err+=dx;y0+=sy}
  }
 }
 function rectCells(x0,y0,x1,y1,f){
  const a=Math.min(x0,x1),b=Math.max(x0,x1),c=Math.min(y0,y1),d=Math.max(y0,y1)
  for(let x=a;x<=b;x++){f(x,c);f(x,d)}
  for(let y=c;y<=d;y++){f(a,y);f(b,y)}
 }
 function flood(x,y,v,arr=px){
  const from=arr[y*N+x]
  if(from===v)return
  const st=[y*N+x]
  while(st.length){
   const i=st.pop()
   if(arr[i]!==from)continue
   arr[i]=v
   const cx=i%N,cy=i/N|0
   if(cx>0)st.push(i-1);if(cx<N-1)st.push(i+1);if(cy>0)st.push(i-N);if(cy<N-1)st.push(i+N)
  }
 }
 function cellAt(e){
  const r=cv.getBoundingClientRect()
  const x=Math.floor((e.clientX-r.left-2)/cell),y=Math.floor((e.clientY-r.top-2)/cell)
  return x>=0&&y>=0&&x<N&&y<N?{x,y}:null
 }
 function begin(e){
  if(stroke||!e.isPrimary)return
  if(e.pointerType==='mouse'&&e.button!==0&&e.button!==2)return
  const p=cellAt(e)
  if(!p)return
  e.preventDefault()
  const erase=e.button===2
  const t=erase?'eraser':tool
  if(t==='picker'){
   color=px[p.y*N+p.x];tool=prevTool;api.sfx('tap');saveCur();paint();return
  }
  const before=snap()
  if(t==='fill'){
   flood(p.x,p.y,color)
   if(mirror)flood(mx(p.x),p.y,color)
   finishChange(before);return
  }
  try{cv.setPointerCapture(e.pointerId)}catch{}
  stroke={id:e.pointerId,t,start:p,last:p,before,base:px.slice()}
  if(t==='pen'||t==='eraser')setPx(p.x,p.y,t==='eraser'?0:color)
  else preview(p)
  render()
 }
 function move(e){
  if(!stroke){
   if(e.pointerType==='mouse'){const p=cellAt(e),h=p?p.y*N+p.x:-1;if(h!==hover){hover=h;render()}}
   return
  }
  if(e.pointerId!==stroke.id)return
  e.preventDefault()
  const p=cellAt(e)||clampCell(e)
  if(p.x===stroke.last.x&&p.y===stroke.last.y)return
  if(stroke.t==='pen'||stroke.t==='eraser'){
   const v=stroke.t==='eraser'?0:color
   lineCells(stroke.last.x,stroke.last.y,p.x,p.y,(x,y)=>setPx(x,y,v))
  }else preview(p)
  stroke.last=p
  if(e.pointerType==='mouse')hover=p.y*N+p.x
  render()
 }
 function clampCell(e){
  const r=cv.getBoundingClientRect()
  const c=v=>Math.max(0,Math.min(N-1,v))
  return{x:c(Math.floor((e.clientX-r.left-2)/cell)),y:c(Math.floor((e.clientY-r.top-2)/cell))}
 }
 function preview(p){
  px=stroke.base.slice()
  const f=(x,y)=>setPx(x,y,color)
  if(stroke.t==='line')lineCells(stroke.start.x,stroke.start.y,p.x,p.y,f)
  else rectCells(stroke.start.x,stroke.start.y,p.x,p.y,f)
 }
 function end(e){
  if(!stroke||e&&e.pointerId!==stroke.id)return
  const s=stroke
  stroke=null
  finishChange(s.before)
 }
 function finishChange(before){
  let same=before.n===N
  if(same)for(let i=0;i<px.length;i++)if(px[i]!==before.px[i]){same=false;break}
  if(!same){pushUndo(before);api.sfx('note')}
  saveCur();paint()
 }
 function setSize(n){
  if(n===N)return
  const before=snap(),old=px,o=N,off=(n-o)/2
  const out=new Uint8Array(n*n)
  // 居中放大或裁剪：16↔32 每边差 8 格，24 差 4 格
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const sx=x-off,sy=y-off
   if(sx>=0&&sy>=0&&sx<o&&sy<o)out[y*n+x]=old[sy*o+sx]
  }
  N=n;px=out
  pushUndo(before);api.sfx('tap');fit();saveCur();paint()
 }

 // ---------- 绘制 ----------
 function render(){
  if(!cols.length)readCols()
  const k=dpr(),c=cell*k,W=N*c
  if(cv.width!==W+4*k){cv.width=W+4*k;cv.height=W+4*k}
  ctx.imageSmoothingEnabled=false
  ctx.fillStyle=cols[1];ctx.fillRect(0,0,cv.width,cv.height)
  const o=2*k
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
   const v=px[y*N+x]
   ctx.fillStyle=v?cols[v]:((x+y)&1?cols[4]:cols[5])
   ctx.fillRect(o+x*c,o+y*c,c,c)
  }
  if(grid&&c>=6*k){
   ctx.fillStyle=cols[3]
   for(let i=1;i<N;i++){ctx.fillRect(o+i*c,o,k,W);ctx.fillRect(o,o+i*c,W,k)}
  }
  if(mirror){
   ctx.fillStyle=cols[6]
   for(let y=0;y<N;y+=2)ctx.fillRect(o+(N/2)*c-k,o+y*c,2*k,c)
  }
  if(hover>=0&&!stroke||stroke&&hover>=0){
   const hx=hover%N,hy=hover/N|0
   if(hx<N&&hy<N){
    ctx.fillStyle=cols[1]
    const t=Math.max(k,Math.round(c/10))
    ctx.fillRect(o+hx*c,o+hy*c,c,t);ctx.fillRect(o+hx*c,o+hy*c+c-t,c,t)
    ctx.fillRect(o+hx*c,o+hy*c,t,c);ctx.fillRect(o+hx*c+c-t,o+hy*c,t,c)
   }
  }
 }
 function drawThumb(canvas,item){
  const n=item.size,s=n===24?3:n===16?4:2,k=dpr()
  canvas.width=n*s*k;canvas.height=n*s*k
  canvas.style.width=n*s+'px';canvas.style.height=n*s+'px'
  const c=canvas.getContext('2d'),u=s*k
  for(let i=0;i<n*n;i++){
   const v=dec(item.px[i])
   if(!v)continue
   c.fillStyle=cols[v];c.fillRect((i%n)*u,(i/n|0)*u,u,u)
  }
 }
 function paintGallery(){
  galEl.innerHTML=gallery.map(g=>'<div class="pt-item'+(g.id===openId?' cur':'')+'" data-id="'+g.id+'"><button class="pt-open" aria-label="'+t('打开这张画')+'"><canvas></canvas></button>'+
   '<button class="pt-del'+(confirmDel===g.id?' warn':'')+'" aria-label="'+t('删除这张画')+'" title="'+t('删除')+'">'+(confirmDel===g.id?t('删？'):api.icon(X_ICON,12))+'</button></div>').join('')+
   (gallery.length?'':'<p class="pt-empty">'+t('还没有保存的画')+'</p>')
  galEl.querySelectorAll('.pt-item').forEach((it,i)=>drawThumb(it.querySelector('canvas'),gallery[i]))
  q('.pt-gcount').textContent=gallery.length+' / '+MAXG
 }
 function paint(){
  for(const b of el.querySelectorAll('.pt-size button'))b.setAttribute('aria-selected',String(+b.dataset.size===N))
  for(const b of el.querySelectorAll('[data-tool]')){const on=b.dataset.tool===tool;b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))}
  const mb=q('.pt-mirror'),gb=q('.pt-grid')
  mb.classList.toggle('on',mirror);mb.setAttribute('aria-pressed',String(mirror))
  gb.classList.toggle('on',grid);gb.setAttribute('aria-pressed',String(grid))
  el.querySelectorAll('.pt-sw').forEach((b,i)=>{
   b.style.setProperty('--c',colCss(i)||'transparent')
   b.classList.toggle('on',i===color)
   b.setAttribute('aria-selected',String(i===color))
  })
  q('.pt-undo').disabled=!undo.length
  q('.pt-redo').disabled=!redo.length
  const nb=q('.pt-new')
  nb.textContent=t(confirmNew?'清空？':'新建');nb.classList.toggle('warn',confirmNew)
  q('.pt-save').textContent=t(openId?'更新':'保存')
  paintGallery()
  render()
 }
 function fit(){
  const W=root.clientWidth,H=root.clientHeight
  if(!W||!H)return
  wide=W>=760&&H>=480
  el.classList.toggle('wide',wide)
  const avail=wide?Math.min(H-20-24-36-12-4,W-24-28*2-96-232-4):W-24-4
  cell=Math.max(6,Math.floor(Math.min(avail,wide?520:9999)/N))
  const bw=N*cell+4
  cv.style.width=bw+'px';cv.style.height=bw+'px'
  el.style.setProperty('--bw',bw+'px')
  el.style.setProperty('--sw',(wide?bw:Math.max(bw,Math.min(W-24,bw)))+'px')
  render()
 }

 // ---------- 画廊、导出 ----------
 function save(){
  const item={id:openId,size:N,px:pxStr(px)}
  const i=openId?gallery.findIndex(g=>g.id===openId):-1
  if(i>=0){gallery[i]=item;api.toast(t('已更新画廊里的这张'),{ms:2000,sound:false})}
  else{
   if(gallery.length>=MAXG){api.toast(t('画廊满了（12 张），先删掉一张'),{ms:3000,sound:false});api.sfx('bad');return}
   item.id='p'+Date.now().toString(36)
   openId=item.id;gallery.unshift(item)
   api.toast(t('已存进画廊'),{ms:2000,sound:false})
  }
  api.sfx('note');saveGallery();saveCur();paint()
 }
 function exportPng(a){
  const k=+a.dataset.k,c=document.createElement('canvas')
  c.width=N*k;c.height=N*k
  const g=c.getContext('2d')
  for(let i=0;i<N*N;i++){
   const v=px[i]
   if(!v)continue
   g.fillStyle=cols[v];g.fillRect((i%N)*k,(i/N|0)*k,k,k)
  }
  a.href=c.toDataURL('image/png')
  a.download=t('像素画-{n}x{n}-x{k}.png',{n:N,k})
 }

 // ---------- 事件 ----------
 cv.addEventListener('pointerdown',begin)
 cv.addEventListener('pointermove',move)
 cv.addEventListener('pointerup',end)
 cv.addEventListener('pointercancel',end)
 cv.addEventListener('lostpointercapture',end)
 cv.addEventListener('pointerleave',()=>{if(!stroke&&hover>=0){hover=-1;render()}})
 cv.addEventListener('contextmenu',e=>e.preventDefault())
 el.addEventListener('click',e=>{
  const t=e.target
  const sz=t.closest('.pt-size [data-size]')
  if(sz){setSize(+sz.dataset.size);return}
  const tb=t.closest('[data-tool]')
  if(tb){tool=tb.dataset.tool;if(tool!=='picker')prevTool=tool;api.sfx('tap');saveCur();paint();return}
  if(t.closest('.pt-mirror')){mirror=!mirror;api.sfx('tap');saveCur();paint();return}
  if(t.closest('.pt-grid')){grid=!grid;api.sfx('tap');saveCur();paint();return}
  const sw=t.closest('.pt-sw')
  if(sw){color=+sw.dataset.c;if(tool==='eraser'||tool==='picker')tool=prevTool==='eraser'?'pen':prevTool;api.sfx('tap');saveCur();paint();return}
  if(t.closest('.pt-undo')){doUndo();return}
  if(t.closest('.pt-redo')){doRedo();return}
  if(t.closest('.pt-new')){
   const empty=px.every(v=>!v)
   if(!empty&&!confirmNew){confirmNew=true;clearTimeout(newTimer);newTimer=setTimeout(()=>{confirmNew=false;paint()},3000);paint();return}
   confirmNew=false;clearTimeout(newTimer)
   const before=snap()
   px=new Uint8Array(N*N);openId=null
   pushUndo(before);api.sfx('erase');saveCur();paint()
   return
  }
  if(t.closest('.pt-save')){save();return}
  const ex=t.closest('.pt-exp')
  if(ex){exportPng(ex);api.sfx('note');return}
  const item=t.closest('.pt-item')
  if(item&&t.closest('.pt-del')){
   const id=item.dataset.id
   if(confirmDel!==id){confirmDel=id;clearTimeout(delTimer);delTimer=setTimeout(()=>{confirmDel=null;paintGallery()},3000);paintGallery();return}
   confirmDel=null;clearTimeout(delTimer)
   gallery=gallery.filter(g=>g.id!==id)
   if(openId===id)openId=null
   api.sfx('erase');saveGallery();saveCur();paint()
   return
  }
  if(item&&t.closest('.pt-open')){
   const g=gallery.find(x=>x.id===item.dataset.id)
   if(!g)return
   const before=snap()
   N=g.size;px=Uint8Array.from(g.px,dec);openId=g.id
   pushUndo(before);api.sfx('open');fit();saveCur();paint()
  }
 })
 function onKey(e){
  if(e.altKey)return
  const k=e.key.toLowerCase()
  if(e.metaKey||e.ctrlKey){
   if(k==='z'){e.preventDefault();e.shiftKey?doRedo():doUndo()}
   else if(k==='y'){e.preventDefault();doRedo()}
   return
  }
  const t=TOOLS.find(x=>x[2].toLowerCase()===k)
  if(t){tool=t[0];if(tool!=='picker')prevTool=tool;saveCur();paint();return}
  if(k==='m'){mirror=!mirror;saveCur();paint()}
 }
 const onScheme=()=>{readCols();paint()}
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)
 window.addEventListener('restanytime-theme',onScheme)

 readCols();fit();paint()
 if(RestAnytime.store.get('paint.gallery',null)==null)saveGallery()
 return{
  pause(){if(stroke)end()},
  resume(){},
  unmount(){
   if(stroke)end()
   clearTimeout(delTimer);clearTimeout(newTimer)
   document.removeEventListener('keydown',onKey)
   window.removeEventListener('resize',fit)
   window.removeEventListener('restanytime-theme',onScheme)
  }
 }
}

RestAnytime.register({
 id:'paint',cat:'tool',name:'像素画板',desc:'画小像素画，存进画廊',
 icon:[
  '................',
  '................',
  '.###########....',
  '.#wwwwwwwww#....',
  '.#wrrwwbbww#....',
  '.#wrrwwbbww#.##.',
  '.#wwwwwwwww##rr#',
  '.#wwwwwwwww#yy#.',
  '.#wggwwwww#yy#..',
  '.#wggyyww#yy#...',
  '.#wwwyyw#yy#....',
  '.#wwwww#mm##....',
  '.#######m###....',
  '.......##.......',
  '................',
  '................'],
 status(){
  const g=RestAnytime.store.get('paint.gallery',null)
  const n=Array.isArray(g)?g.length:STARTERS.length
  return n?RestAnytime.t(n===1?'画廊里有 1 张画':'画廊里有 {n} 张画',{n},'paint'):''
 },
 mount
})
RestAnytime.strings('paint',{
 en:{
  '像素画板':'Pixel Paint','画小像素画，存进画廊':'Draw small pixel art and keep it in a gallery',
  '透明':'Transparent','墨色':'Ink','灰褐':'Taupe','茶色':'Tan','浅米':'Beige','纸色':'Paper','红':'Red','黄':'Yellow','绿':'Green','蓝':'Blue',
  '淡黄':'Cream','白':'White','黑':'Black','橙':'Orange','粉':'Pink','紫':'Purple','青':'Cyan','草绿':'Lime','棕':'Brown',
  '画笔':'Pen','橡皮':'Eraser','填充':'Fill','吸管':'Picker','直线':'Line','矩形':'Rectangle','{name}（{key}）':'{name} ({key})',
  '画布大小':'Canvas size','撤销（Ctrl+Z）':'Undo (Ctrl+Z)','重做（Ctrl+Shift+Z）':'Redo (Ctrl+Shift+Z)','重做':'Redo',
  '左右镜像（M）':'Mirror left and right (M)','左右镜像':'Mirror left and right','镜像':'Mirror','网格线':'Grid lines','网格':'Grid','画布':'Canvas','颜色':'Colors',
  '新建':'New','导出 ×{k}':'Export ×{k}','画廊':'Gallery','B 画笔 · E 橡皮 · G 填充 · I 吸管 · L 直线 · R 矩形 · M 镜像 · 右键擦除':'B pen · E eraser · G fill · I picker · L line · R rectangle · M mirror · Right-click to erase',
  '打开这张画':'Open this drawing','删除这张画':'Delete this drawing','删？':'Delete?','还没有保存的画':'No saved drawings yet','清空？':'Clear?','更新':'Update',
  '已更新画廊里的这张':'Updated in the gallery','画廊满了（12 张），先删掉一张':'The gallery is full (12). Delete one first.','已存进画廊':'Saved to the gallery',
  '像素画-{n}x{n}-x{k}.png':'pixel-art-{n}x{n}-x{k}.png','画廊里有 1 张画':'1 drawing in the gallery','画廊里有 {n} 张画':'{n} drawings in the gallery'
 },
 ja:{
  '像素画板':'ドット絵','画小像素画，存进画廊':'小さなドット絵を描いてギャラリーに保存',
  '透明':'透明','墨色':'墨色','灰褐':'灰茶色','茶色':'砂色','浅米':'生成り','纸色':'紙色','红':'赤','黄':'黄','绿':'緑','蓝':'青',
  '淡黄':'クリーム色','白':'白','黑':'黒','橙':'オレンジ','粉':'ピンク','紫':'紫','青':'水色','草绿':'黄緑','棕':'茶色',
  '画笔':'ペン','橡皮':'消しゴム','填充':'バケツ','吸管':'スポイト','直线':'直線','矩形':'四角','{name}（{key}）':'{name}（{key}）',
  '画布大小':'キャンバスサイズ','撤销（Ctrl+Z）':'元に戻す（Ctrl+Z）','重做（Ctrl+Shift+Z）':'やり直し（Ctrl+Shift+Z）','重做':'やり直し',
  '左右镜像（M）':'左右対称（M）','左右镜像':'左右対称','镜像':'ミラー','网格线':'グリッド線','网格':'グリッド','画布':'キャンバス','颜色':'色',
  '新建':'新規','导出 ×{k}':'出力 ×{k}','画廊':'ギャラリー','B 画笔 · E 橡皮 · G 填充 · I 吸管 · L 直线 · R 矩形 · M 镜像 · 右键擦除':'B ペン · E 消しゴム · G バケツ · I スポイト · L 直線 · R 四角 · M ミラー · 右クリックで消す',
  '打开这张画':'この絵を開く','删除这张画':'この絵を削除','删？':'削除？','还没有保存的画':'保存した絵はまだありません','清空？':'クリア？','更新':'上書き',
  '已更新画廊里的这张':'ギャラリーの絵を上書きしました','画廊满了（12 张），先删掉一张':'ギャラリーがいっぱいです（12 枚）。先に 1 枚削除してください','已存进画廊':'ギャラリーに保存しました',
  '像素画-{n}x{n}-x{k}.png':'ドット絵-{n}x{n}-x{k}.png','画廊里有 1 张画':'ギャラリーに 1 枚','画廊里有 {n} 张画':'ギャラリーに {n} 枚'
 }
})
})()
