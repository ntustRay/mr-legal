import { readdirSync, readFileSync } from 'node:fs'
import { z } from 'zod'
import settings from './content/settings.json'
import privacy from './content/privacy.json'
import terms from './content/terms.json'
import guide from './content/guide.json'

const text = z.string().trim().min(1)
const pair = z.tuple([text, text]).refine(([zh,en]) =>
  !/[\u4e00-\u9fff]/u.test(en) && ![zh,en].some(s => /\[[^\]]*\]|\b(?:TODO|TBD)\b|�/.test(s)),
  'Check both translations and remove template markers')
const date = z.iso.date()
const version = z.string().regex(/^\d+\.\d+\.\d+$/)
const entry = z.object({version,date,summary:pair})
const section = z.object({title:pair,body:z.array(pair).min(1)})
export const config = z.strictObject({
  editor:text, brand:text, operator:pair.nullable(), email:z.email(), release:version,date,
  modules:z.record(text,pair), links:z.array(z.tuple([pair,z.url({protocol:/^https$/})])),
  history:z.array(entry).min(1)
}).parse(settings)
const parseSections = (source:unknown) => z.record(text,section).parse(source)
const policy = parseSections(privacy)
const rules = parseSections(terms)
const shared = parseSections(guide)
const timing = pair.nullable()
const siteSchema=z.strictObject({
  slug:z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  name:pair, urls:z.array(z.url({protocol:/^https$/})).min(1), scope:pair,
  modules:z.array(text.refine(k=>Object.hasOwn(config.modules,k))).min(1),
  host:text, providers:z.array(text), ga:z.enum(['configured','conditional','off']),
  measurement:pair, features:pair, limits:pair, gaCheckedOn:date.nullable().default(null),
  retention:z.strictObject({region:timing,logs:timing,ga:timing,other:timing,basis:timing}),
  releases:z.array(entry.extend({digest:z.string().regex(/^[a-f0-9]{64}$/)}))
})
export type Site=z.infer<typeof siteSchema>
export type Lang=0|1
export type Doc='privacy'|'terms'
export const languages=['zh-TW','en']
export const translate=(i:Lang)=>(zh:string,en:string)=>i===0?zh:en
export const title=(s:Site,k:Doc,i:Lang,review=false)=>{
  const t=translate(i)
  if (s.releases.length||review) return k==='privacy'?t('隱私權政策','Privacy Policy'):t('使用條款','Terms of Use')
  return k==='privacy'?t('資料使用說明','Data use'):t('使用須知','Usage guide')
}
export function validate(raw:unknown){
  const site=siteSchema.parse(raw)
  if(new Set(site.modules).size!==site.modules.length) throw Error('Duplicate module')
  if(site.gaCheckedOn && (site.gaCheckedOn>new Date().toISOString().slice(0,10)||!site.retention.ga))
    throw Error('An analytics check needs a valid past or current date and retention details')
  if(site.releases.length){
    if(!config.operator||Object.values(site.retention).some(v=>!v)) throw Error('Incomplete operator or retention fields')
    if(site.ga==='conditional') throw Error('Confirm whether GA is active')
    if(site.ga==='configured'&&!site.gaCheckedOn) throw Error('Verify GA before release')
    for(const [i,r] of site.releases.entries()){
      if(r.date>new Date().toISOString().slice(0,10)||site.releases.slice(0,i).some(other=>other.date<r.date||other.version===r.version))
        throw Error('Invalid release timeline')
    }
  }
  return site
}
const dir='src/projects/'
export const sites = readdirSync(dir).filter(f=>f.endsWith('.json')).sort().map(file=>{
  const site=validate(JSON.parse(readFileSync(dir+file,'utf8')))
  if(file!==site.slug+'.json') throw Error('Filename must match slug')
  return site
})
if(!sites.length) throw Error('Empty directory')
const pending={
  region:['待確認處理地區','pending locations'],logs:['待確認服務紀錄期限','pending log retention'],
  ga:['待確認分析資料期限','pending analytics retention'],other:['待確認其他期限','pending other retention'],
  basis:['待確認依據與跨境措施','pending processing grounds and transfer safeguards']
}
export function sections(s:Site,k:Doc,i:Lang,review=false) {
  const formal=review||s.releases.length>0
  const src=k==='privacy'?policy:rules
  const keys=k==='privacy'?
    ['intro','features','host',...(s.ga==='off'?[]:['analytics','choice']),...(formal?['retention']:['info']),'rights',...(formal?['changes']:[])]:
    formal?['intro','limits','safety','licence','availability','updates']:['intro','limits','termsGuide']
  const operator=config.operator?.[i]??(i===0?'（營運者待確認）':'(operator pending verification)')
  const fields:Record<string,string>={operator, brand:config.brand, name:s.name[i], scope:s.scope[i],
    url:s.urls.join(' · '), analytics:s.measurement[i], features:s.features[i],host:s.host,
    limits:s.limits[i],contact:config.email}
  for(const [key,value] of Object.entries(s.retention)){
    fields[key]=value?.[i]??pending[key as keyof typeof pending][i]
  }
  return keys.map(id=>{
    const item=id==='intro'&&!formal
      ? (config.operator ? policy.intro : shared.service)
      : src[id]??shared[id]
    if(!item)throw Error('Missing section '+id)
    const body=item.body.map(row=>row[i].replace(/\{\{(\w+)\}\}/g,(_,key)=>{
      if(!fields[key]) throw Error('Missing value '+key)
      return fields[key]
    }))
    if(body.some(line=>/\{\{|\}\}/.test(line))) throw Error('Unresolved variable')
    if(id==='host'&&s.host==='GitHub Pages'){
      body.unshift(translate(i)('GitHub Pages 會基於安全目的記錄訪客 IP 位址，即使你沒有登入 GitHub。','GitHub Pages logs visitor IP addresses for security, even if you are signed out of GitHub.'))
    }
    if(id==='analytics'&&s.ga==='configured'&&s.retention.ga){
      body.push(translate(i)(
        `GA4 後台設定為${s.retention.ga[i]}。彙總報表的保存時間可能不同。`,
        `GA4 retention is set to ${s.retention.ga[i]}. Aggregate reports may have a different lifetime.`
      ))
    }
    if(id==='choice'&&s.ga==='configured'&&s.gaCheckedOn){
      body.push(translate(i)(
        `${s.gaCheckedOn} 首頁實測（UTC）顯示，選擇前、拒絕並重載後，以及撤回並重載後，都沒有請求 GA 標籤。同意後才出現標籤請求，測試時已攔截。`,
        `Homepage check on ${s.gaCheckedOn} (UTC) — the browser requested the GA tag only after opt-in. No tag request occurred before a choice, after declining and reloading, or after withdrawing and reloading. The test intercepted the tag.`
      ))
    }
    if (id==='analytics'&&s.ga==='conditional') {
      body.unshift(i===0?'只有正式環境設定有效的追蹤 ID 時，才會啟用以下統計。':'The following measurement is enabled only when a valid tracking ID is configured in production.')
    }
    return {id,label:item.title[i],body}
  })
}
