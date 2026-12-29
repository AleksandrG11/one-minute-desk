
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


const config={"slug":"pet-care","name":"Paw Post","fields":[["pet","Pet name & description","text","Pip · small brown terrier"],["start","First day","date","$date1"],["end","Last day","date","$date3"],["owner","Owner & phone","text","Alex · 202-555-0102"],["backup","Backup contact","text","Maya · 202-555-0104"],["vet","Vet & after-hours contact","area","Sample Vet Clinic · 202-555-0110\nAfter hours · 202-555-0111","Replace the fictional demo contacts before sharing.",3],["routine","Daily visits","area","07:30 | Fresh water, morning portion from labelled tub\n12:30 | Garden break and play\n18:00 | Evening portion and short walk\n21:00 | Last garden break","One time and task per line. Use 24-hour time followed by |.",5],["health","Allergies & care instructions","area","Check the owner’s written care sheet. No additional treats.","Copy current written instructions. Never infer a medication dose.",3],["notes","Home routine and boundaries","area","Use the blue harness. Keep the back gate latched. Send an evening update.","Share door codes and keys separately.",3]]};
function build(d){
 let a=date(d.start),z=date(d.end),n=(z-a)/day+1;
 required(n>=1&&n<=31,'Choose 1–31 days with the last day on or after the first.');
 required(d.pet&&d.owner&&d.vet&&d.routine&&d.health,'Include the pet, owner, veterinary contact, daily visits and care instructions.');
 let tasks=lines(d.routine).map(row=>{let m=row.match(/^([01]\d|2[0-3]):[0-5]\d\s*\|\s*(.+)$/);required(m&&m[2].length<=180,'Use HH:MM | task. Keep each task within 180 characters.');return [row.slice(0,5),m[2]]}).sort((a,b)=>a[0].localeCompare(b[0]));
 required(tasks.length<=12,'Use up to 12 visits a day.');required([d.vet,d.health,d.notes].every(x=>x.length<=900),'Keep each care note within 900 characters.');
 let details=[['Owner',d.owner],['Backup',d.backup||'—'],['Veterinary contacts',d.vet],['Care instructions',d.health],['House notes',d.notes||'—']];
 let sample=/555-01\d\d/.test([d.owner,d.backup,d.vet].join(' '))?'Demo contacts · Replace before sharing.':'';
 let days=range(n).map(i=>a+i*day);
 return{summary:`${amount(n,'day')} · ${amount(n*tasks.length,'visit')}`,html:`<div class="sheet"><div class="small">${esc(sample||'Care handover')}</div><h2>${esc(d.pet)}</h2><p>${fmt(a,true)} – ${fmt(z,true)}</p>${details.map(([h,x])=>`<div class="tile"><b>${h}</b><p>${esc(x)}</p></div>`).join('')}<h3>Every day</h3>${table(['Time','Routine'],tasks)}</div>`+days.map(t=>`<div class="sheet"><div class="small">${esc(d.pet)}</div><h2>${fmt(t,true)}</h2>${table(['Time','Task','Done / initials'],tasks.map(r=>[...r,'□  _______']))}<p>Notes for the owner</p><p>__________________________________</p><p>__________________________________</p></div>`).join(''),files:[['pet-care.txt',[sample,d.pet,fmt(a,true)+' – '+fmt(z,true),...details.map(x=>x.join('\n')),...days.map(t=>fmt(t,true)+'\n'+tasks.map(x=>'[ ] '+x.join(' · ')).join('\n'))].join('\n\n')]],note:sample}
}
init();
