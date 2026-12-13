import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { pages, base } from '../src/view'
const read=(path:string)=>readFileSync(path,'utf8')
const data=Object.fromEntries(pages(true).map(p=>[p.path,{...p,
  body:p.body.replaceAll('href="'+base,'href="#/').replaceAll('value="'+base,'value="#/').replace(/href="#([^/"][^"]*)"/g,(_,id)=>'href="#/'+p.path+'?section='+id+'"')
}]))
const html=`<!doctype html><html lang="zh-TW"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><meta name="robots" content="noindex"><title>MR Legal Center</title><style>${read('src/style.css')}</style></head><body><script>
const routes=${JSON.stringify(data).replaceAll('<','\\u003c')}
${read('public/controls.js').replace(/setupControls\(\)\s*$/,'')}
function render(){
 const [key,id]=location.hash.slice(2).split('?section=')
 const item=Object.hasOwn(routes,key)?routes[key]:routes['']
 document.documentElement.lang=item.lang
 document.title=item.title
 document.body.innerHTML=item.body
 setupControls()
 if(id)document.getElementById(id)?.scrollIntoView()
 else window.scrollTo(0,0)
}
window.addEventListener('hashchange',render)
render()
</script></body></html>`
mkdirSync('review',{recursive:true})
writeFileSync('review/MR-Legal-Review.html',html,'utf8')
