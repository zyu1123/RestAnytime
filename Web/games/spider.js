// 蜘蛛纸牌。规则在 spider-gen.js，牌面、尺寸、拖放在 lib/cards.js。
// 牌堆的名字：'s' 牌库，'f' 收走的牌，'t0'..'t9' 十列。
;(()=>{
"use strict"
const C=RestAnytimeCards,P=SpiderGen
const {suit,rank}=P
const ct=C.t,t=(s,v)=>RestAnytime.t(s,v,'spider')
const MODES=[[1,'单色'],[2,'双色'],[4,'四色']]
const NAME={1:'单色',2:'双色',4:'四色'}
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{}
const load=()=>obj(RestAnytime.store.get('spider',null))
const modeOf=d=>NAME[d.mode]?+d.mode:1
const valid=(g,m)=>!!g&&typeof g==='object'&&!!P.dec(g.s,m)
// 经典算法：500 分起，每走一步（发牌、撤销也算）扣 1 分，每收走一组加 100 分
const scoreOf=(g,s)=>500-g.moves+100*s.found.length
const fresh=m=>({s:P.enc(P.deal(m)),moves:0,undo:[]})

function mount(root,api){
 const t=api.t
 const data=load()
 data.games=obj(data.games);data.won=obj(data.won);data.best=obj(data.best)
 let mode=modeOf(data)
 let game,S,M=null
 let confirming=false,confirmTimer=0,newBest=false,hintList=null,hintAt=0,hintTimer=0,msgTimer=0
 const at=[],colEls=[]

 const el=document.createElement('div')
 el.className='cd-app sp-app'
 el.innerHTML=
  '<div class="cd-top"><div class="seg" role="tablist" aria-label="'+t('花色')+'">'+
   MODES.map(([k,n])=>'<button role="tab" data-mode="'+k+'">'+t(n)+'</button>').join('')+
  '</div><div class="cd-stats">'+
   '<div class="cd-stat"><span class="g-label">'+t('步数')+'</span><span class="g-num sp-moves">0</span></div>'+
   '<div class="cd-stat"><span class="g-label">'+t('分数')+'</span><span class="g-num sp-score">500</span></div>'+
  '</div></div>'+
  '<div class="cd-wrap"><div class="cd-board" aria-label="'+ct('牌桌')+'"></div>'+
   '<div class="g-over sp-win" hidden><div><strong>'+t('完成！')+'</strong><b class="sp-winscore"></b><p class="sp-winnote"></p><button class="btn primary sp-again">'+t('再来一局')+'</button></div></div></div>'+
  '<div class="cd-side">'+
   '<div class="cd-tools sp-tools">'+
    '<button class="btn big sp-undo" title="'+ct('撤销（Z）')+'">'+t('撤销')+'</button>'+
    '<button class="btn big sp-hint" title="'+t('提示（H）')+'">'+t('提示')+'</button>'+
    '<button class="btn big sp-new">'+t('新的一局')+'</button>'+
   '</div>'+
   '<p class="cd-tally"></p>'+
   '<p class="cd-help">'+ct('点一下牌自动走 · 也可以拖')+'<br>'+t('点左上角的牌发牌（D）')+'<br>'+t('H 提示 · Z 撤销')+'</p>'+
  '</div>'+C.DEFS
 root.append(el)
 const q=s=>el.querySelector(s)
 const board=q('.cd-board'),newBtn=q('.sp-new'),undoBtn=q('.sp-undo'),hintBtn=q('.sp-hint'),tally=q('.cd-tally')
 const slots={s:C.slot(board,'',ct('牌库'))},cards=[]
 for(let j=0;j<8;j++)slots['f'+j]=C.slot(board,'',ct('收牌区'))
 for(let i=0;i<10;i++)slots['t'+i]=C.slot(board,'',ct('第 {n} 列',{n:i+1}))
 for(let n=0;n<104;n++){const d=C.card();d.dataset.n=n;board.append(d);cards.push(d)}
 const mark=C.marker(),hl=C.marker()

 const won=()=>S.found.length===8
 function save(){
  data.mode=mode
  api.store.set('spider',data)
 }
 function open(m){
  mode=m
  if(!valid(data.games[m],m))data.games[m]=fresh(m)
  game=data.games[m]
  S=P.dec(game.s,m);game.s=P.enc(S)
  game.undo=Array.isArray(game.undo)&&game.undo.every(u=>typeof u==='string'&&P.UNDO.test(u))?game.undo:[]
  game.moves=Math.max(0,Math.floor(+game.moves||0))
  if(won())game.undo=[]
  newBest=false;pick.cancel()
  cancelConfirm();clearHint();save();paint()
 }

 // ----- 操作 -----
 function move(a,k,b){
  const before=S.found.length
  game.undo.push(P.move(S,a,k,b))
  game.moves++
  api.sfx(S.found.length>before?'open':'tap')
  commit()
 }
 function deal(){
  if(won()||!S.stock.length)return
  if(!P.canDeal(S)){
   api.sfx('bad');msg(t('有空列时不能发牌'))
   clearHint();hl(S.cols.map((t,i)=>t.length?null:slots['t'+i]));hintTimer=setTimeout(clearHint,1500)
   return
  }
  const before=S.found.length
  game.undo.push(P.dealRow(S))
  game.moves++
  api.sfx(S.found.length>before?'open':'note');commit()
 }
 function undo(){
  if(won()||!game.undo.length)return
  const u=game.undo.pop(),s=P.dec(game.s,mode)
  const back=s&&P.undo(s,u)?P.dec(P.enc(s),mode):null
  if(back){
   S=back;game.s=P.enc(S)
   game.moves++   // 经典算法里撤销也算一步
   api.sfx('erase')
  }else game.undo=[]
  clearHint();save();paint()
 }
 function commit(){
  game.s=P.enc(S)
  clearHint()
  if(won()){
   game.undo=[]
   data.won[mode]=(Math.floor(+data.won[mode])||0)+1
   const sc=scoreOf(game,S)
   if(!(mode in data.best)||!Number.isFinite(+data.best[mode])||sc>+data.best[mode]){data.best[mode]=sc;newBest=true}
   api.sfx('win')
  }
  save();paint()
 }
 function newGame(){
  data.games[mode]=null
  open(mode);api.sfx('open')
 }
 function cancelConfirm(){
  clearTimeout(confirmTimer);confirming=false
  newBtn.textContent=t('新的一局');newBtn.classList.remove('warn')
 }
 // 提示：每按一次换下一步；黄框一会儿就消失
 function hint(){
  if(won())return
  if(!hintList){hintList=P.hints(S);hintAt=0}
  clearTimeout(hintTimer)
  if(!hintList.length){api.sfx('bad');msg(t('没有能走的了，试试撤销'));return}
  const h=hintList[hintAt++%hintList.length]
  if(h.deal)hl(stockTop())
  else{
   const els=colEls[h.a].slice(h.k).map(n=>cards[n]),u=S.cols[h.b]
   els.push(u.length?cards[colEls[h.b][u.length-1]]:slots['t'+h.b])
   hl(els)
  }
  api.sfx('note')
  hintTimer=setTimeout(()=>hl(null),1600)
 }
 function clearHint(){clearTimeout(hintTimer);hintList=null;hl(null)}
 function msg(text){
  clearTimeout(msgTimer)
  tally.textContent=text;tally.classList.add('sp-msg')
  msgTimer=setTimeout(()=>{msgTimer=0;paintTally()},2200)
 }

 // ----- 绘制：牌按顺序分给 104 个元素 -----
 const stockTop=()=>{for(let n=103;n>=0;n--)if(at[n]&&at[n].p==='s'&&!cards[n].hidden)return cards[n];return null}
 function paint(){
  if(!M||!S)return
  const X=M.X,top=M.h+M.rowGap,room=M.boardH-top
  let n=0
  const put=(f,p,i,x,y,z,down,show,cls)=>{at[n]={p,i};C.put(cards[n],f,x,y,z,down,show,cls);return n++}
  // 牌库：还能发几轮就摆几张牌背
  const so=Math.max(3,Math.round(M.w/10))
  S.stock.forEach((f,i)=>put(f,'s',i,X(0)+(i/10|0)*so,0,(i/10|0)+1,true,i%10===9,'cd-pile'))
  S.found.forEach((su,j)=>put(su*13+12,'f',j,X(2+j),0,1,false,true))
  S.cols.forEach((t,i)=>{
   const [od,ou]=C.offsets(M,t.length,S.down[i],room),sm=C.squeeze(M,ou)
   let y=top
   colEls[i]=t.map((f,k)=>{
    const e=put(f,'t'+i,k,X(i),y,k+1,k<S.down[i],true,sm)
    y+=k<S.down[i]?od:ou
    return e
   })
  })
  for(;n<104;n++){at[n]=null;cards[n].hidden=true}
  C.at(slots.s,X(0),0)
  for(let j=0;j<8;j++)C.at(slots['f'+j],X(2+j),0)
  for(let i=0;i<10;i++)C.at(slots['t'+i],X(i),top)
  mark(null);hl(null)

  for(const b of el.querySelectorAll('.seg button'))b.setAttribute('aria-selected',String(+b.dataset.mode===mode))
  undoBtn.disabled=won()||!game.undo.length
  hintBtn.disabled=won()
  q('.sp-moves').textContent=game.moves
  q('.sp-score').textContent=scoreOf(game,S)
  if(!msgTimer)paintTally()
  q('.sp-win').hidden=!won()
  if(won()){
   const best=+data.best[mode]
   const sc=scoreOf(game,S)
   q('.sp-winscore').textContent=sc===1?t('1 分'):t('{n} 分',{n:sc})
   q('.sp-winnote').textContent=t(NAME[mode])+' · '+C.count('{n} 步',game.moves)+(newBest?' · '+t('新的最高分！'):Number.isFinite(best)&&mode in data.best?' · '+t('最高 {n}',{n:best}):'')
  }
 }
 function paintTally(){
  tally.classList.remove('sp-msg')
  const n=Math.floor(+data.won[mode])||0,best=+data.best[mode]
  tally.textContent=n?t(n===1?'{mode}已赢 1 局':'{mode}已赢 {n} 局',{mode:t(NAME[mode]),n})+(Number.isFinite(best)&&mode in data.best?' · '+t('最高 {n} 分',{n:best}):''):''
 }
 function fit(){
  // 刚发好的牌（5 张扣着 + 1 张）再留十来张的地方
  const m=C.fit(root,el,10,(d,rowGap)=>2*d.h+rowGap+5*d.dn+10*d.un)
  if(!m)return
  M=m;pick.cancel();paint()
 }

 // ----- 点和拖 -----
 const pick=C.pointer(board,{
  pick(ce){
   if(!ce||won())return null
   const n=+ce.dataset.n,a=at[n]
   if(!a||a.p==='f')return null
   clearHint()
   if(a.p==='s')return{stock:true}
   const i=+a.p[1],k=a.i
   if(k<S.down[i])return null
   if(k<P.runStart(S,i))return{bad:[cards[n]]}
   return{from:i,k,els:colEls[i].slice(k).map(x=>cards[x])}
  },
  over(d){
   const b=dropAt(d)
   mark(b<0?null:S.cols[b].length?cards[colEls[b][S.cols[b].length-1]]:slots['t'+b])
  },
  drop(d){
   const b=dropAt(d)
   if(b>=0)move(d.from,d.k,b);else paint()
  },
  tap(d){
   if(d.stock){deal();return}
   const b=d.els?bestMove(d.from,d.k):-1
   if(b>=0)move(d.from,d.k,b)
   else{api.sfx('bad');C.shake(d.els||d.bad)}
  },
  cancel(){paint()}
 })
 // 点一下去哪：先找同花色大一点的，再找任意花色大一点的，最后才是空列
 function bestMove(a,k){
  let any=-1,empty=-1
  for(let j=1;j<10;j++){
   const b=(a+j)%10,u=S.cols[b]
   if(!P.canMove(S,a,k,b))continue
   if(!u.length){if(empty<0&&k>0)empty=b;continue}
   if(suit(u[u.length-1])===suit(S.cols[a][k]))return b
   if(any<0)any=b
  }
  return any>=0?any:empty
 }
 function dropAt(d){
  const lead=d.els[0],x=lead._x+d.dx,y=lead._y+d.dy,top=M.h+M.rowGap
  let best=-1,area=0
  for(let b=0;b<10;b++){
   if(!P.canMove(S,d.from,d.k,b))continue
   const a=C.overlap(x,y,M.X(b),top,M.w,M.boardH-top,M.w,M.h)
   if(a>area){area=a;best=b}
  }
  return best
 }

 const blur=e=>{if(e.detail)e.currentTarget.blur()}
 q('.seg').addEventListener('click',e=>{
  const b=e.target.closest('[data-mode]')
  if(b&&+b.dataset.mode!==mode){open(+b.dataset.mode);api.sfx('tap')}
  if(b&&e.detail)b.blur()
 })
 undoBtn.onclick=e=>{blur(e);undo()}
 hintBtn.onclick=e=>{blur(e);hint()}
 newBtn.onclick=e=>{
  blur(e)
  if(won()||!game.moves||confirming){newGame();return}
  confirming=true;newBtn.textContent=t('放弃这局？');newBtn.classList.add('warn')
  confirmTimer=setTimeout(cancelConfirm,3000)
 }
 q('.sp-again').onclick=newGame
 function onKey(e){
  const k=e.key
  if(e.altKey||pick.active)return
  if(e.metaKey||e.ctrlKey){
   if(k==='z'||k==='Z'){e.preventDefault();undo()}
   return
  }
  if(k==='z'||k==='Z')undo()
  else if(k==='h'||k==='H')hint()
  else if(k==='d'||k==='D')deal()
  else if(k===' '&&!(e.target.closest&&e.target.closest('button'))){e.preventDefault();deal()}
 }
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)

 fit();open(mode)
 return{
  pause(){save();pick.cancel();clearHint()},
  resume(){fit()},
  unmount(){
   save()
   clearTimeout(confirmTimer);clearTimeout(hintTimer);clearTimeout(msgTimer)
   document.removeEventListener('keydown',onKey)
   window.removeEventListener('resize',fit)
  }
 }
}

RestAnytime.register({
 id:'spider',name:'蜘蛛纸牌',desc:'两副牌，同花色排成一串',
 // 怎么玩：每条依次是中文、英文、日文
 rules:[
  ['两副牌一共 104 张。把同一花色的牌从 K 到 A 接成一整串，这一串就会被收走；收满八串就赢。','Two decks, 104 cards. Build a full run of one suit from king down to ace and it is taken away; clear eight runs to win.','トランプ 2 組、104 枚を使います。同じスートで K から A までひと続きにすると、その並びが取り除かれます。8 組取り除けば勝ちです。'],
  ['一张牌可以接在任何比它大 1 的牌下面，不管花色；但只有同一花色、连着的一串才能一起移动。空列可以放任何牌。','A card can go on any card one rank higher, whatever the suit — but only a run of the same suit in sequence can move together. An empty column takes any card.','カードは、スートに関係なく 1 つ大きい数字の上に置けます。ただし、まとめて動かせるのは同じスートで続いている並びだけです。空いた列にはどのカードでも置けます。'],
  ['没牌可走时点左上角的牌堆发牌：每列发一张，一共能发五次。有空列的时候不能发牌。','When you run out of moves, click the stock at the top left to deal one card onto every column, five times in all. You cannot deal while a column is empty.','動かせなくなったら左上の山札をクリックして配ります。各列に 1 枚ずつ、全部で 5 回配れます。空いた列があるときは配れません。'],
  ['难度分单色、双色、四色。分数从 500 开始，每走一步（发牌、撤销也算）扣 1 分，每收一串加 100 分。','Three levels: 1 suit, 2 suits, 4 suits. The score starts at 500, loses 1 per move (deals and undos count) and gains 100 per completed run.','難しさは 1スート・2スート・4スート の 3 段階。得点は 500 点から始まり、1 手ごとに 1 点減り（配るのも元に戻すのも 1 手）、1 組そろえるごとに 100 点増えます。'],
  ['操作：点一下牌，它会自动走到能去的地方，也可以拖；D 或空格发牌，H 提示，Z 撤销。','Controls: click a card and it moves to wherever it fits, or drag it. D or Space deals, H gives a hint, Z undoes.','操作：カードをクリックすると置ける場所へ自動で動きます。ドラッグでも動かせます。D かスペースで配る、H でヒント、Z で元に戻す。']
 ],
 icon:[
  '.......#........',
  '.......#........',
  '.......#........',
  '.......#........',
  '.......#........',
  '.......#........',
  '.#...#####...#..',
  '#.#.#######.#.#.',
  '#..##ww#ww##..#.',
  '.#.##ww#ww##.#..',
  '#.###########.#.',
  '#..#########..#.',
  '.##.#######.##..',
  '.#...#####...#..',
  '.#...........#..',
  '................'],
 status(){
  const d=load(),m=modeOf(d),g=obj(d.games)[m]
  if(valid(g,m)&&g.moves>0){
   const s=P.dec(g.s,m)
   if(s.found.length<8)return t('进行中 · {mode} · 已收 {n}/8',{mode:t(NAME[m]),n:s.found.length})
  }
  const won=obj(d.won),n=MODES.reduce((a,[k])=>a+(Math.floor(+won[k])||0),0)
  return n?C.count('已赢 {n} 局',n):''
 },
 mount
})

RestAnytime.strings('spider',{
 en:{'蜘蛛纸牌':'Spider',
  // 公共译文太长，24px 的按钮放不下
  '放弃这局？':'Give up?','两副牌，同花色排成一串':'Two decks: build runs of one suit',
  '单色':'1 suit','双色':'2 suits','四色':'4 suits','花色':'Suits','提示（H）':'Hint (H)',
  '点左上角的牌发牌（D）':'Tap the top-left pile to deal (D)','H 提示 · Z 撤销':'H for a hint · Z to undo',
  '有空列时不能发牌':'Fill the empty columns before dealing','没有能走的了，试试撤销':'No moves left. Try undoing.',
  '{n} 分':'{n} points','1 分':'1 point','新的最高分！':'New high score!','最高 {n}':'Best {n}',
  '{mode}已赢 {n} 局':'{mode}: {n} wins','{mode}已赢 1 局':'{mode}: 1 win','最高 {n} 分':'best {n} points','进行中 · {mode} · 已收 {n}/8':'In progress · {mode} · {n}/8 runs'},
 ja:{'蜘蛛纸牌':'スパイダー',
  '放弃这局？':'やめますか？','两副牌，同花色排成一串':'2組のカードで、同じスートを順に並べる',
  '单色':'1スート','双色':'2スート','四色':'4スート','花色':'スート数','提示（H）':'ヒント（H）',
  '点左上角的牌发牌（D）':'左上の山札をタップして配る（D）','H 提示 · Z 撤销':'H でヒント · Z で元に戻す',
  '有空列时不能发牌':'空いている列があると配れません','没有能走的了，试试撤销':'動かせる手がありません。元に戻してみましょう',
  '{n} 分':'{n}点','1 分':'1点','新的最高分！':'ハイスコア更新！','最高 {n}':'ハイスコア {n}',
  '{mode}已赢 {n} 局':'{mode}：{n}勝','{mode}已赢 1 局':'{mode}：1勝','最高 {n} 分':'ハイスコア {n}点','进行中 · {mode} · 已收 {n}/8':'プレイ中 · {mode} · {n}/8 完成'}
})
})()
