// 中国象棋：规则、着法生成、记谱和电脑棋手。纯逻辑，不依赖页面，可在 node 里直接测试。
// 棋盘放在 16×16 的数组里（行 3..12、列 3..11 是棋盘），越界判断只要查表。
// 子的编号：红 8+种类，黑 16+种类；种类 0 帅 1 仕 2 相 3 马 4 车 5 炮 6 兵。着法 = 起点 | 终点<<8。
// 电脑：alpha-beta（PVS）+ 迭代加深 + 置换表 + 杀手/历史启发 + 空着裁剪 + 只算吃子的静态搜索，子力位置分表估值。
const XiangqiGen=(()=>{
"use strict"
const KING=0,ADVISOR=1,BISHOP=2,KNIGHT=3,ROOK=4,CANNON=5,PAWN=6
const MATE=10000,WIN=9000
const now=typeof performance!=='undefined'?()=>performance.now():()=>Date.now()

const IN_BOARD=new Uint8Array(256),IN_FORT=new Uint8Array(256),SQUARES=[]
const sqOf=(r,c)=>(r+3)*16+c+3
const rowOf=sq=>(sq>>4)-3,colOf=sq=>(sq&15)-3
for(let r=0;r<10;r++)for(let c=0;c<9;c++){
 const s=sqOf(r,c)
 IN_BOARD[s]=1;SQUARES.push(s)
 if(c>=3&&c<=5&&(r<=2||r>=7))IN_FORT[s]=1
}
const sideTag=sd=>8+(sd<<3),oppTag=sd=>16-(sd<<3)
const sameHalf=(a,b)=>((a^b)&0x80)===0
// 红方在下（行号大），自己这一半是 sq>=128
const homeHalf=(sq,sd)=>((sq&0x80)!==0)===(sd===0)
const forward=(sq,sd)=>sq-16+(sd<<5)
const SRC=mv=>mv&255,DST=mv=>mv>>8,MOVE=(a,b)=>a|(b<<8)

const KING_D=[-16,16,-1,1],ADV_D=[-17,-15,15,17]
const KNIGHT_LEG=[-16,16,-1,1],KNIGHT_TO=[[-33,-31],[31,33],[-18,14],[-14,18]]
// 从帅的位置看：斜对角那一格是马腿，马在腿外面的两个位置
const KNIGHT_CHK_LEG=[-17,-15,15,17],KNIGHT_CHK=[[-33,-18],[-31,-14],[14,31],[18,33]]

// ---------- 子力位置分（红方视角，第 0 行是对方底线） ----------
const BASE=[0,120,120,270,600,285,30]
const T=rows=>rows.split('/').map(r=>r.trim().split(/\s+/).map(Number))
const PST_RAW=[
 // 帅：待在底线中间最稳
 T(`0 0 0 0 0 0 0 0 0/0 0 0 0 0 0 0 0 0/0 0 0 0 0 0 0 0 0/0 0 0 0 0 0 0 0 0/0 0 0 0 0 0 0 0 0/
    0 0 0 0 0 0 0 0 0/0 0 0 0 0 0 0 0 0/0 0 0 -9 -9 -9 0 0 0/0 0 0 -3 -2 -3 0 0 0/0 0 0 5 8 5 0 0 0`),
 // 仕
 T(`0 0 0 0 0 0 0 0 0/0 0 0 0 0 0 0 0 0/0 0 0 0 0 0 0 0 0/0 0 0 0 0 0 0 0 0/0 0 0 0 0 0 0 0 0/
    0 0 0 0 0 0 0 0 0/0 0 0 0 0 0 0 0 0/0 0 0 -2 0 -2 0 0 0/0 0 0 0 4 0 0 0 0/0 0 0 0 0 0 0 0 0`),
 // 相
 T(`0 0 0 0 0 0 0 0 0/0 0 0 0 0 0 0 0 0/0 0 0 0 0 0 0 0 0/0 0 0 0 0 0 0 0 0/0 0 0 0 0 0 0 0 0/
    0 0 -2 0 0 0 -2 0 0/0 0 0 0 0 0 0 0 0/-3 0 0 0 4 0 0 0 -3/0 0 0 0 0 0 0 0 0/0 0 0 0 0 0 0 0 0`),
 // 马：过河、靠近对方九宫好，困在角上差
 T(`-4 0 2 0 -6 0 2 0 -4/0 4 10 12 6 12 10 4 0/4 12 16 20 14 20 16 12 4/4 14 16 18 18 18 16 14 4/2 10 14 16 16 16 14 10 2/
    2 8 12 14 12 14 12 8 2/0 4 8 10 4 10 8 4 0/-2 2 6 6 4 6 6 2 -2/-4 0 2 2 -6 2 2 0 -4/-8 -6 0 -4 -8 -4 0 -6 -8`),
 // 车：占肋道、巡河、压到对方兵林好
 T(`6 8 6 12 14 12 6 8 6/8 12 10 16 20 16 10 12 8/6 10 8 14 14 14 8 10 6/6 12 10 14 14 14 10 12 6/8 12 12 14 16 14 12 12 8/
    6 10 10 12 14 12 10 10 6/2 8 4 10 10 10 4 8 2/-2 6 2 8 8 8 2 6 -2/0 6 2 8 0 8 2 6 0/-6 4 0 8 0 8 0 4 -6`),
 // 炮：中炮、沉底炮
 T(`6 4 0 -6 -8 -6 0 4 6/2 2 0 -4 -8 -4 0 2 2/2 2 0 -6 -4 -6 0 2 2/0 0 -2 2 6 2 -2 0 0/0 0 0 2 8 2 0 0 0/
    -2 0 4 2 6 2 4 0 -2/0 0 0 2 4 2 0 0 0/2 2 2 4 8 4 2 2 2/0 2 4 4 6 4 4 2 0/0 0 2 4 4 4 2 0 0`),
 // 兵：过河以后越靠近九宫越值钱，到底线就没什么用了
 T(`6 8 10 14 16 14 10 8 6/30 40 50 60 70 60 50 40 30/28 36 44 52 60 52 44 36 28/22 28 34 40 44 40 34 28 22/16 20 24 28 30 28 24 20 16/
    2 0 8 0 10 0 8 0 2/0 0 -2 0 4 0 -2 0 0/0 0 0 0 0 0 0 0 0/0 0 0 0 0 0 0 0 0/0 0 0 0 0 0 0 0 0`)
]
const PST=new Int16Array(7*256)
for(let t=0;t<7;t++)for(let r=0;r<10;r++)for(let c=0;c<9;c++)PST[t*256+sqOf(r,c)]=BASE[t]+PST_RAW[t][r][c]
// 吃子排序用的子力
const MVV=[50,12,12,27,60,28,6]

// ---------- Zobrist 键：两个 32 位数，一个做索引一个做校验 ----------
let seed=0x2545F491
const rnd32=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return seed|0}
const ZK=new Int32Array(23*256),ZL=new Int32Array(23*256)
for(let i=0;i<ZK.length;i++){ZK[i]=rnd32();ZL[i]=rnd32()}
const ZK_SIDE=rnd32(),ZL_SIDE=rnd32()

const FEN_CH={k:KING,a:ADVISOR,b:BISHOP,n:KNIGHT,r:ROOK,c:CANNON,p:PAWN}
const START_FEN='rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w'

// ---------- 局面 ----------
class Pos{
 constructor(fen=START_FEN){
  this.b=new Uint8Array(256)
  this.cap=0;this.grow(1024)
  this.load(fen)
 }
 grow(n){
  const old=this.cap
  this.cap=n
  const g=(A,o)=>{const a=new A(n);if(o)a.set(o);return a}
  this.hMv=g(Int32Array,old&&this.hMv);this.hCap=g(Uint8Array,old&&this.hCap)
  this.hKey=g(Int32Array,old&&this.hKey);this.hLock=g(Int32Array,old&&this.hLock)
  this.hClock=g(Int16Array,old&&this.hClock);this.hChk=g(Uint8Array,old&&this.hChk)
 }
 load(fen){
  const b=this.b
  b.fill(0)
  this.sd=0;this.key=0;this.lock=0;this.vl=[0,0];this.kings=[0,0];this.atk=[0,0]
  const [board,side]=String(fen).trim().split(/\s+/)
  const rows=board.split('/')
  if(rows.length!==10)throw new Error('bad fen')
  rows.forEach((row,r)=>{
   let c=0
   for(const ch of row){
    if(ch>='1'&&ch<='9'){c+=+ch;continue}
    const t=FEN_CH[ch.toLowerCase()]
    if(t===undefined||c>8)throw new Error('bad fen')
    this.add(sqOf(r,c),(ch===ch.toLowerCase()?16:8)+t)
    c++
   }
  })
  if(side==='b'){this.sd=1;this.key^=ZK_SIDE;this.lock^=ZL_SIDE}
  // 历史栈：第 0 项是当前局面
  this.n=0
  this.hMv[0]=0;this.hCap[0]=0;this.hKey[0]=this.key;this.hLock[0]=this.lock;this.hClock[0]=0
  this.hChk[0]=this.checked(this.sd)?1:0
 }
 add(sq,pc){
  this.b[sq]=pc
  const s=pc>>4,t=pc&7
  this.vl[s]+=PST[t*256+(s?254-sq:sq)]
  this.key^=ZK[pc*256+sq];this.lock^=ZL[pc*256+sq]
  if(t===KING)this.kings[s]=sq
  else if(t>=KNIGHT)this.atk[s]++
 }
 del(sq,pc){
  this.b[sq]=0
  const s=pc>>4,t=pc&7
  this.vl[s]-=PST[t*256+(s?254-sq:sq)]
  this.key^=ZK[pc*256+sq];this.lock^=ZL[pc*256+sq]
  if(t>=KNIGHT)this.atk[s]--
 }
 // 走一步（不检查合法性）；返回 false 表示走完自己被将军，已经退回
 make(mv){
  const src=mv&255,dst=mv>>8,b=this.b,pc=b[src],cap=b[dst]
  if(this.n+2>=this.cap)this.grow(this.cap*2)
  if(cap)this.del(dst,cap)
  this.del(src,pc);this.add(dst,pc)
  const me=this.sd
  this.sd^=1;this.key^=ZK_SIDE;this.lock^=ZL_SIDE
  const n=++this.n
  this.hMv[n]=mv;this.hCap[n]=cap;this.hKey[n]=this.key;this.hLock[n]=this.lock
  this.hClock[n]=cap?0:this.hClock[n-1]+1
  if(this.checked(me)){this.unmake();return false}
  this.hChk[n]=this.checked(this.sd)?1:0
  return true
 }
 unmake(){
  const n=this.n,mv=this.hMv[n],cap=this.hCap[n],src=mv&255,dst=mv>>8,pc=this.b[dst]
  this.n--
  this.sd^=1;this.key^=ZK_SIDE;this.lock^=ZL_SIDE
  this.del(dst,pc);this.add(src,pc)
  if(cap)this.add(dst,cap)
 }
 nullMove(){
  if(this.n+2>=this.cap)this.grow(this.cap*2)
  this.sd^=1;this.key^=ZK_SIDE;this.lock^=ZL_SIDE
  const n=++this.n
  this.hMv[n]=0;this.hCap[n]=0;this.hKey[n]=this.key;this.hLock[n]=this.lock;this.hClock[n]=this.hClock[n-1];this.hChk[n]=0
 }
 undoNull(){this.n--;this.sd^=1;this.key^=ZK_SIDE;this.lock^=ZL_SIDE}
 inCheck(){return this.hChk[this.n]===1}
 // sd 这一方的帅/将是否被攻击（含对面笑：两将照面）
 checked(sd){
  const b=this.b,k=this.kings[sd],opp=oppTag(sd)
  if(!k)return false
  const P=opp+PAWN
  if(b[forward(k,sd)]===P||b[k-1]===P||b[k+1]===P)return true
  const N=opp+KNIGHT
  for(let i=0;i<4;i++){
   if(b[k+KNIGHT_CHK_LEG[i]])continue
   const a=KNIGHT_CHK[i]
   if(b[k+a[0]]===N||b[k+a[1]]===N)return true
  }
  const R=opp+ROOK,C=opp+CANNON,K=opp+KING
  for(let i=0;i<4;i++){
   const d=KING_D[i]
   let p=k+d
   while(IN_BOARD[p]&&!b[p])p+=d
   if(!IN_BOARD[p])continue
   const pc=b[p]
   if(pc===R||pc===K)return true
   p+=d
   while(IN_BOARD[p]&&!b[p])p+=d
   if(IN_BOARD[p]&&b[p]===C)return true
  }
  return false
 }
 // 生成走法（伪合法：没检查走完是否被将），写进 buf[start..]，返回结束位置
 gen(buf,start,capOnly){
  const b=this.b,sd=this.sd,self=sideTag(sd),opp=oppTag(sd)
  let n=start
  for(let i=0;i<90;i++){
   const s=SQUARES[i],pc=b[s]
   if(!(pc&self))continue
   switch(pc-self){
   case KING:case ADVISOR:{
    const D=pc-self===KING?KING_D:ADV_D
    for(let j=0;j<4;j++){
     const t=s+D[j]
     if(!IN_FORT[t])continue
     const tp=b[t]
     if(capOnly?tp&opp:!(tp&self))buf[n++]=s|(t<<8)
    }
    break}
   case BISHOP:
    for(let j=0;j<4;j++){
     const e=s+ADV_D[j]
     if(!IN_BOARD[e]||b[e])continue
     const t=e+ADV_D[j]
     if(!IN_BOARD[t]||!sameHalf(s,t))continue
     const tp=b[t]
     if(capOnly?tp&opp:!(tp&self))buf[n++]=s|(t<<8)
    }
    break
   case KNIGHT:
    for(let j=0;j<4;j++){
     if(b[s+KNIGHT_LEG[j]])continue
     const a=KNIGHT_TO[j]
     for(let k=0;k<2;k++){
      const t=s+a[k]
      if(!IN_BOARD[t])continue
      const tp=b[t]
      if(capOnly?tp&opp:!(tp&self))buf[n++]=s|(t<<8)
     }
    }
    break
   case ROOK:
    for(let j=0;j<4;j++){
     const d=KING_D[j]
     let t=s+d
     while(IN_BOARD[t]){
      const tp=b[t]
      if(!tp){if(!capOnly)buf[n++]=s|(t<<8);t+=d;continue}
      if(tp&opp)buf[n++]=s|(t<<8)
      break
     }
    }
    break
   case CANNON:
    for(let j=0;j<4;j++){
     const d=KING_D[j]
     let t=s+d
     while(IN_BOARD[t]&&!b[t]){if(!capOnly)buf[n++]=s|(t<<8);t+=d}
     if(!IN_BOARD[t])continue
     t+=d
     while(IN_BOARD[t]&&!b[t])t+=d
     if(IN_BOARD[t]&&b[t]&opp)buf[n++]=s|(t<<8)
    }
    break
   case PAWN:{
    let t=forward(s,sd)
    if(IN_BOARD[t]){const tp=b[t];if(capOnly?tp&opp:!(tp&self))buf[n++]=s|(t<<8)}
    if(!homeHalf(s,sd)){
     for(let k=-1;k<=1;k+=2){
      t=s+k
      if(!IN_BOARD[t])continue
      const tp=b[t]
      if(capOnly?tp&opp:!(tp&self))buf[n++]=s|(t<<8)
     }
    }
    break}
   }
  }
  return n
 }
 legalMoves(){
  const buf=new Int32Array(256),n=this.gen(buf,0,false),out=[]
  for(let i=0;i<n;i++)if(this.make(buf[i])){this.unmake();out.push(buf[i])}
  return out
 }
 isLegal(mv){
  const src=mv&255,dst=mv>>8
  if(!IN_BOARD[src]||!IN_BOARD[dst])return false
  return this.legalMoves().includes(mv)
 }
 // 同一方走棋的相同局面在最后一次吃子之后出现过几次（含当前）
 repCount(){
  let cnt=1
  for(let i=this.n-2;i>=0;i-=2){
   if(this.hCap[i+1]||this.hCap[i+2]||!this.hMv[i+1]||!this.hMv[i+2])break
   if(this.hKey[i]===this.key&&this.hLock[i]===this.lock)cnt++
  }
  return cnt
 }
 // 搜索里：当前局面在这一串不吃子的着法里出现过没有
 repeated(){
  for(let i=this.n-2;i>=0;i-=2){
   if(this.hCap[i+1]||this.hCap[i+2]||!this.hMv[i+1]||!this.hMv[i+2])return false
   if(this.hKey[i]===this.key&&this.hLock[i]===this.lock)return true
  }
  return false
 }
 clock(){return this.hClock[this.n]}
 evaluate(){return this.vl[this.sd]-this.vl[this.sd^1]+3}
 fen(){
  const out=[]
  for(let r=0;r<10;r++){
   let row='',e=0
   for(let c=0;c<9;c++){
    const pc=this.b[sqOf(r,c)]
    if(!pc){e++;continue}
    if(e){row+=e;e=0}
    const ch='kabnrcp'[pc&7]
    row+=pc<16?ch.toUpperCase():ch
   }
   out.push(row+(e||''))
  }
  return out.join('/')+' '+(this.sd?'b':'w')
 }
}

// ---------- 胜负 ----------
// 返回 null（继续）或 {winner:0 红 / 1 黑 / -1 和, reason}
function result(pos){
 const moves=pos.legalMoves()
 if(!moves.length)return{winner:pos.sd^1,reason:pos.inCheck()?'绝杀':'困毙'}
 if(pos.repCount()>=3)return{winner:-1,reason:'三次重复局面'}
 if(pos.clock()>=120)return{winner:-1,reason:'六十回合未吃子'}
 if(!pos.atk[0]&&!pos.atk[1])return{winner:-1,reason:'双方无进攻棋子'}
 return null
}

// ---------- 记谱：炮二平五、马8进7 ----------
const NAME_RED='帅仕相马车炮兵',NAME_BLACK='将士象马车炮卒'
const CN='一二三四五六七八九',ROWS=['前','中','后']
const fileName=(c,sd)=>sd===0?CN[8-c]:String(c+1)
const numName=(n,sd)=>sd===0?CN[n-1]:String(n)
function notation(pos,mv){
 const src=mv&255,dst=mv>>8,pc=pos.b[src]
 if(!pc)return '?'
 const sd=pc>>4,t=pc&7,name=(sd?NAME_BLACK:NAME_RED)[t]
 const r0=rowOf(src),c0=colOf(src),r1=rowOf(dst),c1=colOf(dst)
 // 往对方走是「进」
 const ahead=sd===0?r0-r1:r1-r0
 let head=name+fileName(c0,sd)
 if(t===ROOK||t===KNIGHT||t===CANNON||t===PAWN){
  const same=[]
  for(let r=0;r<10;r++)if(pos.b[sqOf(r,c0)]===pc)same.push(r)
  if(same.length>1){
   // 从前往后排：红方前面是行号小的
   if(sd===1)same.reverse()
   const k=same.indexOf(r0),m=same.length
   const word=m===2?(k?'后':'前'):m===3?ROWS[k]:k===0?'前':k===m-1?'后':CN[k]
   let stacked=false
   if(t===PAWN){
    // 另一路也有两个以上的兵时，用路数代替「兵」字
    for(let c=0;c<9&&!stacked;c++){
     if(c===c0)continue
     let cnt=0
     for(let r=0;r<10;r++)if(pos.b[sqOf(r,c)]===pc)cnt++
     if(cnt>1)stacked=true
    }
   }
   head=stacked?word+fileName(c0,sd):word+name
  }
 }
 if(ahead===0)return head+'平'+fileName(c1,sd)
 const dir=ahead>0?'进':'退'
 if(t===KNIGHT||t===ADVISOR||t===BISHOP)return head+dir+fileName(c1,sd)
 return head+dir+numName(Math.abs(ahead),sd)
}
// 英文界面用的 WXF 记法：C2=5、H8+7。子：K 帅 A 仕 E 相 H 马 R 车 C 炮 P 兵；路数两边都用 1..9（各自从右往左数）；
// + 进、- 退、= 平。同一路上有两个同样的子时用 + / - 代替路数（前 / 后），三个兵是 + . -，更多时从前往后 a b c d e；
// 别的路上也有叠着的兵时，和中文记法一样用「前后 + 路数」代替子名（如 +5=4）
function wxf(pos,mv){
 const src=mv&255,dst=mv>>8,pc=pos.b[src]
 if(!pc)return '?'
 const sd=pc>>4,t=pc&7,name='KAEHRCP'[t]
 const r0=rowOf(src),c0=colOf(src),r1=rowOf(dst),c1=colOf(dst)
 const file=c=>sd===0?9-c:c+1
 const ahead=sd===0?r0-r1:r1-r0
 let head=name+file(c0)
 if(t===ROOK||t===KNIGHT||t===CANNON||t===PAWN){
  const same=[]
  for(let r=0;r<10;r++)if(pos.b[sqOf(r,c0)]===pc)same.push(r)
  if(same.length>1){
   if(sd===1)same.reverse()
   const k=same.indexOf(r0),m=same.length
   const word=m===2?(k?'-':'+'):m===3?'+.-'[k]:'abcde'[k]
   let stacked=false
   if(t===PAWN){
    for(let c=0;c<9&&!stacked;c++){
     if(c===c0)continue
     let cnt=0
     for(let r=0;r<10;r++)if(pos.b[sqOf(r,c)]===pc)cnt++
     if(cnt>1)stacked=true
    }
   }
   head=stacked?word+file(c0):name+word
  }
 }
 if(ahead===0)return head+'='+file(c1)
 const dir=ahead>0?'+':'-'
 if(t===KNIGHT||t===ADVISOR||t===BISHOP)return head+dir+file(c1)
 return head+dir+Math.abs(ahead)
}
// 存档用的坐标记法：列 a..i，行 0..9 从红方底线数起，例如 h2e2
const iccs=mv=>{
 const s=mv&255,d=mv>>8
 return 'abcdefghi'[colOf(s)]+(9-rowOf(s))+'abcdefghi'[colOf(d)]+(9-rowOf(d))
}
function parseIccs(str){
 const m=/^([a-i])([0-9])([a-i])([0-9])$/.exec(String(str))
 if(!m)return 0
 const f=(c,r)=>sqOf(9-+r,'abcdefghi'.indexOf(c))
 return MOVE(f(m[1],m[2]),f(m[3],m[4]))
}

// ---------- 搜索 ----------
const TT_BITS=18,TT_SIZE=1<<TT_BITS,TT_MASK=TT_SIZE-1
const ttLock=new Int32Array(TT_SIZE),ttMv=new Int32Array(TT_SIZE),ttScore=new Int16Array(TT_SIZE)
const ttDepth=new Int8Array(TT_SIZE),ttFlag=new Uint8Array(TT_SIZE)
const F_ALPHA=1,F_BETA=2,F_EXACT=3
const MAX_PLY=64
const moveBufs=Array.from({length:MAX_PLY+2},()=>new Int32Array(256))
const scoreBufs=Array.from({length:MAX_PLY+2},()=>new Int32Array(256))
const history=new Int32Array(65536)
const killers=new Int32Array((MAX_PLY+2)*2)

function search(pos,opt={}){
 const ms=opt.ms||600,maxDepth=opt.depth||MAX_PLY-4,noise=opt.noise|0
 const nSeed=(opt.seed===undefined?Math.random()*0x7fffffff:opt.seed)|0
 const start=now(),deadline=start+ms
 let nodes=0,stop=false
 ttLock.fill(0);ttDepth.fill(0);ttFlag.fill(0);ttMv.fill(0);history.fill(0);killers.fill(0)

 const evaluate=()=>{
  let v=pos.vl[pos.sd]-pos.vl[pos.sd^1]+3
  if(noise){
   const h=Math.imul(pos.key^nSeed,0x2c1b3c6d)>>>16
   v+=h%(2*noise+1)-noise
  }
  return v
 }
 const timeUp=()=>{
  if((++nodes&1023)===0&&now()>deadline)stop=true
  return stop
 }
 function quiesce(alpha,beta,ply){
  if(timeUp())return 0
  if(ply>0&&pos.repeated())return 0
  if(ply>=MAX_PLY)return evaluate()
  const inChk=pos.inCheck()
  let best=-MATE+ply
  if(!inChk){
   const stand=evaluate()
   if(stand>=beta)return stand
   best=stand
   if(stand>alpha)alpha=stand
  }
  const buf=moveBufs[ply],sc=scoreBufs[ply],b=pos.b
  const n=pos.gen(buf,0,!inChk)
  for(let i=0;i<n;i++){
   const mv=buf[i],cap=b[mv>>8]
   sc[i]=cap?MVV[cap&7]*16-MVV[b[mv&255]&7]+100000:history[mv]
  }
  for(let i=0;i<n;i++){
   let bi=i
   for(let j=i+1;j<n;j++)if(sc[j]>sc[bi])bi=j
   const mv=buf[bi];buf[bi]=buf[i];buf[i]=mv
   const s0=sc[bi];sc[bi]=sc[i];sc[i]=s0
   if(!pos.make(mv))continue
   const v=-quiesce(-beta,-alpha,ply+1)
   pos.unmake()
   if(stop)return 0
   if(v>best){
    best=v
    if(v>alpha){alpha=v;if(v>=beta)return v}
   }
  }
  return best
 }
 function ttProbe(depth,alpha,beta,ply,out){
  const i=pos.key&TT_MASK
  if(ttLock[i]!==pos.lock||!ttFlag[i])return null
  out.mv=ttMv[i]
  if(ttDepth[i]<depth)return null
  let s=ttScore[i]
  if(s>WIN)s-=ply;else if(s<-WIN)s+=ply
  const f=ttFlag[i]
  if(f===F_EXACT)return s
  if(f===F_BETA&&s>=beta)return s
  if(f===F_ALPHA&&s<=alpha)return s
  return null
 }
 function ttStore(depth,flag,score,mv,ply){
  const i=pos.key&TT_MASK
  if(ttLock[i]===pos.lock&&ttDepth[i]>depth&&ttFlag[i])return
  if(score>WIN)score+=ply;else if(score<-WIN)score-=ply
  ttLock[i]=pos.lock;ttDepth[i]=depth;ttFlag[i]=flag;ttScore[i]=score;ttMv[i]=mv
 }
 const probe={mv:0}
 function alphaBeta(alpha,beta,depth,ply,allowNull){
  if(ply>0){
   if(pos.repeated()||pos.clock()>=120||!pos.atk[0]&&!pos.atk[1])return 0
   // 杀棋距离裁剪
   if(-MATE+ply>=beta)return -MATE+ply
  }
  const inChk=pos.inCheck()
  if(inChk)depth++
  if(depth<=0)return quiesce(alpha,beta,ply)
  if(timeUp())return 0
  if(ply>=MAX_PLY)return evaluate()
  probe.mv=0
  const hit=ttProbe(depth,alpha,beta,ply,probe)
  const hashMv=probe.mv
  if(hit!==null&&ply>0)return hit
  const pv=beta-alpha>1
  // 空着裁剪：对方连走两步也压不住，就不用细算
  if(allowNull&&!pv&&!inChk&&depth>=3&&ply>0&&pos.atk[pos.sd]>1&&evaluate()>=beta){
   pos.nullMove()
   const v=-alphaBeta(-beta,-beta+1,depth-3,ply+1,false)
   pos.undoNull()
   if(stop)return 0
   if(v>=beta)return v>WIN?beta:v
  }
  const buf=moveBufs[ply],sc=scoreBufs[ply],b=pos.b
  const n=pos.gen(buf,0,false)
  const k0=killers[ply*2],k1=killers[ply*2+1]
  for(let i=0;i<n;i++){
   const mv=buf[i],cap=b[mv>>8]
   sc[i]=mv===hashMv?1<<30:cap?(1<<28)+MVV[cap&7]*16-MVV[b[mv&255]&7]:mv===k0?(1<<27):mv===k1?(1<<27)-1:history[mv]
  }
  let best=-MATE+ply,bestMv=0,legal=0,flag=F_ALPHA
  for(let i=0;i<n;i++){
   let bi=i
   for(let j=i+1;j<n;j++)if(sc[j]>sc[bi])bi=j
   const mv=buf[bi];buf[bi]=buf[i];buf[i]=mv
   const s0=sc[bi];sc[bi]=sc[i];sc[i]=s0
   if(!pos.make(mv))continue
   legal++
   let v
   if(legal===1)v=-alphaBeta(-beta,-alpha,depth-1,ply+1,true)
   else{
    // 后面的着法：不将军、不吃子、排得靠后的先少算一层
    let r=0
    if(depth>=3&&legal>4&&!inChk&&!pos.hCap[pos.n]&&!pos.inCheck()&&mv!==k0&&mv!==k1)r=1
    v=-alphaBeta(-alpha-1,-alpha,depth-1-r,ply+1,true)
    if(v>alpha&&r&&!stop)v=-alphaBeta(-alpha-1,-alpha,depth-1,ply+1,true)
    if(v>alpha&&v<beta&&!stop)v=-alphaBeta(-beta,-alpha,depth-1,ply+1,true)
   }
   pos.unmake()
   if(stop)return 0
   if(v>best){
    best=v;bestMv=mv
    if(v>alpha){
     alpha=v;flag=F_EXACT
     if(ply===0)rootBest=mv
     if(v>=beta){
      flag=F_BETA
      if(!b[mv>>8]){
       history[mv]+=depth*depth
       if(killers[ply*2]!==mv){killers[ply*2+1]=killers[ply*2];killers[ply*2]=mv}
      }
      break
     }
    }
   }
  }
  // 无子可走：将死或困毙，都算输
  if(!legal)return -MATE+ply
  ttStore(depth,flag,best,bestMv,ply)
  return best
 }

 let rootBest=0,best=0,bestScore=0,depthDone=0
 const legal=pos.legalMoves()
 if(!legal.length)return{move:0,score:-MATE,depth:0,nodes:0,ms:0}
 if(legal.length===1)return{move:legal[0],score:0,depth:0,nodes:0,ms:0}
 best=legal[0]
 for(let d=1;d<=maxDepth;d++){
  rootBest=0
  const v=alphaBeta(-MATE,MATE,d,0,false)
  if(rootBest)best=rootBest
  if(stop)break
  bestScore=v;depthDone=d
  if(Math.abs(v)>WIN&&MATE-Math.abs(v)<=d)break
  if(now()-start>ms*.45)break
 }
 return{move:best,score:bestScore,depth:depthDone,nodes,ms:Math.round(now()-start)}
}

const LEVELS={easy:{ms:150,depth:2,noise:45},normal:{ms:600,noise:4}}
function think(pos,level){
 const o=LEVELS[level]||LEVELS.normal
 return search(pos,{ms:o.ms,depth:o.depth,noise:o.noise}).move
}

function perft(pos,depth){
 if(depth===0)return 1
 const buf=new Int32Array(256),n=pos.gen(buf,0,false)
 let total=0
 for(let i=0;i<n;i++){
  if(!pos.make(buf[i]))continue
  total+=depth===1?1:perft(pos,depth-1)
  pos.unmake()
 }
 return total
}

return{Pos,START_FEN,KING,ADVISOR,BISHOP,KNIGHT,ROOK,CANNON,PAWN,NAME_RED,NAME_BLACK,
 sqOf,rowOf,colOf,SRC,DST,MOVE,result,notation,wxf,iccs,parseIccs,search,think,perft,LEVELS,MATE,WIN}
})()
if(typeof module!=='undefined')module.exports=XiangqiGen
