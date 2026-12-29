// 数字华容道：把数字滑回 1、2、3… 的顺序，空格留在右下角。
;(()=>{
"use strict"
const SIZES=[[3,'3×3'],[4,'4×4'],[5,'5×5']]
const NAME=Object.fromEntries(SIZES)
const fmt=ms=>{
 const s=Math.floor(ms/1000)
 return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')
}
const int=v=>Number.isFinite(+v)&&+v>0?Math.floor(+v):0
const load=()=>{
 const d=RestAnytime.store.get('slide',null)
 return d&&typeof d==='object'&&!Array.isArray(d)?d:{}
}
const solved=t=>t.every((v,i)=>v===(i+1)%t.length)
// 存档里的盘面必须是 0…n²-1 的一个排列，而且确实解得开
function solvable(t,n){
 let inv=0
 const a=t.filter(Boolean)
 for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++)if(a[i]>a[j])inv++
 return n%2?inv%2===0:(inv+n-(t.indexOf(0)/n|0))%2===1
}
function valid(g,n){
 if(!g||typeof g!=='object'||!Array.isArray(g.tiles)||g.tiles.length!==n*n)return false
 const seen=new Set(g.tiles)
 return seen.size===n*n&&g.tiles.every(v=>Number.isInteger(v)&&v>=0&&v<n*n)&&solvable(g.tiles,n)
}
// 从排好的样子出发随机走很多步合法的移动，所以一定解得开
function shuffle(n){
 const t=Array.from({length:n*n},(_,i)=>(i+1)%(n*n))
 let gap=n*n-1,last=-1
 do{
  for(let k=0;k<n*n*40;k++){
   const r=gap/n|0,c=gap%n,opts=[]
   if(r>0)opts.push(gap-n)
   if(r<n-1)opts.push(gap+n)
   if(c>0)opts.push(gap-1)
   if(c<n-1)opts.push(gap+1)
   const pick=opts.filter(o=>o!==last)
   const to=pick[Math.random()*pick.length|0]
   t[gap]=t[to];t[to]=0;last=gap;gap=to
  }
 }while(solved(t)||t.filter((v,i)=>v&&v===i+1).length>n)
 return t
}
const okBest=b=>!!b&&typeof b==='object'&&int(b.moves)>0
// 主页卡片上的状态不在 mount 里，用自己的范围查译文
const t=(s,v)=>RestAnytime.t(s,v,'slide')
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
 let n=NAME[data.size]?+data.size:4
 let game,tiles=[],els=[]
 let paused=document.hidden,lastTick=performance.now(),newBest=false
 let confirming=false,confirmTimer=0

 const el=document.createElement('div')
 el.className='game sl'
 el.innerHTML=
  '<div class="g-top"><div class="seg" role="tablist" aria-label="'+t('大小')+'">'+
   SIZES.map(([k,name])=>'<button role="tab" data-size="'+k+'">'+name+'</button>').join('')+
  '</div><span class="sl-stats">'+numLabel(t('{n} 步'),'<b class="g-num sl-moves">0</b>')+'<b class="g-num sl-clock" aria-label="'+t('用时')+'">00:00</b></span></div>'+
  '<div class="sl-wrap"><div class="sl-board" role="grid" aria-label="'+t('华容道棋盘')+'"></div>'+
   '<div class="g-over" hidden><div><strong>'+t('完成！')+'</strong><b></b><p></p><button class="btn primary sl-again">'+t('再来一局')+'</button></div></div></div>'+
  '<div class="g-top"><span class="g-label sl-best"></span><button class="btn big sl-new">'+t('新的一局')+'</button></div>'+
  '<p class="sl-help">'+t('点数字，或用方向键把它推进空格')+'</p>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const board=q('.sl-board'),clock=q('.sl-clock'),newBtn=q('.sl-new')

 const fresh=()=>({tiles:shuffle(n),moves:0,elapsed:0,done:false})
 function save(){
  data.size=n
  if(game)game.tiles=tiles.slice()
  api.store.set('slide',data)
 }
 function openSize(size){
  tick()
  n=size
  if(!valid(data.games[n],n))data.games[n]=fresh()
  game=data.games[n]
  game.moves=int(game.moves);game.elapsed=+game.elapsed>0?+game.elapsed:0
  tiles=game.tiles.slice()
  game.done=solved(tiles)
  newBest=false
  board.replaceChildren()
  els=[]
  for(let v=1;v<n*n;v++){
   const b=document.createElement('button')
   b.className='sl-tile';b.dataset.v=v;b.textContent=v;b.tabIndex=-1
   board.append(b);els[v]=b
  }
  cancelConfirm();save();fit();paint()
 }

 // ----- 操作 -----
 // 点第 i 格：它和空格同一行或同一列时，连同中间的数字一起朝空格挪一格
 function slideAt(i){
  if(game.done||i<0||i>=n*n)return false
  const gap=tiles.indexOf(0)
  if(i===gap)return false
  const sameRow=(i/n|0)===(gap/n|0),sameCol=i%n===gap%n
  if(!sameRow&&!sameCol)return false
  tick()
  const d=sameRow?(i<gap?-1:1):(i<gap?-n:n)
  let k=0
  for(let p=gap;p!==i;p+=d){tiles[p]=tiles[p+d];k++}
  tiles[i]=0
  game.moves+=k
  if(solved(tiles)){
   game.done=true
   const best=data.best[n]
   if(!okBest(best)||game.moves<best.moves||(game.moves===best.moves&&game.elapsed<(+best.time||Infinity))){
    data.best[n]={moves:game.moves,time:Math.round(game.elapsed)};newBest=true
   }
   api.sfx('win')
  }else api.sfx('tap')
  cancelConfirm();save();paint()
  return true
 }
 function newGame(){
  data.games[n]=null
  openSize(n);api.sfx('open')
 }
 function cancelConfirm(){
  clearTimeout(confirmTimer);confirming=false
  newBtn.textContent=t('新的一局');newBtn.classList.remove('warn')
 }

 // ----- 绘制 -----
 function paint(){
  tiles.forEach((v,i)=>{
   if(!v)return
   const b=els[v]
   b.style.gridArea=((i/n|0)+1)+'/'+(i%n+1)
   b.className='sl-tile'+(v===i+1?' sl-ok':'')
   b.setAttribute('aria-label',t('{v}，第 {r} 行第 {c} 列',{v,r:(i/n|0)+1,c:i%n+1}))
  })
  for(const b of el.querySelectorAll('.seg button'))b.setAttribute('aria-selected',String(+b.dataset.size===n))
  q('.sl-moves').textContent=game.moves
  clock.textContent=fmt(game.elapsed)
  const best=data.best[n]
  q('.sl-best').textContent=okBest(best)?t(best.moves===1?'最佳 1 步 · {time}':'最佳 {n} 步 · {time}',{n:best.moves,time:fmt(+best.time||0)}):''
  q('.g-over').hidden=!game.done
  if(game.done){
   q('.g-over b').textContent=t(game.moves===1?'1 步 · {time}':'{n} 步 · {time}',{n:game.moves,time:fmt(game.elapsed)})
   q('.g-over p').textContent=newBest?t('新的最佳成绩！'):okBest(best)?t(best.moves===1?'最佳 1 步':'最佳 {n} 步',{n:best.moves}):''
  }
 }
 function fit(){
  const W=root.clientWidth,H=root.clientHeight
  if(!W||!H)return
  const help=matchMedia('(hover:none)').matches?0:30
  const frame=4*n+8,cap=n===3?128:n===4?104:88
  const c=Math.max(40,Math.min(cap,Math.floor(Math.min((W-24-frame)/n,(H-44-36-12-12-40-help-frame)/n))))
  const bw=n*c+frame
  el.style.setProperty('--c',c+'px')
  el.style.setProperty('--n',n)
  el.style.setProperty('--bw',bw+'px')
  // 整体不比上面那排控件窄；宽度的奇偶和棋盘、窗口对齐，居中才不会落在半个像素上
  let w=Math.max(bw,Math.min(308,W-24))
  if((w-bw)%2)w--
  el.style.setProperty('--w',w+'px')
  el.style.paddingLeft=(W-w)%2?'13px':''
  el.dataset.font=c>=92?48:c>=56?36:24
 }

 // ----- 计时：走出第一步才开始，暂停时不走 -----
 const ticking=()=>!!game&&!game.done&&game.moves>0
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
  const b=e.target.closest('.sl-tile')
  if(b)slideAt(tiles.indexOf(+b.dataset.v))
 })
 q('.seg').addEventListener('click',e=>{
  const b=e.target.closest('[data-size]')
  if(b&&+b.dataset.size!==n){openSize(+b.dataset.size);api.sfx('tap')}
 })
 newBtn.onclick=()=>{
  if(game.done||!game.moves||confirming){newGame();return}
  confirming=true;newBtn.textContent=t('放弃这局？');newBtn.classList.add('warn')
  confirmTimer=setTimeout(cancelConfirm,3000)
 }
 q('.sl-again').onclick=newGame
 // 方向键 = 数字移动的方向：按左，空格右边那块往左滑
 function onKey(e){
  if(e.metaKey||e.ctrlKey||e.altKey||!e.key.startsWith('Arrow'))return
  e.preventDefault()
  const gap=tiles.indexOf(0),r=gap/n|0,c=gap%n
  if(e.key==='ArrowLeft'&&c<n-1)slideAt(gap+1)
  if(e.key==='ArrowRight'&&c>0)slideAt(gap-1)
  if(e.key==='ArrowUp'&&r<n-1)slideAt(gap+n)
  if(e.key==='ArrowDown'&&r>0)slideAt(gap-n)
 }
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)

 openSize(n)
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
 id:'slide',name:'数字华容道',desc:'把数字滑回原位',
 // 怎么玩：每条依次是中文、英文、日文
 rules:[
  ['把数字按 1、2、3……的顺序从左到右、从上到下排好，空格留在右下角，就完成了。','Put the numbers in order — 1, 2, 3 … left to right, top to bottom — with the gap in the bottom-right corner.','数字を 1、2、3…の順に左から右、上から下へ並べ、空きマスを右下にすれば完成です。'],
  ['只有和空格在同一行或同一列的数字能动：点它一下，它和空格之间的数字会一起朝空格挪一格。','Only numbers in the same row or column as the gap can move: click one and it slides toward the gap, together with any numbers in between.','動かせるのは空きマスと同じ行か列にある数字だけです。クリックすると、空きマスとの間にある数字も一緒に 1 マスずつ動きます。'],
  ['每挪动一个数字算一步。每一局都一定解得开。','Every number moved counts as one move. Every puzzle can be solved.','数字が 1 つ動くごとに 1 手と数えます。どの問題も必ず解けます。'],
  ['有 3×3、4×4、5×5 三种大小。操作：点数字；或者用方向键把空格旁边的数字推进空格。','Three sizes: 3×3, 4×4 and 5×5. Controls: click a number, or use the arrow keys to push the number next to the gap into it.','大きさは 3×3・4×4・5×5。操作：数字をクリック。または矢印キーで、空きマスのとなりの数字を空きマスへ押し込みます。']
 ],
 icon:[
  '................',
  '.####.####.####.',
  '.#ww#.#ww#.#ww#.',
  '.#ww#.#ww#.#ww#.',
  '.####.####.####.',
  '................',
  '.####.####.####.',
  '.#ww#.#ww#.#ww#.',
  '.#ww#.#ww#.#ww#.',
  '.####.####.####.',
  '................',
  '.####.####......',
  '.#ww#.#yy#......',
  '.#ww#.#yy#......',
  '.####.####......',
  '................'],
 status(){
  const d=load(),k=NAME[d.size]?+d.size:4,g=d.games&&d.games[k],b=d.best&&d.best[k]
  const m=int(g&&g.moves)
  if(valid(g,k)&&m&&!solved(g.tiles))return t(m===1?'进行中 · {size} 1 步':'进行中 · {size} {n} 步',{size:NAME[k],n:m})
  return okBest(b)?t(b.moves===1?'最佳 · {size} 1 步':'最佳 · {size} {n} 步',{size:NAME[k],n:b.moves}):''
 },
 mount
})

