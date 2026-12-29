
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


const config={"slug":"classroom-words","name":"Letter Field","fields":[["title","Worksheet title","text","At the seaside"],["size","Grid width","number",12,"8 to 20 letters",[8,20]],["mode","Directions","select","diag","",[["easy","Right and down"],["diag","Add downward diagonals"],["all","All eight directions"]]],["list","Word bank","area","BEACH\nTIDE\nSEAGULL\nISLAND\nWAVES\nSHELL\nBOAT\nHARBOR\nSAND\nCOAST","One word per line, 2–20 letters. Latin letters and accents are supported. Spaces and hyphens are removed.",8],["output","Print selection","select","both","",[["both","Worksheet + key"],["student","Worksheet only"],["key","Answer key only"]]]]};
function build(d,s){
 const n=integer(d.size,8,20,'Grid width'),words=lines(d.list).map(x=>x.normalize('NFC').toUpperCase().replace(/[\s-]/g,'')),plain=words.slice().sort((a,b)=>b.length-a.length);
 required(d.title.length<=42,'Keep the worksheet title within 42 characters.');required(words.length&&words.length<=28&&words.every(x=>/^[\p{Script=Latin}]{2,20}$/u.test(x)),'Add 1–28 words of 2–20 Latin letters each.');
 required(plain[0].length<=n,'Increase the grid width to fit '+plain[0]+'.');required(uniq(words).length===words.length,'Remove duplicate words.');
 let directions=[[1,0],[0,1]];if(d.mode!=='easy')directions.push([1,1],[-1,1]);if(d.mode==='all')directions.push([-1,0],[0,-1],[-1,-1],[1,-1]);
 let key=JSON.stringify([n,words,d.mode]);
 if(s.key!==key){
  let cells=null,paths=[];
  const coords=range(n*n);
  for(let attempt=0;attempt<55;attempt++){
   let board=Array(n*n).fill(''),found=[];
   for(let word of plain){
    let choice=null,score=-Infinity;
    for(let [dx,dy] of shuffle(directions)){
     for(let id of coords){
      let x=id%n,y=Math.floor(id/n),ex=x+(word.length-1)*dx,ey=y+(word.length-1)*dy;
      if(ex<0||ey<0||ex>=n||ey>=n)continue;
      let overlap=0,k=0;for(;k<word.length;k++){let old=board[id+k*(dx+dy*n)];if(old&&old!==word[k])break;if(old)overlap++}
      if(k!==word.length)continue;
      let weight=Math.random()+overlap*(attempt%2?.3:0);
      if(weight>score){choice={x,y,ex,ey,id,step:dx+dy*n,word};score=weight}
     }
    }
    if(!choice)break;
    for(let k=0;k<word.length;k++)board[choice.id+k*choice.step]=word[k];found.push(choice)
   }
   if(found.length===words.length){cells=board.map(c=>c||String.fromCharCode(65+Math.floor(Math.random()*26)));paths=found;break}
  }
  required(cells,'These words did not fit. Increase the grid size, allow more directions or remove a few words.');s.cells=cells;s.paths=paths;s.key=key
 }
 const title=d.title||'Word search',dir=d.mode==='easy'?'Right and down':d.mode==='diag'?'Right, down and both downward diagonals':'All eight directions';
 function svg(show,file=false){
  const w=n*30+20,h=w+(file?102+24*Math.ceil(words.length/3):0);
  return `<svg xmlns="http://www.w3.org/2000/svg" class="puzzle" viewBox="0 0 ${w} ${h}" role="img" aria-label="${show?'Answer key':'Letter grid'}" font-family="Arial, sans-serif" text-anchor="middle" fill="#22264c"><rect width="${w}" height="${h}" fill="white"/>${file?`<text x="${w/2}" y="25" font-size="${Math.min(19,1.6*w/title.length)}">${esc(title)}</text><text x="${w/2}" y="49" font-size="${Math.min(14,w/22)}">${show?'Answer key':dir}</text>`:''}<g transform="translate(25 ${file?88:25})" font-size="19">${show?s.paths.map(({x,y,ex,ey})=>`<line x1="${30*x}" x2="${30*ex}" y1="${30*y}" y2="${30*ey}" stroke="#ffd55c" stroke-width="24" stroke-opacity=".7" stroke-linecap="round"/>`).join(''):''}${s.cells.map((x,i)=>`<text x="${i%n*30}" y="${Math.floor(i/n)*30+7}">${esc(x)}</text>`).join('')}</g>${file?words.map((x,i)=>`<text x="${w*(i%3+.5)/3}" y="${w+83+24*Math.floor(i/3)}" font-size="${Math.min(15,w/(3.1*x.length))}">${esc(x)}</text>`).join(''):''}</svg>`
 }
 function page(show){return `<div class="sheet"><div class="small">${show?'Teacher · answer key':'Name ______________________'}</div><h2>${esc(title)}</h2><p>${dir}</p>${svg(show)}<div class="words">${words.map(x=>`<span>${esc(x)}</span>`).join('')}</div></div>`}
 return {summary:`${n} × ${n} · ${amount(words.length,'word')}`,buttons:'<button data-do="shuffle">Shuffle</button>',act(){s.key=null},html:(d.output==='key'?'':page(false))+(d.output==='student'?'':page(true)),files:[['word-search.svg',()=>svg(false,true),'Grid SVG'],['answer-key.svg',()=>svg(true,true),'Key SVG']]}
}
init();
