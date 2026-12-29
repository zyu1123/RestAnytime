// 计分板：2–8 个玩家或队伍。每一笔分数都记在表里，总分就是表里各行相加，所以撤销永远对得上。
;(()=>{
"use strict"
const MINP=2,MAXP=8,MAXUNDO=300,MAXROWS=500,LIM=1e6
// 颜色全部来自主题：四个主色，加上它们两两混出来的三种，再加一个中性色
const COLORS=['var(--red)','var(--blue)','var(--green)','var(--yellow)',
 'color-mix(in srgb,var(--red) 50%,var(--yellow))','color-mix(in srgb,var(--red) 45%,var(--blue))',
 'color-mix(in srgb,var(--green) 50%,var(--blue))','var(--mid)']
const MODES=[['free','随时加减'],['round','按轮记分']]
const CROWN=['............','............','.#...##...#.','.##.#yy#.##.','.#y#yyyy#y#.','.#yyyyyyyy#.','.#yyyyyyyy#.','.##########.','............','............','............','............']
const X_ICON=['............','............','............','..##....##..','...##..##...','....####....','....####....','...##..##...','..##....##..','............','............','............']

const tr=(s,v)=>RestAnytime.t(s,v,'score')
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{}
const int=v=>Number.isInteger(v)&&Math.abs(v)<=LIM*100?v:0
// 默认的两位玩家用当前语言起名；存下来以后就是用户自己的名字，不再翻译
function fresh(){
 return{players:[{name:tr('小红'),c:0},{name:tr('小蓝'),c:1}],rows:[],undo:[],mode:'free',target:null,won:false,draft:[]}
}
function load(){
 const d=obj(RestAnytime.store.get('score',null)),out=fresh()
 if(Array.isArray(d.players)){
  const ps=d.players.map(obj).filter(p=>typeof p.name==='string').slice(0,MAXP)
   .map((p,i)=>({name:p.name.slice(0,10),c:Number.isInteger(p.c)&&p.c>=0&&p.c<COLORS.length?p.c:i%COLORS.length}))
  if(ps.length>=MINP)out.players=ps
 }
 const n=out.players.length
 if(Array.isArray(d.rows))
  out.rows=d.rows.map(obj).filter(r=>(r.k==='r'||r.k==='a')&&Array.isArray(r.v)&&r.v.length===n)
   .map(r=>({k:r.k,v:r.v.map(int)})).slice(-MAXROWS)
 // 撤销记录必须和表格对得上，否则整个丢掉
 if(Array.isArray(d.undo)){
  const u=d.undo.map(obj)
  let ok=u.length<=MAXUNDO
  for(const e of u)if(!(e.t==='round'||e.t==='add'&&Number.isInteger(e.p)&&e.p>=0&&e.p<n&&int(e.v)===e.v))ok=false
  if(ok)out.undo=u.map(e=>e.t==='round'?{t:'round'}:{t:'add',p:e.p,v:e.v,nr:e.nr===true})
 }
 out.mode=d.mode==='round'?'round':'free'
 out.target=Number.isInteger(d.target)&&d.target>0&&d.target<=LIM?d.target:null
 out.won=d.won===true
 out.draft=Array.isArray(d.draft)?d.draft.slice(0,n).map(s=>typeof s==='string'?s.slice(0,8):''):[]
 return out
}
const totals=d=>d.players.map((_,i)=>d.rows.reduce((s,r)=>s+(r.v[i]||0),0))
const parse=s=>{
 const t=String(s).trim().replace(/^＋/,'+').replace(/^[－—]/,'-')
 return /^[+-]?\d{1,6}$/.test(t)?parseInt(t,10):NaN
}

function mount(root,api){
 const data=load()
 let confirmReset=false,resetTimer=0,confirmDel=-1,delTimer=0,showWin=false,wide=false

 const el=document.createElement('div')
 el.className='sc'
 el.innerHTML=
  '<div class="sc-bar">'+
   '<div class="seg sc-mode" role="tablist" aria-label="'+api.t('记分方式')+'">'+MODES.map(([k,n])=>'<button role="tab" data-mode="'+k+'">'+api.t(n)+'</button>').join('')+'</div>'+
   '<div class="sc-acts"><button class="btn sc-undo" title="'+api.t('撤销（Ctrl+Z）')+'">'+api.t('撤销')+'</button><button class="btn sc-reset">'+api.t('重置')+'</button><button class="btn sc-addp">'+api.t('加一位')+'</button></div>'+
   '<label class="sc-target"><span class="g-label">'+api.t('目标分')+'</span><input inputmode="numeric" maxlength="7" placeholder="'+api.t('不设')+'"></label>'+
  '</div>'+
  '<div class="sc-boardwrap"><div class="sc-cards"></div>'+
   '<div class="g-over sc-win" hidden><div><strong class="sc-winname"></strong><b class="sc-winscore"></b><p></p>'+
    '<div class="sc-winbtns"><button class="btn primary sc-again">'+api.t('新的一局')+'</button><button class="btn sc-goon">'+api.t('继续记分')+'</button></div></div></div>'+
  '</div>'+
  '<button class="btn big primary sc-commit"></button>'+
  '<div class="sc-histwrap"><table class="sc-hist"></table></div>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const cardsEl=q('.sc-cards'),histEl=q('.sc-hist'),targetIn=q('.sc-target input'),commitBtn=q('.sc-commit')

 const save=()=>api.store.set('score',data)

 // ---------- 记分 ----------
 function add(p,v){
  if(!v||!Number.isInteger(v))return
  const last=data.rows[data.rows.length-1],nr=!last||last.k!=='a'
  if(nr)data.rows.push({k:'a',v:data.players.map(()=>0)})
  data.rows[data.rows.length-1].v[p]+=v
  pushUndo({t:'add',p,v,nr})
  api.sfx(v>0?'tap':'erase')
  changed(p)
 }
 function commitRound(){
  const vals=[]
  let bad=-1
  data.players.forEach((_,i)=>{
   const s=(data.draft[i]||'').trim()
   const v=s===''?0:parse(s)
   if(Number.isNaN(v)&&bad<0)bad=i
   vals.push(v)
  })
  if(bad>=0){
   api.sfx('bad')
   const inp=cardsEl.querySelectorAll('.sc-draft')[bad]
   if(inp){inp.classList.add('sc-bad');inp.focus()}
   return
  }
  data.rows.push({k:'r',v:vals})
  if(data.rows.length>MAXROWS)data.rows.shift()
  data.draft=[]
  pushUndo({t:'round'})
  api.sfx('note')
  changed(-1)
 }
 function pushUndo(e){
  data.undo.push(e)
  if(data.undo.length>MAXUNDO)data.undo.shift()
 }
 function undo(){
  const e=data.undo.pop()
  if(!e)return
  const last=data.rows[data.rows.length-1]
  if(e.t==='round'){if(last&&last.k==='r')data.rows.pop()}
  else if(last&&last.k==='a'){
   last.v[e.p]-=e.v
   if(e.nr)data.rows.pop()
  }
  api.sfx('erase')
  changed(-1)
 }
 function reset(){
  data.rows=[];data.undo=[];data.won=false;data.draft=[];showWin=false
  cancelConfirm();api.sfx('open');save();paint()
 }
 // 每次改动后：检查有没有人到达目标分
 function changed(){
  const t=totals(data)
  if(data.target){
   const top=Math.max(...t)
   if(top>=data.target&&!data.won){data.won=true;showWin=true;api.sfx('win')}
   else if(top<data.target){data.won=false;showWin=false}
  }
  save();paint()
 }

 // ---------- 绘制 ----------
 function paint(){
  const t=totals(data),n=data.players.length
  const top=Math.max(...t),lead=data.rows.length&&t.some(v=>v!==top)
  const round=data.mode==='round'
  for(const b of el.querySelectorAll('.sc-mode button'))b.setAttribute('aria-selected',String(b.dataset.mode===data.mode))
  // 卡片：结构变了才重建，免得输入框丢焦点
  const sig=n+'|'+data.mode
  if(cardsEl._sig!==sig){
   cardsEl._sig=sig
   cardsEl.innerHTML=data.players.map((_,i)=>
    '<div class="sc-card" data-p="'+i+'">'+
     '<div class="sc-head"><button class="sc-sw" aria-label="'+api.t('换颜色')+'" title="'+api.t('换颜色')+'"></button>'+
      '<input class="sc-name" maxlength="10" aria-label="'+api.t('名字')+'">'+
      '<button class="sc-del" aria-label="'+api.t('去掉这一位')+'" title="'+api.t('去掉这一位')+'">'+api.icon(X_ICON,24)+'</button></div>'+
     '<div class="sc-scorebox"><span class="sc-crown" title="'+api.t('领先')+'">'+api.icon(CROWN,24)+'</span><b class="sc-score"></b></div>'+
     '<div class="sc-confirm"><button class="btn warn sc-delyes">'+api.t('去掉')+'</button><button class="btn sc-delno">'+api.t('取消')+'</button></div>'+
     (round
      ?'<label class="sc-roundin"><span class="g-label">'+api.t('本轮')+'</span><input class="sc-draft" inputmode="numeric" maxlength="7" placeholder="0"></label>'
      :'<div class="sc-pm"><button class="btn sc-minus" aria-label="'+api.t('减 1')+'">-1</button><button class="btn sc-plus" aria-label="'+api.t('加 1')+'">+1</button></div>'+
       '<div class="sc-custom"><input class="sc-amt" inputmode="numeric" maxlength="7" placeholder="'+api.t('±分')+'" aria-label="'+api.t('自定分数')+'"><button class="btn sc-apply">'+api.t('加')+'</button></div>')+
    '</div>').join('')
   cardsEl.querySelectorAll('.sc-draft').forEach((inp,i)=>{inp.value=data.draft[i]||''})
  }
  cardsEl.querySelectorAll('.sc-card').forEach((c,i)=>{
   const p=data.players[i]
   c.style.setProperty('--pc',COLORS[p.c])
   const name=c.querySelector('.sc-name')
   if(document.activeElement!==name)name.value=p.name
   const isLead=!!lead&&t[i]===top
   c.classList.toggle('lead',isLead)
   c.querySelector('.sc-crown').hidden=!isLead
   c.querySelector('.sc-score').textContent=t[i]
   c.querySelector('.sc-del').hidden=n<=MINP
   c.classList.toggle('confirm',confirmDel===i)
  })
  commitBtn.hidden=!round
  const rounds=data.rows.filter(r=>r.k==='r').length
  commitBtn.textContent=api.t('记一轮（第 {n} 轮）',{n:rounds+1})
  q('.sc-undo').disabled=!data.undo.length
  q('.sc-addp').disabled=n>=MAXP
  const rb=q('.sc-reset')
  rb.disabled=!data.rows.length&&!confirmReset
  rb.textContent=api.t(confirmReset?'确定清零？':'重置')
  rb.classList.toggle('warn',confirmReset)
  if(document.activeElement!==targetIn)targetIn.value=data.target||''
  paintHist(t)
  paintWin(t)
 }
 function paintHist(t){
  const wrap=q('.sc-histwrap')
  wrap.hidden=!data.rows.length
  if(!data.rows.length){histEl.innerHTML='';return}
  let k=0
  const cell=v=>'<td'+(v>0?' class="up"':v<0?' class="down"':'')+'>'+(v>0?'+'+v:v===0?'·':String(v))+'</td>'
  let h='<thead><tr><th></th>'+data.players.map((p,i)=>'<th style="--pc:'+COLORS[p.c]+'"><span></span></th>').join('')+'</tr></thead><tbody>'
  for(const r of data.rows)h+='<tr'+(r.k==='a'?' class="adj"':'')+'><th>'+(r.k==='r'?api.t('第 {n} 轮',{n:++k}):api.t('调整'))+'</th>'+r.v.map(cell).join('')+'</tr>'
  h+='</tbody><tfoot><tr><th>'+api.t('总分')+'</th>'+t.map(v=>'<td>'+String(v)+'</td>').join('')+'</tr></tfoot>'
  histEl.innerHTML=h
  histEl.querySelectorAll('thead th span').forEach((s,i)=>{s.textContent=data.players[i].name||api.t('玩家 {n}',{n:i+1})})
  wrap.scrollTop=wrap.scrollHeight
 }
 function paintWin(t){
  const box=q('.sc-win')
  box.hidden=!showWin
  if(!showWin)return
  const top=Math.max(...t),who=data.players.filter((_,i)=>t[i]===top).map(p=>p.name||api.t('无名'))
  q('.sc-winname').textContent=who.length>1?api.t('{names} 并列 赢了！',{names:who.join(api.lang==='en'?', ':'、')}):api.t('{name} 赢了！',{name:who[0]})
  q('.sc-winscore').textContent=top===1?api.t('1 分'):api.t('{n} 分',{n:top})
  q('.sc-win p').textContent=data.target===1?api.t('目标 1 分'):api.t('目标 {n} 分',{n:data.target})
 }
 function cancelConfirm(){
  clearTimeout(resetTimer);confirmReset=false
 }
 function cancelDel(){
  clearTimeout(delTimer);confirmDel=-1
 }
 function fit(){
  const W=root.clientWidth
  if(!W)return
  wide=W>=720
  el.classList.toggle('wide',wide)
  // 卡片的列数和宽度都取整数像素
  const n=data.players.length,avail=Math.min(W-24,wide?1000:W-24)
  let cols=wide?Math.min(n<=4?n:Math.ceil(n/2),4):2
  if(wide&&n===2)cols=2
  let cw=Math.floor((avail-(cols-1)*12)/cols)
  cw=Math.min(cw,wide?260:300)
  el.style.setProperty('--cw',cw+'px')
  el.style.setProperty('--cols',cols)
  el.style.setProperty('--tw',cols*cw+(cols-1)*12+'px')
  el.classList.toggle('big',cw>=200)
 }

 // ---------- 事件 ----------
 el.addEventListener('click',e=>{
  const t=e.target,card=t.closest('.sc-card'),p=card?+card.dataset.p:-1
  if(t.closest('.sc-mode [data-mode]')){
   const m=t.closest('[data-mode]').dataset.mode
   if(m!==data.mode){data.mode=m;save();paint();fit();api.sfx('tap')}
   return
  }
  if(t.closest('.sc-plus')){add(p,1);return}
  if(t.closest('.sc-minus')){add(p,-1);return}
  if(t.closest('.sc-apply')){applyCustom(card);return}
  if(t.closest('.sc-sw')){
   const used=new Set(data.players.filter((_,i)=>i!==p).map(x=>x.c))
   let c=data.players[p].c
   for(let k=1;k<=COLORS.length;k++){const nc=(c+k)%COLORS.length;if(!used.has(nc)||k===COLORS.length){c=nc;break}}
   data.players[p].c=c;save();paint();api.sfx('tap')
   return
  }
  if(t.closest('.sc-delno')){cancelDel();paint();return}
  if(t.closest('.sc-del')||t.closest('.sc-delyes')){
   if(data.players.length<=MINP)return
   const hasScore=data.rows.some(r=>r.v[p])
   if(hasScore&&confirmDel!==p){cancelDel();confirmDel=p;delTimer=setTimeout(()=>{cancelDel();paint()},4000);paint();return}
   cancelDel()
   data.players.splice(p,1)
   for(const r of data.rows)r.v.splice(p,1)
   data.rows=data.rows.filter(r=>r.k==='r'||r.v.some(Boolean))
   data.undo=[];data.draft.splice(p,1)
   api.sfx('erase');save();fit();paint()
   return
  }
  if(t.closest('.sc-addp')){
   if(data.players.length>=MAXP)return
   const used=new Set(data.players.map(x=>x.c))
   const c=[...COLORS.keys()].find(k=>!used.has(k))??0
   const names=new Set(data.players.map(x=>x.name))
   let k=data.players.length+1
   while(names.has(api.t('玩家 {n}',{n:k})))k++
   data.players.push({name:api.t('玩家 {n}',{n:k}),c})
   for(const r of data.rows)r.v.push(0)
   api.sfx('tap');save();fit();paint()
   return
  }
  if(t.closest('.sc-undo')){undo();return}
  if(t.closest('.sc-reset')){
   if(!data.rows.length)return
   if(!confirmReset){confirmReset=true;resetTimer=setTimeout(()=>{cancelConfirm();paint()},3000);paint();return}
   reset();return
  }
  if(t.closest('.sc-commit')){commitRound();return}
  if(t.closest('.sc-again')){reset();return}
  if(t.closest('.sc-goon')){showWin=false;paint();return}
 })
 function applyCustom(card){
  const inp=card.querySelector('.sc-amt'),v=parse(inp.value)
  if(Number.isNaN(v)||!v){inp.classList.add('sc-bad');api.sfx('bad');return}
  inp.value='';inp.classList.remove('sc-bad')
  add(+card.dataset.p,v)
 }
 el.addEventListener('input',e=>{
  const t=e.target,card=t.closest('.sc-card')
  t.classList.remove('sc-bad')
  if(t.classList.contains('sc-name')){
   data.players[+card.dataset.p].name=t.value.slice(0,10);save();paintHist(totals(data))
  }else if(t.classList.contains('sc-draft')){
   data.draft[+card.dataset.p]=t.value.slice(0,8);save()
  }else if(t===targetIn){
   const v=parse(t.value)
   data.target=Number.isInteger(v)&&v>0?v:null
   // 改了目标分：如果已经有人到达，不再弹窗，只在之后新到达时宣布
   const top=Math.max(...totals(data))
   data.won=!!data.target&&top>=data.target
   showWin=false
   save();paint()
  }
 })
 el.addEventListener('keydown',e=>{
  const t=e.target
  if(e.key!=='Enter'||!(t instanceof HTMLInputElement))return
  e.preventDefault()
  if(t.classList.contains('sc-amt'))applyCustom(t.closest('.sc-card'))
  else if(t.classList.contains('sc-draft')){
   const all=[...cardsEl.querySelectorAll('.sc-draft')],i=all.indexOf(t)
   if(i<all.length-1)all[i+1].focus()
   else{commitRound();const f=cardsEl.querySelector('.sc-draft');f&&f.focus()}
  }else t.blur()
 })
 function onKey(e){
  if((e.metaKey||e.ctrlKey)&&!e.shiftKey&&(e.key==='z'||e.key==='Z')){
   if(e.target instanceof HTMLInputElement)return
   e.preventDefault();undo()
  }
 }
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)

 fit();paint()
 return{
  pause(){},
  resume(){},
  unmount(){
   clearTimeout(resetTimer);clearTimeout(delTimer)
   save()
   document.removeEventListener('keydown',onKey)
   window.removeEventListener('resize',fit)
  }
 }
}

RestAnytime.register({
 id:'score',cat:'tool',name:'计分板',desc:'打牌桌游记分，2 到 8 人',
 icon:[
  '................',
  '................',
  '.##############.',
  '.#rrrrr##bbbbb#.',
  '.#rrrrr##bbbbb#.',
  '.##############.',
  '.#wwwww##wwwww#.',
  '.#ww#ww##w###w#.',
  '.#w##ww##www#w#.',
  '.#ww#ww##w###w#.',
  '.#ww#ww##w#www#.',
  '.#w###w##w###w#.',
  '.#wwwww##wwwww#.',
  '.##############.',
  '................',
  '................'],
 status(){
  const d=load()
  if(!d.rows.length)return ''
  const t=totals(d),top=Math.max(...t),who=d.players.filter((_,i)=>t[i]===top)
  const rounds=d.rows.filter(r=>r.k==='r').length
  const body=who.length===d.players.length?tr('平分 {n}',{n:top}):who.length>1?tr('{k} 人并列 {n}',{k:who.length,n:top}):tr('{name} 领先 {n}',{name:who[0].name||tr('无名'),n:top})
  return rounds?tr('第 {n} 轮',{n:rounds})+' · '+body:body
 },
 mount
})
RestAnytime.strings('score',{
 en:{
  '计分板':'Scoreboard','打牌桌游记分，2 到 8 人':'Keep score for card and board games, 2–8 players',
  '小红':'Red','小蓝':'Blue','随时加减':'Anytime','按轮记分':'By round','记分方式':'Scoring mode',
  '撤销（Ctrl+Z）':'Undo (Ctrl+Z)','加一位':'Add player','目标分':'Target','不设':'None','继续记分':'Keep scoring',
  '换颜色':'Change color','名字':'Name','去掉这一位':'Remove this player','领先':'Leading','去掉':'Remove','本轮':'This round',
  '减 1':'Minus 1','加 1':'Plus 1','±分':'±pts','自定分数':'Custom points','加':'Add',
  '记一轮（第 {n} 轮）':'Record round {n}','确定清零？':'Clear all?','第 {n} 轮':'Round {n}','调整':'Adjust','总分':'Total','玩家 {n}':'P{n}',
  '无名':'No name','{names} 并列 赢了！':'{names} tie for the win!','{name} 赢了！':'{name} wins!','1 分':'1 pt','{n} 分':'{n} pts','目标 1 分':'Target: 1 pt','目标 {n} 分':'Target: {n} pts',
  '平分 {n}':'All tied at {n}','{k} 人并列 {n}':'{k}-way tie at {n}','{name} 领先 {n}':'{name} leads with {n}'
 },
 ja:{
  '计分板':'スコアボード','打牌桌游记分，2 到 8 人':'カードやボードゲームの得点記録（2〜8 人）',
  '小红':'レッド','小蓝':'ブルー','随时加减':'いつでも加減','按轮记分':'ラウンド制','记分方式':'記録方法',
  '撤销（Ctrl+Z）':'元に戻す（Ctrl+Z）','加一位':'プレイヤー追加','目标分':'目標点','不设':'なし','继续记分':'続ける',
  '换颜色':'色を変える','名字':'名前','去掉这一位':'このプレイヤーを外す','领先':'トップ','去掉':'外す','本轮':'今回',
  '减 1':'1 減らす','加 1':'1 増やす','±分':'±点','自定分数':'任意の点数','加':'加算',
  '记一轮（第 {n} 轮）':'{n} 回戦を記録','确定清零？':'全部消しますか？','第 {n} 轮':'{n} 回戦','调整':'調整','总分':'合計','玩家 {n}':'{n}人目',
  '无名':'名無し','{names} 并列 赢了！':'{names}が同点で勝ち！','{name} 赢了！':'{name}の勝ち！','1 分':'1 点','{n} 分':'{n} 点','目标 1 分':'目標 1 点','目标 {n} 分':'目標 {n} 点',
  '平分 {n}':'全員同点 {n}','{k} 人并列 {n}':'{k} 人が同点 {n}','{name} 领先 {n}':'{name}がトップ {n}'
 }
})
})()
