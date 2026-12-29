// 蜘蛛纸牌的规则部分（不碰界面，node 里也能测）。
// 牌面 f = 花色*13 + 点数（0 黑桃 1 红心 2 梅花 3 方块；点数 0 是 A，12 是 K）。两副牌共 104 张，单色全是黑桃，双色是黑桃和红心。
// 牌局：{stock:[牌库，末尾先发], found:[收走的一组组花色], cols:[10 列，下标 0 在最底下], down:[每列最上面扣着几张]}
const SpiderGen=(()=>{
"use strict"
const suit=f=>f/13|0,rank=f=>f%13
const SUITS_OF={1:[0],2:[0,1],4:[0,1,2,3]}
const ABC='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'

function deck(m){
 const s=SUITS_OF[m]
 return Array.from({length:104},(_,i)=>s[(i/13|0)%s.length]*13+i%13)
}
function deal(m,rnd=Math.random){
 const d=deck(m)
 for(let i=d.length-1;i>0;i--){
  const j=rnd()*(i+1)|0
  ;[d[i],d[j]]=[d[j],d[i]]
 }
 const s={stock:[],found:[],cols:[],down:[]}
 for(let i=0;i<10;i++){
  const n=i<4?6:5
  s.cols.push(d.splice(0,n));s.down.push(n-1)
 }
 s.stock=d
 return s
}
const clone=s=>({stock:s.stock.slice(),found:s.found.slice(),cols:s.cols.map(t=>t.slice()),down:s.down.slice()})

// ----- 牌局和一行文字：牌库|收走的花色|十列（开头一位是扣着的张数） -----
function enc(s){
 const str=a=>a.map(f=>ABC[f]).join('')
 return [str(s.stock),s.found.join(''),...s.cols.map((t,i)=>s.down[i].toString(36)+str(t))].join('|')
}
function dec(text,m){
 if(typeof text!=='string'||!SUITS_OF[m])return null
 const p=text.split('|')
 if(p.length!==12||!/^[A-Za-z]*$/.test(p[0])||!/^[0-3]{0,8}$/.test(p[1]))return null
 const arr=t=>[...t].map(ch=>ABC.indexOf(ch))
 const s={stock:arr(p[0]),found:[...p[1]].map(Number),cols:[],down:[]}
 if(s.stock.length%10)return null
 for(let i=0;i<10;i++){
  const r=/^([0-9a-z])([A-Za-z]*)$/.exec(p[2+i])
  if(!r)return null
  const t=arr(r[2]),d=parseInt(r[1],36)
  if(d>Math.max(0,t.length-1))return null
  s.cols.push(t);s.down.push(d)
 }
 // 每种牌的张数要对得上
 const want=new Array(52).fill(0),have=new Array(52).fill(0)
 for(const f of deck(m))want[f]++
 for(const f of s.stock)have[f]++
 for(const t of s.cols)for(const f of t)have[f]++
 for(const su of s.found)for(let r=0;r<13;r++)have[su*13+r]++
 for(let f=0;f<52;f++)if(want[f]!==have[f])return null
 return s
}

// 列尾能一起拿起来的一串从哪张开始（同花色、依次小一点、都翻开着）
function runStart(s,i){
 const t=s.cols[i]
 let k=t.length-1
 if(k<0)return 0
 while(k>s.down[i]&&suit(t[k-1])===suit(t[k])&&rank(t[k-1])===rank(t[k])+1)k--
 return k
}
// 从第 k 张拿起来能不能放到第 b 列
function canMove(s,a,k,b){
 const t=s.cols[a]
 if(a===b||k<s.down[a]||k>=t.length||k<runStart(s,a))return false
 const u=s.cols[b]
 return !u.length||rank(u[u.length-1])===rank(t[k])+1
}
// 列尾正好是同花色 K→A：收走
function complete(s,i){
 const t=s.cols[i],n=t.length
 if(n-s.down[i]<13)return false
 const su=suit(t[n-1])
 for(let r=0;r<13;r++){const f=t[n-1-r];if(rank(f)!==r||suit(f)!==su)return false}
 return true
}
function flip(s,i){
 const t=s.cols[i]
 if(t.length&&s.down[i]>=t.length){s.down[i]=t.length-1;return 1}
 return 0
}
function collect(s,i){
 if(!complete(s,i))return null
 s.found.push(suit(s.cols[i].splice(-13)[0]))
 return flip(s,i)
}
// 走一步，返回撤销记录：'m' 从 到 张数 翻开 收走 收走后翻开
function move(s,a,k,b){
 const run=s.cols[a].splice(k)
 const f1=flip(s,a)
 s.cols[b].push(...run)
 const f2=collect(s,b)
 return 'm'+a+b+run.length.toString(36)+f1+(f2===null?'00':'1'+f2)
}
const canDeal=s=>s.stock.length>0&&s.cols.every(t=>t.length>0)
// 发一轮：每列一张；记录哪些列因此收走了一组（列号 + 收走后有没有翻开）
function dealRow(s){
 for(let i=0;i<10;i++)s.cols[i].push(s.stock.pop())
 let rec='d'
 for(let i=0;i<10;i++){const f=collect(s,i);if(f!==null)rec+=i+''+f}
 return rec
}
const UNDO=/^(?:m[0-9][0-9][1-9a-d][01](?:00|1[01])|d(?:[0-9][01])*)$/
// 撤销一步；记录和牌局对不上就返回 false（牌局可能已经改了一半，调用方要丢掉它）
function undo(s,u){
 const back=(i,fl)=>{
  if(!s.found.length)return false
  const su=s.found.pop()
  if(fl)s.down[i]++
  for(let r=12;r>=0;r--)s.cols[i].push(su*13+r)
  return true
 }
 if(u[0]==='m'){
  const a=+u[1],b=+u[2],n=parseInt(u[3],36)
  if(u[5]==='1'&&!back(b,u[6]==='1'))return false
  if(s.cols[b].length-s.down[b]<n)return false
  const run=s.cols[b].splice(-n)
  if(u[4]==='1')s.down[a]++
  s.cols[a].push(...run)
  return s.down[a]<=Math.max(0,s.cols[a].length-1)
 }
 for(let j=u.length-2;j>=1;j-=2)if(!back(+u[j],u[j+1]==='1'))return false
 for(let i=9;i>=0;i--){
  if(s.cols[i].length-s.down[i]<1)return false
  s.stock.push(s.cols[i].pop())
 }
 return true
}

// 提示：值得走的几步，好的排前面；都没有就提示发牌
function hints(s){
 const out=[]
 for(let a=0;a<10;a++){
  const t=s.cols[a]
  if(!t.length)continue
  const k=runStart(s,a),lead=t[k],under=k>0?t[k-1]:-1,open=k>0&&k-1>=s.down[a]
  // 下面那张已经是同花色大一点的，或者是别的花色大一点而目标也不是同花色：挪了没意义
  const sits=open&&rank(under)===rank(lead)+1
  let toEmpty=false
  for(let b=0;b<10;b++){
   if(b===a)continue
   const u=s.cols[b]
   let score
   if(!u.length){
    if(k===0||sits||toEmpty)continue
    toEmpty=true;score=1
   }else{
    const top=u[u.length-1]
    if(rank(top)!==rank(lead)+1)continue
    const same=suit(top)===suit(lead)
    if(sits&&(suit(under)===suit(lead)||!same))continue
    score=same?6:3
    if(k===0)score+=2            // 腾出一列
   }
   if(k>0&&!open)score+=4         // 能翻开一张
   out.push({a,k,b,score:score+(t.length-k)/20})
  }
 }
 out.sort((x,y)=>y.score-x.score)
 if(canDeal(s))out.push({deal:true})
 return out
}

const api={suit,rank,SUITS_OF,deck,deal,clone,enc,dec,runStart,canMove,complete,move,canDeal,dealRow,undo,UNDO,hints}
if(typeof module!=='undefined'&&module.exports)module.exports=api
return api
})()
