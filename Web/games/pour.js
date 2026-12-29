// 倒水排序：点一根管子，再点另一根，把顶上同色的水倒过去；每根管子只剩一种颜色就过关。
// 出题和求解在 pour-gen.js：每一关都先用求解器确认解得开才拿出来。
;(()=>{
"use strict"
const G=PourGen,CAP=G.CAP
const DIFFS=[['easy','简单'],['normal','普通'],['hard','困难']]
const NAME=Object.fromEntries(DIFFS)
// 每种颜色配一个 5×5 的小图案，分不清颜色也能认出来
const SYM=[
 ['.###.','#####','#####','#####','.###.'], // 圆点
 ['#...#','.#.#.','..#..','.#.#.','#...#'], // 叉
 ['..#..','..#..','.###.','.###.','#####'], // 三角
 ['..#..','..#..','#####','..#..','..#..'], // 十字
 ['..#..','.###.','#####','.###.','..#..'], // 菱形
 ['.#.#.','#####','#####','.###.','..#..'], // 心
 ['#####','.....','#####','.....','#####'], // 横条
 ['.###.','#...#','#...#','#...#','.###.'], // 圈
 ['#.#.#','.#.#.','#.#.#','.#.#.','#.#.#'], // 棋盘格
 ['#####','#...#','#.#.#','#...#','#####']  // 方框
]
const COLOR_NAME=['红','蓝','黄','绿','紫','橙','青','粉','褐','浅蓝']
const rect=(x,y,w,h,f)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+f+'"/>'
const SYM_ART=SYM.map((rows,c)=>(x0,y0)=>{
 let out=''
 rows.forEach((row,y)=>{
  for(let x=0;x<5;){
   if(row[x]!=='#'){x++;continue}
   let n=1
   while(row[x+n]==='#')n++
   out+=rect(x0+x,y0+y,n,1,'var(--pr-s'+c+')')
   x+=n
  }
 })
 return out
})
// 一根管子的像素图：13×35，上面 3 行留给“拿起来”和塞子
const TW=13,TH=35,INK='var(--ink)'
function tubeArt(t,lift,done){
 let s=''
 if(done)s+=rect(3,0,7,1,INK)+rect(3,1,1,2,INK)+rect(9,1,1,2,INK)+rect(4,1,5,2,'var(--line)')
 s+='<g transform="translate(0,'+(lift?0:3)+')">'
 s+=rect(0,0,13,1,INK)+rect(1,1,1,30,INK)+rect(11,1,1,30,INK)
 s+=rect(2,30,1,1,INK)+rect(10,30,1,1,INK)+rect(2,31,9,1,INK)
 s+=rect(2,1,9,29,'var(--panel)')+rect(3,30,7,1,'var(--panel)')
 for(let k=0;k<t.length;k++){
  const c=t.charCodeAt(k)-97,y=24-7*k,f='var(--pr-c'+c+')'
  s+=k?rect(2,y,9,7,f):rect(2,y,9,6,f)+rect(3,30,7,1,f)
  s+=SYM_ART[c](4,y+1)
 }
 return s+'</g>'
}
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{}
const int=v=>Number.isInteger(v)&&v>0?v:0
const load=()=>obj(RestAnytime.store.get('pour',null))
// 主页卡片上的状态不在 mount 里，用自己的范围查译文
const t=(s,v)=>RestAnytime.t(s,v,'pour')
// 「第 3 关」这种：数字用大字、其余用小字。按译文里 {n} 的位置拆成前后两段（英文是 Level 3）
const numLabel=(text,num)=>{
 const [a='',b='']=text.split('{n}').map(s=>s.trim())
 return (a?'<span class="g-label">'+a+'</span>':'')+num+(b?'<span class="g-label">'+b+'</span>':'')
}
// 按存档重放：开局的管子 + 倒过的每一步。不合法的步骤从那里截断
function restore(g,diff){
 const cfg=G.DIFFS[diff]
 if(!g||typeof g!=='object'||!Array.isArray(g.start)||g.start.length!==cfg.colors+cfg.empty||!G.valid(g.start,cfg.colors))return null
 const tubes=g.start.concat(g.extra?['']:[]),hist=[]
 if(Array.isArray(g.hist))for(const m of g.hist){
  if(!Array.isArray(m)||m.length!==3||!m.every(Number.isInteger))break
  const [i,j,n]=m
  if(n<1||G.amount(tubes,i,j)!==n)break
  G.pour(tubes,i,j,n);hist.push([i,j,n])
 }
 return{tubes,hist}
}

function mount(root,api){
 const t=api.t
 const data=load()
 data.games=obj(data.games);data.solved=obj(data.solved)
 let diff=NAME[data.diff]?data.diff:'easy'
 let game,tubes=[],hist=[],sel=-1,cur=-1,kb=false,won=false,wasWon=false,cols=1

 const el=document.createElement('div')
 el.className='game pr'
 el.innerHTML=
  '<div class="g-top pr-top"><div class="seg" role="tablist" aria-label="'+t('难度')+'">'+
   DIFFS.map(([k,n])=>'<button role="tab" data-diff="'+k+'">'+t(n)+'</button>').join('')+
  '</div><span class="pr-level">'+numLabel(t('第 {n} 关'),'<b class="g-num"></b>')+'</span></div>'+
  '<div class="pr-stage"><div class="pr-board" role="group" aria-label="'+t('管子')+'"></div>'+
   '<div class="g-over" hidden><div><strong>'+t('过关！')+'</strong><b></b><p></p><button class="btn primary" data-act="next">'+t('下一关')+'</button></div></div></div>'+
  '<div class="pr-side">'+
   '<div class="pr-tools">'+
    '<button class="btn big" data-act="undo" title="'+t('撤销（Z）')+'">'+t('撤销')+'</button>'+
    '<button class="btn big" data-act="restart" title="'+t('重来（R）')+'">'+t('重来')+'</button>'+
    '<button class="btn big" data-act="extra" title="'+t('加一根空管：每关只能用一次')+'">'+t('加空管')+'</button>'+
   '</div>'+
   '<p class="pr-info"><span class="g-label">'+t('步数')+'</span><b class="g-num pr-moves">0</b></p><p class="pr-msg"></p>'+
   '<p class="pr-help">'+t('点一根管子，再点另一根倒进去')+'<br>'+t('方向键选管 · 空格倒')+'<br>'+t('Z 撤销 · R 重来')+'</p>'+
  '</div>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const board=q('.pr-board'),over=q('.g-over')

 function save(){
  data.diff=diff
  game.hist=hist.map(m=>m.slice())
  api.store.set('pour',data)
 }
 function fresh(level){
  return{level,start:G.generate(diff).tubes,hist:[],extra:false}
 }
 function open(d){
  diff=d
  let r=restore(data.games[d],d)
  if(!r){data.games[d]=fresh(int(obj(data.games[d]).level)||1);r=restore(data.games[d],d)}
  game=data.games[d]
  game.level=int(game.level)||1;game.extra=!!game.extra
  tubes=r.tubes;hist=r.hist
  sel=-1;cur=-1;kb=false;won=G.solved(tubes);wasWon=won
  save();build();fit();paint()
 }
 function build(){
  board.replaceChildren()
  tubes.forEach((_,i)=>{
   const b=document.createElement('button')
   b.className='pr-tube';b.dataset.i=i;b.tabIndex=-1
   board.append(b)
  })
 }

 // ----- 操作 -----
 const stuck=()=>{
  for(let i=0;i<tubes.length;i++)for(let j=0;j<tubes.length;j++)if(G.amount(tubes,i,j))return false
  return true
 }
 function tap(i){
  if(won||i<0||i>=tubes.length)return
  if(sel<0){
   if(!tubes[i].length||G.full(tubes[i])){api.sfx('bad');shake(i);return}
   sel=i;api.sfx('tap');paint();return
  }
  if(i===sel){sel=-1;paint();return}
  const n=G.amount(tubes,sel,i)
  if(!n){
   // 倒不进去：晃一下；那根管子能拿的话就改拿它
   api.sfx('bad');shake(i)
   if(tubes[i].length&&!G.full(tubes[i])){sel=i;paint()}
   return
  }
  G.pour(tubes,sel,i,n);hist.push([sel,i,n])
  sel=-1
  if(G.solved(tubes)){
   won=true
   data.solved[diff]=int(data.solved[diff])+1
   api.sfx('win')
  }else api.sfx(G.full(tubes[i])?'note':'tap')
  save();paint()
 }
 function undo(){
  if(won||!hist.length)return
  const [i,j,n]=hist.pop()
  G.pour(tubes,j,i,n)
  sel=-1;api.sfx('erase');save();paint()
 }
 function restart(){
  if(won||!hist.length)return
  const r=restore(Object.assign({},game,{hist:[]}),diff)
  tubes=r.tubes;hist=[];sel=-1
  api.sfx('erase');save();paint()
 }
 function addTube(){
  if(won||game.extra)return
  game.extra=true;tubes.push('');sel=-1
  api.sfx('open');save();build();fit();paint()
 }
 function next(){
  if(!won)return
  data.games[diff]=fresh(game.level+1)
  open(diff);api.sfx('open')
 }
 function shake(i){
  const b=board.children[i]
  if(!b)return
  b.classList.remove('pr-no');void b.offsetWidth;b.classList.add('pr-no')
 }

 // ----- 绘制 -----
 function paint(){
  const btns=board.children
  tubes.forEach((tube,i)=>{
   const b=btns[i],done=G.full(tube)
   b.innerHTML='<svg class="px" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+TW+' '+TH+'" width="'+TW*S+'" height="'+TH*S+'">'+tubeArt(tube,i===sel,done)+'</svg>'
   b.className='pr-tube'+(i===sel?' sel':'')+(kb&&i===cur?' cur':'')
   const list=tube.length?[...tube].map(ch=>t(COLOR_NAME[ch.charCodeAt(0)-97])).reverse().join(t('、')):t('空')
   b.setAttribute('aria-label',t(i===sel?'第 {n} 根管子：{list}，已拿起':'第 {n} 根管子：{list}',{n:i+1,list}))
  })
  for(const b of el.querySelectorAll('.seg button'))b.setAttribute('aria-selected',String(b.dataset.diff===diff))
  q('.pr-level b').textContent=game.level
  q('.pr-moves').textContent=hist.length
  q('.pr-msg').textContent=won?'':stuck()?t('无路可走了：撤销或重来'):''
  q('[data-act=undo]').disabled=won||!hist.length
  q('[data-act=restart]').disabled=won||!hist.length
  const ex=q('[data-act=extra]')
  ex.disabled=won||game.extra
  over.hidden=!won
  if(!won&&over.contains(document.activeElement))document.activeElement.blur()
  if(won){
   over.querySelector('b').textContent=t('{diff} 第 {level} 关 · {n} 步',{diff:t(NAME[diff]),level:game.level,n:hist.length})
   const n=int(data.solved[diff])
   over.querySelector('p').textContent=(game.extra?t('用了一根空管')+' · ':'')+t(n===1?'已过 1 关':'已过 {n} 关',{n})
  }
  if(won&&!wasWon)over.querySelector('button').focus({preventScroll:true})
  wasWon=won
 }
 // 管子按整数倍放大：试几种行数，取管子最大的排法
 let S=3
 function fit(){
  const W=root.clientWidth,H=root.clientHeight
  if(!W||!H)return
  const wide=W>=680&&H>=400
  const help=matchMedia('(hover:none)').matches?0:48
  const availW=wide?W-24-28-212:W-24,availH=wide?H-44-48:H-44-48-12-40-12-24-help
  const N=tubes.length
  let pick=null
  for(let s=wide?5:4;s>=2&&!pick;s--){
   const gx=3*s,gy=3*s
   for(let rows=1;rows<=3;rows++){
    const c=Math.ceil(N/rows),w=c*TW*s+(c-1)*gx,h=rows*TH*s+(rows-1)*gy
    if(w<=availW&&h<=availH){pick={s,rows,c,w,h,gx,gy};break}
   }
  }
  if(!pick){const s=2,c=Math.ceil(N/3);pick={s,rows:3,c,w:c*TW*s+(c-1)*6,h:3*TH*s+12,gx:6,gy:6}}
  S=pick.s;cols=pick.c
  // 舞台按最多管子（困难 + 空管）留位置，换难度时下面的按钮不跳
  const set=(k,v)=>el.style.setProperty(k,v+'px')
  set('--bw',pick.w);set('--bh',pick.h);set('--gx',pick.gx);set('--gy',pick.gy)
  set('--sw',Math.max(pick.w,Math.min(availW,372)))
  el.classList.toggle('wide',wide)
  paint()
 }

 // ----- 事件 -----
 board.addEventListener('click',e=>{
  const b=e.target.closest('.pr-tube')
  if(!b)return
  if(e.detail&&kb){kb=false}
  tap(+b.dataset.i)
 })
 el.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]')
  if(!b)return
  const act=b.dataset.act
  if(act==='undo')undo()
  else if(act==='restart')restart()
  else if(act==='extra')addTube()
  else if(act==='next')next()
  if(e.detail&&act!=='next')b.blur()
 })
 q('.seg').addEventListener('click',e=>{
  const b=e.target.closest('[data-diff]')
  if(b&&b.dataset.diff!==diff){open(b.dataset.diff);api.sfx('tap')}
  if(b&&e.detail)b.blur()
 })
 function onKey(e){
  const k=e.key
  if(e.metaKey||e.ctrlKey){
   if(k==='z'||k==='Z'){e.preventDefault();undo()}
   return
  }
  if(e.altKey)return
  const onBtn=!!(e.target&&e.target.closest&&e.target.closest('button'))&&!board.contains(e.target)
  if(k.startsWith('Arrow')){
   e.preventDefault()
   if(won)return
   if(!kb||cur<0){kb=true;cur=cur<0?(sel>=0?sel:0):cur}
   else{
    const N=tubes.length
    if(k==='ArrowLeft')cur=(cur+N-1)%N
    if(k==='ArrowRight')cur=(cur+1)%N
    if(k==='ArrowUp'&&cur-cols>=0)cur-=cols
    if(k==='ArrowDown'&&cur+cols<N)cur+=cols
   }
   paint()
  }else if((k===' '||k==='Enter')&&!onBtn){
   if(won){if(k==='Enter'){e.preventDefault();next()}return}
   e.preventDefault()
   if(!kb||cur<0){kb=true;cur=0;paint()}
   else tap(cur)
  }
  else if(k==='z'||k==='Z'||k==='Backspace'){e.preventDefault();undo()}
  else if((k==='r'||k==='R')&&!e.repeat)restart()
 }
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)

 open(diff)
 return{
  pause(){if(sel>=0){sel=-1;paint()}},
  resume(){},
  unmount(){
   save()
   document.removeEventListener('keydown',onKey)
   window.removeEventListener('resize',fit)
  }
 }
}

