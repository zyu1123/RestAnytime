// 在页面里执行的检查，应用（Tests/App.swift）和 Chrome（Tests/web.mjs）共用。
// 打开一个入口、点前几个按钮，返回发现的问题；空数组就是没问题。

// 版面上的毛病：两段字压在一起、短短几个字被挤得一个字占一行、顶栏标题被切掉一截
function layout(){
 const out=[],W=innerWidth,H=innerHeight,css=e=>getComputedStyle(e)
 const shown=e=>{for(;e&&e!==document.documentElement;e=e.parentElement){const s=css(e);if(s.display==='none'||s.visibility==='hidden'||+s.opacity<.05)return false}return true}
 const solid=e=>{const s=css(e),m=s.backgroundColor.match(/[\d.]+/g);return s.backgroundImage!=='none'||!!m&&(m.length<4||+m[3]>.9)}
 // 这个点上，el 的字是不是被别的不透明的东西挡住了（弹出的面板、叠在上面的牌）
 const covered=(el,x,y)=>{
  const top=document.elementFromPoint(x,y)
  if(!top||top===el||el.contains(top)||top.contains(el))return false
  for(let e=top;e&&!e.contains(el);e=e.parentElement)if(solid(e))return true
  return false
 }
 // 看得见的字，一行一个框；滚出去的、被容器裁掉的不算
 const lines=[],walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
 for(let n;n=walk.nextNode();){
  const text=n.nodeValue.trim().replace(/\s+/g,' '),el=n.parentElement
  if(!text||!el||el.closest('script,style,svg,option,[hidden]')||!shown(el))continue
  if(el.closest('details:not([open])')&&!el.closest('summary'))continue
  const range=document.createRange()
  range.selectNodeContents(n)
  const rects=[...range.getClientRects()].filter(r=>r.width>=1&&r.height>=1)
  // 几个字的标签不该折行：折了而且有一行只剩一个字，就是被挤扁了
  const alone=[...el.childNodes].every(c=>c===n||!(c.textContent||'').trim())
  if(alone&&text.length>1&&text.length<=10&&/[\u3040-\u30ff\u3400-\u9fff]/.test(text)){
   const size=parseFloat(css(el).fontSize),rows=new Set(rects.map(r=>Math.round(r.top/4)))
   if(rows.size>1&&rects.some(r=>r.width<size*1.5)&&!covered(el,rects[0].left+rects[0].width/2,rects[0].top+rects[0].height/2))out.push('「'+text+'」被挤成 '+rows.size+' 行')
  }
  for(const r of rects){
   // 行框比字的笔画高，上下各收一点，免得挨着的两行算成相压
   let l=r.left,t=r.top+r.height*.18,rt=r.right,b=r.bottom-r.height*.18
   for(let e=el;e&&e!==document.documentElement;e=e.parentElement){
    const s=css(e)
    if(s.overflowX!=='visible'||s.overflowY!=='visible'){const c=e.getBoundingClientRect();l=Math.max(l,c.left);t=Math.max(t,c.top);rt=Math.min(rt,c.right);b=Math.min(b,c.bottom)}
   }
   l=Math.max(l,0);t=Math.max(t,0);rt=Math.min(rt,W);b=Math.min(b,H)
   if(rt-l>1&&b-t>1)lines.push({n,el,l,t,r:rt,b,text:text.slice(0,12)})
  }
 }
 const seen=new Set()
 for(let i=0;i<lines.length;i++)for(let j=i+1;j<lines.length;j++){
  const a=lines[i],b=lines[j]
  if(a.n===b.n)continue
  const l=Math.max(a.l,b.l),t=Math.max(a.t,b.t),r=Math.min(a.r,b.r),bt=Math.min(a.b,b.b)
  if(r-l<3||bt-t<3||seen.has(a.text+'|'+b.text))continue
  if(covered(a.el,(l+r)/2,(t+bt)/2)||covered(b.el,(l+r)/2,(t+bt)/2))continue
  seen.add(a.text+'|'+b.text)
  out.push('「'+a.text+'」和「'+b.text+'」叠在一起')
 }
 const title=document.getElementById('title')
 if(title.scrollWidth>title.clientWidth+1)out.push('顶栏标题被切掉 '+(title.scrollWidth-title.clientWidth)+'px')
 return out
}
async function check(id,lang){
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),problems=[]
 if(RestAnytime.lang()!==lang)RestAnytime.setLang(lang)
 location.hash=id
 await wait(160)
 const view=document.getElementById('view'),title=document.getElementById('title').textContent
 if(!title||!view.children.length)problems.push('没有打开')
 window.dispatchEvent(new Event('focus'))
 // 版面：刚打开时、点了几下以后、「怎么玩」开着时各看一遍
 const looks=new Set(layout())
 for(const b of [...view.querySelectorAll('button')].filter(b=>!b.disabled&&b.offsetParent&&!b.closest('.shell-home')).slice(0,3))b.click()
 await wait(120)
 for(const p of layout())looks.add(p)
 if(view.scrollWidth>view.clientWidth+1)problems.push('横向溢出 '+(view.scrollWidth-view.clientWidth)+'px')
 // 游戏都要有「怎么玩」（小工具不用）：点开看一眼，条数、宽度、译文都查
 const rulesBtn=document.getElementById('rulesBtn'),panel=document.getElementById('rules')
 if(window.__cats&&window.__cats[id]&&window.__cats[id]!=='tool'&&rulesBtn.hidden)problems.push('没有「怎么玩」')
 if(!rulesBtn.hidden){
  if(panel.hidden)rulesBtn.click()
  await wait(60)
  for(const p of layout())looks.add(p)
  if(panel.querySelectorAll('li').length<2)problems.push('「怎么玩」不到两条')
  if(panel.scrollWidth>panel.clientWidth+1)problems.push('「怎么玩」横向溢出')
  if(lang==='en'&&id!=='xiangqi'){
   const han=panel.innerText.match(/[\u3400-\u9fff]+/g)
   if(han)problems.push('「怎么玩」的英文里有汉字 '+han.slice(0,4).join(' '))
  }
  panel.querySelector('.btn').click()
  await wait(30)
  if(!panel.hidden)problems.push('「怎么玩」关不掉')
 }
 problems.push(...looks)
 for(const m of RestAnytime.missing)problems.push('没有译文 '+m)
 RestAnytime.missing.clear()
 // 英文界面里不该有汉字；象棋棋子、市制单位、语言名是有意保留的
 if(lang==='en'&&!['xiangqi','convert','settings'].includes(id)){
  const han=view.innerText.match(/[\u3400-\u9fff]+/g)
  if(han)problems.push('英文界面里有汉字 '+han.slice(0,4).join(' '))
 }
 return problems
}
// 主页上的全部入口；顺便记下各自的类别，check() 里要用
const entries=()=>{location.hash='';return new Promise(r=>setTimeout(()=>{
 const cards=[...document.querySelectorAll('.shell-home .cards:not(.recent):not(.fav):not(.found) .card')]
 window.__cats=Object.fromEntries(cards.map(c=>[c._game.id,c._game.cat||'solo']))
 r(cards.map(c=>c._game.id))
},150))}
