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


boot(upload('org','.csv,.tsv')+area('People · id,name,manager,role','org','id,name,manager,role\n1,Lucy Hayes,,Director\n2,Mara Ives,1,Operations\n3,Harper Liu,1,Design\n4,Ana Díaz,3,Illustrator\n5,Jon Finch,2,Coordinator\n6,Sam Berg,3,Researcher',10)+select('Display','ident',['Full names','IDs only'])+select('Start at','branch',['All roots'])+help('Blank manager = top level. Enter a manager ID, not a name. Use the branch selector after loading a team.'),()=>{
 const arr=rows('org','id,name,manager,role',300),m=new Map(),roots=[];
 for(const [id,name,boss,role] of arr){check(id&&name,'Every record needs an ID and name.');check(!m.has(id),'Duplicate ID: '+id);check([id,name,boss,role].every(s=>s.length<=100),'Keep each value under 101 characters.');m.set(id,{id,name,boss,role,kids:[]})}
 for(const v of m.values()){if(v.boss){check(m.has(v.boss),'Unknown manager '+v.boss+' for '+v.id);m.get(v.boss).kids.push(v)}else roots.push(v)}
 for(const v of m.values()){let visited=new Set(),p=v;while(p){check(!visited.has(p.id),'Reporting cycle involving '+p.id);visited.add(p.id);p=m.get(p.boss)}}
 const prev=$('branch').selectedIndex>0?val('branch'):'',hide=val('ident')==='IDs only';$('branch').innerHTML='<option value="">All roots</option>'+arr.map(([id,n])=>'<option value="'+esc(id)+'">'+esc(hide?id:n+' / '+id)+'</option>').join('');if(m.has(prev))$('branch').value=prev;
 const nodes=[],links=[];let next=0,depth=0;
 function place(v,l){v.y=24+l*108;depth=Math.max(depth,l);v.kids.forEach(u=>place(u,l+1));v.x=v.kids.length?(v.kids[0].x+v.kids.at(-1).x)/2:111+next++*210;nodes.push(v);
 for(let u of v.kids)links.push('<path d="M'+v.x+' '+(v.y+67)+'v20H'+u.x+'V'+u.y+'" fill="none" stroke="#719397" stroke-width="2"/>')}
 (val('branch')?[m.get(val('branch'))]:roots).forEach(r=>place(r,0));
 const w=next*210+12,h=depth*108+120;
 function line(t,y,col,weight){return '<text x="0" y="'+y+'" font-family="Arial,sans-serif" font-weight="'+weight+'" font-size="14" text-anchor="middle" fill="'+col+'" '+(t.length>18?'textLength="164" lengthAdjust="spacingAndGlyphs"':'')+'>'+esc(t)+'</text>'}
 const svg='<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Team reporting structure" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'"><rect width="100%" height="100%" fill="#f5f9f9"/>'+links.join('')+nodes.map(v=>'<g transform="translate('+v.x+' '+v.y+')"><rect x="-93" width="186" height="67" rx="10" fill="'+(v.y===24?'#15444b':'white')+'" stroke="#aac7c8"/>'+line(hide?v.id:v.name,26,v.y===24?'white':'#16333d',700)+line(v.role,48,v.y===24?'#c3f0eb':'#35545a',400)+'</g>').join('')+'</svg>';
 return result(stats([['People',nodes.length],['Levels',depth+1],['Managers',nodes.filter(v=>v.kids.length).length]])+'<div class="scroll chart">'+svg+'</div>'+help('Scroll inside a large chart. SVG exports include the complete visible branch.'),[file('team.svg',svg,'image/svg+xml'),list('team',[['ID','Name','Role','Manager ID'],...nodes.map(v=>[v.id,hide?'':v.name,v.role,v.y===24?'':v.boss])])],'Reporting lines')
})

