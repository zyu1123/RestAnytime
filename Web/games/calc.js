// 计算器：可以输入整条算式（先乘除后加减、括号、百分号），结果按 12 位有效数字取整，0.1+0.2 显示 0.3。
// 算式在内部用 + - * / ( ) % 和数字存成字符串；显示时把 * / 换成 × ÷。
;(()=>{
"use strict"
const ID='calc',MAXH=20,MAXDIGITS=15
const OPS='+-*/'
const isOp=c=>OPS.includes(c)
const isDig=c=>c>='0'&&c<='9'

// ----- 求值 -----
function tokenize(s){
 const out=[]
 let i=0
 while(i<s.length){
  const c=s[i]
  if(isDig(c)||c==='.'){
   const m=/^(\d*\.?\d*)(e[+-]?\d+)?/.exec(s.slice(i))
   if(!m[1]||m[1]==='.')throw 0
   out.push(+m[0]);i+=m[0].length
  }else if('+-*/()%'.includes(c)){out.push(c);i++}
  else throw 0
 }
 return out
}
// 百分号：a + b% = a + a×b/100（a - b% 同理）；其余地方 b% = b/100
function evaluate(s){
 const t=tokenize(s)
 let p=0
 const peek=()=>t[p]
 function expr(){
  let v=term().v
  while(peek()==='+'||peek()==='-'){
   const op=t[p++],r=term()
   const rv=r.pct?v*r.v:r.v
   v=op==='+'?v+rv:v-rv
  }
  return v
 }
 function term(){
  let r=unary()
  while(peek()==='*'||peek()==='/'){
   const op=t[p++],b=unary().v
   if(op==='/'&&b===0)throw 'div0'
   r={v:op==='*'?r.v*b:r.v/b,pct:false}
  }
  return r
 }
 function unary(){
  if(peek()==='-'){p++;const r=unary();return{v:-r.v,pct:r.pct}}
  if(peek()==='+'){p++;return unary()}
  let r={v:primary(),pct:false}
  while(peek()==='%'){p++;r={v:r.v/100,pct:true}}
  return r
 }
 function primary(){
  const x=t[p++]
  if(typeof x==='number')return x
  if(x==='('){
   const v=expr()
   if(t[p++]!==')')throw 0
   return v
  }
  throw 0
 }
 const v=expr()
 if(p!==t.length)throw 0
 if(!Number.isFinite(v))throw 'big'
 return v
}
// 12 位有效数字，去掉末尾的 0；太大太小用科学计数法。15 位以内的整数结果本身就是精确的，原样显示。
function fmt(v){
 if(!Number.isFinite(v))return null
 if(Number.isInteger(v)&&Math.abs(v)<1e15)return String(v===0?0:v)
 let r=Number(v.toPrecision(12))
 if(r===0)return '0'
 const a=Math.abs(r)
 if(a>=1e15||a<1e-6){
  const [m,e]=r.toExponential(11).split('e')
  return m.replace(/\.?0+$/,'')+'e'+(e[0]==='-'?'-':'+')+e.replace(/^[+-]/,'')
 }
 return String(r)
}
// 补全括号、去掉末尾没写完的运算符，算出结果字符串；算不出来返回 null，除以 0 / 溢出返回 '错误'
function close(s){
 s=s.replace(/[-+*/(]+$/,'')
 let open=0
 for(const c of s){if(c==='(')open++;else if(c===')')open--}
 return s+')'.repeat(Math.max(0,open))
}
function result(s){
 const c=close(s)
 if(!c)return null
 try{return fmt(evaluate(c))}catch(e){return e==='div0'||e==='big'?'错误':null}
}

// ----- 输入：st = {expr, just, res, hist} -----
const lastNum=s=>{const m=/(\d*\.?\d*(e[+-]?\d*)?)$/.exec(s);return m?m[1]:''}
// 末尾那个操作数的起点（数字或括号，连同后面的 %）
function operandStart(s){
 let i=s.length
 while(i>0&&s[i-1]==='%')i--
 if(s[i-1]===')'){
  let d=0
  for(let j=i-1;j>=0;j--){
   if(s[j]===')')d++
   else if(s[j]==='('&&--d===0)return j
  }
  return 0
 }
 return i-lastNum(s.slice(0,i)).length
}
const unaryAt=(s,i)=>s[i]==='-'&&(i===0||isOp(s[i-1])||s[i-1]==='(')
function press(st,k){
 const err=st.res==='错误'
 // 刚按过等号：数字、小数点、左括号开新算式；运算符、%、± 、退格接着结果算
 if(st.just){
  if(k==='=')return
  st.just=false
  if(isDig(k)||k==='.'||k==='(')st.expr=''
  else if(k==='AC'){st.expr='';st.res='';return}
  else st.expr=err?'':st.res
  st.res=''
 }
 let s=st.expr
 const last=s[s.length-1]||''
 const valEnd=isDig(last)||last==='.'||last===')'||last==='%'
 if(isDig(k)){
  if(last===')'||last==='%')s+='*'
  const n=lastNum(s)
  if(n.includes('e'))return
  if(n.replace('.','').length>=MAXDIGITS)return
  if(n==='0')s=s.slice(0,-1)
  s+=k
 }else if(k==='.'){
  const n=lastNum(s)
  if(n.includes('.')||n.includes('e'))return
  if(last===')'||last==='%')s+='*0.'
  else s+=n?'.':'0.'
 }else if(isOp(k)){
  if(!s)s=k==='-'?'-':'0'+k
  else if(last==='('){if(k==='-')s+='-'}
  else if(unaryAt(s,s.length-1)){
   // 末尾是一元负号：开头或括号后的不动；3×- 再按运算符就换掉 ×-
   const before=s.slice(0,-1)
   if(before&&!before.endsWith('('))s=before.slice(0,-1)+k
  }
  else if(isOp(last))s=k==='-'&&(last==='*'||last==='/')?s+'-':s.slice(0,-1)+k
  else s+=k
 }else if(k==='('){
  if(valEnd)s+='*'
  s+='('
 }else if(k===')'){
  let open=0
  for(const c of s){if(c==='(')open++;else if(c===')')open--}
  if(open>0&&valEnd)s+=')'
 }else if(k==='%'){
  if(valEnd)s+='%'
 }else if(k==='neg'){
  if(!s||isOp(last)||last==='('){
   if(s&&unaryAt(s,s.length-1))s=s.slice(0,-1)
   else s+='-'
  }else{
   const i=operandStart(s)
   if(unaryAt(s,i-1))s=s.slice(0,i-1)+s.slice(i)
   else if(i>0&&(s[i-1]==='-'||s[i-1]==='+'))s=s.slice(0,i-1)+(s[i-1]==='-'?'+':'-')+s.slice(i)
   else s=s.slice(0,i)+'-'+s.slice(i)
  }
 }else if(k==='back'){
  // 科学计数法的数字：指数部分整段删掉
  s=/\de[+-]?\d*$/.test(s)?s.replace(/e[+-]?\d*$/,''):s.slice(0,-1)
 }else if(k==='AC'){
  s=''
 }else if(k==='='){
  if(!s)return
  const r=result(s)
  if(r===null)return 'bad'
  st.just=true;st.res=r
  if(r!=='错误'){
   const e=close(s)
   st.hist.unshift({e,r})
   if(st.hist.length>MAXH)st.hist.length=MAXH
  }
  st.expr=close(s)
  return 'eq'
 }
 st.expr=s
}

// ----- 显示 -----
// 整数部分加千位分隔；* / 换成 × ÷
const group=n=>n.replace(/^(\d+)/,m=>m.replace(/\B(?=(\d{3})+$)/g,','))
const show=s=>s.replace(/\d*\.?\d+(?:e[+-]?\d+)?|\d+\.?/g,m=>m.includes('e')?m:group(m)).replace(/\*/g,'×').replace(/\//g,'÷')

function load(){
 const o=RestAnytime.store.get(ID,null)
 const d=o&&typeof o==='object'&&!Array.isArray(o)?o:{}
 const okExpr=s=>typeof s==='string'&&s.length<=200&&/^[0-9.e+\-*/()%]*$/.test(s)
 const st={expr:okExpr(d.expr)?d.expr:'',just:d.just===true,res:typeof d.res==='string'&&(d.res==='错误'||/^-?[0-9.e+\-]+$/.test(d.res))?d.res:'',hist:[]}
 if(Array.isArray(d.hist))for(const h of d.hist.slice(0,MAXH))if(h&&okExpr(h.e)&&typeof h.r==='string'&&/^-?[0-9.e+\-]+$/.test(h.r))st.hist.push({e:h.e,r:h.r})
 if(st.just&&!st.res)st.just=false
 return st
}

const BACK=['............','...#########','..##.......#','.##..#...#.#','##....#.#..#','#......#...#','##....#.#..#','.##..#...#.#','..##.......#','...#########','............','............']
const KEYS=[
 ['AC','AC','fn'],['back','','fn'],['%','%','op'],['/','÷','op'],
 ['(','(','op'],[')',')','op'],['neg','±','op'],['*','×','op'],
 ['7','7'],['8','8'],['9','9'],['-','-','op'],
 ['4','4'],['5','5'],['6','6'],['+','+','op'],
 ['1','1'],['2','2'],['3','3'],['=','=','eq'],
 ['0','0','zero'],['.','.']
]
const KEYMAP={'*':'*','x':'*','X':'*','×':'*','/':'/','÷':'/','+':'+','-':'-','(':'(',')':')','%':'%','.':'.','Enter':'=','=':'=','Backspace':'back','Delete':'AC','c':'AC','C':'AC'}

function mount(root,api){
 const t=api.t
 const st=load()
 const el=document.createElement('div')
 el.className='calc'
 el.innerHTML=
  '<section class="calc-main">'+
   '<div class="calc-screen" aria-live="polite"><div class="calc-top"></div><div class="calc-big"><span></span></div></div>'+
   '<div class="calc-keys">'+KEYS.map(([k,l,c])=>'<button class="calc-k'+(c?' calc-'+c:'')+'" data-k="'+k+'"'+(k==='back'?' aria-label="'+t('退格')+'" title="'+t('退格')+'">'+RestAnytime.icon(BACK,24):k==='neg'?' aria-label="'+t('正负')+'" title="'+t('正负号')+'">'+l:'>'+l)+'</button>').join('')+'</div>'+
   '<p class="calc-help">'+t('可以直接用键盘输入 · 回车 = · 退格删除 · C 清空')+'</p>'+
  '</section>'+
  '<section class="calc-side"><div class="calc-hh"><span>'+t('历史')+'</span><button class="btn calc-clear">'+t('清空')+'</button></div><ol class="calc-hist"></ol><p class="calc-empty">'+t('算过的会留在这里，点一下接着用')+'</p></section>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const topEl=q('.calc-top'),bigWrap=q('.calc-big'),bigEl=q('.calc-big span'),histEl=q('.calc-hist'),clearBtn=q('.calc-clear')
 let flashTimer=0,confirmTimer=0,confirming=false

 function save(){api.store.set(ID,st)}
 function paint(){
  let top='',big
  if(st.just){top=show(st.expr)+' =';big=st.res==='错误'?t('错误'):show(st.res)}
  else{
   big=st.expr?show(st.expr):'0'
   const r=/[-+*/%(]/.test(st.expr.replace(/^-/,''))?result(st.expr):null
   if(r&&r!=='错误')top='= '+show(r)
  }
  topEl.textContent=top
  bigEl.textContent=big
  bigWrap.classList.toggle('calc-err',st.just&&st.res==='错误')
  bigWrap.classList.toggle('calc-res',st.just)
  // 太长时依次缩小到 36、24 像素，再长就只显示末尾
  for(const f of [48,36,24]){
   bigWrap.style.fontSize=f+'px'
   if(bigEl.offsetWidth<=bigWrap.clientWidth)break
  }
  paintHist()
 }
 function paintHist(){
  const key=JSON.stringify(st.hist)
  if(histEl.dataset.key===key)return
  histEl.dataset.key=key
  histEl.innerHTML=st.hist.map((h,i)=>'<li><button data-i="'+i+'" title="'+t('用这个结果接着算')+'"><small></small><b></b></button></li>').join('')
  st.hist.forEach((h,i)=>{
   const b=histEl.children[i].firstChild
   b.firstChild.textContent=show(h.e)+' ='
   b.lastChild.textContent=show(h.r)
  })
  q('.calc-empty').hidden=st.hist.length>0
  clearBtn.hidden=!st.hist.length
 }
 function input(k){
  const r=press(st,k)
  api.sfx(r==='bad'?'bad':r==='eq'?'note':'tap')
  save();paint()
 }
 function reuse(i){
  const h=st.hist[i]
  if(!h)return
  const s=st.expr,last=s[s.length-1]||''
  if(!st.just&&(isOp(last)||last==='('))st.expr=s+h.r
  else st.expr=h.r
  st.just=false;st.res=''
  api.sfx('tap');save();paint()
 }
 function flash(k){
  const b=q('.calc-k[data-k="'+(k==='"'?'':k)+'"]')
  if(!b)return
  b.classList.add('calc-hit')
  clearTimeout(flashTimer)
  flashTimer=setTimeout(()=>{for(const x of el.querySelectorAll('.calc-hit'))x.classList.remove('calc-hit')},110)
 }
 function fit(){
  const W=root.clientWidth,H=root.clientHeight
  if(!W||!H)return
  const wide=W>=760
  el.classList.toggle('calc-wide',wide)
  let w=Math.min(wide?380:420,W-24)
  w-=(W-w)%2
  const kw=Math.floor((w-24)/4)
  w=kw*4+24
  // 键高：放得下就 60，窄屏矮屏缩小，最小 44
  const kh=Math.max(44,Math.min(60,Math.floor((H-40-132-5*8-(wide?40:12))/6)))
  el.style.setProperty('--w',w+'px')
  el.style.setProperty('--kh',kh+'px')
  el.style.setProperty('--hh',(wide?Math.max(200,6*kh+5*8+132+12-60):300)+'px')
  paint()
 }

 // ----- 事件 -----
 q('.calc-keys').addEventListener('click',e=>{
  const b=e.target.closest('[data-k]')
  if(b)input(b.dataset.k)
 })
 histEl.addEventListener('click',e=>{
  const b=e.target.closest('[data-i]')
  if(b)reuse(+b.dataset.i)
 })
 clearBtn.onclick=()=>{
  if(!confirming){
   confirming=true;clearBtn.textContent=t('确定清空？');clearBtn.classList.add('warn')
   confirmTimer=setTimeout(()=>{confirming=false;clearBtn.textContent=t('清空');clearBtn.classList.remove('warn')},3000)
   return
  }
  clearTimeout(confirmTimer);confirming=false;clearBtn.textContent=t('清空');clearBtn.classList.remove('warn')
  st.hist=[];api.sfx('erase');save();paint()
 }
 function onKey(e){
  if(e.metaKey||e.ctrlKey||e.altKey)return
  const k=isDig(e.key)&&e.key.length===1?e.key:KEYMAP[e.key]
  if(!k)return
  // 焦点在某个按钮上时回车会去按那个按钮：这里统一当作等号
  e.preventDefault()
  if(document.activeElement&&document.activeElement!==document.body&&el.contains(document.activeElement))document.activeElement.blur()
  flash(k);input(k)
 }
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)
 fit()
 return{
  pause(){},resume(){},
  unmount(){
   clearTimeout(flashTimer);clearTimeout(confirmTimer)
   document.removeEventListener('keydown',onKey)
   window.removeEventListener('resize',fit)
  }
 }
}

RestAnytime.register({
 id:ID,cat:'tool',name:'计算器',desc:'整条算式，带历史记录',
 icon:[
  '................',
  '..############..',
  '..#wwwwwwwwww#..',
  '..#w########w#..',
  '..#w#gggggg#w#..',
  '..#w########w#..',
  '..#wwwwwwwwww#..',
  '..#w##w##w##w#..',
  '..#wwwwwwwwww#..',
  '..#w##w##w##w#..',
  '..#wwwwwwwwww#..',
  '..#w##w##w#rw#..',
  '..#wwwwwwwwww#..',
  '..#w#####w#rw#..',
  '..#wwwwwwwwww#..',
  '..############..'],
 status(){
  const d=RestAnytime.store.get(ID,null)
  const h=d&&Array.isArray(d.hist)&&d.hist[0]
  return h&&typeof h.r==='string'&&h.r.length<=14?RestAnytime.t('上次 = {r}',{r:h.r},ID):''
 },
 mount
})
RestAnytime.strings(ID,{
 en:{
  '计算器':'Calculator','整条算式，带历史记录':'Type whole expressions, with history',
  '错误':'Error','退格':'Backspace','正负':'Plus/minus','正负号':'Change sign',
  '可以直接用键盘输入 · 回车 = · 退格删除 · C 清空':'Type on the keyboard · Enter for = · Backspace deletes · C clears',
  '历史':'History','算过的会留在这里，点一下接着用':'Past calculations appear here. Click one to keep going.',
  '用这个结果接着算':'Continue with this result','确定清空？':'Clear all?','上次 = {r}':'Last = {r}'
 },
 ja:{
  '计算器':'電卓','整条算式，带历史记录':'式をそのまま入力、履歴つき',
  '错误':'エラー','退格':'1 文字削除','正负':'プラスマイナス','正负号':'符号を反転',
  '可以直接用键盘输入 · 回车 = · 退格删除 · C 清空':'キーボードで入力できます · Enter で = · Backspace で削除 · C でクリア',
  '历史':'履歴','算过的会留在这里，点一下接着用':'計算した式がここに残ります。クリックで続きに使えます',
  '用这个结果接着算':'この結果で続ける','确定清空？':'すべて消しますか？','上次 = {r}':'前回 = {r}'
 }
})
if(typeof module!=='undefined'&&module.exports)module.exports={evaluate,fmt,result,press,show,close,load}
})()
