import { chromium } from 'playwright'
import { readdirSync, readFileSync } from 'node:fs'

// Anonymous page loads only. No account, form submission or permission grant.
// Keep URLs, identifiers, cookie values and network payloads out of CI logs.
const sites = readdirSync('src/projects').filter(f=>f.endsWith('.json'))
  .map(file=>JSON.parse(readFileSync('src/projects/'+file,'utf8')))
const browser = await chromium.launch()
const modes = ['plain','query','fragment','dnt','gpc']
async function observe(url,mode){
  const context = await browser.newContext({serviceWorkers:'block',acceptDownloads:false})
  const flags = new Set()
  const events = new Set()
  try {
    if(mode==='dnt'||mode==='gpc'){
      await context.addInitScript(mode=>{
        const name = mode==='dnt'?'doNotTrack':'globalPrivacyControl'
        Object.defineProperty(navigator,name,{get:()=>mode==='dnt'?'1':true})
      },mode)
    }
    await context.route('**/*',route=>{
      const req = route.request()
      const {hostname,pathname,searchParams} = new URL(req.url())
      if(hostname==='www.googletagmanager.com'&&pathname==='/gtag/js'){
        flags.add('tag')
        if(!/^G-[A-Z0-9]+$/.test(searchParams.get('id')??'')) flags.add('unexpected-id')
      }
      if(/(^|\.)google-analytics\.com$/.test(hostname)||pathname.endsWith('/collect')){
        flags.add('collect-blocked')
        const name = searchParams.get('en')
        if(name) events.add(['page_view','scroll','user_engagement'].includes(name)?name:'other')
        return route.abort()
      }
      if(/(^|\.)(doubleclick\.net|googlesyndication\.com|googleadservices\.com)$/.test(hostname)){
        flags.add('ad-request-blocked')
        return route.abort()
      }
      if(!['GET','HEAD','OPTIONS'].includes(req.method()))return route.abort()
      return route.continue()
    })
    const page=await context.newPage()
    const suffix=mode==='query'?'?audit=1':mode==='fragment'?'#audit':''
    const response=await page.goto(url+suffix,{waitUntil:'domcontentloaded',timeout:24000})
    await page.waitForTimeout(4000)
    const final=new URL(page.url())
    if(final.origin!==new URL(url).origin || !page.url().endsWith(suffix))flags.add('redirect')
    const cookies=await context.cookies()
    if(cookies.some(c=>/(^|_)_?ga($|_)/i.test(c.name)))flags.add('ga-cookie')
    if(await page.getByRole('button',{name:/拒絕全部|全部拒絕|reject all|decline all/i}).count())flags.add('reject-button')
    return {status:response?.status()??0,flags:[...flags,...events].sort()}
  }catch{
    return {status:0,flags:['unavailable']}
  }finally{await context.close()}
}

const targets=sites.flatMap(s=>s.urls.map((url,i)=>({id:s.slug+'-'+(i+1),url})))
const queue=[...targets]
async function worker(){
  while(queue.length){
    const {id,url}=queue.shift()
    const result={}
    for(const mode of modes){
      const {status,flags}=await observe(url,mode)
      result[mode]=[status,...flags]
      if(status!==200)break
      if(mode!=='plain'&&flags.some(f=>['tag','collect-blocked','ga-cookie'].includes(f)))process.exitCode=1
    }
    console.log('OBSERVATION',id,JSON.stringify(result))
  }
}
try {await Promise.all([worker(),worker(),worker()])}
finally {await browser.close()}
