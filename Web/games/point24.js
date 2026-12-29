// 24 点：四张牌，加减乘除各用几次都行，每张牌正好用一次，算出 24。
// 一步一步来：点一张牌、一个运算符、再点一张牌，两张就合成一张新牌；剩下一张等于 24 就算对。
// 发牌和求解在 point24-gen.js（全用分数计算，只发算得出 24 的牌）。
;(()=>{
"use strict"
const G=Point24Gen
const RANK=['','A','2','3','4','5','6','7','8','9','10','J','Q','K']
const SUIT=['黑桃','红心','梅花','方块']
// 7×7 的花色小图
const SUIT_ART=[
 ['...#...','..###..','.#####.','#######','#######','...#...','..###..'],
 ['.##.##.','#######','#######','#######','.#####.','..###..','...#...'],
 ['..###..','..###..','#######','#######','##.#.##','...#...','..###..'],
 ['...#...','..###..','.#####.','#######','.#####.','..###..','...#...']
].map((rows,s)=>s&1?rows.map(r=>r.replace(/#/g,'r')):rows)
const OPS=['+','-','*','/']
const KEY_OP={'+':'+','=':'+','-':'-','_':'-','*':'*','x':'*','X':'*','/':'/'}
const fmt=ms=>{
 const s=Math.floor(ms/1000)
 return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')
}
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{}
const int=v=>Number.isFinite(+v)&&+v>0?Math.floor(+v):0
const load=()=>obj(RestAnytime.store.get('point24',null))
// 主页卡片上的状态不在 mount 里，用自己的范围查译文
const t=(s,v)=>RestAnytime.t(s,v,'point24')
const okHand=h=>Array.isArray(h)&&h.length===4&&h.every(c=>Array.isArray(c)&&Number.isInteger(c[0])&&c[0]>=1&&c[0]<=13&&Number.isInteger(c[1])&&c[1]>=0&&c[1]<=3)
 &&new Set(h.map(c=>c[0]*4+c[1])).size===4&&G.solvable(h.map(c=>c[0]))
// 按步骤把四张牌算到当前的样子。坏掉的步骤从那里截断
function play(hand,steps){
 const slots=hand.map(([r,s])=>({v:G.frac(r),r,s}))
 const ok=[]
 if(Array.isArray(steps))for(const st of steps){
  if(!Array.isArray(st)||st.length!==3)break
  const [i,op,j]=st
  if(!slots[i]||!slots[j]||i===j||!OPS.includes(op))break
  const v=G.calc(slots[i].v,op,slots[j].v)
  if(!v)break
  slots[j]={v,a:slots[i].v,b:slots[j].v,op};slots[i]=null
  ok.push([i,op,j])
 }
 return{slots,steps:ok}
}

function mount(root,api){
 const t=api.t
 const data=load()
 for(const k of ['solved','skipped','streak','best','total'])data[k]=int(data[k])
 let slots=[],steps=[],sel=-1,op=null,msg='',bad=false,paused=document.hidden,lastTick=performance.now(),showOver=true,wasOver=false,newBest=false
 const suitIcon=s=>api.icon(SUIT_ART[s],14)

 const el=document.createElement('div')
 el.className='game p24'
 el.innerHTML=
  '<div class="g-top p24-top">'+
   '<span class="p24-stat"><span class="g-label">'+t('连对')+'</span><b class="g-num p24-streak">0</b></span>'+
   '<span class="p24-stat"><span class="g-label">'+t('已解')+'</span><b class="g-num p24-solved">0</b></span>'+
   '<span class="p24-stat"><span class="g-label">'+t('平均')+'</span><b class="g-num p24-avg">--:--</b></span>'+
   '<span class="p24-stat"><span class="g-label">'+t('用时')+'</span><b class="g-num p24-clock">00:00</b></span>'+
  '</div>'+
  '<div class="p24-stage">'+
   '<div class="p24-cards">'+[0,1,2,3].map(k=>'<button class="p24-card" data-k="'+k+'"></button>').join('')+'</div>'+
   '<div class="p24-ops">'+OPS.map(o=>'<button class="btn p24-op" data-op="'+o+'" aria-label="'+t({'+':'加','-':'减','*':'乘','/':'除'}[o])+'">'+G.SIGN[o]+'</button>').join('')+'</div>'+
   '<p class="p24-log" aria-live="polite"></p>'+
   '<div class="g-over" hidden><div><strong></strong><b></b><p></p><div class="p24-overbtns"><button class="btn primary" data-act="next">'+t('下一题')+'</button><button class="btn" data-act="peek">'+t('收起')+'</button></div></div></div>'+
  '</div>'+
  '<div class="p24-side">'+
   '<div class="p24-tools">'+
    '<button class="btn big" data-act="undo" title="'+t('撤销一步（Z）')+'">'+t('撤销')+'</button>'+
    '<button class="btn big" data-act="restart" title="'+t('四张牌全部放回（R）')+'">'+t('重来')+'</button>'+
    '<button class="btn big" data-act="skip" title="'+t('跳过这题（连对会清零）')+'">'+t('换一题')+'</button>'+
    '<button class="btn big" data-act="answer" title="'+t('看一种解法（算作跳过）')+'">'+t('看答案')+'</button>'+
   '</div>'+
   '<p class="p24-tally"></p>'+
   '<p class="p24-help">'+t('点一张牌、一个运算符、再点一张牌')+'<br>'+t('键盘：1~4 选牌 · + - * / · Z 撤销')+'</p>'+
  '</div>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const cards=[...el.querySelectorAll('.p24-card')],over=q('.g-over'),clock=q('.p24-clock')

 function save(){api.store.set('point24',data)}
 function deal(){
  data.hand=G.deal().map(c=>[c.r,c.s])
  data.steps=[];data.elapsed=0;data.state='play'
 }
 function open(){
  if(!okHand(data.hand)||!['play','won','shown'].includes(data.state))deal()
  data.elapsed=+data.elapsed>0?+data.elapsed:0
  const r=play(data.hand,data.steps)
  slots=r.slots;steps=r.steps;data.steps=steps
  sel=-1;op=null;msg='';bad=false;showOver=true;newBest=false
  check(false)
  save();paint()
 }
 const left=()=>slots.filter(Boolean)
 // 只剩一张牌时判断对错
 function check(fresh){
  bad=false
  const l=left()
  if(l.length!==1)return
  if(G.is24(l[0].v)){
   if(data.state==='play'&&fresh){
    tick()
    data.state='won'
    data.solved++;data.streak++;data.total+=Math.round(data.elapsed)
    newBest=data.streak>data.best
    if(newBest)data.best=data.streak
    api.sfx('win')
   }
   if(data.state==='shown'&&fresh){showOver=true;api.sfx('note')}
  }else{
   bad=true
   msg=t('得 {v}，不是 24：撤销再试',{v:G.text(l[0].v)})
   if(fresh)api.sfx('bad')
  }
 }

 // ----- 操作 -----
 const busy=()=>data.state==='won'
 function pick(k){
  if(busy()||!slots[k])return
  if(sel<0||bad){sel=k;msg='';if(bad)op=null;api.sfx('tap')}
  else if(k===sel){sel=-1;op=null;msg=''}
  else if(op)combine(sel,op,k)
  else{sel=k;api.sfx('tap')}
  paint()
 }
 function setOp(o){
  if(busy()||left().length<2)return
  op=op===o?null:o
  api.sfx('tap');paint()
 }
 function combine(i,o,j){
  const v=G.calc(slots[i].v,o,slots[j].v)
  if(!v){msg=t('不能除以 0');op=null;api.sfx('bad');return}
  steps.push([i,o,j])
  slots[j]={v,a:slots[i].v,b:slots[j].v,op:o};slots[i]=null
  data.steps=steps
  msg=G.text(slots[j].a)+' '+G.SIGN[o]+' '+G.text(slots[j].b)+' = '+G.text(v)
  sel=-1;op=null
  if(left().length>1)api.sfx('note')
  check(true)
  save()
 }
 function undo(){
  if(busy()||!steps.length)return
  steps.pop()
  const r=play(data.hand,steps)
  slots=r.slots;data.steps=steps
  sel=-1;op=null;msg='';bad=false
  api.sfx('erase');save();paint()
 }
 function restart(){
  if(busy()||!steps.length)return
  steps=[];data.steps=[]
  slots=play(data.hand,[]).slots
  sel=-1;op=null;msg='';bad=false
  api.sfx('erase');save();paint()
 }
 function next(){
  if(data.state==='play'){data.skipped++;data.streak=0}
  deal();open();api.sfx('open')
 }
 function answer(){
  if(data.state!=='play')return
  tick()
  data.state='shown';data.skipped++;data.streak=0
  showOver=true
  api.sfx('note');save();paint()
 }

 // ----- 绘制 -----
 function face(c){
  if(!c)return ''
  if(c.r)return '<span class="p24-corner"><span>'+RANK[c.r]+'</span>'+suitIcon(c.s)+'</span>'+
   '<span class="p24-big">'+RANK[c.r]+'</span>'+(c.r===1||c.r>10?'<span class="p24-val">'+c.r+'</span>':'')
  const v=G.text(c.v)
  return '<span class="p24-big p24-len'+Math.min(6,v.length)+'">'+v+'</span>'
 }
 function paint(){
  cards.forEach((b,k)=>{
   const c=slots[k]
   b.className='p24-card'+(!c?' empty':c.r?(c.s&1?' red':''):' res')+(k===sel?' sel':'')+(c&&left().length===1?(bad?' bad':' win'):'')
   b.innerHTML=face(c)
   b.disabled=!c
   b.setAttribute('aria-label',!c?t('空'):c.r?t(c.r===1||c.r>10?'{suit} {rank}（{v}）':'{suit} {rank}',{suit:t(SUIT[c.s]),rank:RANK[c.r],v:c.r}):t('算出的 {v}',{v:G.text(c.v)}))
  })
  for(const b of el.querySelectorAll('.p24-op')){
   b.classList.toggle('on',b.dataset.op===op)
   b.disabled=busy()||left().length<2
  }
  let log=msg
  if(!log&&sel>=0&&slots[sel]&&!bad)log=G.text(slots[sel].v)+(op?' '+G.SIGN[op]+' ?':'')
  if(!log&&op&&sel<0)log='? '+G.SIGN[op]+' ?'
  const lg=q('.p24-log')
  lg.textContent=log||(data.state==='play'&&!steps.length?t('用这四张牌算出 24'):'')
  lg.classList.toggle('bad',bad||msg===t('不能除以 0'))
  q('.p24-streak').textContent=data.streak
  q('.p24-solved').textContent=data.solved
  q('.p24-avg').textContent=data.solved?fmt(data.total/data.solved):'--:--'
  clock.textContent=fmt(data.elapsed)
  q('[data-act=undo]').disabled=busy()||!steps.length
  q('[data-act=restart]').disabled=busy()||!steps.length
  q('[data-act=skip]').textContent=t(data.state==='play'?'换一题':'下一题')
  q('[data-act=answer]').disabled=data.state!=='play'
  q('.p24-tally').textContent=(data.best?t('最长连对 {n} 题',{n:data.best}):'')+(data.skipped?(data.best?' · ':'')+t('跳过 {n} 题',{n:data.skipped}):'')
  const ended=data.state==='won'||data.state==='shown'
  over.hidden=!(ended&&showOver)
  if(ended){
   const won=data.state==='won',done=left().length===1&&G.is24(left()[0].v)
   over.querySelector('strong').textContent=t(won?'24 点！':done?'算对了':'答案')
   over.querySelector('b').textContent=won?t('用时 {time}',{time:fmt(data.elapsed)}):G.solve(data.hand.map(c=>c[0]))
   over.querySelector('p').textContent=won?(data.streak>1?t('连对 {n} 题',{n:data.streak}):'')+(newBest&&data.streak>1?' · '+t('新纪录！'):''):t(done?'看过答案，不计成绩':'这题算跳过')
   over.querySelector('[data-act=peek]').hidden=won
   over.querySelector('b').classList.toggle('p24-sol',!won)
  }
  if(!over.hidden&&!wasOver)over.querySelector('[data-act=next]').focus({preventScroll:true})
  if(over.hidden&&over.contains(document.activeElement))document.activeElement.blur()
  wasOver=!over.hidden
 }
 function fit(){
  const W=root.clientWidth,H=root.clientHeight
  if(!W||!H)return
  const wide=W>=680&&H>=400
  const availW=wide?W-24-28-212:W-24
  const gap=W<400?8:12
  const cw=Math.max(56,Math.min(104,Math.floor((Math.min(availW,480)-3*gap-3)/4)))
  const ch=Math.round(cw*1.4)
  const sw=Math.max(4*cw+3*gap+3,Math.min(availW,372))
  const set=(k,v)=>el.style.setProperty(k,v+'px')
  set('--cw',cw);set('--ch',ch);set('--cg',gap);set('--sw',sw)
  el.dataset.big=cw>=84?48:36
  el.classList.toggle('wide',wide)
  paint()
 }

 // ----- 计时：每题单独计，暂停时不走 -----
 const ticking=()=>data.state==='play'
 function tick(){
  const now=performance.now()
  if(!paused&&ticking()){
   data.elapsed+=now-lastTick
   const s=fmt(data.elapsed)
   if(clock.textContent!==s)clock.textContent=s
  }
  lastTick=now
 }
 let beats=0
 const timer=setInterval(()=>{tick();if(++beats%20===0&&!paused&&ticking())save()},250)

 // ----- 事件 -----
 q('.p24-cards').addEventListener('click',e=>{
  const b=e.target.closest('.p24-card')
  if(b){pick(+b.dataset.k);if(e.detail)b.blur()}
 })
 q('.p24-ops').addEventListener('click',e=>{
  const b=e.target.closest('.p24-op')
  if(b){setOp(b.dataset.op);if(e.detail)b.blur()}
 })
 el.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]')
  if(!b)return
  const act=b.dataset.act
  if(act==='undo')undo()
  else if(act==='restart')restart()
  else if(act==='skip'||act==='next')next()
  else if(act==='answer')answer()
  else if(act==='peek'){showOver=false;paint()}
  if(e.detail&&b.isConnected)b.blur()
 })
 function onKey(e){
  if(e.metaKey||e.ctrlKey){
   if(e.key==='z'||e.key==='Z'){e.preventDefault();undo()}
   return
  }
  if(e.altKey)return
  const k=e.key
  if(k>='1'&&k<='4'&&k.length===1){
   // 第 n 张还在的牌（合成以后空出来的位置跳过）
   const live=slots.map((c,i)=>c?i:-1).filter(i=>i>=0)
   if(live[+k-1]!==undefined)pick(live[+k-1])
   e.preventDefault()
  }
  else if(KEY_OP[k]){e.preventDefault();setOp(KEY_OP[k])}
  else if(k==='z'||k==='Z'||k==='Backspace'){e.preventDefault();undo()}
  else if((k==='r'||k==='R')&&!e.repeat)restart()
  else if(k==='Enter'&&!over.hidden&&!(e.target instanceof HTMLButtonElement)){e.preventDefault();next()}
 }
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)

 open();fit()
 return{
  pause(){tick();paused=true;save()},
  resume(){lastTick=performance.now();paused=false},
  unmount(){
   tick();save()
   clearInterval(timer)
   document.removeEventListener('keydown',onKey)
   window.removeEventListener('resize',fit)
  }
 }
}

RestAnytime.register({
 id:'point24',name:'24 点',desc:'四张牌，加减乘除凑出 24',
 // 怎么玩：每条依次是中文、英文、日文
 rules:[
  ['用四张牌上的数字，通过加、减、乘、除算出 24。每张牌都要用，而且只能用一次。A 算 1，J、Q、K 算 11、12、13。','Use the numbers on four cards with +, -, × and ÷ to make 24. Every card must be used exactly once. An ace is 1; J, Q and K are 11, 12 and 13.','4 枚のカードの数字を、足す・引く・掛ける・割るで計算して 24 を作ります。カードは 4 枚とも 1 回ずつ使います。A は 1、J・Q・K は 11・12・13 です。'],
  ['一步一步地算：选一张牌、一个运算符、再选一张牌，这两张牌就合成一张（先选的在前面，减法和除法要注意顺序）。最后剩下的一张正好是 24 就对了。','Work one step at a time: pick a card, an operator and another card, and the two merge into one (the first card goes first, which matters for - and ÷). When one card is left, it must be exactly 24.','1 手ずつ計算します：カード、演算子、もう 1 枚のカードの順に選ぶと、2 枚が 1 枚にまとまります（先に選んだほうが前。引き算と割り算は順番に注意）。最後に残った 1 枚がちょうど 24 なら正解です。'],
  ['中间结果可以是分数或负数。发出来的每一题都有解。','Fractions and negative numbers are allowed along the way. Every hand dealt has a solution.','途中の答えは分数やマイナスになってもかまいません。出題される手は必ず解けます。'],
  ['「换一题」和「看答案」都算跳过，连对的次数会清零。','Skip and Answer both count as skipping and reset your streak.','「スキップ」と「答え」はどちらもスキップ扱いで、連続正解が 0 に戻ります。'],
  ['操作：点牌和运算符；键盘 1–4 选牌，+ - * / 选运算符，Z 撤销，R 重来。','Controls: click cards and operators. Keys 1–4 pick a card, + - * / pick an operator, Z undoes, R restarts.','操作：カードと演算子をクリック。キーボードは 1〜4 でカード、+ - * / で演算子、Z で元に戻す、R でやり直し。']
 ],
 icon:[
  '................',
  '########........',
  '#wwwwww#........',
  '#wwwwww########.',
  '#wrrrww#wwwwww#.',
  '#wwwrww#wwwwww#.',
  '#wrrrww#wbwbww#.',
  '#wrwwww#wbwbww#.',
  '#wrrrww#wbbbww#.',
  '#wwwwww#wwwbww#.',
  '#wwwwww#wwwbww#.',
  '#wwwwww#wwwwww#.',
  '########wwwwww#.',
  '.......#wwwwww#.',
  '.......########.',
  '................'],
 status(){
  const d=load()
  if(d.state==='play'&&Array.isArray(d.steps)&&d.steps.length&&okHand(d.hand))return t('进行中 · {time}',{time:fmt(+d.elapsed||0)})
  const n=int(d.solved),s=int(d.streak)
  return n?t(n===1?'已解 1 题':'已解 {n} 题',{n})+(s>1?' · '+t('连对 {n}',{n:s}):''):''
 },
 mount
})

// 译文：键是中文原文
RestAnytime.strings('point24',{
 en:{
  '24 点':'Make 24','四张牌，加减乘除凑出 24':'Make 24 from four cards with + - × ÷',
  '连对':'Streak','已解':'Solved','平均':'Avg',
  '加':'Plus','减':'Minus','乘':'Times','除':'Divided by',
  '下一题':'Next','收起':'Hide',
  '撤销一步（Z）':'Undo one step (Z)','四张牌全部放回（R）':'Put all four cards back (R)',
  '跳过这题（连对会清零）':'Skip this one (resets your streak)','换一题':'Skip',
  '看一种解法（算作跳过）':'Show a solution (counts as a skip)','看答案':'Answer',
  '点一张牌、一个运算符、再点一张牌':'Tap a card, an operator, then another card','键盘：1~4 选牌 · + - * / · Z 撤销':'Keys:\u00a01-4\u00a0pick\u00a0a\u00a0card\u00a0· +\u00a0-\u00a0*\u00a0/\u00a0· Z\u00a0undo',
  '得 {v}，不是 24：撤销再试':"{v} isn't 24. Undo and retry.",'不能除以 0':'Cannot divide by 0',
  '空':'Empty','黑桃':'Spades','红心':'Hearts','梅花':'Clubs','方块':'Diamonds',
  '{suit} {rank}':'{rank} of {suit}','{suit} {rank}（{v}）':'{rank} of {suit} ({v})','算出的 {v}':'Result {v}',
  '用这四张牌算出 24':'Make 24 with these cards',
  '最长连对 {n} 题':'Longest streak {n}','跳过 {n} 题':'Skipped {n}',
  '24 点！':'Made 24!','算对了':'Correct','答案':'Answer','用时 {time}':'Time {time}',
  '连对 {n} 题':'Streak {n}','新纪录！':'New record!','看过答案，不计成绩':'Answer shown, not scored','这题算跳过':'Counted as a skip',
  '进行中 · {time}':'In progress · {time}','已解 {n} 题':'{n} solved','已解 1 题':'1 solved','连对 {n}':'streak {n}'
 },
 ja:{
  '24 点':'メイク24','四张牌，加减乘除凑出 24':'4枚のカードを四則演算で24にしよう',
  '连对':'連続','已解':'正解','平均':'平均',
  '加':'足す','减':'引く','乘':'掛ける','除':'割る',
  '下一题':'次の問題','收起':'閉じる',
  '撤销一步（Z）':'1手戻す（Z）','四张牌全部放回（R）':'4枚とも元に戻す（R）',
  '跳过这题（连对会清零）':'この問題をスキップ（連続正解はリセット）','换一题':'スキップ',
  '看一种解法（算作跳过）':'解き方を1つ表示（スキップ扱い）','看答案':'答え',
  '点一张牌、一个运算符、再点一张牌':'カード、演算子、カードの順にタップ','键盘：1~4 选牌 · + - * / · Z 撤销':'キー：1~4\u00a0でカード\u00a0· +\u00a0-\u00a0*\u00a0/\u00a0· Z\u00a0で戻す',
  '得 {v}，不是 24：撤销再试':'{v} は 24 ではありません','不能除以 0':'0 では割れません',
  '空':'空き','黑桃':'スペード','红心':'ハート','梅花':'クラブ','方块':'ダイヤ',
  '{suit} {rank}':'{suit}の{rank}','{suit} {rank}（{v}）':'{suit}の{rank}（{v}）','算出的 {v}':'計算結果 {v}',
  '用这四张牌算出 24':'この4枚で24を作ろう',
  '最长连对 {n} 题':'最長 {n} 問連続','跳过 {n} 题':'スキップ {n} 問',
  '24 点！':'24 完成！','算对了':'正解','答案':'答え','用时 {time}':'タイム {time}',
  '连对 {n} 题':'{n} 問連続','新纪录！':'新記録！','看过答案，不计成绩':'答えを見たので記録なし','这题算跳过':'この問題はスキップ扱い',
  '进行中 · {time}':'プレイ中 · {time}','已解 {n} 题':'{n} 問正解','已解 1 题':'1 問正解','连对 {n}':'{n} 連続'
 }
})
})()
