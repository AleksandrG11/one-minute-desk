'use strict';
const $=id=>document.getElementById(id),de=document.documentElement.lang==='de',t=(a,b)=>de?b:a,{PDFDocument,PDFName,degrees}=PDFLib;
let pages=[],historyList=[],busy=false,dragId=null,seq=0,trial=false;
const msg=x=>{$('status').textContent=x;if(x)$('status').scrollIntoView({block:'nearest'})};
const setBusy=v=>{busy=v;for(const id of ['editor','start'])$(id).inert=v};
function remember(){historyList.push(pages);if(historyList.length>20)historyList.shift();pages=pages.slice()}
function move(a,b){if(a===b||a<0||b<0||b>=pages.length)return;remember();pages.splice(b,0,...pages.splice(a,1));render()}
function render(){
 $('result').textContent='';msg('');$('editor').hidden=!pages.length;$('start').hidden=!!pages.length;$('pages').replaceChildren();$('undo').disabled=!historyList.length;
 $('count').textContent=pages.length+' '+(pages.length===1?t('page','Seite'):t('pages','Seiten'));
 document.querySelector('#editor .pick').textContent=trial?t('Use my PDFs','Eigene PDFs') : t('+ Add PDFs','+ PDFs hinzufügen');
 pages.forEach((p,i)=>{
 let card=document.createElement('div');card.className='card';card.draggable=true;card.innerHTML='<button class="thumb"><img draggable="false" alt=""></button><b></b><div class="tools"></div>';
 const label=(i+1)+' · '+p.file.name+' / '+(p.n+1);
 card.querySelector('b').textContent=label;card.title=label;
 const img=card.querySelector('img');img.src=p.src;
 if(p.r){let c=document.createElement('canvas'),g=c.getContext('2d'),o=p.original;
 c.width=p.r%180?o.height:o.width;c.height=p.r%180?o.width:o.height;g.translate(c.width/2,c.height/2);g.rotate(p.r*Math.PI/180);g.drawImage(o,-o.width/2,-o.height/2);img.src=c.toDataURL('image/jpeg',.88)}
 const thumb=card.querySelector('.thumb');thumb.ariaLabel=t('Inspect ','Prüfen ')+label;
 thumb.onclick=()=>{$('large').src=img.src;document.querySelector('dialog').showModal()};
 function tool(s,l,f,d){const b=document.createElement('button');b.textContent=s;b.title=l;b.ariaLabel=l+' '+(i+1);b.onclick=f;b.disabled=!!d;card.querySelector('.tools').append(b)}
 tool('←',t('Move earlier','Nach vorne'),()=>move(i,i-1),i===0);tool('→',t('Move later','Nach hinten'),()=>move(i,i+1),i===pages.length-1);
 tool('↻',t('Rotate','Drehen'),()=>{remember();pages[i]={...p,r:(p.r+90)%360};render()});
 tool('×',t('Delete','Entfernen'),()=>{remember();pages.splice(i,1);render()},pages.length===1);
 card.ondragstart=e=>{dragId=i;e.dataTransfer.setData('text/plain',String(i))};card.ondragend=()=>dragId=null;
 card.ondragover=e=>e.preventDefault();card.ondrop=e=>{if(dragId!==null){e.stopPropagation();e.preventDefault();move(dragId,i);dragId=null}};
 $('pages').append(card)
 })
 refreshRanges()
}
async function add(files,sample=false){
 if(busy||!files.length)return;setBusy(true);$('result').textContent='';msg(t('Reading pages…','Seiten werden gelesen…'));
 try{
 const base=trial||sample?[]:pages,added=[];
 const limit=t('The limit is 30 MB and 100 pages. Try fewer files.','Maximal 30 MB und 100 Seiten. Wähle weniger Dateien.');
 if(files.length>100||[...new Set([...pages,...historyList.flat()].map(p=>p.file)),...files].reduce((s,f)=>s+f.size,0)>30000000)throw limit;
 for(const f of files){
 const bytes=new Uint8Array(await f.arrayBuffer());if(!new TextDecoder().decode(bytes.slice(0,1024)).includes('%PDF-'))throw 1;
 const doc=await PDFDocument.load(bytes,{updateMetadata:false});
 if(['AcroForm','OpenAction','AA','Collection'].some(k=>doc.catalog.has(PDFName.of(k)))||['JavaScript','EmbeddedFiles'].some(k=>doc.catalog.lookup(PDFName.of('Names'))?.has(PDFName.of(k))))throw t('Use plain PDFs without forms, scripts, attachments or open actions.','Nutze einfache PDFs ohne Formulare, Skripte, Anhänge oder Startaktionen.');
 if(!doc.getPageCount()||doc.getPageCount()+base.length+added.length>100)throw limit;
 const file={name:f.name,size:f.size,doc,id:seq++};
 const task=pdfjsLib.getDocument({data:bytes.slice(),isEvalSupported:false,useWorkerFetch:false,useWasm:false,verbosity:0,stopAtErrors:true,maxImageSize:24000000,enableXfa:false,isOffscreenCanvasSupported:false,isImageDecoderSupported:false,useSystemFonts:true});
 try{const pdf=await task.promise;if(pdf.numPages!==doc.getPageCount())throw 1;
 for(let n=0;n<pdf.numPages;n++){
 const pg=await pdf.getPage(n+1),v=pg.getViewport({scale:1}),viewport=pg.getViewport({scale:Math.min(820/v.width,960/v.height)}),c=document.createElement('canvas');
 c.width=Math.ceil(viewport.width);c.height=Math.ceil(viewport.height);if(!c.width||!c.height)throw 1;
 await pg.render({canvas:c,viewport}).promise;
 const src=c.toDataURL('image/jpeg',.88);c.width=c.height=0;
 const original=new Image();original.src=src;await original.decode();
 added.push({n,r:0,file,src,original});pg.cleanup()
 }}finally{await task.destroy()}
 }
 if(base.length)remember();else historyList=[];
 pages=base.concat(added);trial=sample;render();window.scrollTo(0,0)
 }catch(e){msg((typeof e==='string'?e:t('Choose a readable, unlocked PDF.','Wähle ein lesbares PDF ohne Passwort.'))+' '+t('Nothing added.','Nichts hinzugefügt.'))}finally{setBusy(false)}
}
for(let b of document.querySelectorAll('.pick'))b.onclick=()=>$('chooser').click();
$('chooser').onchange=e=>{add([...e.target.files]);e.target.value=''};
document.ondragover=e=>{e.preventDefault();if(dragId===null)document.body.classList.add('drag')};
document.ondragleave=e=>{if(!e.relatedTarget)document.body.classList.remove('drag')};
document.ondrop=e=>{e.preventDefault();document.body.classList.remove('drag');add([...e.dataTransfer.files])};
$('sample').onclick=()=>add(examples[de?'de':'en'].map((s,i)=>new File([Uint8Array.from(atob(s),x=>x.charCodeAt(0))],i?'Riviera.pdf':t('Alps.pdf','Alpen.pdf'))),true);
$('undo').onclick=()=>{pages=historyList.pop();render()};
$('reset').onclick=()=>{pages=[];historyList=[];trial=false;$('large').removeAttribute('src');$('plus').checked=false;$('name').value=$('name').defaultValue;render();window.scrollTo(0,0)};
$('lang').onclick=e=>{if(pages.length&&!confirm(t('Changing language clears this document. Continue?','Sprachwechsel leert dieses Dokument. Weiter?')))e.preventDefault()};
$('plus').onchange=$('name').oninput=()=>{$('result').textContent=''};
async function produce(pages){
 const out=await PDFDocument.create(),index=tool!=='split'&&$('plus').checked;
 if(index){
 const sections=[];for(let p of pages){let last=sections.at(-1);if(last?.file===p.file)last.count++;else sections.push({file:p.file,count:1})}
 const size=de?[595,842]:[612,792],total=Math.ceil(sections.length/22);let dest=total+1;
 for(let i=0;i<total;i++){
 const p=out.addPage(size),c=document.createElement('canvas');c.width=size[0]*2;c.height=size[1]*2;const g=c.getContext('2d');g.scale(2,2);g.fillStyle='white';g.fillRect(0,0,...size);g.fillStyle='#5836d3';g.font='bold 32px Arial';g.fillText(t('File index','Verzeichnis'),40,70);g.font='bold 14px Arial';g.fillText(t('Source file','Quelldatei'),40,111);g.fillText(t('PDF pages','PDF-Seiten'),size[0]-130,111);
 sections.slice(i*22,i*22+22).forEach(({file,count},j)=>{g.fillStyle='#211a38';g.font='16px Arial';const y=145+j*28;g.fillText(file.name,40,y,size[0]-194);g.fillText(String(dest)+(count>1?'–'+(dest+count-1):''),size[0]-130,y);dest+=count});
 p.drawImage(await out.embedPng(c.toDataURL()),{x:0,y:0,width:size[0],height:size[1]})
 }}
 const copies=new Map();for(const f of new Set(pages.map(p=>p.file))){let group=pages.filter(p=>p.file===f);let x=await out.copyPages(f.doc,group.map(p=>p.n));group.forEach((p,i)=>copies.set(p,x[i]))}
 for(const p of pages){const page=copies.get(p);page.setRotation(degrees((page.getRotation().angle+p.r)%360));out.addPage(page)}
 return {data:await out.save(),count:out.getPageCount()}
}
const services={
 merge:[t('Merge PDF files','PDFs zusammenfügen'),document.querySelector('.pitch p').textContent],
 split:[t('Split a PDF','PDF teilen'),t('Turn a document into separate PDFs by page or range. Download them together in a ZIP.','Erstelle einzelne PDFs pro Seite oder Bereich und speichere sie in einem ZIP.')],
 remove:[t('Delete PDF pages','PDF-Seiten entfernen'),t('Enter the pages to leave out. Save a shorter PDF and keep your original intact.','Gib die zu entfernenden Seiten ein und speichere eine gekürzte Kopie.')],
 extract:[t('Extract PDF pages','Seiten extrahieren'),t('Select the pages you need and combine them into one smaller document.','Wähle die gewünschten Seiten und speichere sie zusammen als neues PDF.')],
 rotate:[t('Rotate PDF pages','PDF-Seiten drehen'),t('Fix sideways scans individually or turn the whole document in 90° steps.','Drehe einzelne Seiten oder das ganze PDF in Schritten von 90°.')],
 reorder:[t('Reorder PDF pages','Seiten sortieren'),t('Drag pages into place or reverse the entire document with one click.','Ziehe Seiten an die richtige Stelle oder kehre die Reihenfolge mit einem Klick um.')]
}
const normalTitle=document.title;
let tool='merge'
function chooseTool(v){
 tool=Object.hasOwn(services,v)?v:'merge'
 let [title,description]=services[tool]
 document.querySelector('h1').textContent=title;document.title=tool==='merge'?normalTitle:title+' | Leafbind'
 document.querySelector('.pitch p').textContent=description
 document.querySelectorAll('nav a').forEach(a=>{a.classList.toggle('active',a.dataset.tool===tool);if(a.dataset.tool===tool)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')})
 $('lang').href=(de?'tool.html':'tool-de.html')+'?tool='+tool
 $('mode').textContent=title;$('plus').closest('label').hidden=tool==='split'
 $('each').hidden=tool!=='split';$('turn').hidden=tool!=='rotate';$('reverse').hidden=tool!=='reorder'
 $('options').hidden=tool==='merge'
 $('ranges').hidden=$('rangeHelp').hidden=$('rangeLabel').hidden=!['split','extract','remove'].includes(tool)
 $('rangeLabel').textContent=tool==='split'?t('One PDF per range','Ein PDF je Bereich'):tool==='extract'?t('Pages to keep','Seiten behalten'):t('Pages to leave out','Seiten auslassen')
 $('save').textContent=tool==='split'?t('Download ZIP ↓','ZIP speichern ↓'):t('Download PDF ↓','PDF speichern ↓')
 render()
}
document.querySelectorAll('nav a').forEach(a=>a.onclick=e=>{
 if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
 e.preventDefault();if(busy)return
 try{history.pushState(null,'',a.href)}catch{}
 chooseTool(a.dataset.tool);window.scrollTo(0,0)
})
window.onpopstate=()=>chooseTool(new URLSearchParams(location.search).get('tool'))
function groups(){return $('ranges').hidden?[pages]:groupsFor(pages,tool,$('ranges').value)}
function groupsFor(pages,tool,ranges){
 const seen=new Set(),sets=[]
 for(let seg of ranges.split(',')){
 let m=seg.trim().match(/^(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?$/)
 if(!m)return null
 let a=+m[1],b=+(m[2]||m[1])
 if(!a||a>b||b>pages.length)return null
 let seq=[];for(let i=a-1;i<b;i++){if(seen.has(i))return null;seen.add(i);seq.push(pages[i])}
 sets.push(seq)
 }
 if(tool==='split')return sets
 if(tool==='extract')return [sets.flat()]
 let kept=pages.filter((p,i)=>!seen.has(i));return kept.length?[kept]:null
}
function refreshRanges(){
 $('ranges').value=tool==='split'?pages.map((_,i)=>i+1).join(', '):tool==='remove'&&pages.length>1?String(pages.length):tool==='extract'?'1':''
 inspect()
}
function inspect(){
 $('result').textContent=''
 const sets=groups(),included=new Set(sets?.flat()||[])
 $('ranges').setAttribute('aria-invalid',String(!sets))
 $('save').disabled=!sets
 $('rangeHelp').textContent=!sets?t('Enter existing pages once, e.g. 1, 3-4. Keep at least one page.','Vorhandene Seiten einmal eingeben, z. B. 1, 3-4. Mindestens eine Seite behalten.'):
 (tool==='split'?sets.length+' PDF · ':'')+included.size+' / '+pages.length+t(' pages included. Use current positions, e.g. 1-2, 4. Editing resets ranges.',' Seiten enthalten. Aktuelle Positionen eingeben, z. B. 1-2, 4. Änderungen setzen die Bereiche zurück.')
 document.querySelectorAll('.card').forEach((card,i)=>{card.classList.toggle('omit',!$('ranges').hidden&&!included.has(pages[i]));card.classList.toggle('include',!$('ranges').hidden&&included.has(pages[i]))})
}
$('each').onclick=refreshRanges;$('ranges').oninput=inspect
$('reverse').onclick=()=>{remember();pages.reverse();render()}
$('turn').onclick=()=>{remember();pages=pages.map(p=>({...p,r:(p.r+90)%360}));render()}
$('save').onclick=async()=>{
 let sets=groups()
 if(busy||!pages.length||!sets)return
 setBusy(true);msg(t('Preparing PDF…','PDF wird erstellt…'))
 try{
 let base=$('name').value.trim().replace(/\.(pdf|zip)$/i,'').replace(/[^\p{L}\p{N} _.-]/gu,'_').replace(/^\.+/,'')||'Leafbind'
 let blob,note,ext
 if(tool==='split'){
 let entries=[],total=0
 for(let [i,g] of sets.entries()){
 const {data}=await produce(g);total+=data.byteLength
 if(total>120e6)throw 1
 entries.push([base+'-'+String(i+1).padStart(3,'0')+'.pdf',data])
 }
 blob=archive(entries);ext='.zip';note=entries.length+' PDF'
 }else{const {data,count}=await produce(sets[0]);blob=new Blob([data],{type:'application/pdf'});ext='.pdf';note=count+' '+(count===1?t('page','Seite'):t('pages','Seiten'))}
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=base+ext;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);msg('');$('result').textContent=t('Download requested','Download angefordert')+' · '+a.download+' · '+note
 }catch{msg(t('Could not save. Try fewer pages. ZIP contents are limited to 120 MB.','Speichern fehlgeschlagen. Weniger Seiten auswählen. ZIP-Inhalt maximal 120 MB.'))}finally{setBusy(false)}
}
chooseTool(new URLSearchParams(location.search).get('tool'))

// A recipe describes the order of input pages. No source identifiers or PDF contents.
let plan=null
const say=x=>$('recipeStatus').textContent=x
function inputs(){return [...new Set(pages.map(p=>p.file))].sort((a,b)=>a.id-b.id)}
function spec(){
 const src=inputs()
 return {v:1,name:$('recipeName').value.trim()||t('Weekly packet','Wochenmappe'),tool,shape:src.map(f=>f.doc.getPageCount()),order:pages.map(p=>[src.indexOf(p.file),p.n,p.r]),range:$('ranges').hidden?'':$('ranges').value,index:tool!=='split'&&$('plus').checked}
}
function valid(x){
 if(x?.v!==1||typeof x.tool!=='string'||!Object.hasOwn(services,x.tool)||typeof x.index!=='boolean'||typeof x.name!=='string'||!x.name.trim()||x.name.length>45||typeof x.range!=='string'||x.range.length>450)return false
 if(!Array.isArray(x.shape)||!x.shape.length||x.shape.length>100||!x.shape.every(n=>Number.isInteger(n)&&n>0&&n<=100)||x.shape.reduce((a,b)=>a+b,0)>100)return false
 if(!Array.isArray(x.order)||!x.order.length||x.order.length>100)return false
 let seen=new Set()
 for(let a of x.order){
 if(!Array.isArray(a)||a.length!==3||!a.every(Number.isInteger))return false
 const [i,j,k]=a,id=i+':'+j
 if(i<0||i>=x.shape.length||j<0||j>=x.shape[i]||![0,90,180,270].includes(k)||seen.has(id))return false
 seen.add(id)
 }
 if(!['split','extract','remove'].includes(x.tool))return x.range===''
 return !!groupsFor(x.order,x.tool,x.range)
}
function showPlan(){
 $('applyPlan').hidden=!plan
 $('discard').hidden=!plan
 $('planInfo').textContent=plan?plan.name+' · '+services[plan.tool][0]+' · '+t('Input pages by file','Seiten je Eingabedatei')+' '+plan.shape.join(' + ')+(plan.range?' · '+plan.range:'')+(plan.index?' · '+t('Index','Verzeichnis'):''):''
}
$('savePlan').onclick=()=>{
 const x=spec()
 if(!pages.length||!valid(x)||!groups())return say(t('Check your page ranges and source files first.','Prüfe zuerst Seitenbereiche und Quelldateien.'))
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([JSON.stringify(x,null,2)],{type:'application/json'}))
 a.download='Leafbind-'+x.name.replace(/[^a-zA-Z0-9äöüÄÖÜß_-]/g,'-')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),20000)
 say(t('Recipe exported. Next time open the new PDFs in the same order, then load the recipe.','Vorlage exportiert. Öffne beim nächsten Mal die neuen PDFs in derselben Reihenfolge und lade dann die Vorlage.'))
}
$('loadPlan').onclick=()=>$('planFile').click()
$('planFile').onchange=async e=>{
 const f=e.target.files[0];if(!f||busy)return
 e.target.value='';plan=null;showPlan()
 try{if(f.size>24000)throw Error();const p=JSON.parse(await f.text());if(!valid(p))throw Error()
 plan=p;showPlan();say(t('Check the file order. Applying replaces page edits.','Prüfe die Reihenfolge. Anwenden ersetzt Seitenänderungen.'))}
 catch{say(t('Invalid Leafbind recipe. No changes applied.','Ungültige Leafbind-Vorlage. Nichts geändert.'))}
}
$('discard').onclick=()=>{plan=null;showPlan();say('')}
$('applyPlan').onclick=()=>{
 if(!plan||busy)return
 const src=inputs()
 if(plan.shape.join(',')!==src.map(f=>f.doc.getPageCount()).join(',')||pages.length!==plan.shape.reduce((a,b)=>a+b,0)){
 say(t('Page counts differ. Clear and open all matching files in order. Nothing changed.','Seitenzahlen stimmen nicht. Leeren und passende Dateien der Reihe nach öffnen. Nichts geändert.'));return}
 const old=pages
 const target=plan.order.map(([i,j,k])=>({...old.find(p=>p.file===src[i]&&p.n===j),r:k}))
 if(target.some(p=>!p.file))return
 remember();pages=target
 const key=plan.tool
 try{history.replaceState(null,'',(de?'tool-de.html':'tool.html')+'?tool='+key)}catch{}
 chooseTool(key);$('plus').checked=plan.index;$('ranges').value=plan.range;$('recipeName').value=plan.name;inspect()
 say(t('Recipe applied. Review the result before downloading.','Vorlage angewendet. Prüfe das Ergebnis vor dem Download.'))
 $('editor').scrollIntoView({block:'start'})
}
$('reset').addEventListener('click',()=>{plan=null;$('recipeName').value='';showPlan();say('')})
$('save').addEventListener('click',()=>{$('recipe').open=true})

document.querySelector('.repeatHint')?.addEventListener('click',()=>{$('recipe').open=true})
if(location.hash==='#recipe')$('recipe').open=true
function showExport(){for(const s of ['saveTitle','savePlan'])$(s).hidden=!pages.length}
const observer=new MutationObserver(showExport);observer.observe($('editor'),{attributes:true,attributeFilter:['hidden']});showExport()
