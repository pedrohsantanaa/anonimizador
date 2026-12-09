(()=>{
const encoder=new TextEncoder();
function u16(v){return [v&255,(v>>>8)&255];} function u32(v){return [v&255,(v>>>8)&255,(v>>>16)&255,(v>>>24)&255];}
function read16(b,o){return b[o]|b[o+1]<<8;} function read32(b,o){return (b[o]|b[o+1]<<8|b[o+2]<<16|b[o+3]<<24)>>>0;}
const crcTable=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
async function inflate(bytes){if(!('DecompressionStream'in globalThis))throw Error('Este navegador não oferece suporte à descompactação necessária para DOCX.');try{return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());}catch{throw Error('Não foi possível descompactar o DOCX. O arquivo pode estar protegido ou corrompido.');}}
async function readZip(bytes){
 let eocd=-1;for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65558);i--){if(read32(bytes,i)===0x06054b50){eocd=i;break;}}
 if(eocd<0)throw Error('Arquivo DOCX inválido ou ZIP não reconhecido.');
 const count=read16(bytes,eocd+10),centralSize=read32(bytes,eocd+12),centralStart=read32(bytes,eocd+16);if(count===0xffff||centralStart===0xffffffff||centralSize===0xffffffff)throw Error('DOCX ZIP64 não suportado.');
 const files=new Map();let p=centralStart;
 for(let n=0;n<count;n++){
  if(read32(bytes,p)!==0x02014b50)throw Error('Diretório ZIP inválido.');
  const flags=read16(bytes,p+8),method=read16(bytes,p+10),crc=read32(bytes,p+16),compressed=read32(bytes,p+20),size=read32(bytes,p+24),nameLen=read16(bytes,p+28),extraLen=read16(bytes,p+30),commentLen=read16(bytes,p+32),offset=read32(bytes,p+42);
  if(flags&1)throw Error('DOCX criptografado não é suportado.');
  const name=new TextDecoder().decode(bytes.slice(p+46,p+46+nameLen));
  if(read32(bytes,offset)!==0x04034b50)throw Error('Entrada ZIP inválida.');
  const localName=read16(bytes,offset+26),localExtra=read16(bytes,offset+28),start=offset+30+localName+localExtra;
  const packed=bytes.slice(start,start+compressed);let data;
  if(method===0)data=packed;else if(method===8)data=await inflate(packed);else throw Error(`Compressão DOCX não suportada (${method}).`);
  if(data.length!==size||crc32(data)!==crc)throw Error('Integridade DOCX inválida.');
  files.set(name,data);p+=46+nameLen+extraLen+commentLen;
 }
 return files;
}
function writeZip(files){
 const chunks=[],central=[];let offset=0;
 for(const [name,data] of files){const filename=encoder.encode(name),crc=crc32(data),local=new Uint8Array([...u32(0x04034b50),...u16(20),...u16(0x800),...u16(0),...u16(0),...u16(0),...u32(crc),...u32(data.length),...u32(data.length),...u16(filename.length),...u16(0),...filename]);chunks.push(local,data);
  const c=new Uint8Array([...u32(0x02014b50),...u16(20),...u16(20),...u16(0x800),...u16(0),...u16(0),...u16(0),...u32(crc),...u32(data.length),...u32(data.length),...u16(filename.length),...u16(0),...u16(0),...u16(0),...u16(0),...u32(0),...u32(offset),...filename]);central.push(c);offset+=local.length+data.length;
 }
 const centralBytes=concat(central),localBytes=concat(chunks),end=new Uint8Array([...u32(0x06054b50),...u16(0),...u16(0),...u16(files.size),...u16(files.size),...u32(centralBytes.length),...u32(localBytes.length),...u16(0)]);return new Blob([localBytes,centralBytes,end],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}
function concat(arrays){const result=new Uint8Array(arrays.reduce((n,a)=>n+a.length,0));let offset=0;for(const a of arrays){result.set(a,offset);offset+=a.length;}return result;}
window.AnonimizaZip={readZip,writeZip};
})();
