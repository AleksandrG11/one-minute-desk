const quick=!!window.PassBridge&&location.hostname==="127.0.0.1"&&new URLSearchParams(location.search).get("quick")==="1";let shortCode;
const $=id=>document.getElementById(id),t=(a,b)=>document.documentElement.lang==='de'?b:a,msg=x=>$('status').textContent=x,mb=n=>n<1000?n+' B':(n/1e6).toFixed(3)+' MB',safe=n=>n.replace(/[^\p{L}\p{N}_. -]/gu,'_').replace(/^\.+/,'_').slice(-150)||'file'
let files=[],pc,dc,sender,token=0,payload,meta,buff=[],count=0,phase,timer
function save(blob,name){let a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),20000)}
function select(items){
 let next=files.concat(Array.from(items)),total=next.reduce((n,f)=>n+f.size,0)
 if(next.length>50||total>100000000||next.some(f=>!f.size)){msg(t('Not added. Empty files or limit exceeded.','Nicht hinzugefügt. Leere Dateien oder Limit überschritten.'));return}
 files=next;$('list').replaceChildren();files.forEach((f,i)=>{let d=document.createElement('div'),b=document.createElement('button');b.textContent='×';b.ariaLabel=t('Remove ','Entfernen ')+f.name;b.onclick=()=>{files.splice(i,1);select([])};d.append(b,document.createTextNode(f.name+' · '+mb(f.size)));$('list').append(d)});msg(total?mb(total):'')
}
$('files').onchange=e=>{select(e.target.files);e.target.value=''}
$('drop').onclick=()=>$('files').click()
document.ondragover=e=>e.preventDefault();document.ondrop=e=>{e.preventDefault();if(!$('pick').hidden)select(e.dataTransfer.files)}
$('sample').onclick=()=>select([new File(['From the mountains, with love.'],'postcard.txt')])
async function pack(){let arr=[];for(let [i,f] of files.entries())arr.push([(i+1)+'-'+safe(f.name),new Uint8Array(await f.arrayBuffer())]);return archive(arr)}
function ready(){if(files.length)return true;msg(t('Choose at least one file.','Mindestens eine Datei wählen.'))}
$('pack').onclick=async()=>{if(ready())try{save(await pack(),'Passwing.zip')}catch{fail()}}
function reset(send=true){
 $('message').value='';$('notebox').hidden=true;$('note').setAttribute('aria-expanded','false');$('receipt').hidden=true;$('receipt').onclick=null;token++;clearTimeout(timer);if(pc)pc.close();pc=dc=payload=meta=null;buff=[];files=[];count=0;phase='';sender=send
 $('receive').className=send?'':'on';$('send').className=send?'on':'';$('pick').hidden=!send;$('pair').hidden=send
 $('start').disabled=$('apply').disabled=false;$('out').hidden=$('go').hidden=$('progress').hidden=true;$('incoming').hidden=false;$('code').value=$('answer').value=''
 $('tip').textContent=t('Paste the private code from your sender.','Privaten Code des Senders einfügen.');$('inlabel').textContent=t('Sender code','Sendercode');$('apply').textContent=t('Create reply code','Antwortcode erstellen');select([])
 if(quick){$('apply').textContent=t('Pair devices','Koppeln');$('tip').textContent=t('Enter the 8-digit code from the other browser.','8-stelligen Code des anderen Browsers eingeben.');$('answer').inputMode='numeric'}
}
$('send').onclick=$('reset').onclick=()=>reset();$('receive').onclick=()=>reset(false);reset()
function fail(){reset();msg(t('Connection or file error. Start again on the same Wi-Fi.','Verbindungs- oder Dateifehler. Im selben WLAN neu starten.'))}
function action(label,fn){$('go').hidden=false;$('go').textContent=label;$('go').onclick=()=>{try{fn()}catch{fail()}}}
function show(x){$('progress').hidden=false;$('progress').value=x}
function bind(ch){
 let id=token;dc=ch;ch.binaryType='arraybuffer'
 ch.onclose=()=>{if(id===token&&phase!=='done')fail()}
 ch.onopen=()=>{if(id!==token)return;clearTimeout(timer);$('out').hidden=$('incoming').hidden=true;$('tip').textContent=t('Paired. Verify the other device.','Verbunden. Anderes Gerät prüfen.');msg('');phase='paired'
 if(sender)action(t('Send ','Senden · ')+mb(payload.size),()=>{phase='offer';ch.send(JSON.stringify(meta));$('go').hidden=true;msg(t('Waiting for acceptance…','Warte auf Bestätigung…'))})
 else msg(t('Waiting for sender…','Warte auf Sender…'))}
 ch.onmessage=async e=>{
 if(id!==token)return
 try{
 if(sender&&phase==='offer'&&e.data==='yes'){phase='sending';msg(t('Sending…','Sende…'))
 for(let i=0;i<payload.size;i+=16384){while(ch.bufferedAmount>524288&&id===token)await new Promise(r=>setTimeout(r,12));if(id!==token)return;let a=await payload.slice(i,i+16384).arrayBuffer();if(id!==token)return;ch.send(a);show(Math.min(1,(i+a.byteLength)/payload.size))}
 phase='sent';ch.send('end');return}
 if(sender&&phase==='sent'&&e.data==='ok'){phase='done';record();msg(t('Received in the other browser.','Im anderen Browser empfangen.'));return}
 if(sender)throw Error()
 if(phase==='paired'&&typeof e.data==='string'&&e.data.length<1500){
 let m=JSON.parse(e.data);if(!Number.isSafeInteger(m.size)||m.size<1||m.size>101000000||typeof m.name!=='string')throw Error()
 meta={name:safe(m.name),size:m.size};phase='review';$('tip').textContent=meta.name+' · '+mb(meta.size)
 action(t('Accept file','Datei annehmen'),()=>{phase='loading';$('go').hidden=true;msg(t('Receiving…','Empfange…'));ch.send('yes')});msg(t('Only accept files you expect.','Nur erwartete Dateien annehmen.'));return}
 if(phase==='loading'&&e.data instanceof ArrayBuffer&&e.data.byteLength&&buff.length<10000&&(count+=e.data.byteLength)<=meta.size){buff.push(e.data);show(count/meta.size);return}
 if(phase==='loading'&&e.data==='end'&&count===meta.size){payload=new Blob(buff);buff=[];phase='done';record();ch.send('ok');msg(t('Ready to save.','Bereit zum Speichern.'));action(t('Save ','Speichern · ')+meta.name,()=>save(payload,meta.name));return}throw Error()
 }catch{if(token===id)fail()}}
}
async function connect(offer){
 let id=token,p=pc=new RTCPeerConnection({iceServers:[]})
 timer=setTimeout(()=>{if(id===token)fail()},180000)
 if(sender)bind(p.createDataChannel('files'));else{p.ondatachannel=e=>{if(id!==token||dc)return e.channel.close();bind(e.channel)};await p.setRemoteDescription(offer)}
 await p.setLocalDescription(sender?await p.createOffer():await p.createAnswer())
 if(p.iceGatheringState!=='complete')await new Promise(r=>{p.onicegatheringstatechange=()=>{if(p.iceGatheringState==='complete')r()};setTimeout(r,4500)})
 if(id!==token||phase==='paired')return
 if(quick){
  $('incoming').hidden=true
  if(sender){
   const link=await PassBridge.offer(p.localDescription)
   if(id!==token)return
   $('out').hidden=false;$('code').className='short';$('code').value=link.code
   $('tip').textContent=t('Tell the receiver this private code. It expires in 3 minutes.','Privaten Code weitergeben. Er gilt 3 Minuten.');msg('')
   link.answer.then(async r=>{if(id===token)await p.setRemoteDescription(r)}).catch(()=>{if(id===token)fail()})
  }else{await PassBridge.reply(shortCode,p.localDescription);if(id===token&&!phase)$('tip').textContent=t('Connecting…','Verbinde…')}
  return
 }
 $('out').hidden=false;$('code').value=btoa(JSON.stringify(p.localDescription));$('incoming').hidden=!sender;$('inlabel').textContent=t('Paste reply code','Antwortcode einfügen');$('apply').textContent=t('Connect','Verbinden')
 $('tip').textContent=sender?t('Share this code privately. Paste their reply below.','Code privat teilen. Antwort unten einfügen.'):t('Return this code privately to the sender. Keep this tab open.','Diesen Code privat an den Sender zurücksenden. Tab offen lassen.');msg(t('Pair within 3 minutes.','Innerhalb von 3 Minuten koppeln.'))
}
$('start').onclick=async()=>{if(!ready())return;let id=token;try{$('pick').hidden=true;$('pair').hidden=true;msg(t('Preparing…','Vorbereitung…'));let b=files.length>1?await pack():files[0];if(id!==token)return;payload=b;meta={name:files.length>1?'Passwing.zip':safe(b.name),size:b.size};await connect();if(id===token)$('pair').hidden=false}catch{if(id===token)fail()}}
$('copy').onclick=async()=>{$('code').select();try{await navigator.clipboard.writeText($('code').value);msg(t('Copied','Kopiert'))}catch{msg(t('Copy selected text manually.','Markierten Text manuell kopieren.'))}}
$('apply').onclick=async()=>{let r,id=token;try{let v=$('answer').value.trim();if(v.length>50000)throw Error();if(quick){if(!/^\d{8}$/.test(v))throw Error();shortCode=v;$('apply').disabled=true;r=await PassBridge.join(v);if(id!==token)return}else r=JSON.parse(atob(v));if(r.type!==(sender?'answer':'offer')||!r.sdp?.includes('m=application')||/m=(audio|video)/.test(r.sdp))throw Error()}catch{$('apply').disabled=false;return msg(t('Invalid code. Paste the full code again.','Ungültig. Vollständigen Code erneut einfügen.'))}
 try{$('apply').disabled=true;msg(t('Connecting…','Verbinde…'));if(sender){await pc.setRemoteDescription(r);$('incoming').hidden=true}else await connect(r)}catch{if(token===id)fail()}}