// 译文：键是中文原文。「放弃这局？」和最佳成绩挤在一行，用短一点的说法
RestAnytime.strings('slide',{
 en:{
  '数字华容道':'Sliding Puzzle','把数字滑回原位':'Slide the numbers back in order',
  '大小':'Size','{n} 步':'Moves {n}','华容道棋盘':'Puzzle board','放弃这局？':'Give up?',
  '点数字，或用方向键把它推进空格':'Tap a number or use the arrow keys to slide it',
  '{v}，第 {r} 行第 {c} 列':'{v}, row {r}, column {c}',
  '最佳 {n} 步 · {time}':'Best: {n} moves · {time}','最佳 1 步 · {time}':'Best: 1 move · {time}',
  '{n} 步 · {time}':'{n} moves · {time}','1 步 · {time}':'1 move · {time}',
  '新的最佳成绩！':'New best!','最佳 {n} 步':'Best: {n} moves','最佳 1 步':'Best: 1 move',
  '进行中 · {size} {n} 步':'In progress · {size} · {n} moves','进行中 · {size} 1 步':'In progress · {size} · 1 move',
  '最佳 · {size} {n} 步':'Best · {size} · {n} moves','最佳 · {size} 1 步':'Best · {size} · 1 move'
 },
 ja:{
  '数字华容道':'スライドパズル','把数字滑回原位':'数字を順番どおりに並べ直そう',
  '大小':'サイズ','{n} 步':'{n} 手','华容道棋盘':'パズル盤面','放弃这局？':'やめますか？',
  '点数字，或用方向键把它推进空格':'数字をタップするか、矢印キーで空きマスへ動かそう',
  '{v}，第 {r} 行第 {c} 列':'{v}、{r} 行 {c} 列',
  '最佳 {n} 步 · {time}':'ベスト {n} 手 · {time}','最佳 1 步 · {time}':'ベスト 1 手 · {time}',
  '{n} 步 · {time}':'{n} 手 · {time}','1 步 · {time}':'1 手 · {time}',
  '新的最佳成绩！':'ベスト更新！','最佳 {n} 步':'ベスト {n} 手','最佳 1 步':'ベスト 1 手',
  '进行中 · {size} {n} 步':'プレイ中 · {size} {n} 手','进行中 · {size} 1 步':'プレイ中 · {size} 1 手',
  '最佳 · {size} {n} 步':'ベスト · {size} {n} 手','最佳 · {size} 1 步':'ベスト · {size} 1 手'
 }
})
})()
