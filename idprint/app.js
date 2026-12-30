'use strict'
const $=s=>document.getElementById(s),canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d'),visa=()=>$('mode').selectedIndex===1,t=(a,b)=>de?b:a
let de=false,img,example,keep,stub,engine,token=0,run=0,x,y,drag
const controls=['top','eyes','chin'],paperCounts={'4x6':2,'10x15':2,A4:15,Letter:15}
function message(s=''){$('msg').textContent=s;if(s)$('msg').scrollIntoView({block:'nearest'})}
$('lang').onclick=()=>{
 de=!de;document.documentElement.lang=de?'de':'en'
 document.querySelectorAll('[data-de]').forEach(el=>{el.dataset.en??=el.innerHTML;el.innerHTML=de?el.dataset.de:el.dataset.en})
 document.title=t('Free 2×2 US passport photo maker & DS-160 JPEG | Trimprint','US-Passfoto 2×2 Zoll und DS-160 JPEG kostenlos | Trimprint')
 choose(visa());message();$('fit').textContent=$('status').textContent='';if(img)refresh()
}
function refresh(){
 $('source').textContent=example?t('AI sample · do not submit','KI-Beispiel · nicht einreichen'):img.width+' × '+img.height+' px'
 $('sheetJpg').hidden=visa()||$('paper').value!=='4x6';$('print').hidden=visa();$('thumb').hidden=$('remove').hidden=!keep;$('pin').hidden=!!keep
 $('save').textContent=visa()?t('Save JPEG','JPEG speichern')+' · 600 × 600':t('Save PDF','PDF speichern')+' · '+paperCounts[$('paper').value]+t(' photos',' Fotos')
 measure()
}
function measure(){
 let [a,b,c]=controls.map((id,i)=>{let n=+$(id).value;$('lines').children[i].style.top=n+'%';return n})
 let ok=a<b&&b<c&&c-a>=50&&c-a<=68.75&&(!visa()||b>=31&&b<=44)
 $('measure').textContent=t('Head ','Kopf ')+(c-a)+'% · '+t('Eyes from base ','Augen ab Unterkante ')+(100-b)+'% · '+(ok?t('In range if aligned','Bei korrekter Ausrichtung passend'):t('Check head 50–68.75% and visa eyes 56–69%','Kopf 50–68,75 % und Visa-Augen 56–69 % prüfen'))
 $('measure').style.color=ok?'#116843':'#9c3914'
}
controls.forEach(k=>$(k).oninput=()=>{$('show').checked=true;$('lines').hidden=false;measure()})
$('show').onchange=()=>$('lines').hidden=!$('show').checked
$('mode').onchange=$('paper').onchange=()=>{$('status').textContent='';refresh()}
function size(){return Math.min(img.width,img.height)/+$('zoom').value}
function draw(){
 let d=size();x=Math.min(img.width-d/2,Math.max(d/2,x));y=Math.min(img.height-d/2,Math.max(d/2,y))
 ctx.fillStyle='#fff';ctx.fillRect(0,0,600,600);ctx.imageSmoothingQuality='high';ctx.drawImage(img,x-d/2,y-d/2,d,d,0,0,600,600)
 $('status').textContent=''
}
function guides(v){controls.forEach((k,i)=>$(k).value=Math.round(v[i]));measure()}
function reset(){
 run++;x=img.width/2;y=img.height/2;$('zoom').max=Math.min(4,Math.min(img.width,img.height)/600);$('zoom').value=1
 $('fit').textContent='';draw();guides([10,40,70])
}
$('reset').onclick=reset;$('zoom').oninput=()=>{run++;draw()}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,x,y]}
canvas.onlostpointercapture=()=>drag=null
canvas.onpointermove=e=>{if(!drag)return;run++;let ratio=size()/canvas.clientWidth;x=drag[2]+(drag[0]-e.clientX)*ratio;y=drag[3]+(drag[1]-e.clientY)*ratio;draw()}
canvas.onkeydown=e=>{let move={ArrowDown:[0,-1],ArrowUp:[0,1],ArrowLeft:[1,0],ArrowRight:[-1,0]}[e.key];if(move){e.preventDefault();run++;x+=move[0]*size()/100;y+=move[1]*size()/100;draw()}}
async function detect(){
 if(!window.faceapi)await new Promise((resolve,reject)=>{const s=document.createElement('script');s.onload=resolve;s.onerror=reject;s.src='alignment.js';document.head.append(s)})
 const api=window.faceapi;await api.tf.setBackend('cpu')
 for(const [i,model] of [api.nets.tinyFaceDetector,api.nets.faceLandmark68TinyNet].entries()){
 const [names,data]=window.frameWeights[i]
 model.loadFromWeightMap(api.tf.io.decodeWeights(Uint8Array.from(atob(data),v=>v.charCodeAt(0)).buffer,names))
 }
 window.frameWeights=null;return api
}
async function auto(){
 const key=++run
 $('fit').textContent=t('Finding a face locally…','Gesicht wird lokal gesucht…')
 try{
 const api=await(engine??=detect());if(key!==run)return
 let w=img.width,h=img.height,c=document.createElement('canvas'),scale=Math.min(1,820/Math.max(w,h))
 c.width=Math.round(w*scale);c.height=Math.round(h*scale);c.getContext('2d').drawImage(img,0,0,c.width,c.height)
 const faces=await api.detectAllFaces(c,new api.TinyFaceDetectorOptions({inputSize:416,scoreThreshold:.45})).withFaceLandmarks(true)
 if(key!==run)return
 if(faces.length!==1){$('fit').textContent=faces.length?t('Several faces detected. Choose one person.','Mehrere Gesichter. Einzelporträt wählen.'):t('No face detected. Check manually.','Kein Gesicht erkannt. Manuell prüfen.');return}
 const pts=faces[0].landmarks.positions,mean=k=>pts.slice(36,48).reduce((sum,p)=>sum+p[k],0)/12
 const ex=mean('x')*w/c.width,ey=mean('y')*h/c.height,chin=pts[8].y*h/c.height
 if(chin<=ey)throw Error()
 $('zoom').value=Math.min(w,h)*.3/(chin-ey)
 x=ex;y=ey+size()*.10;draw()
 const pos=v=>50+(v-y)*100/size()
 guides([pos(2*ey-chin),pos(ey),pos(chin)])
 $('show').checked=true;$('lines').hidden=false
 $('fit').textContent=t('Suggested crop. Check the top of the hair and chin.','Vorschlag. Scheitel und Kinn prüfen.')
 }catch(e){if(key===run)$('fit').textContent=t('Auto-fit unavailable. Adjust manually.','Bitte manuell anpassen.')}
}
$('auto').onclick=auto
function clearKeep(){keep=null;$('thumb').removeAttribute('src');if(img)refresh()}
$('remove').onclick=clearKeep
$('close').onclick=()=>{token++;run++;img=null;drag=null;clearKeep();message();ctx.clearRect(0,0,600,600);$('editor').hidden=true;$('home').hidden=false;$('paper').selectedIndex=0;choose(false);window.scrollTo(0,0)}
async function openPhoto(f){
 const id=++token;let url
 try{
 if(f&&(!['image/jpeg','image/webp','image/png'].includes(f.type)||f.size>24e6))throw Error()
 url=f?URL.createObjectURL(f):window.demoSrc
 let next=new Image();next.src=url;await next.decode()
 if(id!==token)return
 if(Math.min(next.width,next.height)<600||next.width*next.height>5e7){message(t('Use an original at least 600 px on each side and up to 50 MP.','Mindestens 600 px pro Seite und höchstens 50 MP verwenden.'));return}
 if(keep&&(!f||example))clearKeep()
 $('resumeStatus').textContent='';img=next;example=!f;message();$('editor').hidden=false;$('home').hidden=true
 reset();refresh();$('editor').scrollIntoView();await auto()
 }catch{if(id===token)message(t('Choose a readable JPG, PNG or WebP up to 24 MB.','Lesbares JPG, PNG oder WebP bis 24 MB wählen.'))}
 finally{if(f&&url)URL.revokeObjectURL(url)}
}
document.querySelectorAll('.pick').forEach(b=>b.onclick=()=>$('file').click())
$('file').onchange=e=>{let f=e.target.files[0];e.target.value='';if(f)openPhoto(f)}
$('try').onclick=()=>openPhoto(null)
$('pin').onclick=async()=>{
 const id=token,src=canvas.toDataURL('image/jpeg',.95)
 const b=await PortraitExport.jpeg(canvas);if(id!==token)return;keep=b;$('thumb').src=src;refresh()
 $('status').textContent=t('First crop kept. Replace photo for the second person.','Erstes Bild vorgemerkt. Jetzt Foto wechseln.')
}
$('save').onclick=async()=>{
 const id=token,isVisa=visa(),paper=$('paper').value,other=keep
 $('save').disabled=true
 try{
 let blob=await PortraitExport.jpeg(canvas,isVisa?240000:0)
 if(!isVisa)blob=await PortraitExport.sheet(blob,50.8,50.8,paper,other)
 if(id!==token)return
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=(example?'sample-':'')+(isVisa?'ds160-600.jpg':'trimprint-'+paper+'.pdf')
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 $('status').textContent=blob.size+' B · '+(isVisa?t('Verify the JPEG before use.','JPEG vor Nutzung prüfen.'):t('Print at actual size (100%).','Bei 100 % drucken.'))
 }catch{message(t('Could not save. Try a different portrait.','Speichern fehlgeschlagen. Anderes Foto wählen.'))}
 finally{$('save').disabled=false}
}
function choose(v){
 const scene=document.querySelector('.scene')
 $('chooseVisa').setAttribute('aria-pressed',v);$('choosePrint').setAttribute('aria-pressed',!v)
 $('mode').selectedIndex=v?1:0
 $('promise').innerHTML=v?t('Make your US <em>visa photo.</em>','Dein digitales <em>US-Visumfoto.</em>'):t('Make your US <em>passport photo.</em>','Dein eigenes <em>US-Passfoto.</em>')
 $('desc').textContent=v?t('Crop a portrait for DS-160. Get a 600 × 600 pixel JPEG under the 240 KB limit.','Ein Porträt für DS-160 zuschneiden. JPEG mit 600 × 600 Pixeln und maximal 240 KB.'):t('Get two 2×2 inch photos on one 4×6 print. Save a PDF for home or a JPEG for a photo lab.','Zwei Passbilder im Format 2 × 2 Zoll auf einem 4 × 6-Zoll-Bogen. PDF für zu Hause oder JPEG fürs Fotolabor.')
 scene.classList.toggle('visa',v);scene.ariaLabel=v?'600 × 600 px':'2 × 2 in · 4 × 6 in'
 scene.querySelectorAll('.measure').forEach(el=>el.textContent=v?'600 px':'2″')
 scene.querySelector('b').textContent=v?'JPG':'4×6″';scene.querySelector('.sticker small').textContent=v?'DS-160':t('PRINT SHEET','DRUCKBOGEN')
 if(img)refresh()
}
$('chooseVisa').onclick=()=>choose(true);$('choosePrint').onclick=()=>choose(false)
document.querySelectorAll('[data-choice]').forEach(el=>el.onclick=()=>{
 choose(el.dataset.choice==='visa');if(!visa())$('paper').selectedIndex=0
 if(img)refresh();$(img?'editor':'home').scrollIntoView({block:'start'})
})
const params=new URLSearchParams(location.search)
choose(params.get('mode')==='visa');if(params.get('lang')==='de')$('lang').click()
$('sheetJpg').onclick=async()=>{
 const key=token,second=keep,c=document.createElement('canvas');c.width=1200;c.height=1800
 const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,1200,1800)
 $('sheetJpg').disabled=true
 try{
 g.drawImage(canvas,300,282)
 if(second){const bmp=await createImageBitmap(second);g.drawImage(bmp,300,918);bmp.close()}else g.drawImage(canvas,300,918)
 g.fillStyle='#555'
 for(let y of [282,882,918,1518])for(let x of [300,900]){
 g.fillRect(x===300?x-23:x+5,y,18,1)
 g.fillRect(x,[282,918].includes(y)?y-16:y+4,1,12)}
 const data=new Uint8Array(await (await PortraitExport.jpeg(c)).arrayBuffer())
 if(key!==token)return
 if(String.fromCharCode(...data.slice(6,10))==='JFIF'){data.set([1,1,44,1,44],13)}
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'image/jpeg'}));a.download=(example?'sample-':'')+'trimprint-4x6-300dpi.jpg'
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 $('status').textContent=t('1200 × 1800 px · Print on 4 × 6 in without cropping.','1200 × 1800 px · Ohne Zuschnitt auf 4 × 6 Zoll drucken.')
 }catch{message(t('Could not save the sheet. Try PDF.','Bogen nicht gespeichert. PDF versuchen.'))}
 finally{$('sheetJpg').disabled=false}
}

