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
test('dated observations require retention and cannot expose draft fields',()=>{
  const site=sites[0]
  assert.throws(()=>validate({...site,gaCheckedOn:'2999-01-01'}),/analytics check/)
  assert.throws(()=>validate({...site,gaCheckedOn:'2026-01-01',retention:{...site.retention,ga:null}}),/analytics check/)
  for(const s of sites){
    for(const i of [0,1] as const){
      const analytics=sections(s,'privacy',i).find(c=>c.id==='analytics')
      if(s.ga!=='configured'||!s.gaCheckedOn)continue
      assert.ok(s.retention.ga)
      assert.ok(analytics?.body.some(line=>line.includes(s.retention.ga?.[i]??'')))
      const choice=sections(s,'privacy',i).find(c=>c.id==='choice')
      assert.ok(choice?.body.some(line=>line.includes(s.gaCheckedOn??'')))
      assert.ok(choice?.body.some(line=>line.includes(i===0?'Cookie 設定':'Cookie settings')))
      assert.doesNotMatch(analytics?.body.join(' ')??'',/before any consent click|尚未點選同意就已/)
      const unchecked=sections({...s,gaCheckedOn:null},'privacy',i)
      assert.ok(!unchecked.some(c=>c.body.some(line=>line.includes(s.gaCheckedOn??''))))
    }
  }
})
test('unverified settings cannot create a release',()=>{
  assert.throws(()=>validate({...sites[0],gaCheckedOn:null,retention:{region:null,logs:null,ga:null,other:null,basis:null},releases:[{version:'1.0.0',summary:['摘要','summary'],date:'2026-01-01',digest:'a'.repeat(64)}]}),/Incomplete/)
})
test('the editor is never a fallback operator in guides or review copies',()=>{
  const original=config.operator
  const site={...sites[0],releases:[]}
  try {
    config.operator=null
    for(const i of [0,1] as const){
      const intro=sections(site,'privacy',i)[0]
      assert.equal(intro.id,'intro')
      assert.equal(intro.label,i===0?'服務範圍':'Service overview')
      assert.ok(intro.body[0].includes(site.urls[0]))
      assert.ok(!intro.body[0].includes(config.editor))
      for(const kind of ['privacy','terms'] as const){
        const draft=sections(site,kind,i,true)[0].body[0]
        assert.match(draft,/營運者待確認|operator pending verification/)
        assert.ok(!draft.includes(config.editor))
      }
    }
    config.operator=['測試公司','Test Company']
    for(const i of [0,1] as const){
      assert.ok(sections(site,'privacy',i)[0].body[0].includes(config.operator[i]))
    }
  } finally {config.operator=original}
})
test('fingerprint covers translations and service-specific copy',()=>{
  const s=sites[0]
  assert.notEqual(digest(current(s)),digest(current({...s,limits:['其他','Something else']})))
})
test('brand and operator appear separately in both languages without activating draft terms',()=>{
  for(const page of pages()){
    assert.ok(page.body.includes('© '+config.date.slice(0,4)+' '+config.brand+'. All rights reserved.'))
  }
  const site={...sites[0],releases:[]}
  for(const i of [0,1] as const){
    for(const kind of ['privacy','terms'] as const){
      for(const review of [false,true]){
        const intro=sections(site,kind,i,review)[0].body[0]
        if(config.operator){
          assert.ok(intro.includes(config.operator[i]))
          assert.ok(intro.includes(config.brand))
        }
      }
    }
    const guide=sections(site,'terms',i)
    assert.deepEqual(guide.map(s=>s.id),['intro','limits','termsGuide'])
    assert.doesNotMatch(JSON.stringify(guide),/如不同意|If you disagree/)
  }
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
test('conditional GA disclosures and hosting details appear in both languages',()=>{
  const s=validate({...sites[0],ga:'conditional',releases:[]})
  for(const i of [0,1] as const){
    const data=sections(s,'privacy',i)
    assert.match(data.find(c=>c.id==='analytics')?.body[0]??'',/追蹤 ID|tracking ID/)
    assert.ok(data.find(c=>c.id==='host')?.body[0].includes(s.host))
  }
})
test('incomplete retention or conditional GA prevent release even with an operator',()=>{
  const original=config.operator
  try {
    config.operator=['測試','Test']
    const candidate={...sites[0],gaCheckedOn:null,ga:'conditional',retention:{region:null,logs:null,ga:null,other:null,basis:null},releases:[{version:'1.0.0',summary:['摘要','summary'],date:'2026-01-01',digest:'a'.repeat(64)}]}
    assert.throws(()=>validate(candidate),/Incomplete/)
    const filled=Object.fromEntries(Object.keys(candidate.retention).map(k=>[k,['測試','Test']]))
    assert.throws(()=>validate({...candidate,retention:filled}),/Confirm whether GA/)
    assert.throws(()=>validate({...candidate,retention:filled,ga:'configured'}),/Verify GA/)
    assert.equal(validate({...candidate,gaCheckedOn:'2026-01-01',retention:filled,ga:'configured'}).releases.length,1)
  } finally {config.operator=original}
})
