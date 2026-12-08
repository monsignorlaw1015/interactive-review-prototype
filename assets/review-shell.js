
(()=>{
 function boot(){
  const all=s=>[...document.querySelectorAll(s)],pages=()=>all('[data-review-panel][id]');
  function diagramGroups(){
   for(const group of all('[data-review-diagram-group]')){
    group.querySelector(':scope > .review-diagram-tabs')?.remove();
    const items=[...group.querySelectorAll(':scope > [data-review-diagram-item]')];
    if(items.length<2){items.forEach(item=>item.hidden=false);continue;}
    const tabs=document.createElement('div');tabs.className='review-diagram-tabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','业务图示');
    const select=(index)=>{items.forEach((item,i)=>{item.hidden=i!==index;const button=tabs.children[i];button.classList.toggle('active',i===index);button.setAttribute('aria-selected',String(i===index));button.tabIndex=i===index?0:-1})};
    items.forEach((item,i)=>{const button=document.createElement('button');button.type='button';button.setAttribute('role','tab');button.textContent=item.dataset.reviewDiagramItem||`图 ${i+1}`;button.addEventListener('click',()=>select(i));tabs.append(button)});
    group.prepend(tabs);select(0);
   }
  }
  diagramGroups();
  const prd = document.querySelector('.review-prd');
  const featureSlot = prd?.querySelector('[data-prd-feature-slot]');
  const featureTarget = prd?.querySelector('[data-prd-feature-target]');
  if (featureSlot && featureTarget && !featureTarget.hasChildNodes()) featureTarget.append(featureSlot.content.cloneNode(true));
  const prdHeadings = [...(prd?.querySelectorAll('h2[id],h3[id]') || [])];
  const prdNav = document.querySelector('[data-review-nav="requirements"]');
  const prdEntries = [];
  function updatePrdNavigation() {
   if (!prdEntries.length || prdNav.hidden) return;
   const active = prdEntries.findLast(entry => entry.heading.getBoundingClientRect().top <= 195) || prdEntries[0];
   for (const entry of prdEntries) {
    if (entry === active) entry.link.setAttribute('aria-current', 'location');
    else entry.link.removeAttribute('aria-current');
    if (entry.children) entry.children.hidden = entry.chapter !== active.chapter;
   }
  }
  function buildPrdNavigation(nav) {
   prdEntries.length = 0;
   let chapter, children;
   for (const heading of prdHeadings) {
    const link = document.createElement('a');
    link.href = '#' + encodeURIComponent(heading.id);
    link.dataset.prdJump = heading.id;
    link.textContent = heading.textContent;
    if (!chapter || heading.tagName === 'H2') {
     chapter = document.createElement('div');
     children = document.createElement('div');
     children.className = 'review-prd-subnav';
     chapter.append(link, children);
     nav.append(chapter);
     prdEntries.push({ heading, link, chapter, children });
    } else {
     children.append(link);
     prdEntries.push({ heading, link, chapter });
    }
   }
  }
  function navigation(){for(const nav of all('[data-review-nav]')){nav.replaceChildren();if(nav===prdNav&&prdHeadings.length){buildPrdNavigation(nav);continue}for(const page of pages().filter(p=>p.dataset.reviewPanel===nav.dataset.reviewNav)){const a=document.createElement('a');a.href='#'+encodeURIComponent(page.id);a.dataset.reviewLink=page.id;a.textContent=page.dataset.reviewTitle||page.id;nav.append(a)}}}
  function show(id){
   const available=pages();if(!available.length)return;
   const page=available.find(p=>p.id===id)||available.find(p=>p.dataset.reviewPanel==='requirements')||available[0];
   navigation();available.forEach(p=>p.classList.toggle('review-current',p===page||(page.dataset.reviewPanel==='requirements'&&p.dataset.reviewPanel==='requirements')));
   all('[data-review-tab]').forEach(t=>{const on=t.dataset.reviewTab===page.dataset.reviewPanel;t.classList.toggle('active',on);t.setAttribute('aria-selected',String(on))});
   all('[data-review-nav]').forEach(n=>n.hidden=n.dataset.reviewNav!==page.dataset.reviewPanel);
   all('[data-review-link]').forEach(a=>{const on=a.dataset.reviewLink===page.id;a.classList.toggle('active',on);if(on)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
   const title=document.querySelector('[data-review-heading]');if(title)title.textContent=page.dataset.reviewPanel==='requirements'?'需求说明':(page.dataset.reviewTitle||page.id);
   history.replaceState(null,'','#'+encodeURIComponent(page.id));if(page.dataset.reviewPanel==='requirements'&&page.id!=='requirements-description')page.scrollIntoView({behavior:'instant',block:'start'});else window.scrollTo({top:0,behavior:'instant'});
   updatePrdNavigation();
   document.dispatchEvent(new CustomEvent('review:pagechange',{detail:{id:page.id,panel:page.dataset.reviewPanel}}));
  }
  function jumpToPrd(id) {
   const heading = prdHeadings.find(item => item.id === id);
   if (!heading) return false;
   if (prdNav.hidden) show(prd.closest('[data-review-panel]').id);
   heading.scrollIntoView({block:'start',behavior:'instant'});
   updatePrdNavigation();
   history.replaceState(null,'','#'+encodeURIComponent(id));
   return true;
  }
  document.addEventListener('click',e=>{const jump=e.target.closest('[data-prd-jump]');if(jump&&jumpToPrd(jump.dataset.prdJump)){e.preventDefault();return}const tab=e.target.closest('[data-review-tab]');if(tab){e.preventDefault();const p=pages().find(p=>p.dataset.reviewPanel===tab.dataset.reviewTab);if(p)show(p.id);return}const link=e.target.closest('[data-review-link]');if(link){e.preventDefault();show(link.dataset.reviewLink)}});
  const route=()=>{let id;try{id=decodeURIComponent(location.hash.slice(1))}catch{id=''}if(!prdHeadings.some(h=>h.id===id)){show(id);return}show(prd.closest('[data-review-panel]').id);jumpToPrd(id)};
  window.addEventListener('hashchange',route);route(); window.addEventListener('scroll',updatePrdNavigation,{passive:true}); window.addEventListener('scroll',()=>{const visible=pages().filter(p=>p.dataset.reviewPanel==='requirements'&&p.classList.contains('review-current'));if(!visible.length)return;let current=visible[0];for(const p of visible)if(p.getBoundingClientRect().top<=200)current=p;document.querySelectorAll('[data-review-nav="requirements"] [data-review-link]').forEach(a=>{const on=a.dataset.reviewLink===current.id;a.classList.toggle('active',on);if(on)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')})},{passive:true});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
