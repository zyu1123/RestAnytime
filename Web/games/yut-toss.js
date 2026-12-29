// 掷木棍的立体动画用到的计算：四根木棍抛出去怎么翻滚、怎么落地（简单的刚体模拟），以及一根木棍怎么画成像素图。
// 纯计算，不依赖页面，可在 node 里直接测试。刚体怎么转、怎么磕碰这些通用的部分在 lib/toss.js。
// 掷出几根平面朝上由 yut-gen.js 按概率先定好；这里只管找一次落稳后正好是那样的抛法，把全过程录下来交给界面播放。
const YutToss=(()=>{
"use strict"
const B=typeof RestAnytimeToss!=='undefined'?RestAnytimeToss:require('../lib/toss.js')
const {STEP,SL,CL,LIGHT,prng,axes,quatOf,spin,give,push,hit,tone}=B
const {sin,cos,abs,min,max,floor,hypot,atan2,sqrt,PI}=Math
const clamp=(x,a,b)=>max(a,min(b,x))

// ---------- 木棍 ----------
// 半圆柱：长 2A，半径 R。它自己的坐标里 x 顺着木棍，y 是平面朝的方向，z 横着；原点在重心，平面在 y=C 处
const A=1.1,R=.3,C=4*R/(3*PI)
// 转起来有多容易：绕长轴滚（KA）比两头翻跟头（KT）容易得多
const KA=18,KT=2.4
// 木棍互相碰撞时当成两头圆的细棒：半径 RHO，中间一段长 2H
const RHO=.27,H=A-RHO
const GRAVITY=48,LIMIT=1.5,BLEND=.2,CALM=.6
const AIR=.4,RUB=6.5,RUB_IN=.25

// 着地：最低点只可能是两头平面的四个角，或者圆面朝下时两头弧上的最低点
const low=new Float64Array(18)
function ground(d,t,hits){
 if(d.py>A+R)return false
 let n=0
 for(let e=-1;e<=1;e+=2){
  const ex=C*d.nx+e*A*d.ax,ey=C*d.ny+e*A*d.ay,ez=C*d.nz+e*A*d.az
  for(let k=-1;k<=1;k+=2){low[n++]=ex+k*R*d.sx;low[n++]=ey+k*R*d.sy;low[n++]=ez+k*R*d.sz}
  const h=hypot(d.ny,d.sy)
  if(d.ny>0&&h>1e-6){
   const f=R/h,u=d.ny*f,v=d.sy*f
   low[n++]=ex-u*d.nx-v*d.sx;low[n++]=ey-u*d.ny-v*d.sy;low[n++]=ez-u*d.nz-v*d.sz
  }
 }
 return B.ground(d,low,n,t,hits)
}
// 场地四周看不见的挡板：只拦往外跑的，从外面抛进来的不拦
function wall(d,e,t,hits,W,D){
 const rx=e*A*d.ax,ry=e*A*d.ay,rz=e*A*d.az
 for(let k=0;k<2;k++){
  const pos=k?d.pz+rz:d.px+rx,lim=(k?D:W)-R
  if(abs(pos)<=lim)continue
  const N=pos>0?-1:1,Nx=k?0:N,Nz=k?N:0
  if((d.vx+d.wy*rz-d.wz*ry)*Nx+(d.vz+d.wx*ry-d.wy*rx)*Nz>=0)continue
  if(k)d.pz-=pos+N*lim;else d.px-=pos+N*lim
  const j=hit(d,rx,ry,rz,Nx,0,Nz,.3)
  if(hits&&j>1.6)hits.push(t,j)
 }
}
// 两根木棍相碰：找两条中线上离得最近的两点，太近就推开、弹开
function bump(a,b,t,hits){
 const rx=a.px-b.px,ry=a.py-b.py,rz=a.pz-b.pz
 if(rx*rx+ry*ry+rz*rz>4*A*A)return
 const bb=a.ax*b.ax+a.ay*b.ay+a.az*b.az,d1=a.ax*rx+a.ay*ry+a.az*rz,d2=b.ax*rx+b.ay*ry+b.az*rz,den=1-bb*bb
 let s=den>1e-6?clamp((bb*d2-d1)/den,-H,H):0
 const u=clamp(bb*s+d2,-H,H)
 s=clamp(bb*u-d1,-H,H)
 const dx=rx+s*a.ax-u*b.ax,dy=ry+s*a.ay-u*b.ay,dz=rz+s*a.az-u*b.az,dist=hypot(dx,dy,dz)
 if(dist>=2*RHO||dist<1e-6)return
 const Nx=dx/dist,Ny=dy/dist,Nz=dz/dist,half=RHO-dist/2
 a.px+=Nx*half;a.py+=Ny*half;a.pz+=Nz*half;b.px-=Nx*half;b.py-=Ny*half;b.pz-=Nz*half
 const ax=s*a.ax-RHO*Nx,ay=s*a.ay-RHO*Ny,az=s*a.az-RHO*Nz,bx=u*b.ax+RHO*Nx,by=u*b.ay+RHO*Ny,bz=u*b.az+RHO*Nz
 const vn=(a.vx+a.wy*az-a.wz*ay-b.vx-b.wy*bz+b.wz*by)*Nx+(a.vy+a.wz*ax-a.wx*az-b.vy-b.wz*bx+b.wx*bz)*Ny+(a.vz+a.wx*ay-a.wy*ax-b.vz-b.wx*by+b.wy*bx)*Nz
 if(vn>=0)return
 const j=-1.5*vn/(2+give(a,ay*Nz-az*Ny,az*Nx-ax*Nz,ax*Ny-ay*Nx)+give(b,by*Nz-bz*Ny,bz*Nx-bx*Nz,bx*Ny-by*Nx))
 push(a,ax,ay,az,j*Nx,j*Ny,j*Nz);push(b,bx,by,bz,-j*Nx,-j*Ny,-j*Nz)
 if(hits&&j>1.2)hits.push(t,j)
}
// 往前算，直到都不怎么动了（或者到时间）。W、D 是场地的半宽、半深；pairs：木棍之间碰不碰；
// frames：每一步的位置和朝向录在这里；hits：磕碰的时刻和轻重。返回 [用时, 是不是停稳了]
function simulate(S,W,D,pairs,frames,hits){
 let t=0,cool=0
 for(;;){
  t+=STEP
  let energy=0
  for(const d of S){
   d.vy-=GRAVITY*STEP
   d.px+=d.vx*STEP;d.py+=d.vy*STEP;d.pz+=d.vz*STEP
   spin(d)
   wall(d,-1,t,hits,W,D);wall(d,1,t,hits,W,D)
   // 空中几乎没有阻力；着地以后在地上越蹭越慢，免得滚个没完
   let k=1-AIR*STEP
   if(ground(d,t,hits)){
    if(d.t0===undefined)d.t0=t
    k-=clamp((t-d.t0)/RUB_IN,0,1)*RUB*STEP
   }
   d.vx*=k;d.vy*=k;d.vz*=k;d.wx*=k;d.wy*=k;d.wz*=k
  }
  if(pairs)for(let i=1;i<S.length;i++)for(let j=0;j<i;j++)bump(S[i],S[j],t,hits)
  for(const d of S){
   // 还剩多少劲：动能，加上比躺平时高出来的那一截（斜着、摇着、架在别的木棍上都算）
   const wa=d.wx*d.ax+d.wy*d.ay+d.wz*d.az,ww=d.wx*d.wx+d.wy*d.wy+d.wz*d.wz
   energy=max(energy,(d.vx*d.vx+d.vy*d.vy+d.vz*d.vz+wa*wa/KA+(ww-wa*wa)/KT)/2+GRAVITY*max(0,d.py-(d.ny>0?R-C:C)-.015))
   if(frames)frames.push(d.px,d.py,d.pz,d.qx,d.qy,d.qz,d.qw)
  }
  cool=energy<CALM?cool+1:0
  if(cool>6)return[t,true]
  if(t>LIMIT)return[t,false]
 }
}
// 四根并排拿在手里，从场地一边抛进来：side 0 从左往右，1 从右往左。
// base 定这一把的大方向，seeds 是四根各自的随机数（各算各的时候可以只换其中一根）
function cast(base,seeds,side,W,D){
 const dir=side?-1:1,r0=prng(base)
 const yaw=PI/2+(r0()-.5)*1.1,z0=(r0()-.5)*D*.7,power=.8+r0()*.4
 return seeds.map((seed,i)=>{
  const r=prng(seed),range=(a,b)=>a+(b-a)*r()
  const d={ka:KA,kt:KT,bounce:.45}
  const y=yaw+range(-.14,.14),pitch=range(-.18,.18),roll=range(0,2*PI)
  const ax=cos(y)*cos(pitch),ay=sin(pitch),az=sin(y)*cos(pitch)
  // 先找一个和木棍垂直的方向，再绕着木棍转 roll
  let ux=-ax*ay,uy=1-ay*ay,uz=-az*ay
  const ul=hypot(ux,uy,uz);ux/=ul;uy/=ul;uz/=ul
  const tx=ay*uz-az*uy,ty=az*ux-ax*uz,tz=ax*uy-ay*ux
  const nx=cos(roll)*ux+sin(roll)*tx,ny=cos(roll)*uy+sin(roll)*ty,nz=cos(roll)*uz+sin(roll)*tz
  const q=quatOf(ax,ay,az,nx,ny,nz,ay*nz-az*ny,az*nx-ax*nz,ax*ny-ay*nx)
  d.qx=q[0];d.qy=q[1];d.qz=q[2];d.qw=q[3]
  d.px=-dir*(W+.7)+(i%2-.5)*.7+range(-.1,.1);d.py=1.3+(i>>1)*.7+range(-.1,.1);d.pz=z0+range(-.3,.3)
  d.vx=dir*range(7,10.6)*power*(W+.7)/4.7;d.vy=range(5.6,8.6);d.vz=-z0*1.3+range(-2,2)
  // 主要是绕着自己滚，再带一点乱翻
  const roller=range(-1,1)*17
  d.wx=ax*roller+range(-6,6);d.wy=ay*roller+range(-6,6);d.wz=az*roller+range(-6,6)
  axes(d)
  return d
 })
}

// ---------- 落稳以后摆正 ----------
// 木棍放平，平面正朝上或正朝下；俯视看压在一起的挪开一点。返回每根最后的样子
function rest(S,W,D){
 const T=S.map(d=>{
  const l=hypot(d.ax,d.az),up=d.ny>0
  return{up,x:d.px,z:d.pz,ax:l>1e-3?d.ax/l:1,az:l>1e-3?d.az/l:0,y:up?R-C:C}
 })
 // 俯视是四个斜放的长方形（留一点空隙）：两两找“最容易分开”的方向推开，再收回场地里
 const ex=A+.07,ez=R+.07
 for(let it=0;it<40;it++){
  let moved=false
  for(let i=1;i<T.length;i++)for(let j=0;j<i;j++){
   const a=T[i],b=T[j],rx=a.x-b.x,rz=a.z-b.z
   let least=1e9,lx=0,lz=0
   for(let k=0;k<4;k++){
    const t=k<2?a:b,Lx=k&1?-t.az:t.ax,Lz=k&1?t.ax:t.az,gap=rx*Lx+rz*Lz
    const over=ex*(abs(a.ax*Lx+a.az*Lz)+abs(b.ax*Lx+b.az*Lz))+ez*(abs(a.ax*Lz-a.az*Lx)+abs(b.ax*Lz-b.az*Lx))-abs(gap)
    if(over<least){least=over;lx=gap<0?-Lx:Lx;lz=gap<0?-Lz:Lz}
   }
   if(least<=0)continue
   const k=least*.52
   a.x+=lx*k;a.z+=lz*k;b.x-=lx*k;b.z-=lz*k;moved=true
  }
  for(const t of T){
   const hx=abs(t.ax)*A+abs(t.az)*R,hz=abs(t.az)*A+abs(t.ax)*R
   t.x=clamp(t.x,min(0,hx-W),max(0,W-hx));t.z=clamp(t.z,min(0,hz-D),max(0,D-hz))
  }
  if(!moved)break
 }
 for(const t of T){
  const ny=t.up?1:-1
  t.q=quatOf(t.ax,0,t.az,0,ny,0,-t.az*ny,0,t.ax*ny)
 }
 return T
}
// 这一把落得好不好看（0 最好）：没停稳、斜靠着、架在别的木棍上、最后要挪很远的都扣分
function grade(S,T,calm){
 let bad=calm?0:1
 S.forEach((d,i)=>{
  const t=T[i]
  bad+=max(0,abs(d.ay)-.1)*4+max(0,.92-abs(d.ny))*3+max(0,d.py-t.y-.05)*4+max(0,hypot(t.x-d.px,t.z-d.pz)-.08)*2
 })
 return bad
}

// ---------- 找一把合适的 ----------
const spread=seed=>[1,2,3,4].map(i=>seed+Math.imul(i,0x9E3779B1)>>>0)
// flat：四根木棍各自要不要平面朝上（只有根数要紧）；field：场地宽几个单位，屏幕上是正方形。
// 返回录好的全过程（格式见 lib/toss.js），外加 up：最后四根各自是不是平面朝上
function plan(flat,side,field,rnd=Math.random){
 const W=field/2,D=W/CL,want=flat.filter(Boolean).length,pick=()=>floor(rnd()*4294967296)>>>0
 let best=null
 for(let i=0;i<60;i++){
  const seed=pick(),S=cast(seed,spread(seed),side,W,D),[,calm]=simulate(S,W,D,true)
  if(S.filter(d=>d.ny>0).length!==want)continue
  const bad=grade(S,rest(S,W,D),calm)
  if(!best||bad<best.bad)best={base:seed,seeds:spread(seed),pairs:true,bad}
  if(bad<.05)break
 }
 if(!best){
  // 一直没碰上（少见）：四根各算各的、互不相碰，一根一根地试到朝向对了为止
  const base=pick(),seeds=flat.map((f,i)=>{
   let seed=pick()
   for(let k=0;k<40;k++){
    const d=cast(base,[seed,seed,seed,seed],side,W,D)[i]
    simulate([d],W,D,false)
    if(d.ny>0===!!f)break
    seed=pick()
   }
   return seed
  })
  best={base,seeds,pairs:false}
 }
 const S=cast(best.base,best.seeds,side,W,D),frames=[],hits=[]
 simulate(S,W,D,best.pairs,frames,hits)
 const T=rest(S,W,D)
 if(!best.pairs)T.forEach((t,i)=>{if(t.up!==!!flat[i]){t.up=!!flat[i];const ny=t.up?1:-1;t.y=t.up?R-C:C;t.q=quatOf(t.ax,0,t.az,0,ny,0,-t.az*ny,0,t.ax*ny)}})
 B.blend(S,T,frames,BLEND)
 const n=frames.length/28
 return{n,count:4,time:n*STEP,frames:Float32Array.from(frames),up:T.map(t=>t.up),hits,solo:!best.pairs}
}

// ---------- 画一根木棍 ----------
// 圆面上的三个叉：每个 3×3 格，一格 MARK 见方，中心隔 GAP
const MARK=.13,GAP=.65
// 平面和两头的切面，边上露出一圈树皮
const BARK=.055
// 一个单位长度画 sc 格时，方格至少要多大
const room=(sc,thick)=>2*Math.ceil(hypot(A,C,R)*sc+thick+3)
// 把木棍画进 pix（size×size 的方格，正中是重心；0 是透明）。q 朝向，sc 一个单位长度几格，thick 描边几格。
// col：flat、wood 各四个颜色（亮面、侧面、暗面、棱线），mark 叉的颜色，ink 描边。返回画到的范围 [左, 上, 右, 下]
function draw(pix,size,q,sc,thick,col){
 const qx=q[0],qy=q[1],qz=q[2],qw=q[3],mid=size/2
 const ax=1-2*(qy*qy+qz*qz),ay=2*(qx*qy+qw*qz),az=2*(qx*qz-qw*qy)
 const nx=2*(qx*qy-qw*qz),ny=1-2*(qx*qx+qz*qz),nz=2*(qy*qz+qw*qx)
 const sx=2*(qx*qz+qw*qy),sy=2*(qy*qz-qw*qx),sz=1-2*(qx*qx+qy*qy)
 // 屏幕的横、竖和视线、光线，都换到木棍自己的坐标里
 const Ax=ax,Ay=nx,Az=sx
 const Bx=CL*az-SL*ay,By=CL*nz-SL*ny,Bz=CL*sz-SL*sy
 const Vx=CL*ay+SL*az,Vy=CL*ny+SL*nz,Vz=CL*sy+SL*sz
 const Lx=LIGHT[0]*ax+LIGHT[1]*ay+LIGHT[2]*az,Ly=LIGHT[0]*nx+LIGHT[1]*ny+LIGHT[2]*nz,Lz=LIGHT[0]*sx+LIGHT[1]*sy+LIGHT[2]*sz
 // 八个角投到屏幕上，圈出要画的范围
 let x0=size,y0=size,x1=0,y1=0
 for(let e=-1;e<=1;e+=2)for(let j=0;j<2;j++)for(let k=-1;k<=1;k+=2){
  const y=j?C:C-R,wx=e*A*ax+y*nx+k*R*sx,wy=e*A*ay+y*ny+k*R*sy,wz=e*A*az+y*nz+k*R*sz
  const X=mid+wx*sc,Y=mid+(CL*wz-SL*wy)*sc
  x0=min(x0,X);x1=max(x1,X);y0=min(y0,Y);y1=max(y1,Y)
 }
 const pad=thick+1
 x0=max(pad,floor(x0)-1);y0=max(pad,floor(y0)-1);x1=min(size-1-pad,floor(x1)+1);y1=min(size-1-pad,floor(y1)+1)
 for(let j=y0-pad;j<=y1+pad;j++)pix.fill(0,j*size+x0-pad,j*size+x1+pad+1)
 const lw=max(.6/sc,.02),flat=col.flat,wood=col.wood
 const cFlat=flat[tone(Ly)],cBark=wood[tone(Ly)?1:0],cEnd=flat[tone(Vx>0?Lx:-Lx)]
 for(let j=y0;j<=y1;j++){
  const dy=(j+.5-mid)/sc
  for(let i=x0;i<=x1;i++){
   const dx=(i+.5-mid)/sc
   // 这一格对着的那条视线，在木棍自己的坐标里从 O 出发、沿 V 走；圆心挪到原点
   const Ox=dx*Ax+dy*Bx,Oy=dx*Ay+dy*By-C,Oz=dx*Az+dy*Bz
   let t0=-1e9,t1=1e9,face=0
   // 两头
   if(Vx>1e-9){t0=(-A-Ox)/Vx;t1=(A-Ox)/Vx}
   else if(Vx<-1e-9){t0=(A-Ox)/Vx;t1=(-A-Ox)/Vx}
   else if(abs(Ox)>A)continue
   // 平面
   if(Vy>1e-9){const u=-Oy/Vy;if(u<t1){t1=u;face=1}}
   else if(Vy<-1e-9){const u=-Oy/Vy;if(u>t0)t0=u}
   else if(Oy>0)continue
   // 圆面
   const al=Vy*Vy+Vz*Vz
   if(al>1e-9){
    const be=Oy*Vy+Oz*Vz,di=be*be-al*(Oy*Oy+Oz*Oz-R*R)
    if(di<0)continue
    const sq=sqrt(di),u=(sq-be)/al,l=(-sq-be)/al
    if(l>t0)t0=l
    if(u<t1){t1=u;face=2}
   }else if(Oy*Oy+Oz*Oz>R*R)continue
   if(t0>t1)continue
   const hx=Ox+t1*Vx,hy=Oy+t1*Vy,hz=Oz+t1*Vz
   // 棱线：只在两个看得见的面相接的地方画
   const end=Vx>0?A-hx<lw:Vx<0&&hx+A<lw
   let c
   if(face===1)c=end||R-abs(hz)<lw&&hz*Vz>0?flat[3]:R-abs(hz)<BARK?cBark:cFlat
   else if(face===2){
    if(end||Vy>0&&-hy<lw)c=wood[3]
    else{
     c=wood[tone((hy*Ly+hz*Lz)/R)]
     const m=clamp(Math.round(hx/GAP),-1,1),iu=floor((hx-m*GAP)/MARK+1.5)
     if(iu>=0&&iu<3){
      const iv=floor(R*atan2(hz,-hy)/MARK+1.5)
      if(iv>=0&&iv<3&&!(iu+iv&1))c=col.mark
     }
    }
   }
   else{
    const rim=R-hypot(hy,hz)
    c=Vy>0&&-hy<lw||rim<lw&&hy*Vy+hz*Vz>0?flat[3]:rim<BARK?wood[tone(Vx>0?Lx:-Lx)?1:0]:cEnd
   }
   pix[j*size+i]=c
  }
 }
 B.outline(pix,size,x0,y0,x1,y1,thick,col.ink)
 return[x0-pad,y0-pad,x1+pad,y1+pad]
}
// 木棍外沿上的一圈点（相对重心），算影子用
function rim(q){
 const d={qx:q[0],qy:q[1],qz:q[2],qw:q[3]},out=[]
 axes(d)
 for(let e=-1;e<=1;e+=2)for(let k=-3;k<=3;k++){
  const th=k*PI/6,u=C-R*cos(th),v=R*sin(th)
  out.push([e*A*d.ax+u*d.nx+v*d.sx,e*A*d.ay+u*d.ny+v*d.sy,e*A*d.az+u*d.nz+v*d.sz])
 }
 return out
}

return{A,R,C,cast,simulate,rest,grade,plan,room,draw,rim}
})()
if(typeof module!=='undefined')module.exports=YutToss
