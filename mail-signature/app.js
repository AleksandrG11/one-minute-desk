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


boot(field('Company','company','Cedar Office')+field('Accent','accent','#1C6159','color')+field('Website · HTTPS','site','https://example.org','url',true)+select('Arrangement','layout',['Side accent','Stacked'])+select('Preview','person',['First person'])+upload('people','.csv,.tsv')+area('Team · name,title,email,phone','people','name,title,email,phone\nCléo Barnes,Partnerships,cleo@example.org,+44 20 7946 0123\nRiley Jordan,Designer,riley@example.org,\nMaya Shah,Producer,maya@example.org,+1 202 555 0143',7)+help('Keep the header. For a blank phone, leave a trailing comma.'),()=>{
 need('company');let site;
 if(val('site')){try{site=new URL(val('site'))}catch{throw Error('Enter a complete HTTPS address or leave the website blank.')}check(site.protocol==='https:'&&!site.username&&!site.password,'Use an HTTPS URL without credentials.')}
 const color=val('accent');check(hex(color),'Select a colour.');
 const arr=rows('people','name,title,email,phone',200),saved=$('person').selectedIndex;
 let sigs=arr.map(([name,title,email,phone],i)=>{
 const [mailbox,host,...extra]=email.split('@');
 check(name&&email.length<=254&&mailbox.length<=64&&!extra.length&&host&&/^[a-z0-9_%+-]+(?:\.[a-z0-9_%+-]+)*$/i.test(mailbox)&&/\.[a-z]{2,63}$/i.test(host)&&host.split('.').every(s=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(s)),'Row '+(i+2)+' needs a name and valid email address.');
 check(!(/^\+/.test(phone)&&/\(\s*0\s*\)/.test(phone)),'Row '+(i+2)+' contains an optional (0). Enter the exact international number to dial, such as +44 20 7123 1111.');
 check(!phone||/^\+?[\d ().-]{6,28}$/.test(phone)&&phone.replace(/\D/g,'').length>=6,'Check the phone number on row '+(i+2)+'.');
 const link=(href,text)=>'<a rel="noopener noreferrer" target="_blank" style="color:#243b48;text-decoration:underline" href="'+esc(href)+'">'+esc(text)+'</a>';
 return '<table cellpadding="0" cellspacing="0" border="0" role="presentation"><tr><td style="font:14px/21px Arial,sans-serif;color:#243b48;'+(val('layout')==='Stacked'?'padding:10px 0;border-top':'padding:2px 12px;border-left')+':4px solid '+color+'"><strong style="font-size:18px">'+esc(name)+'</strong><br>'+[title,val('company')].filter(Boolean).map(esc).join(' · ')+'<br>'+link('mailto:'+email.replaceAll('%','%25'),email)+(phone?'<br>'+link('tel:'+phone.replace(/[^\d+]/g,''),phone):'')+(site?'<br>'+link(site.href,site.host):'')+'</td></tr></table>'
 });
 $('person').innerHTML=arr.map(([name],j)=>'<option value="'+j+'">'+esc(name)+'</option>').join('');const i=$('person').selectedIndex=Math.max(0,Math.min(arr.length-1,saved));
 const doc=s=>'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Email signature</title><body>'+s+'</body></html>';
 return result(stats([['Signatures',sigs.length],['Showing',i+1]])+'<div id="signature">'+sigs[i]+'</div><div class="actions"><button id="copy" type="button">Copy formatted signature</button><span id="copied" role="status"></span></div><details><summary>HTML for the selected person</summary><pre>'+esc(sigs[i])+'</pre></details>',[file('signature-'+(i+1)+'.html',doc(sigs[i]),'text/html'),file('team-signatures.html',doc(sigs.join('<br><hr><br>')),'text/html')],'Email preview',()=>{
 $('copy').onclick=async()=>{try{await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([sigs[i]],{type:'text/html'}),'text/plain':new Blob([$('signature').innerText],{type:'text/plain'})})]);$('copied').textContent='Copied.'}catch{let r=document.createRange();r.selectNodeContents($('signature'));const s=window.getSelection();s.removeAllRanges();s.addRange(r);$('copied').textContent='Selected. Press Ctrl/Cmd + C or use Copy.'}}
 })
})
