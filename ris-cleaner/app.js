'use strict';
const $=id=>document.getElementById(id), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), val=id=>$(id).value.trim();
function check(cond,msg){if(!cond)throw Error(msg)}
function integer(id,min,max){const t=val(id);check(/^\d+$/.test(t)&&+t>=min&&+t<=max,$(id).parentNode.firstChild.textContent+' must be '+min+' to '+max+'.');return +t}
const field=(label,id,value,type='text',wide=false)=>'<label class="'+(wide?'wide':'')+'">'+esc(label)+'<input id="'+id+'" type="'+type+'" value="'+esc(value)+'" maxlength="180"></label>';
const area=(label,id,value,rows=7)=>'<label class="wide">'+esc(label)+'<textarea id="'+id+'" rows="'+rows+'" spellcheck="false" maxlength="2000000">'+esc(value)+'</textarea></label>';
const select=(label,id,choices)=>'<label>'+esc(label)+'<select id="'+id+'">'+choices.map(s=>'<option>'+esc(s)+'</option>').join('')+'</select></label>';
const upload=(id,types)=>'<label class="wide upload">Open a local file<input type="file" data-field="'+id+'" accept="'+types+'"></label>';
const help=t=>'<p class="wide hint">'+esc(t)+'</p>';
function parse(s,limit=1000){
 check(s.length>0&&s.length<=2000000,'Add data first. Maximum 2 million characters.');
 s=s.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')+'\n';
 const d=s.split('\n')[0].includes('\t')?'\t':',';
 let rows=[],row=[],v='',q=false,end=false;
 for(let i=0;i<s.length;i++){let c=s[i];
  if(q){if(c==='"'){if(s[i+1]==='"'){v+='"';i++}else{q=false;end=true}}else v+=c;continue}
  if(c===d||c==='\n'){row.push(v.trim());v='';end=false;check(row.length<=50,'Limit each row to 50 columns.');if(c==='\n'){if(row.some(Boolean))rows.push(row);row=[];check(rows.length<=limit+1,'Limit this file to '+limit+' rows.')}continue}
  if(end){check(/\s/.test(c),'Unexpected character after a quoted value.');continue}
  if(c==='"'){check(!v.trim(),'A quote must start a field. Double internal quotes.');q=true;v=''}else v+=c
 }
 check(!q,'Close the quoted cell.');check(rows.length>0,'No rows found.');return rows
}
function rows(id,header,limit=1000){
 const arr=parse($(id).value,limit),cols=header.split(',');
 const h=arr.shift().map(v=>v.toLowerCase());
 check(h.length===new Set(h).size&&cols.every(c=>h.includes(c)),'Use the required header: '+header);
 check(arr.length>0,'Include at least one data row.');
 return arr.map((r,i)=>{check(r.length===h.length,'Row '+(i+2)+' has '+r.length+' columns. Expected '+h.length+'. Quote fields containing commas.');return cols.map(c=>r[h.indexOf(c)])})
}
function csv(rows){return '\uFEFF'+rows.map(r=>r.map(v=>{let s=String(v??'');if(/^\s*[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}).join(',')).join('\r\n')+'\r\n'}
function file(name,data,mime='text/plain;charset=utf-8'){return [name,data,mime]}
function list(name,matrix){return file(name+'.csv',csv(matrix),'text/csv;charset=utf-8')}
function table(rows){return '<div class="scroll"><table>'+rows.map((r,i)=>'<tr>'+r.map(x=>i?'<td>'+esc(x)+'</td>':'<th>'+esc(x)+'</th>').join('')+'</tr>').join('')+'</table></div>'}
const box=t=>'<div class="msg">'+esc(t)+'</div>';
function section(title,body){return '<h3>'+esc(title)+'</h3>'+body}
function stats(pairs){return '<div class="stats">'+pairs.map(([k,v])=>'<div><span>'+esc(k)+'</span><strong>'+esc(v)+'</strong></div>').join('')+'</div>'}
function page(title,body){return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+esc(title)+'</title><style>body{font:16px/1.45 Arial,sans-serif;color:#15222b;max-width:1050px;margin:25px auto;padding:10px}table{border-collapse:collapse;width:100%}td,th{padding:7px;text-align:left;border-bottom:1px solid #bbb}tr{break-inside:avoid}h3{break-after:avoid}*{overflow-wrap:anywhere}.stats{display:flex;gap:24px}.stats strong{display:block;font-size:24px}.msg{padding:12px;border:1px solid #bbb;margin:1em 0}</style><body>'+body+'</body></html>'}
let rev=0,urls=[],cleanup=()=>{},pending;
function stale(){
 rev++;clearTimeout(pending);cleanup();cleanup=()=>{};urls.forEach(u=>URL.revokeObjectURL(u));urls=[];
 $('export').replaceChildren();$('status').textContent='Editing';$('error').textContent='';$('out').setAttribute('aria-busy','true')
}
function result(html,downloads=[],status='Ready',setup){return {html,downloads,status,setup}}
function boot(markup,compute){
 const root=$('fields'),form=$('editor');root.innerHTML=markup;
 async function run(scroll=false){stale();const ticket=rev;$('status').textContent='Working…';
 try{
   const answer=await compute();if(ticket!==rev)return;
   $('out').innerHTML=answer.html;$('status').textContent=answer.status;
   for(const [name,data,type] of answer.downloads){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));urls.push(a.href);a.className='download';a.download=name;a.textContent='↓ '+name;$('export').append(a)}
   if(answer.downloads.length){let p=document.createElement('button');p.type='button';p.textContent='Print view';p.onclick=()=>window.print();$('export').append(p)}
   if(answer.setup)cleanup=answer.setup()||(()=>{});
   if(scroll&&window.innerWidth<850)$('preview').scrollIntoView({block:'start'});
 }catch(e){
   if(ticket!==rev)return;
   $('error').textContent=e.message||'Check the file and try again.';$('status').textContent='Check input';$('out').innerHTML=box('Fix the highlighted issue to generate a new result.');$('out').firstElementChild.textContent=$('error').textContent;$('export').replaceChildren()
 }finally{if(ticket===rev)$('out').removeAttribute('aria-busy')}
 }
 form.onsubmit=e=>{e.preventDefault();run(true)};
 root.oninput=e=>{if(e.target.type==='file')return;stale();pending=setTimeout(run,330)};
 root.onchange=async e=>{const f=e.target;if(f.type==='select-one'){stale();pending=setTimeout(run,30);return}if(f.type!=='file')return;if(!f.dataset.field)return run();const b=f.files[0];if(!b)return;stale();const ticket=rev;
 try{check(b.size<=2000000,'Please use a text file smaller than 2 MB.');const text=await b.text();if(ticket!==rev)return;$(f.dataset.field).value=text;f.value='';run()}
 catch(err){if(ticket===rev){$('error').textContent=err.message;$('out').textContent='File not loaded.';$('out').removeAttribute('aria-busy');$('status').textContent='Check input';f.value=''}}};
 $('demo').onclick=()=>{root.innerHTML=markup;run()};
 $('clear').onclick=()=>{stale();root.innerHTML=markup;root.querySelectorAll('textarea,input:not([type=color])').forEach(x=>x.value='');$('out').textContent='Add your details or use the example.';$('out').removeAttribute('aria-busy');$('status').textContent='Empty'};
 run();
}
function mins(v){check(/^([01]\d|2[0-3]):[0-5]\d$/.test(v),'Use 24-hour times such as 08:15.');return +v.slice(0,2)*60 + +v.slice(3)}
function time(m){return (''+Math.floor(m%1440/60)).padStart(2,'0')+':'+(''+m%60).padStart(2,'0')+(m>=1440?' +'+Math.floor(m/1440)+'d':'')}
function need(...keys){for(let k of keys)check(val(k),$(''+k).parentNode.firstChild.textContent+' is required.')}
const hex=s=>/^#[\da-f]{6}$/i.test(s);


