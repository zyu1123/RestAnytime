// 下班倒计时：上下班时间、午休、工作日、发薪日和最多 5 个纪念日都存在本机。
// 没有节假日数据（页面完全离线），节日请自己加到纪念日里。
;(()=>{
"use strict"
const ID='countdown',MAXD=5,BLOCKS=20
const WEEK=['日','一','二','三','四','五','六']
// 多语言：模块里的文字在调用时翻译；星期、日期按当前语言排
const t=(s,v)=>RestAnytime.t(s,v,ID)
const lang=()=>RestAnytime.lang()
const WD_SHORT={en:['Su','Mo','Tu','We','Th','Fr','Sa'],ja:['日','月','火','水','木','金','土']}
const wdShort=w=>(WD_SHORT[lang()]||WEEK)[w]
const wdLong=w=>lang()==='zh'?'周'+WEEK[w]:new Intl.DateTimeFormat(RestAnytime.locale(),{weekday:'long'}).format(new Date(1970,0,4+w))
const DEF={start:'09:00',end:'18:00',lunch:true,ls:'12:00',le:'13:00',days:[1,2,3,4,5],pay:15,early:true,dates:[]}
const pad=n=>String(n).padStart(2,'0')
const mins=s=>{
 const m=/^(\d{1,2}):(\d{2})$/.exec(typeof s==='string'?s:'')
 return m&&+m[1]<24&&+m[2]<60?+m[1]*60+ +m[2]:-1
}
const isDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&+s.slice(5,7)>=1&&+s.slice(5,7)<=12&&+s.slice(8)>=1&&+s.slice(8)<=31
// 按“第几天”算日期差，避开夏令时；1970-01-01 是星期四
const dayIdx=d=>Math.round(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/864e5)
const ofIdx=i=>{const u=new Date(i*864e5);return new Date(u.getUTCFullYear(),u.getUTCMonth(),u.getUTCDate())}
const wday=i=>((i+4)%7+7)%7
const at=(day,m)=>new Date(day.getFullYear(),day.getMonth(),day.getDate(),m/60|0,m%60).getTime()
const hms=ms=>{
 const s=Math.ceil(ms/1000)
 return (s/3600|0)+':'+pad((s/60|0)%60)+':'+pad(s%60)
}
const dateText=i=>{
 const d=ofIdx(i)
 if(lang()==='zh')return (d.getMonth()+1)+'月'+d.getDate()+'日 周'+WEEK[wday(i)]
 return new Intl.DateTimeFormat(RestAnytime.locale(),lang()==='ja'?{month:'long',day:'numeric',weekday:'short'}:{weekday:'short',month:'short',day:'numeric'}).format(d)
}
const dayText=n=>n===0?t('今天'):n===1?t('明天'):n>0?t('{n} 天',{n}):n===-1?t('已过 1 天'):t('已过 {n} 天',{n:-n})

// 读存档并逐项检查，坏的项退回默认值
function load(){
 const o=RestAnytime.store.get(ID,null)
 const d=o&&typeof o==='object'&&!Array.isArray(o)?o:{}
 const c={...DEF,days:DEF.days.slice(),dates:[]}
 if(mins(d.start)>=0&&mins(d.end)>mins(d.start)){c.start=d.start;c.end=d.end}
 if(typeof d.lunch==='boolean')c.lunch=d.lunch
 if(mins(d.ls)>=0&&mins(d.le)>mins(d.ls)){c.ls=d.ls;c.le=d.le}
 if(Array.isArray(d.days))c.days=[...new Set(d.days.filter(x=>Number.isInteger(x)&&x>=0&&x<7))].sort()
 if(Number.isInteger(d.pay)&&d.pay>=0&&d.pay<=31)c.pay=d.pay
 if(typeof d.early==='boolean')c.early=d.early
 if(Array.isArray(d.dates))for(const x of d.dates.slice(0,MAXD)){
  if(x&&typeof x==='object'&&isDate(x.date))c.dates.push({name:typeof x.name==='string'?x.name.slice(0,8):'',date:x.date,yearly:!!x.yearly})
 }
 return c
}
const save=c=>RestAnytime.store.set(ID,c)
const isWork=(c,i)=>c.days.includes(wday(i))

// 某月的发薪日（第几天）；“遇周末提前”时往前找到最近的工作日
function payIdx(c,y,m){
 const first=new Date(y,m,1),dim=new Date(y,m+1,0).getDate()
 let i=dayIdx(first)+Math.min(c.pay,dim)-1
 if(c.early&&c.days.length&&c.days.length<7)while(!isWork(c,i))i--
 return i
}
function nextPay(c,t){
 if(!c.pay)return -1
 const d=ofIdx(t)
 let best=-1
 for(let k=-1;k<=2;k++){
  const i=payIdx(c,d.getFullYear(),d.getMonth()+k)
  if(i>=t&&(best<0||i<best))best=i
 }
 return best
}
// 纪念日：每年重复的取下一次（2 月 29 日在平年算 2 月 28 日）
function dateIdx(x,t){
 const [y,m,dd]=x.date.split('-').map(Number)
 const occ=yy=>dayIdx(new Date(yy,m-1,Math.min(dd,new Date(yy,m,0).getDate())))
 if(!x.yearly)return occ(y)
 const Y=ofIdx(t).getFullYear()
 let i=occ(Y)
 if(i<t)i=occ(Y+1)
 return i
}

// 当前状态：before 还没上班 / work 上班中 / lunch 午休 / after 已下班 / off 今天休息
function model(c,nowMs){
 const now=new Date(nowMs),t=dayIdx(now)
 const s=at(now,mins(c.start)),e=at(now,mins(c.end))
 let ls=0,le=0
 if(c.lunch){
  ls=Math.max(s,at(now,mins(c.ls)));le=Math.min(e,at(now,mins(c.le)))
  if(le<=ls)ls=le=0
 }
 const total=(e-s)-(le-ls)
 let state,left=0,prog=0
 if(!isWork(c,t))state='off'
 else if(nowMs<s){state='before';left=s-nowMs}
 else if(nowMs>=e){state='after';prog=1}
 else{
  state=nowMs>=ls&&nowMs<le?'lunch':'work'
  left=e-nowMs
  prog=Math.min(1,((nowMs-s)-Math.max(0,Math.min(nowMs,le)-ls))/total)
 }
 let weekend=-1
 if(isWork(c,t))for(let k=1;k<=7;k++)if(!isWork(c,t+k)){weekend=k;break}
 let nextWork=-1
 for(let k=1;k<=7;k++)if(isWork(c,t+k)){nextWork=k;break}
 return{t,state,left,prog,weekend,nextWork,pay:nextPay(c,t),lunchEnd:le}
}

function mount(root,api){
 const t=api.t
 let c=load(),editing=false,timer=0,errTimer=0
 const el=document.createElement('div')
 el.className='xbd'
 el.innerHTML=
  '<section class="xbd-main">'+
   '<div class="xbd-head"><span class="xbd-label"></span><span class="xbd-date"></span></div>'+
   '<div class="xbd-big" aria-live="off"></div>'+
   '<div class="xbd-barrow"><div class="xbd-bar" aria-hidden="true">'+'<i></i>'.repeat(BLOCKS)+'</div><b class="xbd-pct"></b></div>'+
   '<p class="xbd-note"></p>'+
  '</section>'+
  '<ul class="xbd-rows"></ul>'+
  '<button class="btn xbd-open">'+t('设置')+'</button>'+
  '<section class="xbd-form" tabindex="-1" hidden>'+
   '<div class="xbd-f"><span>'+t('上下班')+'</span>'+
    '<span class="xbd-pair"><input class="xbd-in" type="time" data-k="start" required aria-label="'+t('上班时间')+'"><i>–</i><input class="xbd-in" type="time" data-k="end" required aria-label="'+t('下班时间')+'"></span></div>'+
   '<div class="xbd-f"><button class="btn xbd-tg" data-t="lunch" aria-pressed="false" title="'+t('午休时间不算进工作进度')+'">'+t('午休')+'</button>'+
    '<span class="xbd-pair"><input class="xbd-in" type="time" data-k="ls" required aria-label="'+t('午休开始')+'"><i>–</i><input class="xbd-in" type="time" data-k="le" required aria-label="'+t('午休结束')+'"></span></div>'+
   '<div class="xbd-f"><span>'+t('工作日')+'</span><span class="xbd-days">'+[1,2,3,4,5,6,0].map(d=>'<button class="btn icon-btn" data-day="'+d+'" aria-pressed="false" aria-label="'+wdLong(d)+'">'+wdShort(d)+'</button>').join('')+'</span></div>'+
   '<div class="xbd-f"><span>'+t('发薪日')+'</span><span class="xbd-pair"><span class="xbd-sel"><select class="xbd-in" data-k="pay" aria-label="'+t('发薪日')+'"><option value="0">'+t('不显示')+'</option>'+
    Array.from({length:31},(_,i)=>'<option value="'+(i+1)+'">'+t('{n} 号',{n:i+1})+'</option>').join('')+'</select>'+RestAnytime.icon(['.....','#####','.###.','..#..','.....'],15)+'</span>'+
    '<button class="btn xbd-tg" data-t="early" aria-pressed="false" title="'+t('发薪日碰上休息日就提前到前一个工作日')+'">'+t('遇周末提前')+'</button></span></div>'+
   '<div class="xbd-f xbd-fd"><span>'+t('纪念日')+'</span><div class="xbd-dates"></div></div>'+
   '<p class="xbd-err" role="status"></p>'+
   '<button class="btn primary xbd-done">'+t('完成')+'</button>'+
  '</section>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const main=q('.xbd-main'),rows=q('.xbd-rows'),form=q('.xbd-form'),openBtn=q('.xbd-open'),datesEl=q('.xbd-dates'),errEl=q('.xbd-err')
 const blocks=[...q('.xbd-bar').children]

 // ----- 主界面 -----
 let shown={}
 const put=(k,node,v,prop='textContent')=>{if(shown[k]!==v){shown[k]=v;node[prop]=v}}
 function paint(){
  const m=model(c,Date.now())
  const big=m.state==='work'||m.state==='lunch'||m.state==='before'
  put('label',q('.xbd-label'),t(m.state==='before'?'距上班':big?'距下班':'今天'))
  put('date',q('.xbd-date'),dateText(m.t))
  put('big',q('.xbd-big'),big?hms(m.left):t(m.state==='after'?'已下班':'今天休息'))
  main.classList.toggle('xbd-rest',!big)
  const showBar=m.state!=='off'
  q('.xbd-barrow').hidden=!showBar
  if(showBar){
   const n=m.prog*BLOCKS,full=Math.floor(n)
   const key=full+'|'+(m.state==='work'||m.state==='lunch'?m.state:'')
   if(shown.bar!==key){
    shown.bar=key
    blocks.forEach((b,i)=>{b.className=i<full?'on':i===full&&(m.state==='work'||m.state==='lunch')?'cur':''})
   }
   put('pct',q('.xbd-pct'),Math.floor(m.prog*100)+'%')
  }
  let note
  if(m.state==='lunch')note=t('午休中 · {time} 开工',{time:new Date(m.lunchEnd).toTimeString().slice(0,5)})
  else if(m.state==='before')note=t('{start} 上班 · {end} 下班',{start:c.start,end:c.end})
  else if(m.state==='work')note=c.lunch&&mins(c.le)>mins(c.ls)?t('{start} 上班 · 午休 {ls}–{le} · {end} 下班',{start:c.start,ls:c.ls,le:c.le,end:c.end}):t('{start} 上班 · {end} 下班',{start:c.start,end:c.end})
  else if(m.nextWork<0)note=t('没有设置工作日')
  else if(m.nextWork===1)note=t('明天 {time} 上班',{time:c.start})
  else note=t('{day} {time} 上班',{day:wdLong(wday(m.t+m.nextWork)),time:c.start})
  put('note',q('.xbd-note'),note)
  // 下面几行：距周末、距发薪日、纪念日
  const list=[]
  list.push([t('距周末'),m.weekend<0?(isWork(c,m.t)?'—':t('休息中')):dayText(m.weekend),m.weekend>0?dateText(m.t+m.weekend):''])
  if(m.pay>=0)list.push([t('距发薪日'),dayText(m.pay-m.t),dateText(m.pay)])
  for(const x of c.dates){
   const i=dateIdx(x,m.t)
   list.push([x.name||t('纪念日'),dayText(i-m.t),dateText(i)])
  }
  if(shown.rowsN!==list.length){shown.rowsN=list.length;rows.innerHTML='<li><span></span><small></small><b></b></li>'.repeat(list.length)}
  list.forEach(([a,b,d],i)=>{
   const li=rows.children[i]
   if(li.firstChild.textContent!==a)li.firstChild.textContent=a
   if(li.children[1].textContent!==d)li.children[1].textContent=d
   if(li.lastChild.textContent!==b)li.lastChild.textContent=b
   li.classList.toggle('xbd-today',b===dayText(0))
  })
 }

 // ----- 设置 -----
 function err(msg){
  clearTimeout(errTimer)
  errEl.textContent=msg
  if(msg)errTimer=setTimeout(()=>{errEl.textContent=''},3500)
 }
 function fillForm(){
  for(const i of form.querySelectorAll('[data-k]'))i.value=String(c[i.dataset.k])
  for(const b of form.querySelectorAll('[data-t]')){
   b.classList.toggle('on',!!c[b.dataset.t]);b.setAttribute('aria-pressed',String(!!c[b.dataset.t]))
  }
  form.querySelector('[data-k=ls]').parentNode.classList.toggle('xbd-off',!c.lunch)
  for(const b of form.querySelectorAll('[data-day]')){
   const on=c.days.includes(+b.dataset.day)
   b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))
  }
  paintDates()
 }
 function paintDates(){
  datesEl.innerHTML=c.dates.map((x,i)=>
   '<div class="xbd-d" data-i="'+i+'"><input class="xbd-in xbd-name" type="text" maxlength="8" placeholder="'+t('名称，如春节')+'" aria-label="'+t('名称')+'">'+
   '<button class="btn icon-btn xbd-del" aria-label="'+t('删除')+'" title="'+t('删除')+'">×</button>'+
   '<input class="xbd-in xbd-when" type="date" required aria-label="'+t('日期')+'">'+
   '<button class="btn xbd-tg" data-y aria-pressed="false" title="'+t('每年这一天都算（生日、纪念日）')+'">'+t('每年')+'</button></div>').join('')+
   (c.dates.length<MAXD?'<button class="btn xbd-add">'+t('添加')+'</button>':'')
  c.dates.forEach((x,i)=>{
   const row=datesEl.children[i]
   row.querySelector('.xbd-name').value=x.name
   row.querySelector('.xbd-when').value=x.date
   const y=row.querySelector('[data-y]')
   y.classList.toggle('on',x.yearly);y.setAttribute('aria-pressed',String(x.yearly))
  })
 }
 function commit(){save(c);shown={};paint()}
 form.addEventListener('change',e=>{
  const t=e.target
  if(t.dataset.k){
   const k=t.dataset.k,v=t.value
   if(k==='pay'){c.pay=+v;commit();return}
   if(mins(v)<0){t.value=c[k];return}
   const n={...c,[k]:v}
   if(mins(n.end)<=mins(n.start)){err(api.t('下班要晚于上班'));t.value=c[k];return}
   if((k==='ls'||k==='le')&&mins(n.le)<=mins(n.ls)){err(api.t('午休结束要晚于开始'));t.value=c[k];return}
   c[k]=v;err('');commit()
  }else if(t.classList.contains('xbd-when')){
   const i=+t.closest('.xbd-d').dataset.i
   if(isDate(t.value)){c.dates[i].date=t.value;commit()}else t.value=c.dates[i].date
  }
 })
 form.addEventListener('input',e=>{
  const t=e.target
  if(t.classList.contains('xbd-name')){c.dates[+t.closest('.xbd-d').dataset.i].name=t.value.slice(0,8);commit()}
 })
 form.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.dataset.t){c[b.dataset.t]=!c[b.dataset.t];api.sfx('tap')}
  else if(b.dataset.day){
   const d=+b.dataset.day
   c.days=c.days.includes(d)?c.days.filter(x=>x!==d):[...c.days,d].sort()
   api.sfx('tap')
  }
  else if(b.hasAttribute('data-y')){const x=c.dates[+b.closest('.xbd-d').dataset.i];x.yearly=!x.yearly;api.sfx('tap')}
  else if(b.classList.contains('xbd-del')){c.dates.splice(+b.closest('.xbd-d').dataset.i,1);api.sfx('erase')}
  else if(b.classList.contains('xbd-add')){
   if(c.dates.length>=MAXD)return
   const d=new Date(Date.now()+30*864e5)
   c.dates.push({name:'',date:d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()),yearly:false})
   api.sfx('tap');commit();fillForm()
   const ins=datesEl.querySelectorAll('.xbd-name')
   ins[ins.length-1].focus()
   return
  }
  else if(b.classList.contains('xbd-done')){setEditing(false);return}
  else return
  commit();fillForm()
 })
 function setEditing(on){
  editing=on
  form.hidden=!on;rows.hidden=on;openBtn.hidden=on
  if(on){fillForm();form.scrollIntoView({block:'nearest'});form.focus({preventScroll:true})}
  else{err('');openBtn.focus()}
  api.sfx('tap')
 }
 openBtn.onclick=()=>setEditing(true)

 function fit(){
  const W=root.clientWidth
  if(!W)return
  let w=Math.min(480,W-24)
  w-=(W-w)%2
  el.style.setProperty('--w',w+'px')
  // 进度条：20 块，每块整数像素宽
  const bw=Math.max(6,Math.floor((w-36-64-12-4-4-(BLOCKS-1)*2)/BLOCKS))
  el.style.setProperty('--bw',bw+'px')
  el.classList.toggle('xbd-narrow',w<420)
 }
 function start(){
  clearInterval(timer)
  timer=setInterval(paint,250)
  paint()
 }
 window.addEventListener('resize',fit)
 fit();start()
 return{
  // 只有老板键和标签页隐藏时才停（窗口失焦时还看得见，照常走）
  pause(why){if(why!=='blur'){clearInterval(timer);timer=0}else if(!timer)start()},
  resume(){if(!timer)start()},
  unmount(){
   clearInterval(timer);clearTimeout(errTimer)
   window.removeEventListener('resize',fit)
  }
 }
}

