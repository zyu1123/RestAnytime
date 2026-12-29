// 点灯：按一格，它和上下左右四格的灯一起切换；把灯全部关掉就赢。出题和求解在 lights-gen.js。
;(()=>{
"use strict"
const L=LightsGen
const SIZES=[[4,'4×4'],[5,'5×5'],[6,'6×6']]
const NAME=Object.fromEntries(SIZES)
// 12×12 的小灯泡：亮着是黄的，灭了只剩轮廓
const BULB=[
 '............',
 '....####....',
 '...#yyyy#...',
 '..#yywyyy#..',
 '..#ywyyyy#..',
 '..#yyyyyy#..',
 '..#yyyyyy#..',
 '...#yyyy#...',
 '....#mm#....',
 '....####....',
 '.....##.....',
 '............']
const ON={'#':'var(--ink)',y:'var(--yellow)',w:'var(--lt-hl)',m:'var(--mid)'}
const OFF={'#':'var(--line)',y:'var(--soft)',w:'var(--soft)',m:'var(--line)'}
const fmt=ms=>{
 const s=Math.floor(ms/1000)
 return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')
}
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{}
const int=v=>Number.isFinite(+v)&&+v>0?Math.floor(+v):0
const load=()=>obj(RestAnytime.store.get('lights',null))
// 主页卡片上的状态不在 mount 里，用自己的范围查译文
const t=(s,v)=>RestAnytime.t(s,v,'lights')
// 「最少 7 步」这种：数字用大字、其余用小字。按译文里 {n} 的位置拆成前后两段
const numLabel=(text,num)=>{
 const [a='',b='']=text.split('{n}').map(s=>s.trim())
 return (a?'<span class="g-label">'+a+'</span>':'')+num+(b?'<span class="g-label">'+b+'</span>':'')
}
const bits=(s,n)=>typeof s==='string'&&s.length===n*n&&/^[01]+$/.test(s)
// 存档里的一局：开局和当前盘面都得是合法的 0/1 串，开局得解得开
function valid(g,n){
 return!!g&&typeof g==='object'&&bits(g.start,n)&&bits(g.board,n)&&g.start.includes('1')&&!!L.solve(Uint8Array.from(g.start,Number),n)
}

function mount(root,api){
 const t=api.t
 const data=load()
 data.games=obj(data.games);data.stats=obj(data.stats)
 let n=NAME[data.size]?+data.size:5
 let game,board=new Uint8Array(0),min=0,cells=[],cur=-1,kb=false,hint=-1,won=false,wasWon=false,newBest=false
 let paused=document.hidden,lastTick=performance.now(),confirming=false,confirmTimer=0
 const icons={}

 const el=document.createElement('div')
 el.className='game lt'
 el.innerHTML=
  '<div class="g-top lt-top"><div class="seg" role="tablist" aria-label="'+t('大小')+'">'+
   SIZES.map(([k,name])=>'<button role="tab" data-size="'+k+'">'+name+'</button>').join('')+
  '</div><span class="lt-min">'+numLabel(t('最少 {n} 步'),'<b class="g-num"></b>')+'</span></div>'+
  '<div class="lt-wrap"><div class="lt-board" role="grid" aria-label="'+t('点灯棋盘')+'"></div>'+
   '<div class="g-over" hidden><div><strong>'+t('全灭了！')+'</strong><b></b><p></p><button class="btn primary" data-act="again">'+t('再来一题')+'</button></div></div></div>'+
  '<div class="lt-side">'+
   '<p class="lt-stats"><span class="g-label">'+t('步数')+'</span><b class="g-num lt-moves">0</b><span class="g-label">'+t('用时')+'</span><b class="g-num lt-clock">00:00</b></p>'+
   '<div class="lt-tools">'+
    '<button class="btn big" data-act="hint" title="'+t('标出最少步数解法里的一格（H）')+'">'+t('提示')+'</button>'+
    '<button class="btn big" data-act="restart" title="'+t('回到开局（R）')+'">'+t('重来')+'</button>'+
    '<button class="btn big lt-new" data-act="new">'+t('新的一题')+'</button>'+
   '</div>'+
   '<p class="lt-tally"></p>'+
   '<p class="lt-help">'+t('把灯全部关掉')+'<br>'+t('方向键移动 · 空格按 · H 提示')+'</p>'+
  '</div>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const grid=q('.lt-board'),over=q('.g-over'),newBtn=q('.lt-new'),clock=q('.lt-clock')

 const stat=()=>{
  const s=obj(data.stats[n])
  data.stats[n]=s
  s.solved=int(s.solved);s.perfect=int(s.perfect);s.best=int(s.best)
  return s
 }
 function fresh(){
  const g=L.generate(n),s=Array.from(g.board).join('')
  return{start:s,board:s,moves:0,elapsed:0,hints:0}
 }
 function save(){
  data.size=n
  if(game)game.board=Array.from(board).join('')
  api.store.set('lights',data)
 }
 function open(size){
  tick()
  n=size
  if(!valid(data.games[n],n))data.games[n]=fresh()
  game=data.games[n]
  game.moves=int(game.moves);game.elapsed=+game.elapsed>0?+game.elapsed:0;game.hints=int(game.hints)
  board=Uint8Array.from(game.board,Number)
  min=L.solve(Uint8Array.from(game.start,Number),n).length
  won=!board.includes(1);wasWon=won;newBest=false
  cur=-1;kb=false;hint=-1
  grid.replaceChildren();cells=[]
  for(let i=0;i<n*n;i++){
   const b=document.createElement('button')
   b.className='lt-cell';b.dataset.i=i;b.tabIndex=-1
   grid.append(b);cells.push(b)
  }
  cancelConfirm();save();fit()
 }

 // ----- 操作 -----
 function press(i){
  if(won||i<0||i>=n*n)return
  tick()
  L.press(board,n,i)
  game.moves++;hint=-1
  if(!board.includes(1)){
   won=true
   const s=stat()
   s.solved++
   if(!game.hints){
    if(game.moves===min)s.perfect++
    if(!s.best||game.elapsed<s.best){newBest=!!s.best;s.best=Math.round(game.elapsed)}
   }
   api.sfx('win')
  }else api.sfx(board[i]?'tap':'note')
  cancelConfirm();save();paint()
 }
 function showHint(){
  if(won)return
  const sol=L.solve(board,n)
  if(!sol||!sol.length)return
  // 优先提示键盘光标所在的格（如果它正好在解里），否则取第一格
  hint=sol.includes(cur)?cur:sol[0]
  game.hints++
  api.sfx('note');save();paint()
 }
 function restart(){
  if(won||game.board===game.start&&!game.moves)return
  board=Uint8Array.from(game.start,Number);game.moves=0;hint=-1
  api.sfx('erase');save();paint()
 }
 function newGame(){
  data.games[n]=null
  open(n);api.sfx('open')
 }
 function cancelConfirm(){
  clearTimeout(confirmTimer);confirming=false
  newBtn.textContent=t('新的一题');newBtn.classList.remove('warn')
 }

 // ----- 绘制 -----
 function paint(){
  const size=parseInt(el.style.getPropertyValue('--ic'))||36
  const ic=k=>icons[k+size]||(icons[k+size]=api.icon(BULB,size,k==='on'?ON:OFF))
  for(let i=0;i<n*n;i++){
   const c=cells[i],on=board[i]===1
   const cls='lt-cell'+(on?' on':'')+(i===hint?' hint':'')+(kb&&i===cur?' cur':'')
   if(c.className!==cls||c.dataset.ic!==String(size)){c.className=cls;c.innerHTML=ic(on?'on':'off');c.dataset.ic=size}
   c.setAttribute('aria-label',t(on?(i===hint?'第 {r} 行第 {c} 列，亮，提示按这里':'第 {r} 行第 {c} 列，亮'):(i===hint?'第 {r} 行第 {c} 列，灭，提示按这里':'第 {r} 行第 {c} 列，灭'),{r:(i/n|0)+1,c:i%n+1}))
  }
  for(const b of el.querySelectorAll('.seg button'))b.setAttribute('aria-selected',String(+b.dataset.size===n))
  q('.lt-min b').textContent=min
  q('.lt-moves').textContent=game.moves
  clock.textContent=fmt(game.elapsed)
  q('[data-act=hint]').disabled=won
  q('[data-act=restart]').disabled=won||!game.moves
  const s=stat()
  q('.lt-tally').textContent=s.solved?t('{size} 已解 {n} 题',{size:NAME[n],n:s.solved})+' · '+t('完美 {n}',{n:s.perfect})+(s.best?' · '+t('最佳 {time}',{time:fmt(s.best)}):''):''
  over.hidden=!won
  if(!won&&over.contains(document.activeElement))document.activeElement.blur()
  if(won){
   over.querySelector('b').textContent=t(game.moves===1?'1 步 · {time}':'{n} 步 · {time}',{n:game.moves,time:fmt(game.elapsed)})
   over.querySelector('p').textContent=game.hints?t('最少 {n} 步',{n:min})+' · '+t('用了提示，不计入最佳'):
    (game.moves===min?t('正好最少步数，完美！'):t('最少 {n} 步',{n:min}))+(newBest?' · '+t('新的最佳用时'):'')
  }
  if(won&&!wasWon)over.querySelector('button').focus({preventScroll:true})
  wasWon=won
 }
 function fit(){
  const W=root.clientWidth,H=root.clientHeight
  if(!W||!H)return
  const wide=W>=680&&H>=400
  const help=matchMedia('(hover:none)').matches?0:48
  const availW=wide?W-24-28-212:W-24,availH=wide?H-44-48:H-44-48-12-24-12-40-12-18-help
  const gap=4,frame=2*gap+4
  const cap=n===4?80:n===5?72:64
  const c=Math.max(32,Math.min(cap,Math.floor((Math.min(availW,availH)-frame-(n-1)*gap)/n)))
  const bw=n*c+(n-1)*gap+frame
  el.style.setProperty('--c',c+'px')
  el.style.setProperty('--n',n)
  el.style.setProperty('--bw',bw+'px')
  el.style.setProperty('--sw',Math.max(bw,Math.min(availW,372))+'px')
  el.style.setProperty('--ic',Math.max(12,Math.floor((c-8)/12)*12)+'px')
  el.classList.toggle('wide',wide)
  paint()
 }

 // ----- 计时：按了第一下才开始，暂停时不走 -----
 const ticking=()=>!!game&&!won&&game.moves>0
 function tick(){
  const now=performance.now()
  if(!paused&&ticking()){
   game.elapsed+=now-lastTick
   const s=fmt(game.elapsed)
   if(clock.textContent!==s)clock.textContent=s
  }
  lastTick=now
 }
 let beats=0
 const timer=setInterval(()=>{tick();if(++beats%20===0&&!paused&&ticking())save()},250)

 // ----- 事件 -----
 grid.addEventListener('click',e=>{
  const c=e.target.closest('.lt-cell')
  if(!c)return
  if(e.detail)kb=false
  cur=+c.dataset.i
  press(cur)
 })
 el.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]')
  if(!b)return
  const act=b.dataset.act
  if(act==='hint')showHint()
  else if(act==='restart')restart()
  else if(act==='again')newGame()
  else if(act==='new'){
   if(won||!game.moves||confirming)newGame()
   else{
    confirming=true;newBtn.textContent=t('放弃这题？');newBtn.classList.add('warn')
    confirmTimer=setTimeout(cancelConfirm,3000)
   }
  }
  if(e.detail)b.blur()
 })
 q('.seg').addEventListener('click',e=>{
  const b=e.target.closest('[data-size]')
  if(b&&+b.dataset.size!==n){open(+b.dataset.size);api.sfx('tap')}
  if(b&&e.detail)b.blur()
 })
 function onKey(e){
  if(e.metaKey||e.ctrlKey||e.altKey)return
  const k=e.key
  const onBtn=!!(e.target&&e.target.closest&&e.target.closest('button'))&&!grid.contains(e.target)
  if(k.startsWith('Arrow')){
   e.preventDefault()
   if(won)return
   if(!kb||cur<0){kb=true;if(cur<0)cur=(n>>1)*n+(n>>1)}
   else{
    let r=cur/n|0,c=cur%n
    if(k==='ArrowUp')r=Math.max(0,r-1)
    if(k==='ArrowDown')r=Math.min(n-1,r+1)
    if(k==='ArrowLeft')c=Math.max(0,c-1)
    if(k==='ArrowRight')c=Math.min(n-1,c+1)
    cur=r*n+c
   }
   paint()
  }else if((k===' '||k==='Enter')&&!onBtn){
   e.preventDefault()
   if(won){if(k==='Enter')newGame();return}
   if(!kb||cur<0){kb=true;if(cur<0)cur=(n>>1)*n+(n>>1);paint()}
   else press(cur)
  }else if(k==='h'||k==='H')showHint()
  else if((k==='r'||k==='R')&&!e.repeat)restart()
 }
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)

 open(n)
 return{
  pause(){tick();paused=true;save()},
  resume(){lastTick=performance.now();paused=false},
  unmount(){
   tick();save()
   clearInterval(timer);clearTimeout(confirmTimer)
   document.removeEventListener('keydown',onKey)
   window.removeEventListener('resize',fit)
  }
 }
}

