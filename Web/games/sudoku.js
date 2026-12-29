// 数独界面。出题逻辑在 sudoku-gen.js。
;(()=>{
"use strict"
const DIFFS=[['easy','简单'],['medium','中等'],['hard','困难']]
const NAME=Object.fromEntries(DIFFS)
const PEERS=SudokuGen.PEERS
const t=(s,v)=>RestAnytime.t(s,v,'sudoku')
const fmt=ms=>{
 const s=Math.floor(ms/1000)
 return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')
}
const load=()=>{
 const d=RestAnytime.store.get('sudoku',null)
 return d&&typeof d==='object'?d:{}
}
const valid=g=>!!g&&[g.puzzle,g.solution,g.cells].every(s=>typeof s==='string'&&/^[0-9]{81}$/.test(s))
 &&Array.isArray(g.notes)&&g.notes.length===81

function mount(root,api){
 const t=api.t
 const data=load()
 data.games=data.games&&typeof data.games==='object'?data.games:{}
 data.best=data.best&&typeof data.best==='object'?data.best:{}
 let diff=NAME[data.diff]?data.diff:'easy'
 let game,vals=[],sel=-1,noteMode=false,paused=document.hidden,lastTick=performance.now()
 let confirming=false,confirmTimer=0,newBest=false

 const el=document.createElement('div')
 el.className='sd'
 el.innerHTML=
  '<div class="sd-top"><div class="seg" role="tablist" aria-label="'+t('难度')+'">'+
   DIFFS.map(([k,n])=>'<button role="tab" data-diff="'+k+'">'+t(n)+'</button>').join('')+
  '</div><span class="sd-clock" aria-label="'+t('用时')+'">00:00</span></div>'+
  '<div class="sd-boardwrap"><div class="sd-board" role="grid" aria-label="'+t('数独棋盘')+'"></div>'+
   '<div class="sd-win" hidden><div><strong>'+t('完成！')+'</strong><b class="sd-wintime"></b><p class="sd-winnote"></p><button class="btn primary sd-again">'+t('再来一局')+'</button></div></div></div>'+
  '<div class="sd-side">'+
   '<div class="sd-pad">'+[1,2,3,4,5,6,7,8,9].map(d=>'<button class="sd-key" data-d="'+d+'" aria-label="'+t('填入 {d}',{d})+'"><b>'+d+'</b><i></i></button>').join('')+'</div>'+
   '<div class="sd-tools">'+
    '<button class="btn" data-act="undo" title="'+t('撤销（Z）')+'">'+t('撤销')+'</button>'+
    '<button class="btn" data-act="erase" title="'+t('擦除（退格键）')+'">'+t('擦除')+'</button>'+
    '<button class="btn" data-act="note" title="'+t('笔记模式（N）')+'" aria-pressed="false">'+t('笔记')+'</button>'+
    '<button class="btn" data-act="hint" title="'+t('填出一格正确答案')+'">'+t('提示')+'</button>'+
   '</div>'+
   '<button class="btn sd-new">'+t('新的一局')+'</button>'+
   '<p class="sd-help">'+t('方向键移动 · 数字键填写')+'<br>'+t('N 笔记 · Z 撤销 · 退格擦除')+'</p>'+
  '</div>'
 root.append(el)
 const q=s=>el.querySelector(s)
 const board=q('.sd-board'),clock=q('.sd-clock'),newBtn=q('.sd-new')
 const cells=[],keys=[]
 const boxes=Array.from({length:9},()=>{
  const b=document.createElement('div')
  b.className='sd-box';board.append(b)
  return b
 })
 for(let i=0;i<81;i++){
  const c=document.createElement('button')
  c.className='sd-cell';c.dataset.i=i;c.tabIndex=-1
  boxes[((i/27|0)*3)+((i%9)/3|0)].append(c)
  cells.push(c)
 }
 for(const k of el.querySelectorAll('.sd-key'))keys[+k.dataset.d]=k

 const given=i=>game.puzzle[i]!=='0'
 const started=()=>game.cells!==game.puzzle||game.notes.some(Boolean)
 function fresh(){
  const m=SudokuGen.generate(diff)
  return{puzzle:m.puzzle.join(''),solution:m.solution.join(''),cells:m.puzzle.join(''),notes:new Array(81).fill(0),elapsed:0,hints:0,done:false,undo:[]}
 }
 function save(){
  data.diff=diff
  api.store.set('sudoku',data)
 }
 function open(d){
  tick()
  diff=d
  if(!valid(data.games[d]))data.games[d]=fresh()
  game=data.games[d]
  if(!Array.isArray(game.undo))game.undo=[]
  game.elapsed=+game.elapsed||0;game.hints=+game.hints||0
  vals=[...game.cells].map(Number)
  sel=-1;noteMode=false;newBest=false
  cancelConfirm();save();paint()
 }

 // ----- 操作 -----
 function snapshot(){
  game.undo.push({c:vals.join(''),n:game.notes.slice()})
  if(game.undo.length>80)game.undo.shift()
 }
 function put(i,d){
  vals[i]=d;game.notes[i]=0
  for(const p of PEERS[i])game.notes[p]&=~(1<<d)
 }
 function input(d){
  if(sel<0||game.done||given(sel))return
  const i=sel
  if(noteMode){
   if(vals[i])return
   snapshot();game.notes[i]^=1<<d;api.sfx('note')
  }else{
   snapshot()
   if(vals[i]===d){vals[i]=0;api.sfx('erase')}
   else{put(i,d);api.sfx(PEERS[i].some(p=>vals[p]===d)?'bad':'tap')}
  }
  commit()
 }
 function erase(){
  if(sel<0||game.done||given(sel)||(!vals[sel]&&!game.notes[sel]))return
  snapshot();vals[sel]=0;game.notes[sel]=0;api.sfx('erase');commit()
 }
 function undo(){
  if(game.done||!game.undo.length)return
  const s=game.undo.pop()
  vals=[...s.c].map(Number);game.notes=s.n.slice()
  api.sfx('erase');commit()
 }
 function hint(){
  if(game.done)return
  let i=sel
  if(i<0||given(i)||vals[i]===+game.solution[i]){
   const wrong=[]
   for(let k=0;k<81;k++)if(vals[k]!==+game.solution[k])wrong.push(k)
   if(!wrong.length)return
   i=wrong[Math.random()*wrong.length|0]
  }
  snapshot();put(i,+game.solution[i]);game.hints++;sel=i
  api.sfx('note');commit()
 }
 function commit(){
  game.cells=vals.join('')
  if(game.cells===game.solution){
   tick();game.done=true;game.undo=[]
   if(!game.hints&&(!data.best[diff]||game.elapsed<data.best[diff])){data.best[diff]=game.elapsed;newBest=true}
   api.sfx('win')
  }
  save();paint()
 }
 function newGame(){
  data.games[diff]=null
  open(diff);api.sfx('open')
 }
 function cancelConfirm(){
  clearTimeout(confirmTimer);confirming=false
  newBtn.textContent=t('新的一局');newBtn.classList.remove('warn')
 }

 // ----- 绘制 -----
 function paint(){
  const selVal=sel>=0?vals[sel]:0,peers=sel>=0?new Set(PEERS[sel]):null,count=new Array(10).fill(0)
  for(let i=0;i<81;i++){
   const c=cells[i],v=vals[i]
   let cls='sd-cell'
   if(given(i))cls+=' given'
   if(i===sel)cls+=' sel'
   else if(selVal&&v===selVal)cls+=' same'
   else if(peers&&peers.has(i))cls+=' peer'
   if(v){
    count[v]++
    if(PEERS[i].some(p=>vals[p]===v))cls+=' bad'
   }
   c.className=cls
   if(v)c.textContent=v
   else if(game.notes[i]){
    let h='<span class="sd-notes">'
    for(let d=1;d<=9;d++)h+='<i'+(selVal===d&&game.notes[i]>>d&1?' class="hit"':'')+'>'+(game.notes[i]>>d&1?d:'')+'</i>'
    c.innerHTML=h+'</span>'
   }else c.textContent=''
   c.setAttribute('aria-label',v?t('第 {r} 行第 {c} 列，{v}',{r:(i/9|0)+1,c:i%9+1,v}):t('第 {r} 行第 {c} 列，空',{r:(i/9|0)+1,c:i%9+1}))
  }
  for(let d=1;d<=9;d++){
   const left=9-count[d]
   keys[d].classList.toggle('full',left<=0)
   keys[d].classList.toggle('cur',selVal===d)
   keys[d].querySelector('i').textContent=left>0?left:''
  }
  for(const b of el.querySelectorAll('.seg button'))b.setAttribute('aria-selected',String(b.dataset.diff===diff))
  const noteBtn=q('[data-act=note]')
  noteBtn.classList.toggle('on',noteMode);noteBtn.setAttribute('aria-pressed',String(noteMode))
  q('[data-act=undo]').disabled=game.done||!game.undo.length
  q('[data-act=hint]').disabled=game.done
  q('.sd-win').hidden=!game.done
  if(game.done){
   q('.sd-wintime').textContent=fmt(game.elapsed)
   const best=data.best[diff]
   q('.sd-winnote').textContent=t(NAME[diff])+' · '+(game.hints?(game.hints===1?t('用了 1 次提示，不计入最佳'):t('用了 {n} 次提示，不计入最佳',{n:game.hints})):newBest?t('新的最佳成绩！'):best?t('最佳 {t}',{t:fmt(best)}):'')
  }
  clock.textContent=fmt(game.elapsed)
 }
 function fit(){
  const W=root.clientWidth,H=root.clientHeight
  if(!W||!H)return
  const wide=W>=680&&H>=400
  let c=wide?Math.min((W-24-28-212-18)/9,(H-40-48-18)/9):Math.min((W-24-18)/9,(H-40-48-190-18)/9)
  c=Math.max(wide?32:28,Math.min(56,Math.floor(c)))
  el.style.setProperty('--c',c+'px')
  el.classList.toggle('wide',wide)
  el.classList.toggle('big',c>=46)
 }

 // ----- 计时：暂停时不走 -----
 function tick(){
  const now=performance.now()
  if(game&&!paused&&!game.done){
   game.elapsed+=now-lastTick
   const t=fmt(game.elapsed)
   if(clock.textContent!==t)clock.textContent=t
  }
  lastTick=now
 }
 let beats=0
 const timer=setInterval(()=>{tick();if(++beats%20===0&&!paused&&!game.done)save()},250)

 // ----- 事件 -----
 board.addEventListener('click',e=>{
  const c=e.target.closest('.sd-cell')
  if(!c)return
  sel=+c.dataset.i;paint()
 })
 q('.sd-pad').addEventListener('click',e=>{
  const k=e.target.closest('.sd-key')
  if(k)input(+k.dataset.d)
 })
 q('.sd-tools').addEventListener('click',e=>{
  const b=e.target.closest('[data-act]')
  if(!b)return
  const act=b.dataset.act
  if(act==='undo')undo()
  else if(act==='erase')erase()
  else if(act==='hint')hint()
  else{noteMode=!noteMode;api.sfx('note');paint()}
 })
 q('.seg').addEventListener('click',e=>{
  const b=e.target.closest('[data-diff]')
  if(b&&b.dataset.diff!==diff){open(b.dataset.diff);api.sfx('tap')}
 })
 newBtn.onclick=()=>{
  if(game.done||!started()||confirming){newGame();return}
  confirming=true;newBtn.textContent=t('放弃这局？');newBtn.classList.add('warn')
  confirmTimer=setTimeout(cancelConfirm,3000)
 }
 q('.sd-again').onclick=newGame
 function onKey(e){
  const k=e.key
  if(e.metaKey||e.ctrlKey){
   if(k==='z'||k==='Z'){e.preventDefault();undo()}
   return
  }
  if(e.altKey)return
  if(k>='1'&&k<='9'&&k.length===1){input(+k);e.preventDefault()}
  else if(k==='0'||k==='Backspace'||k==='Delete'){erase();e.preventDefault()}
  else if(k.startsWith('Arrow')){
   e.preventDefault()
   if(sel<0)sel=40
   else{
    let r=sel/9|0,c=sel%9
    if(k==='ArrowUp')r=Math.max(0,r-1)
    if(k==='ArrowDown')r=Math.min(8,r+1)
    if(k==='ArrowLeft')c=Math.max(0,c-1)
    if(k==='ArrowRight')c=Math.min(8,c+1)
    sel=r*9+c
   }
   paint()
  }
  else if(k==='n'||k==='N'){noteMode=!noteMode;paint()}
  else if(k==='z'||k==='Z')undo()
 }
 document.addEventListener('keydown',onKey)
 window.addEventListener('resize',fit)

 open(diff);fit()
 return{
  pause(){tick();paused=true;save()},
  resume(){lastTick=performance.now();paused=false},
  unmount(){
   tick();save()
   clearInterval(timer);clearTimeout(confirmTimer)
   document.removeEventListener('keydown',onKey)
   window.removeEventListener('resize',fit)
  }
 }
}

RestAnytime.register({
 id:'sudoku',name:'数独',desc:'三种难度，每局都是新题',
 // 怎么玩：每条依次是中文、英文、日文
 rules:[
  ['把 1 到 9 填进空格，让每一行、每一列、每个 3×3 的小九宫里，这九个数字都各出现一次。','Fill the empty cells with 1–9 so that every row, every column and every 3×3 box contains each digit exactly once.','空いているマスに 1〜9 を入れ、どの行・どの列・どの 3×3 のブロックにも同じ数字が 1 つずつ入るようにします。'],
  ['每道题只有一个答案，可以一步步推出来，不用猜。难度分简单、中等、困难，一开始给出的数字依次减少。','Each puzzle has one solution and can be solved by logic alone. Three levels — Easy, Medium, Hard — with fewer starting digits each time.','答えは 1 通りだけで、当てずっぽうなしで解けます。難しさは かんたん・ふつう・むずかしい の 3 段階で、最初にある数字が減っていきます。'],
  ['同一行、列或宫里出现重复的数字会标红。没有重复、但其实填错了的数字不会提醒。','Digits repeated in a row, column or box turn red. A wrong digit that clashes with nothing is not flagged.','同じ行・列・ブロックで重なった数字は赤くなります。重なっていない間違いは教えてくれません。'],
  ['打开「笔记」时，填进去的是小号的候选数字；填上正式的数字后，旁边相关的候选数字会自动擦掉。','With Notes on, digits go in as small candidates. Placing a real digit clears the matching candidates around it.','「メモ」をオンにすると、小さな候補の数字として入ります。本番の数字を入れると、まわりの同じ候補は自動で消えます。'],
  ['「提示」会直接填对一格，但用过提示的这一局不计入最佳成绩。','Hint fills one cell correctly, but a game that used a hint does not count for the best time.','「ヒント」は 1 マスを正しく埋めますが、使った回はベストタイムに記録されません。'],
  ['操作：点格子，再点下面的数字；方向键移动，数字键填写，退格擦除，N 开关笔记，Z 撤销。','Controls: click a cell, then a digit below. Arrow keys move, digit keys fill, Backspace erases, N toggles Notes, Z undoes.','操作：マスを選んで下の数字をクリック。矢印キーで移動、数字キーで入力、Backspace で消去、N でメモ切り替え、Z で元に戻す。']
 ],
 icon:[
  '################',
  '#wwww#wwww#wwww#',
  '#wrrw#wwww#wbbw#',
  '#wrrw#wwww#wbbw#',
  '#wwww#wwww#wwww#',
  '################',
  '#wwww#wwww#wwww#',
  '#wwww#wyyw#wwww#',
  '#wwww#wyyw#wwww#',
  '#wwww#wwww#wwww#',
  '################',
  '#wwww#wwww#wwww#',
  '#wggw#wwww#wrrw#',
  '#wggw#wwww#wrrw#',
  '#wwww#wwww#wwww#',
  '################'],
 status(){
  const d=load(),g=d.games&&d.games[d.diff]
  if(valid(g)&&!g.done&&g.cells!==g.puzzle)return t('进行中')+' · '+t(NAME[d.diff])+' '+fmt(+g.elapsed||0)
  const best=DIFFS.filter(([k])=>d.best&&d.best[k]).map(([k,n])=>t(n)+' '+fmt(d.best[k]))
  return best.length?t('最佳 {t}',{t:best.join(' / ')}):''
 },
 mount
})

RestAnytime.strings('sudoku',{
 en:{
  '数独':'Sudoku','三种难度，每局都是新题':'Three levels, a new puzzle every game',
  '难度':'Difficulty','数独棋盘':'Sudoku board','填入 {d}':'Enter {d}',
  '撤销（Z）':'Undo (Z)','擦除（退格键）':'Erase (Backspace)','笔记模式（N）':'Notes mode (N)','填出一格正确答案':'Fill in one correct cell',
  '方向键移动 · 数字键填写':'Arrow keys move · Number keys fill','N 笔记 · Z 撤销 · 退格擦除':'N notes · Z undo · Backspace erases',
  '第 {r} 行第 {c} 列，{v}':'Row {r}, column {c}, {v}','第 {r} 行第 {c} 列，空':'Row {r}, column {c}, empty',
  '用了 1 次提示，不计入最佳':'1 hint used, not counted as best','用了 {n} 次提示，不计入最佳':'{n} hints used, not counted as best',
  '新的最佳成绩！':'New best!','最佳 {t}':'Best {t}'
 },
 ja:{
  '数独':'ナンプレ','三种难度，每局都是新题':'3つの難易度、毎回新しい問題',
  '难度':'難易度','数独棋盘':'ナンプレの盤面','填入 {d}':'{d} を入力',
  '撤销（Z）':'元に戻す（Z）','擦除（退格键）':'消す（Backspace）','笔记模式（N）':'メモモード（N）','填出一格正确答案':'正しい数字を1マス入れます',
  '方向键移动 · 数字键填写':'矢印キーで移動 · 数字キーで入力','N 笔记 · Z 撤销 · 退格擦除':'N メモ · Z 戻す · Backspace 消す',
  '第 {r} 行第 {c} 列，{v}':'{r} 行 {c} 列、{v}','第 {r} 行第 {c} 列，空':'{r} 行 {c} 列、空き',
  '用了 1 次提示，不计入最佳':'ヒントを1回使ったため、ベスト記録になりません','用了 {n} 次提示，不计入最佳':'ヒントを{n}回使ったため、ベスト記録になりません',
  '新的最佳成绩！':'ベスト更新！','最佳 {t}':'ベスト {t}',
  // 窄屏时四个按钮排成一行，用短一点的说法
  '撤销':'戻す'
 }
})
})()
