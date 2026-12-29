
'use strict';
const $=s=>document.getElementById(s), esc=v=>String(v??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c])),
 lines=s=>s.split(/\r\n?|\n/).map(x=>x.trim()).filter(Boolean), range=n=>Array.from({length:n},(_,i)=>i),uniq=a=>[...new Set(a)],
 required=(a,msg)=>{if(!a)throw new Error(msg);return a},
 integer=(x,lo,hi,title)=>{required(x!==''&&Number.isInteger(+x)&&+x>=lo&&+x<=hi,`${title} must be a whole number from ${lo} to ${hi}.`);return +x},
 csv=arr=>'\uFEFF'+arr.map(row=>row.map(x=>'"'+String(x??'').replace(/^[\s]*[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n'),
 table=(headers,rows)=>`<table><thead><tr>${headers.map(h=>`<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(v=>`<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`,
 day=86400000,iso=t=>new Date(t).toISOString().slice(0,10),date=s=>{let t=Date.parse(s+'T00:00:00Z');required(/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(t)&&iso(t)===s&&+s.slice(0,4)>=1901&&+s.slice(0,4)<=2199,'Choose a valid date from 1901 to 2199.');return t},
 fmt=(t,yr=false)=>new Date(t).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:yr?'numeric':undefined,timeZone:'UTC'}),
 now=()=>new Date(Date.now()-new Date().getTimezoneOffset()*60000).getTime(),
 stamp=t=>new Date(t).toISOString().slice(0,19).replace(/[-:]/g,'')+'Z',
 shuffle=a=>{let copy=[...a];for(let k=a.length-1;k>0;k--){let j=Math.floor(Math.random()*(k+1));[copy[k],copy[j]]=[copy[j],copy[k]]}return copy}
function amount(n,one,more=one+'s'){return n+' '+(n===1?one:more)}
function ics(events,allDay=true){
 const dt=t=>allDay?';VALUE=DATE:'+iso(t).replaceAll('-',''):':'+stamp(t);
 function fold(s){let k=0;return Array.from(s,c=>{k+=new TextEncoder().encode(c).length;if(k>73){k=new TextEncoder().encode(c).length+1;return '\r\n '+c}return c}).join('')}
 let doc=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//'+config.name+'//Planner//EN','CALSCALE:GREGORIAN'];
 events.forEach(([title,t,end],i)=>doc.push('BEGIN:VEVENT',`UID:${t}-${i}-${config.slug}@calendar.invalid`,'DTSTAMP:'+stamp(Date.now()),'DTSTART'+dt(t),'DTEND'+dt(end??(t+day)),fold('SUMMARY:'+title.replace(/[\\;,]/g,x=>'\\'+x).replace(/\r?\n/g,'\\n')),'TRANSP:TRANSPARENT','END:VEVENT'))
 return [...doc,'END:VCALENDAR',''].join('\r\n')
}
function readCSV(s){
 let cells=[],rows=[],cell='',quoted=false;
 let sep=s.split(/[\r\n]/)[0].includes('\t')?'\t':s.split(/[\r\n]/)[0].includes(',')?',':s.split(/[\r\n]/)[0].includes(';')?';':',';
 for(let i=0;i<s.length;i++){
  let ch=s[i];if(ch==='"'&&(quoted||!cell)){if(quoted&&s[i+1]==='"'){cell+='"';i++}else quoted=!quoted}
  else if(!quoted&&(ch===sep||ch==='\n'||ch==='\r')){cells.push(cell.trim());cell='';if(ch!==sep){if(cells.some(Boolean))rows.push(cells);cells=[]}}
  else cell+=ch
 }
 required(!quoted,'Close the quoted field in your CSV.');cells.push(cell.trim());if(cells.some(Boolean))rows.push(cells);return rows
}
function download(name,data){
 const type={'ics':'text/calendar','txt':'text/plain','csv':'text/csv','html':'text/html','svg':'image/svg+xml'}[name.split('.').pop()]||'application/octet-stream';
 const a=document.createElement('a');let href=URL.createObjectURL(new Blob([data],{type:type+';charset=utf-8'}));a.href=href;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),60000)
}
let state={},product=null,pending=false;
function values(){return Object.fromEntries(config.fields.map(([id])=>[id,$(id).value.trim()]))}
function update(){
 if(pending)return;
 $('alert').textContent='';$('actions').innerHTML='';product=null;
 try{
  let data=values();
  for(const [id,label,type,,hint] of config.fields){if(['text','area'].includes(type))required(data[id].length<=(type==='area'?24000:90),`Shorten ${label.toLowerCase()}.`)}
  product=build(data,state);
  $('paper').innerHTML=product.html;
  $('count').textContent=product.summary;
  $('actions').innerHTML=(product.buttons||'')+product.files.map(([name,,label],i)=>`<button data-file="${i}">${esc(label||('Save '+name.split('.').pop().toUpperCase()))}</button>`).join('')+'<button class="primary" data-do="print">Print / PDF</button>';
  $('alert').textContent=product.note||'';
 }catch(e){$('paper').innerHTML='<div class="empty">Your preview will appear here.</div>';$('count').textContent='Check your settings';$('alert').textContent=e.message}
}
function reset(blank=false){
 state={};$('settings').reset();
 config.fields.forEach(([id,,type,value])=>{
  if(typeof value==='string'&&value.startsWith('$date'))value=iso(now()+day*(+value.substring(5)));
  if(value==='$time')value=iso(now()+day)+'T12:00';
  $(id).value=blank&&['text','area'].includes(type)?'':value;
 });
 if($('upload'))$('upload').value='';update()
}
function handleAction(e){
 let b=e.target.closest('button');if(!b||pending)return;
 const key=b.dataset.do,index=b.dataset.file;
 if(key==='reset'||key==='blank'){if(window.confirm(key==='reset'?'Replace your current work with the example?':'Clear the current entries and files?'))reset(key==='blank');return}
 if(!product)return;
 if(index!==undefined){let [name,data]=product.files[+index];download(name,typeof data==='function'?data():data);return}
 if(key==='print'){window.print();return}
 product.act?.(key);update()
}
function init(){
 $('settings').onsubmit=e=>e.preventDefault();$('settings').oninput=e=>{if(e.target.id==='upload')return;update()};
 $('settings').onchange=e=>{if(e.target.tagName==='SELECT')update()};
 $('studio').onclick=handleAction;
 if($('upload'))$('upload').onchange=async e=>{
   const files=[...e.target.files];e.target.value='';if(!files.length||pending)return;
   pending=true;$('alert').textContent='Reading files on this device…';$('upload').disabled=true;$('settings').inert=true;
   let msg;try{if(config.slug==='photo-inventory'){msg=await readPhotos(files,state)}else{
    required(files[0].size<=100000,'Choose a CSV file smaller than 100 KB.');
    const txt=await files[0].text();required(!txt.includes('\u0000'),'Use a UTF-8 CSV file.');$('list').value=txt
   }}catch(error){msg=error.message}finally{pending=false;$('settings').inert=false;$('upload').disabled=false;update();if(msg)$('alert').textContent=msg}
 };
 reset()
}


const config={"slug":"photo-inventory","name":"Room Record","fields":[["title","Property or unit","text","Example apartment · Unit 3"],["date","Inspection date","date","$date0"],["kind","Report type","select","Move-in","",[["Move-in","Move-in"],["Move-out","Move-out"],["Follow-up","Follow-up"]]],["room","Room for next upload","text","Kitchen","Select the room before adding a batch. First upload replaces both sample sketches. Max 30 images, 12 MB each."],["list","Photo ID | room | observation","area","1 | Kitchen | Light scratch below cabinet handle\n2 | Hall | Fine paint chip on door frame","One line per image. Edit the room and note, keep the ID. Delete a line to exclude that photo from the report.",6],["notes","Other observations","area","Two keys handed over.","Include meter readings or items to revisit. Keep your originals separately.",3]]};
async function readPhotos(files,s){
 const existing=s.photos||[],room=$('room').value.trim();
 required(room&&room.length<=60&&!room.includes('|'),'Set a room name up to 60 characters, without |.');
 required(files.length+existing.length<=30,'Up to 30 photos per report. Export this set and clear entries to start a separate report.');
 let batch=[],newRows=[];
 for(let file of files){
  required(file.size<=12000000&&['image/jpeg','image/webp','image/png'].includes(file.type),'Select JPEG, PNG or WebP files no larger than 12 MB each. No files were added.');
  let url=URL.createObjectURL(file),im=new Image();
  try{
   im.src=url;await im.decode();
   required(im.naturalWidth*im.naturalHeight<=50000000,'Use images smaller than 50 megapixels.');
   let scale=Math.min(1,1200/Math.max(im.naturalWidth,im.naturalHeight)),canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.round(im.naturalWidth*scale));canvas.height=Math.max(1,Math.round(im.naturalHeight*scale));let ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(im,0,0,canvas.width,canvas.height);
   let id=existing.length+batch.length+1;
   batch.push({name:file.name.replace(/[\r\n]/g,' '),src:canvas.toDataURL('image/jpeg',.81)});newRows.push(id+' | '+room+' | ');
  } finally{URL.revokeObjectURL(url)}
 }
 $('list').value=[existing.length?$('list').value.trim():'',...newRows].filter(Boolean).join('\n');
 if(!existing.length&&$('notes').value===config.fields.at(-1)[3])$('notes').value='';
 if(!existing.length&&$('title').value===config.fields[0][3])$('title').value='My property';
 s.photos=existing.concat(batch)
}
function build(d,s){
 let time=fmt(date(d.date),true),demo=!s.photos;
 let photos=s.photos||['M24 30h154v95H24zM99 30v95M88 64v13m21-13v13M73 92l15-5','M40 127V20h109v107M48 127V28h93v99M121 77h10M16 127h165M149 47l5 5-5 8'].map(path=>({name:'Sample sketch',src:'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 150"><path stroke="#24617a" stroke-width="3" fill="none" d="${path}"/></svg>`)}));
 let groups=new Map(),ids=new Set(),rows=lines(d.list);
 required(rows.length,'Set a room and add photos to begin your inventory.');
 for(let row of rows){
  let parts=row.split('|').map(x=>x.trim()),id=integer(parts.shift(),1,photos.length,'Photo ID'),room=parts.shift(),note=parts.join(' | ');
  required(room&&room.length<=60&&note.length<=400&&!ids.has(id),'Use each ID once, room names up to 60 characters and notes up to 400 characters.');
  ids.add(id);if(!groups.has(room))groups.set(room,[]);groups.get(room).push([id,photos[id-1],note])
 }
 required(d.title&&d.notes.length<=1600,'Give this property a name and keep general notes within 1,600 characters.');
 const html=`<div class="sheet"><div class="small">${demo?'Example sketches · ':''}${esc(d.kind)} · ${time}</div><h2>${esc(d.title)}</h2><p>${esc(d.notes)}</p>${[...groups].map(([room,arr])=>`<h3>${esc(room)}</h3><div class="pairs">${arr.map(([id,p,note])=>`<figure><img class="snap" alt="Photo ${id}" src="${p.src}"><figcaption><b>${id} · ${esc(p.name)}</b><p>${esc(note||'No note recorded')}</p></figcaption></figure>`).join('')}</div>`).join('')}<p>Reviewed by ____________________ &nbsp; Date ______________</p></div>`;
 let save=()=>`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(d.title)} · ${time}</title><style>body{font:16px/1.45 Arial;color:#18374b;margin:5% auto;max-width:900px;padding:15px;overflow-wrap:anywhere}p{white-space:pre-line}.pairs{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));gap:15px}figure{margin:0;padding:10px;border:1px solid #cedeeb;break-inside:avoid}img{width:100%;height:240px;object-fit:contain}h3{break-after:avoid}@media print{.pairs{display:block}figure{display:inline-block;width:44%;vertical-align:top;margin:1%}img{height:54mm}}</style><body>${html}</body></html>`;
 return{summary:`${amount(ids.size,'image')} · ${amount(groups.size,'room')}`,html,files:[['room-report.html',save,'Save report']],note:demo?'Demo sketches only. Add your own images and verify the property details.':`${amount(photos.length,'photo')} loaded. Saved reports use reduced copies, up to 1,200 px. Keep the originals.`}
}
init();
