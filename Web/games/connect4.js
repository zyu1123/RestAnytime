// 四子连线界面：两人同屏或和电脑下。规则和电脑棋手在 connect4-gen.js。
;(()=>{
"use strict"
const AI=Connect4AI,W=AI.W,H=AI.H
const tr=(s,v)=>RestAnytime.t(s,v,'connect4')
const MODES=[['duo','双人'],['ai','对电脑']]
const LEVELS=[['easy','简单'],['normal','普通']]
const NAME=Object.fromEntries(LEVELS)
const SIDES=[[1,'先手'],[2,'后手']]
// 显示用的文字：每种说法一整句，方便翻译
const WINS=['','红方胜','蓝方胜'],WINS2=['','红方胜！','蓝方胜！'],TURNS=['','轮到红方','轮到蓝方']

// ---------- 像素圆片：棋子和空洞，直径 d 个像素 ----------
const FILLS={'#':'var(--ink)',a:'var(--red)',A:'var(--c4-red-dk)',b:'var(--blue)',B:'var(--c4-blue-dk)',w:'var(--c4-glint)',o:'var(--c4-hole)',m:'var(--c4-hole-rim)',y:'var(--yellow)'}
const cache={}
function round(kind,d,px,mark){
 const key=kind+'.'+d+'.'+px+(mark||'')
 if(cache[key])return cache[key]
 const r=d/2,inside=(x,y)=>x>=0&&y>=0&&x<d&&y<d&&(x+.5-r)**2+(y+.5-r)**2<=r*r
 const edge=(x,y)=>inside(x,y)&&(!inside(x-1,y)||!inside(x+1,y)||!inside(x,y-1)||!inside(x,y+1))
 const gx=Math.round(d*.32),gy=Math.round(d*.2)
 const lo=Math.ceil(r)-1,hi=Math.floor(r)
 const rows=[]
 for(let y=0;y<d;y++){
  let row=''
  for(let x=0;x<d;x++){
   if(!inside(x,y)){row+='.';continue}
   if(!kind){row+=edge(x,y)&&y<r?'m':'o';continue} // 空洞：上半圈深一点，像凹进去
   const fill=kind===1?'a':'b',shade=kind===1?'A':'B'
   if(mark&&(x===lo||x===hi)&&(y===lo||y===hi))row+=mark
   else if(edge(x,y))row+='#'
   else if(x+y===gx+gy&&x>=gy&&x<=gx)row+='w'
   else if(edge(x+1,y+1)||edge(x+1,y)&&edge(x,y+1))row+=shade
   else row+=fill
  }
  rows.push(row)
 }
 return cache[key]=RestAnytime.icon(rows,d*px,FILLS)
}

// ---------- 存档 ----------
const count=v=>Number.isInteger(v)&&v>0?v:0
function load(){
 const raw=RestAnytime.store.get('connect4',null),d=raw&&typeof raw==='object'?raw:{}
 const game=(g,withSide)=>{
  g=g&&typeof g==='object'?g:{}
  const out={moves:[],counted:g.counted===true}
  if(withSide)out.side=g.side===2?2:1
  if(Array.isArray(g.moves))out.moves=g.moves.slice(0,AI.replay(g.moves).who.length)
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
 let st=null,g=null
 let paused=document.hidden,aiTimer=0,showTimer=0,panel=false
 let col=3,kbd=false,hover=-1,c=56,dia=14,px=3,drop=null,dropTimer=0
 let confirming=false,confirmTimer=0

 const el=document.createElement('div')
 el.className='game c4'
 const seg=(cls,label,items,attr)=>'<div class="seg '+cls+'" role="tablist" aria-label="'+tr(label)+'">'+items.map(([k,n])=>'<button role="tab" data-'+attr+'="'+k+'">'+tr(n)+'</button>').join('')+'</div>'
 // 一列一个元素：最上面是提示落点的小棋子，下面 6 格（从上到下）
 let cols=''
 for(let x=0;x<W;x++){
  cols+='<div class="c4-col" data-c="'+x+'"><div class="c4-mark"></div>'
  for(let y=H-1;y>=0;y--)cols+='<div class="c4-cell" data-i="'+AI.at(x,y)+'"></div>'
  cols+='</div>'
 }
 el.innerHTML=
  '<div class="g-top c4-top">'+seg('c4-mode','模式',MODES,'mode')+seg('c4-level','难度',LEVELS,'level')+seg('c4-side','先后手',SIDES,'side')+'</div>'+
  '<div class="c4-boardwrap"><div class="c4-board" role="grid" aria-label="'+tr('四子连线棋盘')+'"><div class="c4-rack"></div>'+cols+'</div>'+
   '<div class="g-over" hidden><div><strong></strong><b></b><p></p><button class="btn primary" data-act="again">'+tr('再来一局')+'</button><button class="btn" data-act="peek">'+tr('看看棋盘')+'</button></div></div></div>'+
  '<div class="c4-side-box">'+
   '<div class="c4-status"><span class="c4-chip"></span><span class="g-num c4-turn"></span><span class="g-label c4-count"></span></div>'+
   '<div class="c4-tools"><button class="btn big" data-act="undo" title="'+tr('悔棋（Z）')+'">'+tr('悔棋')+'</button><button class="btn big" data-act="new">'+tr('新的一局')+'</button></div>'+
   '<p class="c4-tally"></p>'+
   '<p class="c4-help">'+tr('点一列落子，横竖斜连成四个获胜')+'<br>'+tr('← → 选列 · 回车落子 · Z 悔棋')+'</p>'+
  '</div>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const board=q('.c4-board'),overEl=q('.g-over'),newBtn=q('[data-act=new]')
 const colEls=[...el.querySelectorAll('.c4-col')]
 const cells=[],marks=colEls.map(x=>x.querySelector('.c4-mark'))
 for(const x of el.querySelectorAll('.c4-cell'))cells[+x.dataset.i]=x

 const ai=()=>data.mode==='ai'
 const over=()=>!!st.winner
 const human=p=>!ai()||p===g.side
 const mine=()=>!over()&&human(st.turn)
 const started=()=>ai()?st.who.includes(g.side):g.moves.length>0
 function save(){api.store.set('connect4',data)}
 function rebuild(){st=AI.replay(g.moves)}
 function open(){
  clearTimeout(aiTimer);clearTimeout(showTimer);aiTimer=0
  g=data[data.mode];rebuild();drop=null
  panel=over()
  if(over()&&!g.counted)finish(true)
  cancelConfirm();paint();wake()
 }
 function finish(quiet){
  if(!over()||g.counted)return
  const w=st.winner
  if(ai()){
   const t=data.tally[data.level]
   if(w===3)t.d++;else if(w===g.side)t.w++;else t.l++
  }else{
   const t=data.tally.duo
   if(w===3)t.d++;else if(w===1)t.a++;else t.b++
  }
  g.counted=true;save()
  if(quiet)return
  api.sfx(ai()&&w!==g.side&&w!==3?'bad':w===3?'note':'win')
  panel=false
  clearTimeout(showTimer);showTimer=setTimeout(()=>{panel=true;paint()},1100)
 }
 function play(x){
  // 落下去的格子：从提示行开始往下掉，一行一帧
  const y=st.heights[x]
  drop={i:AI.at(x,y),k:H-y}
  clearTimeout(dropTimer);dropTimer=setTimeout(()=>{drop=null},60*(H+1)+60)
  g.moves.push(x);rebuild()
  finish(false);save();paint()
  wake()
 }
 function wake(){
  clearTimeout(aiTimer);aiTimer=0
  if(!ai()||over()||mine()||paused)return
  aiTimer=setTimeout(()=>{
   aiTimer=0
   if(!ai()||over()||mine()||paused)return
   const x=AI.pick(st.board,st.turn,data.level)
   if(x<0||st.heights[x]>=H)return
   api.sfx('note');play(x)
  },450)
 }
 function tap(x){
  if(!mine()||x<0||x>=W||st.heights[x]>=H)return
  cancelConfirm()
  col=x;api.sfx('tap');play(x)
 }
 function undo(){
  if(over()||!started())return
  clearTimeout(aiTimer);aiTimer=0
  let k=g.moves.length
  if(ai()){
   while(k>0&&st.who[k-1]!==g.side)k--
   k--
  }else k--
  g.moves.length=Math.max(0,k)
  drop=null;rebuild();api.sfx('erase');save();paint();wake()
 }
 function newGame(){
  clearTimeout(aiTimer);clearTimeout(showTimer);aiTimer=0
  g.moves=[];g.counted=false;panel=false;drop=null
  cancelConfirm();rebuild();save();paint();wake()
 }
 function cancelConfirm(){
  clearTimeout(confirmTimer);confirming=false
  newBtn.textContent=tr('新的一局');newBtn.classList.remove('warn')
 }

 // ----- 绘制 -----
 function paint(){
  const b=st.board,last=g.moves.length?AI.at(g.moves[g.moves.length-1],st.heights[g.moves[g.moves.length-1]]-1):-1
  const win=new Set(st.line||[]),my=mine()
  for(let i=0;i<W*H;i++){
   const cell=cells[i],v=b[i],key=v+(i===last?'m':'')+dia+'.'+px
   if(cell.dataset.k!==key){cell.dataset.k=key;cell.innerHTML=round(v,dia,px,v&&i===last?'w':'')}
   cell.className='c4-cell'+(win.has(i)?' win':'')+(drop&&drop.i===i?' drop':'')
   if(drop&&drop.i===i)cell.style.setProperty('--k',drop.k);else cell.style.removeProperty('--k')
  }
  // 提示行：鼠标所在的列（或方向键选中的列）显示一颗当前一方的棋子
  const at=my?(kbd?col:hover):-1
  for(let x=0;x<W;x++){
   const show=x===at&&st.heights[x]<H,key=show?st.turn+'.'+dia+'.'+px:''
   if(marks[x].dataset.k!==key){marks[x].dataset.k=key;marks[x].innerHTML=show?round(st.turn,dia,px,''):''}
   colEls[x].classList.toggle('on',x===at&&st.heights[x]<H)
   colEls[x].classList.toggle('full',st.heights[x]>=H)
  }
  board.classList.toggle('my',my)
  el.classList.toggle('duo',!ai())
  for(const x of el.querySelectorAll('[data-mode]'))x.setAttribute('aria-selected',String(x.dataset.mode===data.mode))
  for(const x of el.querySelectorAll('[data-level]'))x.setAttribute('aria-selected',String(x.dataset.level===data.level))
  const lock=ai()&&started()&&!over()
  for(const x of el.querySelectorAll('[data-side]')){
   x.setAttribute('aria-selected',String(ai()&&+x.dataset.side===g.side))
   x.disabled=lock
   x.title=lock?tr('这局下完或开新的一局后才能换'):''
  }
  const w=st.winner
  q('.c4-chip').innerHTML=round(w===1||w===2?w:st.turn,10,2,'')
  q('.c4-turn').textContent=tr(over()?(w===3?'平局':ai()?(w===g.side?'你赢了':'电脑赢了'):WINS[w]):
   ai()?(my?'轮到你':'电脑思考…'):TURNS[st.turn])
  q('.c4-count').textContent=g.moves.length?tr('第 {n} 手',{n:g.moves.length}):''
  q('[data-act=undo]').disabled=over()||!started()
  const t=ai()?data.tally[data.level]:data.tally.duo
  const tally=ai()?tr('{level}战绩：{w} 胜 {l} 负 {d} 平',{level:tr(NAME[data.level]),...t}):tr('双人：红 {a} 胜 · 蓝 {b} 胜 · {d} 平',t)
  q('.c4-tally').textContent=tally
  overEl.hidden=!(over()&&panel)
  if(over()){
   overEl.querySelector('strong').textContent=tr(w===3?'平局':ai()?(w===g.side?'你赢了！':'电脑赢了'):WINS2[w])
   overEl.querySelector('b').textContent=w===3?tr('棋盘下满了'):tr('共 {n} 手',{n:g.moves.length})
   overEl.querySelector('p').textContent=tally
  }
 }
 function fit(){
  const Wd=root.clientWidth,Ht=root.clientHeight
  if(!Wd||!Ht)return
  const wide=Wd>=720&&Ht>=440
  const below=28+12+40+12+20+(matchMedia('(hover:none)').matches?0:53)
  // 棋盘：7 列 × (提示行 + 6 行)，外框 2px 边 + 4px 内衬
  let size=wide?Math.min((Wd-24-28-212-12)/W,(Ht-44-12-4)/(H+1))
   :Math.min((Wd-24-12)/W,(Ht-44-24-(ai()?80:36)-below-12-4)/(H+1))
  size=Math.max(32,Math.min(64,Math.floor(size/2)*2))
  c=size
  px=c>=56?4:c>=40?3:2
  dia=Math.max(8,Math.floor((c-10)/px))
  el.style.setProperty('--c',c+'px')
  el.style.setProperty('--tw',Math.min(Wd-24,480)+'px') // 竖屏时英文、日文的选项行和按钮区可以比棋盘宽
  el.classList.toggle('wide',wide)
  paint()
 }

 // ----- 事件 -----
 const colOf=t=>{
  const x=t&&t.closest?t.closest('.c4-col'):null
  return x?+x.dataset.c:-1
 }
 board.addEventListener('click',e=>{
  const x=colOf(e.target)
  if(x<0)return
  kbd=false;tap(x);paint()
 })
 board.addEventListener('pointermove',e=>{
  if(e.pointerType!=='mouse')return
  const x=colOf(e.target)
  if(x!==hover||kbd){hover=x;kbd=false;paint()}
 })
 board.addEventListener('pointerleave',()=>{if(hover>=0){hover=-1;paint()}})
 el.addEventListener('click',e=>{
  const md=e.target.closest('[data-mode]')
  if(md){
   if(md.dataset.mode!==data.mode){data.mode=md.dataset.mode;api.sfx('tap');save();open();fit()}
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
  const a=e.target.closest('[data-act]')
  if(!a)return
  const act=a.dataset.act
  if(act==='undo')undo()
  else if(act==='again'){api.sfx('open');newGame()}
  else if(act==='peek'){panel=false;paint()}
  else if(act==='new'){
   if(over()||!started()||confirming){api.sfx('open');newGame();return}
   confirming=true;newBtn.textContent=tr('放弃这局？');newBtn.classList.add('warn')
   confirmTimer=setTimeout(cancelConfirm,3000)
  }
 })
 function onKey(e){
  const k=e.key
  if(e.metaKey||e.ctrlKey){
   if(k==='z'||k==='Z'){e.preventDefault();undo()}
   return
  }
  if(e.altKey)return
  if(k==='ArrowLeft'||k==='ArrowRight'){
   e.preventDefault()
   if(document.activeElement instanceof HTMLButtonElement)document.activeElement.blur()
   if(kbd)col=Math.max(0,Math.min(W-1,col+(k==='ArrowLeft'?-1:1)))
   else if(hover>=0)col=hover
   kbd=true;paint()
  }
  else if((k==='Enter'||k===' '||k==='ArrowDown')&&!(e.target instanceof HTMLButtonElement&&k!=='ArrowDown')){
   e.preventDefault()
   if(!kbd){kbd=true;paint()}
   else if(!e.repeat){tap(col);paint()}
  }
  else if(k>='1'&&k<='7'&&k.length===1){
   e.preventDefault()
   if(!e.repeat){col=+k-1;kbd=true;tap(col);paint()}
  }
  else if(k==='ArrowUp'){e.preventDefault()}
  else if(k==='z'||k==='Z')undo()
 }
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)

 g=data[data.mode];rebuild()
 panel=over()
 if(over()&&!g.counted)finish(true)
 fit();wake()
 return{
  pause(){paused=true;clearTimeout(aiTimer);aiTimer=0},
  resume(){paused=false;wake()},
  unmount(){
   clearTimeout(aiTimer);clearTimeout(showTimer);clearTimeout(confirmTimer);clearTimeout(dropTimer)
   document.removeEventListener('keydown',onKey)
   window.removeEventListener('resize',fit)
  }
 }
}

RestAnytime.register({
 id:'connect4',cat:'duo',name:'四子连线',desc:'竖着放子，连成四个就赢',
 // 怎么玩：每条依次是中文、英文、日文
 rules:[
  ['棋盘有 7 列 6 行。两人轮流选一列放子，棋子会落到这一列最下面的空位。红方（先手）先下。','The board has 7 columns and 6 rows. Take turns choosing a column; your disc drops to the lowest empty space in it. Red (the first player) starts.','盤は 7 列 × 6 段。交互に列を選ぶと、コマはその列のいちばん下の空いた場所まで落ちます。赤（先手）から始めます。'],
  ['横、竖、斜任意一个方向先连成四个的一方赢。棋盘放满还没人连成，就是平局。','The first to get four in a row — across, down or diagonally — wins. A full board with no four is a draw.','縦・横・斜めのどれかに先に 4 つ並べたほうが勝ちです。盤が埋まっても並ばなければ引き分けです。'],
  ['可以和电脑下（简单 / 普通），也可以两人同屏；先手后手可选。','Play against the computer (Easy / Normal) or two on one screen, going first or second.','コンピュータ（かんたん / ふつう）とも、2 人で 1 画面でも遊べます。先手・後手を選べます。'],
  ['操作：点某一列落子；← → 选列，回车或 ↓ 落子，也可以直接按数字键 1–7；Z 悔棋。','Controls: click a column to drop a disc. ← → choose a column and Enter or ↓ drops; number keys 1–7 drop straight into that column. Z takes back.','操作：列をクリックして落とす。← → で列を選び、Enter か ↓ で落とす。数字キー 1〜7 でその列に直接落とせます。Z で待った。']
 ],
 icon:[
  '.....#####......',
  '....#rrrrr#.....',
  '....#rrrrr#.....',
  '.....#####......',
  '################',
  '#mmmmmmmmmmmmmm#',
  '#m##m##m##m##mm#',
  '#m##m##m##m##mm#',
  '#mmmmmmmmmmmmmm#',
  '#mbbmrrm##m##mm#',
  '#mbbmrrm##m##mm#',
  '#mmmmmmmmmmmmmm#',
  '#mrrmbbmbbmrrmm#',
  '#mrrmbbmbbmrrmm#',
  '#mmmmmmmmmmmmmm#',
  '################'],
 status(){
  const d=load(),g=d[d.mode]
  if(g.moves.length&&!g.counted)return tr(d.mode==='duo'?'进行中 · 双人 · 第 {n} 手':'进行中 · 第 {n} 手',{n:g.moves.length})
  const t=d.mode==='duo'?d.tally.duo:d.tally[d.level]
  if(d.mode==='duo')return t.a+t.b+t.d?tr('双人 红 {a} 胜 蓝 {b} 胜',t):''
  return t.w+t.l+t.d?tr(t.d?'{level} {w} 胜 {l} 负 {d} 平':'{level} {w} 胜 {l} 负',{level:tr(NAME[d.level]),...t}):''
 },
 mount
})

RestAnytime.strings('connect4',{
 en:{
  '四子连线':'Four in a Row','竖着放子，连成四个就赢':'Drop discs and line up four to win','四子连线棋盘':'Four in a Row board',
  '模式':'Mode','难度':'Difficulty','先后手':'Turn order','看看棋盘':'View board','悔棋（Z）':'Take back (Z)',
  '这局下完或开新的一局后才能换':'Finish this game or start a new one to change this',
  '点一列落子，横竖斜连成四个获胜':'Click a column to drop a disc. Four in a row in any direction wins.','← → 选列 · 回车落子 · Z 悔棋':'← → choose a column · Enter to drop · Z to take back',
  '你赢了':'You win','电脑赢了':'Computer wins','电脑思考…':'Thinking…',
  '红方胜':'Red wins','蓝方胜':'Blue wins','红方胜！':'Red wins!','蓝方胜！':'Blue wins!','轮到红方':"Red's turn",'轮到蓝方':"Blue's turn",
  '第 {n} 手':'Move {n}','共 {n} 手':'{n} moves','棋盘下满了':'The board is full',
  '{level}战绩：{w} 胜 {l} 负 {d} 平':'{level} record: {w} W · {l} L · {d} D',
  '{level} {w} 胜 {l} 负':'{level} {w} W · {l} L','{level} {w} 胜 {l} 负 {d} 平':'{level} {w} W · {l} L · {d} D',
  '双人：红 {a} 胜 · 蓝 {b} 胜 · {d} 平':'2 players: Red {a} W · Blue {b} W · {d} D','双人 红 {a} 胜 蓝 {b} 胜':'2 players: Red {a} W · Blue {b} W',
  '进行中 · 双人 · 第 {n} 手':'In progress · 2 players · Move {n}','进行中 · 第 {n} 手':'In progress · Move {n}'
 },
 ja:{
  '四子连线':'四目並べ','竖着放子，连成四个就赢':'上から落として、4つ並べたら勝ち','四子连线棋盘':'四目並べの盤',
  '模式':'モード','难度':'難易度','先后手':'手番','看看棋盘':'盤面を見る','悔棋（Z）':'待った（Z）',
  '这局下完或开新的一局后才能换':'このゲームが終わるか、新しいゲームを始めると変更できます',
  '点一列落子，横竖斜连成四个获胜':'列をクリックして落とし、縦・横・斜めに4つ並べたら勝ち','← → 选列 · 回车落子 · Z 悔棋':'← → で列を選ぶ · Enter で落とす · Z で待った',
  '你赢了':'あなたの勝ち','电脑赢了':'コンピュータの勝ち','电脑思考…':'考え中…',
  '红方胜':'赤の勝ち','蓝方胜':'青の勝ち','红方胜！':'赤の勝ち！','蓝方胜！':'青の勝ち！','轮到红方':'赤の番','轮到蓝方':'青の番',
  '第 {n} 手':'{n}手目','共 {n} 手':'全{n}手','棋盘下满了':'盤が埋まりました',
  '{level}战绩：{w} 胜 {l} 负 {d} 平':'{level}の戦績：{w}勝 {l}敗 {d}分',
  '{level} {w} 胜 {l} 负':'{level} {w}勝 {l}敗','{level} {w} 胜 {l} 负 {d} 平':'{level} {w}勝 {l}敗 {d}分',
  '双人：红 {a} 胜 · 蓝 {b} 胜 · {d} 平':'ふたりで：赤 {a}勝 · 青 {b}勝 · {d}分','双人 红 {a} 胜 蓝 {b} 胜':'ふたりで 赤 {a}勝 · 青 {b}勝',
  '进行中 · 双人 · 第 {n} 手':'プレイ中 · ふたりで · {n}手目','进行中 · 第 {n} 手':'プレイ中 · {n}手目'
 }
})
})()