RestAnytime.register({
 id:'lights',name:'点灯',desc:'一按亮灭一片，把灯全关掉',
 // 怎么玩：每条依次是中文、英文、日文
 rules:[
  ['把所有的灯都关掉就过关。','Turn every light off to solve the puzzle.','すべてのライトを消せばクリアです。'],
  ['按一盏灯，它自己和上下左右相邻的灯会一起变：亮的灭，灭的亮。','Pressing a light flips it and the lights directly above, below, left and right of it: on becomes off, off becomes on.','ライトを押すと、そのライトと上下左右のとなりのライトが一緒に切り替わります（ついていれば消え、消えていればつきます）。'],
  ['顶上的「最少 N 步」是这道题最少要按几下。正好用这么多步、又没用提示，记一次「完美」。','"Par N" at the top is the fewest presses this puzzle needs. Solving it in exactly that many, without a hint, counts as Perfect.','上の「最少 N 手」は、この問題に必要な最少の回数です。ヒントなしでちょうどその回数で解くと「パーフェクト」になります。'],
  ['「提示」会框出最少步数解法里该按的一盏灯；用过提示就不计入完美和最佳用时。','Hint frames one light from the shortest solution. Using a hint rules out both Perfect and a best time.','「ヒント」は最短の解き方で押すライトを 1 つ枠で示します。使うとパーフェクトにもベストタイムにもなりません。'],
  ['有 4×4、5×5、6×6 三种大小。操作：点灯；方向键移动，空格按下，H 提示，R 重来。','Three sizes: 4×4, 5×5 and 6×6. Controls: click a light. Arrow keys move, Space presses, H gives a hint, R restarts.','大きさは 4×4・5×5・6×6。操作：ライトをクリック。矢印キーで移動、スペースで押す、H でヒント、R でやり直し。']
 ],
 icon:[
  '................',
  '.......y........',
  '..y....y....y...',
  '...y.......y....',
  '......####......',
  '.....#yyyy#.....',
  '....#yywyyy#....',
  '.yy.#ywyyyy#.yy.',
  '....#yyyyyy#....',
  '....#yyyyyy#....',
  '.....#yyyy#.....',
  '......#mm#......',
  '......####......',
  '.......##.......',
  '................',
  '................'],
 status(){
  const d=load(),k=NAME[d.size]?+d.size:5,g=obj(obj(d.games)[k])
  const m=int(g.moves)
  if(valid(g,k)&&m&&g.board.includes('1'))return t(m===1?'进行中 · {size} 1 步':'进行中 · {size} {n} 步',{size:NAME[k],n:m})
  const n=SIZES.reduce((a,[x])=>a+int(obj(obj(d.stats)[x]).solved),0)
  return n?t(n===1?'已解 1 题':'已解 {n} 题',{n}):''
 },
 mount
})

