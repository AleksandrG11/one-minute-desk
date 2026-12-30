(()=>{const q=new URLSearchParams(location.search),p=new URLSearchParams()
for(const k of ['service','tool','mode','seconds','lang'])if(/^[a-z0-9]{1,16}$/.test(q.get(k)||''))p.set(k,q.get(k))
if(p.size)location.replace((document.documentElement.lang==='de'&&false?'tool-de.html':'tool.html')+'?'+p)})()