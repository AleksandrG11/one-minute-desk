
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


const config={"slug":"shift-match","name":"Same Sunday","fields":[["from","Search from","date","$date0"],["days","Days to scan","number",90,"",[1,366]],["a","First cycle","text","WWWWOOOO","W = work, O = off. Use one letter per day, starting on the date below."],["start","First cycle starts","date","$date0"],["min","Min. days off","number",1,"",[1,30]],["b","Second cycle","text","WWWOOO","For Monday–Friday work use WWWWWOO and a Monday start."],["second","Second starts","date","$date0"],["list","Swaps and leave (optional)","area","","One per line. A, 2027-02-14, O makes person A free on that date. Use B for person two and W for work.",3]]};
function build(d){
 const start=date(d.from),n=integer(d.days,1,366,'Days'),minimum=integer(d.min,1,30,'Minimum length'),anchors=[date(d.start),date(d.second)],patterns=[d.a,d.b].map(s=>s.toUpperCase().replace(/\s+/g,'')),swaps=new Map(),runs=[],months=new Map();
 required(patterns.every(p=>/^[WO]{1,90}$/.test(p)),'Use only W and O. Each pattern needs 1–90 letters.');
 for(let row of lines(d.list)){let [who,dt,v,...rest]=row.toUpperCase().split(',').map(x=>x.trim());required(['A','B'].includes(who)&&['W','O'].includes(v)&&!rest.length,'Use A or B, YYYY-MM-DD, W or O.');let t=date(dt);required(!swaps.has(who+t),'Remove duplicate swaps for '+who+' on '+dt+'.');swaps.set(who+t,v)}
 let result=range(n).map(i=>{
  let t=start+i*day,off=patterns.every((p,k)=>(swaps.get('AB'[k]+t)||p[(((t-anchors[k])/day)%p.length+p.length)%p.length])==='O'),month=iso(t).slice(0,7);
  if(!months.has(month))months.set(month,[]);months.get(month).push(t);
  if(off){if(runs.at(-1)?.[1]===t)runs.at(-1)[1]+=day;else runs.push([t,t+day])}
  return off
 });
 const keep=runs.filter(([a,b])=>(b-a)/day>=minimum),hits=new Set(keep.flatMap(([a,b])=>range((b-a)/day).map(i=>a+i*day))),rows=keep.map(([a,b])=>[fmt(a,true),fmt(b-day,true),(b-a)/day]);
 let calendars=[...months].map(([m,dates])=>`<div class="tile"><h3>${new Date(dates[0]).toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'})}</h3><div class="cal">${[...'MTWTFSS'].map(x=>`<b>${x}</b>`).join('')}${'<i></i>'.repeat((new Date(dates[0]).getUTCDay()+6)%7)}${dates.map(t=>`<span class="${hits.has(t)?'yes':'other'}">${new Date(t).getUTCDate()}</span>`).join('')}</div></div>`).join('');
 return {summary:`${amount(hits.size,'day')} · ${amount(keep.length,'break')}`,html:`<div class="sheet"><div class="small">${fmt(start,true)} – ${fmt(start+(n-1)*day,true)}</div><h2>Time together</h2><p>• Both off for at least ${minimum} day(s)</p><div class="pairs">${calendars}</div></div><div class="sheet"><h2>Shared breaks</h2>${rows.length?table(['First day','Last day','Days'],rows):'No qualifying breaks in this window.'}</div>`,files:keep.length?[['days-off.ics',()=>ics(keep.map(([a,b])=>['Day off together',a,b]))],['days-off.csv',csv([['First','Last','Days'],...keep.map(([a,b])=>[iso(a),iso(b-day),(b-a)/day])])]]:[],note:!hits.size?`${result.filter(Boolean).length} shared dates before the minimum filter. Try another range or a shorter minimum.`:''}
}
init();
