(()=>{
'use strict';
const root=typeof globalThis!=='undefined'?globalThis:window;
let idCounter=0;
function makeId(){
  try{
    if(root.crypto&&typeof root.crypto.randomUUID==='function')return root.crypto.randomUUID();
  }catch{}
  const out=new Array(16);
  if(root.crypto&&typeof root.crypto.getRandomValues==='function'){
    const bytes=new Uint8Array(16);root.crypto.getRandomValues(bytes);
    for(let i=0;i<16;i++)out[i]=bytes[i];
  }else{
    for(let i=0;i<16;i++)out[i]=Math.floor(Math.random()*256);
  }
  idCounter=(idCounter+1)%0x100000;
  out[6]=(out[6]&0x0f)|0x40;
  out[8]=(out[8]&0x3f)|0x80;
  out[10]=(out[10]+idCounter)&0xff;
  const hex=out.map(value=>value.toString(16).padStart(2,'0')).join('');
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}
function replaceChildren(node,...children){
  if(node&&typeof node.replaceChildren==='function'){node.replaceChildren(...children);return;}
  if(!node)return;
  while(node.firstChild)node.removeChild(node.firstChild);
  for(const child of children){if(child)node.appendChild(child instanceof Node?child:document.createTextNode(String(child)));}
}
function forEachMatch(regex,text,callback){
  if(!regex.global)throw Error('A expressão precisa da flag global.');
  regex.lastIndex=0;
  let match;
  while((match=regex.exec(text))!==null){
    callback(match);
    if(match[0]==='')regex.lastIndex++;
  }
}
const hasDecompressionStream=typeof root.DecompressionStream==='function';
const hasCompressionStream=typeof root.CompressionStream==='function';
const isSecureContext=!!root.isSecureContext;
root.AnonimizaCompat={makeId,replaceChildren,forEachMatch,hasDecompressionStream,hasCompressionStream,isSecureContext};
})();
