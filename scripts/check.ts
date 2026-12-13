import { readFileSync } from 'node:fs'
import { base, pages } from '../src/view'
import assert from 'node:assert/strict'

const all=pages()
const expected=new Set(all.map(p=>base+p.path))
for(const page of all){
  const html=readFileSync('dist/'+page.path+'index.html','utf8')
  assert.ok(html.includes('lang="'+page.lang+'"'),page.path)
  assert.ok(html.includes('<h1>')&&html.includes('mailto:'),page.path)
  assert.ok(html.includes('https://ntustray.github.io'+base+page.alternate+'"'),page.path)
  assert.doesNotMatch(html,/\{\{|\}\}|待確認|operator pending verification|pending log retention|googletagmanager\.com|google-analytics\.com|<script[^>]+src="https?:/i)
  for(const [,href] of html.matchAll(/<a\b[^>]*?\bhref="([^"]+)"/g)){
    if(href.startsWith('#')) assert.ok(html.includes('id="'+href.slice(1)+'"'),href)
    else if(!href.startsWith('https://')&&!href.startsWith('mailto:'))assert.ok(expected.has(href),href)
  }
}
console.log('Verified '+all.length+' production pages, local links, language alternates and draft exclusions.')
