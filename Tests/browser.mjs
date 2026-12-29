// 测试辅助：通过 DevTools 协议驱动无头 Chrome（不依赖第三方库），用来自动点击、截图和检查页面报错。
import {spawn} from 'node:child_process'
import {writeFileSync} from 'node:fs'
export const CHROME='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
export async function launch(profile,port=9333){
 const chrome=spawn(CHROME,['--headless=new','--remote-debugging-port='+port,'--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--hide-scrollbars','--autoplay-policy=no-user-gesture-required','about:blank'],{stdio:'ignore'})
 let target
 for(let i=0;i<50&&!target;i++){
  await sleep(200)
  try{target=(await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(t=>t.type==='page')}catch{}
 }
 if(!target)throw new Error('chrome did not start')
 const ws=new WebSocket(target.webSocketDebuggerUrl)
 await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej})
 let id=0;const waiting=new Map(),errors=[]
 ws.onmessage=e=>{
  const m=JSON.parse(e.data)
  if(m.id){const w=waiting.get(m.id);waiting.delete(m.id);m.error?w.rej(new Error(m.error.message)):w.res(m.result)}
  else if(m.method==='Runtime.exceptionThrown')errors.push('EXC '+(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text))
  else if(m.method==='Runtime.consoleAPICalled'&&['error','warning'].includes(m.params.type))errors.push('CONSOLE '+m.params.args.map(a=>a.value||a.description).join(' '))
  else if(m.method==='Log.entryAdded'&&['error','warning'].includes(m.params.entry.level))errors.push('LOG '+m.params.entry.text)
 }
 // 连接断了（比如跑到一半电脑睡眠了）：还在等回应的调用全部报错，免得一直挂着不退出
 let lost=false
 ws.onclose=()=>{lost=true;for(const w of waiting.values())w.rej(new Error('和浏览器的连接断了'));waiting.clear()}
 const send=(method,params={})=>new Promise((res,rej)=>{
  if(lost){rej(new Error('和浏览器的连接断了'));return}
  waiting.set(++id,{res,rej});ws.send(JSON.stringify({id,method,params}))
 })
 await send('Runtime.enable');await send('Log.enable');await send('Page.enable')
 const page={
  send,errors,sleep,
  async size(w,h,scale=2,mobile=false){await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:scale,mobile})},
  async dark(on){await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:on?'dark':'light'}]})},
  async go(url){await send('Page.navigate',{url});await sleep(700)},
  async eval(expr){
   const r=await send('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true})
   if(r.exceptionDetails)throw new Error('eval failed: '+(r.exceptionDetails.exception?.description||r.exceptionDetails.text)+'\n'+expr)
   return r.result.value
  },
  async key(key,code=key,mods=0){
   const vk={Escape:27,Backspace:8,ArrowUp:38,ArrowDown:40,ArrowLeft:37,ArrowRight:39,' ':32}[key]??key.toUpperCase().charCodeAt(0)
   const base={key,code,windowsVirtualKeyCode:vk,modifiers:mods}
   await send('Input.dispatchKeyEvent',{type:'keyDown',...base,text:key.length===1&&!mods?key:undefined})
   await send('Input.dispatchKeyEvent',{type:'keyUp',...base})
  },
  async click(x,y){
   for(const type of ['mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,x,y,button:'left',clickCount:1})
  },
  async shot(file){
   const r=await send('Page.captureScreenshot',{format:'png'})
   writeFileSync(file,Buffer.from(r.data,'base64'))
  },
  async close(){try{await send('Browser.close')}catch{};chrome.kill()}
 }
 return page
}
