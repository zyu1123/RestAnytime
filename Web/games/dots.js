// 点格棋界面：两人同屏或和电脑下。规则和电脑在 dots-gen.js。
;(()=>{
"use strict"
const AI=DotsAI
const tr=(s,v)=>RestAnytime.t(s,v,'dots')
const MODES=[['duo','双人'],['ai','对电脑']]
const LEVELS=[['easy','简单'],['normal','普通']]
const NAME=Object.fromEntries(LEVELS)
const SIDES=[[1,'先手'],[2,'后手']]
const SIZES=[[3,'3×3'],[4,'4×4'],[5,'5×5']]
// 显示用的文字：每种说法一整句，方便翻译
const WINS=['','红方胜','蓝方胜'],WINS2=['','红方胜！','蓝方胜！'],TURNS=['','轮到红方','轮到蓝方']
// 刚围住格子的提示：[围住 1 格, 围住 n 格]
const BOXED={你:['你围住 1 格，再画一笔','你围住 {n} 格，再画一笔'],电脑:['电脑围住 1 格，再画一笔','电脑围住 {n} 格，再画一笔'],
 红方:['红方围住 1 格，再画一笔','红方围住 {n} 格，再画一笔'],蓝方:['蓝方围住 1 格，再画一笔','蓝方围住 {n} 格，再画一笔']}
const PCOL=['','var(--red)','var(--blue)']

// ---------- 像素小圆片（状态栏、格子里的记号） ----------
const FILLS={'#':'var(--ink)',a:'var(--red)',b:'var(--blue)',w:'var(--dt-glint)'}
function chipRows(p,d){
 const r=d/2,inside=(x,y)=>x>=0&&y>=0&&x<d&&y<d&&(x+.5-r)**2+(y+.5-r)**2<=r*r
 const rows=[]
 for(let y=0;y<d;y++){
  let row=''
  for(let x=0;x<d;x++){
   if(!inside(x,y))row+='.'
   else if(!inside(x-1,y)||!inside(x+1,y)||!inside(x,y-1)||!inside(x,y+1))row+='#'
   else row+=x===Math.round(d*.3)&&y===Math.round(d*.3)?'w':p===1?'a':'b'
  }
  rows.push(row)
 }
 return rows
}
const chip=(p,d,px)=>RestAnytime.icon(chipRows(p,d),d*px,FILLS)
// 在大 SVG 里画像素图：一行行合并成矩形
function rects(rows,x0,y0,px){
 let out=''
 rows.forEach((row,y)=>{
  for(let x=0;x<row.length;){
   const ch=row[x]
   let n=1
   while(row[x+n]===ch)n++
   if(FILLS[ch])out+='<rect x="'+(x0+x*px)+'" y="'+(y0+y*px)+'" width="'+n*px+'" height="'+px+'" fill="'+FILLS[ch]+'"/>'
   x+=n
  }
 })
 return out
}

// ---------- 存档 ----------
const count=v=>Number.isInteger(v)&&v>0?v:0
function load(){
 const raw=RestAnytime.store.get('dots',null),d=raw&&typeof raw==='object'?raw:{}
 const game=(g,withSide)=>{
  g=g&&typeof g==='object'?g:{}
  const out={size:[3,4,5].includes(g.size)?g.size:4,moves:[],counted:g.counted===true}
  if(withSide)out.side=g.side===2?2:1
  if(Array.isArray(g.moves))out.moves=g.moves.slice(0,AI.replay(out.size,g.moves).who.length)
  return out
 }
 const t=d.tally&&typeof d.tally==='object'?d.tally:{}
 const rec=(x,keys)=>Object.fromEntries(keys.map(k=>[k,count(x&&typeof x==='object'?x[k]:0)]))
 return{
  mode:d.mode==='duo'?'duo':'ai',
  level:NAME[d.level]?d.level:'normal',
  ai:game(d.ai,true),duo:game(d.duo,false),
  tally:{easy:rec(t.easy,['w','l','d']),normal:rec(t.normal,['w','l','d']),duo:rec(t.duo,['a','b','d'])}
 }
}

function mount(root,api){
 const data=load()
 let st=null,g=null,geo=null
 let paused=document.hidden,aiTimer=0,showTimer=0,panel=false
 let cur=-1,kbd=false,hover=-1
 let s=80,pad=32,t=8,dd=12,total=0
 let confirming=false,confirmTimer=0

 const el=document.createElement('div')
 el.className='game dt'
 const seg=(cls,label,items,attr)=>'<div class="seg '+cls+'" role="tablist" aria-label="'+tr(label)+'">'+items.map(([k,n])=>'<button role="tab" data-'+attr+'="'+k+'">'+tr(n)+'</button>').join('')+'</div>'
 el.innerHTML=
  '<div class="g-top dt-top">'+seg('dt-mode','模式',MODES,'mode')+seg('dt-level','难度',LEVELS,'level')+seg('dt-side','先后手',SIDES,'side')+seg('dt-size','大小',SIZES,'size')+'</div>'+
  '<div class="dt-boardwrap"><div class="dt-board" role="grid" aria-label="'+tr('点格棋棋盘')+'"><svg class="px" xmlns="http://www.w3.org/2000/svg"></svg></div>'+
   '<div class="g-over" hidden><div><strong></strong><b></b><p></p><button class="btn primary" data-act="again">'+tr('再来一局')+'</button><button class="btn" data-act="peek">'+tr('看看棋盘')+'</button></div></div></div>'+
  '<div class="dt-side-box">'+
   '<div class="dt-status"><span class="dt-chip"></span><span class="g-num dt-turn"></span>'+
    '<span class="dt-score"><span class="dt-p" data-p="1"><i></i><b></b></span><span class="dt-p" data-p="2"><i></i><b></b></span></span></div>'+
   '<p class="dt-note"></p>'+
   '<div class="dt-tools"><button class="btn big" data-act="undo" title="'+tr('悔棋（Z）')+'">'+tr('悔棋')+'</button><button class="btn big" data-act="new">'+tr('新的一局')+'</button></div>'+
   '<p class="dt-tally"></p>'+
   '<p class="dt-help">'+tr('相邻两点间画线，围住格子再画一笔')+'<br>'+tr('方向键选线 · 回车画线 · Z 悔棋')+'</p>'+
  '</div>'
 root.append(el)
 const q=x=>el.querySelector(x)
 const board=q('.dt-board'),svg=board.querySelector('svg'),overEl=q('.g-over'),newBtn=q('[data-act=new]')

 const ai=()=>data.mode==='ai'
 const human=p=>!ai()||p===g.side
 const mine=()=>!st.over&&human(st.turn)
 const started=()=>ai()?st.who.includes(g.side):g.moves.length>0
 const nameOf=p=>ai()?(p===g.side?'你':'电脑'):p===1?'红方':'蓝方' // 中文原文，显示时再翻译
 function save(){api.store.set('dots',data)}
 function rebuild(){st=AI.replay(g.size,g.moves);geo=st.s.g}
 function open(){
  clearTimeout(aiTimer);clearTimeout(showTimer);aiTimer=0
  g=data[data.mode];rebuild();cur=-1;hover=-1
  panel=st.over
  if(st.over&&!g.counted)finish(true)
  cancelConfirm();fit();wake()
 }
 function finish(quiet){
  if(!st.over||g.counted)return
  const w=st.winner
  if(ai()){
   const tt=data.tally[data.level]
   if(w===3)tt.d++;else if(w===g.side)tt.w++;else tt.l++
  }else{
   const tt=data.tally.duo
   if(w===3)tt.d++;else if(w===1)tt.a++;else tt.b++
  }
  g.counted=true;save()
  if(quiet)return
  api.sfx(ai()&&w!==g.side&&w!==3?'bad':w===3?'note':'win')
  panel=false
  clearTimeout(showTimer);showTimer=setTimeout(()=>{panel=true;paint()},900)
 }
 function play(id){
  const before=st.s.score[st.turn]
  g.moves.push(id);rebuild()
  const p=st.who[st.who.length-1],got=st.s.score[p]-before
  if(got&&!st.over)api.sfx('open')
  finish(false);save();paint()
  wake()
  return got
 }
 // 轮到电脑：一笔一笔地画，中间停一下，看得清它吃了哪几格
 function wake(){
  clearTimeout(aiTimer);aiTimer=0
  if(!ai()||st.over||mine()||paused)return
  aiTimer=setTimeout(()=>{
   aiTimer=0
   if(!ai()||st.over||mine()||paused)return
   const id=AI.pick(g.size,st.s.lines,st.turn,data.level)
   if(id<0||st.s.lines[id])return
   api.sfx('note');play(id)
  },st.who.length&&st.who[st.who.length-1]===st.turn?380:520)
 }
 function tap(id){
  if(!mine()||id<0||st.s.lines[id])return
  cancelConfirm()
  cur=id
  if(!play(id))api.sfx('tap')
 }
 function undo(){
  if(st.over||!started())return
  clearTimeout(aiTimer);aiTimer=0
  let k=g.moves.length
  if(ai()){
   while(k>0&&st.who[k-1]!==g.side)k--
   k--
  }else k--
  g.moves.length=Math.max(0,k)
  rebuild();api.sfx('erase');save();paint();wake()
 }
 function newGame(){
  clearTimeout(aiTimer);clearTimeout(showTimer);aiTimer=0
  g.moves=[];g.counted=false;panel=false;cur=-1
  cancelConfirm();rebuild();save();fit();wake()
 }
 function cancelConfirm(){
  clearTimeout(confirmTimer);confirming=false
  newBtn.textContent=tr('新的一局');newBtn.classList.remove('warn')
 }

 // ----- 绘制 -----
 const P=(r,c)=>[pad+c*s,pad+r*s]
 function lineRect(id,w){
  const [r1,c1,r2,c2]=geo.ends[id],[x1,y1]=P(r1,c1),[x2,y2]=P(r2,c2),h=w/2
  return r1===r2?[x1,y1-h,x2-x1,w]:[x1-h,y1,w,y2-y1]
 }
 const rect=(x,y,w,h,fill,cls)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+fill+'"'+(cls?' class="'+cls+'"':'')+'/>'
 function paint(){
  const S=st.s,n=g.size,last=g.moves[g.moves.length-1],my=mine()
  let out=''
  // 围好的格子：浅色底 + 中间一颗小圆片
  const cd=s>=88?10:8,cpx=Math.max(2,Math.floor(s*.34/cd))
  for(let b=0;b<n*n;b++){
   const o=S.owner[b]
   if(!o)continue
   const [x,y]=P(b/n|0,b%n)
   out+=rect(x+t/2,y+t/2,s-t,s-t,'var(--dt-tint'+o+')')
   const off=Math.round((s-cd*cpx)/2)
   out+=rects(chipRows(o,cd),x+off,y+off,cpx)
  }
  // 还没画的线：淡淡的虚影，方便瞄准
  for(let id=0;id<geo.L;id++){
   const [x,y,w,h]=lineRect(id,t)
   const p=S.lines[id]
   if(!p)out+=rect(x,y,w,h,'var(--dt-ghost)')
  }
  // 鼠标指着的、方向键选中的线：当前一方颜色的半透明
  const aim=my?(kbd?cur:hover):-1
  if(aim>=0&&!S.lines[aim]){const [x,y,w,h]=lineRect(aim,t);out+=rect(x,y,w,h,'var(--dt-aim'+st.turn+')')}
  if(kbd&&cur>=0&&my){const [x,y,w,h]=lineRect(cur,t+8);out+='<rect x="'+(x+1)+'" y="'+(y+1)+'" width="'+(w-2)+'" height="'+(h-2)+'" fill="none" stroke="var(--red)" stroke-width="2"/>'}
  // 画好的线：谁画的就是谁的颜色；最后一笔外面包一圈墨色
  for(let id=0;id<geo.L;id++){
   const p=S.lines[id]
   if(!p)continue
   if(id===last){const [x,y,w,h]=lineRect(id,t+4);out+=rect(x,y,w,h,'var(--ink)')}
   const [x,y,w,h]=lineRect(id,t)
   out+=rect(x,y,w,h,PCOL[p])
  }
  for(let r=0;r<=n;r++)for(let c=0;c<=n;c++){
   const [x,y]=P(r,c)
   out+=rect(x-dd/2,y-dd/2,dd,dd,'var(--ink)')
  }
  svg.innerHTML=out
  board.classList.toggle('my',my)
  el.classList.toggle('duo',!ai())
  for(const x of el.querySelectorAll('[data-mode]'))x.setAttribute('aria-selected',String(x.dataset.mode===data.mode))
  for(const x of el.querySelectorAll('[data-level]'))x.setAttribute('aria-selected',String(x.dataset.level===data.level))
  const lock=started()&&!st.over
  for(const x of el.querySelectorAll('[data-side]')){
   x.setAttribute('aria-selected',String(ai()&&+x.dataset.side===g.side))
   x.disabled=lock
   x.title=lock?tr('这局下完或开新的一局后才能换'):''
  }
  for(const x of el.querySelectorAll('[data-size]')){
   x.setAttribute('aria-selected',String(+x.dataset.size===g.size))
   x.disabled=lock
   x.title=lock?tr('这局下完或开新的一局后才能换'):''
  }
  const w=st.winner
  q('.dt-chip').innerHTML=chip(w===1||w===2?w:st.turn,10,2)
  q('.dt-turn').textContent=tr(st.over?(w===3?'平局':ai()?(w===g.side?'你赢了':'电脑赢了'):WINS[w]):
   ai()?(my?'轮到你':'电脑画线…'):TURNS[st.turn])
  for(const p of [1,2]){
   const box=q('.dt-p[data-p="'+p+'"]')
   box.querySelector('i').innerHTML=chip(p,8,2)
   box.querySelector('b').textContent=S.score[p]
   box.classList.toggle('on',!st.over&&st.turn===p)
   box.title=tr('{who} {n} 格',{who:tr(nameOf(p)),n:S.score[p]})
  }
  // 刚围住格子：提示还能再画一笔
  let note=''
  const k=st.who.length
  if(!st.over&&k&&st.who[k-1]===st.turn){
   let got=0
   for(const b of geo.adj[last])if(b>=0&&S.cnt[b]===4)got++
   if(got)note=tr(BOXED[nameOf(st.turn)][got===1?0:1],{n:got})
  }
  q('.dt-note').textContent=note
  q('[data-act=undo]').disabled=st.over||!started()
  const tt=ai()?data.tally[data.level]:data.tally.duo
  const tally=ai()?tr('{level}战绩：{w} 胜 {l} 负 {d} 平',{level:tr(NAME[data.level]),...tt}):tr('双人：红 {a} 胜 · 蓝 {b} 胜 · {d} 平',tt)
  q('.dt-tally').textContent=tally
  overEl.hidden=!(st.over&&panel)
  if(st.over){
   overEl.querySelector('strong').textContent=tr(w===3?'平局':ai()?(w===g.side?'你赢了！':'电脑赢了'):WINS2[w])
   overEl.querySelector('b').textContent=tr('红 {a} : {b} 蓝',{a:S.score[1],b:S.score[2]})
   overEl.querySelector('p').textContent=tally
  }
 }
 // 一格的边长按窗口算（偶数像素）；棋盘四周留出半格多的空，边上的线也好点
 function fit(){
  const W=root.clientWidth,H=root.clientHeight
  if(!W||!H)return
  const wide=W>=720&&H>=440,n=g.size,span=n+.8
  el.classList.toggle('wide',wide)
  // 边长 → 各种尺寸（偶数像素），把 --w 设成棋盘的宽度
  const apply=size=>{
   s=Math.max(40,Math.min(112,Math.floor(Math.min(size,600/span)/2)*2))
   t=s>=88?10:s>=60?8:6
   dd=t+6
   pad=Math.round(s*.4/2)*2
   total=n*s+2*pad
   el.style.setProperty('--w',total+4+'px')
  }
  if(wide)apply(Math.min((W-24-28-212-4)/span,(H-44-4)/span))
  else{
   // 竖屏：选项行占满整行宽（居中），先量它和下面按钮区的高度，再定棋盘
   el.style.setProperty('--tw',Math.min(W-24,480)+'px')
   const used=q('.dt-top').offsetHeight+q('.dt-side-box').offsetHeight+44+24
   apply(Math.min((W-24-4)/span,(H-used-4)/span))
  }
  svg.setAttribute('width',total);svg.setAttribute('height',total)
  svg.setAttribute('viewBox','0 0 '+total+' '+total)
  paint()
 }

 // ----- 事件：点在哪条线附近就是哪条线（每个格子按对角线分成四块，各归一条边） -----
 function lineAt(e){
  const r=svg.getBoundingClientRect(),n=g.size
  const gx=(e.clientX-r.left-pad)/s,gy=(e.clientY-r.top-pad)/s
  const cands=[]
  const hr=Math.round(gy),hc=Math.max(0,Math.min(n-1,Math.floor(gx)))
  if(hr>=0&&hr<=n&&gx>-.5&&gx<n+.5)cands.push([Math.abs(gy-hr),hr*n+hc])
  const vc=Math.round(gx),vr=Math.max(0,Math.min(n-1,Math.floor(gy)))
  if(vc>=0&&vc<=n&&gy>-.5&&gy<n+.5)cands.push([Math.abs(gx-vc),geo.HN+vr*(n+1)+vc])
  // 优先没画过的线；离线太远（格子正中间）不算
  cands.sort((a,b)=>(st.s.lines[a[1]]?1:0)-(st.s.lines[b[1]]?1:0)||a[0]-b[0])
  const best=cands.find(x=>x[0]<=.42&&!st.s.lines[x[1]])
  return best?best[1]:-1
 }
 board.addEventListener('click',e=>{
  const id=lineAt(e)
  kbd=false
  if(id>=0)tap(id)
  paint()
 })
 board.addEventListener('pointermove',e=>{
  if(e.pointerType!=='mouse')return
  const id=lineAt(e)
  if(id!==hover||kbd){hover=id;kbd=false;paint()}
 })
 board.addEventListener('pointerleave',()=>{if(hover>=0){hover=-1;paint()}})
 el.addEventListener('click',e=>{
  const md=e.target.closest('[data-mode]')
  if(md){
   if(md.dataset.mode!==data.mode){data.mode=md.dataset.mode;api.sfx('tap');save();open()}
   return
  }
  const lv=e.target.closest('[data-level]')
  if(lv){
   if(lv.dataset.level!==data.level){data.level=lv.dataset.level;api.sfx('tap');save();paint()}
   return
  }
  const sd=e.target.closest('[data-side]')
  if(sd){
   if(+sd.dataset.side!==g.side){g.side=+sd.dataset.side;api.sfx('open');newGame()}
   return
  }
  const sz=e.target.closest('[data-size]')
  if(sz){
   if(+sz.dataset.size!==g.size){g.size=+sz.dataset.size;api.sfx('open');newGame()}
   return
  }
  const a=e.target.closest('[data-act]')
  if(!a)return
  const act=a.dataset.act
  if(act==='undo')undo()
  else if(act==='again'){api.sfx('open');newGame()}
  else if(act==='peek'){panel=false;paint()}
  else if(act==='new'){
   if(st.over||!started()||confirming){api.sfx('open');newGame();return}
   confirming=true;newBtn.textContent=tr('放弃这局？');newBtn.classList.add('warn')
   confirmTimer=setTimeout(cancelConfirm,3000)
  }
 })
 // 方向键：移到那个方向上最近的一条线（每次走半格）
 function mid(id){
  const [r1,c1,r2,c2]=geo.ends[id]
  return [(c1+c2)/2,(r1+r2)/2]
 }
 function step(dx,dy){
  if(cur<0||cur>=geo.L){cur=(g.size>>1)*g.size+(g.size>>1);if(!st.s.lines[cur])return}
  const [x0,y0]=mid(cur),horiz=geo.ends[cur][0]===geo.ends[cur][2]
  let best=-1,bs=Infinity
  for(let id=0;id<geo.L;id++){
   if(id===cur||st.s.lines[id])continue // 画过的线跳过
   const [x,y]=mid(id),along=(x-x0)*dx+(y-y0)*dy,side=Math.abs((x-x0)*dy-(y-y0)*dx)
   if(along<=.01||side>along+.01)continue
   // 同样近时换一种方向的线，这样横线竖线都走得到
   const sc=along+side+((geo.ends[id][0]===geo.ends[id][2])===horiz?.01:0)
   if(sc<bs){bs=sc;best=id}
  }
  if(best>=0)cur=best
 }
 function onKey(e){
  const k=e.key
  if(e.metaKey||e.ctrlKey){
   if(k==='z'||k==='Z'){e.preventDefault();undo()}
   return
  }
  if(e.altKey)return
  if(k.startsWith('Arrow')){
   e.preventDefault()
   if(document.activeElement instanceof HTMLButtonElement)document.activeElement.blur()
   if(!kbd&&hover>=0)cur=hover
   if(kbd||cur<0)step(k==='ArrowRight'?1:k==='ArrowLeft'?-1:0,k==='ArrowDown'?1:k==='ArrowUp'?-1:0)
   kbd=true;paint()
  }
  else if((k==='Enter'||k===' ')&&!(e.target instanceof HTMLButtonElement)){
   e.preventDefault()
   if(!kbd){kbd=true;if(cur<0)step(0,0);paint()}
   else if(!e.repeat){tap(cur);paint()}
  }
  else if(k==='z'||k==='Z')undo()
 }
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)

 g=data[data.mode];rebuild()
 panel=st.over
 if(st.over&&!g.counted)finish(true)
 fit();wake()
 // 竖屏的尺寸要量选项行的高度：像素字体加载完再量一次
 let alive=true
 if(document.fonts)document.fonts.ready.then(()=>{if(alive)fit()})
 return{
  pause(){paused=true;clearTimeout(aiTimer);aiTimer=0},
  resume(){paused=false;wake()},
  unmount(){
   alive=false
   clearTimeout(aiTimer);clearTimeout(showTimer);clearTimeout(confirmTimer)
   document.removeEventListener('keydown',onKey)
   window.removeEventListener('resize',fit)
  }
 }
}

RestAnytime.register({
 id:'dots',cat:'duo',name:'点格棋',desc:'画线围格子，围得多的赢',
 // 怎么玩：每条依次是中文、英文、日文
 rules:[
  ['两人轮流在相邻的两个点之间画一条线（横的或竖的），红方先画。','Take turns drawing one line between two neighbouring dots, across or down. Red draws first.','交互に、となり合う 2 つの点の間に線を 1 本（縦か横）引きます。赤から始めます。'],
  ['谁画上一个格子的第四条边，这个格子就归谁，而且必须再画一笔。一笔可以同时围住两个格子。','Whoever draws the fourth side of a box takes that box and must draw again. One line can close two boxes at once.','マスの 4 本目の辺を引いた人がそのマスを取り、もう 1 本続けて引きます。1 本で 2 マス同時に取れることもあります。'],
  ['所有格子都被围住时结束，格子多的一方赢（4×4 的棋盘可能平局）。','The game ends when every box is taken; the side with more boxes wins (a 4×4 board can end in a draw).','すべてのマスが取られたら終了で、多く取ったほうの勝ちです（4×4 では引き分けもあります）。'],
  ['棋盘有 3×3、4×4、5×5 三种大小。可以和电脑下（简单 / 普通），也可以两人同屏。','Three board sizes: 3×3, 4×4 and 5×5 boxes. Play against the computer (Easy / Normal) or two on one screen.','盤は 3×3・4×4・5×5 マスの 3 種類。コンピュータ（かんたん / ふつう）とも、2 人で 1 画面でも遊べます。'],
  ['操作：点要画线的位置；方向键选线，回车画线，Z 悔棋。','Controls: click where a line goes. Arrow keys choose a line, Enter draws it, Z takes back.','操作：線を引く場所をクリック。矢印キーで線を選び、Enter で引く、Z で待った。']
 ],
 icon:[
  '................',
  '.##############.',
  '.##############.',
  '.##rrrr##bbbb##.',
  '.##rrrr##bbbb##.',
  '.##rrrr##bbbb##.',
  '.##rrrr##bbbb##.',
  '.##############.',
  '.##############.',
  '.##.............',
  '.##.............',
  '.##.............',
  '.##.............',
  '.##....##....##.',
  '.##....##....##.',
  '................'],
 status(){
  const d=load(),g=d[d.mode]
  if(g.moves.length&&!g.counted)return tr(d.mode==='duo'?'进行中 · 双人 · {s}×{s} 第 {n} 笔':'进行中 · {s}×{s} 第 {n} 笔',{s:g.size,n:g.moves.length})
  const t=d.mode==='duo'?d.tally.duo:d.tally[d.level]
  if(d.mode==='duo')return t.a+t.b+t.d?tr('双人 红 {a} 胜 蓝 {b} 胜',t):''
  return t.w+t.l+t.d?tr(t.d?'{level} {w} 胜 {l} 负 {d} 平':'{level} {w} 胜 {l} 负',{level:tr(NAME[d.level]),...t}):''
 },
 mount
})

RestAnytime.strings('dots',{
 en:{
  '点格棋':'Dots and Boxes','画线围格子，围得多的赢':'Draw lines to close boxes; most boxes wins','点格棋棋盘':'Dots and Boxes board',
  '模式':'Mode','难度':'Difficulty','先后手':'Turn order','大小':'Size','看看棋盘':'View board','悔棋（Z）':'Take back (Z)',
  '这局下完或开新的一局后才能换':'Finish this game or start a new one to change this',
  '相邻两点间画线，围住格子再画一笔':'Join two neighboring dots. Close a box to go again.','方向键选线 · 回车画线 · Z 悔棋':'Arrows choose a line · Enter draws · Z takes back',
  '你':'You','电脑':'Computer','红方':'Red','蓝方':'Blue',
  '你赢了':'You win','电脑赢了':'Computer wins','电脑画线…':'Thinking…',
  '红方胜':'Red wins','蓝方胜':'Blue wins','红方胜！':'Red wins!','蓝方胜！':'Blue wins!','轮到红方':"Red's turn",'轮到蓝方':"Blue's turn",
  '{who} {n} 格':'{who}: {n}','红 {a} : {b} 蓝':'Red {a} : {b} Blue',
  '你围住 1 格，再画一笔':'You closed a box: draw again','你围住 {n} 格，再画一笔':'You closed {n} boxes: draw again',
  '电脑围住 1 格，再画一笔':'Computer closed a box and draws again','电脑围住 {n} 格，再画一笔':'Computer closed {n} boxes and draws again',
  '红方围住 1 格，再画一笔':'Red closed a box: draw again','红方围住 {n} 格，再画一笔':'Red closed {n} boxes: draw again',
  '蓝方围住 1 格，再画一笔':'Blue closed a box: draw again','蓝方围住 {n} 格，再画一笔':'Blue closed {n} boxes: draw again',
  '{level}战绩：{w} 胜 {l} 负 {d} 平':'{level} record: {w} W · {l} L · {d} D',
  '{level} {w} 胜 {l} 负':'{level} {w} W · {l} L','{level} {w} 胜 {l} 负 {d} 平':'{level} {w} W · {l} L · {d} D',
  '双人：红 {a} 胜 · 蓝 {b} 胜 · {d} 平':'2 players: Red {a} W · Blue {b} W · {d} D','双人 红 {a} 胜 蓝 {b} 胜':'2 players: Red {a} W · Blue {b} W',
  '进行中 · 双人 · {s}×{s} 第 {n} 笔':'In progress · 2 players · {s}×{s} · Line {n}','进行中 · {s}×{s} 第 {n} 笔':'In progress · {s}×{s} · Line {n}'
 },
 ja:{
  '点格棋':'ドット＆ボックス','画线围格子，围得多的赢':'線を引いてマスを囲み、多く囲んだほうの勝ち','点格棋棋盘':'ドット＆ボックスの盤',
  '模式':'モード','难度':'難易度','先后手':'手番','大小':'サイズ','看看棋盘':'盤面を見る','悔棋（Z）':'待った（Z）',
  '这局下完或开新的一局后才能换':'このゲームが終わるか、新しいゲームを始めると変更できます',
  '相邻两点间画线，围住格子再画一笔':'隣り合う点を線で結び、マスを囲んだらもう1本','方向键选线 · 回车画线 · Z 悔棋':'矢印キーで線を選ぶ · Enter で引く · Z で待った',
  '你':'あなた','电脑':'コンピュータ','红方':'赤','蓝方':'青',
  '你赢了':'あなたの勝ち','电脑赢了':'コンピュータの勝ち','电脑画线…':'考え中…',
  '红方胜':'赤の勝ち','蓝方胜':'青の勝ち','红方胜！':'赤の勝ち！','蓝方胜！':'青の勝ち！','轮到红方':'赤の番','轮到蓝方':'青の番',
  '{who} {n} 格':'{who}：{n}マス','红 {a} : {b} 蓝':'赤 {a} : {b} 青',
  '你围住 1 格，再画一笔':'1マス囲みました。もう1本引けます','你围住 {n} 格，再画一笔':'{n}マス囲みました。もう1本引けます',
  '电脑围住 1 格，再画一笔':'コンピュータが1マス囲みました。もう1本引きます','电脑围住 {n} 格，再画一笔':'コンピュータが{n}マス囲みました。もう1本引きます',
  '红方围住 1 格，再画一笔':'赤が1マス囲みました。もう1本引けます','红方围住 {n} 格，再画一笔':'赤が{n}マス囲みました。もう1本引けます',
  '蓝方围住 1 格，再画一笔':'青が1マス囲みました。もう1本引けます','蓝方围住 {n} 格，再画一笔':'青が{n}マス囲みました。もう1本引けます',
  '{level}战绩：{w} 胜 {l} 负 {d} 平':'{level}の戦績：{w}勝 {l}敗 {d}分',
  '{level} {w} 胜 {l} 负':'{level} {w}勝 {l}敗','{level} {w} 胜 {l} 负 {d} 平':'{level} {w}勝 {l}敗 {d}分',
  '双人：红 {a} 胜 · 蓝 {b} 胜 · {d} 平':'ふたりで：赤 {a}勝 · 青 {b}勝 · {d}分','双人 红 {a} 胜 蓝 {b} 胜':'ふたりで 赤 {a}勝 · 青 {b}勝',
  '进行中 · 双人 · {s}×{s} 第 {n} 笔':'プレイ中 · ふたりで · {s}×{s} · {n}本目','进行中 · {s}×{s} 第 {n} 笔':'プレイ中 · {s}×{s} · {n}本目'
 }
})
})()
