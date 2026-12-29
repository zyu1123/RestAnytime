// 国际象棋：规则（走法生成、将死、各种和棋、记谱）和电脑棋手。纯逻辑，不依赖页面，可在 node 里直接测试。
// 棋盘用 0x88 表示：格子编号 = 行 × 16 + 列，a1 = 0，h1 = 7，a8 = 112；编号 & 0x88 不为 0 就是出界。
// 棋子：兵 1 马 2 象 3 车 4 后 5 王 6，黑子再加 8。
const ChessGen=(()=>{
"use strict"
const PAWN=1,KNIGHT=2,BISHOP=3,ROOK=4,QUEEN=5,KING=6
const EP=1,CASTLE=2,DOUBLE=4 // 走法标记：吃过路兵 / 王车易位 / 兵走两格
const N_OFF=[-33,-31,-18,-14,14,18,31,33],K_OFF=[-17,-16,-15,-1,1,15,16,17]
const B_OFF=[-17,-15,15,17],R_OFF=[-16,-1,1,16]
const START='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const now=typeof performance!=='undefined'?()=>performance.now():()=>Date.now()

// 走法是一个整数：起点 | 终点<<7 | 升变成的兵种<<14 | 标记<<17
const mk=(from,to,promo=0,flag=0)=>from|to<<7|promo<<14|flag<<17
const FROM=m=>m&127,TO=m=>m>>7&127,PROMO=m=>m>>14&7,FLAG=m=>m>>17
const sqName=s=>'abcdefgh'[s&7]+((s>>4)+1)
const sqParse=t=>/^[a-h][1-8]$/.test(t)?(t.charCodeAt(1)-49)*16+t.charCodeAt(0)-97:-1

// ---------- Zobrist 哈希（两个 32 位整数），用来判重复局面和置换表 ----------
let seed=0x2545f491
const rnd=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return seed|0}
const ZPL=new Int32Array(16*128),ZPH=new Int32Array(16*128)
for(let i=0;i<ZPL.length;i++){ZPL[i]=rnd();ZPH[i]=rnd()}
const ZCL=new Int32Array(16),ZCH=new Int32Array(16)
for(let i=1;i<16;i++){ZCL[i]=rnd();ZCH[i]=rnd()}
const ZEL=new Int32Array(8),ZEH=new Int32Array(8)
for(let i=0;i<8;i++){ZEL[i]=rnd();ZEH[i]=rnd()}
const ZSL=rnd(),ZSH=rnd()
// 王车易位权：王或车离开（或车被吃）就失去对应的权利
const CMASK=new Uint8Array(128).fill(15)
CMASK[0]=13;CMASK[4]=12;CMASK[7]=14;CMASK[112]=7;CMASK[116]=3;CMASK[119]=11

class Pos{
 constructor(){
  this.b=new Int8Array(128)
  this.side=0;this.castle=0;this.ep=-1;this.half=0;this.full=1
  this.king=[-1,-1];this.hl=0;this.hh=0
  this.u=[] // 每走一步记 7 个数：走法、被吃的子、易位权、过路兵格、半回合数、哈希
 }
 // ----- 局面 <-> FEN -----
 static fromFEN(fen){
  const p=new Pos(),parts=String(fen).trim().split(/\s+/),rows=(parts[0]||'').split('/')
  if(rows.length!==8)throw new Error('bad fen')
  for(let r=0;r<8;r++){
   let f=0
   for(const ch of rows[r]){
    if(/[1-8]/.test(ch)){f+=+ch;continue}
    const t='pnbrqk'.indexOf(ch.toLowerCase())
    if(t<0||f>7)throw new Error('bad fen')
    const sq=(7-r)*16+f,pc=t+1+(ch===ch.toLowerCase()?8:0)
    p.b[sq]=pc
    if(t===5)p.king[pc>>3]=sq
    f++
   }
   if(f!==8)throw new Error('bad fen')
  }
  if(p.king[0]<0||p.king[1]<0)throw new Error('bad fen')
  p.side=parts[1]==='b'?1:0
  const c=parts[2]||'-'
  p.castle=(c.includes('K')?1:0)|(c.includes('Q')?2:0)|(c.includes('k')?4:0)|(c.includes('q')?8:0)
  // 没有王或车在原位的易位权直接作废
  if(p.b[4]!==KING)p.castle&=~3
  if(p.b[7]!==ROOK)p.castle&=~1
  if(p.b[0]!==ROOK)p.castle&=~2
  if(p.b[116]!==KING+8)p.castle&=~12
  if(p.b[119]!==ROOK+8)p.castle&=~4
  if(p.b[112]!==ROOK+8)p.castle&=~8
  p.ep=parts[3]&&parts[3]!=='-'?sqParse(parts[3]):-1
  p.half=+parts[4]||0;p.full=+parts[5]||1
  p.rehash()
  return p
 }
 fen(){
  let s=''
  for(let r=7;r>=0;r--){
   let e=0
   for(let f=0;f<8;f++){
    const pc=this.b[r*16+f]
    if(!pc){e++;continue}
    if(e){s+=e;e=0}
    const ch='.pnbrqk'[pc&7]
    s+=pc&8?ch:ch.toUpperCase()
   }
   if(e)s+=e
   if(r)s+='/'
  }
  const c=(this.castle&1?'K':'')+(this.castle&2?'Q':'')+(this.castle&4?'k':'')+(this.castle&8?'q':'')
  return s+' '+(this.side?'b':'w')+' '+(c||'-')+' '+(this.ep>=0?sqName(this.ep):'-')+' '+this.half+' '+this.full
 }
 // 过路兵格只在真有兵能吃的时候才算进哈希
 epAdj(){
  if(this.ep<0)return false
  const pawn=this.ep+(this.side?16:-16),mine=PAWN|this.side<<3
  return !((pawn-1)&0x88)&&this.b[pawn-1]===mine||!((pawn+1)&0x88)&&this.b[pawn+1]===mine
 }
 rehash(){
  let l=0,h=0
  for(let sq=0;sq<128;sq++){
   if(sq&0x88){sq+=7;continue}
   const pc=this.b[sq]
   if(pc){l^=ZPL[pc*128+sq];h^=ZPH[pc*128+sq]}
  }
  l^=ZCL[this.castle];h^=ZCH[this.castle]
  if(this.side){l^=ZSL;h^=ZSH}
  if(this.epAdj()){l^=ZEL[this.ep&7];h^=ZEH[this.ep&7]}
  this.hl=l;this.hh=h
 }
 // ----- 某格是否被 by 方攻击 -----
 attacked(sq,by){
  const b=this.b,c=by<<3
  if(by){
   if(!((sq+15)&0x88)&&b[sq+15]===9||!((sq+17)&0x88)&&b[sq+17]===9)return true
  }else{
   if(!((sq-15)&0x88)&&b[sq-15]===1||!((sq-17)&0x88)&&b[sq-17]===1)return true
  }
  const kn=KNIGHT|c,kg=KING|c,bi=BISHOP|c,ro=ROOK|c,qu=QUEEN|c
  for(let i=0;i<8;i++){
   let s=sq+N_OFF[i]
   if(!(s&0x88)&&b[s]===kn)return true
   s=sq+K_OFF[i]
   if(!(s&0x88)&&b[s]===kg)return true
  }
  for(let i=0;i<4;i++){
   let o=B_OFF[i],s=sq+o
   while(!(s&0x88)){
    const p=b[s]
    if(p){if(p===bi||p===qu)return true;break}
    s+=o
   }
   o=R_OFF[i];s=sq+o
   while(!(s&0x88)){
    const p=b[s]
    if(p){if(p===ro||p===qu)return true;break}
    s+=o
   }
  }
  return false
 }
 inCheck(){return this.attacked(this.king[this.side],this.side^1)}
 // ----- 伪合法走法（还没检查走完后自己的王是否被将）；caps=true 时只要吃子和升后 -----
 gen(caps=false){
  const b=this.b,us=this.side,them=us^1,out=[]
  for(let sq=0;sq<120;sq++){
   if(sq&0x88){sq+=7;continue}
   const p=b[sq]
   if(!p||p>>3!==us)continue
   const t=p&7
   if(t===PAWN){
    const dir=us?-16:16,to=sq+dir,last=us?0:7,promo=(to>>4)===last
    if(!(to&0x88)&&!b[to]){
     if(promo){
      out.push(mk(sq,to,QUEEN))
      if(!caps)out.push(mk(sq,to,KNIGHT),mk(sq,to,ROOK),mk(sq,to,BISHOP))
     }else if(!caps){
      out.push(mk(sq,to))
      if((sq>>4)===(us?6:1)&&!b[to+dir])out.push(mk(sq,to+dir,0,DOUBLE))
     }
    }
    for(let k=-1;k<=1;k+=2){
     const c=to+k
     if(c&0x88)continue
     const q=b[c]
     if(q&&q>>3===them){
      if(promo){
       out.push(mk(sq,c,QUEEN))
       if(!caps)out.push(mk(sq,c,KNIGHT),mk(sq,c,ROOK),mk(sq,c,BISHOP))
      }else out.push(mk(sq,c))
     }else if(c===this.ep)out.push(mk(sq,c,0,EP))
    }
   }else if(t===KNIGHT||t===KING){
    const offs=t===KNIGHT?N_OFF:K_OFF
    for(let i=0;i<8;i++){
     const to=sq+offs[i]
     if(to&0x88)continue
     const q=b[to]
     if(q?q>>3===them:!caps)out.push(mk(sq,to))
    }
    if(t===KING&&!caps&&this.castle){
     const base=us?112:0,cr=this.castle>>(us*2)
     if(sq===base+4){
      if(cr&1&&!b[base+5]&&!b[base+6]&&b[base+7]===(ROOK|us<<3)
       &&!this.attacked(base+4,them)&&!this.attacked(base+5,them)&&!this.attacked(base+6,them))out.push(mk(sq,base+6,0,CASTLE))
      if(cr&2&&!b[base+3]&&!b[base+2]&&!b[base+1]&&b[base]===(ROOK|us<<3)
       &&!this.attacked(base+4,them)&&!this.attacked(base+3,them)&&!this.attacked(base+2,them))out.push(mk(sq,base+2,0,CASTLE))
     }
    }
   }else{
    const dirs=t===QUEEN?8:4
    for(let i=0;i<dirs;i++){
     const o=t===ROOK?R_OFF[i]:t===BISHOP?B_OFF[i]:i<4?B_OFF[i]:R_OFF[i-4]
     let to=sq+o
     while(!(to&0x88)){
      const q=b[to]
      if(q){if(q>>3===them)out.push(mk(sq,to));break}
      if(!caps)out.push(mk(sq,to))
      to+=o
     }
    }
   }
  }
  return out
 }
 // 合法走法
 legal(){
  const out=[]
  for(const m of this.gen()){
   this.make(m)
   if(!this.attacked(this.king[this.side^1],this.side))out.push(m)
   this.unmake()
  }
  return out
 }
 // ----- 走子 / 退回 -----
 make(m){
  const b=this.b,us=this.side,from=FROM(m),to=TO(m),promo=PROMO(m),flag=FLAG(m)
  const p=b[from],capSq=flag&EP?to+(us?16:-16):to,cap=b[capSq]
  let l=this.hl,h=this.hh
  this.u.push(m,cap,this.castle,this.ep,this.half,l,h)
  if(this.epAdj()){l^=ZEL[this.ep&7];h^=ZEH[this.ep&7]}
  b[from]=0;l^=ZPL[p*128+from];h^=ZPH[p*128+from]
  if(cap){b[capSq]=0;l^=ZPL[cap*128+capSq];h^=ZPH[cap*128+capSq]}
  const np=promo?promo|us<<3:p
  b[to]=np;l^=ZPL[np*128+to];h^=ZPH[np*128+to]
  if(flag&CASTLE){
   const rf=to>from?from+3:from-4,rt=to>from?from+1:from-1,r=b[rf]
   b[rf]=0;b[rt]=r
   l^=ZPL[r*128+rf]^ZPL[r*128+rt];h^=ZPH[r*128+rf]^ZPH[r*128+rt]
  }
  if((p&7)===KING)this.king[us]=to
  l^=ZCL[this.castle];h^=ZCH[this.castle]
  this.castle&=CMASK[from]&CMASK[to]
  l^=ZCL[this.castle];h^=ZCH[this.castle]
  this.ep=flag&DOUBLE?from+(us?-16:16):-1
  this.half=(p&7)===PAWN||cap?0:this.half+1
  if(us)this.full++
  this.side=us^1;l^=ZSL;h^=ZSH
  if(this.epAdj()){l^=ZEL[this.ep&7];h^=ZEH[this.ep&7]}
  this.hl=l;this.hh=h
 }
 unmake(){
  const u=this.u,n=u.length-7,m=u[n]
  this.side^=1
  if(m){
   const b=this.b,us=this.side,from=FROM(m),to=TO(m),flag=FLAG(m),cap=u[n+1]
   const p=b[to]
   b[from]=PROMO(m)?PAWN|us<<3:p
   if(flag&EP){b[to]=0;b[to+(us?16:-16)]=cap}
   else b[to]=cap
   if(flag&CASTLE){
    const rf=to>from?from+3:from-4,rt=to>from?from+1:from-1
    b[rf]=b[rt];b[rt]=0
   }
   if((p&7)===KING)this.king[us]=from
   if(us)this.full--
  }
  this.castle=u[n+2];this.ep=u[n+3];this.half=u[n+4];this.hl=u[n+5];this.hh=u[n+6]
  u.length=n
 }
 // 空着（只给搜索用）：半回合数清零，免得跨过空着去判重复
 makeNull(){
  let l=this.hl,h=this.hh
  this.u.push(0,0,this.castle,this.ep,this.half,l,h)
  if(this.epAdj()){l^=ZEL[this.ep&7];h^=ZEH[this.ep&7]}
  this.ep=-1;this.half=0;this.side^=1
  this.hl=l^ZSL;this.hh=h^ZSH
 }
 // 搜索里：当前局面在最近一次不可逆的走子之后出现过
 repeated(){
  const u=this.u,n=u.length/7
  for(let k=n-4,stop=n-this.half;k>=stop&&k>=0;k-=2){
   if(u[k*7+5]===this.hl&&u[k*7+6]===this.hh)return true
  }
  return false
 }
 // ----- 判和用的局面键：过路兵只在确实能合法吃时才算 -----
 repKey(){
  let l=this.hl,h=this.hh
  if(this.epAdj()&&!this.legal().some(m=>FLAG(m)&EP)){l^=ZEL[this.ep&7];h^=ZEH[this.ep&7]}
  return l+':'+h
 }
 // 双方都不可能将死对方：王对王、王加一个轻子对王、只剩同色格的象
 insufficient(){
  let minors=0,knights=0,colors=0
  for(let sq=0;sq<120;sq++){
   if(sq&0x88){sq+=7;continue}
   const t=this.b[sq]&7
   if(t===PAWN||t===ROOK||t===QUEEN)return false
   if(t===KNIGHT){knights++;minors++}
   else if(t===BISHOP){minors++;colors|=1<<(((sq>>4)+(sq&7))&1)}
  }
  return minors<=1||!knights&&colors!==3
 }
}

// ---------- 记谱（简式代数记谱法） ----------
const LETTER=['','','N','B','R','Q','K']
function san(pos,m,legal=pos.legal()){
 const from=FROM(m),to=TO(m),p=pos.b[from],t=p&7
 let s
 if(FLAG(m)&CASTLE)s=to>from?'O-O':'O-O-O'
 else{
  const cap=!!pos.b[to]||!!(FLAG(m)&EP)
  if(t===PAWN){
   s=(cap?'abcdefgh'[from&7]+'x':'')+sqName(to)
   if(PROMO(m))s+='='+LETTER[PROMO(m)]
  }else{
   let same=false,file=false,rank=false
   for(const o of legal){
    const f=FROM(o)
    if(o===m||f===from||TO(o)!==to||(pos.b[f]&7)!==t)continue
    same=true
    if((f&7)===(from&7))file=true
    if((f>>4)===(from>>4))rank=true
   }
   let d=''
   if(same)d=!file?'abcdefgh'[from&7]:!rank?String((from>>4)+1):sqName(from)
   s=LETTER[t]+d+(cap?'x':'')+sqName(to)
  }
 }
 pos.make(m)
 if(pos.inCheck())s+=pos.legal().length?'+':'#'
 pos.unmake()
 return s
}
const uci=m=>sqName(FROM(m))+sqName(TO(m))+(PROMO(m)?'..nbrq'[PROMO(m)]:'')
function parseUci(pos,str,legal=pos.legal()){
 return legal.find(m=>uci(m)===str)||0
}

// ---------- 一局棋：走法、记谱、判胜负 ----------
class Game{
 constructor(fen=START){
  this.pos=Pos.fromFEN(fen)
  this.moves=[];this.sans=[];this.keys=[this.pos.repKey()]
  this._legal=null
 }
 legal(){return this._legal||(this._legal=this.pos.legal())}
 play(m){
  const legal=this.legal()
  if(!legal.includes(m))return false
  this.sans.push(san(this.pos,m,legal))
  this.moves.push(m)
  this.pos.make(m);this._legal=null
  this.keys.push(this.pos.repKey())
  return true
 }
 undo(){
  if(!this.moves.length)return false
  this.moves.pop();this.sans.pop();this.keys.pop()
  this.pos.unmake();this._legal=null
  return true
 }
 // {over, winner: 'w' | 'b' | null, reason: mate / stalemate / material / fifty / repetition}
 status(){
  const pos=this.pos,legal=this.legal()
  if(!legal.length){
   if(pos.inCheck())return{over:true,winner:pos.side?'w':'b',reason:'mate'}
   return{over:true,winner:null,reason:'stalemate'}
  }
  if(pos.insufficient())return{over:true,winner:null,reason:'material'}
  if(pos.half>=100)return{over:true,winner:null,reason:'fifty'}
  const k=this.keys[this.keys.length-1]
  let n=0
  for(let i=this.keys.length-1;i>=0;i--)if(this.keys[i]===k)n++
  if(n>=3)return{over:true,winner:null,reason:'repetition'}
  return{over:false,winner:null,reason:''}
 }
}

// ---------- 走法数量检验 ----------
function perft(pos,depth){
 if(!depth)return 1
 let n=0
 for(const m of pos.gen()){
  pos.make(m)
  if(!pos.attacked(pos.king[pos.side^1],pos.side))n+=depth===1?1:perft(pos,depth-1)
  pos.unmake()
 }
 return n
}

// ============================================================
// 电脑棋手：迭代加深的 alpha-beta（PVS + 置换表 + 空着 + 后期走法减深），静态搜索只看吃子；
// 局面评估 = 子力 + 位置表（开局/残局两套，按剩余子力插值）+ 兵形 + 双象 + 车占开放线。
// ============================================================
const VAL_MG=[0,100,320,330,500,950,0],VAL_EG=[0,120,300,320,540,990,0],PHASE=[0,0,1,1,2,4,0]
// 位置表：按白方看棋盘的样子写（第一行是第 8 横线）
const T_PAWN_MG=[
   0,  0,  0,  0,  0,  0,  0,  0,
  40, 45, 45, 50, 50, 45, 45, 40,
  10, 15, 20, 30, 30, 20, 15, 10,
   4,  6, 12, 24, 24, 12,  6,  4,
   0,  0,  8, 20, 20,  4,  0,  0,
   4, -2, -6,  4,  4, -6, -2,  4,
   4,  8,  8,-16,-16,  8,  8,  4,
   0,  0,  0,  0,  0,  0,  0,  0]
const T_PAWN_EG=[
   0,  0,  0,  0,  0,  0,  0,  0,
  90, 90, 85, 80, 80, 85, 90, 90,
  55, 55, 50, 45, 45, 50, 55, 55,
  30, 30, 25, 20, 20, 25, 30, 30,
  15, 15, 12, 10, 10, 12, 15, 15,
   5,  5,  5,  5,  5,  5,  5,  5,
   0,  0,  0,  0,  0,  0,  0,  0,
   0,  0,  0,  0,  0,  0,  0,  0]
const T_KNIGHT=[
 -50,-40,-30,-30,-30,-30,-40,-50,
 -40,-20,  0,  0,  0,  0,-20,-40,
 -30,  0, 10, 15, 15, 10,  0,-30,
 -30,  5, 15, 20, 20, 15,  5,-30,
 -30,  0, 15, 20, 20, 15,  0,-30,
 -30,  5, 10, 15, 15, 10,  5,-30,
 -40,-20,  0,  5,  5,  0,-20,-40,
 -50,-35,-30,-30,-30,-30,-35,-50]
const T_BISHOP=[
 -20,-10,-10,-10,-10,-10,-10,-20,
 -10,  0,  0,  0,  0,  0,  0,-10,
 -10,  0,  5, 10, 10,  5,  0,-10,
 -10,  5,  5, 10, 10,  5,  5,-10,
 -10,  0, 10, 10, 10, 10,  0,-10,
 -10, 10, 10, 10, 10, 10, 10,-10,
 -10,  5,  0,  0,  0,  0,  5,-10,
 -20,-10,-12,-10,-10,-12,-10,-20]
const T_ROOK=[
   0,  0,  0,  0,  0,  0,  0,  0,
   5, 10, 10, 10, 10, 10, 10,  5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
   0,  0,  0,  5,  5,  0,  0,  0]
const T_QUEEN=[
 -20,-10,-10, -5, -5,-10,-10,-20,
 -10,  0,  0,  0,  0,  0,  0,-10,
 -10,  0,  5,  5,  5,  5,  0,-10,
  -5,  0,  5,  5,  5,  5,  0, -5,
   0,  0,  5,  5,  5,  5,  0, -5,
 -10,  5,  5,  5,  5,  5,  0,-10,
 -10,  0,  5,  0,  0,  0,  0,-10,
 -20,-10,-10, -5, -5,-10,-10,-20]
const T_KING_MG=[
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -30,-40,-40,-50,-50,-40,-40,-30,
 -20,-30,-30,-40,-40,-30,-30,-20,
 -10,-20,-20,-20,-20,-20,-20,-10,
  15, 15,  0,-10,-10,  0, 20, 15,
  20, 30, 10,  0,  0, 10, 30, 20]
const T_KING_EG=[
 -50,-40,-30,-20,-20,-30,-40,-50,
 -30,-20,-10,  0,  0,-10,-20,-30,
 -30,-10, 20, 30, 30, 20,-10,-30,
 -30,-10, 30, 40, 40, 30,-10,-30,
 -30,-10, 30, 40, 40, 30,-10,-30,
 -30,-10, 20, 30, 30, 20,-10,-30,
 -30,-30,  0,  0,  0,  0,-30,-30,
 -50,-30,-30,-30,-30,-30,-30,-50]
// 展开成 [棋子 * 128 + 格子] 的查表（已含子力价值）
const PMG=new Int16Array(16*128),PEG=new Int16Array(16*128)
;(()=>{
 const mg=[null,T_PAWN_MG,T_KNIGHT,T_BISHOP,T_ROOK,T_QUEEN,T_KING_MG]
 const eg=[null,T_PAWN_EG,T_KNIGHT,T_BISHOP,T_ROOK,T_QUEEN,T_KING_EG]
 for(let t=1;t<=6;t++)for(let sq=0;sq<128;sq++){
  if(sq&0x88)continue
  const r=sq>>4,f=sq&7
  PMG[t*128+sq]=VAL_MG[t]+mg[t][(7-r)*8+f];PEG[t*128+sq]=VAL_EG[t]+eg[t][(7-r)*8+f]
  PMG[(t+8)*128+sq]=VAL_MG[t]+mg[t][r*8+f];PEG[(t+8)*128+sq]=VAL_EG[t]+eg[t][r*8+f]
 }
})()
const PASSED_MG=[0,5,8,12,20,35,55,0],PASSED_EG=[0,10,15,25,40,65,100,0]
const centerDist=sq=>Math.max(3-(sq>>4),(sq>>4)-4,0)+Math.max(3-(sq&7),(sq&7)-4,0)

// 静态评估，返回走棋方的得分（厘兵）
const wMin=new Int8Array(10),wMax=new Int8Array(10),bMin=new Int8Array(10),bMax=new Int8Array(10)
const wCnt=new Int8Array(10),bCnt=new Int8Array(10)
function evaluate(pos){
 const b=pos.b
 let mg=0,eg=0,phase=0,wb=0,bb=0,wMat=0,bMat=0,wPawns=0,bPawns=0
 wMin.fill(9);wMax.fill(-1);bMin.fill(9);bMax.fill(-1);wCnt.fill(0);bCnt.fill(0)
 for(let sq=0;sq<120;sq++){
  if(sq&0x88){sq+=7;continue}
  const p=b[sq]
  if(!p)continue
  const t=p&7,i=p*128+sq
  phase+=PHASE[t]
  if(p<8){
   mg+=PMG[i];eg+=PEG[i]
   if(t===PAWN){const f=(sq&7)+1,r=sq>>4;wCnt[f]++;if(r<wMin[f])wMin[f]=r;if(r>wMax[f])wMax[f]=r;wPawns++}
   else{wMat+=VAL_MG[t];if(t===BISHOP)wb++}
  }else{
   mg-=PMG[i];eg-=PEG[i]
   if(t===PAWN){const f=(sq&7)+1,r=sq>>4;bCnt[f]++;if(r<bMin[f])bMin[f]=r;if(r>bMax[f])bMax[f]=r;bPawns++}
   else{bMat+=VAL_MG[t];if(t===BISHOP)bb++}
  }
 }
 // 兵形：叠兵、孤兵、通路兵
 for(let f=1;f<=8;f++){
  if(wCnt[f]){
   if(wCnt[f]>1){mg-=10*(wCnt[f]-1);eg-=20*(wCnt[f]-1)}
   if(!wCnt[f-1]&&!wCnt[f+1]){mg-=10*wCnt[f];eg-=12*wCnt[f]}
   const r=wMax[f]
   if(bMax[f-1]<=r&&bMax[f]<=r&&bMax[f+1]<=r){mg+=PASSED_MG[r];eg+=PASSED_EG[r]}
  }
  if(bCnt[f]){
   if(bCnt[f]>1){mg+=10*(bCnt[f]-1);eg+=20*(bCnt[f]-1)}
   if(!bCnt[f-1]&&!bCnt[f+1]){mg+=10*bCnt[f];eg+=12*bCnt[f]}
   const r=bMin[f]
   if(wMin[f-1]>=r&&wMin[f]>=r&&wMin[f+1]>=r){mg-=PASSED_MG[7-r];eg-=PASSED_EG[7-r]}
  }
 }
 // 车在开放线 / 半开放线
 for(let sq=0;sq<120;sq++){
  if(sq&0x88){sq+=7;continue}
  const p=b[sq]
  if((p&7)!==ROOK)continue
  const f=(sq&7)+1
  if(p<8){if(!wCnt[f])mg+=bCnt[f]?10:20}
  else if(!bCnt[f])mg-=wCnt[f]?10:20
 }
 if(wb>=2){mg+=30;eg+=45}
 if(bb>=2){mg-=30;eg-=45}
 if(phase>24)phase=24
 let s=(mg*phase+eg*(24-phase))/24|0
 // 残局收官：优势方把对方的王往边上赶、自己的王靠过去
 const wk=pos.king[0],bk=pos.king[1]
 const kd=Math.abs((wk>>4)-(bk>>4))+Math.abs((wk&7)-(bk&7))
 if(!bPawns&&wMat+wPawns*100>=bMat+400&&phase<=12)s+=24*centerDist(bk)+8*(14-kd)
 else if(!wPawns&&bMat+bPawns*100>=wMat+400&&phase<=12)s-=24*centerDist(wk)+8*(14-kd)
 // 没兵的一方只多一个轻子：赢不了，分数打折
 if(s>0&&!wPawns&&wMat-bMat<400)s>>=2
 else if(s<0&&!bPawns&&bMat-wMat<400)s=-((-s)>>2)
 return (pos.side?-s:s)+10
}

// ---------- 搜索 ----------
const MATE=30000,INF=32000,MAXPLY=64
const TT_SIZE=1<<18,TT_MASK=TT_SIZE-1
let ttKey=null,ttMove,ttScore,ttDepth,ttFlag
const killers=new Int32Array(MAXPLY*2),hist=new Int32Array(16*128)
let nodes=0,deadline=0,stop=false
const VAL=[0,100,320,330,500,950,2000]

function ttInit(){
 if(ttKey)return
 ttKey=new Int32Array(TT_SIZE);ttMove=new Int32Array(TT_SIZE);ttScore=new Int16Array(TT_SIZE)
 ttDepth=new Int8Array(TT_SIZE);ttFlag=new Uint8Array(TT_SIZE)
}
function clearTT(){if(ttKey){ttKey.fill(0);ttMove.fill(0);ttFlag.fill(0)}}
// 走法排序分：置换表里的最佳走法 > 吃子（值钱的被吃、便宜的去吃优先）> 杀手走法 > 历史分
function order(pos,moves,ttm,ply){
 const sc=new Int32Array(moves.length),b=pos.b
 for(let i=0;i<moves.length;i++){
  const m=moves[i]
  if(m===ttm){sc[i]=1<<30;continue}
  const victim=FLAG(m)&EP?PAWN:b[TO(m)]&7
  if(victim||PROMO(m))sc[i]=(1<<24)+VAL[victim]*16+VAL[PROMO(m)]-(b[FROM(m)]&7)
  else if(m===killers[ply*2])sc[i]=1<<23
  else if(m===killers[ply*2+1])sc[i]=(1<<23)-1
  else sc[i]=hist[b[FROM(m)]*128+TO(m)]
 }
 return sc
}
function pick(moves,sc,i){
 let best=i
 for(let j=i+1;j<moves.length;j++)if(sc[j]>sc[best])best=j
 if(best!==i){
  const m=moves[i];moves[i]=moves[best];moves[best]=m
  const s=sc[i];sc[i]=sc[best];sc[best]=s
 }
 return moves[i]
}
function tick(){
 if((++nodes&1023)===0&&now()>deadline)stop=true
 return stop
}
function quiesce(pos,alpha,beta,ply){
 if(tick())return 0
 const stand=evaluate(pos)
 if(stand>=beta)return stand
 if(stand>alpha)alpha=stand
 if(ply>=MAXPLY)return stand
 const moves=pos.gen(true),sc=order(pos,moves,0,ply)
 for(let i=0;i<moves.length;i++){
  const m=pick(moves,sc,i)
  const victim=FLAG(m)&EP?PAWN:pos.b[TO(m)]&7
  if(!PROMO(m)&&stand+VAL[victim]+200<alpha)continue
  pos.make(m)
  if(pos.attacked(pos.king[pos.side^1],pos.side)){pos.unmake();continue}
  const s=-quiesce(pos,-beta,-alpha,ply+1)
  pos.unmake()
  if(stop)return 0
  if(s>=beta)return s
  if(s>alpha)alpha=s
 }
 return alpha
}
const hasPieces=pos=>{
 const b=pos.b,us=pos.side
 for(let sq=0;sq<120;sq++){
  if(sq&0x88){sq+=7;continue}
  const p=b[sq]
  if(p&&p>>3===us&&(p&7)!==PAWN&&(p&7)!==KING)return true
 }
 return false
}
function negamax(pos,depth,alpha,beta,ply,nullOk){
 if(tick())return 0
 if(ply&&(pos.half>=100||pos.repeated()))return 0
 if(ply>=MAXPLY)return evaluate(pos)
 const check=pos.inCheck()
 if(check)depth++
 if(depth<=0)return quiesce(pos,alpha,beta,ply)
 // 置换表
 const idx=pos.hl&TT_MASK
 let ttm=0
 if(ttKey[idx]===pos.hh&&ttFlag[idx]){
  ttm=ttMove[idx]
  if(ply&&ttDepth[idx]>=depth){
   let s=ttScore[idx]
   if(s>MATE-500)s-=ply;else if(s<-MATE+500)s+=ply
   const f=ttFlag[idx]
   if(f===1||f===2&&s>=beta||f===3&&s<=alpha)return s
  }
 }
 const pv=beta-alpha>1
 // 空着裁剪：让对方连走两步还是够好，就不用细算了
 if(nullOk&&!pv&&!check&&depth>=3&&ply&&hasPieces(pos)&&evaluate(pos)>=beta){
  pos.makeNull()
  const s=-negamax(pos,depth-3,-beta,-beta+1,ply+1,false)
  pos.unmake()
  if(stop)return 0
  if(s>=beta)return s>MATE-500?beta:s
 }
 const moves=pos.gen(),sc=order(pos,moves,ttm,ply)
 const a0=alpha
 let best=-INF,bestMove=0,legal=0
 for(let i=0;i<moves.length;i++){
  const m=pick(moves,sc,i)
  const quiet=!pos.b[TO(m)]&&!PROMO(m)&&!(FLAG(m)&EP)
  pos.make(m)
  if(pos.attacked(pos.king[pos.side^1],pos.side)){pos.unmake();continue}
  legal++
  let s
  if(legal===1)s=-negamax(pos,depth-1,-beta,-alpha,ply+1,true)
  else{
   let r=0
   if(depth>=3&&legal>3&&quiet&&!check&&m!==killers[ply*2]&&m!==killers[ply*2+1]&&!pos.inCheck())r=legal>10&&depth>=5?2:1
   s=-negamax(pos,depth-1-r,-alpha-1,-alpha,ply+1,true)
   if(s>alpha&&r)s=-negamax(pos,depth-1,-alpha-1,-alpha,ply+1,true)
   if(s>alpha&&s<beta)s=-negamax(pos,depth-1,-beta,-alpha,ply+1,true)
  }
  pos.unmake()
  if(stop)return 0
  if(s>best){
   best=s;bestMove=m
   if(s>alpha){
    alpha=s
    if(s>=beta){
     if(quiet){
      if(killers[ply*2]!==m){killers[ply*2+1]=killers[ply*2];killers[ply*2]=m}
      const h=pos.b[FROM(m)]*128+TO(m)
      hist[h]+=depth*depth
      if(hist[h]>1<<20)for(let k=0;k<hist.length;k++)hist[k]>>=1
     }
     break
    }
   }
  }
 }
 if(!legal)return check?-MATE+ply:0
 let s=best
 if(s>MATE-500)s+=ply;else if(s<-MATE+500)s-=ply
 ttKey[idx]=pos.hh;ttMove[idx]=bestMove;ttScore[idx]=s;ttDepth[idx]=depth
 ttFlag[idx]=best>=beta?2:best>a0?1:3
 return best
}

// 难度：普通 = 0.6 秒内尽量算深；简单 = 只看两步、给每步加随机分，还会时不时看漏
const LEVELS={
 easy:{ms:150,depth:2,noise:90,blunder:.2},
 normal:{ms:570,depth:MAXPLY-4,noise:0,blunder:0}
}
// 返回 {move, score, depth, nodes, ms}；没有合法走法时 move = 0
function think(pos,level='normal',opt={}){
 const cfg=Object.assign({},LEVELS[level]||LEVELS.normal,opt)
 const rand=cfg.rand||Math.random
 ttInit()
 const t0=now()
 deadline=t0+cfg.ms;stop=false;nodes=0
 killers.fill(0);hist.fill(0)
 const root=pos.legal()
 if(!root.length)return{move:0,score:0,depth:0,nodes:0,ms:0}
 if(root.length===1)return{move:root[0],score:0,depth:0,nodes:0,ms:now()-t0}
 const scores=new Map(root.map(m=>[m,0]))
 let bestMove=root[0],bestScore=-INF,done=0
 // 简单：每一步都用完整窗口算出分数，再加噪声挑；偶尔只看一步（会漏掉对方的反击）
 if(cfg.noise){
  const depth=rand()<cfg.blunder?1:cfg.depth
  for(const m of root){
   pos.make(m)
   const s=-negamax(pos,depth-1,-INF,INF,1,true)
   pos.unmake()
   if(stop)break
   scores.set(m,s)
  }
  let pickMove=root[0],pickScore=-INF
  for(const m of root){
   const s=scores.get(m)+(scores.get(m)>MATE-500?1000:rand()*cfg.noise)
   if(s>pickScore){pickScore=s;pickMove=m}
  }
  return{move:pickMove,score:scores.get(pickMove),depth,nodes,ms:now()-t0}
 }
 // 普通：迭代加深，每一层用上一层的分数给根节点的走法排序
 for(let depth=1;depth<=cfg.depth;depth++){
  let alpha=-INF,iterBest=0,iterScore=-INF
  for(let i=0;i<root.length;i++){
   const m=root[i]
   pos.make(m)
   let s
   if(i===0)s=-negamax(pos,depth-1,-INF,-alpha,1,true)
   else{
    s=-negamax(pos,depth-1,-alpha-1,-alpha,1,true)
    if(!stop&&s>alpha)s=-negamax(pos,depth-1,-INF,-alpha,1,true)
   }
   pos.unmake()
   if(stop)break
   scores.set(m,i===0||s>alpha?s:-INF+1)
   if(s>alpha){alpha=s;iterBest=m;iterScore=s}
  }
  // 这一层没算完时，只要第一步（上一层的最佳）算完了，新找到的更好的走法也能用
  if(iterBest){bestMove=iterBest;bestScore=iterScore}
  if(stop)break
  done=depth
  root.sort((a,b)=>scores.get(b)-scores.get(a))
  if(MATE-Math.abs(bestScore)<=depth||now()-t0>cfg.ms*.45)break
 }
 return{move:bestMove,score:bestScore,depth:done,nodes,ms:now()-t0}
}

return{
 START,Pos,Game,perft,san,uci,parseUci,think,evaluate,clearTT,sqName,sqParse,
 FROM,TO,PROMO,FLAG,EP,CASTLE,DOUBLE,PAWN,KNIGHT,BISHOP,ROOK,QUEEN,KING
}
})()
if(typeof module!=='undefined')module.exports=ChessGen
