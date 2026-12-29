// 五子棋界面：和电脑下，或者两人同屏对下。电脑的棋力在 gomoku-gen.js。
;(()=>{
"use strict"
const AI=GomokuAI,N=AI.N,NN=N*N
const tr=(s,v)=>RestAnytime.t(s,v,'gomoku')
const MODES=[['duo','双人'],['ai','对电脑']]
const LEVELS=[['easy','简单'],['normal','普通']]
const NAME=Object.fromEntries(LEVELS)
const SIDES=[[1,'先手'],[2,'后手']]
const WIN=['','先手胜','后手胜'],WIN2=['','先手胜！','后手胜！'],TURN=['','先手落子','后手落子']
const STARS=[3*N+3,3*N+11,7*N+7,11*N+3,11*N+11]

// ---------- 像素棋子：直径 d 个像素的圆片，先手实心，后手空心 ----------
function stone(color,d,px,mark){
 const r=d/2,inside=(x,y)=>x>=0&&y>=0&&x<d&&y<d&&(x+.5-r)**2+(y+.5-r)**2<=r*r
 const gx=Math.round(d*.3),gy=Math.round(d*.2)
 const rows=[]
 for(let y=0;y<d;y++){
  let row=''
  for(let x=0;x<d;x++){
   if(!inside(x,y)){row+='.';continue}
   const edge=!inside(x-1,y)||!inside(x+1,y)||!inside(x,y-1)||!inside(x,y+1)
   const mid=(x===r-1||x===r)&&(y===r-1||y===r)
   const glint=x+y===gx+gy&&x>=gy&&x<=gx
   row+=mark&&mid?'r':edge||color===1&&!glint?'#':color===1?'m':'w'
  }
  rows.push(row)
 }
 return RestAnytime.icon(rows,d*px)
}

// ---------- 存档 ----------
// 对电脑的这一局放在最外层（老存档就是这个样子）；双人的那一局放在 duo 里。没有 mode 的老存档按对电脑读
function moves(list){
 const out=[]
 // 棋谱逐手重放：位置不合法、重复，或者已经分出胜负之后的落子都丢掉
 if(Array.isArray(list)){
  const b=new Int8Array(NN)
  for(const m of list){
   if(!Number.isInteger(m)||m<0||m>=NN||b[m])break
   b[m]=out.length%2+1;out.push(m)
   if(AI.winLine(b,m))break
  }
 }
 return out
}
function load(){
 const raw=RestAnytime.store.get('gomoku',null),d=raw&&typeof raw==='object'?raw:{}
 const out={mode:d.mode==='duo'?'duo':'ai',level:NAME[d.level]?d.level:'normal',side:d.side===2?2:1,moves:moves(d.moves),counted:d.counted===true,tally:{}}
 const n=v=>Number.isInteger(v)&&v>0?v:0
 const rec=k=>d.tally&&typeof d.tally==='object'&&d.tally[k]&&typeof d.tally[k]==='object'?d.tally[k]:{}
 for(const [k] of LEVELS){
  const t=rec(k)
  out.tally[k]={w:n(t.w),l:n(t.l),d:n(t.d)}
 }
 const t=rec('duo')
 out.tally.duo={a:n(t.a),b:n(t.b),d:n(t.d)}
 const du=d.duo&&typeof d.duo==='object'?d.duo:{}
 out.duo={moves:moves(du.moves),counted:du.counted===true}
 return out
}

function mount(root,api){
 const data=load()
 const b=new Int8Array(NN)
 let winLine=null,over=0 // over：0 进行中 / 1 先手胜 / 2 后手胜 / 3 平局
 let paused=document.hidden,aiTimer=0,showTimer=0,panel=false
 let cur=7*N+7,kbd=false,dia=10,px=2
 let confirming=false,confirmTimer=0

 const el=document.createElement('div')
 el.className='game gm'
 const seg=(cls,label,items,attr)=>'<div class="seg '+cls+'" role="tablist" aria-label="'+tr(label)+'">'+items.map(([k,n])=>'<button role="tab" data-'+attr+'="'+k+'">'+tr(n)+'</button>').join('')+'</div>'
 el.innerHTML=
  '<div class="g-top gm-top">'+seg('gm-mode','模式',MODES,'mode')+seg('gm-level','难度',LEVELS,'level')+seg('gm-side','先后手',SIDES,'side')+'</div>'+
  '<div class="gm-boardwrap"><div class="gm-board" role="grid" aria-label="'+tr('五子棋棋盘')+'"><svg class="px gm-lines" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"></svg>'+
   Array.from({length:NN},(_,i)=>'<div class="gm-cell" data-i="'+i+'"></div>').join('')+'</div>'+
   '<div class="g-over" hidden><div><strong></strong><b></b><p></p><button class="btn primary" data-act="again">'+tr('再来一局')+'</button><button class="btn" data-act="peek">'+tr('看看棋盘')+'</button></div></div></div>'+
  '<div class="gm-side-box">'+
   '<div class="gm-status"><span class="gm-chip"></span><span class="g-num gm-turn"></span><span class="g-label gm-count"></span>'+seg('gm-side','先后手',SIDES,'side')+'</div>'+
   '<div class="gm-tools"><button class="btn big" data-act="undo" title="'+tr('悔棋（Z）')+'">'+tr('悔棋')+'</button><button class="btn big" data-act="new">'+tr('新的一局')+'</button></div>'+
   '<p class="gm-tally"></p>'+
   '<p class="gm-help">'+tr('点击落子，连成五子获胜')+'<br>'+tr('方向键 + 回车落子 · Z 悔棋')+'</p>'+
  '</div>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const board=q('.gm-board'),lines=q('.gm-lines'),overEl=q('.g-over'),newBtn=q('[data-act=new]')
 const cells=[...el.querySelectorAll('.gm-cell')]

 // g：当前模式的这一局（对电脑就是 data 本身，双人是 data.duo）
 let g=data.mode==='duo'?data.duo:data
 const ai=()=>data.mode==='ai'
 const toMove=()=>g.moves.length%2+1
 const mine=()=>!over&&(!ai()||toMove()===data.side)
 const started=()=>g.moves.length>(ai()&&data.side===2?1:0)
 function save(){api.store.set('gomoku',data)}
 // 从棋谱重建棋盘和胜负
 function rebuild(){
  b.fill(0);winLine=null;over=0
  g.moves.forEach((m,k)=>{b[m]=k%2+1})
  const last=g.moves[g.moves.length-1]
  if(last!==undefined){
   winLine=AI.winLine(b,last)
   if(winLine)over=b[last]
   else if(g.moves.length===NN)over=3
  }
 }
 function finish(){
  if(!over||g.counted)return
  if(ai()){
   const t=data.tally[data.level]
   if(over===3)t.d++;else if(over===data.side)t.w++;else t.l++
  }else{
   const t=data.tally.duo
   if(over===3)t.d++;else if(over===1)t.a++;else t.b++
  }
  g.counted=true
  api.sfx(over===3?'note':!ai()||over===data.side?'win':'bad')
  // 先让人看清最后一手和连成的五子，再弹出结果
  panel=false
  clearTimeout(showTimer);showTimer=setTimeout(()=>{panel=true;paint()},900)
 }
 function play(i){
  b[i]=toMove();g.moves.push(i)
  winLine=AI.winLine(b,i)
  if(winLine)over=b[i];else if(g.moves.length===NN)over=3
  finish();save();paint()
  wake()
 }
 // 轮到电脑时，稍等一下再落子（暂停时不走）
 function wake(){
  clearTimeout(aiTimer);aiTimer=0
  if(!ai()||over||mine()||paused)return
  aiTimer=setTimeout(()=>{
   aiTimer=0
   if(!ai()||over||mine())return
   const i=AI.pick(b,toMove(),data.level)
   if(i<0||b[i])return
   api.sfx('note');play(i)
  },320)
 }
 function tap(i){
  if(!mine()||b[i])return
  cancelConfirm()
  cur=i;api.sfx('tap');play(i)
 }
 function undo(){
  if(over||!started())return
  clearTimeout(aiTimer);aiTimer=0
  // 双人：收回一手。对电脑：轮到自己时收回电脑的应手和自己的上一手；电脑还没走：只收回自己这一手
  g.moves.length-=ai()&&mine()?2:1
  rebuild();api.sfx('erase');save();paint()
 }
 function newGame(){
  clearTimeout(aiTimer);clearTimeout(showTimer);aiTimer=0
  g.moves=[];g.counted=false;panel=false
  cancelConfirm();rebuild();save();paint();wake()
 }
 function cancelConfirm(){
  clearTimeout(confirmTimer);confirming=false
  newBtn.textContent=tr('新的一局');newBtn.classList.remove('warn')
 }

 // ----- 绘制 -----
 function paint(){
  const last=g.moves[g.moves.length-1],win=new Set(winLine||[])
  for(let i=0;i<NN;i++){
   const c=cells[i],v=b[i],key=v?v+(i===last?'m':'')+dia+'.'+px:''
   if(c.dataset.k!==key){c.dataset.k=key;c.innerHTML=v?stone(v,dia,px,i===last):''}
   c.className='gm-cell'+(v?' s':'')+(win.has(i)?' win':'')+(kbd&&i===cur&&!over?' cur':'')
  }
  board.classList.toggle('my',mine())
  el.classList.toggle('duo',!ai())
  for(const x of el.querySelectorAll('[data-mode]'))x.setAttribute('aria-selected',String(x.dataset.mode===data.mode))
  for(const x of el.querySelectorAll('[data-level]'))x.setAttribute('aria-selected',String(x.dataset.level===data.level))
  const lock=started()&&!over
  for(const x of el.querySelectorAll('[data-side]')){
   x.setAttribute('aria-selected',String(+x.dataset.side===data.side))
   x.disabled=lock
   x.title=lock?tr('这局下完或开新的一局后才能换'):''
  }
  const you=over===data.side
  q('.gm-chip').innerHTML=stone(over&&over<3?over:over?(ai()?data.side:1):toMove(),10,2,false)
  q('.gm-turn').textContent=tr(!ai()?(over?(over===3?'平局':WIN[over]):TURN[toMove()]):
   over?(over===3?'平局':you?'你赢了':'电脑赢了'):mine()?'轮到你':'电脑落子')
  q('.gm-count').textContent=g.moves.length?tr('第 {n} 手',{n:g.moves.length}):''
  q('[data-act=undo]').disabled=!!over||!started()
  const t=ai()?data.tally[data.level]:data.tally.duo,v={level:tr(NAME[data.level]),...t}
  q('.gm-tally').textContent=ai()?tr('{level}战绩：{w} 胜 {l} 负 {d} 平',v):tr(t.d?'双人：先手 {a} 胜 · 后手 {b} 胜 · {d} 平':'双人：先手 {a} 胜 · 后手 {b} 胜',v)
  overEl.hidden=!(over&&panel)
  if(over){
   overEl.querySelector('strong').textContent=tr(!ai()?(over===3?'平局':WIN2[over]):over===3?'平局':you?'你赢了！':'电脑赢了')
   overEl.querySelector('b').textContent=tr('共 {n} 手',{n:g.moves.length})
   overEl.querySelector('p').textContent=ai()?tr(t.d?'{level} · {w} 胜 {l} 负 {d} 平':'{level} · {w} 胜 {l} 负',v):tr(t.d?'先手 {a} 胜 · 后手 {b} 胜 · {d} 平':'先手 {a} 胜 · 后手 {b} 胜',v)
  }
 }
 // 格子边长取偶数，线才能正好画在格子正中；棋子按 2 或 3 倍放大
 function fit(){
  const W=root.clientWidth,H=root.clientHeight
  if(!W||!H)return
  const wide=W>=720&&H>=400
  // 竖屏：上面一行选项；下面状态行（对电脑时先后手放在这一行）、按钮、战绩，触屏上不显示按键说明
  const below=matchMedia('(hover:none)').matches?136:189
  let c=wide?Math.min((W-24-28-212-4)/N,(H-44-8)/N):Math.min((W-24-4)/N,(H-44-48-below-8)/N)
  c=Math.max(16,Math.min(40,Math.floor(c/2)*2))
  px=c>=32?3:2;dia=Math.max(6,Math.floor((c-2)/(2*px))*2)
  el.style.setProperty('--c',c+'px')
  el.style.setProperty('--tw',Math.min(W-24,480)+'px') // 竖屏时英文、日文的选项行和按钮区可以比棋盘宽
  el.classList.toggle('wide',wide)
  const size=c*N,h=c/2
  let out=''
  for(let k=0;k<N;k++){
   out+='<rect x="'+(k*c+h-1)+'" y="'+(h-1)+'" width="2" height="'+(size-c+2)+'"/>'
   out+='<rect x="'+(h-1)+'" y="'+(k*c+h-1)+'" width="'+(size-c+2)+'" height="2"/>'
  }
  for(const i of STARS)out+='<rect x="'+(i%N*c+h-3)+'" y="'+((i/N|0)*c+h-3)+'" width="6" height="6"/>'
  lines.setAttribute('width',size);lines.setAttribute('height',size)
  lines.setAttribute('viewBox','0 0 '+size+' '+size)
  lines.innerHTML=out
  paint()
 }

 // ----- 事件 -----
 board.addEventListener('click',e=>{
  const c=e.target.closest('.gm-cell')
  if(!c)return
  kbd=false;tap(+c.dataset.i);paint()
 })
 el.addEventListener('click',e=>{
  const md=e.target.closest('[data-mode]')
  if(md){
   // 两种模式各有各的一局，切换时互不影响
   if(md.dataset.mode!==data.mode){
    clearTimeout(aiTimer);clearTimeout(showTimer);aiTimer=0
    data.mode=md.dataset.mode;g=ai()?data:data.duo
    cancelConfirm();rebuild()
    panel=!!over
    if(over&&!g.counted){finish();clearTimeout(showTimer);panel=true}
    api.sfx('tap');save();paint();wake()
   }
   return
  }
  const lv=e.target.closest('[data-level]')
  if(lv){
   if(lv.dataset.level!==data.level){data.level=lv.dataset.level;api.sfx('tap');save();paint()}
   return
  }
  const sd=e.target.closest('[data-side]')
  if(sd){
   if(+sd.dataset.side!==data.side){data.side=+sd.dataset.side;api.sfx('open');newGame()}
   return
  }
  const a=e.target.closest('[data-act]')
  if(!a)return
  const act=a.dataset.act
  if(act==='undo')undo()
  else if(act==='again'){api.sfx('open');newGame()}
  else if(act==='peek'){panel=false;paint()}
  else if(act==='new'){
   if(over||!started()||confirming){api.sfx('open');newGame();return}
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
  if(k.startsWith('Arrow')){
   e.preventDefault()
   // 开始用方向键时，把焦点从按钮上拿开，回车才不会点到按钮
   if(document.activeElement instanceof HTMLButtonElement)document.activeElement.blur()
   let x=cur%N,y=cur/N|0
   if(kbd){
    if(k==='ArrowUp')y=Math.max(0,y-1)
    if(k==='ArrowDown')y=Math.min(N-1,y+1)
    if(k==='ArrowLeft')x=Math.max(0,x-1)
    if(k==='ArrowRight')x=Math.min(N-1,x+1)
   }
   kbd=true;cur=y*N+x;paint()
  }
  else if((k==='Enter'||k===' ')&&!(e.target instanceof HTMLButtonElement)){
   e.preventDefault()
   if(kbd&&!e.repeat){tap(cur);paint()}
  }
  else if(k==='z'||k==='Z')undo()
 }
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)

 rebuild()
 if(over){
  // 上次关掉时这局已经下完：直接显示结果（战绩没记上的话补记）
  if(!g.counted){finish();clearTimeout(showTimer);save()}
  panel=true
 }
 fit();wake()
 return{
  pause(){paused=true;clearTimeout(aiTimer);aiTimer=0},
  resume(){paused=false;wake()},
  unmount(){
   clearTimeout(aiTimer);clearTimeout(showTimer);clearTimeout(confirmTimer)
   document.removeEventListener('keydown',onKey)
   window.removeEventListener('resize',fit)
  }
 }
}

RestAnytime.register({
 id:'gomoku',cat:'duo',name:'五子棋',desc:'对电脑或两人对下',
 // 怎么玩：每条依次是中文、英文、日文
 rules:[
  ['棋盘是 15×15。两人轮流在交叉点上落子，先手（实心的棋子）先下。','Played on a 15×15 board. Take turns placing a stone on an intersection; the first player (solid stones) starts.','15×15 の盤で、交互に交点へ石を置きます。先手（塗りつぶした石）から始めます。'],
  ['横、竖、斜任意一个方向连成五个或更多就赢，没有禁手。棋盘下满还没人连成，就是平局。','Five or more in a row — across, down or diagonally — wins. There are no forbidden moves. A full board with no line is a draw.','縦・横・斜めのどれかに 5 つ以上並べれば勝ちです。禁じ手はありません。盤が埋まっても並ばなければ引き分けです。'],
  ['可以和电脑下（简单 / 普通），也可以两人同屏；先手后手可选。','Play against the computer (Easy / Normal) or two on one screen, going first or second.','コンピュータ（かんたん / ふつう）とも、2 人で 1 画面でも遊べます。先手・後手を選べます。'],
  ['操作：点交叉点落子；方向键 + 回车落子，Z 悔棋。','Controls: click a point to place a stone. Arrow keys + Enter place, Z takes back.','操作：交点をクリックして置く。矢印キーと Enter で置く、Z で待った。']
 ],
 icon:[
  '....m......m....',
  '...###....###...',
  '..#####..#www#..',
  '.########wwwww#.',
  'm########wwwww#m',
  '.########wwwww#.',
  '..#####..#www#..',
  '...###....###...',
  '...###....###...',
  '..#www#..#####..',
  '.#wwwww########.',
  'm#wwwww########m',
  '.#wwwww########.',
  '..#www#..#####..',
  '...###....###...',
  '....m......m....'],
 status(){
  const d=load()
  if(d.mode==='duo'){
   const t=d.tally.duo
   if(d.duo.moves.length&&!d.duo.counted)return tr('进行中 · 双人 · 第 {n} 手',{n:d.duo.moves.length})
   return t.a+t.b+t.d?tr('双人 先手 {a} 胜 后手 {b} 胜',t):''
  }
  if(d.moves.length>(d.side===2?1:0)&&!d.counted)return tr('进行中 · 第 {n} 手',{n:d.moves.length})
  const t=d.tally[d.level]
  return t.w+t.l+t.d?tr(t.d?'{level} {w} 胜 {l} 负 {d} 平':'{level} {w} 胜 {l} 负',{level:tr(NAME[d.level]),...t}):''
 },
 mount
})

RestAnytime.strings('gomoku',{
 en:{
  '五子棋':'Gomoku','对电脑或两人对下':'Play the computer or a friend','五子棋棋盘':'Gomoku board',
  '模式':'Mode','难度':'Difficulty','先后手':'Turn order','看看棋盘':'View board','悔棋（Z）':'Take back (Z)',
  '这局下完或开新的一局后才能换':'Finish this game or start a new one to change this',
  '点击落子，连成五子获胜':'Click to place a stone. Five in a row wins.','方向键 + 回车落子 · Z 悔棋':'Arrow keys + Enter to place · Z to take back',
  '你赢了':'You win','电脑赢了':'Computer wins','电脑落子':"Computer's turn",
  '先手胜':'First wins','后手胜':'Second wins','先手胜！':'First player wins!','后手胜！':'Second player wins!',
  '先手落子':'First to move','后手落子':'Second to move',
  '第 {n} 手':'Move {n}','共 {n} 手':'{n} moves',
  '{level}战绩：{w} 胜 {l} 负 {d} 平':'{level} record: {w} W · {l} L · {d} D',
  '{level} · {w} 胜 {l} 负':'{level} · {w} W · {l} L','{level} · {w} 胜 {l} 负 {d} 平':'{level} · {w} W · {l} L · {d} D',
  '{level} {w} 胜 {l} 负':'{level} {w} W · {l} L','{level} {w} 胜 {l} 负 {d} 平':'{level} {w} W · {l} L · {d} D',
  '双人：先手 {a} 胜 · 后手 {b} 胜':'2 players: First {a} W · Second {b} W','双人：先手 {a} 胜 · 后手 {b} 胜 · {d} 平':'2 players: First {a} W · Second {b} W · {d} D',
  '先手 {a} 胜 · 后手 {b} 胜':'First {a} W · Second {b} W','先手 {a} 胜 · 后手 {b} 胜 · {d} 平':'First {a} W · Second {b} W · {d} D',
  '双人 先手 {a} 胜 后手 {b} 胜':'2 players: First {a} W · Second {b} W',
  '进行中 · 双人 · 第 {n} 手':'In progress · 2 players · Move {n}','进行中 · 第 {n} 手':'In progress · Move {n}'
 },
 ja:{
  '五子棋':'五目並べ','对电脑或两人对下':'コンピュータか、ふたりで対戦','五子棋棋盘':'五目並べの盤',
  '模式':'モード','难度':'難易度','先后手':'手番','看看棋盘':'盤面を見る','悔棋（Z）':'待った（Z）',
  '这局下完或开新的一局后才能换':'このゲームが終わるか、新しいゲームを始めると変更できます',
  '点击落子，连成五子获胜':'クリックで石を置き、5つ並べたら勝ち','方向键 + 回车落子 · Z 悔棋':'矢印キー + Enter で置く · Z で待った',
  '你赢了':'あなたの勝ち','电脑赢了':'コンピュータの勝ち','电脑落子':'コンピュータの番',
  '先手胜':'先手の勝ち','后手胜':'後手の勝ち','先手胜！':'先手の勝ち！','后手胜！':'後手の勝ち！',
  '先手落子':'先手の番','后手落子':'後手の番',
  '第 {n} 手':'{n}手目','共 {n} 手':'全{n}手',
  '{level}战绩：{w} 胜 {l} 负 {d} 平':'{level}の戦績：{w}勝 {l}敗 {d}分',
  '{level} · {w} 胜 {l} 负':'{level} · {w}勝 {l}敗','{level} · {w} 胜 {l} 负 {d} 平':'{level} · {w}勝 {l}敗 {d}分',
  '{level} {w} 胜 {l} 负':'{level} {w}勝 {l}敗','{level} {w} 胜 {l} 负 {d} 平':'{level} {w}勝 {l}敗 {d}分',
  '双人：先手 {a} 胜 · 后手 {b} 胜':'ふたりで：先手 {a}勝 · 後手 {b}勝','双人：先手 {a} 胜 · 后手 {b} 胜 · {d} 平':'ふたりで：先手 {a}勝 · 後手 {b}勝 · {d}分',
  '先手 {a} 胜 · 后手 {b} 胜':'先手 {a}勝 · 後手 {b}勝','先手 {a} 胜 · 后手 {b} 胜 · {d} 平':'先手 {a}勝 · 後手 {b}勝 · {d}分',
  '双人 先手 {a} 胜 后手 {b} 胜':'ふたりで 先手 {a}勝 · 後手 {b}勝',
  '进行中 · 双人 · 第 {n} 手':'プレイ中 · ふたりで · {n}手目','进行中 · 第 {n} 手':'プレイ中 · {n}手目'
 }
})
})()
