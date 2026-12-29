// 华容道：把曹操从底边正中的出口挪出去。布局和规则在 klotski-gen.js。
// 计步和民间玩法一样：同一块棋子连续挪动（拐弯也行）只算一步，横刀立马最少 81 步。
;(()=>{
"use strict"
const K=KlotskiData,COUNT=K.LAYOUTS.length
const ARROW=['............','.......#....','......##....','.....###....','....####....','...#####....','...#####....','....####....','.....###....','......##....','.......#....','............']
const ARROWR=ARROW.map(r=>[...r].reverse().join(''))
const DIRS={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{}
const int=v=>Number.isInteger(v)&&v>0?v:0
const load=()=>{
 const d=obj(RestAnytime.store.get('klotski',null))
 return{cur:Number.isInteger(d.cur)&&d.cur>=0&&d.cur<COUNT?d.cur:0,games:obj(d.games),best:obj(d.best)}
}
// 主页卡片上的状态不在 mount 里，用自己的范围查译文（布局名、棋子名的中文在 klotski-gen.js 里，显示时再翻译）
const t=(s,v)=>RestAnytime.t(s,v,'klotski')
// 按存档重放：每一步是 [棋子, 从x, 从y, 到x, 到y]，必须是那块棋子不动别人能走到的位置
function replay(n,hist){
 const ps=K.open(n),ok=[]
 if(Array.isArray(hist))for(const m of hist){
  if(!Array.isArray(m)||m.length!==5||!m.every(Number.isInteger))break
  const [i,fx,fy,tx,ty]=m,p=ps[i]
  if(!p||p.x!==fx||p.y!==fy||!K.reach(ps,i).has(tx+','+ty))break
  p.x=tx;p.y=ty;ok.push(m.slice())
 }
 return{ps,hist:ok}
}

function mount(root,api){
 const t=api.t
 const data=load()
 let n=data.cur,ps=[],hist=[],sel=-1,won=false,showOver=false,newBest=false,overTimer=0,c=64
 let drag=null,els=[]

 const el=document.createElement('div')
 el.className='game kl'
 el.innerHTML=
  '<div class="g-top kl-top">'+
   '<div class="kl-nav"><button class="btn icon-btn" data-act="prev" aria-label="'+t('上一关')+'" title="'+t('上一关')+'">'+api.icon(ARROW,24)+'</button>'+
    '<span class="g-num kl-name"></span>'+
    '<button class="btn icon-btn" data-act="next" aria-label="'+t('下一关')+'" title="'+t('下一关')+'">'+api.icon(ARROWR,24)+'</button></div>'+
   '<span class="kl-stat"><span class="g-label">'+t('步数')+'</span><b class="g-num kl-moves">0</b></span>'+
  '</div>'+
  '<div class="kl-wrap"><div class="kl-frame"><div class="kl-board" role="group"></div></div>'+
   '<p class="kl-exit">'+t('出口')+'</p>'+
   '<div class="g-over" hidden><div><strong>'+t('曹操脱险！')+'</strong><b></b><p></p><button class="btn primary" data-act="go"></button></div></div></div>'+
  '<div class="kl-side">'+
   '<div class="kl-tools">'+
    '<button class="btn big" data-act="undo" title="'+t('撤销（Z）')+'">'+t('撤销')+'</button>'+
    '<button class="btn big" data-act="restart" title="'+t('重来（R）')+'">'+t('重来')+'</button>'+
   '</div>'+
   '<p class="kl-info"></p>'+
   '<div class="kl-levels" role="group" aria-label="'+t('选关')+'">'+K.LAYOUTS.map((l,k)=>'<button class="kl-lv" data-n="'+k+'">'+t(l.name)+'</button>').join('')+'</div>'+
   '<p class="kl-help">'+t('拖动棋子，或点棋子再点空位')+'<br>'+t('方向键挪动 · Z 撤销 · R 重来')+'</p>'+
  '</div>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const board=q('.kl-board'),over=q('.g-over')
 const lvBtns=[...el.querySelectorAll('.kl-lv')]

 function save(){
  data.cur=n
  if(hist.length&&!won)data.games[n]=hist;else delete data.games[n]
  api.store.set('klotski',data)
 }
 function open(k){
  clearTimeout(overTimer)
  n=k
  const r=replay(n,data.games[n])
  ps=r.ps;hist=r.hist
  sel=-1;won=false;showOver=false;newBest=false;drag=null
  board.replaceChildren()
  els=ps.map((p,i)=>{
   const d=document.createElement('div')
   d.className='kl-piece kl-'+p.k+(p.name==='关羽'?' kl-guan':'')
   d.dataset.i=i
   // 竖放的将名字竖着写：中文、日文一字一行，英文一词一行
   const name=t(p.name),parts=/\s/.test(name)?name.split(/\s+/):[...name]
   d.innerHTML=p.k==='V'?parts.map(w=>'<span>'+w+'</span>').join(''):'<span>'+name+'</span>'
   board.append(d)
   return d
  })
  board.setAttribute('aria-label',t(K.LAYOUTS[n].name))
  save();paint();squeeze()
 }

 // ----- 操作 -----
 // 记一步：和上一步是同一块棋子就合并（走回原处就抵消）
 function record(i,ox,oy){
  const p=ps[i],last=hist[hist.length-1]
  if(last&&last[0]===i){
   last[3]=p.x;last[4]=p.y
   if(last[1]===p.x&&last[2]===p.y)hist.pop()
  }else hist.push([i,ox,oy,p.x,p.y])
 }
 function after(){
  if(K.won(ps)){
   won=true;sel=-1
   const m=hist.length
   if(!data.best[n]||m<data.best[n]){newBest=!!data.best[n];data.best[n]=m}
   els[0].classList.add('kl-out')
   api.sfx('win')
   overTimer=setTimeout(()=>{showOver=true;paint();over.querySelector('button').focus({preventScroll:true})},700)
  }
  save();paint()
 }
 function step(i,dx,dy){
  if(won)return false
  const p=ps[i],g=K.grid(ps)
  if(!K.fits(ps,g,i,p.x+dx,p.y+dy))return false
  const ox=p.x,oy=p.y
  p.x+=dx;p.y+=dy
  record(i,ox,oy);api.sfx('tap')
  after()
  return true
 }
 function moveTo(i,x,y){
  const p=ps[i],ox=p.x,oy=p.y
  p.x=x;p.y=y
  record(i,ox,oy);api.sfx('tap')
  after()
 }
 function tapPiece(i){
  if(won)return
  const r=K.reach(ps,i)
  if(!r.size){sel=-1;api.sfx('bad');shake(i);paint();return}
  if(r.size===1){
   const [x,y]=[...r.keys()][0].split(',').map(Number)
   sel=i;moveTo(i,x,y);return
  }
  sel=sel===i?-1:i
  api.sfx('note');paint()
 }
 // 点空格：选中的棋子挪到盖住这一格、走得最近的位置
 function tapCell(cx,cy){
  if(won||sel<0)return
  const p=ps[sel]
  let best=null,bd=Infinity
  for(const [k,d] of K.reach(ps,sel)){
   const [x,y]=k.split(',').map(Number)
   if(cx>=x&&cx<x+p.w&&cy>=y&&cy<y+p.h&&d<bd){bd=d;best=[x,y]}
  }
  if(best)moveTo(sel,best[0],best[1])
  else{sel=-1;paint()}
 }
 function undo(){
  if(won||!hist.length)return
  const [i,fx,fy]=hist.pop()
  ps[i].x=fx;ps[i].y=fy
  sel=i;api.sfx('erase');save();paint()
 }
 function restart(){
  if(won||!hist.length)return
  ps=K.open(n);hist=[];sel=-1
  api.sfx('erase');save();paint()
 }
 function go(k){
  if(k<0||k>=COUNT||k===n&&!won)return
  open(k);api.sfx('open')
 }
 const nextOpen=()=>{
  for(let k=1;k<=COUNT;k++){const m=(n+k)%COUNT;if(!data.best[m])return m}
  return -1
 }
 // 过关后：有下一关就去下一关，最后一关去还没过的那关，全过了就再玩这关
 const target=()=>{const left=nextOpen();return n<COUNT-1?n+1:left<0?n:left}
 function advance(){go(target())}
 function shake(i){
  const e=els[i]
  e.classList.remove('kl-no');void e.offsetWidth;e.classList.add('kl-no')
 }

 // ----- 绘制 -----
 const P=4,G=2 // 棋盘内边距、棋子之间留的半条缝
 function paint(){
  ps.forEach((p,i)=>{
   const s=els[i].style
   s.left=(P+p.x*c+G)+'px';s.top=(P+p.y*c+G)+'px'
   s.width=(p.w*c-2*G)+'px';s.height=(p.h*c-2*G)+'px'
   els[i].classList.toggle('sel',i===sel)
   els[i].setAttribute('aria-label',t('{name}，第 {r} 行第 {c} 列',{name:t(p.name),r:p.y+1,c:p.x+1}))
  })
  // 选中的棋子能去的空格上画个小点
  for(const d of board.querySelectorAll('.kl-dot'))d.remove()
  if(sel>=0&&!won){
   const p=ps[sel],cells=new Set(),g=K.grid(ps)
   for(const k of K.reach(ps,sel).keys()){
    const [x,y]=k.split(',').map(Number)
    for(let yy=y;yy<y+p.h;yy++)for(let xx=x;xx<x+p.w;xx++)if(g[yy*K.W+xx]===-1)cells.add(xx+','+yy)
   }
   for(const k of cells){
    const [x,y]=k.split(',').map(Number),d=document.createElement('i')
    d.className='kl-dot';d.style.left=(P+x*c+(c>>1)-4)+'px';d.style.top=(P+y*c+(c>>1)-4)+'px'
    board.append(d)
   }
  }
  q('.kl-name').textContent=t(K.LAYOUTS[n].name)
  q('.kl-moves').textContent=hist.length
  const best=data.best[n]
  q('.kl-info').textContent=t('最少 {n} 步',{n:K.LAYOUTS[n].min})+(best?' · '+t('最佳 {n} 步',{n:best}):'')
  q('[data-act=prev]').disabled=n===0
  q('[data-act=next]').disabled=n===COUNT-1
  q('[data-act=undo]').disabled=won||!hist.length
  q('[data-act=restart]').disabled=won||!hist.length
  lvBtns.forEach((b,k)=>{
   b.className='kl-lv'+(data.best[k]?' done':'')+(k===n?' cur':'')
   b.setAttribute('aria-label',data.best[k]?t('{name}，已过关，最佳 {n} 步',{name:t(K.LAYOUTS[k].name),n:data.best[k]}):t(K.LAYOUTS[k].name))
   if(k===n)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current')
  })
  over.hidden=!showOver
  if(showOver){
   over.querySelector('b').textContent=t('{n} 步',{n:hist.length})
   over.querySelector('p').textContent=t(K.LAYOUTS[n].name)+' · '+t('最少 {n} 步',{n:K.LAYOUTS[n].min})+(newBest?' · '+t('新的最佳！'):best<hist.length?' · '+t('最佳 {n} 步',{n:best}):'')
   over.querySelector('button').textContent=t(target()===n?'再玩这关':'下一关')
  }else if(over.contains(document.activeElement))document.activeElement.blur()
 }
 function fit(){
  const W=root.clientWidth,H=root.clientHeight
  if(!W||!H)return
  const wide=W>=680&&H>=480
  const availW=wide?W-24-28-212:W-24,availH=wide?H-44-48-28:H-44-48-28-12-40
  c=Math.max(40,Math.min(wide?96:80,Math.floor((availW-2*P-4)/4),Math.floor((availH-2*P-2)/5)))
  const bw=4*c+2*P,bh=5*c+2*P
  el.style.setProperty('--c',c+'px')
  el.style.setProperty('--bw',bw+'px')
  el.style.setProperty('--bh',bh+'px')
  el.style.setProperty('--sw',Math.max(bw+4,Math.min(availW,372))+'px')
  el.dataset.fs=c>=72?'l':c>=48?'m':'s'
  el.classList.toggle('wide',wide)
  paint();squeeze()
 }
 // 译名比棋子宽时（例如英文的 Soldier）改用小一号的字
 function squeeze(){
  for(const e of els){
   e.classList.remove('kl-tight')
   if([...e.children].some(s=>s.scrollWidth>e.clientWidth))e.classList.add('kl-tight')
  }
 }

 // ----- 拖动 / 点 -----
 function cellAt(e){
  const r=board.getBoundingClientRect()
  return[Math.floor((e.clientX-r.left-P)/c),Math.floor((e.clientY-r.top-P)/c)]
 }
 board.addEventListener('pointerdown',e=>{
  if(drag||e.button>0||won)return
  const pe=e.target.closest('.kl-piece')
  e.preventDefault()
  drag={id:e.pointerId,i:pe?+pe.dataset.i:-1,x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,moved:false}
  try{board.setPointerCapture(e.pointerId)}catch{}
 })
 board.addEventListener('pointermove',e=>{
  const d=drag
  if(!d||e.pointerId!==d.id||d.i<0)return
  if(Math.abs(e.clientX-d.sx)+Math.abs(e.clientY-d.sy)>8)d.moved=true
  // 每拖过半格就挪一格，可以拐弯；挪不动的方向不管
  for(let guard=0;guard<8;guard++){
   const dx=e.clientX-d.x,dy=e.clientY-d.y,half=c/2
   const tries=[]
   if(Math.abs(dx)>=half)tries.push([Math.sign(dx),0,Math.abs(dx)])
   if(Math.abs(dy)>=half)tries.push([0,Math.sign(dy),Math.abs(dy)])
   tries.sort((a,b)=>b[2]-a[2])
   let done=false
   for(const [sx,sy] of tries)if(step(d.i,sx,sy)){d.x+=sx*c;d.y+=sy*c;sel=d.i;done=true;break}
   if(!done||won)break
  }
 })
 function endDrag(e){
  const d=drag
  if(!d||e.pointerId!==d.id)return
  drag=null
  try{board.releasePointerCapture(e.pointerId)}catch{}
  if(d.moved||e.type!=='pointerup')return
  if(d.i>=0)tapPiece(d.i)
  else{const [x,y]=cellAt(e);tapCell(x,y)}
 }
 board.addEventListener('pointerup',endDrag)
 board.addEventListener('pointercancel',endDrag)
 board.addEventListener('lostpointercapture',endDrag)

 el.addEventListener('click',e=>{
  const lv=e.target.closest('.kl-lv')
  if(lv){go(+lv.dataset.n);if(e.detail)lv.blur();return}
  const b=e.target.closest('[data-act]')
  if(!b)return
  const act=b.dataset.act
  if(act==='undo')undo()
  else if(act==='restart')restart()
  else if(act==='prev')go(n-1)
  else if(act==='next')go(n+1)
  else if(act==='go')advance()
  if(e.detail&&b.isConnected&&act!=='go')b.blur()
 })
 function onKey(e){
  const k=e.key
  if(e.metaKey||e.ctrlKey){
   if(k==='z'||k==='Z'){e.preventDefault();undo()}
   return
  }
  if(e.altKey)return
  if(DIRS[k]){
   e.preventDefault()
   if(won)return
   if(sel<0){sel=0;paint();return}
   if(!step(sel,...DIRS[k])){api.sfx('bad');shake(sel)}
  }
  else if(k==='Tab'&&!won&&sel>=0&&!(e.target instanceof HTMLButtonElement)){
   // Tab 换一块选中的棋子
   e.preventDefault()
   sel=(sel+(e.shiftKey?ps.length-1:1))%ps.length;paint()
  }
  else if(k==='z'||k==='Z'||k==='Backspace'){e.preventDefault();undo()}
  else if((k==='r'||k==='R')&&!e.repeat)restart()
  else if(k==='Enter'&&showOver&&!(e.target instanceof HTMLButtonElement)){e.preventDefault();advance()}
 }
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)

 fit();open(n)
 return{
  pause(){drag=null},
  resume(){},
  unmount(){
   clearTimeout(overTimer);save()
   document.removeEventListener('keydown',onKey)
   window.removeEventListener('resize',fit)
  }
 }
}

RestAnytime.register({
 id:'klotski',name:'华容道',desc:'十五种布局，放曹操出关',
 // 怎么玩：每条依次是中文、英文、日文
 rules:[
  ['棋盘上有曹操（最大的方块）、五员大将和四个兵。把曹操挪到最下面正中的出口，就算放他脱险。','The board holds Cao Cao (the big square), five generals and four soldiers. Slide Cao Cao to the exit in the middle of the bottom edge to let him escape.','盤には曹操（いちばん大きい正方形）、5 人の武将、4 人の兵がいます。曹操をいちばん下の中央にある出口まで動かせば脱出成功です。'],
  ['棋子只能上下左右滑进空位，不能转向，也不能跳过别的棋子。棋盘上始终只有两个空格。','Pieces slide up, down, left or right into empty space. They cannot turn or jump over each other, and there are only ever two empty squares.','駒は上下左右の空いたところへ滑らせるだけで、向きを変えたりほかの駒を飛び越えたりはできません。空きマスはいつも 2 つだけです。'],
  ['同一个棋子连着挪（哪怕拐了弯）只算一步。棋盘下面写着这个布局最少要多少步。','Moving the same piece several times in a row — even around a corner — counts as one move. Each layout shows the fewest moves needed.','同じ駒を続けて動かす間は（曲がっても）1 手と数えます。配置ごとに最少手数が表示されます。'],
  ['一共十五种传统布局，大致由易到难，可以随便选。','There are fifteen traditional layouts, roughly from easy to hard; play any of them.','伝統的な配置が 15 種類あり、おおよそやさしい順に並んでいます。好きなものを選べます。'],
  ['操作：拖动棋子，或者点棋子再点要去的空位；方向键挪动选中的棋子，Tab 换一个棋子，Z 撤销，R 重来。','Controls: drag a piece, or click it and then the empty square to go to. Arrow keys move the selected piece, Tab changes piece, Z undoes, R restarts.','操作：駒をドラッグ、または駒をクリックしてから行き先の空きマスをクリック。矢印キーで選んだ駒を動かす、Tab で駒を切り替え、Z で元に戻す、R でやり直し。']
 ],
 icon:[
  '################',
  '#bb#rrrrrrrr#bb#',
  '#bb#rrrrrrrr#bb#',
  '#bb#rrrrrrrr#bb#',
  '#bb#rrrrrrrr#bb#',
  '#bb#rrrrrrrr#bb#',
  '#bb#rrrrrrrr#bb#',
  '################',
  '#bb#gggggggg#bb#',
  '#bb#gggggggg#bb#',
  '#bb##########bb#',
  '#bb#yyy##yyy#bb#',
  '#bb#yyy##yyy#bb#',
  '#####......#####',
  '#yy#........#yy#',
  '####........####'],
 status(){
  const d=load(),h=d.games[d.cur]
  if(Array.isArray(h)&&h.length)return t(h.length===1?'进行中 · {name} 1 步':'进行中 · {name} {n} 步',{name:t(K.LAYOUTS[d.cur].name),n:h.length})
  const done=Object.keys(d.best).filter(k=>int(d.best[k])).length
  return done?t('已过 {n} / {total} 关',{n:done,total:COUNT}):''
 },
 mount
})

// 译文：键是中文原文。布局名英文用简短的意译，日文用日本汉字写法
RestAnytime.strings('klotski',{
 en:{
  '华容道':'Klotski','十五种布局，放曹操出关':'15 layouts. Help Cao Cao escape.',
  '上一关':'Previous puzzle','下一关':'Next puzzle','出口':'Exit','曹操脱险！':'Cao Cao escapes!',
  '撤销（Z）':'Undo (Z)','重来（R）':'Restart (R)','选关':'Puzzles',
  '拖动棋子，或点棋子再点空位':'Drag a piece, or tap it and then a free spot','方向键挪动 · Z 撤销 · R 重来':'Arrows\u00a0move\u00a0· Z\u00a0to\u00a0undo\u00a0· R\u00a0to\u00a0restart',
  '{name}，第 {r} 行第 {c} 列':'{name}, row {r}, column {c}','{name}，已过关，最佳 {n} 步':'{name}, solved, best {n} moves',
  '最少 {n} 步':'Par: {n} moves','最佳 {n} 步':'Best: {n} moves','{n} 步':'{n} moves','新的最佳！':'New best!','再玩这关':'Play again',
  '进行中 · {name} {n} 步':'In progress · {name} · {n} moves','进行中 · {name} 1 步':'In progress · {name} · 1 move',
  '已过 {n} / {total} 关':'{n} / {total} solved',
  '曹操':'Cao Cao','关羽':'Guan Yu','张飞':'Zhang Fei','赵云':'Zhao Yun','马超':'Ma Chao','黄忠':'Huang Zhong','兵':'Soldier','将':'General',
  '横刀立马':'Blade Drawn','捷足先登':'Early Bird','一路顺风':'Fair Winds','左右布兵':'Both Flanks','一路进军':'March On',
  '齐头并进':'Side by Side','插翅难飞':'No Way Out','指挥若定':'Calm Command','桃花园中':'Peach Garden','将拥曹营':'Crowded Camp',
  '兵分三路':'Three Prongs','水泄不通':'Watertight','守口如瓶':'Sealed Lips','层层设防':'Deep Defense','峰回路转':'Winding Road'
 },
 ja:{
  '华容道':'華容道','十五种布局，放曹操出关':'15 の配置から曹操を脱出させよう',
  '上一关':'前の問題','下一关':'次の問題','出口':'出口','曹操脱险！':'曹操、脱出！',
  '撤销（Z）':'元に戻す（Z）','重来（R）':'やり直し（R）','选关':'問題を選ぶ',
  '拖动棋子，或点棋子再点空位':'駒をドラッグするか、駒と空きマスを順にタップ','方向键挪动 · Z 撤销 · R 重来':'矢印キーで移動\u00a0· Z\u00a0元に戻す\u00a0· R\u00a0やり直し',
  '{name}，第 {r} 行第 {c} 列':'{name}、{r} 行 {c} 列','{name}，已过关，最佳 {n} 步':'{name}、クリア済み、ベスト {n} 手',
  '最少 {n} 步':'最少 {n} 手','最佳 {n} 步':'ベスト {n} 手','{n} 步':'{n} 手','新的最佳！':'ベスト更新！','再玩这关':'もう一度',
  '进行中 · {name} {n} 步':'プレイ中 · {name} {n} 手','进行中 · {name} 1 步':'プレイ中 · {name} 1 手',
  '已过 {n} / {total} 关':'{n} / {total} 問クリア',
  '曹操':'曹操','关羽':'関羽','张飞':'張飛','赵云':'趙雲','马超':'馬超','黄忠':'黄忠','兵':'兵','将':'将',
  '横刀立马':'横刀立馬','捷足先登':'捷足先登','一路顺风':'一路順風','左右布兵':'左右布兵','一路进军':'一路進軍',
  '齐头并进':'斉頭並進','插翅难飞':'挿翅難飛','指挥若定':'指揮若定','桃花园中':'桃花園中','将拥曹营':'将擁曹営',
  '兵分三路':'兵分三路','水泄不通':'水泄不通','守口如瓶':'守口如瓶','层层设防':'層層設防','峰回路转':'峰回路転'
 }
})
})()
