// 围棋：两人在同一台设备上轮流下，9 路 / 13 路各存一盘。规则和数子在 go-gen.js。
;(()=>{
"use strict"
const R=GoRules
const tr=(s,v)=>RestAnytime.t(s,v,'go')
const SIZES=[[9,'9 路'],[13,'13 路']]
const LETTERS='ABCDEFGHJKLMN'
// 日文的目数习惯写成「3目半」「半目」：译文里用 {moku}
const moku=d=>d%1?(d<1?'半目':Math.floor(d)+'目半'):d+'目'
// 显示用的文字：每种说法一整句，方便翻译
const TO_PLAY={1:'黑方走',2:'白方走'},PASSED={1:'黑方停了一手',2:'白方停了一手'},WON={1:'黑胜',2:'白胜'},WON_BY={1:'黑胜 {n} 目',2:'白胜 {n} 目'}
const WHY={ko:'打劫：先在别处下一手',suicide:'禁入点：这里没有气'}

// ---------- 像素棋子：直径 d 个像素的圆片。黑子实心带一个高光点，白子空心描边 ----------
// 颜色走 .go 上的变量：深色模式下黑子仍是深色、白子仍是浅色
const PAL={'#':'var(--go-b)',h:'var(--go-bh)',o:'var(--go-wo)',w:'var(--go-w)',r:'var(--red)'}
function rects(rows){
 let out=''
 rows.forEach((row,y)=>{
  for(let x=0;x<row.length;){
   const ch=row[x]
   let n=1
   while(row[x+n]===ch)n++
   if(PAL[ch])out+='<rect x="'+x+'" y="'+y+'" width="'+n+'" height="1" fill="'+PAL[ch]+'"/>'
   x+=n
  }
 })
 return out
}
function disc(color,d,mark){
 const r=d/2,inside=(x,y)=>x>=0&&y>=0&&x<d&&y<d&&(x+.5-r)**2+(y+.5-r)**2<=r*r
 const g=Math.floor(d*.3),rows=[]
 for(let y=0;y<d;y++){
  let row=''
  for(let x=0;x<d;x++){
   if(!inside(x,y)){row+='.';continue}
   const edge=!inside(x-1,y)||!inside(x+1,y)||!inside(x,y-1)||!inside(x,y+1)
   if(mark&&(x===r-1||x===r)&&(y===r-1||y===r))row+='r'
   else if(color===1)row+=x===g&&y===g?'h':'#'
   else row+=edge?'o':'w'
  }
  rows.push(row)
 }
 return rows
}
// 数子时空点上的归属标记：4×4 的小方块
function marker(color,d){
 const o=(d-4)/2,rows=[]
 for(let y=0;y<d;y++){
  let row=''
  for(let x=0;x<d;x++){
   const ix=x-o,iy=y-o
   if(ix<0||iy<0||ix>3||iy>3){row+='.';continue}
   row+=color===1?'#':ix===0||iy===0||ix===3||iy===3?'o':'w'
  }
  rows.push(row)
 }
 return rows
}
// kind：1/2 棋子；mark 最后一手；dead 标成死子（淡一些）；own 空点或死子上的归属
function art(kind,d,px,mark,dead,own){
 let out=''
 if(kind)out+=dead?'<g opacity=".4">'+rects(disc(kind,d,false))+'</g>':rects(disc(kind,d,mark))
 if(own&&(!kind||dead))out+=rects(marker(own,d))
 return '<svg xmlns="http://www.w3.org/2000/svg" class="px" width="'+d*px+'" height="'+d*px+'" viewBox="0 0 '+d+' '+d+'" aria-hidden="true">'+out+'</svg>'
}

// ---------- 存档：当前路数、坐标开关、每种路数一盘棋（棋谱）+ 战绩 ----------
function loadGame(n,raw){
 const g=raw&&typeof raw==='object'?raw:{}
 const s=R.create(n)
 if(Array.isArray(g.moves))for(const m of g.moves){
  if(s.passes>=2||!Number.isInteger(m)||!R.play(s,m).ok)break
 }
 const scoring=s.passes>=2
 const dead=scoring&&Array.isArray(g.dead)?[...new Set(g.dead.filter(i=>Number.isInteger(i)&&i>=0&&i<n*n&&s.b[i]))]:[]
 const done=scoring&&g.done&&typeof g.done==='object'&&Number.isFinite(g.done.b)&&Number.isFinite(g.done.w)?{b:g.done.b,w:g.done.w}:null
 return{moves:s.moves.slice(),dead,done,counted:!!(done&&g.counted)}
}
function load(){
 const raw=RestAnytime.store.get('go',null),d=raw&&typeof raw==='object'?raw:{}
 const out={size:d.size===13?13:9,coords:d.coords===true,games:{},tally:{}}
 for(const [n] of SIZES){
  out.games[n]=loadGame(n,d.games&&d.games[n])
  const t=d.tally&&typeof d.tally==='object'&&d.tally[n]&&typeof d.tally[n]==='object'?d.tally[n]:{}
  const k=v=>Number.isInteger(v)&&v>0?v:0
  out.tally[n]={b:k(t.b),w:k(t.w)}
 }
 return out
}

function mount(root,api){
 const data=load()
 let N=data.size,game,st,dead=new Set(),sc=null
 let cells=[],cur=0,kbd=false,c=26,dia=12,px=2,panel=false
 let confirming=false,confirmTimer=0,flash='',flashTimer=0,showTimer=0

 const el=document.createElement('div')
 el.className='game go'
 el.innerHTML=
  '<div class="g-top go-top"><div class="seg" role="tablist" aria-label="'+tr('棋盘大小')+'">'+
   SIZES.map(([n,t])=>'<button role="tab" data-size="'+n+'">'+tr(t)+'</button>').join('')+'</div>'+
   '<button class="btn go-coord" data-act="coords" aria-pressed="false" title="'+tr('显示坐标')+'">'+tr('坐标')+'</button></div>'+
  '<div class="go-boardwrap"><div class="go-frame"><div class="go-letters" aria-hidden="true"></div><div class="go-nums" aria-hidden="true"></div>'+
   '<div class="go-board" role="grid" aria-label="'+tr('围棋棋盘')+'"><svg class="px go-lines" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"></svg></div></div>'+
   '<div class="g-over" hidden><div><strong></strong><b></b><p></p><div class="go-overbtns"><button class="btn primary" data-act="again">'+tr('再来一局')+'</button><button class="btn" data-act="peek">'+tr('看看棋盘')+'</button></div></div></div></div>'+
  '<div class="go-side">'+
   '<div class="go-status"><span class="go-chip"></span><span class="g-num go-turn"></span><span class="g-label go-info"></span></div>'+
   '<div class="go-tools"><button class="btn big" data-act="a1"></button><button class="btn big" data-act="a2"></button><button class="btn big go-new" data-act="new">'+tr('新的一局')+'</button></div>'+
   '<p class="go-tally"></p>'+
   '<p class="go-help">'+tr('连续两次停一手后数子')+'<br>'+tr('方向键 + 回车落子')+'<br>'+tr('P 停一手 · Z 悔棋')+'</p>'+
  '</div>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const board=q('.go-board'),lines=q('.go-lines'),overEl=q('.g-over'),newBtn=q('.go-new')
 const a1=q('[data-act=a1]'),a2=q('[data-act=a2]')

 const phase=()=>game.done?'over':st.passes>=2?'score':'play'
 function save(){
  data.size=N
  game.moves=st.moves.slice();game.dead=[...dead]
  api.store.set('go',data)
 }
 // 换路数或读档：从棋谱重建
 function open(n){
  N=n;game=data.games[n]
  st=R.replay(N,game.moves)
  dead=new Set(game.dead)
  cur=(N*N)>>1;panel=!!game.done
  cells=[]
  board.querySelectorAll('.go-pt').forEach(x=>x.remove())
  for(let i=0;i<N*N;i++){
   const p=document.createElement('div')
   p.className='go-pt';p.dataset.i=i
   board.append(p);cells.push(p)
  }
  rescore();cancelConfirm();setFlash('')
  if(game.done&&!game.counted)count()
  fit()
 }
 function rescore(){sc=phase()==='play'?null:R.score(N,st.b,dead)}

 // ----- 操作 -----
 function tap(i){
  const ph=phase()
  if(ph==='over')return
  if(ph==='score'){
   if(!st.b[i])return
   // 点一块棋：整块标成死子 / 恢复
   const g=R.group(st.b,N,i).stones,on=!dead.has(i)
   for(const k of g)on?dead.add(k):dead.delete(k)
   api.sfx(on?'erase':'tap');rescore();save();paint()
   return
  }
  const r=R.play(st,i)
  if(!r.ok){
   if(WHY[r.why]){api.sfx('bad');setFlash(tr(WHY[r.why]))}
   return
  }
  cancelConfirm();setFlash('')
  api.sfx(r.captured.length?'note':'tap')
  save();paint()
 }
 function pass(){
  if(phase()!=='play')return
  cancelConfirm();setFlash('')
  R.play(st,-1);dead=new Set()
  if(st.passes>=2){api.sfx('open');rescore()}else api.sfx('tap')
  save();paint()
 }
 function confirmScore(){
  if(phase()!=='score')return
  rescore()
  game.done={b:sc.black,w:sc.white};game.counted=false
  count();save();paint()
 }
 function count(){
  if(!game.done||game.counted)return
  const t=data.tally[N]
  if(game.done.b>game.done.w+R.KOMI)t.b++;else t.w++
  game.counted=true
  api.sfx('win')
  panel=false
  clearTimeout(showTimer);showTimer=setTimeout(()=>{panel=true;paint()},500)
 }
 function undo(){
  const ph=phase()
  if(ph==='over'||!st.moves.length)return
  // 数子时悔棋 = 收回最后一次停一手，接着下
  const moves=st.moves.slice(0,-1)
  st=R.replay(N,moves);dead=new Set();rescore()
  cancelConfirm();setFlash('')
  api.sfx('erase');save();paint()
 }
 function newGame(){
  clearTimeout(showTimer)
  data.games[N]=game={moves:[],dead:[],done:null,counted:false}
  st=R.create(N);dead=new Set();sc=null;panel=false
  cancelConfirm();setFlash('');api.sfx('open');save();paint()
 }
 function cancelConfirm(){
  clearTimeout(confirmTimer);confirming=false
  newBtn.textContent=tr('新的一局');newBtn.classList.remove('warn')
 }
 function setFlash(t){
  clearTimeout(flashTimer);flash=t
  if(t)flashTimer=setTimeout(()=>{flash='';paint()},1800)
 }

 // ----- 绘制 -----
 function paint(){
  const ph=phase(),last=ph==='play'?st.last:-1,own=sc?sc.owner:null
  for(let i=0;i<N*N;i++){
   const v=st.b[i],dd=v&&dead.has(i),o=own?own[i]:0
   const key=v||o?v+'.'+(i===last?1:0)+(dd?1:0)+o+'.'+dia+'.'+px:''
   const p=cells[i]
   if(p.dataset.k!==key){p.dataset.k=key;p.innerHTML=key?art(v,dia,px,i===last,dd,o):''}
   p.className='go-pt'+(v?' s':'')+(kbd&&i===cur&&ph!=='over'?' cur':'')
  }
  board.className='go-board '+ph+(ph==='play'?' t'+st.turn:'')
  for(const b of el.querySelectorAll('[data-size]'))b.setAttribute('aria-selected',String(+b.dataset.size===N))
  const cb=q('.go-coord');cb.classList.toggle('on',data.coords);cb.setAttribute('aria-pressed',String(data.coords))

  const chip=q('.go-chip'),turn=q('.go-turn'),info=q('.go-info')
  const res=game.done?{b:game.done.b,w:game.done.w}:sc?{b:sc.black,w:sc.white}:null
  const win=res?(res.b>res.w+R.KOMI?1:2):0
  if(ph==='play'){
   chip.innerHTML=art(st.turn,10,2,false,false,0)
   turn.textContent=tr(TO_PLAY[st.turn])
   const prev=st.moves[st.moves.length-1]
   info.textContent=flash||(prev===-1?tr(PASSED[3-st.turn]):tr('提子 黑 {b} · 白 {w}',{b:st.caps[1],w:st.caps[2]}))
  }else{
   chip.innerHTML=ph==='over'?art(win,10,2,false,false,0):''
   turn.textContent=tr(ph==='over'?WON[win]:'数子')
   info.textContent=ph==='score'?tr('点棋子标记死子'):''
   if(res)info.textContent+=(info.textContent?' · ':'')+tr('黑 {b} · 白 {w}',res)
  }
  info.classList.toggle('bad',!!flash)
  chip.hidden=!chip.innerHTML

  a1.textContent=tr(ph==='score'?'确认':'停一手')
  a1.title=tr(ph==='score'?'按标记数子，结束这局':'停一手（P）')
  a1.classList.toggle('primary',ph==='score')
  a1.disabled=ph==='over'
  a2.textContent=tr(ph==='score'?'继续下':'悔棋')
  a2.title=tr(ph==='score'?'收回停一手，接着下':'悔棋（Z）')
  a2.disabled=ph==='over'||!st.moves.length
  const t=data.tally[N]
  q('.go-tally').textContent=tr('{n} 路战绩：黑 {b} 胜 · 白 {w} 胜',{n:N,...t})

  overEl.hidden=!(ph==='over'&&panel)
  if(ph==='over'){
   const diff=Math.abs(res.b-res.w-R.KOMI)
   overEl.querySelector('strong').textContent=tr(WON_BY[win],{n:diff,moku:moku(diff)})
   overEl.querySelector('b').textContent=tr('黑 {b} · 白 {w}',res)
   overEl.querySelector('p').textContent=tr('白贴 {k} 目 · 黑 {b} 胜 白 {w} 胜',{k:R.KOMI,moku:moku(R.KOMI),...t})
  }
 }
 // 一个交叉点占 c×c（偶数像素），线画在正中；棋子按 2～4 倍放大
 function fit(){
  const W=root.clientWidth,H=root.clientHeight
  if(!W||!H)return
  const g=data.coords?16:0,wide=W>=720&&H>=440
  const below=matchMedia('(hover:none)').matches?156:184
  let v=wide?Math.min((W-24-28-212-4-g)/N,(H-44-4-g)/N):Math.min((W-24-4-g)/N,(H-44-48-below-g)/N)
  v=Math.floor(v/2)*2
  c=Math.max(20,Math.min(N===9?52:36,v))
  px=c>=44?4:c>=32?3:2;dia=Math.max(6,Math.floor((c-2)/(2*px))*2)
  el.style.setProperty('--c',c+'px')
  el.style.setProperty('--n',N)
  el.style.setProperty('--g',g+'px')
  el.style.setProperty('--w',(c*N+4+g)+'px')
  el.classList.toggle('wide',wide)
  el.classList.toggle('coords',!!g)
  const size=c*N,h=c/2,s=c>=36?6:4
  let out=''
  for(let k=0;k<N;k++){
   out+='<rect x="'+(k*c+h-1)+'" y="'+(h-1)+'" width="2" height="'+(size-c+2)+'"/>'
   out+='<rect x="'+(h-1)+'" y="'+(k*c+h-1)+'" width="'+(size-c+2)+'" height="2"/>'
  }
  for(const [x,y] of R.STARS[N])out+='<rect x="'+(x*c+h-s/2)+'" y="'+(y*c+h-s/2)+'" width="'+s+'" height="'+s+'"/>'
  lines.setAttribute('width',size);lines.setAttribute('height',size)
  lines.setAttribute('viewBox','0 0 '+size+' '+size)
  lines.innerHTML=out
  q('.go-letters').innerHTML=g?[...LETTERS.slice(0,N)].map(x=>'<span>'+x+'</span>').join(''):''
  q('.go-nums').innerHTML=g?Array.from({length:N},(_,k)=>'<span>'+(N-k)+'</span>').join(''):''
  paint()
 }

 // ----- 事件 -----
 board.addEventListener('click',e=>{
  const p=e.target.closest('.go-pt')
  if(!p)return
  kbd=false;cur=+p.dataset.i;tap(cur);paint()
 })
 el.addEventListener('click',e=>{
  const sz=e.target.closest('[data-size]')
  if(sz){
   if(+sz.dataset.size!==N){api.sfx('tap');clearTimeout(showTimer);open(+sz.dataset.size);save()}
   return
  }
  const a=e.target.closest('[data-act]')
  if(!a||a.disabled)return
  const act=a.dataset.act,ph=phase()
  if(act==='coords'){data.coords=!data.coords;api.sfx('tap');save();fit()}
  else if(act==='a1'){if(ph==='play')pass();else confirmScore()}
  else if(act==='a2')undo()
  else if(act==='again')newGame()
  else if(act==='peek'){panel=false;paint()}
  else if(act==='new'){
   if(ph==='over'||!st.moves.length||confirming){newGame();return}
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
  else if((k==='p'||k==='P')&&!e.repeat)pass()
  else if(k==='z'||k==='Z')undo()
 }
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)

 open(N)
 return{
  pause(){},
  resume(){},
  unmount(){
   clearTimeout(confirmTimer);clearTimeout(flashTimer);clearTimeout(showTimer)
   document.removeEventListener('keydown',onKey)
   window.removeEventListener('resize',fit)
  }
 }
}

RestAnytime.register({
 id:'go',cat:'duo',name:'围棋',desc:'两人对弈，9 路 / 13 路',
 // 怎么玩：每条依次是中文、英文、日文
 rules:[
  ['两人轮流在交叉点上落子，黑先。棋盘可以选 9 路或 13 路。','Two players take turns placing stones on the intersections; Black goes first. Choose a 9×9 or 13×13 board.','2 人で交互に、線の交点へ石を置きます。黒が先手です。盤は 9路 か 13路 を選べます。'],
  ['棋子紧邻的空交叉点是它的「气」，连在一起的棋子共用气。气全被对方堵住，整块棋就被提走。','The empty points directly next to a stone are its liberties, and connected stones share theirs. A group whose liberties are all taken by the opponent is captured and removed.','石のすぐ隣の空いた交点を「呼吸点」といい、つながった石は呼吸点を共有します。呼吸点をすべて相手にふさがれた石は取られ、盤から除かれます。'],
  ['禁入点：不能下在落下去就没有气的地方，除非这一手能提掉对方的子。','You may not play where your stone would have no liberties, unless the move captures something.','置いた石に呼吸点がなくなる場所には打てません（相手の石を取れる場合は別です）。'],
  ['打劫：对方刚提了你一个子，你不能马上在原处提回来，要先在别处下一手。','Ko: right after a single stone of yours is captured, you may not take back on the same point straight away — play somewhere else first.','コウ：石を 1 つ取られた直後に、同じ場所ですぐ取り返すことはできません。先に別の場所へ 1 手打ちます。'],
  ['没有地方可下时按「停一手」（P）。双方连续停一手就进入数子：点棋子把死子标出来，再按「确认」。','With nothing useful left to play, press Pass (P). After two passes in a row comes scoring: click stones to mark the dead ones, then press Confirm.','打つところがなくなったら「パス」（P）。2 人が続けてパスすると計算に入ります。死んでいる石をクリックして印を付け、「確定」を押します。'],
  ['胜负按数子法算：自己的活子，加上只被自己围住的空点；白方另加 7.5，所以不会和棋。两边都挨着的空点不算谁的，停手之前先把它们填上。','Scoring is by area: your living stones plus the empty points only you surround. White gets 7.5 extra, so there are no draws. Empty points touching both colours count for nobody, so fill them before passing.','勝敗は中国ルールで決めます：自分の生きている石と、自分の石だけで囲んだ空点の合計です。白に 7.5 が加算されるので引き分けはありません。両方の色に接する空点はどちらにも数えないので、パスの前に埋めておきましょう。'],
  ['操作：点交叉点落子；方向键 + 回车落子，Z 悔棋。只有两人同屏，没有电脑对手。','Controls: click a point to play. Arrow keys + Enter play, Z takes back. Two players on one screen only — there is no computer opponent.','操作：交点をクリックして打つ。矢印キーと Enter で打つ、Z で待った。2 人で 1 画面のみで、コンピュータの相手はありません。']
 ],
 icon:[
  '...m..####...m..',
  '...m.######..m..',
  '...m.##w###..m..',
  'mmmmm######mmmmm',
  '...m.######..m..',
  '.####.####.####.',
  '#wwww#..m.######',
  '#wwww#..m.##w###',
  '#wwww#mmmm######',
  '#wwww#..m.######',
  '.####.####.####.',
  '...m.#wwww#..m..',
  '...m.#wwww#..m..',
  'mmmmm#wwww#mmmmm',
  '...m.#wwww#..m..',
  '...m..####...m..'],
 status(){
  const d=load(),g=d.games[d.size]
  if(g.moves.length&&!g.done)return tr('进行中 · {n} 路 第 {m} 手',{n:d.size,m:g.moves.length})
  const t=d.tally[d.size]
  return t.b+t.w?tr('{n} 路 黑 {b} 胜 · 白 {w} 胜',{n:d.size,...t}):''
 },
 mount
})

RestAnytime.strings('go',{
 en:{
  '围棋':'Go','两人对弈，9 路 / 13 路':'Two players · 9×9 or 13×13','围棋棋盘':'Go board',
  '棋盘大小':'Board size','9 路':'9×9','13 路':'13×13','显示坐标':'Show coordinates','坐标':'Coordinates','看看棋盘':'View board',
  '连续两次停一手后数子':'Two passes in a row end the game for scoring','方向键 + 回车落子':'Arrow keys + Enter to place','P 停一手 · Z 悔棋':'P to pass · Z to take back',
  '打劫：先在别处下一手':'Ko: play elsewhere first','禁入点：这里没有气':'Illegal move: no liberties here',
  '黑方走':'Black to play','白方走':'White to play','黑方停了一手':'Black passed','白方停了一手':'White passed',
  '提子 黑 {b} · 白 {w}':'Captures: Black {b} · White {w}',
  '黑胜':'Black wins','白胜':'White wins','数子':'Scoring','点棋子标记死子':'Tap stones to mark them dead','黑 {b} · 白 {w}':'Black {b} · White {w}',
  '确认':'Confirm','停一手':'Pass','按标记数子，结束这局':'Count with these marks and end the game','停一手（P）':'Pass (P)',
  '继续下':'Keep playing','收回停一手，接着下':'Take back the pass and keep playing','悔棋（Z）':'Take back (Z)',
  '{n} 路战绩：黑 {b} 胜 · 白 {w} 胜':'{n}×{n} record: Black {b} W · White {w} W',
  '黑胜 {n} 目':'Black wins by {n}','白胜 {n} 目':'White wins by {n}','白贴 {k} 目 · 黑 {b} 胜 白 {w} 胜':'Komi {k} · Black {b} W · White {w} W',
  '进行中 · {n} 路 第 {m} 手':'In progress · {n}×{n} · Move {m}','{n} 路 黑 {b} 胜 · 白 {w} 胜':'{n}×{n} · Black {b} W · White {w} W'
 },
 ja:{
  '围棋':'囲碁','两人对弈，9 路 / 13 路':'ふたりで対局 · 9路／13路','围棋棋盘':'碁盤',
  '棋盘大小':'盤のサイズ','9 路':'9路','13 路':'13路','显示坐标':'座標を表示','坐标':'座標','看看棋盘':'盤面を見る',
  '连续两次停一手后数子':'2回続けてパスすると終局して計算','方向键 + 回车落子':'矢印キー + Enter で打つ','P 停一手 · Z 悔棋':'P でパス · Z で待った',
  '打劫：先在别处下一手':'コウ：先にほかの場所に打ってください','禁入点：这里没有气':'着手禁止点：呼吸点がありません',
  '黑方走':'黒番','白方走':'白番','黑方停了一手':'黒がパスしました','白方停了一手':'白がパスしました',
  '提子 黑 {b} · 白 {w}':'アゲハマ 黒 {b} · 白 {w}',
  '黑胜':'黒の勝ち','白胜':'白の勝ち','数子':'計算','点棋子标记死子':'石をタップして死に石を指定','黑 {b} · 白 {w}':'黒 {b} · 白 {w}',
  '确认':'確定','停一手':'パス','按标记数子，结束这局':'この指定で計算して終局','停一手（P）':'パス（P）',
  '继续下':'対局を続ける','收回停一手，接着下':'パスを取り消して対局を続ける','悔棋（Z）':'待った（Z）',
  '{n} 路战绩：黑 {b} 胜 · 白 {w} 胜':'{n}路の戦績：黒 {b}勝 · 白 {w}勝',
  '黑胜 {n} 目':'黒の{moku}勝ち','白胜 {n} 目':'白の{moku}勝ち','白贴 {k} 目 · 黑 {b} 胜 白 {w} 胜':'コミ{moku} · 黒 {b}勝 · 白 {w}勝',
  '进行中 · {n} 路 第 {m} 手':'プレイ中 · {n}路 · {m}手目','{n} 路 黑 {b} 胜 · 白 {w} 胜':'{n}路 黒 {b}勝 · 白 {w}勝'
 }
})
})()
