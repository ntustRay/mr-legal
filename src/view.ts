import { config, languages, sections, sites, title, translate, type Doc, type Lang, type Site } from './model'
import { checkReleases, readArchive } from './releases'

export const base='/mr-legal/'
const icons:Record<string,string>={
 folder:'M2 6h8l2 2h10v12H2z M2 10h20',search:'M17 17l5 5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
 chart:'M3 3v18h18M8 16v-5m5 5V5m5 11V9',time:'M3 10a9 9 0 1 1 1 7M3 4v6h6m3-3v6l4 2',
 arrow:'M5 12h14m-6-6 6 6-6 6',external:'M6 18 18 6M7 6h11v11',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
 moon:'M21 15A10 10 0 0 1 9 3a9.5 9.5 0 1 0 12 12Z',
 language:'M3 6h12m-6 0V3M5 9q2 5 8 8m0-11Q11 14 3 18m10 3 5-12 5 12m-8-4h6',
 mail:'M2 5h20v14H2z M2 6l10 8L22 6',book:'M4 3h15v18H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2 M3 19q0-2 2-2h14M8 8h7M8 12h5',
 code:'M7 7l-5 5 5 5m10-10 5 5-5 5M14 3l-4 18',camera:'M2 7h5l2-3h6l2 3h5v13H2z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
 map:'M2 5l7-2 6 3 7-2v15l-7 2-6-3-7 2zM9 3v15m6-12v15',image:'M3 3h18v18H3zM3 17l6-6 5 5 3-3 4 4M17 7a1 1 0 1 0-2 0 1 1 0 1 0 2 0',
 car:'M3 11l3-6h12l3 6v8H3zM3 11h18M6 15h2m8 0h2M5 19v2m14-2v2',
 calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2',
 board:'M3 4h18v16H3zM9 4v16m6-16v16M5 8h2m4 4h2m4-4h2',
 tools:'M3 8h18v12H3zM8 8V4h8v4M3 13h18M9 13v2h6v-2',
 shield:'M12 2 3 6v6q1 7 9 10 8-3 9-10V6zM8 12l3 3 5-6'
}
const marks:Record<string,string>={'mr-blog':'code','mr-financial-blog':'book','mr-toolbox':'tools','github-kanban':'board','shade-room':'camera','youbike-map':'map','pixel-workbench':'image','visual-regression-hub':'image','parallel-parking-lab':'car','react-datetime-range-picker':'calendar','engineer-stock-web':'chart'}
const icon=(name:string)=>`<svg class="icon ${name}" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]}"/></svg>`
const esc=(v:string)=>v.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const logo=`<svg width="39" height="36" viewBox="0 0 48 44" aria-hidden="true"><rect width="48" height="44" rx="9" fill="#ffcb45"/><path d="M8 32V12l8 10 8-10v20M30 32V12h5a6 6 0 0 1 0 12h-5m5 0 6 8" fill="none" stroke="#202222" stroke-width="3.6" stroke-linejoin="round"/></svg>`
const artwork=`<svg class="art" viewBox="0 0 350 192" fill="none" aria-hidden="true">
<g stroke="currentColor" stroke-width="1.5"><path d="M20 163h310M70 179h201" stroke-dasharray="3 5" opacity=".45"/>
<g transform="rotate(-13 140 92)"><rect x="78" y="33" width="120" height="132" rx="5" fill="var(--ink)"/><rect x="73" y="28" width="120" height="132" rx="5" fill="var(--paper)"/><path d="M90 51h80M90 60h51M90 90h80m-80 10h58m-58 10h58m-58 10h72"/></g>
<g transform="rotate(8 194 94)"><path fill="#ffca42" stroke="#232524" d="M133 16h96l26 26v122H133z"/><path d="M229 16v26h26m-105 0h52M150 68h82m-82 10h62m-62 10h82m-82 10h62m-62 26h39m-39 7h28" stroke="#232524" stroke-width="2.5"/></g>
<g stroke="#242525"><circle cx="253" cy="130" r="41" fill="#fffdf7"/><circle cx="253" cy="130" r="34" stroke-dasharray="2 4"/><path d="M253 108l-17 7v14q1 14 17 21 16-7 17-21v-14z" fill="#ffca42"/><path d="M245 128l6 6 11-13" stroke-width="3"/></g>
<path d="M38 72h18m-9-9v18m238-32h22m-11-11v22M62 133H42m243-58 8-6" stroke-width="2"/></g></svg>`
const docs:Doc[]=['privacy','terms']
const order=['mr-blog','mr-financial-blog','mr-toolbox','shade-room','pixel-workbench','visual-regression-hub']
const list=[...sites].sort((a,b)=>(order.indexOf(a.slug)+1||100)-(order.indexOf(b.slug)+1||100))
const home=(i:Lang)=>i?'en/':''
const directory=(i:Lang,view:string)=>view==='home'?home(i):languages[i]+'/'+view+'/'
const link=(s:Site,i:Lang,k:Doc,v='')=>s.slug+'/'+languages[i]+'/'+k+'/'+(v?'v'+v+'/':'')
const tag=(v:string)=>`<span class="tag">${esc(v)}</span>`
const active=(a:boolean)=>a?'aria-current="page"':''
export type Page={path:string,lang:string,title:string,body:string,alternate:string}
export function pages(review=false){
 checkReleases()
 const result:Page[]=[]
 for(const i of [0,1] as const){
  const t=translate(i), other=i===0?1:0
  const menu=[['home','folder',t('服務目錄','Directory')],['dashboard','chart',t('隱私總覽','Privacy dashboard')],['history','time',t('版本紀錄','History')]]
  const mail=`<a href="mailto:${config.email}">${icon('mail')}${config.email}</a>`
  const add=(path:string,alternate:string,label:string,view:string,main:string)=>{
   const nav=menu.map(([id,mark,text])=>`<a ${active(view===id)} href="${base+directory(i,id)}">${icon(mark)}${text}</a>`).join('')
   const head=`<a class="skip" href="#main">${t('跳到內容','Skip to content')}</a><header><div class="wrap top"><a class="brand" href="${base+home(i)}">${logo}Legal Center</a><nav>${nav}</nav><div class="tools"><a href="${base+alternate}" hreflang="${languages[other]}">${icon('language')}${t('English','繁中')}</a><button id="theme" aria-label="${t('切換明暗主題','Toggle theme')}">${icon('moon')}${icon('sun')}</button></div></div></header>`
   const foot=`<footer><div class="wrap"><span>© ${config.date.slice(0,4)} ${esc(config.brand)}. All rights reserved.</span>${mail}<span>${t('本站未載入 GA','No GA on this site')}</span></div></footer>`
   result.push({path,alternate,lang:languages[i],title:label+' · MR Legal Center',body:head+`<main class="wrap" id="main">${main}</main>`+foot})
  }
  const filter=`<div class="filters"><label>${icon('search')}<input id="query" type="search" aria-label="${t('搜尋服務','Search services')}" placeholder="${t('搜尋服務、功能或供應商','Search services, features or providers')}"></label><select id="filter" aria-label="${t('篩選功能','Filter features')}"><option value="">${t('所有功能','All features')}</option>${Object.entries(config.modules).map(([key,label])=>`<option value="${esc(key)}">${esc(label[i])}</option>`).join('')}</select><span aria-live="polite" id="count">${list.length} / ${list.length}</span></div>`
  const empty=`<div hidden id="empty">${t('查無符合條件的服務。','No matching services.')} <button id="clear">${t('清除篩選','Reset filters')}</button></div>`
  function row(s:Site,detail:boolean){
   const attributes=`data-tags="${esc(s.modules.join(' '))}" data-search="${esc([s.slug,...s.name,...s.scope,s.host,...s.providers,...s.modules.flatMap(k=>config.modules[k])].join(' '))}"`
   const service=`<div class="service"><span class="stamp">${icon(marks[s.slug]||'folder')}</span><div><strong>${esc(s.name[i])}</strong><small>${esc(s.scope[i])}</small></div></div>`
   const go=(kind:Doc)=>`<a class="doclink" href="${base+link(s,i,kind)}" aria-label="${esc(s.name[i])} · ${title(s,kind,i,review)}">${title(s,kind,i,review)}${icon('arrow')}</a>`
   const modules=s.modules.map(m=>tag(config.modules[m][i])).join('')
   if(detail){
    const status=s.ga==='off'?t('未使用','Off'):s.ga==='conditional'?t('依環境啟用','Conditional'):
      s.gaCheckedOn?t('已實測','Tested'):t('已設定','Configured')
    const checked=s.ga==='configured'&&s.gaCheckedOn?`<small>${s.gaCheckedOn}</small>`:''
    return `<div class="row data" ${attributes}>${service}<div class="tags">${modules}</div><span>${esc([s.host,...s.providers].join(' · '))}</span><div class="ga"><div>${status}${checked}</div>${go('privacy')}</div></div>`
   }
   return `<div class="row" ${attributes}>${service}<div class="tags">${modules}</div><div class="docs">${go('privacy')}${go('terms')}</div></div>`
  }
  const hero=`<section class="hero"><div><h1>${t('隱私與使用條款','Privacy and terms')}</h1><p>${t('選擇你使用的服務，了解資料如何處理，以及你能做哪些選擇。','Choose a service to see how it handles data and what you can control.')}</p></div>${artwork}</section>`
  const note=review?t('內部審閱版，所有草稿均未生效。','Internal review only. Drafts are not in force.'):t('「資料使用說明」與「使用須知」是功能摘要。正式文件另標生效日。','Data use and usage guides are summaries. Published policies and terms carry effective dates.')
  add(home(i),home(other),menu[0][2],'home',hero+filter+`<div class="row cols"><span>${t('服務','Service')}</span><span>${t('相關功能','Features')}</span><span>${t('文件','Documents')}</span></div>`+list.map(s=>row(s,false)).join('')+empty+`<p class="muted">${note}</p>`)
  const intro=(heading:string,description:string)=>`<section class="intro"><h1>${heading}</h1><p>${description}</p></section>`
  add(directory(i,'dashboard'),directory(other,'dashboard'),menu[1][2],'dashboard',intro(menu[1][2],t('「已實測」代表在測試的首頁上，僅同意後才出現 GA 標籤請求，拒絕或撤回後重載均未請求。點選資料使用說明可查看保存期限和追蹤選項。','Tested homepages requested the GA tag only after opt-in. Reloading after refusal or withdrawal did not request it. Open a data use guide for retention periods and tracking choices.'))+filter+`<div class="row data cols"><span>${t('服務','Service')}</span><span>${t('相關功能','Features')}</span><span>${t('主機及供應商','Hosting and providers')}</span><span>GA4</span></div>`+list.map(s=>row(s,true)).join('')+empty)
  const timeline=[...config.history.map(h=>({...h,name:'MR Legal Center',links:''})),...list.flatMap(s=>s.releases.map(h=>({...h,name:s.name[i],links:docs.map(k=>`<a href="${base+link(s,i,k,h.version)}">${title(s,k,i)}</a>`).join(' · ')})))].sort((a,b)=>b.date.localeCompare(a.date))
  add(directory(i,'history'),directory(other,'history'),menu[2][2],'history',intro(menu[2][2],t('中心改版與各服務已生效的政策版本。','Site changes and published policy versions.'))+timeline.map(h=>`<section class="event"><time>${h.date}</time><div><strong>${esc(h.name)}　v${h.version}</strong><p>${esc(h.summary[i])}</p>${h.links}</div></section>`).join(''))
  for(const s of list)for(const k of docs)for(const index of [-1,...s.releases.keys()]){
    const version=s.releases[index]?.version??''
    const release=s.releases[index]??s.releases[0]
    const pageTitle=title(s,k,i,review)
    const chunks=version?readArchive(s,index)[i][k]:sections(s,k,i,review)
    const notice=review&&!release?t('草稿尚未生效，請核對處理地區、保存期限、處理依據與部署設定。','Draft only. Verify processing locations, retention, processing grounds and production settings.'):release?`${version?t('封存版本 · ','Archived · '):''}v${release.version} · ${t('生效日','Effective')} ${release.date}`:t('這是功能摘要，正式文件尚未發布。','This is a feature summary. Formal documents are pending.')
    const switcher=`<aside class="side"><a class="back" href="${base+home(i)}">← ${menu[0][2]}</a><label for="project">${t('切換服務','Switch service')}</label><select id="project">${list.map(site=>`<option value="${base+link(site,i,k)}" ${s===site?'selected':''}>${esc(site.name[i])}</option>`).join('')}</select><div class="subnav">${docs.map(kind=>`<a ${active(k===kind)} href="${base+link(s,i,kind,version)}">${title(s,kind,i,review)}</a>`).join('')}</div>${version?`<a href="${base+link(s,i,k)}">${t('前往最新版','Current version')}</a>`:''}</aside>`
    const toc=`<aside class="toc"><b>${t('本頁目錄','On this page')}</b>${chunks.map(c=>`<a href="#${c.id}">${esc(c.label)}</a>`).join('')}<button id="print">${t('列印文件','Print document')}</button></aside>`
    const prose=chunks.map(c=>`<section id="${c.id}"><h2>${esc(c.label)}</h2>${c.body.map(p=>`<p>${esc(p).replaceAll(config.email,mail)}</p>`).join('')}</section>`).join('')
    const sources=k==='privacy'&&s.ga!=='off'?config.links.map(([l,url])=>`<a href="${esc(url)}" rel="noreferrer">${esc(l[i])} ${icon('external')}</a>`).join(''):''
    const article=`<article><div class="origin">${s.urls.map((url,n)=>`<a href="${esc(url)}" rel="noreferrer">${esc(n?new URL(url).hostname:s.name[i])} ${icon('external')}</a>`).join(' ')}</div><h1>${pageTitle}</h1><p class="notice">${notice}</p>${prose}<div class="sources">${sources}${mail}</div></article>`
    add(link(s,i,k,version),link(s,other,k,version),s.name[i]+' · '+pageTitle,'',`<div class="reader">${switcher}${article}${toc}</div>`)
  }
 }
 if(new Set(result.map(p=>p.path)).size!==result.length)throw Error('Duplicate route')
 return result
}
