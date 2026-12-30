const $=id=>document.getElementById(id),de=document.documentElement.lang==='de',t=(e,d)=>de?d:e,colors=['#f5a7a9','#f6d9ac','#9fba98','#d784a0','#b1a3cf','#e67958','#9cbac1','#e4ca73'],labels=de?['Posten','Geplant','Angebot','Bezahlt','Offen']:['Category','Planned','Quote','Paid','Due']
const initial=()=>({budget:25000,guests:100,currency:de?'EUR':'USD',demo:true,items:(de?['Location','Catering','Fotografie','Blumen','Kleidung','Musik','Papeterie','Sonstiges']:['Venue','Catering','Photography','Flowers','Attire','Music','Stationery','Other']).map((name,i)=>[name,[7500,6500,3000,1700,2100,1500,600,1400][i],[7200,6800,2750,null,1900,null,525,null][i],[3600,1500,750,0,500,0,525,0][i],localDay([22,56,8,43,37,15,3,90][i])])})
let plan=initial(),hist=[],previous='',current=-1
const cents=n=>Math.round(n*100),valid=n=>Number.isFinite(n)&&n>=0&&n<=99999999&&Math.abs(cents(n)-n*100)<.0001
function money(n){return new Intl.NumberFormat(de?'de-DE':'en-US',{style:'currency',currency:plan.currency,minimumFractionDigits:n%100?2:0,maximumFractionDigits:2}).format(n/100)}
function read(){let el=document.querySelector('input:invalid');if(el){el.reportValidity();return false}return true}
function note(s=''){$('notice').textContent=s}
function remember(){hist.push(JSON.stringify(plan));if(hist.length>40)hist.shift();$('undo').disabled=false}
function start(){remember();plan.demo=false;note();current=-1}
function calc(){
 const bad=document.querySelector('input:invalid')
 for(let id of ['csv','backup','add','ical'])$(id).disabled=!!bad
 if(bad){$('schedule').hidden=true;note(t('Check the highlighted value.','Markierten Wert prüfen.'));for(let id of ['cost','forecast','paid','due','left','count','percent'])$(id).textContent='—';$('ring').style.background='#976a77';document.querySelectorAll('output').forEach(o=>o.textContent='—');return}
 $('schedule').hidden=false;schedule();$('mode').textContent=plan.demo?t('Editable sample · Try your own numbers','Beispiel · Werte bearbeiten'):t('Your plan · Save before leaving','Dein Plan · Vor dem Verlassen speichern')
 let total=0,paid=0,due=0,count=0,stops=[],at=0
 const sums=plan.items.map(r=>cents(r[2]??r[1]))
 total=sums.reduce((a,b)=>a+b,0)
 plan.items.forEach(([name,p,q,a],i)=>{
  const v=sums[i],delta=v-cents(a),row=$('rows').children[i]
  due+=Math.max(delta,0);paid+=cents(a);if(delta>0)count++
  row.classList.toggle('warning',delta<0);row.classList.toggle('active',i===current)
  row.querySelector('output').textContent=(delta<0?t('Overpaid ','Zuviel '):innerWidth<641?labels[4]+' ':'')+money(Math.abs(delta))
  let end=at+(total?v/total*100:0);if(v)stops.push(colors[i%8]+' '+at+'% '+end+'%');at=end
  row.querySelector('button').title=name+' · '+money(v)+' · '+(total?100*v/total:0).toFixed(1)+'%'
 })
 $('ring').style.background=total?'conic-gradient('+stops.join(',')+')':'#976a77'
 $('cost').textContent=money(Math.round(total/plan.guests));$('forecast').textContent=money(total);$('paid').textContent=money(paid);$('due').textContent=money(due)
 let delta=cents(plan.budget)-total
 $('left').textContent=money(Math.abs(delta))+(delta<0?t(' over budget',' über Budget'):t(' left in budget',' im Budget übrig'))
 $('count').textContent=count+t(' open items',' offene Posten')
 $('percent').textContent=(total?Math.round(100*(total-due)/total):0)+t('% covered','% gedeckt')
 if(current>=0&&plan.items[current])$('cost').textContent=money(sums[current])
 $('cost').nextSibling.textContent=current>=0?(total?100*sums[current]/total:0).toFixed(1)+'%':t('per guest','pro Gast')
 if(due+paid>total)note(t('Overpaid on individual items · ','Überzahlung bei einzelnen Posten · ')+money(due+paid-total))
}
function draw(){
 current=-1;note();$('undo').disabled=!hist.length
 for(let id of ['guests','currency','budget'])$(id).value=plan[id]
 $('rows').replaceChildren()
 plan.items.forEach((item,i)=>{
 let row=document.createElement('div');row.className='grid row'
 row.innerHTML='<div class="name"><button type="button" aria-label="'+t('Show share ','Anteil ')+(i+1)+'"></button><input required maxlength="60" pattern=".*\\S.*"></div>'+labels.slice(1,4).map((s,j)=>'<label><span>'+s+'</span><input type="number" min="0" max="99999999" step=".01" '+(j===1?'placeholder="—"':'required')+'></label>').join('')+'<label class="day"><span>'+t('Due date','Fällig am')+'</span><input min="1900-01-01" max="9999-12-31" type="date"></label><output></output><button class="del" aria-label="'+t('Delete ','Entfernen ')+(i+1)+'">×</button>'
 let dot=row.querySelector('button');dot.style.background=colors[i%8];dot.onclick=()=>{current=current===i?-1:i;calc();if(current!==-1)note(dot.title);else note()}
 row.querySelector('.del').onclick=()=>{start();plan.items.splice(i,1);draw()}
 row.querySelectorAll('input').forEach((el,j)=>{el.value=item[j]??'';el.ariaLabel=(j===4?t('Due date','Fällig am'):labels[j])+' '+(i+1)
 el.oninput=()=>{if(el.validity.valid){start();item[j]=j===0||j===4?el.value:el.value===''?null:+el.value}calc()}
 })
 $('rows').append(row)
 });calc()
}
for(let id of ['budget','guests','currency'])$(id).oninput=()=>{if($(id).validity.valid){start();plan[id]=id==='currency'?$(id).value:+$(id).value;if(id==='currency')note(t('Currency label changed. No conversion.','Währung geändert. Keine Umrechnung.'))}calc()}
$('add').onclick=()=>{if(plan.items.length>=100)return note(t('100 item limit','Maximal 100 Positionen'));start();plan.items.push([t('New item','Neuer Posten'),0,null,0,'']);draw();$('rows').lastChild.querySelector('input').select()}
$('blank').onclick=()=>{start();plan.items=[];draw()}
$('sample').onclick=()=>{remember();plan=initial();draw()}
$('undo').onclick=()=>{if(hist.length){plan=JSON.parse(hist.pop());draw()}}
function save(data,type,ext){let a=document.createElement('a');a.download='Vowledger.'+ext;a.href=URL.createObjectURL(new Blob([data],{type}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),15000)}
$('backup').onclick=()=>{if(read())save(JSON.stringify(plan,null,2),'application/json','json')}
$('csv').onclick=()=>{if(!read())return
 let clean=s=>{s=String(s??'');if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}
 let csv=[[...labels,t('Forecast','Prognose'),t('Currency','Währung'),t('Due date','Fällig am')],...plan.items.map(([n,p,q,a,date])=>[n,p,q,a,Math.max(0,cents(q??p)-cents(a))/100,q??p,plan.currency,date])]
 save('\ufeff'+csv.map(r=>r.map(clean).join(',')).join('\r\n'),'text/csv;charset=utf-8','csv')
}
$('open').onclick=()=>$('upload').click()
$('upload').onchange=async e=>{
 let f=e.target.files[0];if(!f)return;e.target.value=''
 try{if(f.size>120000)throw Error();let x=JSON.parse(await f.text())
 if(!valid(x.budget)||!Number.isInteger(x.guests)||x.guests<1||x.guests>99999||!['EUR','USD','GBP'].includes(x.currency)||!Array.isArray(x.items)||x.items.length>100||!x.items.every(r=>Array.isArray(r)&&(r.length===4||r.length===5&&isDate(r[4]))&&typeof r[0]==='string'&&r[0].trim()&&r[0].length<=60&&!/[\r\n]/.test(r[0])&&valid(r[1])&&(r[2]===null||valid(r[2]))&&valid(r[3])))throw Error()
 remember();plan={budget:x.budget,guests:x.guests,currency:x.currency,items:x.items.map(r=>r.length===4?[...r,'']:r),demo:false};draw();note(t('Plan opened.','Plan geöffnet.'))
 }catch{note(t('Invalid plan. Your entries are unchanged.','Ungültiger Plan. Einträge unverändert.'))}}
