(()=>{
'use strict'
const $=id=>document.getElementById(id),t=(a,b)=>document.documentElement.lang==='de'?b:a
const fields=[...$('calc').querySelectorAll('input,select,textarea')],types=[...document.querySelectorAll('[data-type]')],extras=[...document.querySelectorAll('[data-extra]')]
const cents=n=>Math.round((n+1e-9)*100)/100
let type='standard',active=[],latest=null,dirty=false
const val=()=>Object.fromEntries(fields.map(e=>[e.id,e.type==='number'?e.valueAsNumber:e.value]))
const initial={...val(),type,active:[],version:1}
function check(o){
 if(o?.version!==1||!types.some(b=>b.dataset.type===o.type)||!Array.isArray(o.active)||o.active.length>3||new Set(o.active).size!==o.active.length||!o.active.every(k=>extras.some(b=>k===b.dataset.extra)))return false
 return fields.every(e=>{let v=o[e.id]
 if(e.type==='number')return Number.isFinite(v)&&v>=+e.min&&v<=+e.max&&(e.step?Math.abs(cents(v)-v)<.00001:Number.isInteger(v))
 if(e.tagName==='SELECT')return Array.from(e.options).some(x=>x.value===v)
 return typeof v==='string'&&v.length<=e.maxLength
 })
}
function compute(q){
 const mult=q.type==='standard'?1:q.type==='move'?q.moveM:q.deepM
 const mins=(q.common+q.beds*q.bedM+q.baths*q.bathM)*mult
 const time=mins+q.active.reduce((s,k)=>s+q[k+'M'],0)
 const base=cents(mins*q.rate/60),pct=q.freq==='once'?0:q.freq==='week'?q.weekOff:q.twoOff
 const reduction=cents(base*pct/100),top=cents(Math.max(0,q.minFee-base+reduction)),cost=cents(q.cost*time/60+q.fixed)
 const total=cents(base-reduction+top+q.active.reduce((s,k)=>s+q[k+'Fee'],0))
 return {time,base,pct,reduction,top,cost,total,net:cents(total-cost)}
}
function render(){
 $('feedback').textContent='';const q={...val(),version:1,type,active:[...active]}
 const fmt=new Intl.NumberFormat(t('en-US','de-DE'),{style:'currency',currency:q.currency,minimumFractionDigits:2}),money=v=>fmt.format(v)
 types.forEach(b=>b.setAttribute('aria-pressed',type===b.dataset.type))
 extras.forEach(b=>{const k=b.dataset.extra;b.setAttribute('aria-pressed',active.includes(k));b.querySelector('span').textContent=Number.isFinite(q[k+'Fee'])?'+'+money(q[k+'Fee']).replace(/[.,]00(?=\s|$)/,''):'—'})
 const valid=check(q)&&fields.every(f=>f.validity.valid)
 $('error').hidden=valid;$('output').hidden=!valid;$('store').disabled=!valid
 hide();if(!valid){
 latest=null;hide();$('quickPrice').textContent='—';$('breakdown').textContent=''
 const el=fields.find(f=>!f.validity.valid);if(el&&el.closest('details'))el.closest('details').open=true
 $('error').textContent=t('Check the highlighted value. Enter a valid positive rate and use whole numbers for rooms.','Werte prüfen. Positiven Satz und ganze Zimmerzahlen eingeben.');return}
 const {time,base,pct,reduction,top,cost,total,net}=compute(q);latest={...q,total};hide()
 $('vendor').textContent=q.company||t('Home cleaning','Hausreinigung');$('biz').textContent=q.contactInfo
 $('number').textContent=q.ref;$('for').textContent=q.client||t('Residential service','Privathaushalt')
 $('today').textContent=new Date().toLocaleDateString(t('en-US','de-DE'),{dateStyle:'medium'})
 $('lines').replaceChildren()
 function line(label,sum,desc=''){const row=document.createElement('div'),item=document.createElement('span'),amount=document.createElement('b');row.className='row';item.textContent=label;amount.textContent=money(sum)
 if(desc){let d=document.createElement('small');d.textContent=desc;item.append(d)}
 row.append(item,amount);$('lines').append(row)}
 line(types.find(b=>b.dataset.type===type).textContent,base,q.beds+t(' bedrooms · ',' Schlafzimmer · ')+q.baths+t(' bathrooms',' Bäder'))
 if(reduction)line(t('Recurring discount ','Rabatt ')+pct+'%',-reduction)
 if(top)line(t('Minimum adjustment','Mindestpreis-Ausgleich'),top)
 for(let b of extras){let k=b.dataset.extra;if(active.includes(k))line(b.querySelector('b').textContent,q[k+'Fee'])}
 $('price').textContent=$('quickPrice').textContent=money(total)
 $('repeat').textContent=$('freq').selectedOptions[0].textContent;$('scope').textContent=q.note
 let rounded=Math.round(time);$('hours').textContent=Math.floor(rounded/60)+' h '+rounded%60+' min'
 $('totalcost').textContent=money(cost);$('profit').textContent=money(net)
 $('warning').textContent=(net<0?t('Below direct costs. ','Unter den direkten Kosten. '):'')+(total?(100*net/total).toFixed(1)+'% · ':'')+t('Before overhead and taxes','Vor Fixkosten und Steuern')
 $('warning').style.color=net<0?'#982810':'#31514a'
 $('breakdown').textContent=money(cents(time*q.cost/60))+' + '+money(q.fixed)+' = '+money(cost)
}
function apply(o){
 if(!check(o))throw Error('Invalid quote')
 fields.forEach(e=>e.value=o[e.id]);active=[...o.active];type=o.type;render()
}
function read(){return latest?{...latest,active:[...active]}:null}
window.tidy={read,load:o=>{apply(o);dirty=true;$('calculator').scrollIntoView()}}
function changed(){dirty=true;render()}
$('calc').oninput=changed;$('calc').onsubmit=e=>e.preventDefault()
types.forEach(b=>b.onclick=()=>{type=b.dataset.type;changed()})
extras.forEach(b=>b.onclick=()=>{let k=b.dataset.extra;active=active.includes(k)?active.filter(x=>x!==k):[...active,k];changed()})
for(let b of document.querySelectorAll('[data-room]'))b.onclick=()=>{const e=$(b.dataset.room);b.textContent==='+'?e.stepUp():e.stepDown();changed()}
$('edit').onclick=()=>{$('contact').open=true;$('company').focus()}
const replace=()=>!dirty||confirm(t('Replace current edits? Save a file first if needed.','Änderungen verwerfen? Bei Bedarf vorher speichern.'))
$('fresh').onclick=()=>{if(!replace())return
 const old=val(),q={...initial};for(let k of ['company','contactInfo','rate','currency','cost','fixed',...Array.from($('rates').querySelectorAll('input'),e=>e.id)])q[k]=old[k]
 q.ref='Q-'+Date.now().toString().slice(-8);if(!check(q)){msg(t('Check rates first.','Erst Preise prüfen.'));return}
 apply(q);dirty=false;$('contact').open=true;$('client').focus()}
$('sample').onclick=()=>{if(replace()){apply(initial);dirty=false}}
function msg(x){$('feedback').textContent=x}
$('store').onclick=()=>{if(!latest)return;let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(read(),null,2)],{type:'application/json'}));a.download='TidyBid-private.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),15000);dirty=false;msg(t('Private file created. Keep it off the client email.','Interne Datei erstellt. Nicht an Kunden senden.'))}
$('restore').onclick=()=>$('openfile').click()
$('openfile').onchange=async e=>{let f=e.target.files[0];e.target.value='';if(!f)return
try{if(f.size>20000)throw Error();let q=JSON.parse(await f.text());if(!check(q))throw Error()
if(replace()){apply(q);dirty=false;msg(t('Quote restored.','Angebot geladen.'))}}catch{msg(t('Invalid quote file. No changes made.','Ungültige Datei. Keine Änderungen.'))}}
$('print').onclick=()=>{if(latest)window.print()}
$('copy').onclick=async()=>{if(!latest)return;try{await navigator.clipboard.writeText($('paper').innerText);$('copy').textContent=t('Copied ✓','Kopiert ✓');setTimeout(()=>$('copy').textContent=t('Copy quote','Text kopieren'),1800)}catch{const r=document.createRange();r.selectNodeContents($('paper'));const sel=getSelection();sel.removeAllRanges();sel.addRange(r);$('copy').textContent=t('Copy selection','Auswahl kopieren')}}
const mode=new URLSearchParams(location.search).get('service');if(types.some(b=>b.dataset.type===mode))type=mode
render()
function hide(){$('quick').hidden=$('paper').getBoundingClientRect().top<innerHeight*.67||!latest}
window.addEventListener('scroll',hide,{passive:true});window.addEventListener('resize',hide);hide()
})()