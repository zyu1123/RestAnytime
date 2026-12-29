// 单位换算：八类单位，含市制（里、丈、尺、寸；斤、两、钱；亩；斗）。不含汇率（要联网）。
// 每个单位记成“1 个这单位 = 多少基本单位”；温度单独用公式。
;(()=>{
"use strict"
const ID='convert'
// [id, 名称, 符号/说明, 换算到基本单位的系数]
const CATS=[
 ['len','长度',[
  ['km','千米','km',1000],['m','米','m',1],['dm','分米','dm',.1],['cm','厘米','cm',.01],['mm','毫米','mm',.001],
  ['um','微米','μm',1e-6],['nm','纳米','nm',1e-9],
  ['li','里','市制',500],['zhang','丈','市制',10/3],['chi','尺','市制',1/3],['cun','寸','市制',1/30],
  ['mi','英里','mi',1609.344],['yd','码','yd',.9144],['ft','英尺','ft',.3048],['in','英寸','in',.0254],['nmi','海里','n mile',1852]
 ]],
 ['mass','重量',[
  ['t','吨','t',1000],['kg','千克','kg（公斤）',1],['g','克','g',.001],['mg','毫克','mg',1e-6],
  ['jin','斤','市制 500 克',.5],['liang','两','市制 50 克',.05],['qian','钱','市制 5 克',.005],
  ['lb','磅','lb',.45359237],['oz','盎司','oz',.028349523125],['ct','克拉','ct',.0002]
 ]],
 ['temp','温度',[
  ['c','摄氏度','℃',0],['f','华氏度','℉',0],['k','开尔文','K',0]
 ]],
 ['area','面积',[
  ['km2','平方千米','km²',1e6],['ha','公顷','ha',1e4],['mu','亩','市制',2000/3],['m2','平方米','m²',1],
  ['dm2','平方分米','dm²',.01],['cm2','平方厘米','cm²',1e-4],['mm2','平方毫米','mm²',1e-6],
  ['acre','英亩','acre',4046.8564224],['mi2','平方英里','mi²',2589988.110336],['yd2','平方码','yd²',.83612736],
  ['ft2','平方英尺','ft²',.09290304],['in2','平方英寸','in²',.00064516]
 ]],
 ['vol','体积',[
  ['m3','立方米','m³',1000],['l','升','L',1],['dl','分升','dL',.1],['ml','毫升','mL（立方厘米）',.001],
  ['dou','斗','市制 10 升',10],
  ['galus','加仑（美）','US gal',3.785411784],['galuk','加仑（英）','UK gal',4.54609],
  ['qt','夸脱（美）','US qt',.946352946],['pt','品脱（美）','US pt',.473176473],['floz','液量盎司（美）','US fl oz',.0295735295625],
  ['ft3','立方英尺','ft³',28.316846592],['in3','立方英寸','in³',.016387064],
  ['tbsp','汤匙','15 毫升',.015],['tsp','茶匙','5 毫升',.005]
 ]],
 ['speed','速度',[
  ['mps','米/秒','m/s',1],['kmh','千米/时','km/h',1/3.6],['kms','千米/秒','km/s',1000],
  ['mph','英里/时','mph',.44704],['kn','节','kn（海里/时）',1852/3600],['fps','英尺/秒','ft/s',.3048]
 ]],
 ['data','数据',[
  ['bit','比特','bit',.125],['B','字节','B',1],
  ['KB','KB','1000 字节',1e3],['MB','MB','1000 KB',1e6],['GB','GB','1000 MB',1e9],['TB','TB','1000 GB',1e12],['PB','PB','1000 TB',1e15],
  ['KiB','KiB','1024 字节',1024],['MiB','MiB','1024 KiB',1048576],['GiB','GiB','1024 MiB',1073741824],['TiB','TiB','1024 GiB',1099511627776]
 ]],
 ['time','时间',[
  ['us','微秒','μs',1e-6],['ms','毫秒','ms',.001],['s','秒','s',1],['min','分钟','min',60],['ke','刻','15 分钟',900],
  ['h','小时','h',3600],['shichen','时辰','2 小时',7200],['d','天','d',86400],['wk','周','7 天',604800],
  ['mo','月','按 1/12 年',31536000/12],['yr','年','按 365 天',31536000]
 ]]
]
const CAT={},UNIT={}
for(const [id,name,units] of CATS){
 CAT[id]={id,name,units:units.map(([u,n,sym,f])=>({id:u,name:n,sym,f}))}
 UNIT[id]=Object.fromEntries(CAT[id].units.map(u=>[u.id,u]))
}
const DEF={len:['m','chi'],mass:['kg','jin'],temp:['c','f'],area:['m2','mu'],vol:['l','ml'],speed:['kmh','mps'],data:['GB','GiB'],time:['h','min']}

// 温度：先换成摄氏度再换出去
const TO_C={c:v=>v,f:v=>(v-32)*5/9,k:v=>v-273.15}
const FROM_C={c:v=>v,f:v=>v*9/5+32,k:v=>v+273.15}
const TEMP_RULE={cf:'℉ = ℃ × 9/5 + 32',fc:'℃ = (℉ - 32) × 5/9',ck:'K = ℃ + 273.15',kc:'℃ = K - 273.15',fk:'K = (℉ - 32) × 5/9 + 273.15',kf:'℉ = (K - 273.15) × 9/5 + 32'}
function conv(cat,from,to,v){
 if(cat==='temp')return FROM_C[to](TO_C[from](v))
 const a=UNIT[cat][from].f,b=UNIT[cat][to].f
 return a===b?v:v*a/b
}
// 10 位有效数字，去掉末尾的 0，整数部分加千位分隔；特别大或特别小用科学计数法
function fmt(v){
 if(!Number.isFinite(v))return '—'
 const r=Number(v.toPrecision(10))
 if(r===0)return '0'
 const a=Math.abs(r)
 if(a>=1e15||a<1e-6){
  const [m,e]=r.toExponential(9).split('e')
  return m.replace(/\.?0+$/,'')+'e'+e.replace('+','')
 }
 const [i,f]=String(r).split('.')
 return i.replace(/\B(?=(\d{3})+$)/g,',')+(f?'.'+f:'')
}
const parse=s=>{
 const t=String(s).replace(/[,，\s]/g,'').replace(/^＋/,'').replace(/^[－\u2212]/,'-')
 return /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t)?Number(t):NaN
}

function load(){
 const o=RestAnytime.store.get(ID,null)
 const d=o&&typeof o==='object'&&!Array.isArray(o)?o:{}
 const st={cat:CAT[d.cat]?d.cat:'len',pick:{},val:typeof d.val==='string'&&d.val.length<=24?d.val:'1'}
 for(const c in CAT){
  const p=d.pick&&Array.isArray(d.pick[c])?d.pick[c]:[]
  st.pick[c]=[UNIT[c][p[0]]?p[0]:DEF[c][0],UNIT[c][p[1]]?p[1]:DEF[c][1]]
 }
 return st
}

const SWAP=['............','...#........','..##........','.##########.','..##........','...#........','........#...','........##..','.##########.','........##..','........#...','............']
function mount(root,api){
 const t=api.t
 const st=load()
 const el=document.createElement('div')
 el.className='cvt'
 const arrow=RestAnytime.icon(['.....','#####','.###.','..#..','.....'],15)
 el.innerHTML=
  '<section class="cvt-left">'+
   '<div class="cvt-cats" role="tablist" aria-label="'+t('类别')+'">'+CATS.map(([id,n])=>'<button class="btn" role="tab" data-c="'+id+'">'+t(n)+'</button>').join('')+'</div>'+
   '<div class="cvt-box">'+
    '<input class="cvt-in cvt-val" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" aria-label="'+t('数值')+'">'+
    '<div class="cvt-pick"><span class="cvt-sel"><select class="cvt-in" data-p="0" aria-label="'+t('从')+'"></select>'+arrow+'</span>'+
     '<button class="btn icon-btn cvt-swap" title="'+t('交换')+'" aria-label="'+t('交换')+'">'+RestAnytime.icon(SWAP,24)+'</button>'+
     '<span class="cvt-sel"><select class="cvt-in" data-p="1" aria-label="'+t('换成')+'"></select>'+arrow+'</span></div>'+
    '<div class="cvt-out"><b></b><span></span></div>'+
    '<p class="cvt-eq"></p>'+
   '</div>'+
  '</section>'+
  '<ol class="cvt-list" aria-label="'+t('全部单位')+'"></ol>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const valEl=q('.cvt-val'),sels=[q('[data-p="0"]'),q('[data-p="1"]')],listEl=q('.cvt-list')
 valEl.value=st.val

 function save(){api.store.set(ID,st)}
 function build(){
  const c=CAT[st.cat]
  // 中文按原来的样子显示“名称 符号”；英文、日文的名称本来就长，下拉框里只写名称（符号在下面的列表里）
  const label=u=>api.lang==='zh'?u.name+(/^[A-Za-z]/.test(u.name)?'':' '+u.sym.split('（')[0].replace(/^市制.*/,'市制')):t(u.name)
  const opts=c.units.map(u=>'<option value="'+u.id+'">'+label(u)+'</option>').join('')
  for(const s of sels)s.innerHTML=opts
  listEl.innerHTML=c.units.map(u=>'<li><button data-u="'+u.id+'" title="'+t('换成这个单位')+'"><span><b></b><small></small></span><em></em></button></li>').join('')
  c.units.forEach((u,i)=>{
   const b=listEl.children[i].firstChild
   b.querySelector('b').textContent=t(u.name)
   b.querySelector('small').textContent=t(u.sym)
  })
  for(const b of el.querySelectorAll('.cvt-cats button')){const on=b.dataset.c===st.cat;b.classList.toggle('on',on);b.setAttribute('aria-selected',String(on))}
 }
 function paint(){
  const c=st.cat,[from,to]=st.pick[c],v=parse(st.val)
  sels[0].value=from;sels[1].value=to
  const ok=Number.isFinite(v)
  const below=ok&&c==='temp'&&TO_C[from](v)<-273.15-1e-9
  const U=UNIT[c]
  q('.cvt-out b').textContent=ok?fmt(conv(c,from,to,v)):'—'
  q('.cvt-out span').textContent=t(U[to].name)
  q('.cvt-eq').textContent=below?t('低于绝对零度了'):!ok?t('请输入数字'):c==='temp'?TEMP_RULE[from+to]||'':t('1 {from} = {v} {to}',{from:t(U[from].name),v:fmt(conv(c,from,to,1)),to:t(U[to].name)})
  q('.cvt-eq').classList.toggle('cvt-bad',!ok||below)
  valEl.classList.toggle('cvt-bad',!ok&&st.val.trim()!=='')
  for(const b of listEl.querySelectorAll('[data-u]')){
   const u=b.dataset.u
   b.querySelector('em').textContent=ok?fmt(conv(c,from,u,v)):'—'
   b.classList.toggle('cvt-from',u===from)
   b.classList.toggle('cvt-to',u===to)
  }
  // 输出太长时缩小一号，再长就换行（右对齐时溢出在左边，scrollWidth 量不到，所以直接量数字本身）
  const out=q('.cvt-out'),ob=out.firstChild,ou=out.lastChild
  out.classList.remove('cvt-small','cvt-tiny')
  for(const k of ['cvt-small','cvt-tiny']){
   if(ob.offsetWidth+8+ou.offsetWidth<=out.clientWidth)break
   out.classList.add(k)
  }
 }
 function fit(){
  const W=root.clientWidth,H=root.clientHeight
  if(!W||!H)return
  const wide=W>=820
  el.classList.toggle('cvt-wide',wide)
  let w=Math.min(wide?400:440,W-24)
  w-=(W-w)%2
  el.style.setProperty('--w',w+'px')
  el.style.setProperty('--lh',wide?Math.max(240,H-44)+'px':'none')
  paint()
 }

 // ----- 事件 -----
 q('.cvt-cats').addEventListener('click',e=>{
  const b=e.target.closest('[data-c]')
  if(!b||b.dataset.c===st.cat)return
  st.cat=b.dataset.c;api.sfx('tap');save();build();paint()
 })
 valEl.addEventListener('input',()=>{st.val=valEl.value.slice(0,24);save();paint()})
 for(const s of sels)s.addEventListener('change',()=>{
  const i=+s.dataset.p
  st.pick[st.cat][i]=s.value
  api.sfx('tap');save();paint()
 })
 q('.cvt-swap').onclick=()=>{
  const p=st.pick[st.cat]
  // 交换时把当前结果带过去，换回来还是原来的数
  const v=parse(st.val)
  if(Number.isFinite(v)){
   const r=Number(conv(st.cat,p[0],p[1],v).toPrecision(10))
   st.val=String(r);valEl.value=st.val
  }
  st.pick[st.cat]=[p[1],p[0]]
  api.sfx('tap');save();paint()
 }
 listEl.addEventListener('click',e=>{
  const b=e.target.closest('[data-u]')
  if(!b)return
  const p=st.pick[st.cat]
  if(b.dataset.u===p[0])return
  p[1]=b.dataset.u;api.sfx('tap');save();paint()
 })
 window.addEventListener('resize',fit)
 build();fit()
 return{
  pause(){},resume(){},
  unmount(){window.removeEventListener('resize',fit)}
 }
}

RestAnytime.register({
 id:ID,cat:'tool',name:'单位换算',desc:'长度重量温度，含市制',
 icon:[
  '................',
  '..........#.....',
  '.rrrrrrrrrrr....',
  '..........#.....',
  '................',
  '.....#..........',
  '....bbbbbbbbbbb.',
  '.....#..........',
  '................',
  '################',
  '#y#y#y#y#y#y#yy#',
  '#y#yyy#yyy#yyyy#',
  '#yyyyyyyyyyyyyy#',
  '################',
  '................',
  '................'],
 mount
})
// 单位名称：公制、英制用各语言通用的叫法；市制单位保留原字，好认
RestAnytime.strings(ID,{
 en:{
  '单位换算':'Unit Converter','长度重量温度，含市制':'Length, weight, temperature and more, including Chinese units',
  '长度':'Length','重量':'Weight','温度':'Temp','面积':'Area','体积':'Volume','速度':'Speed','数据':'Data','时间':'Time',
  '类别':'Category','数值':'Value','从':'From','换成':'To','交换':'Swap','全部单位':'All units','换成这个单位':'Convert to this unit',
  '1 {from} = {v} {to}':'1 {from} = {v} {to}','低于绝对零度了':'Below absolute zero','请输入数字':'Enter a number',
  '千米':'Kilometer','米':'Meter','分米':'Decimeter','厘米':'Centimeter','毫米':'Millimeter','微米':'Micrometer','纳米':'Nanometer',
  '里':'Li (市里)','丈':'Zhang (丈)','尺':'Chi (市尺)','寸':'Cun (市寸)','市制':'Chinese unit',
  '英里':'Mile','码':'Yard','英尺':'Foot','英寸':'Inch','海里':'Nautical mile',
  '吨':'Tonne','千克':'Kilogram','kg（公斤）':'kg','克':'Gram','毫克':'Milligram',
  '斤':'Jin (市斤)','两':'Liang (市两)','钱':'Qian (市钱)','市制 500 克':'Chinese unit, 500 g','市制 50 克':'Chinese unit, 50 g','市制 5 克':'Chinese unit, 5 g',
  '磅':'Pound','盎司':'Ounce','克拉':'Carat',
  '摄氏度':'Celsius','华氏度':'Fahrenheit','开尔文':'Kelvin',
  '平方千米':'Square kilometer','公顷':'Hectare','亩':'Mu (市亩)','平方米':'Square meter','平方分米':'Square decimeter','平方厘米':'Square centimeter','平方毫米':'Square millimeter',
  '英亩':'Acre','平方英里':'Square mile','平方码':'Square yard','平方英尺':'Square foot','平方英寸':'Square inch',
  '立方米':'Cubic meter','升':'Liter','分升':'Deciliter','毫升':'Milliliter','mL（立方厘米）':'mL (cm³)','斗':'Dou (市斗)','市制 10 升':'Chinese unit, 10 L',
  '加仑（美）':'US gallon','加仑（英）':'UK gallon','夸脱（美）':'US quart','品脱（美）':'US pint','液量盎司（美）':'US fluid ounce',
  '立方英尺':'Cubic foot','立方英寸':'Cubic inch','汤匙':'Tablespoon','茶匙':'Teaspoon','15 毫升':'15 mL','5 毫升':'5 mL',
  '米/秒':'Meter/second','千米/时':'Kilometer/hour','千米/秒':'Kilometer/second','英里/时':'Mile/hour','节':'Knot','kn（海里/时）':'kn (nautical mile/h)','英尺/秒':'Foot/second',
  '比特':'Bit','字节':'Byte','1000 字节':'1000 bytes','1024 字节':'1024 bytes',
  '微秒':'Microsecond','毫秒':'Millisecond','秒':'Second','分钟':'Minute','刻':'Ke (刻)','15 分钟':'15 min','小时':'Hour','时辰':'Shichen (时辰)','2 小时':'2 hours',
  '天':'Day','周':'Week','7 天':'7 days','月':'Month','按 1/12 年':'1/12 of a year','年':'Year','按 365 天':'365 days'
 },
 ja:{
  '单位换算':'単位換算','长度重量温度，含市制':'長さ・重さ・温度など。中国の単位も',
  '长度':'長さ','重量':'重さ','温度':'温度','面积':'面積','体积':'体積','速度':'速さ','数据':'データ','时间':'時間',
  '类别':'カテゴリ','数值':'数値','从':'変換元','换成':'変換先','交换':'入れ替え','全部单位':'すべての単位','换成这个单位':'この単位に変換',
  '1 {from} = {v} {to}':'1 {from} = {v} {to}','低于绝对零度了':'絶対零度を下回っています','请输入数字':'数値を入力してください',
  '千米':'キロメートル','米':'メートル','分米':'デシメートル','厘米':'センチメートル','毫米':'ミリメートル','微米':'マイクロメートル','纳米':'ナノメートル',
  '里':'里（中国）','丈':'丈（中国）','尺':'尺（中国）','寸':'寸（中国）','市制':'中国の単位',
  '英里':'マイル','码':'ヤード','英尺':'フィート','英寸':'インチ','海里':'海里',
  '吨':'トン','千克':'キログラム','kg（公斤）':'kg','克':'グラム','毫克':'ミリグラム',
  '斤':'斤（中国）','两':'両（中国）','钱':'銭（中国）','市制 500 克':'中国の単位 500 g','市制 50 克':'中国の単位 50 g','市制 5 克':'中国の単位 5 g',
  '磅':'ポンド','盎司':'オンス','克拉':'カラット',
  '摄氏度':'摂氏','华氏度':'華氏','开尔文':'ケルビン',
  '平方千米':'平方キロメートル','公顷':'ヘクタール','亩':'畝（中国）','平方米':'平方メートル','平方分米':'平方デシメートル','平方厘米':'平方センチメートル','平方毫米':'平方ミリメートル',
  '英亩':'エーカー','平方英里':'平方マイル','平方码':'平方ヤード','平方英尺':'平方フィート','平方英寸':'平方インチ',
  '立方米':'立方メートル','升':'リットル','分升':'デシリットル','毫升':'ミリリットル','mL（立方厘米）':'mL（cm³）','斗':'斗（中国）','市制 10 升':'中国の単位 10 L',
  '加仑（美）':'米ガロン','加仑（英）':'英ガロン','夸脱（美）':'米クォート','品脱（美）':'米パイント','液量盎司（美）':'米液量オンス',
  '立方英尺':'立方フィート','立方英寸':'立方インチ','汤匙':'大さじ','茶匙':'小さじ','15 毫升':'15 mL','5 毫升':'5 mL',
  '米/秒':'メートル毎秒','千米/时':'キロメートル毎時','千米/秒':'キロメートル毎秒','英里/时':'マイル毎時','节':'ノット','kn（海里/时）':'kn（海里毎時）','英尺/秒':'フィート毎秒',
  '比特':'ビット','字节':'バイト','1000 字节':'1000 バイト','1024 字节':'1024 バイト',
  '微秒':'マイクロ秒','毫秒':'ミリ秒','秒':'秒','分钟':'分','刻':'刻（中国）','15 分钟':'15 分','小时':'時間','时辰':'時辰（中国）','2 小时':'2 時間',
  '天':'日','周':'週','7 天':'7 日','月':'月','按 1/12 年':'1/12 年として','年':'年','按 365 天':'365 日として'
 }
})
if(typeof module!=='undefined'&&module.exports)module.exports={CATS,UNIT,conv,fmt,parse,load}
})()
