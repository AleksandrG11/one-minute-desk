// STORE archives with UTF-8 filenames. Max 100 entries, well below ZIP64 limits.
function archive(entries){
 let parts=[],dir=[],offset=0,table=Array.from({length:256},(_,n)=>{for(let j=0;j<8;j++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n});
 function rec(...fields){let a=new Uint8Array(fields.reduce((n,f)=>n+(Array.isArray(f)?4:2),0)),v=new DataView(a.buffer),i=0;for(let f of fields)if(Array.isArray(f)){v.setUint32(i,f[0],true);i+=4}else{v.setUint16(i,f,true);i+=2}return a}
 for(let [name,data] of entries){
 let n=new TextEncoder().encode(name),c=-1;for(let i=0;i<data.length;i++)c=table[(c^data[i])&255]^(c>>>8)
 let common=[20,2048,0,0,33,[~c],[data.length],[data.length],n.length,0],h=rec([0x04034b50],...common)
 parts.push(h,n,data);dir.push(rec([0x02014b50],20,...common,0,0,0,[0],[offset]),n);offset+=h.length+n.length+data.length
 }
 return new Blob([...parts,...dir,rec([0x06054b50],0,0,entries.length,entries.length,[dir.reduce((s,v)=>s+v.length,0)],[offset],0)],{type:'application/zip'})
}