$('note').onclick=()=>{$('notebox').hidden=!$('notebox').hidden;$('note').setAttribute('aria-expanded',!$('notebox').hidden);if(!$('notebox').hidden)$('message').focus()}
$('attach').onclick=()=>{let v=$('message').value;if(!v.trim())return msg(t('Enter text first.','Text eingeben.'));let n=files.length;select([new File([v],'Note.txt',{type:'text/plain'})]);if(files.length>n){$('message').value='';$('note').click()}}
const mode=new URLSearchParams(location.search).get('mode')
if(mode==='receive')reset(false)
if(mode==='text')$('note').click()
if(mode==='zip'){$('pack').classList.add('primary');$('pack').parentElement.before($('pack'));$('start').classList.remove('primary')}
if(quick){$('guide').innerHTML=t('<h2>Local test mode</h2>Use two browsers on this computer. Create a code, enter it under Receive, verify the recipient and send. The local server exchanges connection details only.','<h2>Lokaler Test</h2>Zwei Browser auf diesem Computer nutzen. Code erzeugen, unter Empfangen eingeben, Empfänger prüfen und senden.')}

const topic={receive:t('Receive files over Wi-Fi.','Dateien im WLAN empfangen.'),zip:t('Make a ZIP file.','ZIP-Datei erstellen.'),text:t('Send a text note.','Text übertragen.')}
if(Object.hasOwn(topic,mode))document.querySelector('h1').textContent=topic[mode]
if(mode==='zip')document.querySelector('.intro p').textContent=t('Choose files and save one ZIP locally. No pairing required.','Dateien wählen und lokal als ZIP speichern. Keine Kopplung nötig.')

function record(){
 const row={app:'Passwing',timestampUTC:new Date().toISOString(),role:sender?'sender':'receiver',file:meta.name,bytes:meta.size,status:'Received in browser memory. Identity and disk save not verified.'}
 $('receipt').hidden=false;$('receipt').onclick=()=>save(new Blob([JSON.stringify(row,null,2)],{type:'application/json'}),'Passwing-record.json')
}
