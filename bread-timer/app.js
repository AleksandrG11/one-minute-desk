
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


const config={"slug":"bread-timer","name":"Loaf Hour","fields":[["serve","Ready to slice · local time","datetime-local","$time"],["mix","Mix & rest (min)","number",40,"",[1,480]],["bulk","Bulk rise (min)","number",240,"",[1,2880]],["shape","Shape (min)","number",20,"",[1,180]],["proof","Final proof (min)","number",720,"",[1,4320]],["heat","Preheat (min)","number",45,"Runs during proofing.",[0,180]],["bake","Bake (min)","number",45,"",[1,240]],["cool","Cooling (min)","number",90,"",[1,720]],["levain","Starter prep (min)","number",0,"Use 0 for a ready starter.",[0,1440]],["title","Recipe name","text","Sunday sourdough","Example timings only. Enter the durations from your own recipe."]]};
function build(d){
 let end=new Date(d.serve).getTime();required(Number.isFinite(end)&&d.serve.length===16,'Choose a valid local time to slice your loaf.');date(d.serve.slice(0,10));required(new Date(end-new Date(end).getTimezoneOffset()*60000).toISOString().slice(0,16)===d.serve,'That time is skipped by a clock change. Choose another time.');
 let cursor=end,stages=[],dur={};
 config.fields.filter(x=>x[2]==='number').forEach(([id,label,,,,limits])=>dur[id]=integer(d[id],...limits,label));
 required(dur.heat<=dur.proof,'Preheat overlaps the final proof. Keep preheat at or below proof time.');
 for(let [id,label] of [['cool','Cool on a rack'],['bake','Bake'],['proof','Final proof'],['shape','Shape'],['bulk','Bulk rise'],['mix','Mix and rest'],['levain','Prepare starter']]){
  if(id==='proof'&&dur.heat)stages.push(['Preheat oven',cursor-dur.heat*60000,cursor]);
  if(dur[id]){stages.push([label,cursor-dur[id]*60000,cursor]);cursor-=dur[id]*60000}
 }
 stages.sort((a,b)=>a[1]-b[1]);let time=t=>new Date(t).toLocaleString('en-GB',{weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}),total=(end-cursor)/60000;
 const title=d.title||'Bread',rows=stages.map(([label,a,b])=>[time(a),label,((b-a)/60000)+' min']);rows.push([time(end),'Slice','—']);
 return {summary:`${Math.floor(total/60)} h ${total%60} min · ${amount(stages.length,'stage')}`,html:`<div class="sheet"><div class="small">${esc(Intl.DateTimeFormat().resolvedOptions().timeZone)} · ${new Date(end).getFullYear()}</div><h2>${esc(title)}</h2><p>Start ${time(cursor)}</p>${table(['Start','Stage','Duration'],rows)}<p class="muted">Preheating runs in parallel with the final proof. Check the dough as it rises and adjust your plan if needed.</p></div>`,files:[['bread-plan.ics',()=>ics(stages.concat([['Slice',end,end+60000]]).map(([l,a,b])=>[title+' · '+l,a,b]),false)],['bread-plan.csv',csv([['Start','Stage','Duration'],...rows])]],note:cursor<Date.now()?'Your first stage is in the past. Choose a later serving time to start a new loaf.':''}
}
init();
