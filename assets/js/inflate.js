(()=>{
'use strict';
const root=typeof globalThis!=='undefined'?globalThis:window;
const nativeSupported=typeof root.DecompressionStream==='function'&&typeof root.Blob==='function'&&typeof root.Response==='function';
const MAX_BYTES=128*1024*1024;
const LIMIT_MESSAGE='Conteúdo descompactado acima do limite permitido.';
function limitError(){return Error(LIMIT_MESSAGE);}
function isLimitError(error){return !!error&&error.message===LIMIT_MESSAGE;}
function concat(chunks,total){
  const output=new Uint8Array(total);
  let offset=0;
  for(const chunk of chunks){output.set(chunk,offset);offset+=chunk.length;}
  return output;
}
async function collect(stream,maxBytes){
  const reader=stream.getReader();
  const chunks=[];
  let total=0;
  while(true){
    const step=await reader.read();
    if(step.done)break;
    total+=step.value.length;
    if(total>maxBytes){
      try{await reader.cancel();}catch{}
      throw limitError();
    }
    chunks.push(step.value);
  }
  return concat(chunks,total);
}
function nativeInflate(bytes,format,maxBytes){
  const stream=new root.Blob([bytes]).stream().pipeThrough(new root.DecompressionStream(format));
  return collect(stream,maxBytes);
}
function fallbackInflate(bytes,format,maxBytes){
  const output=format==='deflate-raw'?root.fflate.inflateSync(bytes):root.fflate.unzlibSync(bytes);
  if(output.length>maxBytes)throw limitError();
  return output;
}
function hasFallback(){return root.fflate&&typeof root.fflate.inflateSync==='function'&&typeof root.fflate.unzlibSync==='function';}
async function inflate(bytes,format,maxBytes){
  const limit=Number.isFinite(maxBytes)&&maxBytes>0?maxBytes:MAX_BYTES;
  if(nativeSupported){
    try{
      return await nativeInflate(bytes,format,limit);
    }catch(error){
      if(isLimitError(error))throw error;
    }
  }
  if(hasFallback())return fallbackInflate(bytes,format,limit);
  throw Error('Este navegador não oferece suporte à descompactação necessária.');
}
async function raw(bytes,maxBytes){
  return inflate(bytes,'deflate-raw',maxBytes);
}
async function zlib(bytes,maxBytes){
  return inflate(bytes,'deflate',maxBytes);
}
function zlibSync(bytes,level=9){
  if(!hasFallback())throw Error('A recompactação local não está disponível neste navegador.');
  return root.fflate.zlibSync(bytes,{level});
}
function rawSync(bytes,level=6){
  if(!root.fflate||typeof root.fflate.deflateSync!=='function')throw Error('A compactação local não está disponível neste navegador.');
  return root.fflate.deflateSync(bytes,{level});
}
root.AnonimizaInflate={raw,zlib,zlibSync,rawSync,hasFallback:hasFallback(),MAX_BYTES,LIMIT_MESSAGE};
})();
