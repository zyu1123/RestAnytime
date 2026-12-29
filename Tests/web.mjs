// 在 Chrome 里测网页版 build/restanytime.html：36 个入口在三种窗口里逐个打开（默认大小、手机、应用窗口能缩到的最小）。由 test.sh 调用。
//   node Tests/web.mjs zh|en|ja
import {existsSync,mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {launch,CHROME} from './browser.mjs'
const lang=process.argv[2]||'zh'
if(!existsSync(CHROME)){console.log('web '+lang+' 跳过：没有装 Chrome');process.exit(0)}
const profile=mkdtempSync(tmpdir()+'/restanytime-')
const page=await launch(profile,9340+['zh','en','ja'].indexOf(lang))
let failures=0
try{
 await page.go(new URL('../build/restanytime.html',import.meta.url).href)
 await page.eval(readFileSync(new URL('check.js',import.meta.url),'utf8')+';window.check=check;window.entries=entries;0')
 const ids=await page.eval('entries()')
 if(ids.length!==36){failures++;console.log('  失败  主页上应有 36 个入口，现在 '+ids.length)}
 for(const [w,h,phone] of [[1180,780,false],[390,780,true],[380,560,false]]){
  await page.size(w,h,2,phone)
  for(const id of [...ids,'settings','about','']){
   const problems=await page.eval('check('+JSON.stringify(id)+','+JSON.stringify(lang)+')')
   if(problems.length){failures++;console.log('  失败  '+lang+' '+(id||'主页')+' '+w+' 宽：'+problems.join('；'))}
  }
 }
 if(page.errors.length){failures++;console.log('  失败  页面报错：'+page.errors.slice(0,5).join(' | '))}
}catch(e){failures++;console.log('  失败  '+lang+' 没跑完：'+e.message)}
finally{await page.close();setTimeout(()=>rmSync(profile,{recursive:true,force:true,maxRetries:5}),300)}
console.log('web '+lang+(failures?' 有 '+failures+' 项没通过':' 全部通过'))
process.exitCode=failures?1:0
