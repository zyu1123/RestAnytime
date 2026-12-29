// 抽签转盘：转盘 / 抛硬币 / 随机数。结果都用 crypto 的均匀随机数。
;(()=>{
"use strict"
const TABS=[['wheel','转盘'],['coin','抛硬币'],['num','随机数']]
// 自带的预设按语言各一套（标题和选项都不超过 12 个字符）；用户改过、存过的内容原样保留
const PRESETS_BY={
 zh:[
  ['中午吃什么',['麻辣烫','黄焖鸡','牛肉面','盖浇饭','饺子','沙拉','汉堡','螺蛳粉']],
  ['谁去拿外卖',['我','小王','小李','小张']],
  ['是或否',['是','否']],
  ['喝点什么',['奶茶','咖啡','果汁','热水']]
 ],
 en:[
  ['Lunch today?',['Pizza','Burger','Sushi','Ramen','Salad','Tacos','Sandwich','Curry']],
  ['Who goes?',['Me','Alex','Sam','Kim']],
  ['Yes or no',['Yes','No']],
  ['Which drink?',['Tea','Coffee','Juice','Water']]
 ],
 ja:[
  ['お昼何食べる？',['ラーメン','うどん','そば','牛丼','カレー','定食','寿司','パスタ']],
  ['買い出し係は？',['自分','佐藤さん','鈴木さん','田中さん']],
  ['はい・いいえ',['はい','いいえ']],
  ['何飲む？',['お茶','コーヒー','ジュース','水']]
 ]
}
const presets=()=>PRESETS_BY[RestAnytime.lang()]||PRESETS_BY.zh
const t=(s,v)=>RestAnytime.t(s,v,'wheel')
const MINOPT=2,MAXOPT=16,MAXLEN=12,MAXCUSTOM=6,HIST=10
// 转盘的像素画布：66×70 个“大像素”，盘面直径 64，顶上留出指针的位置
const W0=66,H0=70,CX=32,CY=36,R=31.5
const POINTER=[
 '##########',
 '#rrrrrrrr#',
 '#rrrrrrrr#',
 '.#rrrrrr#.',
 '.#rrrrrr#.',
 '..#rrrr#..',
 '..#rrrr#..',
 '...#rr#...',
 '...#rr#...',
 '....##....']
const X_ICON=['............','............','............',
 '..##....##..','...##..##...','....####....','....####....','...##..##...','..##....##..',
 '............','............','............']

// 均匀的随机整数 0..n-1（拒绝采样，没有取模偏差）
function rint(n){
 if(!(n>1))return 0
 const a=new Uint32Array(1),lim=Math.floor(4294967296/n)*n
 do crypto.getRandomValues(a);while(a[0]>=lim)
 return a[0]%n
}

// ---------- 硬币：16×16 像素，压扁的几帧用椭圆算出来 ----------
const HEAD=[
 '................','................','................','................','................',
 '.....###...#....',
 '....#####.##....',
 '...#.########...',
 '....#####.##....',
 '.....###...#....',
 '................','................','................','................','................','................']
const TAIL=[
 '................','................','................','................',
 '.......##.......',
 '......###.......',
 '.......##.......',
 '.......##.......',
 '.......##.......',
 '.......##.......',
 '......####......',
 '................','................','................','................','................']
function coinRows(hw,face){
 const ins=(x,y)=>x>=0&&x<16&&y>=0&&y<16&&((x+.5-8)/hw)**2+((y+.5-8)/8)**2<=1
 const edge=(x,y)=>ins(x,y)&&(!ins(x-1,y)||!ins(x+1,y)||!ins(x,y-1)||!ins(x,y+1))
 const rows=[]
 for(let y=0;y<16;y++){
  let s=''
  for(let x=0;x<16;x++){
   if(!ins(x,y)){s+='.';continue}
   if(edge(x,y)){s+='#';continue}
   const rim=edge(x-1,y)||edge(x+1,y)||edge(x,y-1)||edge(x,y+1)
   const d=(x+.5-8)/Math.max(hw,1)*8+y+.5-8
   s+=rim&&d>3?'m':'y'
  }
  rows.push(s)
 }
 if(face)face.forEach((r,y)=>{rows[y]=[...rows[y]].map((c,x)=>r[x]==='.'?c:r[x]).join('')})
 return rows
}
const COIN={h:coinRows(8,HEAD),t:coinRows(8,TAIL),w5:coinRows(5,null),w2:coinRows(2.5,null),w1:coinRows(1,null)}

// ---------- 存档 ----------
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{}
const nat=v=>Number.isInteger(v)&&v>0?v:0
const optList=a=>Array.isArray(a)?a.filter(s=>typeof s==='string').map(s=>s.slice(0,MAXLEN)).slice(0,MAXOPT):[]
function load(){
 const PRESETS=presets()
 const d=obj(RestAnytime.store.get('wheel',null))
 const out={tab:TABS.some(t=>t[0]===d.tab)?d.tab:'wheel'}
 out.title=typeof d.title==='string'?d.title.slice(0,MAXLEN):PRESETS[0][0]
 out.opts=optList(d.opts)
 if(out.opts.length<MINOPT){out.title=PRESETS[0][0];out.opts=PRESETS[0][1].slice()}
 out.custom=(Array.isArray(d.custom)?d.custom:[]).map(obj)
  .filter(p=>typeof p.title==='string'&&optList(p.opts).length>=MINOPT)
  .map(p=>({title:p.title.slice(0,MAXLEN),opts:optList(p.opts)})).slice(0,MAXCUSTOM)
 out.hist=(Array.isArray(d.hist)?d.hist:[]).map(obj)
  .filter(h=>typeof h.v==='string'&&typeof h.q==='string').map(h=>({v:h.v.slice(0,MAXLEN),q:h.q.slice(0,MAXLEN)})).slice(0,HIST)
 const c=obj(d.coin)
 out.coin={h:nat(c.h),t:nat(c.t),last:c.last==='h'||c.last==='t'?c.last:'',seq:typeof c.seq==='string'?c.seq.replace(/[^ht]/g,'').slice(-20):''}
 const n=obj(d.num),int=(v,f)=>Number.isInteger(v)&&Math.abs(v)<=1e9?v:f
 out.num={min:int(n.min,1),max:int(n.max,100),count:Math.min(100,Math.max(1,int(n.count,1))),rep:n.rep===true,
  last:(Array.isArray(n.last)?n.last:[]).filter(v=>Number.isInteger(v)).slice(0,100)}
 return out
}

function mount(root,api){
 const t=api.t,PRESETS=presets()
 const data=load()
 let tab=data.tab,spinning=false,spinTimer=0,flipping=false,flipTimer=0,flashTimer=0
 let rot=0,S=5,wide=false,colors=null,sectors=[],labelEls=[],result='',lastSector=-1
 let presetConfirm=-1,presetTimer=0
 const dpr=()=>Math.max(1,Math.round(window.devicePixelRatio||1))

 const el=document.createElement('div')
 el.className='wh'
 el.innerHTML=
  '<div class="wh-top"><div class="seg" role="tablist" aria-label="'+t('模式')+'">'+
   TABS.map(([k,n])=>'<button role="tab" data-tab="'+k+'">'+t(n)+'</button>').join('')+'</div></div>'+
  // 转盘
  '<section class="wh-pane wh-wheel" data-pane="wheel">'+
   '<div class="wh-main">'+
    '<div class="wh-stage"><canvas class="wh-cv" aria-hidden="true"></canvas><div class="wh-labels"></div></div>'+
    '<div class="wh-res" aria-live="polite"><span class="wh-q"></span><strong class="wh-big"></strong></div>'+
    '<button class="btn big primary wh-spin">'+t('转！')+'</button>'+
   '</div>'+
   '<div class="wh-side">'+
    '<label class="wh-field"><span class="g-label">'+t('问题')+'</span><input class="wh-title" maxlength="'+MAXLEN+'" placeholder="'+t('转盘名字')+'"></label>'+
    '<div class="wh-presets"></div>'+
    '<div class="wh-opts"></div>'+
    '<div class="wh-optbtns"><button class="btn wh-add">'+t('添加选项')+'</button><button class="btn wh-savepre">'+t('存为预设')+'</button></div>'+
   '</div>'+
   '<div class="wh-histbox"><div class="wh-histhead"><span class="g-label">'+t('最近 10 次')+'</span><button class="btn wh-clear">'+t('清空')+'</button></div><ol class="wh-hist"></ol></div>'+
  '</section>'+
  // 抛硬币
  '<section class="wh-pane wh-coinpane" data-pane="coin">'+
   '<div class="wh-coinstage"><span class="wh-coin"></span><i class="wh-shadow"></i></div>'+
   '<strong class="wh-big wh-coinres" aria-live="polite"></strong>'+
   '<button class="btn big primary wh-flip">'+t('抛！')+'</button>'+
   '<div class="wh-tally"><span>'+t('正面')+' <b class="wh-nh">0</b></span><span>'+t('反面')+' <b class="wh-nt">0</b></span><button class="btn wh-coinclear">'+t('清零')+'</button></div>'+
   '<p class="wh-seq"></p>'+
  '</section>'+
  // 随机数
  '<section class="wh-pane wh-numpane" data-pane="num">'+
   '<div class="wh-numform">'+
    '<label class="wh-field"><span class="g-label">'+t('最小')+'</span><input class="wh-min" inputmode="numeric" maxlength="11"></label>'+
    '<label class="wh-field"><span class="g-label">'+t('最大')+'</span><input class="wh-max" inputmode="numeric" maxlength="11"></label>'+
    '<label class="wh-field"><span class="g-label">'+t('个数')+'</span><input class="wh-count" inputmode="numeric" maxlength="3"></label>'+
   '</div>'+
   '<div class="wh-numbtns"><div class="seg wh-rep" role="tablist" aria-label="'+t('能否重复')+'"><button role="tab" data-rep="0">'+t('不重复')+'</button><button role="tab" data-rep="1">'+t('可重复')+'</button></div><button class="btn big primary wh-gen">'+t('生成')+'</button></div>'+
   '<p class="wh-err" aria-live="polite"></p>'+
   '<div class="wh-nums" aria-live="polite"></div>'+
  '</section>'+
  '<p class="wh-help">'+t('空格键：转 / 抛 / 生成')+'</p>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const cv=q('.wh-cv'),ctx=cv.getContext('2d'),stage=q('.wh-stage'),labels=q('.wh-labels')
 const off=document.createElement('canvas');off.width=W0;off.height=H0
 const octx=off.getContext('2d',{willReadFrequently:true}) // 同骰子：像素画布不走显卡，免得 WebKit 颜色出错
 const probe=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
 const titleIn=q('.wh-title'),optsEl=q('.wh-opts'),spinBtn=q('.wh-spin')

 function save(){
  data.tab=tab
  api.store.set('wheel',data)
 }
 const optLabel=(i)=>(data.opts[i]||'').trim()||t('选项 {n}',{n:i+1})

 // ---------- 颜色：从主题变量读出 RGB，深色模式切换时重读 ----------
 function rgb(name){
  probe.clearRect(0,0,1,1);probe.fillStyle='#000'
  probe.fillStyle=getComputedStyle(document.body).getPropertyValue(name).trim()||'#000'
  probe.fillRect(0,0,1,1)
  return Array.from(probe.getImageData(0,0,1,1).data.slice(0,3))
 }
 const lum=c=>{const f=v=>(v/=255)<=.03928?v/12.92:((v+.055)/1.055)**2.4;return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2])}
 const contrast=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
 function readColors(){
  colors={}
  for(const k of ['ink','panel','line','red','yellow','green','blue','on-accent'])colors[k]=rgb('--'+k)
 }
 // 扇区颜色：红黄绿蓝循环；首尾同色时最后一块换成茶色
 function sectorColors(n){
  const cyc=['red','yellow','green','blue'],out=[]
  for(let i=0;i<n;i++)out.push(cyc[i%4])
  if(n>1&&out[n-1]===out[0])out[n-1]='line'
  return out
 }

 // ---------- 画转盘：先在 66×70 的小画布上逐像素算，再整数倍放大 ----------
 function draw(){
  if(!colors)readColors()
  const n=data.opts.length,w=2*Math.PI/n
  sectors=sectorColors(n)
  const img=octx.createImageData(W0,H0),d=img.data
  const put=(x,y,c)=>{const i=(y*W0+x)*4;d[i]=c[0];d[i+1]=c[1];d[i+2]=c[2];d[i+3]=255}
  const T=2*Math.PI
  // 小灯泡：16 个，跟着盘面转
  const bulbs=new Set()
  for(let j=0;j<16;j++){
   const a=rot+j*T/16,bx=Math.round(CX+30*Math.sin(a)),by=Math.round(CY-30*Math.cos(a))
   for(const [ox,oy] of [[-1,-1],[0,-1],[-1,0],[0,0]])bulbs.add((by+oy)*W0+bx+ox)
  }
  for(let y=0;y<H0;y++)for(let x=0;x<W0;x++){
   const dx=x+.5-CX,dy=y+.5-CY,r=Math.sqrt(dx*dx+dy*dy)
   if(r>R){
    // 硬投影：整个圆往右下错开 1 格
    const sx=dx-1,sy=dy-1
    if(sx*sx+sy*sy<=R*R)put(x,y,colors.line)
    continue
   }
   if(r>28.5){put(x,y,bulbs.has(y*W0+x)&&r<31?colors.panel:colors.ink);continue}
   if(r<2.5){put(x,y,colors.panel);continue}
   if(r<5){put(x,y,colors.ink);continue}
   let a=(Math.atan2(dx,-dy)-rot)%T
   if(a<0)a+=T
   const k=Math.min(n-1,Math.floor(a/w)),f=Math.min(a-k*w,(k+1)*w-a)
   put(x,y,n>1&&r*Math.sin(Math.min(f,Math.PI/2))<.55?colors.ink:colors[sectors[k]])
  }
  const px=CX-5
  POINTER.forEach((row,y)=>{for(let x=0;x<row.length;x++){const ch=row[x];if(ch!=='.')put(px+x,y,ch==='#'?colors.ink:colors.red)}})
  octx.putImageData(img,0,0)
  const s=S*dpr()
  ctx.imageSmoothingEnabled=false
  ctx.clearRect(0,0,cv.width,cv.height)
  ctx.drawImage(off,0,0,W0*s,H0*s)
  placeLabels()
 }
 // 文字标签用 DOM 叠在上面（像素字体在 DOM 里最清楚），位置取整数像素，始终正着放
 let labelsDirty=true
 function buildLabels(){
  // 转盘那一页没显示时量不出文字宽度，等切回来再排
  if(tab!=='wheel'){labelsDirty=true;return}
  labelsDirty=false
  const n=data.opts.length
  labels.replaceChildren()
  labelEls=[]
  const rl=labelR(n)
  // 标签总是正着放，转到哪儿都不能伸出自己那一格：宽度限制在弦长以内，放不下就截短
  const room=n<=2?28.5*S*.9:Math.min(2*rl*Math.sin(Math.PI/n)*.9,28.5*S*.8)
  for(let i=0;i<n;i++){
   const full=[...optLabel(i)]
   const s=document.createElement('span')
   s.className='wh-lab'+(S>=5&&n<=6?' big':'')
   labels.append(s)
   const fit=k=>{s.textContent=k<full.length?full.slice(0,k).join('')+(k>=3?'…':''):full.join('');return s.offsetWidth<=room}
   if(!fit(full.length)&&s.classList.contains('big'))s.classList.remove('big')
   let k=full.length
   while(k>1&&!fit(k))k--
   labelEls.push(s)
  }
  paintLabelColors()
  for(const s of labelEls){s._w=s.offsetWidth;s._h=s.offsetHeight}
  placeLabels()
 }
 function paintLabelColors(){
  if(!colors)readColors()
  const cols=sectorColors(data.opts.length)
  labelEls.forEach((s,i)=>{
   const c=colors[cols[i]]
   s.style.color=contrast(c,colors.ink)>=contrast(c,colors['on-accent'])?'var(--ink)':'var(--on-accent)'
  })
 }
 function placeLabels(){
  const n=labelEls.length
  if(!n)return
  const w=2*Math.PI/n,rl=labelR(n)
  labelEls.forEach((s,i)=>{
   const a=rot+(i+.5)*w
   s.style.left=Math.round(CX*S+rl*Math.sin(a)-s._w/2)+'px'
   s.style.top=Math.round(CY*S-rl*Math.cos(a)-s._h/2)+'px'
  })
 }
 const labelR=n=>(n<=2?.5:n>8?.68:.62)*28.5*S
 const underPointer=()=>{
  const n=data.opts.length,T=2*Math.PI
  let a=(-rot)%T
  if(a<0)a+=T
  return Math.min(n-1,Math.floor(a/(T/n)))
 }

 // ---------- 转：先均匀抽出结果，再算出停在那一格里的角度；按 15 帧/秒一格一格地转 ----------
 function spin(){
  if(spinning||data.opts.length<MINOPT)return
  const n=data.opts.length,w=2*Math.PI/n,T=2*Math.PI
  const k=rint(n),f=.18+rint(1000)/1000*.64
  let target=(-(k+f)*w)%T
  if(target<0)target+=T
  const start=rot,turns=4+rint(2)
  let delta=(target-start)%T
  if(delta<0)delta+=T
  const total=turns*T+delta,dur=3600+rint(700),t0=performance.now()
  spinning=true;lastSector=underPointer()
  clearTimeout(flashTimer);q('.wh-big').classList.remove('flash')
  q('.wh-big').textContent='…'
  api.sfx('tap');paintWheelUI()
  const step=()=>{
   const t=Math.min(1,(performance.now()-t0)/dur),e=1-(1-t)**4
   rot=(start+total*e)%T
   if(t>=1)rot=target
   draw()
   const s=underPointer()
   if(s!==lastSector){lastSector=s;if(t<1)api.sfx('tap')}
   if(t>=1)finish(k)
   else spinTimer=setTimeout(step,66)
  }
  spinTimer=setTimeout(step,66)
 }
 function finish(k){
  clearTimeout(spinTimer)
  spinning=false
  result=optLabel(k)
  data.hist.unshift({v:result,q:(data.title||'').trim()})
  data.hist=data.hist.slice(0,HIST)
  save()
  const big=q('.wh-big')
  big.textContent=result;big.classList.add('flash')
  clearTimeout(flashTimer);flashTimer=setTimeout(()=>big.classList.remove('flash'),900)
  api.sfx('win')
  paintWheelUI()
 }
 // 老板键：转到一半就直接停在结果上，不出声
 function stopNow(){
  if(!spinning)return
  clearTimeout(spinTimer)
  const n=data.opts.length,w=2*Math.PI/n,T=2*Math.PI
  // 直接在当前位置附近随机停一格，结果同样均匀
  const k=rint(n)
  rot=((-(k+.5)*w)%T+T)%T
  spinning=false
  draw()
  result=optLabel(k)
  data.hist.unshift({v:result,q:(data.title||'').trim()});data.hist=data.hist.slice(0,HIST)
  save();q('.wh-big').textContent=result;paintWheelUI()
 }

 // ---------- 选项编辑 ----------
 function paintOpts(){
  const cols=sectorColors(data.opts.length)
  const focusIdx=document.activeElement&&document.activeElement.closest&&document.activeElement.closest('.wh-opt')?+document.activeElement.closest('.wh-opt').dataset.i:-1
  optsEl.innerHTML=data.opts.map((o,i)=>
   '<div class="wh-opt" data-i="'+i+'"><i class="wh-sw" style="background:var(--'+cols[i]+')"></i>'+
   '<input maxlength="'+MAXLEN+'" aria-label="'+t('选项 {n}',{n:i+1})+'" placeholder="'+t('选项 {n}',{n:i+1})+'">'+
   '<button class="btn icon-btn wh-del" aria-label="'+t('删除选项 {n}',{n:i+1})+'" title="'+t('删除')+'">'+api.icon(X_ICON,24)+'</button></div>').join('')
  optsEl.querySelectorAll('input').forEach((inp,i)=>{inp.value=data.opts[i]})
  if(focusIdx>=0){const f=optsEl.querySelectorAll('input')[Math.min(focusIdx,data.opts.length-1)];f&&f.focus()}
  paintWheelUI()
 }
 function paintPresets(){
  const same=(p)=>p.title===data.title&&p.opts.length===data.opts.length&&p.opts.every((o,i)=>o===data.opts[i])
  const all=[...PRESETS.map(([title,opts])=>({title,opts,b:true})),...data.custom]
  q('.wh-presets').innerHTML=all.map((p,i)=>
   '<span class="wh-chip'+(same(p)?' on':'')+'"><button class="wh-pre" data-p="'+i+'"></button>'+
   (p.b?'':'<button class="wh-predel'+(presetConfirm===i?' warn':'')+'" data-p="'+i+'" aria-label="'+t('删除预设')+'" title="'+t('删除预设')+'">'+(presetConfirm===i?t('删？'):api.icon(X_ICON,12))+'</button>')+'</span>').join('')
  q('.wh-presets').querySelectorAll('.wh-pre').forEach((b,i)=>{b.textContent=all[i].title||t('未命名')})
 }
 function paintWheelUI(){
  const n=data.opts.length
  spinBtn.disabled=spinning
  spinBtn.textContent=t(spinning?'转动中…':'转！')
  q('.wh-add').disabled=n>=MAXOPT||spinning
  q('.wh-savepre').disabled=spinning
  optsEl.querySelectorAll('.wh-del').forEach(b=>{b.disabled=n<=MINOPT||spinning})
  optsEl.querySelectorAll('input').forEach(i=>{i.readOnly=spinning})
  titleIn.readOnly=spinning
  q('.wh-q').textContent=(data.title||'').trim()||t('抽到的是')
  if(!spinning&&!result)q('.wh-big').textContent='—'
  const hist=q('.wh-hist')
  hist.innerHTML=data.hist.map(()=>'<li><b></b><span></span></li>').join('')
  hist.querySelectorAll('li').forEach((li,i)=>{li.firstChild.textContent=data.hist[i].v;li.lastChild.textContent=data.hist[i].q})
  q('.wh-histbox').classList.toggle('empty',!data.hist.length)
  q('.wh-clear').disabled=!data.hist.length
 }
 function optsChanged(){
  result='';save();buildLabels();draw();paintPresets();paintWheelUI()
 }

 // ---------- 抛硬币 ----------
 const coinEl=q('.wh-coin'),shadowEl=q('.wh-shadow')
 let coinFace=data.coin.last||'h',hop=0
 function paintCoin(frame){
  coinEl.innerHTML=api.icon(COIN[frame||coinFace],16*8)
  coinEl.style.transform=hop?'translateY(-'+hop*8+'px)':''
  shadowEl.style.width=(12-Math.min(8,hop))*8+'px'
 }
 function paintCoinUI(){
  const c=data.coin
  q('.wh-nh').textContent=c.h;q('.wh-nt').textContent=c.t
  if(!flipping)q('.wh-coinres').textContent=c.last==='h'?t('正面'):c.last==='t'?t('反面'):'—'
  q('.wh-seq').textContent=c.seq?t('最近：{seq}',{seq:[...c.seq].map(x=>t(x==='h'?'正':'反')).join('')}):''
  q('.wh-flip').disabled=flipping
  q('.wh-coinclear').disabled=flipping||!(c.h||c.t)
 }
 function flip(){
  if(flipping)return
  const res=rint(2)?'h':'t'
  // 每半圈：正面 → 压扁 → 侧面 → 压扁 → 另一面。半圈数的奇偶决定最后朝上的一面
  let halves=4+rint(2)
  if((halves%2===0)!==(res===coinFace))halves++
  const frames=[]
  let face=coinFace
  for(let h=0;h<halves;h++){
   face=face==='h'?'t':'h'
   frames.push('w5','w1','w5',face)
  }
  const total=frames.length
  flipping=true
  clearTimeout(flashTimer);q('.wh-coinres').classList.remove('flash')
  q('.wh-coinres').textContent='…'
  api.sfx('tap');paintCoinUI()
  let i=0
  const step=()=>{
   const f=frames[i]
   // 抛起来再落下：高度是一条分段的抛物线，按 8px 取整
   const t=(i+1)/total
   hop=Math.round(10*4*t*(1-t))
   paintCoin(f)
   i++
   if(i>=total){coinFace=res;hop=0;paintCoin();endFlip(res);return}
   flipTimer=setTimeout(step,60)
  }
  flipTimer=setTimeout(step,60)
 }
 function endFlip(res){
  flipping=false
  const c=data.coin
  c[res]++;c.last=res;c.seq=(c.seq+res).slice(-20)
  save();api.sfx('note');paintCoinUI()
  const r=q('.wh-coinres')
  r.classList.add('flash');clearTimeout(flashTimer);flashTimer=setTimeout(()=>r.classList.remove('flash'),900)
 }
 function stopFlip(){
  if(!flipping)return
  clearTimeout(flipTimer)
  const res=rint(2)?'h':'t'
  coinFace=res;hop=0;paintCoin();endFlip(res)
 }

 // ---------- 随机数 ----------
 const minIn=q('.wh-min'),maxIn=q('.wh-max'),cntIn=q('.wh-count')
 function paintNumUI(){
  const nm=data.num
  for(const b of el.querySelectorAll('.wh-rep button'))b.setAttribute('aria-selected',String((b.dataset.rep==='1')===nm.rep))
  const box=q('.wh-nums')
  box.classList.toggle('one',nm.last.length===1)
  box.innerHTML=nm.last.map(()=>'<span></span>').join('')
  box.querySelectorAll('span').forEach((s,i)=>{s.textContent=nm.last[i]})
 }
 function readInt(inp){
  const s=inp.value.trim().replace(/^＋/,'').replace(/^－/,'-')
  return /^-?\d{1,10}$/.test(s)?+s:NaN
 }
 function gen(){
  const err=q('.wh-err'),min=readInt(minIn),max=readInt(maxIn),count=readInt(cntIn)
  err.textContent=''
  if([min,max,count].some(Number.isNaN)){err.textContent=t('请填整数');api.sfx('bad');return}
  if(Math.abs(min)>1e9||Math.abs(max)>1e9){err.textContent=t('范围在正负十亿以内');api.sfx('bad');return}
  if(min>max){err.textContent=t('最小不能大于最大');api.sfx('bad');return}
  if(count<1||count>100){err.textContent=t('个数是 1 到 100');api.sfx('bad');return}
  const span=max-min+1,nm=data.num
  if(!nm.rep&&count>span){err.textContent=t('不重复的话最多 {n} 个',{n:span});api.sfx('bad');return}
  const out=[]
  if(nm.rep)for(let i=0;i<count;i++)out.push(min+rint(span))
  else{
   const seen=new Set()
   while(out.length<count){const v=min+rint(span);if(!seen.has(v)){seen.add(v);out.push(v)}}
  }
  Object.assign(nm,{min,max,count,last:out})
  save();api.sfx('note');paintNumUI()
  const box=q('.wh-nums')
  box.classList.add('flash');clearTimeout(flashTimer);flashTimer=setTimeout(()=>box.classList.remove('flash'),900)
 }

 // ---------- 布局 ----------
 function paintTab(){
  for(const b of el.querySelectorAll('.wh-top .seg button'))b.setAttribute('aria-selected',String(b.dataset.tab===tab))
  for(const p of el.querySelectorAll('.wh-pane'))p.hidden=p.dataset.pane!==tab
  if(tab==='wheel'&&labelsDirty){buildLabels();draw()}
 }
 function fit(){
  const W=root.clientWidth,H=root.clientHeight
  if(!W||!H)return
  wide=W>=720&&H>=480
  const xl=wide&&W>=1060
  el.classList.toggle('wide',wide);el.classList.toggle('xl',xl)
  const availW=wide?W-24-28-260-(xl?28+200:0):W-24
  const availH=wide?H-20-36-12-12-66-12-40-24:9999
  S=Math.max(3,Math.min(6,Math.floor(Math.min(availW/W0,availH/H0))))
  if(!wide&&S>5)S=5
  const k=dpr()
  cv.width=W0*S*k;cv.height=H0*S*k
  cv.style.width=W0*S+'px';cv.style.height=H0*S+'px'
  el.style.setProperty('--wv',W0*S+'px')
  el.style.setProperty('--ww',(wide?W0*S+28+260+(xl?28+200:0):W0*S)+'px')
  buildLabels();draw()
 }

 // ---------- 事件 ----------
 el.addEventListener('click',e=>{
  const t=e.target
  const tb=t.closest('.wh-top [data-tab]')
  if(tb){if(tb.dataset.tab!==tab){tab=tb.dataset.tab;save();paintTab();api.sfx('tap')}return}
  if(t.closest('.wh-spin')||t.closest('.wh-cv')){spin();return}
  const del=t.closest('.wh-del')
  if(del&&!spinning){
   const i=+del.closest('.wh-opt').dataset.i
   if(data.opts.length>MINOPT){data.opts.splice(i,1);paintOpts();optsChanged();api.sfx('erase')}
   return
  }
  if(t.closest('.wh-add')){
   if(data.opts.length<MAXOPT&&!spinning){
    data.opts.push('');paintOpts();optsChanged()
    const ins=optsEl.querySelectorAll('input');ins[ins.length-1].focus()
    api.sfx('tap')
   }
   return
  }
  const pre=t.closest('.wh-pre')
  if(pre&&!spinning){
   const all=[...PRESETS.map(([title,opts])=>({title,opts})),...data.custom],p=all[+pre.dataset.p]
   if(p){data.title=p.title;data.opts=p.opts.slice();titleIn.value=data.title;cancelPreset();paintOpts();optsChanged();api.sfx('tap')}
   return
  }
  const pd=t.closest('.wh-predel')
  if(pd){
   const i=+pd.dataset.p
   if(presetConfirm===i){data.custom.splice(i-PRESETS.length,1);cancelPreset();save();api.sfx('erase')}
   else{presetConfirm=i;clearTimeout(presetTimer);presetTimer=setTimeout(()=>{cancelPreset()},3000)}
   paintPresets()
   return
  }
  if(t.closest('.wh-savepre')){
   const title=(data.title||'').trim()||api.t('我的转盘')
   const i=data.custom.findIndex(p=>p.title===title)
   const p={title,opts:data.opts.map((o,k)=>o.trim()||api.t('选项 {n}',{n:k+1}))}
   if(i>=0)data.custom[i]=p
   else{data.custom.push(p);if(data.custom.length>MAXCUSTOM)data.custom.shift()}
   data.title=title;data.opts=p.opts.slice();titleIn.value=title
   save();paintOpts();optsChanged();api.toast(api.t('已存为预设：{title}',{title}),{ms:2500,sound:false});api.sfx('note')
   return
  }
  if(t.closest('.wh-clear')){data.hist=[];result='';save();paintWheelUI();return}
  if(t.closest('.wh-flip')||t.closest('.wh-coinstage')){flip();return}
  if(t.closest('.wh-coinclear')){Object.assign(data.coin,{h:0,t:0,seq:'',last:''});save();paintCoinUI();return}
  const rb=t.closest('.wh-rep [data-rep]')
  if(rb){const v=rb.dataset.rep==='1';if(v!==data.num.rep){data.num.rep=v;save();paintNumUI();api.sfx('tap')}return}
  if(t.closest('.wh-gen')){gen();return}
 })
 function cancelPreset(){
  clearTimeout(presetTimer)
  if(presetConfirm>=0){presetConfirm=-1;paintPresets()}
 }
 el.addEventListener('input',e=>{
  const t=e.target
  if(t===titleIn){data.title=t.value.slice(0,MAXLEN);save();paintPresets();paintWheelUI();return}
  const row=t.closest('.wh-opt')
  if(row){
   data.opts[+row.dataset.i]=t.value.slice(0,MAXLEN)
   result='';save();buildLabels();draw();paintPresets()
   q('.wh-big').textContent='—'
  }
 })
 el.addEventListener('keydown',e=>{
  // 选项里按回车：跳到下一个，最后一个就新加一行
  const row=e.target.closest&&e.target.closest('.wh-opt')
  if(row&&e.key==='Enter'){
   e.preventDefault()
   const i=+row.dataset.i,ins=optsEl.querySelectorAll('input')
   if(i<ins.length-1)ins[i+1].focus()
   else if(data.opts.length<MAXOPT){q('.wh-add').click()}
  }
  if(e.target.closest&&e.target.closest('.wh-numform')&&e.key==='Enter'){e.preventDefault();gen()}
 })
 function onKey(e){
  if(e.metaKey||e.ctrlKey||e.altKey||e.repeat)return
  if(e.key!==' ')return
  const t=e.target
  if(t instanceof Element&&t.closest('input,button,textarea'))return
  e.preventDefault()
  if(tab==='wheel')spin();else if(tab==='coin')flip();else gen()
 }
 const onScheme=()=>{colors=null;readColors();paintLabelColors();draw()}
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)
 window.addEventListener('restanytime-theme',onScheme)

 titleIn.value=data.title
 minIn.value=data.num.min;maxIn.value=data.num.max;cntIn.value=data.num.count
 if(data.hist.length)result=data.hist[0].v
 paintTab();paintOpts();paintPresets();paintCoin();paintCoinUI();paintNumUI()
 fit()
 if(result)q('.wh-big').textContent=result
 return{
  pause(why){if(why==='boss'){stopNow();stopFlip()}},
  resume(){},
  unmount(){
   clearTimeout(spinTimer);clearTimeout(flipTimer);clearTimeout(flashTimer);clearTimeout(presetTimer)
   if(spinning){spinning=false}
   if(flipping){flipping=false}
   save()
   document.removeEventListener('keydown',onKey)
   window.removeEventListener('resize',fit)
   window.removeEventListener('restanytime-theme',onScheme)
  }
 }
}