// 译文：键是中文原文。手机上三个工具按钮挤在一行，日文的「新的一题」「放弃这题？」用短的说法
RestAnytime.strings('lights',{
 en:{
  '点灯':'Switch Off','一按亮灭一片，把灯全关掉':'Each tap flips a cross of lights. Turn them all off.',
  '大小':'Size','最少 {n} 步':'Par {n}','点灯棋盘':'Lights','全灭了！':'All off!','再来一题':'Next puzzle',
  '标出最少步数解法里的一格（H）':'Mark one cell of the shortest solution (H)','回到开局（R）':'Back to the start (R)',
  '新的一题':'New puzzle','放弃这题？':'Give up?',
  '把灯全部关掉':'Turn all the lights off','方向键移动 · 空格按 · H 提示':'Arrows\u00a0move\u00a0· Space\u00a0presses\u00a0· H\u00a0for\u00a0a\u00a0hint',
  '第 {r} 行第 {c} 列，亮':'Row {r}, column {c}, on','第 {r} 行第 {c} 列，灭':'Row {r}, column {c}, off',
  '第 {r} 行第 {c} 列，亮，提示按这里':'Row {r}, column {c}, on, hint: press here','第 {r} 行第 {c} 列，灭，提示按这里':'Row {r}, column {c}, off, hint: press here',
  '{size} 已解 {n} 题':'{size} · {n} solved','完美 {n}':'Perfect {n}','最佳 {time}':'Best {time}',
  '{n} 步 · {time}':'{n} moves · {time}','1 步 · {time}':'1 move · {time}',
  '用了提示，不计入最佳':'Hint used, not counted toward best','正好最少步数，完美！':'Fewest possible moves. Perfect!','新的最佳用时':'New best time',
  '进行中 · {size} {n} 步':'In progress · {size} · {n} moves','进行中 · {size} 1 步':'In progress · {size} · 1 move',
  '已解 {n} 题':'{n} solved','已解 1 题':'1 solved'
 },
 ja:{
  '点灯':'消灯パズル','一按亮灭一片，把灯全关掉':'押すと十字に切り替わる。ライトを全部消そう',
  '大小':'サイズ','最少 {n} 步':'最少 {n} 手','点灯棋盘':'盤面','全灭了！':'全部消えた！','再来一题':'次の問題',
  '标出最少步数解法里的一格（H）':'最短手順で押すマスを1つ表示（H）','回到开局（R）':'最初の状態に戻す（R）',
  '新的一题':'別の問題','放弃这题？':'やめる？',
  '把灯全部关掉':'ライトを全部消そう','方向键移动 · 空格按 · H 提示':'矢印キーで移動\u00a0· スペースで押す\u00a0· H\u00a0でヒント',
  '第 {r} 行第 {c} 列，亮':'{r} 行 {c} 列、点灯','第 {r} 行第 {c} 列，灭':'{r} 行 {c} 列、消灯',
  '第 {r} 行第 {c} 列，亮，提示按这里':'{r} 行 {c} 列、点灯、ヒント：ここを押す','第 {r} 行第 {c} 列，灭，提示按这里':'{r} 行 {c} 列、消灯、ヒント：ここを押す',
  '{size} 已解 {n} 题':'{size} クリア {n} 問','完美 {n}':'パーフェクト {n}','最佳 {time}':'ベスト {time}',
  '{n} 步 · {time}':'{n} 手 · {time}','1 步 · {time}':'1 手 · {time}',
  '用了提示，不计入最佳':'ヒントを使ったのでベスト記録なし','正好最少步数，完美！':'最少手数でクリア。パーフェクト！','新的最佳用时':'ベストタイム更新',
  '进行中 · {size} {n} 步':'プレイ中 · {size} {n} 手','进行中 · {size} 1 步':'プレイ中 · {size} 1 手',
  '已解 {n} 题':'{n} 問クリア','已解 1 题':'1 問クリア'
 }
})
})()