RestAnytime.register({
 id:ID,cat:'tool',name:'下班倒计时',desc:'下班、周末、发薪日倒数',
 icon:[
  '................',
  '................',
  '......####......',
  '.....#....#.....',
  '.....#....#.....',
  '.##############.',
  '.#mmmmmmmmmmmm#.',
  '.#mmmmmmmmmmmm#.',
  '.#mmmmmmmmmmmm#.',
  '.######yy######.',
  '.#mmmmmyymmmmm#.',
  '.#mmmmmmmmmmmm#.',
  '.#mmmmmmmmmmmm#.',
  '.#mmmmmmmmmmmm#.',
  '.##############.',
  '................'],
 status(){
  const m=model(load(),Date.now())
  if(m.state==='work')return t('距下班 {t}',{t:hms(m.left)})
  if(m.state==='lunch')return t('午休 · 距下班 {t}',{t:hms(m.left)})
  if(m.state==='before')return t('距上班 {t}',{t:hms(m.left)})
  return t(m.state==='after'?'已下班':'今天休息')
 },
 mount
})
RestAnytime.strings(ID,{
 en:{
  '下班倒计时':'Off-work Countdown','下班、周末、发薪日倒数':'Countdown to quitting time, the weekend and payday',
  '今天':'Today','明天':'Tomorrow','{n} 天':'{n} days','已过 1 天':'1 day ago','已过 {n} 天':'{n} days ago',
  '距上班':'Work starts in','距下班':'Off work in','已下班':'Off work','今天休息':'Day off',
  '午休中 · {time} 开工':'Lunch break · back at {time}','{start} 上班 · {end} 下班':'Start {start} · End {end}',
  '{start} 上班 · 午休 {ls}–{le} · {end} 下班':'Start {start} · Lunch {ls}–{le} · End {end}',
  '没有设置工作日':'No workdays set','明天 {time} 上班':'Work starts tomorrow at {time}','{day} {time} 上班':'Work starts {day} at {time}',
  '距周末':'Weekend','休息中':'Day off','距发薪日':'Payday','纪念日':'Special day',
  '上下班':'Hours','上班时间':'Start time','下班时间':'End time','午休':'Lunch','午休时间不算进工作进度':'Lunch time does not count toward work progress',
  '午休开始':'Lunch starts','午休结束':'Lunch ends','工作日':'Workdays','发薪日':'Payday','不显示':'Off','{n} 号':'Day {n}',
  '遇周末提前':'Early if day off','发薪日碰上休息日就提前到前一个工作日':'If payday falls on a day off, move it to the workday before',
  '名称，如春节':'e.g. New Year','名称':'Name','日期':'Date','每年':'Yearly','每年这一天都算（生日、纪念日）':'Repeat every year (birthdays, anniversaries)',
  '添加':'Add','完成':'Done','下班要晚于上班':'End time must be after start time','午休结束要晚于开始':'Lunch must end after it starts',
  '距下班 {t}':'Off work in {t}','午休 · 距下班 {t}':'Lunch · off work in {t}','距上班 {t}':'Work starts in {t}'
 },
 ja:{
  '下班倒计时':'退勤カウントダウン','下班、周末、发薪日倒数':'退勤・週末・給料日までのカウントダウン',
  '今天':'今日','明天':'明日','{n} 天':'あと {n} 日','已过 1 天':'1 日前','已过 {n} 天':'{n} 日前',
  '距上班':'出勤まで','距下班':'退勤まで','已下班':'退勤しました','今天休息':'今日はお休み',
  '午休中 · {time} 开工':'昼休み中 · {time} 再開','{start} 上班 · {end} 下班':'{start} 出勤 · {end} 退勤',
  '{start} 上班 · 午休 {ls}–{le} · {end} 下班':'{start} 出勤 · 昼休み {ls}–{le} · {end} 退勤',
  '没有设置工作日':'勤務日が設定されていません','明天 {time} 上班':'明日 {time} 出勤','{day} {time} 上班':'{day} {time} 出勤',
  '距周末':'週末まで','休息中':'お休み中','距发薪日':'給料日まで','纪念日':'記念日',
  '上下班':'勤務時間','上班时间':'出勤時刻','下班时间':'退勤時刻','午休':'昼休み','午休时间不算进工作进度':'昼休みは勤務の進み具合に含めません',
  '午休开始':'昼休み開始','午休结束':'昼休み終了','工作日':'勤務日','发薪日':'給料日','不显示':'なし','{n} 号':'{n} 日',
  '遇周末提前':'休日なら前倒し','发薪日碰上休息日就提前到前一个工作日':'給料日が休日なら、直前の勤務日に繰り上げます',
  '名称，如春节':'例：お正月','名称':'名前','日期':'日付','每年':'毎年','每年这一天都算（生日、纪念日）':'毎年くり返します（誕生日・記念日など）',
  '添加':'追加','完成':'完了','下班要晚于上班':'退勤は出勤より後にしてください','午休结束要晚于开始':'昼休みの終了は開始より後にしてください',
  '距下班 {t}':'退勤まで {t}','午休 · 距下班 {t}':'昼休み · 退勤まで {t}','距上班 {t}':'出勤まで {t}'
 }
})
if(typeof module!=='undefined'&&module.exports)module.exports={load,model,nextPay,dateIdx,dayIdx,hms}
})()
