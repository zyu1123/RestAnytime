// 记忆翻牌：翻开两张一样的就算找到一对。
;(()=>{
"use strict"
// [存档用的 id, 名字, 列, 行]
const SIZES=[['4x3','4×3',4,3],['4x4','4×4',4,4],['6x4','6×4',6,4]]
const NAME=Object.fromEntries(SIZES),DIM=Object.fromEntries(SIZES.map(s=>[s[0],[s[2],s[3]]]))
// 牌面：12×12 的小像素画
const FACES=[
 [ // 爱心
  '............',
  '..###..###..',
  '.#rrr##rrr#.',
  '#rwrrrrrrrr#',
  '#rwrrrrrrrr#',
  '#rrrrrrrrrr#',
  '.#rrrrrrrr#.',
  '..#rrrrrr#..',
  '...#rrrr#...',
  '....#rr#....',
  '.....##.....',
  '............'],
 [ // 星星
  '.....##.....',
  '....#yy#....',
  '....#yy#....',
  '#####yy#####',
  '#yyyyyyyyyy#',
  '.#yyyyyyyy#.',
  '..#yyyyyy#..',
  '..#yyyyyy#..',
  '.#yyy##yyy#.',
  '.#yy#..#yy#.',
  '.###....###.',
  '............'],
 [ // 苹果
  '......##....',
  '.....#g#....',
  '..##.#.##...',
  '.#rr###rr#..',
  '#rrrrrrrrr#.',
  '#rwrrrrrrr#.',
  '#rwrrrrrrr#.',
  '#rrrrrrrrr#.',
  '#rrrrrrrrr#.',
  '.#rrrrrrr#..',
  '..#rr#rr#...',
  '...##.##....'],
 [ // 樱桃
  '.......###..',
  '......#gg#..',
  '.....#.##...',
  '....#..#....',
  '...#...#....',
  '..###..###..',
  '.#rrr##rrr#.',
  '#rwrr##wrr#.',
  '#rrrr##rrr#.',
  '#rrrr##rrr#.',
  '.####..###..',
  '............'],
 [ // 钥匙
  '............',
  '............',
  '..####......',
  '.#yyyy#.....',
  '#yy##yy#....',
  '#y#..#y#####',
  '#y#..#yyyyy#',
  '#yy##yy#y#y#',
  '.#yyyy##.#.#',
  '..####......',
  '............',
  '............'],
 [ // 蘑菇
  '....####....',
  '..##rrrr##..',
  '.#rwwrrrrr#.',
  '#rrwwrrrwwr#',
  '#rrrrrrrwwr#',
  '#rwwrrrrrrr#',
  '############',
  '...#wwww#...',
  '...#wwww#...',
  '...#wwww#...',
  '....####....',
  '............'],
 [ // 猫
  '.#........#.',
  '#m#......#m#',
  '#mm######mm#',
  '#mmmmmmmmmm#',
  '#mmmmmmmmmm#',
  '#mm#mmmm#mm#',
  '#mm#mmmm#mm#',
  '#mmmmrrmmmm#',
  '#mmm#mm#mmm#',
  '.#mmm##mmm#.',
  '..########..',
  '............'],
 [ // 花
  '....###.....',
  '...#rrr#....',
  '.###rrr###..',
  '#rrr#y#rrr#.',
  '#rrr#y#rrr#.',
  '.###rrr###..',
  '...#rrr#....',
  '....###.....',
  '.....#..##..',
  '.....#.#gg#.',
  '.....##gg#..',
  '.....###....'],
 [ // 月亮
  '....####....',
  '..##yyy#....',
  '.#yyy##.....',
  '.#yy#.......',
  '#yyy#.......',
  '#yyy#.......',
  '#yyy#.......',
  '#yyyy#....#.',
  '.#yyy##..##.',
  '.#yyyyy##y#.',
  '..##yyyyy#..',
  '....#####...'],
 [ // 闪电
  '.....######.',
  '....#yyyy#..',
  '....#yyy#...',
  '...#yyy#....',
  '...#yy#####.',
  '..#yyyyyyy#.',
  '..####yyy#..',
  '.....#yy#...',
  '....#yy#....',
  '....#y#.....',
  '...#y#......',
  '...##.......'],
 [ // 树
  '.....##.....',
  '....#gg#....',
  '...#gggg#...',
  '..#gggggg#..',
  '...#gggg#...',
  '..#gggggg#..',
  '.#gggggggg#.',
  '..#gggggg#..',
  '.#gggggggg#.',
  '#gggggggggg#',
  '#####mm#####',
  '....####....'],
 [ // 宝石
  '............',
  '..########..',
  '.#bwwbbbbb#.',
  '#bwbbbbbbbb#',
  '############',
  '#bbbbbbbbbb#',
  '.#bbbbbbbb#.',
  '..#bbbbbb#..',
  '...#bbbb#...',
  '....#bb#....',
  '.....##.....',
  '............'],
 [ // 茶杯
  '...#..#.....',
  '....#..#....',
  '...#..#.....',
  '............',
  '#########...',
  '#bbbbbbb###.',
  '#bwbbbbb#.#.',
  '#bwbbbbb#.#.',
  '#bbbbbbb###.',
  '.#bbbbb#....',
  '..#####.....',
  '###########.'],
 [ // 小屋
  '.....##.....',
  '....#rr#....',
  '...#rrrr#...',
  '..#rrrrrr#..',
  '.#rrrrrrrr#.',
  '############',
  '.#wwwwwwww#.',
  '.#w##ww##w#.',
  '.#w##ww#mw#.',
  '.#wwwww#mw#.',
  '.#wwwww#mw#.',
  '.##########.'],
 [ // 雨伞
  '.....##.....',
  '...##bb##...',
  '.##bbbbbb##.',
  '#bbbbbbbbbb#',
  '#bbbbbbbbbb#',
  '############',
  '.....##.....',
  '.....##.....',
  '.....##.....',
  '.....##..#..',
  '.....##..#..',
  '......###...'],
 [ // 音符
  '....#######.',
  '....#######.',
  '....#.....#.',
  '....#.....#.',
  '....#.....#.',
  '....#.....#.',
  '..###...###.',
  '.#bb#..#bb#.',
  '#bbb#.#bbb#.',
  '#bbb#.#bbb#.',
  '.###...###..',
  '............'],
 [ // 太阳
  '.....##.....',
  '.#...##...#.',
  '..#......#..',
  '....####....',
  '...#yyyy#...',
  '##.#yyyy#.##',
  '##.#yyyy#.##',
  '...#yyyy#...',
  '....####....',
  '..#......#..',
  '.#...##...#.',
  '.....##.....'],
 [ // 小鱼
  '............',
  '............',
  '...####.....',
  '.##gggg##..#',
  '#gggggggg##g',
  '#g#gggggggg#',
  '#gggggggg##g',
  '.##gggg##..#',
  '...####.....',
  '............',
  '............',
  '............']
]
const BACK=[
 '............',
 '.....mm.....',
 '....m..m....',
 '...m....m...',
 '..m..mm..m..',
 '.m..m..m..m.',
 '.m..m..m..m.',
 '..m..mm..m..',
 '...m....m...',
 '....m..m....',
 '.....mm.....',
 '............']
const fmt=ms=>{
 const s=Math.floor(ms/1000)
 return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')
}
const int=v=>Number.isFinite(+v)&&+v>0?Math.floor(+v):0
const load=()=>{
 const d=RestAnytime.store.get('memory',null)
 return d&&typeof d==='object'&&!Array.isArray(d)?d:{}
}
// 存档要对得上：张数正确、每种牌面正好两张、“已找到”成对出现
function valid(g,n){
 if(!g||typeof g!=='object'||!Array.isArray(g.cards)||g.cards.length!==n)return false
 if(typeof g.found!=='string'||!new RegExp('^[01]{'+n+'}$').test(g.found))return false
 const seen={}
 for(let i=0;i<n;i++){
  const c=g.cards[i]
  if(!Number.isInteger(c)||c<0||c>=FACES.length)return false
  ;(seen[c]=seen[c]||[]).push(i)
 }
 return Object.values(seen).every(p=>p.length===2&&g.found[p[0]]===g.found[p[1]])
}
const okBest=b=>!!b&&typeof b==='object'&&int(b.moves)>0
// 主页卡片上的状态不在 mount 里，用自己的范围查译文
const t=(s,v)=>RestAnytime.t(s,v,'memory')
// 「12 步」这种：数字用大字、单位用小字。按译文里 {n} 的位置拆成前后两段（英文是 Moves 12）
const numLabel=(text,num)=>{
 const [a='',b='']=text.split('{n}').map(s=>s.trim())
 return (a?'<span class="g-label">'+a+'</span>':'')+num+(b?'<span class="g-label">'+b+'</span>':'')
}

function mount(root,api){
 const t=api.t
 const data=load()
 data.games=data.games&&typeof data.games==='object'?data.games:{}
 data.best=data.best&&typeof data.best==='object'?data.best:{}
 let size=DIM[data.size]?data.size:'4x4'
 let game,found=[],open=[],hideTimer=0,cols=4,icon=48
 let paused=document.hidden,lastTick=performance.now(),newBest=false
 let confirming=false,confirmTimer=0

 const el=document.createElement('div')
 el.className='game mm'
 el.innerHTML=
  '<div class="g-top"><div class="seg" role="tablist" aria-label="'+t('大小')+'">'+
   SIZES.map(([k,n])=>'<button role="tab" data-size="'+k+'">'+n+'</button>').join('')+
  '</div><span class="mm-stats">'+numLabel(t('{n} 步'),'<b class="g-num mm-moves">0</b>')+'<b class="g-num mm-clock" aria-label="'+t('用时')+'">00:00</b></span></div>'+
  '<div class="mm-wrap"><div class="mm-board" role="grid" aria-label="'+t('牌桌')+'"></div>'+
   '<div class="g-over" hidden><div><strong>'+t('完成！')+'</strong><b></b><p></p><button class="btn primary mm-again">'+t('再来一局')+'</button></div></div></div>'+
  '<div class="g-top"><span class="g-label mm-best"></span><button class="btn big mm-new">'+t('新的一局')+'</button></div>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const board=q('.mm-board'),clock=q('.mm-clock'),newBtn=q('.mm-new')
 let cards=[],shown=[]

 function fresh(){
  const [c,r]=DIM[size],n=c*r
  // 从全部牌面里随机挑一半张数，每种两张，再洗牌
  const pool=FACES.map((_,i)=>i)
  for(let i=pool.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[pool[i],pool[j]]=[pool[j],pool[i]]}
  const deck=pool.slice(0,n/2).flatMap(f=>[f,f])
  for(let i=n-1;i>0;i--){const j=Math.random()*(i+1)|0;[deck[i],deck[j]]=[deck[j],deck[i]]}
  return{cards:deck,found:'0'.repeat(n),moves:0,elapsed:0,done:false}
 }
 function save(){
  data.size=size
  if(game)game.found=found.map(Number).join('')
  api.store.set('memory',data)
 }
 function openSize(s){
  tick()
  clearTimeout(hideTimer);open=[]
  size=s
  const n=DIM[s][0]*DIM[s][1]
  if(!valid(data.games[s],n))data.games[s]=fresh()
  game=data.games[s]
  game.moves=int(game.moves);game.elapsed=+game.elapsed>0?+game.elapsed:0
  found=[...game.found].map(c=>c==='1')
  game.done=found.every(Boolean)
  newBest=false
  board.replaceChildren()
  cards=game.cards.map((_,i)=>{
   const b=document.createElement('button')
   b.className='mm-card';b.dataset.i=i;b.tabIndex=i?-1:0
   board.append(b)
   return b
  })
  shown=new Array(n).fill(null)
  cancelConfirm();save();fit();paint()
 }

 // ----- 操作 -----
 const ticking=()=>!!game&&!game.done&&(game.moves>0||open.length>0)
 function hide(){
  clearTimeout(hideTimer)
  if(open.length===2){open=[];paint()}
 }
 function flip(i){
  if(game.done||found[i]||open.includes(i))return
  if(open.length===2)hide()
  tick()
  open.push(i)
  if(open.length<2){api.sfx('tap');paint();return}
  game.moves++
  const [a,b]=open
  if(game.cards[a]===game.cards[b]){
   found[a]=found[b]=true;open=[]
   if(found.every(Boolean)){
    game.done=true
    const best=data.best[size]
    if(!okBest(best)||game.moves<best.moves||(game.moves===best.moves&&game.elapsed<(+best.time||Infinity))){
     data.best[size]={moves:game.moves,time:Math.round(game.elapsed)};newBest=true
    }
    api.sfx('win')
   }else api.sfx('note')
  }else{
   api.sfx('tap')
   hideTimer=setTimeout(hide,800)
  }
  cancelConfirm();save();paint()
 }
 function newGame(){
  data.games[size]=null
  openSize(size);api.sfx('open')
 }
 function cancelConfirm(){
  clearTimeout(confirmTimer);confirming=false
  newBtn.textContent=t('新的一局');newBtn.classList.remove('warn')
 }

 // ----- 绘制 -----
 function paint(){
  for(let i=0;i<cards.length;i++){
   const up=found[i]||open.includes(i),face=up?game.cards[i]:-1,key=face+'/'+icon
   if(shown[i]!==key){
    shown[i]=key
    cards[i].innerHTML=api.icon(up?FACES[face]:BACK,icon)
   }
   cards[i].className='mm-card'+(found[i]?' mm-found':up?' mm-up':'')
   cards[i].setAttribute('aria-label',t(found[i]?'第 {n} 张，已配对':up?'第 {n} 张，已翻开':'第 {n} 张',{n:i+1}))
  }
  for(const b of el.querySelectorAll('.seg button'))b.setAttribute('aria-selected',String(b.dataset.size===size))
  q('.mm-moves').textContent=game.moves
  clock.textContent=fmt(game.elapsed)
  const best=data.best[size]
  q('.mm-best').textContent=okBest(best)?t('最佳 {n} 步 · {time}',{n:best.moves,time:fmt(+best.time||0)}):''
  q('.g-over').hidden=!game.done
  if(game.done){
   q('.g-over b').textContent=t('{n} 步 · {time}',{n:game.moves,time:fmt(game.elapsed)})
   q('.g-over p').textContent=newBest?t('新的最佳成绩！'):okBest(best)?t('最佳 {n} 步',{n:best.moves}):''
  }
 }
 function fit(){
  const W=root.clientWidth,H=root.clientHeight
  if(!W||!H||!game)return
  const [C,R]=DIM[size]
  // 横着摆和竖着摆各算一次，哪个牌更大用哪个
  const side=(c,r)=>Math.floor(Math.min((W-24-3-(c-1)*8)/c,(H-44-36-12-12-40-(r-1)*8)/r))
  const wide=side(C,R),tall=side(R,C)
  cols=tall>wide?R:C
  const c=Math.max(44,Math.min(120,Math.max(wide,tall)))
  const bw=cols*c+(cols-1)*8
  icon=Math.max(24,Math.floor((c-14)/12)*12)
  el.style.setProperty('--c',c+'px')
  el.style.setProperty('--n',cols)
  el.style.setProperty('--bw',bw+'px')
  // 整体不比上面那排控件窄；宽度的奇偶和牌桌、窗口对齐，居中才不会落在半个像素上
  let w=Math.max(bw,Math.min(308,W-24))
  if((w-bw)%2)w--
  el.style.setProperty('--w',w+'px')
  el.style.paddingLeft=(W-w)%2?'13px':''
  paint()
 }

 // ----- 计时：翻开第一张才开始，暂停时不走 -----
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
 board.addEventListener('click',e=>{
  const c=e.target.closest('.mm-card')
  if(c)flip(+c.dataset.i)
 })
 q('.seg').addEventListener('click',e=>{
  const b=e.target.closest('[data-size]')
  if(b&&b.dataset.size!==size){openSize(b.dataset.size);api.sfx('tap')}
 })
 newBtn.onclick=()=>{
  if(game.done||!game.moves||confirming){newGame();return}
  confirming=true;newBtn.textContent=t('放弃这局？');newBtn.classList.add('warn')
  confirmTimer=setTimeout(cancelConfirm,3000)
 }
 q('.mm-again').onclick=newGame
 // 方向键在牌之间移动焦点，回车 / 空格翻牌（按钮自带）
 function onKey(e){
  if(e.metaKey||e.ctrlKey||e.altKey||!e.key.startsWith('Arrow'))return
  e.preventDefault()
  if(game.done)return
  const n=cards.length
  let i=cards.indexOf(document.activeElement)
  if(i<0)i=0
  else{
   const r=i/cols|0,c=i%cols
   if(e.key==='ArrowLeft'&&c>0)i--
   if(e.key==='ArrowRight'&&c<cols-1&&i+1<n)i++
   if(e.key==='ArrowUp'&&r>0)i-=cols
   if(e.key==='ArrowDown'&&i+cols<n)i+=cols
  }
  cards.forEach((b,k)=>{b.tabIndex=k===i?0:-1})
  cards[i].focus({preventScroll:true})
 }
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)

 openSize(size)
 return{
  pause(){tick();paused=true;hide();save()},
  resume(){lastTick=performance.now();paused=false},
  unmount(){
   tick();save()
   clearInterval(timer);clearTimeout(hideTimer);clearTimeout(confirmTimer)
   document.removeEventListener('keydown',onKey)
   window.removeEventListener('resize',fit)
  }
 }
}

RestAnytime.register({
 id:'memory',name:'记忆翻牌',desc:'翻开两张一样的牌',
 // 怎么玩：每条依次是中文、英文、日文
 rules:[
  ['所有的牌一开始都背面朝上。每次翻开两张：图案一样就留着，不一样就翻回去。','All cards start face down. Turn over two at a time: a matching pair stays open, a mismatch turns back.','カードはすべて裏向きです。1 回に 2 枚めくり、同じ絵ならそのまま、違えば裏に戻ります。'],
  ['把所有的牌都配成对就完成。翻两张算一步，步数越少越好。','Match every pair to finish. Each two cards count as one move — fewer is better.','全部のペアをそろえれば完成です。2 枚で 1 手と数え、手数が少ないほど好成績です。'],
  ['有 4×3、4×4、6×4 三种大小。操作：点牌翻开；也可以用方向键选牌、回车翻开。','Three sizes: 4×3, 4×4 and 6×4. Controls: click a card to flip it, or choose with the arrow keys and press Enter.','大きさは 4×3・4×4・6×4。操作：カードをクリック。矢印キーで選んで Enter でもめくれます。']
 ],
 icon:[
  '................',
  '.######..######.',
  '.#wwww#..#mmmm#.',
  '.#wrrw#..#mmmm#.',
  '.#wrrw#..#mmmm#.',
  '.#wwww#..#mmmm#.',
  '.######..######.',
  '................',
  '................',
  '.######..######.',
  '.#mmmm#..#wwww#.',
  '.#mmmm#..#wrrw#.',
  '.#mmmm#..#wrrw#.',
  '.#mmmm#..#wwww#.',
  '.######..######.',
  '................'],
 status(){
  const d=load(),k=DIM[d.size]?d.size:'4x4',g=d.games&&d.games[k],b=d.best&&d.best[k]
  const m=int(g&&g.moves)
  if(valid(g,DIM[k][0]*DIM[k][1])&&m&&g.found.includes('0'))return t(m===1?'进行中 · {size} 1 步':'进行中 · {size} {n} 步',{size:NAME[k],n:m})
  return okBest(b)?t('最佳 · {size} {n} 步',{size:NAME[k],n:b.moves}):''
 },
 mount
})

// 译文：键是中文原文。「放弃这局？」和最佳成绩挤在一行，用短一点的说法
RestAnytime.strings('memory',{
 en:{
  '记忆翻牌':'Memory Match','翻开两张一样的牌':'Flip over matching pairs',
  '大小':'Size','牌桌':'Cards','{n} 步':'Moves {n}','放弃这局？':'Give up?',
  '第 {n} 张':'Card {n}','第 {n} 张，已配对':'Card {n}, matched','第 {n} 张，已翻开':'Card {n}, face up',
  '最佳 {n} 步 · {time}':'Best: {n} moves · {time}','{n} 步 · {time}':'{n} moves · {time}',
  '新的最佳成绩！':'New best!','最佳 {n} 步':'Best: {n} moves',
  '进行中 · {size} {n} 步':'In progress · {size} · {n} moves','进行中 · {size} 1 步':'In progress · {size} · 1 move',
  '最佳 · {size} {n} 步':'Best · {size} · {n} moves'
 },
 ja:{
  '记忆翻牌':'神経衰弱','翻开两张一样的牌':'同じ絵のカードをそろえよう',
  '大小':'サイズ','牌桌':'カード','{n} 步':'{n} 手','放弃这局？':'やめますか？',
  '第 {n} 张':'カード {n}','第 {n} 张，已配对':'カード {n}、ペア成立','第 {n} 张，已翻开':'カード {n}、表向き',
  '最佳 {n} 步 · {time}':'ベスト {n} 手 · {time}','{n} 步 · {time}':'{n} 手 · {time}',
  '新的最佳成绩！':'ベスト更新！','最佳 {n} 步':'ベスト {n} 手',
  '进行中 · {size} {n} 步':'プレイ中 · {size} {n} 手','进行中 · {size} 1 步':'プレイ中 · {size} 1 手',
  '最佳 · {size} {n} 步':'ベスト · {size} {n} 手'
 }
})
})()