RestAnytime.register({
 id:'wheel',cat:'tool',name:'抽签转盘',desc:'转盘、硬币、随机数',
 icon:[
  '.....######.....',
  '...##yyyrrr##...',
  '..#yyyyyrrrrr#..',
  '.#yyyyyyrrrrrr#.',
  '.#yyyyyyrrrrrr#.',
  '#yyyyyyyrrrrrrr#',
  '#yyyyyyyrrrrrrr#',
  '#yyyyyy##rrrrrr#',
  '#gggggg##bbbbbb#',
  '#gggggggbbbbbbb#',
  '#gggggggbbbbbbb#',
  '.#ggggggbbbbbb#.',
  '.#ggggggbbbbbb#.',
  '..#gggggbbbbb#..',
  '...##gggbbb##...',
  '.....######.....'],
 status(){
  const d=obj(RestAnytime.store.get('wheel',null)),h=Array.isArray(d.hist)&&obj(d.hist[0])
  return h&&typeof h.v==='string'?t('上次抽中：{v}',{v:h.v.slice(0,MAXLEN)}):''
 },
 mount
})
RestAnytime.strings('wheel',{
 en:{
  '抽签转盘':'Decision Wheel','转盘、硬币、随机数':'Wheel, coin flip and random numbers',
  '转盘':'Wheel','抛硬币':'Coin','随机数':'Number','模式':'Mode',
  '转！':'Spin!','转动中…':'Spinning…','问题':'Question','转盘名字':'Wheel name','添加选项':'Add option','存为预设':'Save preset','最近 10 次':'Last 10',
  '抛！':'Flip!','正面':'Heads','反面':'Tails','清零':'Reset','最近：{seq}':'Recent: {seq}','正':'H','反':'T',
  '最小':'Min','最大':'Max','个数':'Count','能否重复':'Repeats','不重复':'Unique','可重复':'Repeat','生成':'Generate',
  '空格键：转 / 抛 / 生成':'Space: spin / flip / generate','选项 {n}':'Option {n}','删除选项 {n}':'Delete option {n}',
  '删除预设':'Delete preset','删？':'Delete?','未命名':'Untitled','抽到的是':'Result','我的转盘':'My wheel',
  '请填整数':'Enter whole numbers','范围在正负十亿以内':'Keep values within ±1,000,000,000','最小不能大于最大':'Min cannot be greater than max',
  '个数是 1 到 100':'Count must be 1 to 100','不重复的话最多 {n} 个':'Without repeats, the most is {n}',
  '已存为预设：{title}':'Saved as preset: {title}','上次抽中：{v}':'Last pick: {v}'
 },
 ja:{
  '抽签转盘':'くじ引きルーレット','转盘、硬币、随机数':'ルーレット・コイン・乱数',
  '转盘':'ルーレット','抛硬币':'コイン','随机数':'乱数','模式':'モード',
  '转！':'回す！','转动中…':'回転中…','问题':'お題','转盘名字':'ルーレットの名前','添加选项':'選択肢を追加','存为预设':'プリセットに保存','最近 10 次':'最近の 10 回',
  '抛！':'投げる！','正面':'表','反面':'裏','清零':'リセット','最近：{seq}':'最近：{seq}','正':'表','反':'裏',
  '最小':'最小','最大':'最大','个数':'個数','能否重复':'重複','不重复':'重複なし','可重复':'重複あり','生成':'生成',
  '空格键：转 / 抛 / 生成':'スペース：回す / 投げる / 生成','选项 {n}':'選択肢 {n}','删除选项 {n}':'選択肢 {n} を削除',
  '删除预设':'プリセットを削除','删？':'削除？','未命名':'無題','抽到的是':'結果','我的转盘':'マイルーレット',
  '请填整数':'整数を入力してください','范围在正负十亿以内':'±10億以内で入力してください','最小不能大于最大':'最小が最大より大きくなっています',
  '个数是 1 到 100':'個数は 1〜100 です','不重复的话最多 {n} 个':'重複なしなら最大 {n} 個です',
  '已存为预设：{title}':'プリセットに保存しました：{title}','上次抽中：{v}':'前回の結果：{v}'
 }
})
})()
