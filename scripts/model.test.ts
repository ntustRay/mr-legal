import {test} from 'node:test'
import assert from 'node:assert/strict'
import {sites,validate,sections,config} from '../src/model'
import {pages,base} from '../src/view'
import {current,digest} from '../src/releases'

test('each service has bilingual document routes, anchors and reversible language links',()=>{
  const all=pages()
  assert.equal(all.length,6+4*sites.reduce((n,s)=>n+1+s.releases.length,0))
  for(const p of all){
    assert.equal(all.find(q=>q.path===p.alternate)?.alternate,p.path)
    assert.doesNotMatch(p.body,/待確認|pending log retention|\{\{|\}\}|TODO|TBD|<script/i)
    for(const [,href] of p.body.matchAll(/href="([^"]+)"/g)){
      if(href.startsWith(base))assert.ok(all.some(q=>base+q.path===href),href)
      if(href.startsWith('#'))assert.ok(p.body.includes('id="'+href.slice(1)+'"'),href)
    }
  }
})
test('reject incomplete, untranslated or unsafe fields and unknown modules',()=>{
  for(const bad of [{scope:['內容','']},{name:['name','待補']},{urls:['javascript:alert(1)']},{modules:['unknown']},{host:''},{features:['[TODO]','fix']}])
    assert.throws(()=>validate({...sites[0],...bad}))
})
test('unverified settings cannot create a release',()=>{
  assert.throws(()=>validate({...sites[0],retention:{region:null,logs:null,ga:null,other:null,basis:null},releases:[{version:'1.0.0',summary:['摘要','summary'],date:'2026-01-01',digest:'a'.repeat(64)}]}),/Incomplete/)
})
test('fingerprint covers translations and service-specific copy',()=>{
  const s=sites[0]
  assert.notEqual(digest(current(s)),digest(current({...s,limits:['其他','Something else']})))
})
test('analytics can be switched off without exposing the GA section',()=>{
  const s=validate({...sites[0],ga:'off'})
  assert.ok(!sections(s,'privacy',0).some(c=>c.id==='analytics'))
})
test('review and public builds are isolated',()=>{
  for(const s of sites.filter(s=>!s.releases.length)){
    assert.ok(!sections(s,'privacy',0).some(c=>c.id==='retention'))
    assert.ok(sections(s,'privacy',1,true).some(c=>c.id==='retention'))
  }
  for(const p of pages(true))assert.ok(p.body.includes(config.email))
})