$('settingsOut').onclick=()=>{
 if(!img)return
 const config={version:1,width:img.width,height:img.height,zoom:+$('zoom').value,x,y,lines:controls.map(c=>+$ (c).value),visa:visa(),paper:$('paper').value}
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(config)],{type:'application/json'}));a.download='trimprint-crop.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),15000)
 $('resumeStatus').textContent=t('Saved settings only. Keep the original separately.','Nur Einstellungen gespeichert. Original separat aufbewahren.')
}
$('settingsIn').onclick=()=>$('settingsFile').click()
$('settingsFile').onchange=async e=>{
 const file=e.target.files[0],current=token;e.target.value='';if(!file||!img)return
 try{
 if(file.size>4096)throw Error()
 let a=JSON.parse(await file.text());if(current!==token)return
 if(a.version!==1||a.width!==img.width||a.height!==img.height||typeof a.visa!=='boolean'||!Object.hasOwn(paperCounts,a.paper)||![a.x,a.y,a.zoom].every(Number.isFinite)||a.zoom<1||a.zoom>+$('zoom').max||a.x<0||a.x>img.width||a.y<0||a.y>img.height||!Array.isArray(a.lines)||a.lines.length!==3||!a.lines.every((n,i)=>Number.isInteger(n)&&n>=+$(controls[i]).min&&n<=+$(controls[i]).max))throw Error()
 run++;x=a.x;y=a.y;$('zoom').value=a.zoom;choose(a.visa);$('paper').value=a.paper;clearKeep();draw();guides(a.lines);refresh();$('fit').textContent=''
 $('resumeStatus').textContent=t('Restored. Confirm the same original and recheck the guides. Second portrait cleared.','Geladen. Original und Linien prüfen. Zweites Bild entfernt.')
 }catch{$('resumeStatus').textContent=t('Not applied. Use a crop file from an original of the same size.','Nicht angewendet. Originalgröße und Datei prüfen.')}
}