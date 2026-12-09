(()=>{
function latin1(bytes){let out='';for(let i=0;i<bytes.length;i+=8192)out+=String.fromCharCode(...bytes.subarray(i,i+8192));return out;}
function decodeLiteral(raw){const bytes=[];for(let i=0;i<raw.length;i++){let c=raw.charCodeAt(i)&255;if(c===92){const n=raw[++i];if(n==='n')c=10;else if(n==='r')c=13;else if(n==='t')c=9;else if(n==='b')c=8;else if(n==='f')c=12;else if(n==='\n')continue;else if(n==='\r'){if(raw[i+1]==='\n')i++;continue;}else if(/[0-7]/.test(n)){let oct=n;for(let k=0;k<2&&/[0-7]/.test(raw[i+1]||'');k++)oct+=raw[++i];c=parseInt(oct,8)&255;}else c=n.charCodeAt(0)&255;}bytes.push(c);}
 if(bytes[0]===0xfe&&bytes[1]===0xff){let s='';for(let i=2;i+1<bytes.length;i+=2)s+=String.fromCharCode((bytes[i]<<8)|bytes[i+1]);return s;}
 return new TextDecoder('windows-1252').decode(new Uint8Array(bytes));}
function decodeHex(hex){hex=hex.replace(/\s/g,'');if(hex.length%2)hex+='0';const bytes=new Uint8Array(hex.match(/.{2}/g).map(x=>parseInt(x,16)));if(bytes[0]===0xfe&&bytes[1]===0xff){let s='';for(let i=2;i+1<bytes.length;i+=2)s+=String.fromCharCode((bytes[i]<<8)|bytes[i+1]);return s;}return new TextDecoder('windows-1252').decode(bytes);}
function stringsIn(block){const result=[];const regex=/\(((?:\\.|[^\\)])*)\)|<([0-9A-Fa-f\s]+)>/g;let m;while((m=regex.exec(block))){if(m[1]!==undefined)result.push(decodeLiteral(m[1]));else if(m[2]!==undefined)result.push(decodeHex(m[2]));}return result;}
async function inflate(bytes){try{return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());}catch{throw Error('PDF contém um fluxo compactado incompatível com este navegador.');}}
async function readPdf(bytes){
 const header=latin1(bytes.subarray(0,Math.min(bytes.length,16)));if(!header.startsWith('%PDF-'))throw Error('Assinatura PDF inválida.');
 const raw=latin1(bytes),streams=[];let cursor=0;
 while((cursor=raw.indexOf('stream',cursor))>=0){let start=cursor+6;if(raw[start]==='\r'&&raw[start+1]==='\n')start+=2;else if(raw[start]==='\n'||raw[start]==='\r')start++;
  const end=raw.indexOf('endstream',start);if(end<0)break;const dictionary=raw.slice(Math.max(0,cursor-500),cursor);let data=bytes.slice(start,end);while(data.length&&[10,13].includes(data[data.length-1]))data=data.slice(0,-1);
  if(/\/FlateDecode/.test(dictionary))data=await inflate(data);streams.push(latin1(data));cursor=end+9;
 }
 const chunks=[];for(const stream of streams){const blocks=stream.match(/\bBT\b[\s\S]*?\bET\b/g)||[];for(const block of blocks){const line=stringsIn(block).join('');if(line.trim())chunks.push(line);}}
 const text=chunks.join('\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').trim();
 if(!text)throw Error('Não foi encontrado texto selecionável. PDFs digitalizados exigem OCR, ainda indisponível.');
 if(/\/Encrypt\b/.test(raw.slice(0,Math.min(raw.length,100000))))throw Error('PDF criptografado não é suportado.');
 return {text};
}
function pdfEscape(text){return text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\x20-\x7e]/g,'?').replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)');}
function writePdf(text){
 const lines=[];for(const sourceLine of text.split(/\r?\n/)){const line=pdfEscape(sourceLine);if(!line){lines.push('');continue;}for(let i=0;i<line.length;i+=92)lines.push(line.slice(i,i+92));}
 const pages=[];for(let i=0;i<lines.length;i+=48)pages.push(lines.slice(i,i+48));if(!pages.length)pages.push([]);
 const objects=[];const add=body=>{objects.push(body);return objects.length;};
 const catalog=add('');const pagesId=add('');const font=add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');const pageIds=[];
 for(const pageLines of pages){let content='BT\n/F1 10 Tf\n50 750 Td\n13 TL\n';for(let i=0;i<pageLines.length;i++){if(i)content+='T*\n';content+=`(${pageLines[i]}) Tj\n`;}content+='ET';const contentBytes=new TextEncoder().encode(content);const contentId=add(`<< /Length ${contentBytes.length} >>\nstream\n${content}\nendstream`);pageIds.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${contentId} 0 R >>`));}
 objects[catalog-1]=`<< /Type /Catalog /Pages ${pagesId} 0 R >>`;objects[pagesId-1]=`<< /Type /Pages /Kids [${pageIds.map(id=>`${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
 let output='%PDF-1.4\n%AnonimizaDoc\n',offsets=[0];for(let i=0;i<objects.length;i++){offsets.push(new TextEncoder().encode(output).length);output+=`${i+1} 0 obj\n${objects[i]}\nendobj\n`;}
 const xref=new TextEncoder().encode(output).length;output+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`;for(let i=1;i<offsets.length;i++)output+=`${String(offsets[i]).padStart(10,'0')} 00000 n \n`;output+=`trailer\n<< /Size ${objects.length+1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF`;
 return new Blob([output],{type:'application/pdf'});
}
window.AnonimizaPdf={readPdf,writePdf};
})();
