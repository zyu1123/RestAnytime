// 五子棋电脑棋手：纯逻辑，不依赖页面，可在 node 里直接测试。
// 做法：把落子点四个方向上的 9 格看成一条线，查表得到棋形（连五、活四、冲四、活三……），
// 进攻分 + 防守分选点；「普通」再加一层连续冲四（VCF）的搜索。
const GomokuAI=(()=>{
"use strict"
const N=15,NN=N*N
const DIRS=[[1,0],[0,1],[1,1],[1,-1]]
const TWO=1,OPEN2=2,THREE=3,OPEN3=4,FOUR=5,OPEN4=6,FIVE=7

// ---------- 棋形表：中心是自己的子，两边各 4 格（0 空 / 1 自己 / 2 对方或界外） ----------
const hasFive=a=>{
 let run=0
 for(let i=0;i<9;i++){if(a[i]===1){if(++run>=5)return true}else run=0}
 return false
}
// 再下一子就能成五的空位有几个
const wins=a=>{
 let n=0
 for(let i=0;i<9;i++)if(a[i]===0){a[i]=1;if(hasFive(a))n++;a[i]=0}
 return n
}
// 三：再下一子能成活四 → 活三；只能成冲四 → 眠三
const three=a=>{
 let open=false,half=false
 for(let i=0;i<9;i++)if(a[i]===0){
  a[i]=1
  const w=wins(a)
  a[i]=0
  if(w>=2)open=true
  else if(w===1)half=true
 }
 return open?OPEN3:half?THREE:0
}
function classify(a){
 if(hasFive(a))return FIVE
 const w=wins(a)
 if(w>=2)return OPEN4
 if(w===1)return FOUR
 const t=three(a)
 if(t)return t
 let open=false,half=false
 for(let i=0;i<9;i++)if(a[i]===0){
  a[i]=1
  const t2=three(a)
  a[i]=0
  if(t2===OPEN3)open=true
  else if(t2===THREE)half=true
 }
 return open?OPEN2:half?TWO:0
}
const TABLE=new Uint8Array(6561)
;(()=>{
 const a=new Array(9)
 for(let code=0;code<6561;code++){
  let c=code
  for(let k=7;k>=0;k--){a[k<4?k:k+1]=c%3;c=c/3|0}
  a[4]=1
  TABLE[code]=classify(a)
 }
})()

// ---------- 棋盘上的查询 ----------
// 在 i 处落下 color 后，四个方向各是什么棋形；结果按棋形计数写进 cnt
function shapes(b,i,color,cnt){
 cnt.fill(0)
 const x=i%N,y=i/N|0
 for(let d=0;d<4;d++){
  const dx=DIRS[d][0],dy=DIRS[d][1]
  let code=0
  for(let k=-4;k<=4;k++){
   if(!k)continue
   const cx=x+dx*k,cy=y+dy*k
   let v=2
   if(cx>=0&&cy>=0&&cx<N&&cy<N){const s=b[cy*N+cx];v=s===0?0:s===color?1:2}
   code=code*3+v
  }
  cnt[TABLE[code]]++
 }
 return cnt
}
// i 处的子是否已经连成五（或更多）：返回连线上的格子，否则 null
function winLine(b,i){
 const color=b[i]
 if(!color)return null
 const x=i%N,y=i/N|0
 for(const [dx,dy] of DIRS){
  const line=[i]
  for(const s of [1,-1]){
   let cx=x+dx*s,cy=y+dy*s
   while(cx>=0&&cy>=0&&cx<N&&cy<N&&b[cy*N+cx]===color){
    if(s>0)line.push(cy*N+cx);else line.unshift(cy*N+cx)
    cx+=dx*s;cy+=dy*s
   }
  }
  if(line.length>=5)return line
 }
 return null
}
// 候选点：离已有棋子不超过两格的空位
function candidates(b){
 const near=new Uint8Array(NN),out=[]
 for(let i=0;i<NN;i++)if(b[i]){
  const x=i%N,y=i/N|0
  for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
   const cx=x+dx,cy=y+dy
   if(cx>=0&&cy>=0&&cx<N&&cy<N)near[cy*N+cx]=1
  }
 }
 for(let i=0;i<NN;i++)if(near[i]&&!b[i])out.push(i)
 return out
}
const CNT=new Uint8Array(8)
// color 下一手就能成五的点
function fiveCells(b,color,cand=candidates(b)){
 const out=[]
 for(const i of cand)if(shapes(b,i,color,CNT)[FIVE])out.push(i)
 return out
}

// ---------- 打分 ----------
// 「普通」认得双杀（双四、四三、双三）；「简单」只把各方向的分数相加
function value(c,smart){
 if(c[FIVE])return 1e7
 if(c[OPEN4])return 1e6
 if(smart){
  if(c[FOUR]>=2)return 1e6
  if(c[FOUR]&&c[OPEN3])return 2e5
  if(c[OPEN3]>=2)return 5e4
  return c[FOUR]*600+c[OPEN3]*1000+c[THREE]*120+c[OPEN2]*110+c[TWO]*12
 }
 return c[FOUR]*500+c[OPEN3]*400+c[THREE]*60+c[OPEN2]*50+c[TWO]*6
}
function ranked(b,me,smart,rand){
 const opp=3-me,list=[]
 for(const i of candidates(b)){
  const atk=value(shapes(b,i,me,CNT),smart),def=value(shapes(b,i,opp,CNT),smart)
  const x=i%N,y=i/N|0,centre=14-Math.abs(x-7)-Math.abs(y-7)
  list.push({i,atk,def,score:atk+def*(smart?.9:.8)+centre+rand()})
 }
 return list.sort((p,q)=>q.score-p.score)
}

// ---------- 连续冲四取胜（VCF）：me 先走，返回取胜的第一手，找不到返回 -1 ----------
// budget 限制搜索的局面数，保证复杂局面下也能很快落子
let budget=0
function vcf(b,me,depth){
 if(--budget<0)return -1
 const opp=3-me,cand=candidates(b)
 const mine=fiveCells(b,me,cand)
 if(mine.length)return mine[0]
 const theirs=fiveCells(b,opp,cand)
 if(theirs.length>1||depth<=0)return -1
 for(const c of theirs.length?theirs:cand){
  shapes(b,c,me,CNT)
  if(!CNT[FOUR]&&!CNT[OPEN4])continue
  b[c]=me
  let ok=false
  const cand2=candidates(b)
  if(!fiveCells(b,opp,cand2).length){
   const w=fiveCells(b,me,cand2)
   if(w.length>=2)ok=true
   else if(w.length===1){
    b[w[0]]=opp
    ok=vcf(b,me,depth-1)>=0
    b[w[0]]=0
   }
  }
  b[c]=0
  if(ok)return c
 }
 return -1
}

// ---------- 选点 ----------
// board：长度 225，0 空 / 1 先手 / 2 后手；me：电脑执哪一方；level：'easy' | 'normal'
function pick(board,me,level='normal',rand=Math.random){
 const b=Int8Array.from(board),opp=3-me,smart=level!=='easy'
 let stones=0
 for(let i=0;i<NN;i++)if(b[i])stones++
 if(stones===NN)return -1
 if(!stones)return 7*N+7
 const list=ranked(b,me,smart,rand)
 if(!list.length){ // 理论上不会发生：有子就有候选点
  for(let i=0;i<NN;i++)if(!b[i])return i
 }
 const top=list[0]
 if(top.atk>=1e7||top.def>=1e7)return top.i
 if(!smart){
  // 简单：没有非应不可的棋时，在分数接近的几手里随便挑
  if(top.score>=5e5)return top.i
  const pool=list.filter(m=>m.score>=top.score*.7).slice(0,4)
  return pool[rand()*pool.length|0].i
 }
 budget=400
 const win=vcf(b,me,6)
 if(win>=0)return win
 // 普通：从高分往下找第一手「走完之后对方没有连续冲四杀」的棋；没算完的（unsure）排在算清楚的后面
 let unsure=-1
 for(const m of list.slice(0,8)){
  b[m.i]=me
  budget=100
  const lost=vcf(b,opp,4)>=0
  b[m.i]=0
  if(lost)continue
  if(budget>=0)return m.i
  if(unsure<0)unsure=m.i
 }
 return unsure>=0?unsure:top.i
}

return{N,pick,winLine,fiveCells,shapes,candidates,FIVE,OPEN4,FOUR,OPEN3}
})()
