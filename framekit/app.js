(() => {
'use strict';
const $ = id => document.getElementById(id);
const choose = $('mode'), dialog = $('studio'), nav = $('nav');
$('menu').onclick = () => $('menu').setAttribute('aria-expanded',nav.classList.toggle('open'));
function closeMenu(){nav.classList.remove('open');$('menu').setAttribute('aria-expanded','false')}
nav.onclick=closeMenu;
document.addEventListener('keydown',event=>{if(event.key==='Escape')closeMenu()});
if (!dialog) return;
const fileInput=$('file'), canvas=$('canvas'), ctx=canvas.getContext('2d',{alpha:false,colorSpace:'srgb'}), mode=$('editMode'), zoom=$('zoom'), photo=$('original'), paper=$('paper');
const root=new URL('.',document.currentScript.src);
const refs={visa:'https://travel.state.gov/content/travel/en/us-visas/visa-information-resources/photos/digital-image-requirements.html',usprint:'https://travel.state.gov/en/passports/apply/help/photos.html',usrenew:'https://travel.state.gov/en/passports/renew-replace/online/upload-digital-photo.html',uk:'https://www.gov.uk/photos-for-passports',ukprint:'https://www.gov.uk/photos-for-passports/photo-requirements'};
const sizes={visa:[600,600],usprint:[600,600],ukprint:[420,540],eu:[420,540]};
const warnings={visa:'Drag to centre your head. Use the top and bottom lines as a guide for hair and chin. Check the 50–69% head height yourself. No retouching.',usprint:'Centre your photo. Head height must be 1 to 1⅜ inches. Only use an unedited photo. For a paper application, submit one copy.',ukprint:'Use an already prepared 35 × 45 mm photo. No cropping here. Check that the head measures 29–34 mm. Submit two identical prints.',eu:'General 35 × 45 mm layout. Check the issuing authority’s rules first. Many countries require an approved photographer or secure digital transfer.'};
const names={visa:'us-visa-600x600',usprint:'us-passport-2x2',ukprint:'uk-passport-35x45',eu:'35x45'};
let asset=null, sourceURL=null, demo=false, asPDF=false, x=0, y=0, drag=null, token=0, saving=false, inputBytes=0, inputType='', attempt=0;
const isCheck=()=>['uk','usrenew'].includes(mode.value);
const isFixed=()=>mode.value==='ukprint';
let downloadNotice=null;
function flag(select){
 const v=select.value;
 select.parentNode.querySelector('.flag').className='flag '+(v.startsWith('uk')?'gb':v==='eu'?'other':'us');
}
function syncSelect(){
 flag(choose);flag(mode);
 const v=choose.value;
 const pick=document.querySelector('.choose button');
 pick.lastChild.nodeValue=['uk','usrenew'].includes(v)?' Check photo':' Choose photo';
 const size=document.querySelector('.measure span');
 if($('heroPhoto')){$('heroPhoto').closest('.portrait').classList.toggle('slim',v==='ukprint'||v==='eu');$('heroPhoto').src=new URL(v==='ukprint'||v==='eu'?'sample-print.jpg':'example.jpg',root).href;}
 if(size)size.textContent=({visa:'600 px',usprint:'2 × 2 in',ukprint:'35 × 45 mm',eu:'35 × 45 mm',uk:'Original file',usrenew:'Original file'})[v];
}
function feedback(msg='',success=false){
 downloadNotice=null;
 const target=dialog.open?$('editstatus'):$('status');
 target.textContent=msg;target.hidden=!msg;target.classList.toggle('success',success);
}
const compare=$('compare');
if(compare){
 const track=compare.parentNode;
 const set=()=>{track.style.setProperty('--split',compare.value+'%');compare.setAttribute('aria-valuetext',compare.value+' percent crop visible')};
 compare.oninput=set;set();
 const param=new URLSearchParams(location.search).get('document');
 if(Object.keys(sizes).includes(param)||['uk','usrenew'].includes(param))choose.value=param;
}
function eyeUpdate(){
 const visa=mode.value==='visa', y=+$('eyeLine').value;
 $('eyeRow').hidden=!visa;
 $('grid').style.setProperty('--eye',visa?y+'%':'42%');
 const text=visa?' Eyes at '+(100-y)+'% from the bottom. '+(y>=31&&y<=44?'Within the 56–69% guide if aligned.':'Align the eyes 56–69% from the bottom.'):'';
 $('eyeGuide').textContent='';
 let note=$('eyeNote');
 if(!note){note=document.createElement('output');note.id='eyeNote';note.setAttribute('aria-live','polite');$('height').after(note)}
 note.textContent=text;
}
$('eyeLine').oninput=()=>{$('frame-guides').checked=true;$('grid').hidden=false;measuring()};

function measuring(){
 eyeUpdate();const top=+$('hair').value,bottom=+$('chin').value,span=bottom-top;
 $('grid').style.setProperty('--hair',top+'%');
 $('grid').style.setProperty('--chin',bottom+'%');
 const ok=span>=50&&span<=(mode.value==='usprint'?68.75:69);
 $('height').textContent=span<=0?'Place the chin line below the hair line.':(mode.value==='usprint'?(span/50).toFixed(2)+' in':Math.round(6*span)+' px')+' · '+span+'% of height · '+(ok?'Within the head-height range if aligned.':'Adjust the zoom or use a different original.');
}
function resetRulers(){ $('eyeLine').value=38;
 $('hair').value=12;$('chin').value=73;
 measuring();$('height').textContent='Place the two lines at the top of the hair and bottom of the chin. Recheck after moving the photo.';
}
for(const h of ['hair','chin'])$(h).oninput=()=>{$('frame-guides').checked=true;$('grid').hidden=false;measuring()};
$('measure').ontoggle=()=>{eyeUpdate();if($('measure').open){$('grid').hidden=false;$('frame-guides').checked=true}};
function resetCrop(){
 feedback();
 resetRulers();
 x=y=0;drag=null;zoom.value=1;
 draw();
}
function draw(){
 token++; $('review').hidden=true;
 if(!asset||asset.metadataOnly||isCheck())return;
 const {naturalWidth:w,naturalHeight:h}=asset;
 const ratio=Math.max(canvas.width/w,canvas.height/h)*Number(zoom.value);
 const dx=(w*ratio-canvas.width)/2,dy=(h*ratio-canvas.height)/2;
 x=Math.min(dx,Math.max(-dx,x));y=Math.min(dy,Math.max(-dy,y));
 ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
 if(isFixed())ctx.drawImage(asset,0,0,canvas.width,canvas.height);
 else ctx.drawImage(asset,x-dx,y-dy,w*ratio,h*ratio);
 const enlarged=ratio>1.005;
 const density=canvas.width*25.4/(canvas.width===420?35:50.8);
 const effective=Math.round(density/Math.max(1,ratio));
 $('output').classList.toggle('quality-warning',enlarged);
 $('output').textContent=hint()+(asPDF?' Effective detail at print size: about '+effective+' ppi.':'')+
   (enlarged?' This layout enlarges the original. For a sharper result, choose a higher-resolution photo'+(!isFixed()&&Number(zoom.value)>1?' or zoom out.':'.'):'');
}
function hint(){
 if(!asPDF)return '600 × 600 px JPEG · up to 240 KB. Check image quality after download.';
 const small=canvas.width===420;
 const n=(small?{'4x6':6,'10x15':6,A4:30,Letter:28}:{'4x6':2,'10x15':2,A4:15,Letter:15})[paper.value];
 return n+' copies · '+(small?'35 × 45 mm':'2 × 2 inches')+'. Print at 100% (Actual size), with Fit to page off.';
}
function setFormat(pdf){ token++; $('review').hidden=true;
 feedback();asPDF=pdf;
 $('jpg').setAttribute('aria-pressed',String(!pdf));$('pdf').setAttribute('aria-pressed',String(pdf));
 $('paperbox').hidden=!pdf;$('save').querySelector('span').textContent=pdf?'Download print PDF':'Download JPEG';
 $('output').textContent=hint();draw();
}
function describe(keep=false){ $('review').hidden=true;
 if(!asset)return;
 const v=mode.value,w=asset.naturalWidth,h=asset.naturalHeight;
 const check=isCheck(),fixed=isFixed(),unavailable=!!asset.metadataOnly;
 $('edithead').textContent=check?'Check the original':fixed?'Prepare a print sheet':'Frame your photo';
 const swap=dialog.querySelector('.swap');swap.classList.toggle('useOwn',demo);swap.textContent=demo?'Use my own photo':'Choose another photo';$('demo').hidden=!demo;$('official').hidden=!refs[v];$('official').href=refs[v]||'#';
 const format=({'image/jpeg':'JPEG','image/png':'PNG','image/webp':'WebP','image/heic':'HEIC / HEIF'})[inputType];
 const fileSize=(inputBytes/1000).toLocaleString('en-US',{maximumFractionDigits:3});
 $('stats').textContent=(demo?'Sample':'Original')+' · '+format+(unavailable?'':' · '+w+' × '+h+' px')+(inputBytes?' · '+fileSize+' KB':'');
 $('measure').hidden=check||fixed||v==='eu';$('measure').open=false;
 $('grid').hidden=check||fixed||!$('frame-guides').checked;
 $('controls').hidden=$('lines').hidden=check||fixed;
 $('unsupported').hidden=true;photo.hidden=!check;canvas.hidden=check;
 $('savebox').hidden=check;$('tabs').hidden=v!=='visa';
 $('save').disabled=false;feedback();
 if(unavailable){
  $('unsupported').hidden=false;
  $('unsupported').textContent='Preview unavailable. This browser could not decode the image. Dimensions, composition and file integrity are unchecked.';
  for(const id of ['measure','grid','controls','lines','original','canvas','savebox'])$(id).hidden=true;
  $('edithead').textContent=check?'Check file size':'Preview unavailable';
  if(!check){
   $('instructions').textContent='Printing and cropping require a readable image. Open the original in a browser that supports HEIC or choose another photo.';
   return;
  }
 }
 if(check){
  if(!unavailable&&photo.getAttribute('src')!==asset.src)photo.src=asset.src;
  const min=v==='uk'?50000:54000;
  const notes=[];
  if(inputBytes && (inputBytes<min||inputBytes>10000000))notes.push('Outside the '+min/1000+' KB to 10 MB size range.');
  if(v==='uk'&&!unavailable&&(w<600||h<750))notes.push('Below the minimum 600 × 750 pixels.');
  if(v==='usrenew'&&inputType==='image/webp')notes.push('WebP is not accepted. Use your original JPEG, PNG, HEIC or HEIF.');
  const result=demo?'Sample preview. ':notes.length?notes.join(' ')+' ':unavailable?'File size is within the stated range. ':'Within the size limits checked here. ';
  const partial=unavailable?(v==='uk'?'Verify at least 600 × 750 pixels and file compatibility with the passport service. ':'US online renewal accepts HEIC and HEIF. Check your original in a compatible viewer. '):'';
  $('instructions').textContent=result+partial+(v==='uk'?'Do not crop your home photo. Include your head, shoulders and upper body. Use a photo taken in the last month.':'Use your unedited original, taken in the last six months. Crop it in the official application.')+' Review the official rules for composition and lighting. No edited file is needed.';
  return;
 }
 photo.removeAttribute('src');
 [canvas.width,canvas.height]=sizes[v];
 canvas.classList.toggle('fixed',fixed);canvas.classList.toggle('tall',canvas.width===420);
 $('instructions').textContent=warnings[v];
 if(fixed&&Math.abs(w/h-35/45)>.0025){
  $('savebox').hidden=true;canvas.hidden=true;photo.hidden=false;photo.src=asset.src;
  feedback('Choose an existing 35 × 45 mm photo with a 7:9 ratio. This file has different proportions.'); return;
 }
 if(!keep)paper.value=v==='ukprint'||v==='eu'?'10x15':'4x6';
 zoom.max=Math.max(2,Math.min(6,Math.min(w/canvas.width,h/canvas.height)*1.5));
 resetCrop();setFormat(keep?asPDF:v!=='visa');
}
function clearPhoto(){
 if(sourceURL)URL.revokeObjectURL(sourceURL);
 sourceURL=null;asset=null;photo.removeAttribute('src');canvas.width=canvas.height=1;drag=null;inputBytes=0;inputType='';
}
async function loadFile(file){
 if(!dialog.open&&asset)finishClose();
 const id=++attempt;
 const example=!file;feedback();
 if(!example){
  if(file.size>32*1024*1024)return feedback('Choose a photo under 32 MB.');
  if(!file.size)return feedback('This file is empty. Choose a different photo.');
  const a=new Uint8Array(await file.slice(0,14).arrayBuffer());
  if(id!==attempt)return;
  const match=(i,str)=>[...str].every((v,j)=>a[i+j]===v.charCodeAt());
  const type=a[0]===255&&a[1]===216&&a[2]===255?'image/jpeg':a[0]===137&&match(1,'PNG')?'image/png':match(0,'RIFF')&&match(8,'WEBP')?'image/webp':match(4,'ftyp')&&['heic','heix','mif1','hevc','heif'].some(t=>match(8,t))?'image/heic':'';
  if(!type)return feedback('Choose a JPEG, PNG, WebP or a supported HEIC photo.');
  file=file.slice(0,file.size,type);
 }
 const url=example?new URL(choose.value==='ukprint'?'sample-print.jpg':'example.jpg',root).href:URL.createObjectURL(file);
 let img=new Image();
 img.src=url;
 try{await img.decode();if(img.naturalHeight*img.naturalWidth>64000000)throw Error('size')}
 catch(e){
  if(file?.type==='image/heic'&&['usrenew','uk'].includes(choose.value)){
   img={metadataOnly:true};
  }else{
   if(!example)URL.revokeObjectURL(url);
   if(id===attempt)feedback(e.message==='size'?'Choose a photo below 64 megapixels.':'Cannot read this photo. Try an original JPEG or PNG. HEIC support depends on your browser.');
   return;
  }
 }
 if(id!==attempt){if(!example)URL.revokeObjectURL(url);return}
 if(img.metadataOnly)URL.revokeObjectURL(url);
 const keep=dialog.open&&mode.value===choose.value&&!$('savebox').hidden;token++;clearPhoto();asset=img;inputBytes=file?.size||0;inputType=file?.type||'image/jpeg';demo=example;sourceURL=example||img.metadataOnly?null:url;
 mode.value=choose.value;syncSelect();if(!dialog.open)dialog.showModal();
 describe(keep);dialog.scrollTop=0;
}
choose.onchange=()=>{feedback();syncSelect()};syncSelect();
mode.onchange=()=>{token++;const previous=choose.value;choose.value=mode.value;syncSelect();if(demo&&[previous,mode.value].includes('ukprint'))loadFile();else describe()};
$('close').onclick=()=>dialog.close();
dialog.onclose=finishClose;
function finishClose(){
 if(dialog.open||!asset)return;
 const notice=downloadNotice;
 attempt++;token++;clearPhoto();fileInput.value='';
 $('editstatus').textContent='';$('editstatus').hidden=true;$('editstatus').classList.remove('success');
 feedback(notice?.message||'',!!notice?.success);
};
dialog.addEventListener('click',ev=>{if(ev.target===dialog){let r=dialog.getBoundingClientRect();if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)dialog.close()}});
for(const b of document.querySelectorAll('[data-pick]'))b.onclick=()=>{fileInput.value='';fileInput.click()};
for(const b of document.querySelectorAll('[data-sample]'))b.onclick=()=>loadFile();
fileInput.onchange=()=>{if(fileInput.files[0])loadFile(fileInput.files[0]).catch(()=>feedback('Unable to read this image. Choose another photo.'))};
document.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault()});
document.addEventListener('drop',e=>{if(e.dataTransfer.files.length){e.preventDefault();loadFile(e.dataTransfer.files[0]).catch(()=>feedback('Unable to read this image.'))}});
zoom.oninput=()=>{draw();feedback();resetRulers()};$('frame-guides').onchange=()=>{$('grid').hidden=!$('frame-guides').checked};$('reset').onclick=resetCrop;
canvas.onpointerdown=e=>{if(isFixed()||isCheck()||drag)return;canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,x,y,e.pointerId]};
canvas.onpointermove=e=>{if(!drag||e.pointerId!==drag[4])return;
 resetRulers();feedback();const scale=canvas.width/canvas.getBoundingClientRect().width;
 x=drag[2]+(e.clientX-drag[0])*scale;y=drag[3]+(e.clientY-drag[1])*scale;draw()};
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=()=>{drag=null};
canvas.onkeydown=e=>{if(isFixed()||isCheck())return;const a={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(a){e.preventDefault();feedback();resetRulers();x+=a[0]*(e.shiftKey?10:2);y+=a[1]*(e.shiftKey?10:2);draw()}};
$('jpg').onclick=()=>setFormat(false);$('pdf').onclick=()=>setFormat(true);paper.onchange=()=>setFormat(true);
$('save').onclick=async()=>{
 if(!asset||asset.metadataOnly||saving||isCheck()||$('savebox').hidden)return;
 saving=true;$('save').disabled=true;feedback();
 const id=token, v=mode.value, pdf=asPDF, small=canvas.width===420, page=paper.value;
 try{
  const snapshot=document.createElement('canvas');snapshot.width=canvas.width;snapshot.height=canvas.height;snapshot.getContext('2d',{alpha:false}).drawImage(canvas,0,0);
  const jpg=await PortraitExport.jpeg(snapshot,pdf?0:240000);
  const blob=pdf?await PortraitExport.sheet(jpg,small?35:50.8,small?45:50.8,page):jpg;
  if(id!==token||!dialog.open)return;
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='framekit-'+(demo?'sample-':'')+names[v]+(pdf?'-'+page+'.pdf':'.jpg');
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  if(!demo){$('review').hidden=false;$('reviewText').textContent=pdf?'Print at actual size. Measure a cutout before using it. If the size is off, turn off Fit to page.':'Open the saved file to check detail. The visa portal makes the final decision.';}const warn=!pdf&&jpg.size<54000;
  const message=(demo?'Sample download requested. ':'Download requested. ')+(pdf?blob.copies+' photos · PDF': '600 × 600 JPEG')+' · '+(blob.size/1000).toFixed(1)+' KB. '+(warn?'May exceed the recommended 20:1 compression ratio. Check the original.':demo?'For demonstration only. Do not submit.':'Check your browser’s downloads before use.');
  feedback(message,!warn);
  downloadNotice={message,success:!warn};
 }catch(err){if(id===token)feedback(err.message||'Unable to export. Please try another image.')}
 finally{saving=false;$('save').disabled=false}
};
})();
