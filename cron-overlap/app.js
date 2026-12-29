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


boot(area('Job name | minutes | cron','jobs','Refresh cache | 14 | */30 8-18 * * 1-5\nBuild index | 20 | 5 9,15 * * 1-5\nSend digest | 5 | 0 15 * * 5',7)+field('Start day (UTC)','day','2027-02-01','date')+field('Days to inspect','days','7','number')+help('Use five numeric fields: minute, hour, day, month and weekday. Up to 20 jobs. Runs that cross midnight are included.'),()=>{
 const day=Date.parse(val('day')+'T00:00:00Z')/60000,span=integer('days',1,31)*1440;check(Number.isFinite(day),'Select a start date.');
 const specs=val('jobs').split('\n').filter(l=>l.trim()),names=new Set();check(specs.length&&specs.length<=20,'Provide 1–20 jobs.');
 function numbers(s,min,max){const set=new Set();for(let p of s.split(',')){
 const m=p.match(/^(\*|\d+)(?:-(\d+))?(?:\/(\d+))?$/);check(m&&!(m[1]==='*'&&m[2])&&(!m[3]||m[1]==='*'||m[2]),'Invalid cron field: '+p);
 const a=m[1]==='*'?min:+m[1],b=m[2]?+m[2]:m[1]==='*'?max:a,d=m[3]?+m[3]:1;
 check(a>=min&&b<=max&&b>=a&&d>0&&d<=max-min+1,'Invalid range or step in '+p+' ('+min+'–'+max+').');for(let v=a;v<=b;v+=d)set.add(v)
 }return set}
 const runs=[];
 for(const spec of specs){const parts=spec.split('|').map(s=>s.trim());check(parts.length===3&&parts[0]&&!names.has(parts[0]),'Each row needs a unique job name | duration | cron.');const [name,d,expr]=parts;names.add(name);
 check(/^\d+$/.test(d)&&+d>=1&&+d<=1440,'Use 1–1440 minutes for each job.');let f=expr.split(/\s+/);check(f.length===5,'Use exactly five cron fields for '+name+'.');
 const [mi,h,dom,mo,dow]=[[0,59],[0,23],[1,31],[1,12],[0,7]].map(([a,b],i)=>numbers(f[i],a,b));
 for(let date=day-1440;date<day+span;date+=1440){let t=new Date(date*60000),a=dom.has(t.getUTCDate()),b=dow.has(t.getUTCDay())||(!t.getUTCDay()&&dow.has(7));if(!mo.has(t.getUTCMonth()+1)||!(f[2].startsWith('*')||f[4].startsWith('*')?a&&b:a||b))continue;
 for(const hour of h)for(const min of mi){const start=date+60*hour+min;if(start+ +d>day)runs.push({start,end:start+ +d,name});check(runs.length<=30000,'Over 30,000 runs. Select fewer days.')}}
 }
 runs.sort((a,b)=>a.start-b.start);let active=[],over=[],single=0;const fmt=t=>new Date(t*60000).toISOString().slice(0,16).replace('T',' ');
 for(const r of runs){active=active.filter(x=>x.end>r.start);for(const a of active){const x=Math.max(r.start,day),y=Math.min(a.end,r.end,day+span);if(y<=x)continue;check(over.length<20000,'Over 20,000 overlaps. Narrow the window or job list.');if(a.name===r.name)single++;over.push([a.name,r.name,fmt(x),fmt(y),y-x])}active.push(r)}
 const hdr=['Job A','Job B','From UTC','Until UTC','Min'];return result(stats([['Runs in window',runs.length],['Pair overlaps',over.length],['Same job',single]])+(over.length?table([hdr,...over.slice(0,100)])+box('Up to 100 pairs shown. Shared minutes are clipped to the selected window.'):box('No concurrent minutes in this window.')),[list('overlaps',[hdr,...over]),list('runs',[['Job','Start UTC','End UTC'],...runs.map(r=>[r.name,fmt(r.start),fmt(r.end)])])],'UTC analysis')
})
