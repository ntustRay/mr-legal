import { createHash } from 'node:crypto'
import { config, sections, sites, type Site } from './model'
import { readFileSync } from 'node:fs'
import { z } from 'zod'

const article=z.array(z.object({id:z.string().regex(/^[a-z]+$/),label:z.string().min(1),body:z.array(z.string().min(1)).min(1)})).min(1)
const snapshot=z.tuple([z.object({privacy:article,terms:article}),z.object({privacy:article,terms:article})])
export const current=(s:Site)=>snapshot.parse([0,1].map(i=>{
  const lang=i===0?0:1
  return {privacy:sections(s,'privacy',lang,true),terms:sections(s,'terms',lang,true)}
}))
export const digest=(data:unknown)=>createHash('sha256').update(JSON.stringify(data)).digest('hex')
export function readArchive(site:Site,index:number){
  const release=site.releases[index]
  const data=snapshot.parse(JSON.parse(readFileSync('src/history/'+site.slug+'/'+release.version+'.json','utf8')))
  if(digest(data)!==release.digest) throw Error('Archive checksum mismatch')
  return data
}
export function checkReleases(){
  if(config.history[0].version!==config.release)throw Error('Missing release history')
  for(const s of sites)for(const [i,r] of s.releases.entries()){
    readArchive(s,i)
    if(!i&&digest(current(s))!==r.digest)throw Error('Content changed without a reviewed version for '+s.slug)
  }
}