RestAnytime.register({
 id:'pour',name:'倒水排序',desc:'把同色的水倒进同一根管',
 // 怎么玩：每条依次是中文、英文、日文
 rules:[
  ['把水倒来倒去，让每根管子里只有一种颜色（或者是空的）就过关。每根管子能装四层。','Pour the water around until every tube holds a single colour or is empty. A tube holds four layers.','水を移しかえて、どの管も 1 色だけ（または空）にすればクリアです。管 1 本には 4 層まで入ります。'],
  ['只能倒进空管，或者倒在同样颜色的水上面。最上面连着的同色水会一起倒过去，装不下的留在原来的管子里。',"You can pour only into an empty tube or onto water of the same colour. The whole top run of one colour moves together; whatever doesn't fit stays behind.",'注げるのは、空の管か、いちばん上が同じ色の管だけです。上に続いている同じ色の水はまとめて移り、入りきらない分は元の管に残ります。'],
  ['装满同一种颜色的管子会盖上塞子，不用再动它。',"A tube filled with one colour is corked and can't be used again.",'1 色でいっぱいになった管には栓がされ、もう動かせません。'],
  ['每关可以「加空管」一次。走不动时用撤销或重来。三种难度：简单 4 种颜色，普通 7 种，困难 10 种。','Once per level you can add an empty tube. When stuck, undo or restart. Three levels: Easy has 4 colours, Normal 7, Hard 10.','ステージごとに 1 回だけ「管を追加」が使えます。行き詰まったら元に戻すかやり直しを。難しさは 初級 4 色、中級 7 色、上級 10 色。'],
  ['操作：点一根管子，再点要倒进去的那根；方向键选管，空格倒，Z 撤销，R 重来。','Controls: click a tube, then the tube to pour into. Arrow keys choose a tube, Space pours, Z undoes, R restarts.','操作：管をクリックし、注ぐ先の管をクリック。矢印キーで管を選び、スペースで注ぐ、Z で元に戻す、R でやり直し。']
 ],
 icon:[
  '................',
  '.######..######.',
  '..#ww#....#ww#..',
  '..#ww#....#ww#..',
  '..#rr#....#ww#..',
  '..#rr#....#bb#..',
  '..#bb#....#bb#..',
  '..#bb#....#yy#..',
  '..#yy#....#yy#..',
  '..#yy#....#rr#..',
  '..#gg#....#rr#..',
  '..#gg#....#gg#..',
  '..#gg#....#gg#..',
  '..#gg#....#gg#..',
  '...##......##...',
  '................'],
 status(){
  const d=load(),k=NAME[d.diff]?d.diff:'easy',g=obj(obj(d.games)[k])
  if(Array.isArray(g.hist)&&g.hist.length&&!(restore(g,k)||{tubes:['a']}).tubes.every(tube=>!tube.length||G.full(tube)))return t('进行中 · {diff} 第 {level} 关',{diff:t(NAME[k]),level:int(g.level)||1})
  const n=DIFFS.reduce((a,[x])=>a+int(obj(d.solved)[x]),0)
  return n?t(n===1?'已过 1 关':'已过 {n} 关',{n}):''
 },
 mount
})

