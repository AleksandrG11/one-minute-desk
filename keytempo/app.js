const $=id=>document.getElementById(id),de=document.documentElement.lang==='de',t=(en,ger)=>de?ger:en
const words=t('the quiet green hills feel warm as first light falls over a small town by the sea walk into clear sky wind find make our way coffee summer no north sun river early quick house fresh new path tide rain dream learn paper night music garden bread star dark dance slow bold silver run again warm bridge water jump apple west fine desk sunrise after dawn every cloud fields far train each bring open view road stop old under before great tomorrow wave blue fox zero kitten enjoy jam zoo good spring young fly map bright song together white from high leaf coast book light words hand stand past home day spaces little where two happy next best work local','die leisen wellen am meer sind heute sanft und warm wir sehen den ersten glanz der sonne auf dem wasser ein alter weg zum tal berg am abend kommen kleine kinder aus schule brot grün süß heiß welt glück öffnet zeit herz liebe feld tag immer früh wolke groß klar strom über dann will unter haus gehen luft mit licht blatt gut jede hügel tür uhr baum winter wald fern mehr bilden jetzt nacht punkt morgen musik orange vogel blick alle groß stadt leicht zwei schon wind klang gut frei neuer fluss wasser heiß licht sonnig hell wort klavier garten mond noch viele quelle extra yoga schön sommer ja').split(' ')
const input=$('entry'),keyboard=$('keyboard'),promptBox=$('prompt'),viewport=$('viewport')
const keys=new Map()
function keyRow(list){
 let row=document.createElement('div');row.className='keys';keyboard.append(row)
 for(let item of list){let [letter,width,label]=typeof item==='string'?[item,1,item==='ß'?'ß':item.toUpperCase()]:item
 let el=document.createElement('span');el.className='key'+(width>1?' dark':'');el.style.flexGrow=width;el.textContent=label
 row.append(el);if(letter)keys.set(letter,el)}
}
keyRow([...t('qwertyuiop','qwertzuiopü'),['Backspace',1.7,'⌫']])
keyRow([[null,1.4,'⇥'],...t('asdfghjkl','asdfghjklöä'),[null,1.3,'↵']])
keyRow([[null,1.8,'⇧'],...t('zxcvbnm','yxcvbnmß'),',','.',[null,de?2.9:.9,'⇧']])
keyRow([[null,1.25,'ctrl'],[null,1.25,'alt'],[' ',6,t('space','Leertaste')],[null,1.25,'alt'],[null,1.25,'ctrl']])
let duration=Number(new URLSearchParams(location.search).get('seconds'));if(![15,30,60].includes(duration))duration=30
let start=0,deadline=0,timer,goal,typed,letters,correct,attempts,hits,misses,mode,ended,prior,focusWords=[],session=[],round=0
function rand(list){return list[Math.floor(Math.random()*list.length)]}
function appendWords(){
 let pool=mode==='focus'?focusWords:words
 const fragment=document.createDocumentFragment()
 for(let k=0;k<120;k++){
 let word=!round&&k<20?words[k]:rand(pool)
 let span=document.createElement('span');span.className='word'
 for(let ch of word+' '){let element=document.createElement('i');element.textContent=ch===' '?'\u00a0':ch;letters.push(element);goal+=ch;span.append(element)}
 fragment.append(span)
 }
 promptBox.append(fragment);$('read').textContent=goal.trim()
}
function highlight(){
 if(prior){prior.classList.remove('current')}
 let i=typed.length;if(letters.length-i<100)appendWords()
 prior=letters[i];prior.classList.add('current')
 let y=prior.getBoundingClientRect().top-viewport.getBoundingClientRect().top+viewport.scrollTop,line=parseFloat(getComputedStyle(promptBox).lineHeight)
 viewport.scrollTop=Math.max(0,Math.floor(y/line-0.5)*line)
 keyboard.querySelector('.next')?.classList.remove('next');keys.get(goal[i])?.classList.add('next')
}
function reset(focus=false){
 clearInterval(timer);ended=false;mode=focus?'focus':'test';start=deadline=attempts=hits=correct=0;goal=typed=input.value='';letters=[];misses=new Map();promptBox.replaceChildren();$('board').hidden=false;$('finished').hidden=true
 $('state').textContent=focus?t('Focused practice','Gezieltes Üben'):t('Ready to type','Bereit zum Tippen')
 for(let b of document.querySelectorAll('[data-time]'))b.setAttribute('aria-pressed',+b.dataset.time===duration)
 appendWords();round++;highlight();score()
}
function score(){
 let left=start?Math.max(0,deadline-performance.now()):duration*1000,elapsed=duration-left/1000
 $('clock').textContent=Math.ceil(left/1000)
 $('wpm').textContent=elapsed>=1?Math.round(correct*12/elapsed):0
 $('accuracy').textContent=attempts?Math.round(hits*100/attempts):'—'
 if(start&&!left&&!ended)finish()
}
function finish(){
 ended=true;clearInterval(timer);input.blur();$('board').hidden=true;$('finished').hidden=false;$('state').textContent=t('Time’s up','Zeit vorbei')
 let ordered=[...misses.keys()].sort((a,b)=>misses.get(b)-misses.get(a))
 let target=ordered.filter(c=>c!==' ').slice(0,3)
 focusWords=words.filter(w=>target.some(c=>w.includes(c)))
 $('practice').hidden=!focusWords.length
 $('result').textContent=$('wpm').textContent+' WPM · '+$('accuracy').textContent+'% '+t('accuracy','Genauigkeit')
 let missed=ordered.map(c=>(c===' '?t('Space','Leerzeichen'):c.toUpperCase())+' × '+misses.get(c))
 $('mistakes').textContent=missed.length?t('Most missed: ','Häufigste Fehler: ')+missed.slice(0,4).join(' · '):t('Every keystroke matched.','Alle Zeichen richtig.')
 session.push([new Date().toISOString(),de?'de':'en',mode,duration,$('wpm').textContent,$('accuracy').textContent,correct,hits,attempts,missed.join(' / ')])
 logRun();let r=document.createElement('div');r.className='row';for(let text of ['#'+session.length,mode==='focus'?t('Practice','Übung'):t('Test','Test'),duration+'s',$('wpm').textContent+' WPM',$('accuracy').textContent+'%']){let el=document.createElement('span');el.textContent=text;r.append(el)}
 $('runs').prepend(r);$('history').hidden=false;$('download').hidden=false;keyboard.querySelector('.next')?.classList.remove('next')
}
function enter(ch){
 if(ended||performance.now()>=deadline&&start){score();return}
 if(ch==='Backspace'){if(typed.length){typed=typed.slice(0,-1);let el=letters[typed.length];if(el.classList.contains('right'))correct--;el.className=''}return}
 if(ch.length!==1)return
 if(!start){start=performance.now();deadline=start+duration*1000;timer=setInterval(score,80);$('state').textContent=t('Typing now','Test läuft')}
 let at=typed.length,c=goal[at],ok=ch===c
 attempts++;if(ok){correct++;hits++}else misses.set(c,(misses.get(c)||0)+1)
 letters[at].className=ok?'right':'wrong';typed+=ch;if(typed.length===goal.length)appendWords()
}
function processKeys(chars){for(let c of chars)enter(c);if(!ended){input.value=typed;input.setSelectionRange(typed.length,typed.length);highlight();score()}}
document.addEventListener('keydown',e=>{
 if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing||ended)return
 if(e.target!==input&&e.target!==document.body)return
 if(e.key==='Backspace'||e.key.length===1){
 e.preventDefault();if(e.target!==input)input.focus({preventScroll:true})
 processKeys([e.key]);let k=keys.get(e.key);if(k){k.classList.add('down');setTimeout(()=>k.classList.remove('down'),95)}
 }
})
for(let name of ['paste','drop','cut'])input.addEventListener(name,e=>e.preventDefault())
input.onbeforeinput=e=>{if(e.inputType==='deleteContentBackward'&&e.cancelable){e.preventDefault();processKeys(['Backspace'])}else if(!['insertText','deleteContentBackward','insertCompositionText'].includes(e.inputType))e.preventDefault()}
input.oninput=e=>{if(e.isComposing)return;if(input.value===typed.slice(0,-1))processKeys(['Backspace']);else if(input.value.startsWith(typed)&&input.value.length===typed.length+1)processKeys([input.value.slice(-1)]);else input.value=typed}
input.addEventListener('compositionend',e=>{if(e.data?.length===1)processKeys([e.data])})
function back(focus=false){reset(focus);input.focus({preventScroll:true})}
for(let b of document.querySelectorAll('[data-time]'))b.onclick=()=>{duration=+b.dataset.time;back();refreshProgress()}
$('restart').onclick=$('again').onclick=()=>back();$('practice').onclick=()=>back(true)
$('toggle').onclick=()=>{keyboard.hidden=!keyboard.hidden;$('toggle').textContent=keyboard.hidden?t('Show keyboard','Tastatur zeigen'):t('Hide keyboard','Tastatur ausblenden');$('toggle').setAttribute('aria-expanded',!keyboard.hidden);$('toggle').blur()}
$('clear').onclick=()=>{session=[];if(!saveOn){record=[];refreshProgress()};$('history').hidden=true;$('runs').replaceChildren();if(ended)reset()}
$('download').onclick=()=>{let csv='ended_utc,language,mode,seconds,wpm,accuracy_percent,correct_in_place,correct_entries,total_entries,missed_keys\r\n'+session.map(r=>r.join(',')).join('\r\n');let a=document.createElement('a');a.download='Keytempo.csv';a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),12000)}
window.addEventListener('resize',()=>{if(!ended)highlight()});document.addEventListener('visibilitychange',score)
reset()

