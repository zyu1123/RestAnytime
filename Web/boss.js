// 老板键的伪装页面：表格 / 文档 / 代码 / 邮件。故意不用像素风，看起来像普通办公软件。
// 内容和标题都能在设置里自己填；留空时用当前语言的示例内容。
const RestAnytimeBoss=(()=>{
"use strict"
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
const pick=(lang,o)=>o[lang]??o.zh
const icon=body=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">'+body+'</svg>'
const year=()=>new Date().getFullYear()
const lines=s=>String(s).replace(/\r\n?/g,'\n').split('\n')

// ---------- 表格 ----------
const SHEET={
 menu:{zh:['文件','编辑','视图','插入','格式','数据','帮助'],en:['File','Edit','View','Insert','Format','Data','Help'],ja:['ファイル','編集','表示','挿入','書式','データ','ヘルプ']},
 head:{zh:['序号','部门','费用科目','年度预算','Q1 实际','Q2 实际','Q3 实际','Q4 预测','累计执行','执行率','备注'],
  en:['#','Department','Cost item','Annual budget','Q1 actual','Q2 actual','Q3 actual','Q4 forecast','YTD total','Rate','Notes'],
  ja:['No.','部署','費目','年間予算','Q1 実績','Q2 実績','Q3 実績','Q4 見込','累計','執行率','備考']},
 depts:{zh:['市场部','研发部','销售部','人力资源部','财务部','行政部','客服部','运营部','产品部','法务部'],
  en:['Marketing','R&D','Sales','HR','Finance','Admin','Support','Operations','Product','Legal'],
  ja:['マーケティング部','開発部','営業部','人事部','経理部','総務部','サポート部','運用部','企画部','法務部']},
 items:{zh:['人员薪酬','差旅费','办公用品','软件订阅','培训费','外包服务','设备采购','市场推广'],
  en:['Salaries','Travel','Office supplies','Software','Training','Contractors','Equipment','Promotion'],
  ja:['人件費','旅費交通費','消耗品費','ソフトウェア','研修費','外注費','設備費','広告宣伝費']},
 notes:{zh:['超支，待说明','进度偏慢'],en:['Over budget, explain','Behind plan'],ja:['予算超過・要説明','進捗遅れ']},
 tabs:{zh:['预算执行','部门汇总','科目明细'],en:['Budget','By department','By item'],ja:['予算執行','部署別','費目別']},
 ready:{zh:'就绪',en:'Ready',ja:'準備完了'},
 title:{zh:y=>y+' 年度预算执行跟踪表',en:y=>'FY'+y+' budget tracking',ja:y=>y+'年度 予算執行管理表'}
}
function sheetRows(lang){
 let seed=20
 const rnd=()=>(seed=seed*16807%2147483647)/2147483647
 const money=n=>n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
 const D=pick(lang,SHEET.depts),I=pick(lang,SHEET.items),N=pick(lang,SHEET.notes)
 const rows=[pick(lang,SHEET.head)]
 for(let i=0;i<36;i++){
  const budget=Math.round(rnd()*90+10)*10000,q=[0,0,0,0].map(()=>Math.round(budget*(.17+rnd()*.11)*100)/100)
  const sum=q.reduce((a,b)=>a+b,0),rate=sum/budget
  rows.push([String(i+1),D[i%10],I[(i*3+(i/10|0))%8],money(budget),...q.map(money),money(sum),(rate*100).toFixed(1)+'%',rate>1?N[0]:rate<.78?N[1]:''])
 }
 return rows
}
// 粘贴进来的表格：有 Tab 就按 Tab 分，否则按逗号分（支持引号）
function parseTable(text){
 const out=[]
 for(const line of lines(text)){
  if(!line.trim()){if(out.length)out.push([]);continue}
  if(line.includes('\t')){out.push(line.split('\t'));continue}
  const cells=[];let cur='',q=false
  for(let i=0;i<line.length;i++){
   const c=line[i]
   if(q){if(c==='"'&&line[i+1]==='"'){cur+='"';i++}else if(c==='"')q=false;else cur+=c}
   else if(c==='"')q=true
   else if(c===','||c==='，'){cells.push(cur);cur=''}
   else cur+=c
  }
  cells.push(cur);out.push(cells)
 }
 while(out.length&&!out[out.length-1].length)out.pop()
 return out
}
const colName=i=>{let s='';i++;while(i){const m=(i-1)%26;s=String.fromCharCode(65+m)+s;i=(i-1-m)/26}return s}
function renderSheet(el,lang,data,title){
 const custom=data.trim()?parseTable(data):null
 const rows=custom&&custom.length?custom:sheetRows(lang)
 // 窗口再大也铺满格子：每列至少 84 像素宽，每行 22 像素高
 const width=Math.max(12,Math.ceil(innerWidth/84),...rows.map(r=>r.length+2)),height=Math.max(40,Math.ceil(innerHeight/22),rows.length+20)
 const num=v=>/^[-+]?[\d,]*\.?\d+%?$/.test(String(v).trim())
 let body=''
 for(let r=0;r<height;r++){
  const row=rows[r]||[]
  let tr='<th>'+(r+1)+'</th>'
  for(let c=0;c<width;c++){
   const v=row[c]??'',cls=[num(v)&&r>0?'n':'',!custom&&r===6&&c===8?'cur':'',!custom&&r>0&&c===9&&parseFloat(v)>100?'over':''].filter(Boolean).join(' ')
   tr+='<td'+(cls?' class="'+cls+'"':'')+'>'+esc(v)+'</td>'
  }
  body+='<tr'+(r===0?' class="h"':'')+'>'+tr+'</tr>'
 }
 const ref=custom?'A1':'I7',val=custom?(rows[0]&&rows[0][0])||'':'=SUM(E7:H7)'
 el.className='bs-sheet'
 el.innerHTML=
  '<div class="bs-menu"><b>'+esc(title)+'</b>'+pick(lang,SHEET.menu).map(m=>'<span>'+m+'</span>').join('')+'</div>'+
  '<div class="bs-fx"><span>'+ref+'</span><span>fx</span><span>'+esc(val)+'</span></div>'+
  '<div class="bs-grid"><table><thead><tr><th></th>'+Array.from({length:width},(_,i)=>'<th>'+colName(i)+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></div>'+
  '<div class="bs-status"><span>'+pick(lang,SHEET.tabs).map(x=>'<span>'+esc(x)+'</span>').join('')+'</span><span>'+pick(lang,SHEET.ready)+'</span></div>'
}

// ---------- 文档 ----------
const DOC={
 sample:{
  zh:'项目周报（第 51 周）\n## 本周进展\n- 完成订单模块接口联调，测试通过率 96%\n- 修复线上问题 7 个，其中 2 个为高优先级\n- 与设计组确认新版结算页的交互稿\n## 风险与问题\n支付渠道切换的回归测试还有 3 个用例没有覆盖，预计下周二前补齐。\n第三方物流接口偶发超时，已联系对方排查，目前用重试机制兜底。\n## 下周计划\n- 结算页改版开发，预计周四提测\n- 整理第四季度复盘材料\n- 配合财务完成年度预算核对',
  en:'Weekly project report (week 51)\n## Progress this week\n- Finished integration testing of the order module API; 96% of tests pass\n- Fixed 7 production issues, 2 of them high priority\n- Agreed the new checkout flow with the design team\n## Risks and issues\nRegression tests for the payment provider switch still miss 3 cases; we expect to cover them by Tuesday.\nThe third-party shipping API times out now and then. The vendor is investigating; retries cover it for now.\n## Next week\n- Build the checkout redesign, ready for QA on Thursday\n- Prepare the Q4 review deck\n- Help Finance reconcile the annual budget',
  ja:'プロジェクト週報（第51週）\n## 今週の進捗\n- 注文モジュールの API 結合テストが完了（合格率 96%）\n- 本番障害 7 件を修正（うち優先度高 2 件）\n- 新しい決済画面の操作フローをデザインチームと確認\n## リスクと課題\n決済手段切り替えの回帰テストで未対応のケースが 3 件あります。来週火曜までに対応予定です。\n外部の配送 API でときどきタイムアウトが発生しています。先方に調査を依頼し、当面はリトライで対応しています。\n## 来週の予定\n- 決済画面リニューアルの開発（木曜に QA 提出予定）\n- 第4四半期の振り返り資料の作成\n- 経理部と年間予算の突き合わせ'
 },
 menu:{zh:['文件','编辑','视图','插入','格式','工具','帮助'],en:['File','Edit','View','Insert','Format','Tools','Help'],ja:['ファイル','編集','表示','挿入','書式','ツール','ヘルプ']},
 style:{zh:'正文',en:'Normal text',ja:'標準'},
 status:{zh:(n)=>'第 1 页，共 1 页　'+n+' 字',en:(n)=>'Page 1 of 1　'+n+' words',ja:(n)=>'1 / 1 ページ　'+n+' 文字'}
}
function renderDoc(el,lang,data,title){
 const src=data.trim()?data:pick(lang,DOC.sample)
 const ls=lines(src)
 let html='<h1>'+esc(ls[0]||'')+'</h1>',list=false
 for(const raw of ls.slice(1)){
  const l=raw.trim()
  if(/^[-*•]\s+/.test(l)){if(!list){html+='<ul>';list=true}html+='<li>'+esc(l.replace(/^[-*•]\s+/,''))+'</li>';continue}
  if(list){html+='</ul>';list=false}
  if(!l)continue
  html+=/^#{2,}\s*/.test(l)?'<h2>'+esc(l.replace(/^#+\s*/,''))+'</h2>':'<p>'+esc(l)+'</p>'
 }
 if(list)html+='</ul>'
 const count=lang==='en'?src.split(/\s+/).filter(Boolean).length:src.replace(/\s/g,'').length
 el.className='bs-doc'
 el.innerHTML=
  '<div class="bs-menu"><b>'+esc(title)+'</b>'+pick(lang,DOC.menu).map(m=>'<span>'+m+'</span>').join('')+'</div>'+
  '<div class="bs-tools"><span class="bs-drop">'+pick(lang,DOC.style)+'</span><span class="bs-drop">11</span><b>B</b><i>I</i><u>U</u><span class="bs-sep"></span><span>≡</span><span>☰</span></div>'+
  '<div class="bs-paper"><article>'+html+'</article></div>'+
  '<div class="bs-status"><span>'+pick(lang,DOC.status)(count.toLocaleString())+'</span><span>100%</span></div>'
}

// ---------- 代码 ----------
const CODE={
 comment:{
  zh:['// 按部门汇总本季度的订单金额','// 找出环比下降超过阈值的部门'],
  en:["// Sum this quarter's order amounts by department",'// Find departments whose total fell by more than the threshold'],
  ja:['// 今四半期の注文金額を部署ごとに集計','// 前期比で閾値以上減った部署を探す']
 },
 currency:{zh:'CNY',en:'USD',ja:'JPY'},
 body:(c,cur)=>[
  "import { fetchOrders, groupBy } from '../lib/orders.js'",
  "import { formatCurrency } from '../lib/format.js'",
  '',
  c[0],
  'export async function quarterlySummary(quarter, options = {}) {',
  "  const { currency = '"+cur+"', includeRefunds = false } = options",
  "  const orders = await fetchOrders({ quarter, status: 'settled' })",
  '  const rows = includeRefunds ? orders : orders.filter(o => !o.refunded)',
  '',
  '  const byDept = groupBy(rows, o => o.department)',
  '  return Object.entries(byDept)',
  '    .map(([dept, list]) => {',
  '      const total = list.reduce((sum, o) => sum + o.amount, 0)',
  '      return { dept, count: list.length, total, label: formatCurrency(total, currency) }',
  '    })',
  '    .sort((a, b) => b.total - a.total)',
  '}',
  '',
  c[1],
  'export function findDeclines(current, previous, threshold = 0.1) {',
  '  const prev = new Map(previous.map(r => [r.dept, r.total]))',
  '  return current.filter(r => {',
  '    const before = prev.get(r.dept)',
  '    return before > 0 && (before - r.total) / before > threshold',
  '  })',
  '}',
  ''
 ].join('\n')
}
const KW=/^(import|from|export|default|async|await|function|const|let|var|return|if|else|for|while|of|in|new|class|extends|def|self|try|catch|finally|throw|true|false|null|undefined|None|True|False|this|public|private|static|void|int|string|struct|package|func|fn|pub|use|lambda|yield|switch|case|break|continue)$/
function highlight(line){
 const re=/(^\s*(?:\/\/|#|--).*$|\/\/.*$)|('(?:[^'\\]|\\.)*'?|"(?:[^"\\]|\\.)*"?|`(?:[^`\\]|\\.)*`?)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_$][\w$]*)/g
 let out='',last=0,m
 while((m=re.exec(line))){
  out+=esc(line.slice(last,m.index))
  if(m[1])out+='<span class="c">'+esc(m[1])+'</span>'
  else if(m[2])out+='<span class="s">'+esc(m[2])+'</span>'
  else if(m[3])out+='<span class="n">'+m[3]+'</span>'
  else out+=KW.test(m[4])?'<span class="k">'+m[4]+'</span>':line[re.lastIndex]==='('?'<span class="f">'+esc(m[4])+'</span>':esc(m[4])
  last=re.lastIndex
 }
 return out+esc(line.slice(last))
}
function renderCode(el,lang,data,title){
 const src=data.trim()?data:CODE.body(pick(lang,CODE.comment),pick(lang,CODE.currency))
 const ls=lines(src)
 const file=(title.split(/\s+[—-]\s+/)[0]||'summary.js').trim()
 const ext=(file.match(/\.(\w+)$/)||[])[1]||'js'
 const langName={js:'JavaScript',ts:'TypeScript',py:'Python',java:'Java',go:'Go',rs:'Rust',c:'C',cpp:'C++',cs:'C#',rb:'Ruby',php:'PHP',sql:'SQL',json:'JSON',html:'HTML',css:'CSS',sh:'Shell',md:'Markdown'}[ext]||'Plain Text'
 const tree=['▾ reports','   '+file,'   export.js','▸ lib','▸ tests','  package.json','  README.md']
 el.className='bs-code'
 el.innerHTML=
  '<div class="bs-side"><div class="bs-head">EXPLORER</div>'+tree.map((x,i)=>'<div'+(i===1?' class="on"':'')+'>'+esc(x)+'</div>').join('')+'</div>'+
  '<div class="bs-main"><div class="bs-tabs"><span class="on">'+esc(file)+'</span><span>export.js</span></div>'+
  '<div class="bs-src"><pre class="bs-ln">'+ls.map((_,i)=>i+1).join('\n')+'</pre><pre class="bs-txt">'+ls.map(highlight).join('\n')+'</pre></div>'+
  '<div class="bs-status"><span>⎇ main</span><span>Ln 6, Col 3　UTF-8　'+langName+'</span></div></div>'
}

// ---------- 邮件 ----------
const MAIL={
 sample:{
  zh:'王经理 | 回复：第四季度预算调整 | 预算表我看过了，市场部的差旅费还需要再压一压，明天上午开会前请把修改版发我。\n人力资源部 | 年终考核时间安排 | 各位同事，年终考核将于下周一开始，请在系统中完成自评，截止时间为周五 18:00。\n李娜 | 会议纪要：结算页改版评审 | 附件是今天评审会的纪要，主要结论有三点：一是保留原有入口，二是简化发票填写，三是下周再评一次。\n财务部 | 报销单待补充材料 | 您提交的报销单（编号 2026-1187）缺少发票扫描件，请在本周内补充。\n系统通知 | 每周数据报表已生成 | 本周数据报表已生成，可以查看访问量与转化率的变化。\n陈磊 | 接口文档更新 | 订单查询接口新增了两个字段，文档已经同步更新，麻烦前端同学留意一下。\n行政部 | 关于元旦假期安排的通知 | 元旦假期为 1 月 1 日至 1 月 3 日，请各部门提前做好工作安排。\n张伟 | 周五团建报名 | 周五下午的团建活动还剩 6 个名额，想参加的同事请在表格里登记。',
  en:"Michael Chen | Re: Q4 budget changes | I've gone through the budget sheet. Marketing travel still needs trimming; please send me the revised version before tomorrow's meeting.\nHR Team | Year-end review schedule | Hi all, year-end reviews start next Monday. Please complete your self-assessment in the system by Friday 6 pm.\nSarah Miller | Notes: checkout redesign review | Attached are the notes from today's review. Three takeaways: keep the existing entry points, simplify the invoice form, and review again next week.\nFinance | Expense claim needs receipts | Your expense claim (#2026-1187) is missing scanned receipts. Please add them this week.\nReports | Your weekly report is ready | This week's report is ready, with the latest traffic and conversion trends.\nDavid Park | API docs updated | Two new fields were added to the order lookup API and the docs are up to date. Front-end folks, please take note.\nOffice Admin | Holiday schedule | The office will be closed from Dec 25 to Jan 1. Please plan your handovers in advance.\nEmma Wilson | Friday team outing | Six spots left for Friday afternoon's team outing. Add your name to the sheet if you'd like to join.",
  ja:'佐藤部長 | Re: 第4四半期の予算修正 | 予算表を確認しました。マーケティング部の旅費はもう少し圧縮が必要です。明日の会議前に修正版を送ってください。\n人事部 | 年末評価のスケジュール | 皆さま、年末評価は来週月曜から始まります。金曜 18:00 までにシステムで自己評価を入力してください。\n鈴木 | 議事録：決済画面リニューアルのレビュー | 本日のレビューの議事録を添付します。結論は、既存の導線を残す、請求書の入力を簡単にする、来週もう一度レビューする、の3点です。\n経理部 | 経費精算の書類不足 | ご提出の経費精算（No. 2026-1187）に領収書の画像が添付されていません。今週中に追加してください。\nシステム通知 | 週次レポートが作成されました | 今週のレポートが作成されました。アクセス数とコンバージョン率の推移をご確認いただけます。\n田中 | API ドキュメント更新 | 注文検索 API に項目を 2 つ追加し、ドキュメントも更新しました。フロントエンドの方はご確認ください。\n総務部 | 年末年始休業のお知らせ | 12月29日から1月3日まで休業となります。各部署で業務の調整をお願いします。\n高橋 | 金曜日の懇親会 | 金曜午後の懇親会は残り6名です。参加希望の方は表に記入してください。'
 },
 folders:{zh:['收件箱','星标邮件','已发送','草稿箱','归档'],en:['Inbox','Starred','Sent','Drafts','Archive'],ja:['受信トレイ','スター付き','送信済み','下書き','アーカイブ']},
 ui:{zh:['写邮件','搜索邮件','回复','转发','归档','昨天','发件人：','谢谢！'],en:['Compose','Search mail','Reply','Forward','Archive','Yesterday','From: ','Thanks,'],ja:['作成','メールを検索','返信','転送','アーカイブ','昨日','差出人：','よろしくお願いします。']},
 title:{zh:'收件箱 ({n})',en:'Inbox ({n})',ja:'受信トレイ ({n})'}
}
function mails(lang,data){
 const src=data.trim()?data:pick(lang,MAIL.sample)
 return lines(src).filter(l=>l.trim()).map(l=>{const [from='',subject='',body='']=l.split('|').map(x=>x.trim());return{from,subject,body}})
}
function renderMail(el,lang,data,title){
 const list=mails(lang,data),U=pick(lang,MAIL.ui),now=new Date()
 const time=i=>{
  if(i<4){const d=new Date(now-((i*47+12)*60000));return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')}
  if(i<6)return U[5]
  const d=new Date(now-(i-4)*86400000*1.5)
  return lang==='en'?d.toLocaleDateString('en-US',{month:'short',day:'numeric'}):(d.getMonth()+1)+(lang==='ja'?'月':'月')+d.getDate()+'日'
 }
 const first=list[0]||{from:'',subject:'',body:''}
 el.className='bs-mail'
 el.innerHTML=
  '<div class="bs-top"><b>✉</b><span class="bs-search">'+esc(U[1])+'</span></div>'+
  '<div class="bs-body"><div class="bs-folders"><span class="bs-compose">'+esc(U[0])+'</span>'+
   pick(lang,MAIL.folders).map((f,i)=>'<div'+(i===0?' class="on"':'')+'>'+esc(f)+(i===0?'<em>'+Math.min(3,list.length)+'</em>':'')+'</div>').join('')+'</div>'+
  '<div class="bs-list">'+list.map((m,i)=>'<div class="'+(i===0?'on ':'')+(i<3?'unread':'')+'"><b>'+esc(m.from)+'</b><time>'+time(i)+'</time><span>'+esc(m.subject)+'</span><small>'+esc(m.body)+'</small></div>').join('')+'</div>'+
  '<div class="bs-read"><h2>'+esc(first.subject)+'</h2><p class="bs-from">'+esc(U[6]+first.from)+'　'+time(0)+'</p><p>'+esc(first.body)+'</p><p>'+esc(U[7])+'</p><p>'+esc(first.from)+'</p>'+
   '<div class="bs-acts"><span>'+esc(U[2])+'</span><span>'+esc(U[3])+'</span><span>'+esc(U[4])+'</span></div></div></div>'
}

// ---------- 模板表 ----------
const TEMPLATES=[
 {id:'sheet',label:'表格',format:'每行是一行数据，用逗号或 Tab 分隔，可以直接从表格软件里复制粘贴；第一行是表头。',
  favicon:icon('<rect x="1" y="1" width="14" height="14" fill="#1e7b45"/><path d="M3 4h10v9H3z" fill="#fff"/><path d="M3 7h10M3 10h10M7 4v9M10 4v9" stroke="#1e7b45"/>'),
  title:(lang)=>pick(lang,SHEET.title)(year()),
  sample:lang=>sheetRows(lang).slice(0,4).map(r=>r.slice(0,5).join(', ')).join('\n'),
  render:renderSheet},
 {id:'doc',label:'文档',format:'第一行是标题；以“## ”开头的是小标题，以“- ”开头的是列表，其余每行一段。',
  favicon:icon('<path d="M3 1h7l3 3v11H3z" fill="#2b5fb4"/><path d="M5 7h6M5 9h6M5 11h4" stroke="#fff"/>'),
  title:(lang,data)=>(lines(data.trim()?data:pick(lang,DOC.sample))[0]||'').trim(),
  sample:lang=>pick(lang,DOC.sample),
  render:renderDoc},
 {id:'code',label:'代码',format:'粘贴任意代码，会带行号和简单的语法着色显示；标题里写文件名。',
  favicon:icon('<rect x="1" y="1" width="14" height="14" fill="#1f2430"/><path d="M6 5 3.5 8 6 11M10 5l2.5 3-2.5 3" stroke="#7fb4ff" fill="none" stroke-width="1.4"/>'),
  title:()=>'summary.js — reports',
  sample:lang=>CODE.body(pick(lang,CODE.comment),pick(lang,CODE.currency)),
  render:renderCode},
 {id:'mail',label:'邮件',format:'每行一封邮件：发件人 | 主题 | 正文。',
  favicon:icon('<rect x="1" y="3" width="14" height="10" fill="#c93b2f"/><path d="M1 3l7 6 7-6" stroke="#fff" fill="none" stroke-width="1.3"/>'),
  title:(lang,data)=>pick(lang,MAIL.title).replace('{n}',Math.min(3,mails(lang,data).length)),
  sample:lang=>pick(lang,MAIL.sample),
  render:renderMail}
]
const get=id=>TEMPLATES.find(x=>x.id===id)||TEMPLATES[0]
function render(el,id,lang,data,customTitle){
 const T=get(id),title=customTitle||T.title(lang,data||'')
 el.replaceChildren()
 const page=document.createElement('div')
 el.append(page)
 T.render(page,lang,data||'',title)
 return{title,favicon:T.favicon}
}

RestAnytime.strings('core',{
 en:{'表格':'Spreadsheet','文档':'Document','代码':'Code','邮件':'Mail',
  '每行是一行数据，用逗号或 Tab 分隔，可以直接从表格软件里复制粘贴；第一行是表头。':'One row per line, cells separated by commas or tabs, so you can paste straight from a spreadsheet. The first line is the header.',
  '第一行是标题；以“## ”开头的是小标题，以“- ”开头的是列表，其余每行一段。':'The first line is the title. Lines starting with "## " are headings, lines starting with "- " are bullet points, and every other line is a paragraph.',
  '粘贴任意代码，会带行号和简单的语法着色显示；标题里写文件名。':'Paste any code; it is shown with line numbers and simple highlighting. Put the file name in the title.',
  '每行一封邮件：发件人 | 主题 | 正文。':'One email per line: sender | subject | text.'},
 ja:{'表格':'表計算','文档':'文書','代码':'コード','邮件':'メール',
  '每行是一行数据，用逗号或 Tab 分隔，可以直接从表格软件里复制粘贴；第一行是表头。':'1行が表の1行です。カンマかタブで区切るので、表計算ソフトからそのまま貼り付けられます。1行目は見出しになります。',
  '第一行是标题；以“## ”开头的是小标题，以“- ”开头的是列表，其余每行一段。':'1行目がタイトルです。「## 」で始まる行は見出し、「- 」で始まる行は箇条書き、それ以外は1行が1段落になります。',
  '粘贴任意代码，会带行号和简单的语法着色显示；标题里写文件名。':'好きなコードを貼り付けると、行番号と簡単な色分けで表示します。タイトルにはファイル名を書いてください。',
  '每行一封邮件：发件人 | 主题 | 正文。':'1行が1通のメールです：差出人 | 件名 | 本文'}
})
return{templates:TEMPLATES.map(({id,label,format})=>({id,label,format})),get,render}
})()
