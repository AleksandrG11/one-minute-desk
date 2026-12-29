(() => {
'use strict';
const $=s=>document.querySelector(s), all=s=>Array.from(document.querySelectorAll(s));
const list=all('article'),search=$('#search'),saved=$('#saved'),key='one-minute-desk-bookmarks';
let marks=new Set(),filter='all',onlySaved=false;
try{const src=JSON.parse(localStorage.getItem(key)||'[]');marks=new Set(list.map(x=>x.dataset.key).filter(s=>src.includes(s)))}catch{}
function normalize(s){return s.toLowerCase().replace(/[×✕]/g,'x').normalize('NFKD').replace(/[^a-z0-9]/g,'')}
function render(){
 let n=0;
 const query=search.value.trim().split(/\s+/).map(normalize).filter(Boolean);
 for(const card of list){
  const savedHere=marks.has(card.dataset.key);
  card.querySelector('.save').setAttribute('aria-pressed',String(savedHere));
  const hay=normalize(card.textContent+' '+card.dataset.key+' '+card.dataset.tags);
  card.hidden=!(query.every(piece=>hay.includes(piece))&&(filter==='all'||card.dataset.gr===filter)&&(!onlySaved||savedHere));
  if(!card.hidden)n++;
 }
 $('#n').textContent=String(marks.size);
 $('#count').textContent=String(n);
 $('#empty').hidden=n>0;
 $('#empty h3').textContent=onlySaved&&marks.size===0?'No saved tools yet':'No matching tools';
 $('#empty p').textContent=onlySaved&&marks.size===0?'Clear the filter, then use the bookmark on a tool to save it here.':'Try a different search or clear the filters.';
 $('#clear').hidden=!query.length&&filter==='all'&&!onlySaved;
 saved.setAttribute('aria-pressed',String(onlySaved));
 for(const btn of all('[data-cat]'))btn.setAttribute('aria-pressed',String(btn.dataset.cat===filter));
}
for(const c of list)c.querySelector('.save').onclick=()=>{
 const id=c.dataset.key;
 if(marks.has(id))marks.delete(id);else marks.add(id);
 try{localStorage.setItem(key,JSON.stringify([...marks]))}catch{}
 render();
};
for(const b of all('[data-cat]'))b.onclick=()=>{filter=b.dataset.cat;render()};
function clear(){filter='all';search.value='';onlySaved=false;render()}
$('#clear').onclick=clear;
$('nav a').onclick=clear;
saved.onclick=()=>{const next=!onlySaved;clear();onlySaved=next;render();$('#tools').scrollIntoView({block:'start'})};
search.oninput=render;
search.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();const hits=list.filter(c=>!c.hidden);if(hits.length===1)hits[0].querySelector('h3 a').click();else $('#tools').scrollIntoView({block:'start'})}};
document.addEventListener('keydown',e=>{if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&document.activeElement!==search){e.preventDefault();search.focus()}else if(e.key==='Escape')clear()});
render();
})();
