(()=>{
  const byId=id=>document.getElementById(id);
  const query=new URLSearchParams(location.search);
  if(byId('editor')){
    if(!query.has('sample')&&!query.has('start')&&!query.has('prefix'))byId('clear').click();
    if(query.has('continue'))byId('continued').open=true;
    new MutationObserver(()=>{
      if(byId('export').querySelectorAll('a').length===2){
        byId('export').scrollIntoView({block:'nearest'});
        byId('export').querySelector('a').focus({preventScroll:true});
      }
    }).observe(byId('export'),{childList:true});
  }
  if(byId('spec')){
    const form=byId('spec'),note=document.createElement('p'),after=document.createElement('div');
    after.id='afterTemplate';
    after.setAttribute('role','status');
    byId('save').after(after);
    note.className='try';
    note.textContent='Example · 240 pages on cream paper. Change the page count to see the spine move.';
    const clear=()=>{note.remove();after.replaceChildren()};
    const demo=()=>{clear();form.prepend(note)};
    if(query.get('example')==='1' && byId('pages').value==='240' && byId('ink').value==='cream')demo();
    form.addEventListener('input',clear);
    byId('sample').addEventListener('click',demo);
    byId('reset').addEventListener('click',clear);
    document.addEventListener('templatedownload',()=>{
      const example=note.isConnected;
      const action=document.createElement(example?'button':'a');
      if(example){
        action.type='button';
        action.textContent='Set my own page count';
        action.onclick=()=>{byId('pages').focus();byId('pages').select()};
      }else{
        action.href='#check';
        action.textContent='Check my cover PDF';
      }
      after.replaceChildren(example?'Try this layout with your book. ':'Have your artwork ready? ',action);
    });
  }
})();
