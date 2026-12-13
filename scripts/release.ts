import { mkdirSync, writeFileSync } from 'node:fs'
import { sites, validate } from '../src/model'
import { current, digest } from '../src/releases'

const [slug,version,date,zh,en]=process.argv.slice(2)
const site=sites.find(s=>s.slug===slug)
if(!site||!en) throw Error('Expected slug, version, YYYY-MM-DD, Chinese description and English description')
const data=current(site)
const record={version,date,summary:[zh,en],digest:digest(data)}
const next=validate({...site,releases:[record,...site.releases]})
const directory='src/history/'+site.slug
mkdirSync(directory,{recursive:true})
writeFileSync(directory+'/'+version+'.json',JSON.stringify(data,null,2)+'\n',{flag:'wx',encoding:'utf8'})
writeFileSync('src/projects/'+slug+'.json',JSON.stringify(next,null,2)+'\n','utf8')
console.log('Created local snapshot. Check the diff and run bun run check before publishing.')
