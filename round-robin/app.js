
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


const config={"slug":"round-robin","name":"Court Loop","fields":[["mode","Partnerships","select","rotate","Fixed teams pair the first two names, then the next two.",[["rotate","Rotate partners"],["fixed","Keep fixed pairs"]]],["courts","Courts","number",2,"",[1,10]],["rounds","Rounds","number",7,"",[1,40]],["list","Players","area","Bella\nBen\nCarlos\nCharlie\nEmma\nFatima\nIsa\nJoe","4–40 unique names, one per line.",8]]};
function build(d){
 let p=lines(d.list),n=p.length,c=integer(d.courts,1,10,'Courts'),r=integer(d.rounds,1,40,'Rounds'),fixed=d.mode==='fixed';
 required(n>=4&&n<=40&&uniq(p.map(x=>x.toLowerCase())).length===n&&p.every(x=>x.length<=40),'Add 4–40 distinct names up to 40 characters.');
 required(c*4<=n,'Allow four players per court. Reduce the number of courts.');required(!fixed||!(n%2),'Fixed teams need an even number of players.');
 let units=range(fixed?n/2:n),count=p.map(()=>0),used=new Set(),repeats=0,last=[],data=[],html='',circle=units.slice(),stack=[];
 if(circle.length%2)circle.push(-1);
 function next(){
  const pairs=range(circle.length/2).map(i=>[circle[i],circle[circle.length-1-i]]).filter(a=>!a.includes(-1));circle.splice(1,0,circle.pop());return pairs
 }
 const pairID=(a,b)=>a<b?a+'-'+b:b+'-'+a;
 for(let i=0;i<r;i++){
  let pairs=[];
  if(fixed){if(!stack.length)stack=next();pairs=stack.splice(0,c).flatMap(match=>match.map(t=>[2*t,2*t+1]))}
  else if(c*4===n||c*4+1===n){pairs=next();if(pairs.length>2)pairs.splice(1,0,...pairs.splice(1+i%(pairs.length-1),1))}
  else{
   const active=units.slice().sort((a,b)=>count[a]-count[b]||Number(last.includes(a))-Number(last.includes(b))||((a+i)%n)-((b+i)%n)).slice(0,c*4);
   while(active.length){let a=active.shift(),k=active.findIndex(b=>!used.has(pairID(a,b)));pairs.push([a,active.splice(k===-1?0:k,1)[0]])}
  }
  last=pairs.flat();last.forEach(j=>count[j]++);
  let rest=unitsOf(p.map((_,j)=>j).filter(j=>!last.includes(j)),', '),matches=[];
  function unitsOf(ids,sep=' + '){return ids.map(j=>p[j]).join(sep)}
  pairs.forEach(([a,b])=>{if(used.has(pairID(a,b)))repeats++;used.add(pairID(a,b))});
  for(let j=0;j<pairs.length;j+=2){let a=unitsOf(pairs[j]),b=unitsOf(pairs[j+1]);matches.push([j/2+1,a,b,'___ : ___']);data.push([i+1,j/2+1,a,b,'','',rest])}
  html+=`<section class="tile"><h3>Round ${i+1}</h3>${table(['Court','Side A','Side B','Score'],matches)}${rest?`<p>Rest · ${esc(rest)}</p>`:''}</section>`
 }
 let summary=`${amount(data.length,'game')} · ${Math.min(...count)}–${Math.max(...count)} per player`;
 return {summary,html:`<div class="sheet"><span class="small">${fixed?'Fixed teams':'Partner rotation'}</span><h2>Match sheet</h2><p>${summary}${fixed?'':` · ${amount(repeats,'repeated partnership')}`}</p>${html}</div><div class="sheet"><h2>Player check</h2>${table(['Player','Games','Rests'],p.map((x,i)=>[x,count[i],r-count[i]]))}</div>`,note:fixed?'A full cycle takes '+((units.length%2?units.length:units.length-1)*Math.ceil(Math.floor(units.length/2)/c))+' rounds. Partial waves can leave a court empty.':repeats?`${amount(repeats,'partnership')} ${repeats===1?'repeats':'repeat'}. Reduce rounds or try a different player order.`:'',files:[['court-schedule.csv',csv([['Round','Court','Side A','Side B','Score A','Score B','Rest'],...data])]]}
}
init();