boot(upload('library','.ris,.txt')+area('Paste one or more RIS exports','library','TY  - JOUR\nTI  - Urban rain gardens\nAU  - Ellis, Mia\nPY  - 2024\nDO  - 10.5555/example.4\nER  - \n\nTY  - JOUR\nTI  - Urban rain gardens\nAU  - Ellis, Mia\nPY  - 2024\nDO  - https://doi.org/10.5555/EXAMPLE.4\nAB  - Sample abstract.\nER  - \n\nTY  - BOOK\nTI  - City walks\nPY  - 2023\nER  - ',13)+select('Suggest matches by','criteria',['DOI only','DOI + title fallback'])+help('The optional fallback uses title, year and first author only when both records lack a DOI. Nothing is removed until you choose a record.'),()=>{
 let arr=[],entry=null,tag='';
 for(let line of val('library').replace(/^\uFEFF/,'').split(/\r\n?|\n/)){
 let match=line.match(/^([A-Z0-9]{2}) {1,2}-\s?(.*)$/);
 if(!match){if(!line.trim())continue;check(entry&&tag&&!/^[A-Z0-9]{2}\s*-/.test(line),'Unexpected RIS line. Use TY  - to start a record.');entry.body.push(line);entry.tags[tag][entry.tags[tag].length-1]+=' '+line.trim();continue}
 const [,k,v]=match;tag=k;if(k==='TY'){check(!entry&&v.trim(),'Close each record with ER  - and provide a TY type.');entry={body:[],tags:Object.create(null)}}
 check(entry,'Start every record with TY  -.');entry.body.push(line);(entry.tags[k]??=[]).push(v.trim());
 if(k==='ER'){arr.push(entry);entry=null;check(arr.length<=3000,'Limit this batch to 3,000 records.')}
 }
 check(!entry&&arr.length,'Include at least one complete RIS record ending with ER  -.');
 const norm=s=>s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const groups=new Map();
 arr.forEach((r,i)=>{const get=k=>r.tags[k]?.[0]||'';r.i=i;r.title=get('TI')||get('T1')||get('CT');r.author=get('AU')||get('A1');r.year=(get('PY')||get('Y1')).match(/\d{4}/)?.[0]||'';r.doi=get('DO').toLowerCase().replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)/,'').trim();
 let key=/^10\.\d{4,9}\/\S+$/.test(r.doi)?'DOI '+r.doi:!r.doi&&norm(r.title)&&r.year&&norm(r.author)&&val('criteria')!=='DOI only'?'Title '+norm(r.title)+' | '+r.year+' | '+norm(r.author):'';
 if(key){if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r)}});
 const sets=Array.from(groups).filter(([k,g])=>g.length>1);
 check(sets.length<=300,'More than 300 duplicate groups. Split this batch.');
 const panel=sets.map(([k,g],i)=>'<section class="record"><strong>'+esc(k)+'</strong><label>Keep in the export<select data-group="'+i+'"><option value="">All copies</option>'+g.map(r=>'<option value="'+r.i+'">#'+(r.i+1)+' · '+esc(r.title||'Untitled')+' · '+r.body.length+' lines</option>').join('')+'</select></label>'+g.map(r=>'<details><summary>Record '+(r.i+1)+' · '+esc(r.author)+' '+r.year+'</summary><pre>'+esc(r.body.join('\n'))+'</pre></details>').join('')+'</section>').join('');
 return result(stats([['Records',arr.length],['Groups',sets.length],['Keeping',arr.length]])+(panel||box('No matching groups under this rule.'))+'<div id="risinfo"></div>',[],'Review',()=>{
 let links=[];
 function refresh(){let drop=new Set(),report=[['Match','Record','Decision','Title','DOI']];document.querySelectorAll('[data-group]').forEach(el=>{const [k,g]=sets[el.dataset.group];for(const r of g){let skip=el.value!==''&&+el.value!==r.i;if(skip)drop.add(r.i);report.push([k,r.i+1,skip?'Removed':'Kept',r.title,r.doi])}});
 $('out').querySelector('.stats div:last-child strong').textContent=arr.length-drop.size;
 $('risinfo').textContent=drop.size+' records excluded. Choices reset when the source or matching rule changes.';
 links.forEach(URL.revokeObjectURL.bind(URL));links=[];$('export').replaceChildren();
 for(let [n,v,m] of [file('clean.ris',arr.filter(r=>!drop.has(r.i)).map(r=>r.body.join('\r\n')).join('\r\n\r\n')+'\r\n','application/x-research-info-systems'),list('decisions',report)]){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([v],{type:m}));links.push(a.href);a.download=n;a.className='download';a.textContent='↓ '+n;$('export').append(a)}}
 document.querySelectorAll('[data-group]').forEach(el=>el.onchange=refresh);refresh();return ()=>links.forEach(URL.revokeObjectURL.bind(URL))
 })
})

