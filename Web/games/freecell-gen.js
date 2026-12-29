// 空当接龙：发牌 + 求解器。每次发牌后先让求解器在限定时间里找一遍解，找不到就重新发，保证每局都能解开。
// 牌用 0..51 表示：花色 = c/13|0（0 黑桃 1 红心 2 梅花 3 方块，单数是红色），点数 = c%13（0 是 A，12 是 K）。
// 牌局：{cols:[8 列，下标 0 是最底下那张], cells:[4 个空当，-1 是空], found:[四个花色收了几张]}
const FreecellGen=(()=>{
"use strict"
const suit=c=>c/13|0,rank=c=>c%13,red=c=>(c/13|0)&1

// 能一次搬几张：(空当 + 1) × 2^(空列数)；搬进空列时，那一列不算
function capacity(s,toEmpty){
 let cells=0,empty=0
 for(const c of s.cells)if(c<0)cells++
 for(const t of s.cols)if(!t.length)empty++
 if(toEmpty)empty--
 return (cells+1)*2**Math.max(0,empty)
}
// 这张牌能不能接在 top 下面（红黑相间、小一点）
const fits=(c,top)=>red(c)!==red(top)&&rank(top)===rank(c)+1
// 列尾能一起搬的一串有几张
function runLen(t){
 let n=t.length?1:0
 while(n<t.length&&fits(t[t.length-n],t[t.length-n-1]))n++
 return n
}
// 可以自动收的牌：对面颜色里比它小一点的两张都已经收走了，它就不会再被用来接牌
function safe(found,c){
 const r=rank(c),s=suit(c)
 return r===found[s]&&(r<=1||found[s^1]>=r&&found[s^3]>=r)
}
// 自动收牌；moves 给了就把每一步记进去
function autoplay(s,moves){
 for(let again=true;again;){
  again=false
  for(let k=0;k<4;k++){
   const c=s.cells[k]
   if(c>=0&&safe(s.found,c)){s.cells[k]=-1;s.found[suit(c)]++;if(moves)moves.push({from:'c'+k,to:'f'+suit(c),n:1});again=true}
  }
  for(let i=0;i<8;i++){
   const t=s.cols[i]
   if(t.length&&safe(s.found,t[t.length-1])){const c=t.pop();s.found[suit(c)]++;if(moves)moves.push({from:'t'+i,to:'f'+suit(c),n:1});again=true}
  }
 }
}
const clone=s=>({cols:s.cols.map(t=>t.slice()),cells:s.cells.slice(),found:s.found.slice()})

function shuffle(rnd=Math.random){
 const d=Array.from({length:52},(_,i)=>i)
 for(let i=51;i>0;i--){
  const j=rnd()*(i+1)|0
  ;[d[i],d[j]]=[d[j],d[i]]
 }
 return d
}
function dealFrom(deck){
 const s={cols:[[],[],[],[],[],[],[],[]],cells:[-1,-1,-1,-1],found:[0,0,0,0]}
 deck.forEach((c,i)=>s.cols[i%8].push(c))
 return s
}

// ----- 求解器：贪心的最佳优先搜索，记住走过的局面 -----
// 估值越小越好：还没收的牌、压在下一张要收的牌上面的牌、顺序乱的牌、占着的空当
function cost(s){
 let h=0,inCells=0
 for(const c of s.cells)if(c>=0)inCells++
 const left=52-s.found[0]-s.found[1]-s.found[2]-s.found[3]
 h+=left*3+inCells*2
 for(const t of s.cols){
  if(!t.length){h-=3;continue}
  let min=99
  for(let k=0;k<t.length;k++){
   const c=t[k],r=rank(c)
   if(r>min)h+=2               // 压在更小的牌上面，迟早要挪走
   else min=r
   if(r===s.found[suit(c)])h+=(t.length-1-k)*2   // 下一张要收的牌上面还压着几张
  }
  // 列尾已经排好的一串算好事
  h-=runLen(t)-1
 }
 return h
}
function key(s){
 const cells=s.cells.filter(c=>c>=0).sort((a,b)=>a-b).map(c=>String.fromCharCode(65+c)).join('')
 return cells+'|'+s.cols.map(t=>String.fromCharCode(...t.map(c=>65+c))).sort().join(',')
}
function children(s){
 const out=[]
 const add=(from,to,n)=>{
  const t=clone(s),moves=[{from,to,n}]
  let cards
  if(from[0]==='c'){cards=[t.cells[+from[1]]];t.cells[+from[1]]=-1}
  else cards=t.cols[+from[1]].splice(-n,n)
  if(to[0]==='f')t.found[+to[1]]++
  else if(to[0]==='c')t.cells[+to[1]]=cards[0]
  else t.cols[+to[1]].push(...cards)
  autoplay(t,moves)
  out.push({s:t,moves})
 }
 const freeCell=s.cells.indexOf(-1)
 const emptyCol=s.cols.findIndex(t=>!t.length)
 const capN=capacity(s,false),capE=emptyCol>=0?capacity(s,true):0
 // 收牌
 for(let k=0;k<4;k++){const c=s.cells[k];if(c>=0&&rank(c)===s.found[suit(c)])add('c'+k,'f'+suit(c),1)}
 for(let i=0;i<8;i++){const t=s.cols[i];if(t.length&&rank(t[t.length-1])===s.found[suit(t[t.length-1])])add('t'+i,'f'+suit(t[t.length-1]),1)}
 // 列到列
 for(let i=0;i<8;i++){
  const t=s.cols[i]
  if(!t.length)continue
  const L=runLen(t),low=t[t.length-1]
  for(let j=0;j<8;j++){
   if(j===i)continue
   const u=s.cols[j]
   if(u.length){
    const top=u[u.length-1],n=rank(top)-rank(low)
    if(n>=1&&n<=L&&n<=capN&&fits(t[t.length-n],top))add('t'+i,'t'+j,n)
   }else if(j===emptyCol){
    for(let n=Math.min(L,capE);n>=1;n--)if(n<t.length)add('t'+i,'t'+j,n)
   }
  }
 }
 // 空当到列
 for(let k=0;k<4;k++){
  const c=s.cells[k]
  if(c<0)continue
  for(let j=0;j<8;j++){
   const u=s.cols[j]
   if(u.length?fits(c,u[u.length-1]):j===emptyCol)add('c'+k,'t'+j,1)
  }
 }
 // 列到空当
 if(freeCell>=0)for(let i=0;i<8;i++)if(s.cols[i].length)add('t'+i,'c'+freeCell,1)
 return out
}
// 最小堆
function heap(){
 const a=[]
 return{
  get size(){return a.length},
  push(x){a.push(x);let i=a.length-1;while(i){const p=(i-1)>>1;if(a[p].p<=x.p)break;a[i]=a[p];i=p}a[i]=x},
  pop(){
   const top=a[0],x=a.pop()
   if(a.length){
    let i=0
    for(;;){
     let c=2*i+1
     if(c>=a.length)break
     if(c+1<a.length&&a[c+1].p<a[c].p)c++
     if(a[c].p>=x.p)break
     a[i]=a[c];i=c
    }
    a[i]=x
   }
   return top
  }
 }
}
const now=()=>typeof performance!=='undefined'?performance.now():Date.now()
// 找到解就返回每一步（包括自动收牌），超时返回 null
function solve(start,ms=200){
 const t0=now(),s0=clone(start),first=[]
 autoplay(s0,first)
 const seen=new Set([key(s0)]),open=heap()
 let seq=0,nodes=0
 open.push({s:s0,p:cost(s0),q:seq++,up:null,moves:first})
 while(open.size){
  const n=open.pop()
  if(n.s.found.every(f=>f===13)){
   const path=[]
   for(let x=n;x;x=x.up)path.unshift(...x.moves)
   return path
  }
  if((++nodes&127)===0&&now()-t0>ms)return null
  for(const ch of children(n.s)){
   const k=key(ch.s)
   if(seen.has(k))continue
   seen.add(k)
   open.push({s:ch.s,p:cost(ch.s),q:seq++,up:n,moves:ch.moves})
  }
 }
 return null
}

// 发一局能解开的牌。each：每次求解的时间上限；total：总时间上限（到了就用最后一副，几乎不会发生）
function generate(opt={}){
 const each=opt.each||250,total=opt.total||2000,rnd=opt.rnd||Math.random
 const t0=now()
 let tries=0,s,sol
 do{
  tries++
  s=dealFrom(shuffle(rnd))
  sol=solve(s,each)
 }while(!sol&&now()-t0<total)
 return{cols:s.cols,tries,solved:!!sol,steps:sol?sol.length:0,ms:Math.round(now()-t0)}
}

const api={suit,rank,red,capacity,fits,runLen,safe,autoplay,clone,shuffle,dealFrom,solve,generate}
if(typeof module!=='undefined'&&module.exports)module.exports=api
return api
})()
