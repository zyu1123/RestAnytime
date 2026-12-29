// 黑白棋界面：两人同屏或和电脑下。规则和电脑棋手在 othello-gen.js。
;(()=>{
"use strict"
const AI=OthelloAI,N=8,NN=64
const tr=(s,v)=>RestAnytime.t(s,v,'othello')
const MODES=[['duo','双人'],['ai','对电脑']]
const LEVELS=[['easy','简单'],['normal','普通']]
const NAME=Object.fromEntries(LEVELS)
const SIDES=[[1,'执黑'],[2,'执白']]
// 显示用的文字：每种说法一整句，方便翻译
const WINS=['','黑方胜','白方胜'],WINS2=['','黑方胜！','白方胜！'],TURNS=['','轮到黑方','轮到白方']
const SKIP={你:'你无处可下，跳过',电脑:'电脑无处可下，跳过',黑方:'黑方无处可下，跳过',白方:'白方无处可下，跳过'}

// ---------- 像素棋子：直径 d 个像素的圆片 ----------
// 黑子总是深色、白子总是浅色：颜色走 .ot 上的几个变量，暗色模式下对调
const FILLS={e:'var(--ot-edge)',k:'var(--ot-dark)',l:'var(--ot-light)',h:'var(--ot-glint)',s:'var(--ot-shade)',r:'var(--red)'}
const discCache={}
function disc(color,d,px,mark){
 const key=color+'.'+d+'.'+px+(mark?'m':'')
 if(discCache[key])return discCache[key]
 const r=d/2,inside=(x,y)=>x>=0&&y>=0&&x<d&&y<d&&(x+.5-r)**2+(y+.5-r)**2<=r*r
 const edge=(x,y)=>inside(x,y)&&(!inside(x-1,y)||!inside(x+1,y)||!inside(x,y-1)||!inside(x,y+1))
 const gx=Math.round(d*.3),gy=Math.round(d*.22)
 const rows=[]
 for(let y=0;y<d;y++){
  let row=''
  for(let x=0;x<d;x++){
   if(!inside(x,y)){row+='.';continue}
   const mid=(x===Math.ceil(r)-1||x===Math.floor(r))&&(y===Math.ceil(r)-1||y===Math.floor(r))
   if(mark&&mid)row+='r'
   else if(edge(x,y))row+='e'
   else if(color===1)row+=x+y===gx+gy&&x>=gy&&x<=gx?'h':'k'
   else row+=edge(x+1,y+1)||edge(x+1,y)&&edge(x,y+1)?'s':'l'
  }
  rows.push(row)
 }
 return discCache[key]=RestAnytime.icon(rows,d*px,FILLS)
}

// ---------- 存档 ----------
const count=v=>Number.isInteger(v)&&v>0?v:0
function load(){
 const raw=RestAnytime.store.get('othello',null),d=raw&&typeof raw==='object'?raw:{}
 const game=(g,withSide)=>{
  g=g&&typeof g==='object'?g:{}
  const out={moves:[],counted:g.counted===true}
  if(withSide)out.side=g.side===2?2:1
  // 逐手重放，遇到不合法的一手就丢掉后面的
  if(Array.isArray(g.moves)){
   const r=AI.replay(g.moves)
   out.moves=g.moves.slice(0,r.who.length)
  }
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
 let st=null,g=null // st：重放出来的局面；g：当前模式的这一局（存档里的对象）
 let paused=document.hidden,aiTimer=0,showTimer=0,bannerTimer=0,panel=false
 let cur=27,kbd=false,c=48,dia=14,px=3,anim=null,animTimer=0
 let confirming=false,confirmTimer=0

 const el=document.createElement('div')
 el.className='game ot'
 const seg=(cls,label,items,attr)=>'<div class="seg '+cls+'" role="tablist" aria-label="'+tr(label)+'">'+items.map(([k,n])=>'<button role="tab" data-'+attr+'="'+k+'">'+tr(n)+'</button>').join('')+'</div>'
 el.innerHTML=
  '<div class="g-top ot-top">'+seg('ot-mode','模式',MODES,'mode')+seg('ot-level','难度',LEVELS,'level')+seg('ot-side','执子',SIDES,'side')+'</div>'+
  '<div class="ot-boardwrap"><div class="ot-board" role="grid" aria-label="'+tr('黑白棋棋盘')+'">'+
   Array.from({length:NN},(_,i)=>'<div class="ot-cell" data-i="'+i+'"></div>').join('')+'</div>'+
   '<div class="ot-banner" hidden></div>'+
   '<div class="g-over" hidden><div><strong></strong><b></b><p></p><button class="btn primary" data-act="again">'+tr('再来一局')+'</button><button class="btn" data-act="peek">'+tr('看看棋盘')+'</button></div></div></div>'+
  '<div class="ot-side-box">'+
   '<div class="ot-status"><span class="ot-chip"></span><span class="g-num ot-turn"></span>'+
    '<span class="ot-score"><span class="ot-p" data-p="1"><i></i><b></b></span><span class="ot-p" data-p="2"><i></i><b></b></span></span></div>'+
   '<p class="ot-note"></p>'+
   '<div class="ot-tools"><button class="btn big" data-act="undo" title="'+tr('悔棋（Z）')+'">'+tr('悔棋')+'</button><button class="btn big" data-act="new">'+tr('新的一局')+'</button></div>'+
   '<p class="ot-tally"></p>'+
   '<p class="ot-help">'+tr('点带小方点的格子落子，夹住的子翻面')+'<br>'+tr('方向键 + 回车落子 · Z 悔棋')+'</p>'+
  '</div>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const board=q('.ot-board'),overEl=q('.g-over'),newBtn=q('[data-act=new]'),banner=q('.ot-banner')
 const cells=[...el.querySelectorAll('.ot-cell')]

 const ai=()=>data.mode==='ai'
 const human=p=>!ai()||p===g.side
 const mine=()=>!st.over&&human(st.turn)
 const started=()=>ai()?st.who.includes(g.side):g.moves.length>0
 const nameOf=p=>ai()?(p===g.side?'你':'电脑'):p===1?'黑方':'白方' // 中文原文，显示时再翻译
 function save(){api.store.set('othello',data)}
 function rebuild(){st=AI.replay(g.moves)}
 function open(){
  clearTimeout(aiTimer);clearTimeout(showTimer);aiTimer=0
  g=data[data.mode];rebuild();anim=null;hideBanner()
  panel=st.over
  if(st.over&&!g.counted)finish(true)
  cancelConfirm();paint();wake()
 }
 function finish(quiet){
  if(!st.over||g.counted)return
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
  // 先让人看清最后几颗子翻过来，再弹出结果
  panel=false
  clearTimeout(showTimer);showTimer=setTimeout(()=>{panel=true;paint()},1000)
 }
 function play(i){
  // 记下这一手翻了哪些子，绘制时给它们放翻面动画
  anim={placed:i,flips:new Set(AI.flips(st.board,i,st.turn))}
  clearTimeout(animTimer);animTimer=setTimeout(()=>{anim=null},400)
  g.moves.push(i);rebuild()
  if(st.skipped&&!st.over)announce()
  else hideBanner()
  finish(false);save();paint()
  wake()
 }
 // 轮到电脑：稍等一下再落子（暂停时不走）
 function wake(){
  clearTimeout(aiTimer);aiTimer=0
  if(!ai()||st.over||mine()||paused)return
  aiTimer=setTimeout(()=>{
   aiTimer=0
   if(!ai()||st.over||mine()||paused)return
   const i=AI.pick(st.board,st.turn,data.level)
   if(i<0||!AI.canMove(st.board,i,st.turn))return
   api.sfx('note');play(i)
  },st.skipped?900:420)
 }
 function tap(i){
  if(!mine()||!AI.canMove(st.board,i,st.turn))return
  cancelConfirm()
  cur=i;api.sfx('tap');play(i)
 }
 function undo(){
  if(st.over||!started())return
  clearTimeout(aiTimer);aiTimer=0
  // 对电脑：收回电脑的应手（可能连走了几手）和自己的上一手；双人：收回一手
  let k=g.moves.length
  if(ai()){
   while(k>0&&st.who[k-1]!==g.side)k--
   k--
  }else k--
  g.moves.length=Math.max(0,k)
  anim=null;rebuild();hideBanner();api.sfx('erase');save();paint();wake()
 }
 function newGame(){
  clearTimeout(aiTimer);clearTimeout(showTimer);aiTimer=0
  g.moves=[];g.counted=false;panel=false;anim=null
  cancelConfirm();rebuild();hideBanner();save();paint();wake()
 }
 function cancelConfirm(){
  clearTimeout(confirmTimer);confirming=false
  newBtn.textContent=tr('新的一局');newBtn.classList.remove('warn')
 }
 // 有人被跳过：棋盘上弹一下，旁边的提示行一直留到下一手
 function announce(){
  banner.textContent=tr(SKIP[nameOf(st.skipped)])
  banner.hidden=false;api.sfx('bad')
  clearTimeout(bannerTimer);bannerTimer=setTimeout(hideBanner,1800)
 }
 function hideBanner(){clearTimeout(bannerTimer);banner.hidden=true}

 // ----- 绘制 -----
 function paint(){
  const b=st.board,last=g.moves[g.moves.length-1],my=mine()
  const hints=my?new Set(AI.moves(b,st.turn)):new Set()
  for(let i=0;i<NN;i++){
   const cell=cells[i],v=b[i],key=v?v+(i===last?'m':'')+dia+'.'+px:''
   if(cell.dataset.k!==key){cell.dataset.k=key;cell.innerHTML=v?disc(v,dia,px,i===last):''}
   cell.className='ot-cell'+(v?' s':'')+(hints.has(i)?' ok':'')+(anim&&anim.flips.has(i)?' fl':'')+(anim&&anim.placed===i?' nw':'')+(kbd&&i===cur&&!st.over?' cur':'')
  }
  board.classList.toggle('my',my)
  board.classList.toggle('w',st.turn===2)
  el.classList.toggle('duo',!ai())
  for(const x of el.querySelectorAll('[data-mode]'))x.setAttribute('aria-selected',String(x.dataset.mode===data.mode))
  for(const x of el.querySelectorAll('[data-level]'))x.setAttribute('aria-selected',String(x.dataset.level===data.level))
  const lock=ai()&&started()&&!st.over
  for(const x of el.querySelectorAll('[data-side]')){
   x.setAttribute('aria-selected',String(ai()&&+x.dataset.side===g.side))
   x.disabled=lock
   x.title=lock?tr('这局下完或开新的一局后才能换'):''
  }
  const w=st.winner
  q('.ot-chip').innerHTML=disc(w===1||w===2?w:st.turn,10,2,false)
  q('.ot-turn').textContent=tr(st.over?(w===3?'平局':ai()?(w===g.side?'你赢了':'电脑赢了'):WINS[w]):
   ai()?(my?'轮到你':'电脑思考…'):TURNS[st.turn])
  for(const p of [1,2]){
   const box=q('.ot-p[data-p="'+p+'"]')
   box.querySelector('i').innerHTML=disc(p,8,2,false)
   box.querySelector('b').textContent=st.count[p-1]
   box.classList.toggle('on',!st.over&&st.turn===p)
   box.title=tr('{who} {n} 子',{who:tr(nameOf(p)),n:st.count[p-1]})
  }
  q('.ot-note').textContent=st.skipped&&!st.over?tr(SKIP[nameOf(st.skipped)]):''
  q('[data-act=undo]').disabled=st.over||!started()
  const t=ai()?data.tally[data.level]:data.tally.duo
  const tally=ai()?tr('{level}战绩：{w} 胜 {l} 负 {d} 平',{level:tr(NAME[data.level]),...t}):tr('双人：黑 {a} 胜 · 白 {b} 胜 · {d} 平',t)
  q('.ot-tally').textContent=tally
  overEl.hidden=!(st.over&&panel)
  if(st.over){
   overEl.querySelector('strong').textContent=tr(w===3?'平局':ai()?(w===g.side?'你赢了！':'电脑赢了'):WINS2[w])
   overEl.querySelector('b').textContent=tr('黑 {a} : {b} 白',{a:st.count[0],b:st.count[1]})
   overEl.querySelector('p').textContent=tally
  }
 }
 // 格子边长按窗口算成整数像素；棋子按 2–4 倍放大
 function fit(){
  const W=root.clientWidth,H=root.clientHeight
  if(!W||!H)return
  const wide=W>=720&&H>=440
  // 竖屏：上面一到两行选项，下面状态、按钮、战绩（触屏上不显示按键说明）
  const below=28+12+40+12+20+(matchMedia('(hover:none)').matches?0:53)
  let size=wide?Math.min((W-24-28-212-26)/N,(H-44-22)/N)
   :Math.min((W-24-22)/N,(H-44-24-(ai()?80:36)-below-22)/N)
  size=Math.max(28,Math.min(64,Math.floor(size)))
  c=size
  px=c>=60?4:c>=40?3:2
  dia=Math.max(8,Math.floor(c*.8/px))
  el.style.setProperty('--c',c+'px')
  el.style.setProperty('--tw',Math.min(W-24,480)+'px') // 竖屏时选项行和按钮区可以比棋盘宽
  el.style.setProperty('--hint',Math.max(6,Math.round(c/7/2)*2)+'px')
  el.classList.toggle('wide',wide)
  paint()
 }

 // ----- 事件 -----
 board.addEventListener('click',e=>{
  const cell=e.target.closest('.ot-cell')
  if(!cell)return
  kbd=false;tap(+cell.dataset.i);paint()
 })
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
   if(st.over||!started()||confirming){api.sfx('open');newGame();return}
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

 g=data[data.mode];rebuild()
 panel=st.over
 if(st.over&&!g.counted)finish(true)
 fit();wake()
 return{
  pause(){paused=true;clearTimeout(aiTimer);aiTimer=0},
  resume(){paused=false;wake()},
  unmount(){
   clearTimeout(aiTimer);clearTimeout(showTimer);clearTimeout(confirmTimer);clearTimeout(bannerTimer);clearTimeout(animTimer)
   document.removeEventListener('keydown',onKey)
   window.removeEventListener('resize',fit)
  }
 }
}

RestAnytime.register({
 id:'othello',cat:'duo',name:'黑白棋',desc:'夹住就翻面，两人或对电脑',
 // 怎么玩：每条依次是中文、英文、日文
 rules:[
  ['棋盘是 8×8，黑方先下。落子的地方必须能在横、竖、斜某个方向上，和自己的另一个棋子一起夹住对方的棋子；被夹住的全部翻成自己的颜色。',"Played on an 8×8 board; Black moves first. Every move must trap at least one line of the opponent's discs between the new disc and another of yours — across, down or diagonally — and all trapped discs flip to your colour.",'8×8 の盤で、黒が先手です。縦・横・斜めのどれかで、自分の石との間に相手の石をはさめる場所にだけ置けます。はさんだ石はすべて自分の色に変わります。'],
  ['能下的格子上有小方点。没有地方可下时自动跳过，由对方接着下。','Squares you can play on are marked with a small dot. If you have no move, your turn is skipped automatically.','置ける場所には小さな点が出ます。置ける場所がないときは自動でパスになり、相手が続けて打ちます。'],
  ['双方都无处可下时结束，棋子多的一方赢，一样多就是平局。','The game ends when neither side can move. Whoever has more discs wins; equal counts are a draw.','どちらも置けなくなったら終了です。石の多いほうが勝ちで、同じ数なら引き分けです。'],
  ['可以和电脑下（简单 / 普通），也可以两人同屏；执黑执白可选。','Play against the computer (Easy / Normal) or two on one screen, as Black or White.','コンピュータ（かんたん / ふつう）とも、2 人で 1 画面でも遊べます。黒番・白番を選べます。'],
  ['操作：点带小方点的格子落子；方向键 + 回车落子，Z 悔棋。','Controls: click a marked square. Arrow keys + Enter place, Z takes back.','操作：点のあるマスをクリック。矢印キーと Enter で置く、Z で待った。']
 ],
 icon:[
  '################',
  '#gggggggggggggg#',
  '#gg###gggg###gg#',
  '#g#####gg#www#g#',
  '#g#####gg#www#g#',
  '#g#####gg#www#g#',
  '#gg###gggg###gg#',
  '#gggggggggggggg#',
  '#gggggggggggggg#',
  '#gg###gggg###gg#',
  '#g#www#gg#####g#',
  '#g#www#gg#####g#',
  '#g#www#gg#####g#',
  '#gg###gggg###gg#',
  '#gggggggggggggg#',
  '################'],
 status(){
  const d=load(),g=d[d.mode]
  if(g.moves.length&&!g.counted)return tr(d.mode==='duo'?'进行中 · 双人 · 第 {n} 手':'进行中 · 第 {n} 手',{n:g.moves.length})
  const t=d.mode==='duo'?d.tally.duo:d.tally[d.level]
  if(d.mode==='duo')return t.a+t.b+t.d?tr('双人 黑 {a} 胜 白 {b} 胜',t):''
  return t.w+t.l+t.d?tr(t.d?'{level} {w} 胜 {l} 负 {d} 平':'{level} {w} 胜 {l} 负',{level:tr(NAME[d.level]),...t}):''
 },
 mount
})

RestAnytime.strings('othello',{
 en:{
  '黑白棋':'Reversi','夹住就翻面，两人或对电脑':'Outflank to flip · 2 players or vs computer','黑白棋棋盘':'Reversi board',
  '模式':'Mode','难度':'Difficulty','执子':'Your color','执黑':'Black','执白':'White','看看棋盘':'View board','悔棋（Z）':'Take back (Z)',
  '这局下完或开新的一局后才能换':'Finish this game or start a new one to change this',
  '点带小方点的格子落子，夹住的子翻面':'Click a square with a dot. Outflanked discs flip.','方向键 + 回车落子 · Z 悔棋':'Arrow keys + Enter to place · Z to take back',
  '你':'You','电脑':'Computer','黑方':'Black','白方':'White',
  '你赢了':'You win','电脑赢了':'Computer wins','电脑思考…':'Thinking…',
  '黑方胜':'Black wins','白方胜':'White wins','黑方胜！':'Black wins!','白方胜！':'White wins!','轮到黑方':"Black's turn",'轮到白方':"White's turn",
  '你无处可下，跳过':'You have no moves: pass','电脑无处可下，跳过':'Computer has no moves: pass',
  '黑方无处可下，跳过':'Black has no moves: pass','白方无处可下，跳过':'White has no moves: pass',
  '{who} {n} 子':'{who}: {n}','黑 {a} : {b} 白':'Black {a} : {b} White',
  '{level}战绩：{w} 胜 {l} 负 {d} 平':'{level} record: {w} W · {l} L · {d} D',
  '{level} {w} 胜 {l} 负':'{level} {w} W · {l} L','{level} {w} 胜 {l} 负 {d} 平':'{level} {w} W · {l} L · {d} D',
  '双人：黑 {a} 胜 · 白 {b} 胜 · {d} 平':'2 players: Black {a} W · White {b} W · {d} D','双人 黑 {a} 胜 白 {b} 胜':'2 players: Black {a} W · White {b} W',
  '进行中 · 双人 · 第 {n} 手':'In progress · 2 players · Move {n}','进行中 · 第 {n} 手':'In progress · Move {n}'
 },
 ja:{
  '黑白棋':'リバーシ','夹住就翻面，两人或对电脑':'はさんで裏返す。ふたりでもコンピュータとも','黑白棋棋盘':'リバーシの盤',
  '模式':'モード','难度':'難易度','执子':'石の色','执黑':'黒番','执白':'白番','看看棋盘':'盤面を見る','悔棋（Z）':'待った（Z）',
  '这局下完或开新的一局后才能换':'このゲームが終わるか、新しいゲームを始めると変更できます',
  '点带小方点的格子落子，夹住的子翻面':'点のあるマスに置くと、はさんだ石が裏返ります','方向键 + 回车落子 · Z 悔棋':'矢印キー + Enter で置く · Z で待った',
  '你':'あなた','电脑':'コンピュータ','黑方':'黒','白方':'白',
  '你赢了':'あなたの勝ち','电脑赢了':'コンピュータの勝ち','电脑思考…':'考え中…',
  '黑方胜':'黒の勝ち','白方胜':'白の勝ち','黑方胜！':'黒の勝ち！','白方胜！':'白の勝ち！','轮到黑方':'黒の番','轮到白方':'白の番',
  '你无处可下，跳过':'あなたは置ける場所がないのでパス','电脑无处可下，跳过':'コンピュータは置ける場所がないのでパス',
  '黑方无处可下，跳过':'黒は置ける場所がないのでパス','白方无处可下，跳过':'白は置ける場所がないのでパス',
  '{who} {n} 子':'{who}：{n}個','黑 {a} : {b} 白':'黒 {a} : {b} 白',
  '{level}战绩：{w} 胜 {l} 负 {d} 平':'{level}の戦績：{w}勝 {l}敗 {d}分',
  '{level} {w} 胜 {l} 负':'{level} {w}勝 {l}敗','{level} {w} 胜 {l} 负 {d} 平':'{level} {w}勝 {l}敗 {d}分',
  '双人：黑 {a} 胜 · 白 {b} 胜 · {d} 平':'ふたりで：黒 {a}勝 · 白 {b}勝 · {d}分','双人 黑 {a} 胜 白 {b} 胜':'ふたりで 黒 {a}勝 · 白 {b}勝',
  '进行中 · 双人 · 第 {n} 手':'プレイ中 · ふたりで · {n}手目','进行中 · 第 {n} 手':'プレイ中 · {n}手目'
 }
})
})()