// 译文：键是中文原文。日文的难度用「初級 / 中級 / 上級」，和「レベル」一起放得下。
// 过关面板的大字在手机上放不下一行英文：用不换行空格让它在合适的地方折行
RestAnytime.strings('pour',{
 en:{
  '倒水排序':'Water Sort','把同色的水倒进同一根管':'Pour each color into a tube of its own',
  '难度':'Difficulty','第 {n} 关':'Level {n}','管子':'Tubes','过关！':'Solved!','下一关':'Next level',
  '撤销（Z）':'Undo (Z)','重来（R）':'Restart (R)','加一根空管：每关只能用一次':'Add an empty tube (once per level)','加空管':'Add tube',
  '点一根管子，再点另一根倒进去':'Tap a tube, then tap another to pour into it','方向键选管 · 空格倒':'Arrows\u00a0pick\u00a0a\u00a0tube\u00a0· Space\u00a0pours','Z 撤销 · R 重来':'Z\u00a0to\u00a0undo\u00a0· R\u00a0to\u00a0restart',
  '红':'red','蓝':'blue','黄':'yellow','绿':'green','紫':'purple','橙':'orange','青':'teal','粉':'pink','褐':'brown','浅蓝':'light blue','、':', ','空':'empty',
  '第 {n} 根管子：{list}':'Tube {n}: {list}','第 {n} 根管子：{list}，已拿起':'Tube {n}: {list}, picked up',
  '无路可走了：撤销或重来':'No moves left. Undo or restart.',
  '{diff} 第 {level} 关 · {n} 步':'{diff} level\u00a0{level} in\u00a0{n}\u00a0moves','用了一根空管':'Used the extra tube',
  '已过 {n} 关':'{n} levels solved','已过 1 关':'1 level solved',
  '进行中 · {diff} 第 {level} 关':'In progress · {diff} · Level {level}'
 },
 ja:{
  '倒水排序':'色水ソート','把同色的水倒进同一根管':'同じ色の水を1本の管に集めよう',
  '难度':'難易度','简单':'初級','普通':'中級','困难':'上級','第 {n} 关':'レベル {n}','管子':'管','过关！':'クリア！','下一关':'次のレベル',
  '撤销（Z）':'元に戻す（Z）','重来（R）':'やり直し（R）','加一根空管：每关只能用一次':'空の管を1本追加（各レベル1回まで）','加空管':'管を追加',
  '点一根管子，再点另一根倒进去':'管をタップし、注ぎたい管をタップ','方向键选管 · 空格倒':'矢印キーで管を選択\u00a0· スペースで注ぐ','Z 撤销 · R 重来':'Z\u00a0元に戻す\u00a0· R\u00a0やり直し',
  '红':'赤','蓝':'青','黄':'黄','绿':'緑','紫':'紫','橙':'オレンジ','青':'青緑','粉':'ピンク','褐':'茶','浅蓝':'水色','、':'、','空':'空',
  '第 {n} 根管子：{list}':'管 {n}：{list}','第 {n} 根管子：{list}，已拿起':'管 {n}：{list}、持ち上げ中',
  '无路可走了：撤销或重来':'動かせる手がありません。元に戻すか、やり直してください',
  '{diff} 第 {level} 关 · {n} 步':'{diff} レベル {level} · {n} 手','用了一根空管':'追加の管を使用',
  '已过 {n} 关':'{n} レベルクリア','已过 1 关':'1 レベルクリア',
  '进行中 · {diff} 第 {level} 关':'プレイ中 · {diff} レベル {level}'
 }
})
})()
