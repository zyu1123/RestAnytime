// 外壳：主页、路由、存档、音效、多语言、设置、老板键。每个游戏通过 RestAnytime.register() 接入。
const RestAnytime=(()=>{
"use strict"
const $=id=>document.getElementById(id)
const games=[],byId={}

// ---------- 存档（都在本机 localStorage 里） ----------
const store={
 get(key,fallback){
  try{const v=localStorage.getItem('restanytime.'+key);return v==null?fallback:JSON.parse(v)}catch{return fallback}
 },
 set(key,value){
  try{localStorage.setItem('restanytime.'+key,JSON.stringify(value))}catch{}
 }
}
// 应用改过名：第一次打开时把旧名字下的存档抄过来，旧的原样留着
try{
 const keys=Object.keys(localStorage)
 if(!keys.some(k=>k.startsWith('restanytime.')))for(const k of keys)if(k.startsWith('moyu.'))localStorage.setItem('restanytime.'+k.slice(5),localStorage.getItem(k))
}catch{}

// ---------- 独立应用 ----------
// 装在 Mac 应用里时，用 tell() 和原生窗口互相通知；在浏览器里 native 为空，什么都不发
const native=window.webkit&&window.webkit.messageHandlers&&window.webkit.messageHandlers.native||null
const tell=(type,data)=>native?native.postMessage({type,...data}).catch(()=>null):Promise.resolve(null)
// 系统通知：浏览器用 Notification，应用交给原生。state 是 none（不支持）/ default（还没问过）/ granted / denied
let noticeState='default'
const notice={
 state:()=>native?noticeState:typeof Notification==='undefined'?'none':Notification.permission,
 async ask(){
  if(native)noticeState=await tell('notice-ask')||'denied'
  else if(notice.state()==='default')await new Promise(done=>{const r=Notification.requestPermission(done);if(r&&r.then)r.then(done,done)})
  return notice.state()
 },
 // 只在看不到窗口时发：窗口开着的话，页面里的提示条已经够了
 show(title,text){
  if(bossOn||notice.state()!=='granted'||!document.hidden&&document.hasFocus())return
  if(native)tell('notice',{title,text,sound:soundOn})
  else try{new Notification(title,{body:text,tag:'restanytime'})}catch{}
 }
}
if(native)tell('notice-state').then(s=>{if(s)noticeState=s})
// 后台心跳：beat(每次做什么, 下一次必须做的时刻, 间隔毫秒)。
// 应用窗口看不见时，系统会让网页休眠，网页自己的计时器能晚好几分钟；
// 所以隐藏时把最近的那个时刻交给原生，由它准点叫醒（原生会调用 RestAnytime.beat()）。
const beats=[]
function beat(run,due,ms=1000){beats.push({run,due});setInterval(run,ms)}
function askWake(){
 if(!native)return
 const next=document.hidden?Math.min(...beats.map(b=>b.due()||Infinity)):Infinity
 tell('wake',{at:next<Infinity?next:0})
}
function wakeUp(){for(const b of beats)try{b.run()}catch(e){console.error(e)};askWake()}
document.addEventListener('visibilitychange',askWake)

// ---------- 多语言 ----------
// 源码里写中文；英文、日文放在字典里，以中文原文为键：RestAnytime.strings(范围, {en:{'中文':'English'}, ja:{...}})
// 查找顺序：游戏自己的范围 → 'common'（各游戏通用的词）→ 原文。{name} 这样的占位符用 vars 替换。
const LANGS=[['zh','简体中文','zh-CN'],['en','English','en'],['ja','日本語','ja']]
const dict={}
const missing=new Set()
function pickLang(){
 const saved=store.get('lang',null)
 if(LANGS.some(l=>l[0]===saved))return saved
 const nav=(navigator.languages&&navigator.languages[0]||navigator.language||'zh').toLowerCase()
 return nav.startsWith('zh')?'zh':nav.startsWith('ja')?'ja':'en'
}
let lang=pickLang()
function strings(scope,table){
 for(const l in table){
  const d=((dict[l]=dict[l]||{})[scope]=dict[l][scope]||{})
  Object.assign(d,table[l])
 }
}
function t(text,vars,scope){
 let s=String(text)
 if(lang!=='zh'){
  const d=dict[lang]||{}
  const look=k=>k&&d[k]&&Object.prototype.hasOwnProperty.call(d[k],s)?d[k][s]:undefined
  const hit=look(scope)??look('common')??look('core')
  if(hit!=null)s=hit
  else if(/[\u3400-\u9fff]/.test(s))missing.add(lang+'|'+(scope||'')+'|'+s)
 }
 if(vars)s=s.replace(/\{(\w+)\}/g,(m,k)=>k in vars?String(vars[k]):m)
 return s
}
const locale=()=>(LANGS.find(l=>l[0]===lang)||LANGS[0])[2]
function setLang(l){
 if(!LANGS.some(x=>x[0]===l)||l===lang)return
 lang=l;store.set('lang',l)
 document.documentElement.lang=locale()
 tell('lang',{lang})
 paintChrome();route()
}

// ---------- 外观：米黄（默认）、深色，或者跟着系统走 ----------
// 深色时 <html> 带着 dark（index.html 开头有一小段脚本抢在第一次绘制之前加上，免得闪一下）。
// 画在画布上的游戏监听 window 的 restanytime-theme 事件重画；应用的窗口（标题栏、底色）由原生那边跟着换
const THEMES=['light','dark','auto'],scheme=matchMedia('(prefers-color-scheme: dark)')
let theme=store.get('theme','light')
if(!THEMES.includes(theme))theme='light'
const dark=()=>theme==='dark'||theme==='auto'&&scheme.matches
function applyTheme(){
 document.documentElement.classList.toggle('dark',dark())
 tell('theme',{theme})
 postState()
 window.dispatchEvent(new Event('restanytime-theme'))
}
function setTheme(v){
 if(!THEMES.includes(v)||v===theme)return
 theme=v;store.set('theme',v)
 applyTheme()
}
scheme.addEventListener('change',()=>{if(theme==='auto')applyTheme()})
document.documentElement.classList.toggle('dark',dark())

// ---------- 像素图标：每个字符是一个像素 ----------
const FILL={'#':'var(--ink)',w:'var(--panel)',r:'var(--red)',g:'var(--green)',b:'var(--blue)',y:'var(--yellow)',m:'var(--line)'}
const FLAT={'#':'#3d3428',w:'#faf4e4',r:'#b5563c',g:'#5f7f4c',b:'#4a6685',y:'#d4a13f',m:'#b8a988'}
function icon(rows,size=48,fills=FILL){
 let out=''
 rows.forEach((row,y)=>{
  for(let x=0;x<row.length;){
   const ch=row[x]
   let n=1
   while(row[x+n]===ch)n++
   if(fills[ch])out+='<rect x="'+x+'" y="'+y+'" width="'+n+'" height="1" fill="'+fills[ch]+'"/>'
   x+=n
  }
 })
 return '<svg xmlns="http://www.w3.org/2000/svg" class="px" width="'+size+'" height="'+size+'" viewBox="0 0 '+rows[0].length+' '+rows.length+'" aria-hidden="true">'+out+'</svg>'
}
const ICONS={
 fish:[
  '................','................','................',
  '....#####.......',
  '..##ggggg##...##',
  '.#ggggggggg#.#g#',
  '#gg#ggggggggggg#',
  '#ggggggggggggg#.',
  '#gggggggggggggg#',
  '.#ggggggggg#.#g#',
  '..##ggggg##...##',
  '....#####.......',
  '................','................','................','................'],
 back:[
  '............',
  '.....#......',
  '....##......',
  '...###......',
  '..#########.',
  '.##########.',
  '.##########.',
  '..#########.',
  '...###......',
  '....##......',
  '.....#......',
  '............'],
 soundOn:[
  '............',
  '.....#......',
  '....##..#...',
  '.#####...#..',
  '.#####.#.#..',
  '.#####.#.#..',
  '.#####.#.#..',
  '.#####...#..',
  '....##..#...',
  '.....#......',
  '............',
  '............'],
 soundOff:[
  '............',
  '.....#......',
  '....##......',
  '.#####.#...#',
  '.#####..#.#.',
  '.#####...#..',
  '.#####..#.#.',
  '.#####.#...#',
  '....##......',
  '.....#......',
  '............',
  '............'],
 help:[
  '............',
  '...######...',
  '..##....##..',
  '..##....##..',
  '........##..',
  '.......##...',
  '.....###....',
  '.....##.....',
  '.....##.....',
  '............',
  '.....##.....',
  '.....##.....'],
 star:[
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
  '#yy#....#yy#',
  '###......###'],
 gear:[
  '............',
  '.....##.....',
  '..#.####.#..',
  '.##########.',
  '..###..###..',
  '.###....###.',
  '.###....###.',
  '..###..###..',
  '.##########.',
  '..#.####.#..',
  '.....##.....',
  '............']
}

// ---------- 音效：默认关闭，方波短音 ----------
let soundOn=!!store.get('sound',false),ac=null
const TUNES={
 tap:[[660,.045]],note:[[880,.03]],erase:[[330,.05]],bad:[[150,.14]],
 open:[[440,.04],[660,.06]],win:[[523,.09],[659,.09],[784,.09],[1047,.22]]
}
function sfx(name){
 if(!soundOn||bossOn)return
 try{
  ac=ac||new (window.AudioContext||window.webkitAudioContext)()
  if(ac.state==='suspended')ac.resume()
  let t0=ac.currentTime
  for(const [f,len] of TUNES[name]||[]){
   const o=ac.createOscillator(),g=ac.createGain()
   o.type='square';o.frequency.value=f
   g.gain.setValueAtTime(.045,t0);g.gain.setValueAtTime(.045,t0+len*.7);g.gain.linearRampToValueAtTime(0,t0+len)
   o.connect(g);g.connect(ac.destination);o.start(t0);o.stop(t0+len+.01)
   t0+=len
  }
 }catch{}
}

// 顶栏上不随页面变化的按钮（切换语言后重画）
function paintChrome(){
 const s=$('sound'),label=t(soundOn?'音效：开':'音效：关')
 s.innerHTML=icon(soundOn?ICONS.soundOn:ICONS.soundOff,24)
 s.setAttribute('aria-pressed',String(soundOn))
 s.setAttribute('aria-label',label);s.title=label
 $('back').setAttribute('aria-label',t('返回主页'));$('back').title=t('返回主页')
 $('settingsBtn').setAttribute('aria-label',t('设置'));$('settingsBtn').title=t('设置')
 $('rulesBtn').setAttribute('aria-label',t('怎么玩'));$('rulesBtn').title=t('怎么玩')
 $('bossBtn').title=t('老板键：切到伪装页面；再按一次 Esc、双击或长按页面返回')
 $('bossBtn').querySelector('span').textContent=t('老板键')
}

// ---------- 路由：#sudoku 这样的地址直接进游戏 ----------
let current=null,frameEl=null
const baseApi={native:!!native,store,sfx,icon,toast,notice,beat,go:id=>{location.hash=id},isBoss:()=>bossOn}
// 每个游戏拿到自己的 api：t() 先查它自己的字典
function apiFor(g){
 return Object.assign({},baseApi,{t:(s,v)=>t(s,v,g.id),rules:()=>showRules(g),get lang(){return lang},get locale(){return locale()}})
}
function setFavicon(svg){
 $('favicon').href='data:image/svg+xml,'+encodeURIComponent(svg)
}
const fishFavicon=()=>icon(ICONS.fish,32,FLAT)
function leave(){
 clearInterval(homeTimer)
 if(homeKey){document.removeEventListener('keydown',homeKey);homeKey=null}
 paintHome=null
 rulesOn=false;$('rules').hidden=true;$('rules').replaceChildren();$('rulesBtn').hidden=true
 if(current){try{current.unmount&&current.unmount()}catch(e){console.error(e)}}
 current=null;frameEl=null;pausedFor=null
 $('view').replaceChildren();$('view').className=''
}
const appName=()=>t(META.name)
const nameOf=g=>t(g.name,null,g.id)
// 主页分区：收藏 + 最近玩过 + 三个类别；在搜索框里输入名字，就只留下对得上的。
// 卡片上的状态文字每秒刷新（倒计时这类小工具会用到）
const SECTIONS=[['solo','单人游戏'],['duo','对战'],['tool','小工具']]
let homeTimer=0,homeKey=null,paintHome=null
// 收藏：点卡片右上角的星标，按点的先后排在主页最前面
const favs=()=>(store.get('fav',[])||[]).filter(id=>byId[id]&&!byId[id].soon)
function toggleFav(id){
 const list=favs()
 store.set('fav',list.includes(id)?list.filter(x=>x!==id):[...list,id])
 sfx('tap')
 if(paintHome)paintHome()
}
const STAR_OFF=ICONS.star.map(r=>r.replace(/#/g,'m').replace(/y/g,'w'))
// 搜索：名字、简介对得上就算（当前语言的和中文原文都查），不分大小写，不管空格
const squash=s=>String(s).toLowerCase().replace(/\s+/g,'')
const found=(g,q)=>[nameOf(g),t(g.desc||'',null,g.id),g.name,g.desc||'',g.id].some(x=>squash(x).includes(q))
function statusOf(g){
 if(g.soon)return t('即将推出')
 try{return (g.status&&g.status())||t(g.desc||'',null,g.id)}catch{return t(g.desc||'',null,g.id)}
}
function card(g){
 const box=document.createElement('div'),b=document.createElement('button')
 box.className='card-box'
 b.className='card'+(g.soon?' soon':'')
 b.disabled=!!g.soon
 b.innerHTML=icon(g.icon,48)+'<strong></strong><small></small>'
 b.querySelector('strong').textContent=nameOf(g)
 b.querySelector('small').textContent=statusOf(g)
 b._game=g
 box.append(b)
 if(!g.soon){
  b.onclick=()=>{sfx('open');location.hash=g.id}
  const star=document.createElement('button'),on=favs().includes(g.id),label=t(on?'取消收藏':'收藏')
  star.className='star'+(on?' on':'')
  star.innerHTML=icon(on?ICONS.star:STAR_OFF,24)
  star.setAttribute('aria-pressed',String(on));star.setAttribute('aria-label',label+' · '+nameOf(g));star.title=label
  star.onclick=()=>toggleFav(g.id)
  box.append(star)
 }
 return box
}
function home(){
 document.title=appName()
 $('back').hidden=true
 $('title').innerHTML=icon(ICONS.fish,32)+'<span></span>'
 $('title').lastChild.textContent=appName();fitTitle()
 const wrap=document.createElement('div')
 wrap.className='shell-home'
 const top=document.createElement('div')
 top.className='shell-top'
 top.innerHTML='<p></p><div class="shell-search"><input type="search" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn icon-btn" hidden>×</button></div>'
 top.firstChild.textContent=t('选一个，歇一会儿。')
 const input=top.querySelector('input'),clear=top.querySelector('button'),list=document.createElement('div')
 input.placeholder=t('搜索游戏和小工具');input.setAttribute('aria-label',t('搜索游戏和小工具'))
 clear.setAttribute('aria-label',t('清空'));clear.title=t('清空')
 list.className='shell-list'
 wrap.append(top,list)
 // 画各个分区。搜索时只有一个「搜索结果」；收藏和最近玩过里的卡片，下面的类别里照样还有
 const matches=()=>{const q=squash(input.value);return q?games.filter(g=>!g.soon&&found(g,q)):null}
 paintHome=()=>{
  const hit=matches(),groups=[]
  clear.hidden=!input.value
  if(hit)groups.push(['found','搜索结果',hit])
  else{
   const fav=favs(),recent=(store.get('recent',[])||[]).filter(id=>byId[id]&&!byId[id].soon).slice(0,4)
   if(fav.length)groups.push(['fav','收藏',fav.map(id=>byId[id])])
   if(recent.length)groups.push(['recent','最近玩过',recent.map(id=>byId[id])])
   for(const [cat,label] of SECTIONS)groups.push([cat,label,games.filter(g=>(g.cat||'solo')===cat)])
  }
  list.replaceChildren()
  for(const [cat,label,items] of groups){
   if(!items.length&&cat!=='found')continue
   const h=document.createElement('h2')
   h.innerHTML='<span></span><small></small>'
   h.firstChild.textContent=t(label)
   if(cat!=='recent')h.lastChild.textContent=String(items.length)
   list.append(h)
   if(!items.length){
    const none=document.createElement('p')
    none.className='shell-none';none.textContent=t('没有找到「{q}」',{q:input.value.trim()})
    list.append(none)
    continue
   }
   const cards=document.createElement('div')
   cards.className='cards'+(cat==='recent'||cat==='fav'||cat==='found'?' '+cat:'')
   for(const g of items)cards.append(card(g))
   list.append(cards)
  }
 }
 input.oninput=paintHome
 // 回车打开第一个结果；按 / 把光标放进搜索框
 input.onkeydown=e=>{
  if(e.key!=='Enter'||e.isComposing)return
  const hit=matches()
  if(hit&&hit.length){sfx('open');location.hash=hit[0].id}
 }
 clear.onclick=()=>{input.value='';paintHome();input.focus()}
 homeKey=e=>{
  if(e.key!=='/'||e.metaKey||e.ctrlKey||e.altKey||document.activeElement===input)return
  e.preventDefault();input.focus()
 }
 document.addEventListener('keydown',homeKey)
 paintHome()
 const tip=document.createElement('p')
 tip.className='shell-tip'
 tip.textContent=t('按 Esc 是老板键：一键切到伪装页面，同时暂停并静音；再按一次返回。伪装页面可以在设置里换。')
 const foot=document.createElement('footer')
 foot.className='shell-foot'
 foot.innerHTML='<span></span><span class="shell-foot-btns"><button class="btn" data-go="settings"></button><button class="btn" data-go="about"></button></span>'
 foot.firstChild.textContent=[META.author?'© '+META.year+' '+META.author:'',appName()+' v'+META.version].filter(Boolean).join(' · ')
 for(const b of foot.querySelectorAll('[data-go]')){
  b.textContent=t(b.dataset.go==='about'?'关于与许可':'设置')
  b.onclick=()=>{location.hash=b.dataset.go}
 }
 wrap.append(tip,foot)
 $('view').append(wrap)
 homeTimer=setInterval(()=>{
  if(bossOn||document.hidden)return
  for(const b of wrap.querySelectorAll('.card')){
   const s=statusOf(b._game),el=b.querySelector('small')
   if(el.textContent!==s)el.textContent=s
  }
 },1000)
}
function enter(g){
 store.set('recent',[g.id,...(store.get('recent',[])||[]).filter(id=>id!==g.id)].slice(0,8))
 document.title=nameOf(g)+' · '+appName()
 $('back').hidden=false
 $('title').textContent=nameOf(g)
 // 问号按钮占掉一块地方，先定好它显不显示，再量标题放不放得下
 $('rulesBtn').hidden=!g.rules||!!g.html
 fitTitle()
 if(g.html){
  // 整页小工具（如骰子）放在独立的框里，互不干扰
  $('view').className='framed'
  frameEl=document.createElement('iframe')
  frameEl.className='frame';frameEl.title=nameOf(g);frameEl.srcdoc=g.html
  frameEl.addEventListener('load',e=>{try{e.target.contentWindow.focus()}catch{}})
  $('view').append(frameEl)
 }else{
  current=g.mount($('view'),apiFor(g))||null
  pausedFor=null;syncPause()
 }
}

// ---------- 怎么玩 ----------
// 游戏注册时给了 rules（一条一条的规则，中文原文）的，顶栏上多一个问号按钮，点开是盖在游戏上的规则面板；
// rulesMore(api) 可以再给一段图例（HTML）。面板开着时游戏按 'rules' 暂停，按键也不传给游戏。游戏自己可以用 api.rules() 打开
let rulesOn=false
function showRules(g){
 if(rulesOn||!g||!g.rules)return
 const box=$('rules')
 box.innerHTML='<div class="shell-rules" role="dialog" aria-modal="true"><b></b><div class="shell-rules-more"></div><ol></ol><button class="btn primary"></button></div>'
 const more=box.querySelector('.shell-rules-more'),ok=box.querySelector('button')
 box.firstChild.setAttribute('aria-label',t('怎么玩')+' · '+nameOf(g))
 box.querySelector('b').textContent=t('怎么玩')
 if(g.rulesMore)more.innerHTML=g.rulesMore(apiFor(g));else more.remove()
 for(const line of g.rules){
  const li=document.createElement('li')
  li.textContent=t(line,null,g.id)
  box.querySelector('ol').append(li)
 }
 ok.textContent=t('知道了')
 ok.onclick=hideRules
 box.onclick=e=>{if(e.target===box)hideRules()}
 box.hidden=false;box.scrollTop=0
 rulesOn=true;$('rulesBtn').setAttribute('aria-expanded','true')
 syncPause()
 ok.focus({preventScroll:true})
}
function hideRules(){
 if(!rulesOn)return
 rulesOn=false
 $('rules').hidden=true;$('rules').replaceChildren()
 $('rulesBtn').setAttribute('aria-expanded','false')
 if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
 syncPause()
}
// 顶栏标题放不下就缩小一号
function fitTitle(){
 const el=$('title')
 el.classList.remove('fit')
 if(el.scrollWidth>el.clientWidth+1)el.classList.add('fit')
}
function page(titleText,cls){
 document.title=titleText+' · '+appName()
 $('back').hidden=false
 $('title').textContent=titleText;fitTitle()
 const w=document.createElement('div')
 w.className=cls
 $('view').append(w)
 return w
}

// ---------- 关于：版权、联系方式、许可、第三方声明 ----------
const META=Object.assign({name:'RestAnytime',version:'',author:'',year:'',license:'',website:''},typeof RESTANYTIME_META==='object'?RESTANYTIME_META:{})
const NOTICES=typeof RESTANYTIME_NOTICES==='object'?RESTANYTIME_NOTICES:[]
function about(){
 const w=page(t('关于与许可'),'shell-about')
 const add=(tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;w.append(e);return e}
 add('h2',appName()+(META.version?' v'+META.version:''))
 if(META.author)add('p','© '+META.year+' '+META.author+(META.license?' · '+t(META.license):''))
 if(META.website){
  const p=add('p',t('联系作者：'))
  const a=document.createElement('a')
  a.href=META.website;a.textContent=META.website;a.target='_blank';a.rel='noopener'
  p.append(a)
 }
 add('p',t(native?'完全离线运行，不联网，不收集任何数据。存档只保存在这台 Mac 上。':'完全离线运行，不联网，不收集任何数据。存档只保存在这台设备的浏览器里，清除浏览器数据会一并清除。'),'mid')
 add('h3',t('第三方许可'))
 add('p',t('界面使用的像素字体依照 SIL Open Font License 1.1 授权使用和再分发，许可全文如下。'),'mid')
 for(const n of NOTICES){
  const d=document.createElement('details')
  const s=document.createElement('summary')
  s.textContent=t(n.title)+'　'+t(n.note)
  const pre=document.createElement('pre')
  pre.textContent=n.text
  d.append(s,pre);w.append(d)
 }
}

// ---------- 设置：语言、伪装页面、音效 ----------
function bossCfg(){
 const c=store.get('boss',null)
 const tpls=RestAnytimeBoss.templates.map(x=>x.id)
 const out={tpl:'sheet',title:{},data:{}}
 if(c&&typeof c==='object'){
  if(tpls.includes(c.tpl))out.tpl=c.tpl
  for(const k of ['title','data'])if(c[k]&&typeof c[k]==='object')for(const id of tpls)if(typeof c[k][id]==='string')out[k][id]=c[k][id].slice(0,20000)
 }
 return out
}
function settings(){
 const w=page(t('设置'),'shell-settings')
 const sec=(title,note)=>{
  const s=document.createElement('section')
  s.innerHTML='<h3></h3>'+(note?'<p class="mid"></p>':'')
  s.firstChild.textContent=title
  if(note)s.lastChild.textContent=note
  w.append(s);return s
 }
 const seg=(items,cur,onPick)=>{
  const d=document.createElement('div')
  d.className='seg';d.setAttribute('role','tablist')
  for(const [id,label] of items){
   const b=document.createElement('button')
   b.setAttribute('role','tab');b.setAttribute('aria-selected',String(id===cur))
   b.textContent=label
   b.onclick=()=>onPick(id)
   d.append(b)
  }
  return d
 }
 // 语言
 sec('语言 · Language · 言語').append(seg(LANGS.map(l=>[l[0],l[1]]),lang,setLang))
 // 外观
 sec(t('外观')).append(seg([['light',t('米黄')],['dark',t('深色')],['auto',t('跟随系统')]],theme,v=>{setTheme(v);sfx('tap');settingsRefresh()}))
 // 伪装页面
 const cfg=bossCfg()
 const bs=sec(t('伪装页面'),t('按 Esc 或点右上角的「老板键」切过去；再按 Esc、双击或长按页面回来。内容留空就用示例内容。'))
 if(native){
  const p=document.createElement('p')
  p.className='mid';p.textContent=t('想让整个窗口立刻消失，按 Control + Option + Z，在别的应用里也管用；再按一次回来。')
  bs.append(p)
 }
 let tpl=cfg.tpl
 const tplRow=document.createElement('div')
 const form=document.createElement('div')
 form.className='shell-form'
 form.innerHTML=
  '<label><span></span><input id="bsTitle" maxlength="80" autocomplete="off"></label>'+
  '<label><span></span><textarea id="bsData" rows="10" spellcheck="false"></textarea></label>'+
  '<p class="mid shell-fmt"></p>'+
  '<div class="shell-actions"><button class="btn primary" id="bsPreview"></button><button class="btn" id="bsReset"></button></div>'
 const [lt,ld]=form.querySelectorAll('label>span')
 lt.textContent=t('标题');ld.textContent=t('页面内容')
 const titleIn=form.querySelector('#bsTitle'),dataIn=form.querySelector('#bsData')
 const save=()=>{
  const c=bossCfg()
  c.tpl=tpl;c.title[tpl]=titleIn.value.trim();c.data[tpl]=dataIn.value
  if(!c.title[tpl])delete c.title[tpl]
  if(!dataIn.value.trim())delete c.data[tpl]
  store.set('boss',c)
 }
 const fill=()=>{
  const c=bossCfg(),T=RestAnytimeBoss.get(tpl)
  titleIn.value=c.title[tpl]||'';titleIn.placeholder=T.title(lang,c.data[tpl]||'')
  dataIn.value=c.data[tpl]||'';dataIn.placeholder=T.sample(lang)
  form.querySelector('.shell-fmt').textContent=t(T.format)
  tplRow.replaceChildren(seg(RestAnytimeBoss.templates.map(x=>[x.id,t(x.label)]),tpl,id=>{
   save();tpl=id
   const c=bossCfg();c.tpl=id;store.set('boss',c)
   fill()
  }))
 }
 titleIn.oninput=save;dataIn.oninput=save
 form.querySelector('#bsPreview').textContent=t('预览')
 form.querySelector('#bsPreview').onclick=()=>boss(true)
 form.querySelector('#bsReset').textContent=t('恢复示例')
 form.querySelector('#bsReset').onclick=()=>{titleIn.value='';dataIn.value='';save();fill()}
 bs.append(tplRow,form)
 fill();save()
 // 音效
 const so=sec(t('音效'))
 so.append(seg([['on',t('开')],['off',t('关')]],soundOn?'on':'off',v=>{setSound(v==='on');settingsRefresh()}))
 function settingsRefresh(){leave();settings()}
}
function setSound(on){soundOn=on;store.set('sound',on);paintChrome();postState();sfx('tap')}

function route(){
 let id=''
 try{id=decodeURIComponent(location.hash.slice(1))}catch{}
 const g=byId[id]
 leave()
 if(id==='about')about()
 else if(id==='settings')settings()
 else if(g&&!g.soon)enter(g);else home()
}

// ---------- 暂停：切走窗口、标签页隐藏、老板键 ----------
// 原因变化时调用 pause(原因)；原因是 'boss'（老板键）、'hidden'（标签页隐藏）、'blur'（窗口失焦）或 'rules'（正在看规则）。
// 全部解除时调用 resume()。游戏一般收到任何 pause 都停；会在后台继续的小工具只在 'boss' 时停。
let blurred=!document.hasFocus(),pausedFor=null
function syncPause(){
 const why=bossOn?'boss':document.hidden?'hidden':blurred?'blur':rulesOn?'rules':null
 if(why===pausedFor||!current)return
 pausedFor=why
 try{if(why)current.pause&&current.pause(why);else current.resume&&current.resume()}catch(e){console.error(e)}
}

// ---------- 提示条：小工具在后台也能提醒（老板键开着时先压住，关掉后再弹出） ----------
const toasts=[]
let toastEl=null,toastTimer=0
function toast(text,opt={}){
 toasts.push({text:String(text),go:opt.go||null,ms:opt.ms||6000})
 if(opt.sound!==false)sfx('open')
 showToast()
}
function showToast(){
 if(toastEl||bossOn||!toasts.length)return
 const x=toasts.shift()
 toastEl=document.createElement('button')
 toastEl.className='toast'
 toastEl.textContent=x.text
 toastEl.onclick=()=>{if(x.go)location.hash=x.go;closeToast()}
 document.body.append(toastEl)
 toastTimer=setTimeout(closeToast,x.ms)
}
function closeToast(){
 clearTimeout(toastTimer)
 if(toastEl){toastEl.remove();toastEl=null}
 if(toasts.length)setTimeout(showToast,250)
}
function postState(){
 try{frameEl&&frameEl.contentWindow.postMessage({restanytime:'state',sound:soundOn&&!bossOn,lang,dark:dark()},'*')}catch{}
}

// ---------- 老板键：伪装页面的样式和内容见 boss.js，可在设置里改 ----------
let bossOn=false,savedTitle=''
function boss(on=!bossOn){
 if(on===bossOn)return
 bossOn=on
 if(on){
  const c=bossCfg()
  const shown=RestAnytimeBoss.render($('boss'),c.tpl,lang,c.data[c.tpl]||'',c.title[c.tpl]||'')
  savedTitle=document.title;document.title=shown.title;setFavicon(shown.favicon)
  $('shell').hidden=true;$('boss').hidden=false;$('boss').focus()
  if(toastEl){toasts.unshift({text:toastEl.textContent,go:null,ms:6000});clearTimeout(toastTimer);toastEl.remove();toastEl=null}
 }else{
  document.title=savedTitle;setFavicon(fishFavicon())
  $('boss').hidden=true;$('boss').replaceChildren();$('shell').hidden=false
  try{frameEl&&frameEl.contentWindow.focus()}catch{}
  setTimeout(showToast,400)
 }
 tell('boss',{on})
 syncPause();postState()
}

function register(game){
 // rules 可以每条写成 [中文, 英文, 日文]：译文就地登记，留下中文原文当键
 if(game.rules&&Array.isArray(game.rules[0])){
  strings(game.id,{en:Object.fromEntries(game.rules.map(r=>[r[0],r[1]])),ja:Object.fromEntries(game.rules.map(r=>[r[0],r[2]]))})
  game.rules=game.rules.map(r=>r[0])
 }
 games.push(game);byId[game.id]=game
}
// 小工具可以提供 background(api)：启动时调用一次，不管当前在哪个页面都在运行（例如番茄钟到点提醒）
function frame(id,html){if(byId[id])byId[id].html=html}
function start(){
 document.documentElement.lang=locale()
 tell('lang',{lang})
 tell('theme',{theme})
 if(native){
  document.documentElement.classList.add('native')
  // 应用里不需要浏览器那套右键菜单（重新载入等），输入框里的保留
  document.addEventListener('contextmenu',e=>{if(!e.target.closest('input,textarea'))e.preventDefault()})
 }
 $('back').innerHTML=icon(ICONS.back,24)
 $('back').onclick=()=>{location.hash=''}
 $('settingsBtn').innerHTML=icon(ICONS.gear,24)
 $('settingsBtn').onclick=()=>{location.hash='settings'}
 $('rulesBtn').innerHTML=icon(ICONS.help,24)
 $('rulesBtn').onclick=()=>{if(rulesOn)hideRules();else{sfx('tap');showRules(byId[decodeURIComponent(location.hash.slice(1))])}}
 $('sound').onclick=()=>setSound(!soundOn)
 $('bossBtn').onclick=()=>boss(true)
 $('boss').ondblclick=()=>boss(false)
 // 手机上双击不可靠：长按伪装页面 0.8 秒也能返回（滑动时不算）
 let hold=0,hx=0,hy=0
 const stopHold=()=>clearTimeout(hold)
 $('boss').addEventListener('pointerdown',e=>{hx=e.clientX;hy=e.clientY;stopHold();hold=setTimeout(()=>boss(false),800)})
 $('boss').addEventListener('pointermove',e=>{if(Math.abs(e.clientX-hx)+Math.abs(e.clientY-hy)>12)stopHold()})
 for(const ev of ['pointerup','pointercancel','pointerleave'])$('boss').addEventListener(ev,stopHold)
 paintChrome();setFavicon(fishFavicon())
 // Esc 在最前面拦截；老板键开着时，其它按键不再传给游戏
 window.addEventListener('keydown',e=>{
  if(e.isComposing||e.keyCode===229)return // 输入法正在组字：这时的 Esc 是取消拼音，不是老板键
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();boss();return}
  if(bossOn||rulesOn)e.stopImmediatePropagation()
 },true)
 window.addEventListener('message',e=>{
  if(!frameEl||e.source!==frameEl.contentWindow||!e.data)return
  if(e.data.restanytime==='ready')postState()
  if(e.data.restanytime==='esc')boss()
 })
 document.addEventListener('visibilitychange',syncPause)
 window.addEventListener('blur',()=>{blurred=true;syncPause()})
 window.addEventListener('focus',()=>{blurred=false;syncPause()})
 window.addEventListener('hashchange',route)
 window.addEventListener('resize',fitTitle)
 if(document.fonts&&document.fonts.ready)document.fonts.ready.then(fitTitle)
 for(const g of games)if(g.background){try{g.background(apiFor(g))}catch(e){console.error(e)}}
 route()
}

// ---------- 外壳自己的文字 ----------
strings('core',{
 en:{
  '选一个，歇一会儿。':'Pick one and take a break.','最近玩过':'Recently played','单人游戏':'Solo','对战':'Versus','小工具':'Tools','即将推出':'Coming soon',
  '按 Esc 是老板键：一键切到伪装页面，同时暂停并静音；再按一次返回。伪装页面可以在设置里换。':'Esc is the boss key: it switches to a disguise page and pauses and mutes everything. Press it again to come back. You can change the disguise page in Settings.',
  '关于与许可':'About & licenses','设置':'Settings','返回主页':'Back to home','音效：开':'Sound: on','音效：关':'Sound: off','老板键':'Boss key',
  '老板键：切到伪装页面；再按一次 Esc、双击或长按页面返回':'Boss key: switch to the disguise page. Press Esc again, or double-click or long-press the page, to come back.',
  '联系作者：':'Contact: ','保留所有权利':'All rights reserved.',
  '完全离线运行，不联网，不收集任何数据。存档只保存在这台设备的浏览器里，清除浏览器数据会一并清除。':'Runs fully offline: no network, no data collection. Saves stay in this browser on this device and are removed if you clear the browser data.',
  '第三方许可':'Third-party licenses','界面使用的像素字体依照 SIL Open Font License 1.1 授权使用和再分发，许可全文如下。':'The pixel font used in the interface is used and redistributed under the SIL Open Font License 1.1. Full texts below.',
  '缝合像素字体 Fusion Pixel Font':'Fusion Pixel Font','方舟像素字体 Ark Pixel Font':'Ark Pixel Font','俐方体 11 号 Cubic 11':'Cubic 11',
  '界面像素字体，本文件内含其子集':'interface font; a subset is embedded in this file','缝合像素字体的组成部分':'part of Fusion Pixel Font',
  '伪装页面':'Disguise page','按 Esc 或点右上角的「老板键」切过去；再按 Esc、双击或长按页面回来。内容留空就用示例内容。':'Press Esc or the Boss key button to switch to it. Press Esc again, or double-click or long-press the page, to come back. Leave the content empty to use the sample.',
  '标题':'Title','页面内容':'Page content','预览':'Preview','恢复示例':'Restore sample','音效':'Sound','开':'On','关':'Off',
  '外观':'Appearance','米黄':'Cream','深色':'Dark','跟随系统':'Match system',
  '怎么玩':'How to play','知道了':'Got it','收藏':'Favorites','取消收藏':'Remove from favorites','搜索游戏和小工具':'Search games and tools',
  '搜索结果':'Results','没有找到「{q}」':'Nothing found for "{q}"',
  '语言 · Language · 言語':'Language · 语言 · 言語',
  '完全离线运行，不联网，不收集任何数据。存档只保存在这台 Mac 上。':'Runs fully offline: no network, no data collection. Saves stay on this Mac.',
  '想让整个窗口立刻消失，按 Control + Option + Z，在别的应用里也管用；再按一次回来。':'To make the whole window vanish at once, press Control + Option + Z. It works from any app; press it again to come back.'
 },
 ja:{
  '选一个，歇一会儿。':'ひとつ選んで、ひと休み。','最近玩过':'最近遊んだもの','单人游戏':'ひとりで','对战':'対戦','小工具':'ツール','即将推出':'近日公開',
  '按 Esc 是老板键：一键切到伪装页面，同时暂停并静音；再按一次返回。伪装页面可以在设置里换。':'Esc はボスキー：偽装ページに切り替わり、一時停止して消音します。もう一度押すと戻ります。偽装ページは設定で変えられます。',
  '关于与许可':'情報とライセンス','设置':'設定','返回主页':'ホームに戻る','音效：开':'効果音：オン','音效：关':'効果音：オフ','老板键':'ボスキー',
  '老板键：切到伪装页面；再按一次 Esc、双击或长按页面返回':'ボスキー：偽装ページに切り替え。もう一度 Esc を押すか、ダブルクリックか長押しで戻ります',
  '联系作者：':'連絡先：','保留所有权利':'All rights reserved.',
  '完全离线运行，不联网，不收集任何数据。存档只保存在这台设备的浏览器里，清除浏览器数据会一并清除。':'完全オフラインで動作し、通信もデータ収集もしません。セーブデータはこの端末のブラウザにだけ保存され、ブラウザのデータを消すと一緒に消えます。',
  '第三方许可':'サードパーティのライセンス','界面使用的像素字体依照 SIL Open Font License 1.1 授权使用和再分发，许可全文如下。':'画面のドットフォントは SIL Open Font License 1.1 に基づいて使用・再配布しています。全文は以下のとおりです。',
  '缝合像素字体 Fusion Pixel Font':'Fusion Pixel Font（縫合像素字体）','方舟像素字体 Ark Pixel Font':'Ark Pixel Font（方舟像素字体）','俐方体 11 号 Cubic 11':'Cubic 11（俐方體11號）',
  '界面像素字体，本文件内含其子集':'画面用フォント。このファイルにはそのサブセットを収録','缝合像素字体的组成部分':'Fusion Pixel Font の構成要素',
  '伪装页面':'偽装ページ','按 Esc 或点右上角的「老板键」切过去；再按 Esc、双击或长按页面回来。内容留空就用示例内容。':'Esc か右上の「ボスキー」で切り替え、もう一度 Esc、ダブルクリックか長押しで戻ります。内容が空ならサンプルを表示します。',
  '标题':'タイトル','页面内容':'ページの内容','预览':'プレビュー','恢复示例':'サンプルに戻す','音效':'効果音','开':'オン','关':'オフ',
  '外观':'外観','米黄':'クリーム','深色':'ダーク','跟随系统':'システムに合わせる',
  '怎么玩':'遊び方','知道了':'わかった','收藏':'お気に入り','取消收藏':'お気に入りから外す','搜索游戏和小工具':'ゲームとツールを検索',
  '搜索结果':'検索結果','没有找到「{q}」':'「{q}」は見つかりません',
  '语言 · Language · 言語':'言語 · Language · 语言',
  '完全离线运行，不联网，不收集任何数据。存档只保存在这台 Mac 上。':'完全オフラインで動作し、通信もデータ収集もしません。セーブデータはこの Mac にだけ保存されます。',
  '想让整个窗口立刻消失，按 Control + Option + Z，在别的应用里也管用；再按一次回来。':'ウィンドウごと一瞬で隠すには Control + Option + Z を押します。ほかのアプリからでも使え、もう一度押すと戻ります。'
 }
})
// 各游戏通用的词（游戏里直接用 api.t('新的一局') 就能拿到译文）
strings('common',{
 en:{'新的一局':'New game','放弃这局？':'Give up?','再来一局':'Play again','撤销':'Undo','悔棋':'Take back','重来':'Restart','提示':'Hint','擦除':'Erase','笔记':'Notes',
  '简单':'Easy','普通':'Normal','中等':'Medium','困难':'Hard','开始':'Start','暂停':'Pause','继续':'Resume','已暂停':'Paused','完成！':'Done!','步数':'Moves','用时':'Time','最佳':'Best','分数':'Score',
  '双人':'2 players','对电脑':'vs computer','先手':'First','后手':'Second','轮到你':'Your turn','电脑思考中…':'Computer is thinking…','你赢了！':'You win!','你输了':'You lose','和棋':'Draw','平局':'Draw',
  '战绩':'Record','胜':'W','负':'L','和':'D','进行中':'In progress','重置':'Reset','清空':'Clear','确定':'OK','取消':'Cancel','设置':'Settings','关闭':'Close','保存':'Save','删除':'Delete'},
 ja:{'新的一局':'新しいゲーム','放弃这局？':'やめますか？','再来一局':'もう一度','撤销':'元に戻す','悔棋':'待った','重来':'やり直し','提示':'ヒント','擦除':'消す','笔记':'メモ',
  '简单':'かんたん','普通':'ふつう','中等':'ふつう','困难':'むずかしい','开始':'スタート','暂停':'一時停止','继续':'再開','已暂停':'一時停止中','完成！':'クリア！','步数':'手数','用时':'タイム','最佳':'ベスト','分数':'スコア',
  '双人':'ふたりで','对电脑':'コンピュータと','先手':'先手','后手':'後手','轮到你':'あなたの番','电脑思考中…':'コンピュータが考え中…','你赢了！':'あなたの勝ち！','你输了':'あなたの負け','和棋':'引き分け','平局':'引き分け',
  '战绩':'戦績','胜':'勝','负':'敗','和':'分','进行中':'プレイ中','重置':'リセット','清空':'クリア','确定':'OK','取消':'キャンセル','设置':'設定','关闭':'閉じる','保存':'保存','删除':'削除'}
})

return{register,frame,start,store,sfx,icon,toast,notice,strings,t,setLang,lang:()=>lang,locale,setTheme,theme:()=>theme,dark,missing,boss,isBoss:()=>bossOn,beat:wakeUp}
})()
