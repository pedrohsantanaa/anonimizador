(()=>{
'use strict';
const root=typeof globalThis!=='undefined'?globalThis:window;
const nativeSupported=typeof root.DecompressionStream==='function'&&typeof root.Blob==='function'&&typeof root.Response==='function';
function nativeInflate(bytes,format){
  const stream=new root.Blob([bytes]).stream().pipeThrough(new root.DecompressionStream(format));
  return new root.Response(stream).arrayBuffer().then(buffer=>new Uint8Array(buffer));
}
function hasFallback(){return root.fflate&&typeof root.fflate.inflateSync==='function'&&typeof root.fflate.unzlibSync==='function';}
async function raw(bytes){
  if(nativeSupported){
    try{return await nativeInflate(bytes,'deflate-raw');}catch{}
  }
  if(hasFallback())return root.fflate.inflateSync(bytes);
  throw Error('Este navegador não oferece suporte à descompactação necessária.');
}
async function zlib(bytes){
  if(nativeSupported){
    try{return await nativeInflate(bytes,'deflate');}catch{}
  }
  if(hasFallback())return root.fflate.unzlibSync(bytes);
  throw Error('Este navegador não oferece suporte à descompactação necessária.');
}
function zlibSync(bytes,level=9){
  if(!hasFallback())throw Error('A recompactação local não está disponível neste navegador.');
  return root.fflate.zlibSync(bytes,{level});
}
function rawSync(bytes,level=6){
  if(!root.fflate||typeof root.fflate.deflateSync!=='function')throw Error('A compactação local não está disponível neste navegador.');
  return root.fflate.deflateSync(bytes,{level});
}
root.AnonimizaInflate={raw,zlib,zlibSync,rawSync,hasFallback:hasFallback()};
})();
