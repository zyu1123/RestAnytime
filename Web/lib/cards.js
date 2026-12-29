// 纸牌游戏共用的部分：牌面、按窗口算牌的大小、长列压缩、拖放。空当接龙、蜘蛛纸牌在用；长相和纸牌接龙一样。
// 牌名和牌桌上共用的词也在这里（多语言范围 'cards'），纸牌接龙也用。
// 牌面编号 f（0..51，大于 51 的按 f%52 算）：花色 = f/13|0（0 黑桃 1 红心 2 梅花 3 方块，单数是红色），点数 = f%13（0 是 A，12 是 K）。
const RestAnytimeCards=(()=>{
"use strict"
const RANKS=['A','2','3','4','5','6','7','8','9','10','J','Q','K']
const SUITS=['黑桃','红心','梅花','方块']
const ART=[
 ['....#....','...###...','..#####..','.#######.','#########','#########','.##.#.##.','....#....','...###...'],
 ['.........','.##...##.','####.####','#########','#########','.#######.','..#####..','...###...','....#....'],
 ['...###...','..#####..','...###...','.##.#.##.','#########','#########','.##.#.##.','....#....','...###...'],
 ['....#....','...###...','..#####..','.#######.','#########','.#######.','..#####..','...###...','....#....']
].map((rows,s)=>s&1?rows.map(r=>r.replace(/#/g,'r')):rows)
const suit=f=>(f%52)/13|0,rank=f=>f%13,red=f=>suit(f)&1
// 译文在文件末尾的 'cards' 范围里；用到这些词的游戏也用 RestAnytimeCards.t() 查
const t=(s,v)=>RestAnytime.t(s,v,'cards')
const RANK_EN=['Ace','2','3','4','5','6','7','8','9','10','Jack','Queen','King']
const name=f=>t(SUITS[suit(f)]+' {r}',{r:(RestAnytime.lang()==='en'?RANK_EN:RANKS)[rank(f)]})

// 牌背的花纹：一小块格子，所有牌背共用（同一时间只会打开一个游戏）
const DEFS='<svg class="cd-defs" width="0" height="0" aria-hidden="true"><defs><pattern id="cd-pat" width="4" height="4" patternUnits="userSpaceOnUse">'+
 '<rect x="1" y="1" width="1" height="1"/><rect x="3" y="3" width="1" height="1"/></pattern></defs></svg>'
const BACK='<svg class="cd-back" aria-hidden="true"><rect width="100%" height="100%" fill="url(#cd-pat)"/></svg>'
const FACES=[]
const faceHTML=f=>FACES[f%52]||(FACES[f%52]='<span class="cd-idx"><span>'+RANKS[rank(f)]+'</span>'+RestAnytime.icon(ART[suit(f)],9)+'</span>'+
 '<span class="cd-big">'+RestAnytime.icon(ART[suit(f)],27)+'</span>'+BACK)

function card(){
 const d=document.createElement('div')
 d.className='cd-card';d._f=-1;d._x=0;d._y=0
 return d
}
// 摆一张牌：位置是整数像素，牌面只在换了以后才重画
function put(d,f,x,y,z,down,show,cls){
 f%=52
 if(d._f!==f){d._f=f;d.innerHTML=faceHTML(f)}
 d.className='cd-card'+(red(f)?' cd-red':'')+(down?' cd-down':'')+(cls?' '+cls:'')
 d._x=x;d._y=y
 d.style.left=x+'px';d.style.top=y+'px';d.style.zIndex=z
 d.hidden=!show
 const label=down?t('扣着的牌'):name(f)
 if(d.getAttribute('aria-label')!==label)d.setAttribute('aria-label',label)
}
function slot(board,inner,label){
 const d=document.createElement('div')
 d.className='cd-slot';d.innerHTML=inner||''
 if(label)d.setAttribute('aria-label',label)
 board.append(d)
 return d
}
const at=(e,x,y)=>{e.style.left=x+'px';e.style.top=y+'px';e._x=x;e._y=y}

// 一张牌的各种尺寸：字只用 12 / 24，花色图标是 9 像素图的整数倍（和纸牌接龙同一套算法）
function dims(w){
 const big=w>=72,fs=big?24:12,k=fs/12,h=Math.round(w*1.4)
 const bi=9*Math.max(2,Math.round((w-4)/17)),strip=fs+4
 return{w,h,fs,k,si:9*k,bi,bx:Math.floor((w-4-bi)/2),by:strip+Math.floor((h-4-strip-bi)/2),
  un:big?32:22,uMin:big?26:15,dn:big?12:8,dMin:big?6:4}
}

// 排版：宽屏牌桌在左、按钮在右；窄屏按钮在下面。cols 列；need(m,rowGap) 是刚发好的牌至少要多高
// 返回牌的尺寸和牌桌大小，同时把 CSS 变量写到 el 上
function fit(root,el,cols,need){
 const W=root.clientWidth,H=root.clientHeight
 if(!W||!H)return null
 const top=el.querySelector('.cd-top'),side=el.querySelector('.cd-side')
 const plan=wide=>{
  el.classList.toggle('cd-wide',wide)
  const availW=wide?W-24-28-212:W-16
  const room=wide?H-44:H-48-top.offsetHeight-side.offsetHeight
  let gap=wide?16:W>=520?10:cols>8?3:6
  let w=Math.min(wide?96:80,Math.floor((availW-(cols-1)*gap)/cols))
  if(wide&&w<72){gap=10;w=Math.min(71,Math.floor((availW-(cols-1)*gap)/cols))}
  const rowGap=gap>=16?16:gap>=10?10:8
  // 窗口太矮就把牌缩小，至少让刚发好的牌整齐放下
  while(w>40&&need(dims(w),rowGap)>room)w--
  const m=dims(Math.max(24,w))
  if(m.w<30)m.un=28     // 点数和花色上下叠着，露出来的一条要高一些
  return Object.assign(m,{wide,gap,rowGap,room})
 }
 let M
 if(W>=760&&H>=420)M=plan(true)
 else{
  M=plan(false)
  if(W>=600&&W>H){
   const m=plan(true)
   if(m.w>=M.w)M=m;else el.classList.remove('cd-wide')
  }
 }
 M.boardH=Math.max(need(M,M.rowGap),M.room)
 M.bw=cols*M.w+(cols-1)*M.gap
 M.X=i=>i*(M.w+M.gap)
 const tw=Math.max(M.bw,Math.min(W-16,372))
 const set=(n,v)=>el.style.setProperty(n,v+'px')
 set('--w',M.w);set('--h',M.h);set('--bw',M.bw);set('--tw',tw);set('--fs',M.fs);set('--si',M.si);set('--bi',M.bi)
 set('--bx',M.bx);set('--by',M.by);set('--bh',M.boardH)
 el.classList.toggle('cd-tight',!M.wide&&tw<350)
 // 很窄的牌：点数和小花色上下叠着放
 el.classList.toggle('cd-stack',M.w<30)
 const pat=el.querySelector('#cd-pat')
 if(pat)pat.setAttribute('patternTransform','scale('+(M.k+1)+')')
 return M
}

// 一列 n 张牌（最上面 d 张扣着）在 room 像素高里怎么叠：先压扣着的，再压翻开的，实在太长就压到底，不出牌桌
function offsets(M,n,d,room){
 const u=Math.max(0,n-d-1)
 room-=M.h
 let od=M.dn,ou=M.un
 const over=()=>d*od+u*ou>room
 if(d&&over())od=Math.max(M.dMin,Math.min(M.dn,Math.floor((room-u*ou)/d)))
 if(u&&over())ou=Math.max(M.uMin,Math.min(M.un,Math.floor((room-d*od)/u)))
 if(u&&over())ou=Math.max(4,Math.floor((room-d*od)/u))
 if(d&&over())od=Math.max(2,Math.floor((room-u*ou)/d))
 return [od,ou]
}

// 压得很紧的一列：大牌的 24px 点数露不全，换成 12px 的小角标
const squeeze=(M,ou)=>M.fs>12&&ou<M.uMin?'cd-sm':''

// 点和拖：同一套指针事件。h.pick(牌, 空位, e) 返回 {els:[跟着手走的牌], …} 或 null；
// 拖动时调用 h.over(d)，松手时 h.drop(d)（拖过）或 h.tap(d)（只是点了一下），中途取消 h.cancel()
function pointer(board,h){
 let drag=null
 function down(e){
  if(drag||e.button>0)return
  const d=h.pick(e.target.closest('.cd-card'),e.target.closest('.cd-slot'),e)
  if(!d)return
  e.preventDefault()
  drag=Object.assign(d,{id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0,moving:false})
  try{board.setPointerCapture(e.pointerId)}catch{}
 }
 function move(e){
  const d=drag
  if(!d||e.pointerId!==d.id||!d.els)return
  const dx=Math.round(e.clientX-d.x),dy=Math.round(e.clientY-d.y)
  if(!d.moving&&Math.abs(dx)<6&&Math.abs(dy)<6)return
  d.moving=true;d.dx=dx;d.dy=dy
  d.els.forEach((c,k)=>{
   c.style.left=(c._x+dx)+'px';c.style.top=(c._y+dy)+'px';c.style.zIndex=300+k
   c.classList.add('cd-drag')
  })
  if(h.over)h.over(d)
 }
 function up(e){
  const d=drag
  if(!d||e.pointerId!==d.id)return
  drag=null
  try{board.releasePointerCapture(e.pointerId)}catch{}
  if(d.moving)h.drop(d);else h.tap(d)
 }
 function lost(e){
  if(drag&&e.pointerId===drag.id){drag=null;if(h.cancel)h.cancel()}
 }
 board.addEventListener('pointerdown',down)
 board.addEventListener('pointermove',move)
 board.addEventListener('pointerup',up)
 board.addEventListener('pointercancel',lost)
 board.addEventListener('lostpointercapture',lost)
 return{
  get active(){return !!drag},
  cancel(){if(drag){drag=null;if(h.cancel)h.cancel()}}
 }
}
// 两个矩形重叠的面积
const overlap=(ax,ay,bx,by,bw,bh,w,h)=>Math.max(0,Math.min(ax+w,bx+bw)-Math.max(ax,bx))*Math.max(0,Math.min(ay+h,by+bh)-Math.max(ay,by))

// 黄框：标出要落到哪 / 提示
function marker(cls='cd-tgt'){
 let els=[]
 return function(list){
  list=list?(Array.isArray(list)?list:[list]).filter(Boolean):[]
  if(list.length===els.length&&list.every((e,i)=>e===els[i]))return
  for(const e of els)e.classList.remove(cls)
  for(const e of list)e.classList.add(cls)
  els=list
 }
}
function shake(els){
 for(const e of els){e.classList.remove('cd-no');void e.offsetWidth;e.classList.add('cd-no')}
}
const fmt=ms=>{
 const s=Math.floor(ms/1000)
 return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')
}

// 纸牌游戏共用的词：牌名、牌桌上各处的名字
RestAnytime.strings('cards',{
 en:{'黑桃 {r}':'{r} of spades','红心 {r}':'{r} of hearts','梅花 {r}':'{r} of clubs','方块 {r}':'{r} of diamonds','扣着的牌':'Face-down card',
  '牌桌':'Table','牌库':'Stock','废牌':'Waste','空当':'Free cell','收牌区':'Foundation','第 {n} 列':'Column {n}',
  '黑桃收牌区':'Spades foundation','红心收牌区':'Hearts foundation','梅花收牌区':'Clubs foundation','方块收牌区':'Diamonds foundation',
  '撤销（Z）':'Undo (Z)','已赢 {n} 局':'{n} wins','已赢 1 局':'1 win','最佳 {t}':'Best {t}','{n} 步':'{n} moves','1 步':'1 move','新的最佳成绩！':'New best!',
  '点一下牌自动走 · 也可以拖':'Tap a card to move it, or drag it'},
 ja:{'黑桃 {r}':'スペードの{r}','红心 {r}':'ハートの{r}','梅花 {r}':'クラブの{r}','方块 {r}':'ダイヤの{r}','扣着的牌':'裏向きのカード',
  '牌桌':'テーブル','牌库':'山札','废牌':'捨て札','空当':'フリーセル','收牌区':'組札','第 {n} 列':'{n}列目',
  '黑桃收牌区':'スペードの組札','红心收牌区':'ハートの組札','梅花收牌区':'クラブの組札','方块收牌区':'ダイヤの組札',
  '撤销（Z）':'元に戻す（Z）','已赢 {n} 局':'{n}勝','已赢 1 局':'1勝','最佳 {t}':'ベスト {t}','{n} 步':'{n}手','1 步':'1手','新的最佳成绩！':'ベスト更新！',
  '点一下牌自动走 · 也可以拖':'タップで自動移動・ドラッグも可'}
})
// 张数、局数：英文单复数不同，1 单独一个键
const count=(key,n)=>n===1&&key.includes('{n}')?t(key.replace('{n}','1')):t(key,{n})

return{RANKS,SUITS,ART,suit,rank,red,name,DEFS,card,put,slot,at,dims,fit,offsets,squeeze,pointer,overlap,marker,shake,fmt,t,count}
})()
