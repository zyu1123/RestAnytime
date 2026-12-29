// 国际象棋界面：两个人轮流下，或者和电脑下。规则和电脑棋手在 chess-gen.js。
;(()=>{
"use strict"
const G=ChessGen
const MODES=[['duo','双人'],['ai','对电脑']],LEVELS=[['easy','简单'],['normal','普通']],SIDES=[['w','执白'],['b','执黑']]
const LNAME=Object.fromEntries(LEVELS)
const REASON={mate:'将死',stalemate:'逼和',material:'子力不足，无法将死',fifty:'五十回合没有吃子或动兵',repetition:'同一局面出现三次'}
const PNAME=['','兵','马','象','车','后','王']
const t=(s,v)=>RestAnytime.t(s,v,'chess')
// 回合数：英文 1 单独一个键
const rounds=(key,n)=>n===1?t(key.replace('{n}','1')):t(key,{n})

// ---------- 像素棋子 16×16：# 轮廓，f 填充，h 细节（白子用墨色，黑子用纸色） ----------
const ART={
 p:[
  '................',
  '................',
  '................',
  '......####......',
  '.....#ffff#.....',
  '....#ffffff#....',
  '....#fhffhf#....',
  '....#ffffff#....',
  '.....#ffff#.....',
  '....#hhhhhh#....',
  '.....#ffff#.....',
  '.....#ffff#.....',
  '....#ffffff#....',
  '...#ffffffff#...',
  '...##########...',
  '................'],
 n:[
  '................',
  '......#..#......',
  '.....#f##f#.....',
  '....#ffffff##...',
  '...#ffffffffh#..',
  '..#fffhffffffh#.',
  '.#fffffffffffh#.',
  '.#fffffffffffh#.',
  '.#ff###ffffffh#.',
  '..##..#fffffh#..',
  '.....#ffffffh#..',
  '....#hhhhhhhh#..',
  '....#ffffffff#..',
  '...#ffffffffff#.',
  '...############.',
  '................'],
 b:[
  '.......##.......',
  '......#ff#......',
  '.......##.......',
  '......#ff#......',
  '.....#ffff#.....',
  '....#ffffhf#....',
  '....#fffhff#....',
  '....#ffhfff#....',
  '....#ffffff#....',
  '.....#ffff#.....',
  '....#hhhhhh#....',
  '.....#ffff#.....',
  '....#ffffff#....',
  '...#ffffffff#...',
  '...##########...',
  '................'],
 r:[
  '................',
  '..###.####.###..',
  '..#f#.#ff#.#f#..',
  '..#f###ff###f#..',
  '..#ffffffffff#..',
  '..#hhhhhhhhhh#..',
  '...#ffffffff#...',
  '...#ffffffff#...',
  '...#ffhffhff#...',
  '...#ffffffff#...',
  '...#ffffffff#...',
  '..#hhhhhhhhhh#..',
  '..#ffffffffff#..',
  '.#ffffffffffff#.',
  '.##############.',
  '................'],
 q:[
  '.##....##....##.',
  '#ff#..#ff#..#ff#',
  '.##....##....##.',
  '.#f#...##...#f#.',
  '.#ff#.#ff#.#ff#.',
  '.#fff#ffff#fff#.',
  '.#ffffffffffff#.',
  '..#ffffffffff#..',
  '..#fffhffhfff#..',
  '...#ffffffff#...',
  '...#ffffffff#...',
  '..#hhhhhhhhhh#..',
  '..#ffffffffff#..',
  '.#ffffffffffff#.',
  '.##############.',
  '................'],
 k:[
  '......####......',
  '......#ff#......',
  '....###ff###....',
  '....#ffffff#....',
  '....###ff###....',
  '......#ff#......',
  '..#####ff#####..',
  '.#ffffffffffff#.',
  '.#ffffhffhffff#.',
  '.#ffffffffffff#.',
  '..#ffffffffff#..',
  '..#hhhhhhhhhh#..',
  '...#ffffffff#...',
  '..#ffffffffff#..',
  '..############..',
  '................']
}
const FILLS={'#':'var(--po)',f:'var(--pf)',h:'var(--ph)'}
const svgCache={}
function piece(pc,px){
 const key=pc+'.'+px
 if(!svgCache[key])svgCache[key]=RestAnytime.icon(ART['.pnbrqk'[pc&7]],16*px,FILLS).replace('class="px"','class="px ch-pc ch-'+(pc&8?'b':'w')+'"')
 return svgCache[key]
}

// ---------- 存档 ----------
const UCI=/^[a-h][1-8][a-h][1-8][nbrq]?$/
function load(){
 const raw=RestAnytime.store.get('chess',null),d=raw&&typeof raw==='object'?raw:{}
 const obj=v=>v&&typeof v==='object'?v:{}
 const n=v=>Number.isInteger(v)&&v>0?v:0
 const out={mode:d.mode==='ai'?'ai':'duo',level:d.level==='easy'?'easy':'normal',side:d.side==='b'?'b':'w',games:{},tally:{}}
 for(const [k] of MODES){
  const g=obj(obj(d.games)[k]),moves=[]
  if(Array.isArray(g.moves))for(const s of g.moves){if(typeof s!=='string'||!UCI.test(s)||moves.length>=3000)break;moves.push(s)}
  out.games[k]={moves,counted:g.counted===true}
 }
 const t=obj(d.tally),du=obj(t.duo)
 out.tally.duo={w:n(du.w),b:n(du.b),d:n(du.d)}
 for(const [k] of LEVELS){const x=obj(t[k]);out.tally[k]={w:n(x.w),l:n(x.l),d:n(x.d)}}
 return out
}
const tallyText=(d,key)=>{
 const x=d.tally[key]
 return key==='duo'?t('双人战绩：白胜 {w} · 黑胜 {b} · 和 {d}',{w:x.w,b:x.b,d:x.d}):t('{level}战绩：{w} 胜 {l} 负 {d} 平',{level:t(LNAME[key]),w:x.w,l:x.l,d:x.d})
}

function mount(root,api){
 const t=api.t
 const data=load()
 let game=null,st=null,sel=-1,promo=null,drag=null
 let paused=document.hidden,aiTimer=0,showTimer=0,panel=false
 let confirming=false,confirmTimer=0,kbd=false,cur=G.sqParse('e2')
 let c=44,px=2,flip=false,wide=false,listKey=null

 const el=document.createElement('div')
 el.className='game ch'
 const seg=(cls,label,items,attr)=>'<div class="seg '+cls+'" role="tablist" aria-label="'+t(label)+'">'+items.map(([k,n])=>'<button role="tab" data-'+attr+'="'+k+'">'+t(n)+'</button>').join('')+'</div>'
 el.innerHTML=
  '<div class="g-top ch-top">'+seg('ch-mode','模式',MODES,'mode')+seg('ch-level','难度',LEVELS,'level')+seg('ch-sidesel','执子',SIDES,'side')+'</div>'+
  '<div class="ch-wrap">'+
   '<div class="ch-ranks" aria-hidden="true">'+'<span></span>'.repeat(8)+'</div>'+
   '<div class="ch-box">'+
    '<div class="ch-board" role="grid" aria-label="'+t('国际象棋棋盘')+'">'+'<div class="ch-sq" role="gridcell"></div>'.repeat(64)+'</div>'+
    '<div class="ch-ghost" hidden></div>'+
    '<div class="ch-promo" hidden><div><b>'+t('升变为')+'</b><div class="ch-pick"></div></div></div>'+
    '<div class="g-over" hidden><div><strong></strong><b></b><p></p><button class="btn primary" data-act="again">'+t('再来一局')+'</button><button class="btn" data-act="peek">'+t('看看棋盘')+'</button></div></div>'+
   '</div>'+
   '<div class="ch-files" aria-hidden="true">'+'<span></span>'.repeat(8)+'</div>'+
  '</div>'+
  '<div class="ch-side">'+
   '<div class="ch-status"><span class="ch-chip"></span><span class="g-num ch-turn"></span><span class="g-label ch-count"></span></div>'+
   '<div class="ch-tools"><button class="btn big" data-act="undo" title="'+t('悔棋（Z）')+'">'+t('悔棋')+'</button><button class="btn big" data-act="new">'+t('新的一局')+'</button></div>'+
   '<div class="ch-moves" aria-label="'+t('棋谱')+'"></div>'+
   '<p class="ch-tally"></p>'+
   '<p class="ch-help">'+t('点棋子再点目标格，也可以拖过去')+'<br>'+t('方向键 + 回车走子 · Z 悔棋')+'</p>'+
  '</div>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const top=q('.ch-top'),side=q('.ch-side'),status=q('.ch-status'),sideSeg=q('.ch-sidesel')
 const board=q('.ch-board'),box=q('.ch-box'),ghost=q('.ch-ghost'),promoEl=q('.ch-promo'),overEl=q('.g-over')
 const listEl=q('.ch-moves'),newBtn=q('[data-act=new]'),undoBtn=q('[data-act=undo]')
 const cells=[...board.children],ranks=[...q('.ch-ranks').children],files=[...q('.ch-files').children]

 // 显示位置（从左上角起 0..63）<-> 0x88 格子编号；执黑时棋盘倒过来
 const sqAt=i=>flip?(i>>3)*16+7-(i&7):(7-(i>>3))*16+(i&7)
 const posOf=sq=>flip?(sq>>4)*8+7-(sq&7):(7-(sq>>4))*8+(sq&7)
 const rec=()=>data.games[data.mode]
 const aiTurn=()=>data.mode==='ai'&&!st.over&&(game.pos.side?'b':'w')!==data.side
 const mine=()=>!st.over&&!aiTurn()
 const started=()=>game.moves.length>(data.mode==='ai'&&data.side==='b'?1:0)
 const own=sq=>{const pc=game.pos.b[sq];return !!pc&&(pc>>3)===game.pos.side}
 function targets(from){
  const out=new Map()
  if(from<0)return out
  for(const m of game.legal())if(G.FROM(m)===from)out.set(G.TO(m),!!game.pos.b[G.TO(m)]||!!(G.FLAG(m)&G.EP))
  return out
 }
 function save(){api.store.set('chess',data)}

 // ----- 开局 / 读档：按棋谱逐步重放，不合法的那一步及之后的都丢掉 -----
 function open(){
  clearTimeout(aiTimer);clearTimeout(showTimer);aiTimer=0
  const r=rec(),ok=[]
  game=new G.Game()
  for(const s of r.moves){
   if(game.status().over)break
   const m=G.parseUci(game.pos,s,game.legal())
   if(!m||!game.play(m))break
   ok.push(s)
  }
  r.moves=ok
  st=game.status();sel=-1;promo=null;panel=false;drag=null
  flip=data.mode==='ai'&&data.side==='b'
  if(st.over){
   // 上次关掉时这局已经下完：直接显示结果（战绩没记上的话补记）
   if(!r.counted){finish();clearTimeout(showTimer)}
   panel=true
  }else r.counted=false
  cancelConfirm();save();paint();wake()
 }
 function finish(){
  const r=rec()
  if(!st.over||r.counted)return
  r.counted=true
  let sound='note'
  if(data.mode==='duo'){
   const t=data.tally.duo
   if(st.winner)t[st.winner]++,sound='win';else t.d++
  }else{
   const t=data.tally[data.level]
   if(!st.winner)t.d++
   else if(st.winner===data.side){t.w++;sound='win'}
   else{t.l++;sound='bad'}
  }
  api.sfx(sound)
  // 先让人看清最后一步，再弹出结果
  panel=false
  clearTimeout(showTimer);showTimer=setTimeout(()=>{panel=true;paint()},900)
 }
 function play(m){
  const cap=!!game.pos.b[G.TO(m)]||!!(G.FLAG(m)&G.EP)
  if(!game.play(m))return
  rec().moves.push(G.uci(m))
  sel=-1;promo=null
  st=game.status()
  if(st.over)finish()
  else api.sfx(cap?'note':'tap')
  save();paint();wake()
 }
 function tryMove(from,to){
  const list=game.legal().filter(m=>G.FROM(m)===from&&G.TO(m)===to)
  if(!list.length)return false
  cancelConfirm()
  if(list.length>1){promo={from,to,list};showPromo();paint();return true}
  play(list[0])
  return true
 }
 // 点一格：能走就走；点自己的子就选中（再点一次取消）
 function tapSq(sq){
  if(sq<0||promo||!mine())return
  if(sel>=0&&targets(sel).has(sq)){tryMove(sel,sq);return}
  if(own(sq)){sel=sel===sq?-1:sq;api.sfx('tap')}
  else sel=-1
  paint()
 }
 // 轮到电脑时，稍等一下再走（暂停时不走）
 function wake(){
  clearTimeout(aiTimer);aiTimer=0
  if(!aiTurn()||paused)return
  aiTimer=setTimeout(()=>{
   aiTimer=0
   if(!aiTurn()||paused)return
   const r=G.think(game.pos,data.level)
   if(r.move&&game.legal().includes(r.move))play(r.move)
  },data.level==='easy'?500:300)
 }
 function undo(){
  if(st.over||promo)return
  let k
  if(data.mode==='duo'){if(!game.moves.length)return;k=1}
  else{if(!started())return;k=aiTurn()?1:2} // 轮到自己：收回电脑的应着和自己的上一步
  clearTimeout(aiTimer);aiTimer=0
  while(k--&&game.undo())rec().moves.pop()
  sel=-1;st=game.status()
  cancelConfirm();api.sfx('erase');save();paint();wake()
 }
 function newGame(){
  data.games[data.mode]={moves:[],counted:false}
  api.sfx('open');open()
 }
 function cancelConfirm(){
  clearTimeout(confirmTimer);confirming=false
  newBtn.textContent=t('新的一局');newBtn.classList.remove('warn')
 }
 function showPromo(){
  const color=game.pos.side<<3
  q('.ch-pick').innerHTML=[G.QUEEN,G.ROOK,G.BISHOP,G.KNIGHT].map(k=>'<button class="btn" data-promo="'+k+'" aria-label="'+t('升变为'+PNAME[k])+'">'+piece(k|color,px)+'<span>'+t(PNAME[k])+'</span></button>').join('')
 }

 // ----- 绘制 -----
 function paint(){
  const pos=game.pos,b=pos.b,last=game.moves[game.moves.length-1]
  const lf=last?G.FROM(last):-1,lt=last?G.TO(last):-1
  const chk=pos.inCheck()?pos.king[pos.side]:-1
  const tg=mine()?targets(sel):new Map()
  const hover=drag&&drag.moving?drag.over:-1
  for(let i=0;i<64;i++){
   const sq=sqAt(i),cell=cells[i],pc=b[sq]
   const key=pc+'.'+px
   if(cell._k!==key){
    cell._k=key;cell.innerHTML=pc?piece(pc,px):''
    cell.setAttribute('aria-label',G.sqName(sq)+(pc?' '+t((pc&8?'黑':'白')+PNAME[pc&7]):''))
   }
   let cls='ch-sq '+(((sq>>4)+(sq&7))&1?'l':'d')
   if(sq===sel)cls+=' sel'
   else if(sq===lf||sq===lt)cls+=' last'
   if(sq===chk)cls+=' chk'
   if(tg.has(sq))cls+=tg.get(sq)?' cap':' to'
   if(sq===hover&&tg.has(sq))cls+=' drop'
   if(drag&&drag.moving&&sq===drag.sq)cls+=' lift'
   if(kbd&&sq===cur&&!st.over)cls+=' cur'
   if(cell.className!==cls)cell.className=cls
  }
  for(let k=0;k<8;k++){
   ranks[k].textContent=flip?k+1:8-k
   files[k].textContent='abcdefgh'[flip?7-k:k]
  }
  board.classList.toggle('my',mine()&&!promo)
  // 设置
  const ai=data.mode==='ai',lock=ai&&started()&&!st.over
  for(const x of el.querySelectorAll('[data-mode]'))x.setAttribute('aria-selected',String(x.dataset.mode===data.mode))
  for(const [attr,val] of [['level',data.level],['side',data.side]]){
   for(const x of el.querySelectorAll('[data-'+attr+']')){
    x.setAttribute('aria-selected',String(x.dataset[attr]===val))
    x.disabled=lock
    x.title=lock?t('这局下完或开新的一局后才能换'):''
   }
  }
  q('.ch-level').hidden=!ai;sideSeg.hidden=!ai
  // 轮到谁
  const toMove=pos.side?'b':'w'
  let text,chip=toMove
  if(st.over){
   if(st.winner)chip=st.winner
   text=t(!st.winner?'和棋':ai?(st.winner===data.side?'你赢了':'电脑赢了'):(st.winner==='w'?'白方胜':'黑方胜'))
  }else if(ai)text=t(aiTurn()?'电脑思考中…':chk>=0?'将军！轮到你':'轮到你')
  else text=t((toMove==='w'?'白方走':'黑方走')+(chk>=0?' · 将军':''))
  const chipKey=chip+px
  const chipEl=q('.ch-chip')
  if(chipEl._k!==chipKey){chipEl._k=chipKey;chipEl.innerHTML=piece(G.KING|(chip==='b'?8:0),2)}
  const turn=q('.ch-turn')
  turn.textContent=text
  turn.classList.toggle('chk',chk>=0&&!st.over)
  const count=q('.ch-count')
  count.textContent=game.moves.length?t('第 {n} 回合',{n:pos.full}):''
  count.hidden=ai||wide
  undoBtn.disabled=st.over||!!promo||(ai?!started():!game.moves.length)
  q('.ch-tally').textContent=tallyText(data,ai?data.level:'duo')
  paintList()
  // 升变选择和结果面板
  promoEl.hidden=!promo
  overEl.hidden=!(st.over&&panel)
  if(st.over){
   overEl.querySelector('strong').textContent=t(!st.winner?'和棋':ai?(st.winner===data.side?'你赢了！':'电脑赢了'):(st.winner==='w'?'白方胜！':'黑方胜！'))
   overEl.querySelector('b').textContent=REASON[st.reason]?t(REASON[st.reason]):''
   overEl.querySelector('p').textContent=(ai?t(LNAME[data.level])+' · ':'')+rounds('共 {n} 回合',Math.ceil(game.moves.length/2))
  }
 }
 // 棋谱：只在步数变化时重画，自动滚到最后
 function paintList(){
  const key=game.sans.join(' ')
  if(key===listKey)return
  listKey=key
  let h=''
  const n=game.sans.length,mv=i=>'<span class="ch-mv'+(i===n-1?' now':'')+'">'+game.sans[i]+'</span>'
  for(let i=0;i<n;i+=2)h+='<span class="ch-pair"><span class="ch-no">'+(i/2+1)+'.</span>'+mv(i)+(i+1<n?mv(i+1):'')+'</span>'
  listEl.innerHTML=h||'<span class="ch-empty">'+t('还没有走子')+'</span>'
  listEl.scrollTop=listEl.scrollHeight
 }
 // 一格的边长按窗口算成整数像素；棋子按 2 / 3 / 4 倍放大
 function fit(){
  const W=root.clientWidth,H=root.clientHeight
  if(!W||!H)return
  wide=W>=640&&H>=300&&W>=H*.8
  // 窄屏竖向：棋盘以外的设置、状态、按钮、棋谱约占 300px，再加两行按键说明（触屏上不显示）
  const help=matchMedia('(hover:none)').matches?0:52
  let size=wide?Math.min((W-24-28-212-20)/8,(H-44-18-4)/8):Math.min((W-16-20)/8,Math.max(40,(H-300-help)/8))
  c=Math.max(32,Math.min(72,Math.floor(size)))
  px=Math.max(2,Math.floor((c-4)/16))
  const s=c>=56?3:2
  const set=(k,v)=>el.style.setProperty(k,v+'px')
  set('--c',c);set('--p',16*px);set('--m',Math.floor((c-16*px)/2));set('--s',s);set('--dm',Math.floor((c-6*s)/2));set('--ring',c>=56?4:3)
  el.classList.toggle('wide',wide)
  // 宽屏：三组设置都在右栏顶上；窄屏：模式和难度在棋盘上方，执白执黑挪到状态行
  if(wide){if(top.parentNode!==side||sideSeg.parentNode!==top){side.prepend(top);top.append(sideSeg)}}
  else if(top.parentNode!==el||sideSeg.parentNode!==status){el.prepend(top);status.append(sideSeg)}
  if(promo)showPromo()
  paint()
  listEl.scrollTop=listEl.scrollHeight
 }

 // ----- 指针：点选和拖动用同一套事件 -----
 function sqFromPoint(x,y){
  const r=board.getBoundingClientRect()
  const col=Math.floor((x-r.left-2)/c),row=Math.floor((y-r.top-2)/c)
  return col<0||col>7||row<0||row>7?-1:sqAt(row*8+col)
 }
 function moveGhost(x,y){
  const r=box.getBoundingClientRect(),half=8*px
  ghost.style.left=Math.round(x-r.left-half)+'px'
  ghost.style.top=Math.round(y-r.top-half)+'px'
 }
 function endDrag(){
  if(!drag)return
  drag=null;ghost.hidden=true;ghost.innerHTML=''
 }
 board.addEventListener('pointerdown',e=>{
  if(e.button>0||drag||promo)return
  if(kbd){kbd=false;paint()}
  const sq=sqFromPoint(e.clientX,e.clientY)
  if(sq<0||!mine())return
  e.preventDefault()
  if(sel>=0&&targets(sel).has(sq)){tryMove(sel,sq);return}
  if(!own(sq)){tapSq(sq);return}
  const was=sel===sq
  if(!was){sel=sq;api.sfx('tap')}
  drag={id:e.pointerId,sq,was,x:e.clientX,y:e.clientY,moving:false,over:-1}
  try{board.setPointerCapture(e.pointerId)}catch{}
  paint()
 })
 board.addEventListener('pointermove',e=>{
  const d=drag
  if(!d||e.pointerId!==d.id)return
  if(!d.moving){
   if(Math.abs(e.clientX-d.x)+Math.abs(e.clientY-d.y)<6)return
   d.moving=true
   ghost.innerHTML=piece(game.pos.b[d.sq],px);ghost.hidden=false
  }
  moveGhost(e.clientX,e.clientY)
  const o=sqFromPoint(e.clientX,e.clientY)
  if(o!==d.over){d.over=o;paint()}
  else if(d.over<0)paint()
 })
 board.addEventListener('pointerup',e=>{
  const d=drag
  if(!d||e.pointerId!==d.id)return
  endDrag()
  try{board.releasePointerCapture(e.pointerId)}catch{}
  if(d.moving){
   const to=sqFromPoint(e.clientX,e.clientY)
   if(to>=0&&to!==d.sq&&tryMove(d.sq,to))return
  }else if(d.was)sel=-1
  paint()
 })
 const cancelDrag=e=>{if(drag&&e.pointerId===drag.id){endDrag();paint()}}
 board.addEventListener('pointercancel',cancelDrag)
 board.addEventListener('lostpointercapture',cancelDrag)
 board.addEventListener('contextmenu',e=>e.preventDefault())

 // ----- 按钮 -----
 el.addEventListener('click',e=>{
  const tg=e.target
  const blur=b=>{if(e.detail)b.blur()}
  const md=tg.closest('[data-mode]')
  if(md){
   blur(md)
   if(md.dataset.mode!==data.mode){data.mode=md.dataset.mode;api.sfx('tap');open()}
   return
  }
  const lv=tg.closest('[data-level]')
  if(lv){
   blur(lv)
   if(lv.dataset.level!==data.level){data.level=lv.dataset.level;api.sfx('tap');save();paint()}
   return
  }
  const sd=tg.closest('[data-side]')
  if(sd){
   blur(sd)
   if(sd.dataset.side!==data.side){data.side=sd.dataset.side;newGame()}
   return
  }
  const pr=tg.closest('[data-promo]')
  if(pr){
   const m=promo&&promo.list.find(m=>G.PROMO(m)===+pr.dataset.promo)
   if(m)play(m)
   return
  }
  if(tg===promoEl||tg.closest('.ch-promo')&&!tg.closest('.ch-promo>div')){promo=null;paint();return}
  const a=tg.closest('[data-act]')
  if(!a)return
  blur(a)
  const act=a.dataset.act
  if(act==='undo')undo()
  else if(act==='again')newGame()
  else if(act==='peek'){panel=false;paint()}
  else if(act==='new'){
   if(st.over||!started()||confirming){newGame();return}
   confirming=true;newBtn.textContent=t('放弃这局？');newBtn.classList.add('warn')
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
  if(promo){
   const t={q:G.QUEEN,r:G.ROOK,b:G.BISHOP,n:G.KNIGHT}[k.toLowerCase()]
   const m=t&&promo.list.find(m=>G.PROMO(m)===t)
   if(m){e.preventDefault();play(m)}
   return
  }
  if(k.startsWith('Arrow')){
   e.preventDefault()
   // 开始用方向键时，把焦点从按钮上拿开，回车才不会点到按钮
   if(document.activeElement instanceof HTMLButtonElement)document.activeElement.blur()
   if(kbd){
    const i=posOf(cur)
    let r=i>>3,col=i&7
    if(k==='ArrowUp')r=Math.max(0,r-1)
    if(k==='ArrowDown')r=Math.min(7,r+1)
    if(k==='ArrowLeft')col=Math.max(0,col-1)
    if(k==='ArrowRight')col=Math.min(7,col+1)
    cur=sqAt(r*8+col)
   }else if(sel>=0)cur=sel
   kbd=true;paint()
  }
  else if((k==='Enter'||k===' ')&&!(e.target instanceof HTMLButtonElement)){
   e.preventDefault()
   if(kbd&&!e.repeat)tapSq(cur)
  }
  else if(k==='z'||k==='Z')undo()
 }
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)

 open();fit()
 return{
  pause(){paused=true;clearTimeout(aiTimer);aiTimer=0;if(drag){endDrag();paint()}},
  resume(){paused=false;wake()},
  unmount(){
   clearTimeout(aiTimer);clearTimeout(showTimer);clearTimeout(confirmTimer)
   document.removeEventListener('keydown',onKey)
   window.removeEventListener('resize',fit)
  }
 }
}

RestAnytime.register({
 id:'chess',cat:'duo',name:'国际象棋',desc:'双人对弈，或和电脑下',
 // 怎么玩：每条依次是中文、英文、日文
 rules:[
  ['把对方的王将死（王被攻击又无处可逃）就赢。白方先走。','Checkmate the enemy king — attacked with no escape — to win. White moves first.','相手のキングをチェックメイト（攻撃されていて逃げ場がない状態）にすれば勝ちです。白が先に動きます。'],
  ['走法：车走直线，象走斜线，后直线斜线都能走，这三种都不能越过别的棋子；马走「日」字，可以越子；王每次走一格；兵向前走一格（第一步可以走两格），斜着向前吃子。','Moves: rooks go straight, bishops diagonally, the queen both ways, and none of them can jump. Knights move in an L and can jump. The king moves one square. Pawns move one square forward (two on their first move) and capture diagonally forward.','動き方：ルークは縦横、ビショップは斜め、クイーンは縦横斜めに進め、どれもほかの駒を飛び越えられません。ナイトは L 字に動き、飛び越えられます。キングは 1 マスずつ。ポーンは前に 1 マス（最初だけ 2 マスも可）進み、斜め前の駒を取ります。'],
  ['特殊走法都有：王车易位、吃过路兵、兵走到底线升变（后、车、象、马任选）。不能走完让自己的王被将军。','All the special moves are in: castling, en passant, and promotion to a queen, rook, bishop or knight on the last rank. You may not leave your own king in check.','特別な動きもすべてあります：キャスリング、アンパッサン、いちばん奥まで進んだポーンの昇格（クイーン・ルーク・ビショップ・ナイトから選ぶ）。自分のキングがチェックされる手は指せません。'],
  ['和棋自动判定：没被将军却无子可动（逼和）、子力不足以将死、五十回合没有吃子也没动兵、同一局面出现三次。','Draws are declared automatically: stalemate, insufficient material, fifty moves without a capture or pawn move, or the same position three times.','引き分けは自動で判定されます：ステイルメイト、駒不足、50 手のあいだ駒を取らずポーンも動かない、同じ局面が 3 回。'],
  ['可以两人同屏，也可以和电脑下（简单 / 普通），执白执黑都行。','Play two on one screen or against the computer (Easy / Normal), as White or Black.','2 人で 1 画面でも、コンピュータ（かんたん / ふつう）とも遊べます。白番・黒番を選べます。'],
  ['操作：点棋子再点目标格，或者直接拖过去；方向键移动光标，回车走子，Z 悔棋。','Controls: click a piece and then a square, or drag it there. Arrow keys move a cursor, Enter plays, Z takes back.','操作：駒をクリックしてから行き先のマスをクリック、またはドラッグ。矢印キーでカーソル、Enter で指す、Z で待った。']
 ],
 icon:[
  '................',
  '......#..#......',
  '.....#w##w#.....',
  '....#wwwwww##...',
  '...#wwwwwwwwr#..',
  '..#www#wwwwwwr#.',
  '.#wwwwwwwwwwwr#.',
  '.#wwwwwwwwwwwr#.',
  '.#ww###wwwwwwr#.',
  '..##..#wwwwwr#..',
  '.....#wwwwwwr#..',
  '....##########..',
  '....#wwwwwwww#..',
  '...#wwwwwwwwww#.',
  '...############.',
  '................'],
 status(){
  const d=load(),g=d.games[d.mode]
  if(g.moves.length>(d.mode==='ai'&&d.side==='b'?1:0)&&!g.counted)return t('进行中 · 第 {n} 回合',{n:Math.floor(g.moves.length/2)+1})
  if(d.mode==='duo'){const x=d.tally.duo;return x.w+x.b+x.d?t(x.d?'双人 白胜 {w} 黑胜 {b} 和 {d}':'双人 白胜 {w} 黑胜 {b}',x):''}
  const x=d.tally[d.level]
  return x.w+x.l+x.d?t(x.d?'{level} {w} 胜 {l} 负 {d} 平':'{level} {w} 胜 {l} 负',{level:t(LNAME[d.level]),w:x.w,l:x.l,d:x.d}):''
 },
 mount
})

RestAnytime.strings('chess',{
 en:{'国际象棋':'Chess',
  // 公共译文太长：窄屏上一行要放下模式、难度、状态，按钮是两列
  '放弃这局？':'Give up?','双人':'2P','对电脑':'vs CPU','电脑思考中…':'Thinking…','双人对弈，或和电脑下':'Two players, or play the computer',
  '执白':'White','执黑':'Black','模式':'Mode','难度':'Difficulty','执子':'Side',
  '将死':'Checkmate','逼和':'Stalemate','子力不足，无法将死':'Insufficient material','五十回合没有吃子或动兵':'50-move rule','同一局面出现三次':'Threefold repetition',
  '兵':'Pawn','马':'Knight','象':'Bishop','车':'Rook','后':'Queen','王':'King',
  '白兵':'white pawn','白马':'white knight','白象':'white bishop','白车':'white rook','白后':'white queen','白王':'white king',
  '黑兵':'black pawn','黑马':'black knight','黑象':'black bishop','黑车':'black rook','黑后':'black queen','黑王':'black king',
  '升变为':'Promote to','升变为后':'Promote to queen','升变为车':'Promote to rook','升变为象':'Promote to bishop','升变为马':'Promote to knight',
  '国际象棋棋盘':'Chessboard','看看棋盘':'View board','悔棋（Z）':'Take back (Z)','棋谱':'Moves','还没有走子':'No moves yet',
  '点棋子再点目标格，也可以拖过去':'Tap or drag a piece to move it','方向键 + 回车走子 · Z 悔棋':'Arrow keys + Enter · Z to take back',
  '这局下完或开新的一局后才能换':'Finish this game or start a new one to change this',
  '你赢了':'You win','电脑赢了':'CPU wins','白方胜':'White wins','黑方胜':'Black wins','白方胜！':'White wins!','黑方胜！':'Black wins!',
  '将军！轮到你':'Check!','白方走':'White to move','黑方走':'Black to move','白方走 · 将军':'White in check','黑方走 · 将军':'Black in check',
  '第 {n} 回合':'Move {n}','共 {n} 回合':'{n} moves','共 1 回合':'1 move',
  '双人战绩：白胜 {w} · 黑胜 {b} · 和 {d}':'2P: White {w} · Black {b} · Draws {d}','{level}战绩：{w} 胜 {l} 负 {d} 平':'{level} record: {w}W {l}L {d}D',
  '进行中 · 第 {n} 回合':'In progress · move {n}','双人 白胜 {w} 黑胜 {b}':'2P · White {w} · Black {b}','双人 白胜 {w} 黑胜 {b} 和 {d}':'2P · White {w} · Black {b} · Draws {d}',
  '{level} {w} 胜 {l} 负':'{level} · {w}W {l}L','{level} {w} 胜 {l} 负 {d} 平':'{level} · {w}W {l}L {d}D'},
 ja:{'国际象棋':'チェス',
  '放弃这局？':'やめますか？','双人':'対人戦','对电脑':'CPU戦','简单':'初級','普通':'中級','电脑思考中…':'CPU思考中…','双人对弈，或和电脑下':'ふたりで対局、またはコンピュータと',
  '执白':'白番','执黑':'黒番','模式':'モード','难度':'難易度','执子':'手番',
  '将死':'チェックメイト','逼和':'ステイルメイト','子力不足，无法将死':'駒不足','五十回合没有吃子或动兵':'50手ルール','同一局面出现三次':'同一局面3回',
  '兵':'ポーン','马':'ナイト','象':'ビショップ','车':'ルーク','后':'クイーン','王':'キング',
  '白兵':'白のポーン','白马':'白のナイト','白象':'白のビショップ','白车':'白のルーク','白后':'白のクイーン','白王':'白のキング',
  '黑兵':'黒のポーン','黑马':'黒のナイト','黑象':'黒のビショップ','黑车':'黒のルーク','黑后':'黒のクイーン','黑王':'黒のキング',
  '升变为':'プロモーション','升变为后':'クイーンにプロモーション','升变为车':'ルークにプロモーション','升变为象':'ビショップにプロモーション','升变为马':'ナイトにプロモーション',
  '国际象棋棋盘':'チェス盤','看看棋盘':'盤面を見る','悔棋（Z）':'待った（Z）','棋谱':'棋譜','还没有走子':'まだ指していません',
  '点棋子再点目标格，也可以拖过去':'タップかドラッグで駒を動かす','方向键 + 回车走子 · Z 悔棋':'矢印キー + Enter · Z で待った',
  '这局下完或开新的一局后才能换':'この対局が終わるか、新しいゲームを始めると変更できます',
  '你赢了':'あなたの勝ち','电脑赢了':'CPUの勝ち','白方胜':'白の勝ち','黑方胜':'黒の勝ち','白方胜！':'白の勝ち！','黑方胜！':'黒の勝ち！',
  '将军！轮到你':'チェック！','白方走':'白の番','黑方走':'黒の番','白方走 · 将军':'白の番·チェック','黑方走 · 将军':'黒の番·チェック',
  '第 {n} 回合':'{n}手目','共 {n} 回合':'{n}手','共 1 回合':'1手',
  '双人战绩：白胜 {w} · 黑胜 {b} · 和 {d}':'対人戦：白 {w}勝 · 黒 {b}勝 · {d}分','{level}战绩：{w} 胜 {l} 负 {d} 平':'{level}の戦績：{w}勝 {l}敗 {d}分',
  '进行中 · 第 {n} 回合':'プレイ中 · {n}手目','双人 白胜 {w} 黑胜 {b}':'対人戦 · 白 {w}勝 黒 {b}勝','双人 白胜 {w} 黑胜 {b} 和 {d}':'対人戦 · 白 {w}勝 黒 {b}勝 {d}分',
  '{level} {w} 胜 {l} 负':'{level} {w}勝{l}敗','{level} {w} 胜 {l} 负 {d} 平':'{level} {w}勝{l}敗{d}分'}
})
})()