function localDay(offset=0){
 const d=new Date(); d.setDate(d.getDate()+offset)
 return [d.getFullYear(),('0'+(d.getMonth()+1)).slice(-2),('0'+d.getDate()).slice(-2)].join('-')
}
function isDate(s){
 if(s==='')return true
 if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s)||s<'1900-01-01'||s>'9999-12-31')return false
 const x=new Date(s+'T12:00Z');return !isNaN(x)&&x.toISOString().slice(0,10)===s
}
function formatDay(d){return new Intl.DateTimeFormat(de?'de-DE':'en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(d+'T12:00Z'))}
function openBills(){
 return plan.items.map(([name,p,q,a,date],i)=>({name,balance:cents(q??p)-cents(a),date,i,estimate:q===null})).filter(x=>x.balance>0).sort((x,y)=>(x.date||'z').localeCompare(y.date||'z'))
}
function schedule(){
 const bills=openBills(),today=localDay(),cutoff=localDay(30)
 const sum=rows=>rows.reduce((total,r)=>total+r.balance,0)
 const next=bills.filter(r=>r.date>=today&&r.date<=cutoff),past=bills.filter(r=>r.date&&r.date<today),undated=bills.filter(r=>!r.date)
 const first=bills[0]
 $('scheduled').textContent=money(sum(next))+' '+t('due in the next 30 days','in den nächsten 30 Tagen fällig')
 $('nextbill').textContent=!first?t('All paid','Alles bezahlt'):past.length?money(sum(past))+t(' overdue',' überfällig'):first.date?first.name+' · '+formatDay(first.date)+' · '+money(first.balance):t('Add a due date to get started','Zuerst eine Fälligkeit eintragen')
 $('nextbill').classList.toggle('late',past.length>0)
 $('timeline').replaceChildren()
 for(const r of bills){
  let b=document.createElement('button');b.type='button'
  const day=r.date?formatDay(r.date):t('No date','Ohne Datum')
  for(let txt of [day,r.name+(r.estimate?t(' (estimate)',' (geplant)'):''),money(r.balance)+' ↗']){
   let span=document.createElement('span');span.textContent=txt;b.append(span)
  }
  b.classList.toggle('late',!!r.date&&r.date<today)
  b.onclick=()=>{$('rows').children[r.i].querySelector('input[type=date]').focus()}
  $('timeline').append(b)
 }
 $('undated').textContent=undated.length?money(sum(undated))+t(' without a due date.',' ohne Fälligkeitsdatum.'):''
 $('ical').disabled=!bills.some(r=>r.date)
}
function foldLine(line){
 let chunks=[''],used=0
 for(let ch of line){let n=new TextEncoder().encode(ch).length;if(n+used>74){chunks.push(' ');used=1}chunks[chunks.length-1]+=ch;used+=n}
 return chunks.join('\r\n')
}
$('ical').onclick=()=>{
 if(!read())return
 const bills=openBills().filter(r=>r.date)
 if(!bills.length)return
 let lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Vowledger//Payments//EN','CALSCALE:GREGORIAN']
 const stamp=new Date().toISOString().replace(/\.\d{3}/,'').replace(/[-:]/g,'')
 for(const r of bills){
  const title=t('Payment due','Zahlung fällig')+' · '+r.name+' · '+money(r.balance)+(r.estimate?t(' (estimate)',' (geplant)'):'')
  lines.push('BEGIN:VEVENT','UID:'+crypto.randomUUID()+'@vowledger.local','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+r.date.replaceAll('-',''),'TRANSP:TRANSPARENT','CLASS:PRIVATE','SUMMARY:'+title.replace(/[\\;,]/g,c=>'\\'+c).replace(/[\r\n]/g,' '),'END:VEVENT')
 }
 lines.push('END:VCALENDAR')
 save(lines.map(foldLine).join('\r\n')+'\r\n','text/calendar;charset=utf-8','ics')
}

draw()
