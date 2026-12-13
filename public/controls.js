function setupControls(){
  const byId=id=>document.getElementById(id)
  const root=document.documentElement
  byId('theme').onclick=()=>{
    root.dataset.theme=root.dataset.theme==='dark'?'light':'dark'
    try {localStorage.setItem('mr-legal:theme',root.dataset.theme)}catch{}
  }
  const project=byId('project')
  if(project)project.onchange=()=>location.assign(project.value)
  const print=byId('print')
  if(print)print.onclick=()=>window.print()
  const input=byId('query')
  if(!input)return
  const select=byId('filter')
  const rows=[...document.querySelectorAll('[data-search]')]
  function update(){
    const q=input.value.toLowerCase().normalize('NFKC').trim()
    let count=0
    for(const row of rows){
      const matches=row.dataset.search.toLowerCase().normalize('NFKC').includes(q)
      const allowed=!select.value||row.dataset.tags.split(' ').includes(select.value)
      row.hidden=!(matches&&allowed)
      if(!row.hidden)count++
    }
    byId('empty').hidden=count!==0
    byId('count').textContent=count+' / '+rows.length
  }
  input.oninput=update
  select.onchange=update
  byId('clear').onclick=()=>{input.value='';select.value='';update();input.focus()}
  update()
}
setupControls()
