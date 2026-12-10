(()=>{
'use strict';
const encoder=new TextEncoder();
const inflateRaw=window.AnonimizaInflate
  ?window.AnonimizaInflate.raw
  :async()=>{throw Error('Descompactação ZIP não disponível.');};
const MAX_ENTRIES=4096;
const MAX_ENTRY_SIZE=64*1024*1024;
const MAX_TOTAL_SIZE=128*1024*1024;
function u16(value){return [value&255,(value>>>8)&255];}
function u32(value){return [value&255,(value>>>8)&255,(value>>>16)&255,(value>>>24)&255];}
function read16(bytes,offset){return bytes[offset]|bytes[offset+1]<<8;}
function read32(bytes,offset){return (bytes[offset]|bytes[offset+1]<<8|bytes[offset+2]<<16|bytes[offset+3]<<24)>>>0;}
const crcTable=(()=>{
  const table=new Uint32Array(256);
  for(let n=0;n<256;n++){
    let c=n;
    for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;
    table[n]=c>>>0;
  }
  return table;
})();
function crc32(bytes){
  let crc=0xffffffff;
  for(const byte of bytes)crc=crcTable[(crc^byte)&255]^(crc>>>8);
  return (crc^0xffffffff)>>>0;
}
function safeRange(bytes,start,length,label){
  if(!Number.isInteger(start)||!Number.isInteger(length)||start<0||length<0||start+length>bytes.length){
    throw Error(`DOCX inválido: ${label} fora dos limites do arquivo.`);
  }
}
async function readZip(bytes){
  if(!(bytes instanceof Uint8Array)||bytes.length<22)throw Error('Arquivo DOCX inválido ou ZIP não reconhecido.');
  let eocd=-1;
  for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65558);i--){
    if(read32(bytes,i)===0x06054b50){eocd=i;break;}
  }
  if(eocd<0)throw Error('Arquivo DOCX inválido ou ZIP não reconhecido.');
  const count=read16(bytes,eocd+10);
  const centralSize=read32(bytes,eocd+12);
  const centralStart=read32(bytes,eocd+16);
  if(count===0xffff||centralStart===0xffffffff||centralSize===0xffffffff)throw Error('DOCX ZIP64 não suportado.');
  if(count>MAX_ENTRIES)throw Error(`DOCX com mais de ${MAX_ENTRIES} entradas não é suportado.`);
  safeRange(bytes,centralStart,centralSize,'diretório central');
  const files=new Map();
  let totalSize=0;
  let pointer=centralStart;
  for(let index=0;index<count;index++){
    safeRange(bytes,pointer,46,'cabeçalho central');
    if(read32(bytes,pointer)!==0x02014b50)throw Error('Diretório ZIP inválido.');
    const flags=read16(bytes,pointer+8);
    const method=read16(bytes,pointer+10);
    const crc=read32(bytes,pointer+16);
    const compressed=read32(bytes,pointer+20);
    const size=read32(bytes,pointer+24);
    const nameLen=read16(bytes,pointer+28);
    const extraLen=read16(bytes,pointer+30);
    const commentLen=read16(bytes,pointer+32);
    const offset=read32(bytes,pointer+42);
    if(flags&1)throw Error('DOCX criptografado não é suportado.');
    if(flags&0x800===0){/* nome em CP437; o texto ASCII do DOCX não é afetado */}
    safeRange(bytes,pointer+46,nameLen,'nome da entrada');
    const name=new TextDecoder().decode(bytes.slice(pointer+46,pointer+46+nameLen));
    safeRange(bytes,offset,30,'cabeçalho local');
    if(read32(bytes,offset)!==0x04034b50)throw Error('Entrada ZIP inválida.');
    const localName=read16(bytes,offset+26);
    const localExtra=read16(bytes,offset+28);
    const localSize=read32(bytes,offset+22);
    safeRange(bytes,offset+30,localName+localExtra,'cabeçalho local da entrada');
    const declared=Math.max(size,localSize);
    if(declared>MAX_ENTRY_SIZE)throw Error('DOCX contém uma entrada acima do limite expandido de 64 MB.');
    totalSize+=declared;
    if(totalSize>MAX_TOTAL_SIZE)throw Error('DOCX expandido acima do limite total de 128 MB.');
    const start=offset+30+localName+localExtra;
    safeRange(bytes,start,compressed,'conteúdo compactado');
    const packed=bytes.slice(start,start+compressed);
    let data;
    if(method===0)data=packed;
    else if(method===8)data=await inflateRaw(packed,MAX_ENTRY_SIZE);
    else throw Error(`Compressão DOCX não suportada (${method}).`);
    if(data.length!==size||crc32(data)!==crc)throw Error('Integridade DOCX inválida.');
    files.set(name,data);
    pointer+=46+nameLen+extraLen+commentLen;
  }
  return files;
}
function concat(arrays){
  const result=new Uint8Array(arrays.reduce((total,array)=>total+array.length,0));
  let offset=0;
  for(const array of arrays){result.set(array,offset);offset+=array.length;}
  return result;
}
function writeZip(files){
  const chunks=[];
  const central=[];
  let offset=0;
  for(const [name,data] of files){
    const filename=encoder.encode(name);
    const crc=crc32(data);
    const local=new Uint8Array([
      ...u32(0x04034b50),...u16(20),...u16(0x800),...u16(0),...u16(0),...u16(0),
      ...u32(crc),...u32(data.length),...u32(data.length),...u16(filename.length),...u16(0),...filename
    ]);
    chunks.push(local,data);
    const entry=new Uint8Array([
      ...u32(0x02014b50),...u16(20),...u16(20),...u16(0x800),...u16(0),...u16(0),...u16(0),
      ...u32(crc),...u32(data.length),...u32(data.length),...u16(filename.length),...u16(0),...u16(0),...u16(0),...u16(0),
      ...u32(0),...u32(offset),...filename
    ]);
    central.push(entry);
    offset+=local.length+data.length;
  }
  const centralBytes=concat(central);
  const localBytes=concat(chunks);
  const end=new Uint8Array([
    ...u32(0x06054b50),...u16(0),...u16(0),...u16(files.size),...u16(files.size),
    ...u32(centralBytes.length),...u32(localBytes.length),...u16(0)
  ]);
  return new Blob([localBytes,centralBytes,end],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}
window.AnonimizaZip={readZip,writeZip};
})();
