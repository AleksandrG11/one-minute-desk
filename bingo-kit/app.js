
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


const config={"slug":"bingo-kit","name":"Mingle Dot","fields":[["title","Card title","text","Hello, Hallo!"],["mode","Languages","select","both","",[["both","English + Deutsch"],["en","English"],["de","Deutsch"]]],["n","Cards","number",12,"1–100",[1,100]],["list","Find a guest who…","area","can juggle | jonglieren kann\nloves a rainy walk | gern im Regen spaziert\nplays the piano | Klavier spielt\ncan name five birds | fünf Vögel kennt\nmakes great soup | gute Suppen kocht\nknows a magic trick | zaubern kann\nhas a lucky hat | einen Glückshut hat\ngrows herbs | Kräuter anbaut\ncollects postcards | Postkarten sammelt\nlikes spicy food | scharfes Essen mag\nhas seen a comet | einen Kometen gesehen hat\ncan whistle a tune | ein Lied pfeifen kann\nsketches for fun | gerne zeichnet\nhas built a kite | einen Drachen gebaut hat\nhas a pet rabbit | ein Kaninchen hat","9–100 different lines. Write English | German, or one phrase per line for single-language cards. Up to 46 characters per phrase.",7]]};
function build(d,s){
 let prompts=lines(d.list).map(x=>{let p=x.split('|').map(a=>a.trim());required(p.length<=2,'Use a single | between translations.');return d.mode==='both'?p:d.mode==='de'?[p[1]||p[0]]:[p[0]]});
 const n=integer(d.n,1,100,'Cards'); required(d.title.length<=36,'Shorten the card title to 36 characters.');required(prompts.length>=9&&prompts.length<=100,'Use 9–100 prompts.');
 required(prompts.every(row=>row.length===(d.mode==='both'?2:1)&&row.every(x=>x&&x.length<=46)),'Check both languages and keep each phrase within 46 characters.');
 required(prompts[0].every((_,i)=>uniq(prompts.map(x=>x[i].toLowerCase())).length===prompts.length),'Use different prompts in each language.');
 const key=JSON.stringify(prompts)+n;
 if(key!==s.key){let seen=new Set();s.deck=[];while(s.deck.length<n){let arr=shuffle(range(prompts.length)).slice(0,9);if(seen.has(arr.join()))continue;seen.add(arr.join());s.deck.push(arr.map(i=>prompts[i]))}s.key=key}
 let label=d.mode==='en'?'Find a guest who…':d.mode==='de'?'Finde jemanden, der…':'Find a guest who… / Finde jemanden, der…';
 return {summary:`${amount(n,'unique layout')}`,html:s.deck.map((card,i)=>`<div class="sheet"><div class="small">Bingo · ${i+1} / ${n}</div><h2>${esc(d.title||'Bingo')}</h2><p>${label}</p><div class="grid9">${card.map(([en,de])=>`<div class="cell"><span lang="${d.mode==='de'?'de':'en'}">${esc(en)}</span>${de?`<small lang="de">${esc(de)}</small>`:''}</div>`).join('')}</div><p>${d.mode==='de'?'':'Write a different name in each square. Three in a line wins!'}${d.mode==='en'?'':'<br><span lang="de">Jedes Feld ein anderer Name. Drei in einer Reihe gewinnen!</span>'}</p></div>`).join(''),buttons:'<button data-do="shuffle">Shuffle</button>',act(){s.key=null},note:prompts.flat().some(p=>p.length>36)?'Some phrases are long. Check the print preview before printing the full set.':'',files:[['bingo-cards.csv',csv([['Card',...range(9).map(i=>'Square '+(i+1))],...s.deck.map((a,i)=>[i+1,...a.map(p=>p.join(' / '))])])]]}
}
init();