const trackId='keytempo_progress_v2_'+(de?'de':'en')
let record=[],saveOn=false
function dayStamp(d=new Date()){return [d.getFullYear(),d.getMonth()+1,d.getDate()].join('-')}
function readRecords(){
 try{
  const raw=localStorage.getItem(trackId)
  if(raw===null)return null
  const a=JSON.parse(raw)
  if(!Array.isArray(a))return null
  return a.filter(r=>r&&typeof r.date==='string'&&[15,30,60].includes(r.seconds)&&Number.isFinite(r.wpm)&&Number.isFinite(r.accuracy)&&r.keys&&typeof r.keys==='object').slice(-300)
 }catch{return null}
}
function persist(){
 try{localStorage.setItem(trackId,JSON.stringify(record));saveOn=true}
 catch{saveOn=false;$('notice').textContent=t('Storage unavailable. Save a CSV before leaving.','Kein Speicher verfügbar. Sichere vor dem Verlassen eine CSV.')}
}
function logRun(){
 if(saveOn){
  let stored=readRecords()
  if(stored===null){saveOn=false;record=[]}else record=stored
 }
 record.push({date:dayStamp(),seconds:duration,wpm:+$('wpm').textContent,accuracy:+$('accuracy').textContent,keys:Object.fromEntries(misses),practice:mode==='focus'})
 record=record.slice(-300)
 if(saveOn)persist()
 refreshProgress()
}
function refreshProgress(){
 let today=dayStamp(),sec=record.reduce((total,r)=>total+(r.date===today?r.seconds:0),0)
 $('goal').value=Math.min(60,sec)
 $('dayStatus').textContent=sec>=60?t('Daily minute complete','Tagesminute geschafft'):t('Daily goal · ','Tagesziel · ')+sec+' / 60 s'
 let days=new Set(record.map(r=>r.date)),date=new Date(),streak=0
 if(!days.has(today))date.setDate(date.getDate()-1)
 while(days.has(dayStamp(date))){streak++;date.setDate(date.getDate()-1)}
 $('streak').textContent=streak+t(streak===1?' day':' days',streak===1?' Tag':' Tage')
 $('remember').checked=saveOn
 $('storage').textContent=saveOn?t('Saved on this browser','In diesem Browser gespeichert'):t('This tab only','Nur dieser Tab')
 $('erase').hidden=!record.length&&!saveOn
 let tests=record.filter(r=>!r.practice&&r.seconds===duration).slice(-10)
 $('chartTitle').textContent=duration+t('s speed · WPM','s Tempo · WPM')
 let top=Math.max(1,...tests.map(r=>r.wpm))
 $('chart').replaceChildren(...tests.map((r,i)=>{
  let el=document.createElement('div'),bar=document.createElement('div')
  el.className='barSlot';el.textContent=r.wpm;bar.style.height=Math.max(2,Math.round(r.wpm/top*68))+'px'
  el.title=r.date+' · '+r.wpm+' WPM · '+r.accuracy+'%';el.append(bar)
  return el
 }))
 $('chart').hidden=!tests.length
 $('summary').textContent=tests.length?t('Last ',tests.length===1?'Letzter ':'Letzte ')+tests.length+t(tests.length===1?' timed test · Best ':' timed tests · Best ',tests.length===1?' Test · Bestwert ':' Tests · Bestwert ')+Math.max(...tests.map(r=>r.wpm))+' WPM':t('Finish a timed test to see a chart here.','Beende einen Test für die Grafik.')
 let counts=new Map()
 for(let r of record.slice(-10))for(let [k,v] of Object.entries(r.keys))if(keys.has(k)&&k!==' '&&Number.isFinite(v)&&v>0)counts.set(k,(counts.get(k)||0)+v)
 let targets=[...counts.keys()].sort((a,b)=>counts.get(b)-counts.get(a)).slice(0,3)
 $('weak').textContent=targets.length?targets.map(k=>(k==='ß'?k:k.toUpperCase())+' × '+counts.get(k)).join('   ·   '):t('No missed letters yet.','Bisher keine Buchstabenfehler.')
 $('train').disabled=!targets.length
 $('train').onclick=()=>{focusWords=words.filter(w=>targets.some(k=>w.includes(k)));if(focusWords.length){back(true);$('exercise').scrollIntoView({block:'center'})}}
}
function clearSaved(){
 try{localStorage.removeItem(trackId)}catch{if(saveOn){$('notice').textContent=t('Clear browser site data to remove saved scores.','Lösche die Website-Daten im Browser.');return false}}
 saveOn=false;return true
}
$('remember').onchange=()=>{
 $('notice').textContent=''
 if($('remember').checked){persist()}else if(clearSaved()){record=[];$('notice').textContent=t('Saved history removed. Session scores remain until cleared.','Gespeicherter Verlauf entfernt. Sitzungswerte bleiben bis zum Löschen.')}
 refreshProgress()
}
$('erase').onclick=()=>{
 if(confirm(t('Delete the test history in this language and clear session scores?','Testverlauf in dieser Sprache und Sitzungswerte löschen?'))&&clearSaved()){
  record=[];$('clear').click();refreshProgress();$('notice').textContent=t('Test history removed.','Testverlauf entfernt.')
 }
}
const saved=readRecords()
if(saved!==null){record=saved;saveOn=true}
refreshProgress()

window.addEventListener('pageshow',refreshProgress)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshProgress()})
window.addEventListener('storage',e=>{if(saveOn&&(e.key===trackId||e.key===null)){const previous=readRecords();record=previous||[];saveOn=previous!==null;refreshProgress()}})
