(()=>{
'use strict';
const inflate=window.AnonimizaInflate;
const MAX_STREAM_SIZE=64*1024*1024;
const MAX_TOTAL_INFLATED=128*1024*1024;
const CANCEL_MESSAGE='Processamento cancelado.';
function latin1(bytes){
  let out='';
  for(let i=0;i<bytes.length;i+=8192)out+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return out;
}
function decodeLiteralWithMap(raw){
  const bytes=[];
  const map=[];
  for(let i=0;i<raw.length;i++){
    const start=i;
    let code=raw.charCodeAt(i)&255;
    if(code===92){
      const next=raw[++i];
      if(next==='n')code=10;
      else if(next==='r')code=13;
      else if(next==='t')code=9;
      else if(next==='b')code=8;
      else if(next==='f')code=12;
      else if(next==='\n')continue;
      else if(next==='\r'){if(raw[i+1]==='\n')i++;continue;}
      else if(/[0-7]/.test(next)){
        let octal=next;
        for(let k=0;k<2&&/[0-7]/.test(raw[i+1]||'');k++)octal+=raw[++i];
        code=parseInt(octal,8)&255;
      }else code=next.charCodeAt(0)&255;
    }
    bytes.push(code);
    map.push([start,i+1]);
  }
  if(bytes[0]===0xfe&&bytes[1]===0xff){
    let out='';
    const pairs=[];
    for(let i=2;i+1<bytes.length;i+=2){
      out+=String.fromCharCode((bytes[i]<<8)|bytes[i+1]);
      pairs.push([map[i][0],map[i+1][1]]);
    }
    return {text:out,map:pairs};
  }
  return {text:new TextDecoder('windows-1252').decode(new Uint8Array(bytes)),map};
}
function decodeHexWithMap(raw){
  const positions=[];
  for(let i=0;i<raw.length;i++)if(!/\s/.test(raw[i]))positions.push(i);
  const bytes=[];
  const map=[];
  for(let i=0;i<positions.length;i+=2){
    const first=positions[i];
    const second=positions[i+1];
    const digits=raw[first]+(second==null?'0':raw[second]);
    bytes.push(parseInt(digits,16));
    map.push([first,second==null?first+1:second+1]);
  }
  if(bytes[0]===0xfe&&bytes[1]===0xff){
    let out='';
    const pairs=[];
    for(let i=2;i+1<bytes.length;i+=2){
      out+=String.fromCharCode((bytes[i]<<8)|bytes[i+1]);
      pairs.push([map[i][0],map[i+1][1]]);
    }
    return {text:out,map:pairs};
  }
  return {text:new TextDecoder('windows-1252').decode(new Uint8Array(bytes)),map};
}
function decodeLiteral(raw){
  return decodeLiteralWithMap(raw).text;
}
function decodeHex(hex){
  return decodeHexWithMap(hex).text;
}
function parseBlock(block){
  const tokenRegex=/\((?:\\.|[^\\)])*\)|<[0-9A-Fa-f\s]+>|[+-]?(?:\d+\.?\d*|\.\d+)|\[|\]|[A-Za-z*'"]+/g;
  let text='';
  const tokens=[];
  let arrayDepth=0;
  let pendingGap=false;
  let match;
  while((match=tokenRegex.exec(block))!==null){
    const raw=match[0];
    if(raw==='['){arrayDepth++;pendingGap=false;continue;}
    if(raw===']'){arrayDepth=Math.max(0,arrayDepth-1);pendingGap=false;continue;}
    if(raw[0]==='('||raw[0]==='<'){
      const contentStart=match.index+1;
      const contentEnd=match.index+raw.length-1;
      const content=block.slice(contentStart,contentEnd);
      const decoded=raw[0]==='('?decodeLiteralWithMap(content):decodeHexWithMap(content);
      const value=decoded.text;
      if(pendingGap&&text&&!/\s$/.test(text)&&!/^\s/.test(value))text+=' ';
      const textStart=text.length;
      text+=value;
      tokens.push({kind:raw[0]==='('?'literal':'hex',textStart,textEnd:text.length,dataStart:contentStart,dataEnd:contentEnd,map:decoded.map});
      pendingGap=false;
      continue;
    }
    if(/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(raw)){
      if(arrayDepth>0&&Number(raw)<=-100)pendingGap=true;
      continue;
    }
    if(raw==='Td'||raw==='TD'||raw==='T*'||raw==="'"||raw==='"'){
      if(text&&!/\n$/.test(text))text+='\n';
      pendingGap=false;
    }
  }
  return {text,tokens};
}
function isStreamKeyword(raw,index){
  if(index>=3&&raw.slice(index-3,index)==='end')return false;
  const before=raw.slice(Math.max(0,index-100),index);
  return />>\s*$/.test(before)||/\]\s*$/.test(before);
}
function inspectPdfStructures(raw){
  const structures=[];
  if(/\/Annots\b/.test(raw))structures.push('anotações ou comentários');
  if(/\/AcroForm\b/.test(raw)||/\/XFA\b/.test(raw))structures.push('campos de formulário');
  if(/\/EmbeddedFiles\b/.test(raw))structures.push('arquivos anexados');
  if(/\/JavaScript\b/.test(raw)||/\/JS(?=[\s(<])/.test(raw))structures.push('scripts embutidos');
  if(/\/Type\s*\/Sig\b/.test(raw)||/\/ByteRange\b/.test(raw))structures.push('assinatura digital');
  return {structures,images:/\/Subtype\s*\/Image\b/.test(raw)};
}
function yieldToUi(){
  return new Promise(resolve=>setTimeout(resolve,0));
}
function streamLength(dictionary,start,end,bytes){
  const indirect=/\/Length\s+\d+\s+\d+\s+R\b/.test(dictionary);
  const lengthMatch=indirect?null:dictionary.match(/\/Length\s+(\d+)\b/);
  const length=lengthMatch?Number(lengthMatch[1]):null;
  if(length!=null&&Number.isFinite(length)&&length>=0&&start+length<=end)return length;
  let streamEnd=end;
  while(streamEnd>start&&[10,13].includes(bytes[streamEnd-1]))streamEnd--;
  return streamEnd-start;
}
async function readPdf(bytes,options){
  if(!(bytes instanceof Uint8Array))throw Error('Conteúdo PDF inválido.');
  const header=latin1(bytes.subarray(0,Math.min(bytes.length,16)));
  if(!header.startsWith('%PDF-'))throw Error('Assinatura PDF inválida.');
  const raw=latin1(bytes);
  if(/\/Encrypt\b/.test(raw))throw Error('PDF criptografado ou protegido por senha não é suportado.');
  const settings=options||{};
  const structure=inspectPdfStructures(raw);
  const streams=[];
  const tokens=[];
  let text='';
  let cursor=0;
  let inflatedTotal=0;
  while(true){
    if(settings.isCancelled&&settings.isCancelled())throw Error(CANCEL_MESSAGE);
    const keyword=raw.indexOf('stream',cursor);
    if(keyword<0)break;
    if(!isStreamKeyword(raw,keyword)){cursor=keyword+6;continue;}
    let start=keyword+6;
    if(raw[start]==='\r'&&raw[start+1]==='\n')start+=2;
    else if(raw[start]==='\n'||raw[start]==='\r')start++;
    const end=raw.indexOf('endstream',start);
    if(end<0)break;
    const dictionaryOpen=raw.lastIndexOf('<<',keyword);
    const dictionary=raw.slice(dictionaryOpen>=0?Math.max(dictionaryOpen,keyword-800):Math.max(0,keyword-800),keyword);
    const length=streamLength(dictionary,start,end,bytes);
    const dataStart=start;
    const dataEnd=start+length;
    const compressed=/\/FlateDecode\b/.test(dictionary);
    const hasFilter=/\/Filter\b/.test(dictionary);
    const predictor=/\/DecodeParms\b/.test(dictionary)&&/\/Predictor\s+(?:[2-9]|1[0-5])\b/.test(dictionary);
    let data=null;
    if(compressed){
      const remaining=Math.min(MAX_STREAM_SIZE,MAX_TOTAL_INFLATED-inflatedTotal);
      if(remaining<=0)throw Error('PDF contém conteúdo descompactado acima do limite total de 128 MB.');
      try{
        data=await inflate.zlib(bytes.slice(dataStart,dataEnd),remaining);
      }catch(error){
        if(error&&error.message===inflate.LIMIT_MESSAGE)throw Error('PDF contém conteúdo descompactado acima do limite permitido.');
        data=null;
      }
      if(data)inflatedTotal+=data.length;
    }else if(!hasFilter){
      data=bytes.slice(dataStart,dataEnd);
    }
    const metadata=/\/Type\s*\/Metadata\b/.test(dictionary)||/\/Subtype\s*\/XML\b/.test(dictionary);
    const stream={index:streams.length,dataStart,dataEnd,compressed,predictor,metadata,unsupported:!data&&hasFilter,data};
    streams.push(stream);
    if(data&&!predictor){
      const streamText=latin1(data);
      const blockRegex=/\bBT\b([\s\S]*?)\bET\b/g;
      let block;
      while((block=blockRegex.exec(streamText))!==null){
        const blockStart=block.index+2;
        const parsed=parseBlock(block[1]);
        if(!parsed.text.trim())continue;
        if(text&&!/\n$/.test(text))text+='\n';
        const base=text.length;
        text+=parsed.text;
        for(const token of parsed.tokens){
          tokens.push({...token,textStart:base+token.textStart,textEnd:base+token.textEnd,streamIndex:stream.index,dataStart:blockStart+token.dataStart,dataEnd:blockStart+token.dataEnd});
        }
      }
    }
    cursor=end+9;
    if(streams.length%8===0)await yieldToUi();
  }
  if(!text.trim())throw Error('Não foi encontrado texto selecionável. PDFs digitalizados exigem OCR, ainda indisponível.');
  const warnings=[];
  if(streams.some(stream=>stream.unsupported))warnings.push('Alguns fluxos usam filtros não suportados; parte do texto pode não ter sido identificada.');
  if(streams.some(stream=>stream.predictor))warnings.push('Alguns fluxos usam preditores; parte do texto pode não ter sido identificada.');
  const forceText=structure.structures.length>0;
  if(forceText){
    warnings.push(`O PDF contém ${structure.structures.join(', ')}; para não reter dados fora do texto, a saída será reconstruída como texto simples.`);
  }
  if(structure.images){
    warnings.push('O PDF contém imagens; texto dentro de imagens não é lido nem anonimizado.');
  }
  return {text,bytes,streams,tokens,warnings,forceText};
}
function storedBlockPadding(size){
  if(size<0)return null;
  if(size===0)return new Uint8Array(0);
  if(size<5)return null;
  const padding=new Uint8Array(size);
  let pointer=0;
  let remaining=size;
  while(remaining>0){
    if(remaining<5)return null;
    const blockLength=Math.min(remaining-5,0xffff);
    padding[pointer]=0;
    padding[pointer+1]=blockLength&255;
    padding[pointer+2]=(blockLength>>>8)&255;
    padding[pointer+3]=(~blockLength)&255;
    padding[pointer+4]=((~blockLength)>>>8)&255;
    pointer+=5+blockLength;
    remaining-=5+blockLength;
  }
  return padding;
}
function compressToLength(data,targetLength){
  const levels=[9,8,7,6,5,4,3,2,1,0];
  for(const level of levels){
    let compressed;
    try{compressed=inflate.zlibSync(data,level);}catch{continue;}
    const difference=targetLength-compressed.length;
    if(difference===0)return compressed;
    if(difference<5)continue;
    const padding=storedBlockPadding(difference);
    if(!padding)continue;
    const output=new Uint8Array(targetLength);
    output.set(compressed.subarray(0,2),0);
    output.set(padding,2);
    output.set(compressed.subarray(2),2+padding.length);
    return output;
  }
  return null;
}
function blankMetadataStreams(doc,bytes){
  for(const stream of doc.streams||[]){
    if(!stream.metadata)continue;
    const targetLength=stream.dataEnd-stream.dataStart;
    if(targetLength<=0)continue;
    const blank=new Uint8Array(targetLength);
    blank.fill(0x20);
    const replacement=stream.compressed?compressToLength(blank,targetLength):blank;
    if(!replacement||replacement.length!==targetLength)return false;
    bytes.set(replacement,stream.dataStart);
  }
  return true;
}
function blankInfoStrings(bytes){
  const raw=latin1(bytes);
  const trailer=raw.slice(Math.max(0,raw.length-8192));
  const info=trailer.match(/\/Info\s+(\d+)\s+(\d+)\s+R/);
  if(!info)return;
  const pattern=new RegExp(`(^|[^0-9])${Number(info[1])}\\s+${Number(info[2])}\\s+obj\\b`,'g');
  const match=pattern.exec(raw);
  if(!match)return;
  const start=match.index+match[1].length;
  const end=raw.indexOf('endobj',start);
  if(end<0)return;
  const source=raw.slice(start,end);
  const result=source.replace(/\((?:\\.|[^\\)])*\)|<[0-9A-Fa-f\s]+>/g,token=>{
    if(token[0]==='(')return '('+' '.repeat(Math.max(0,token.length-2))+')';
    return '<'+' '.repeat(Math.max(0,token.length-2))+'>';
  });
  for(let i=0;i<result.length;i++)bytes[start+i]=result.charCodeAt(i)&255;
}
function tokenRanges(token,finding){
  const start=Math.max(finding.start,token.textStart)-token.textStart;
  const end=Math.min(finding.end,token.textEnd)-token.textStart;
  if(start>=end)return [];
  const length=token.textEnd-token.textStart;
  if(!token.map||token.map.length!==length)return [[token.dataStart,token.dataEnd]];
  const ranges=[];
  let rangeStart=token.dataStart+token.map[start][0];
  let rangeEnd=token.dataStart+token.map[start][1];
  for(let index=start+1;index<end;index++){
    const entry=token.map[index];
    const nextStart=token.dataStart+entry[0];
    const nextEnd=token.dataStart+entry[1];
    if(nextStart<=rangeEnd){
      if(nextEnd>rangeEnd)rangeEnd=nextEnd;
    }else{
      ranges.push([rangeStart,rangeEnd]);
      rangeStart=nextStart;
      rangeEnd=nextEnd;
    }
  }
  ranges.push([rangeStart,rangeEnd]);
  return ranges;
}
function redactInPlace(doc,findings){
  if(!doc||!doc.bytes)return null;
  const accepted=findings.filter(item=>item.accepted).slice().sort((left,right)=>left.start-right.start||left.end-right.end);
  if(!accepted.length){
    const original=new Uint8Array(doc.bytes.slice());
    blankInfoStrings(original);
    if(!blankMetadataStreams(doc,original))return null;
    const blob=new Blob([original],{type:'application/pdf'});
    blob.preserved=true;
    blob.warnings=doc.warnings||[];
    return blob;
  }
  if(!doc.tokens||!doc.tokens.length)return null;
  const tokens=doc.tokens.slice().sort((left,right)=>left.textStart-right.textStart);
  const rangesByStream=new Map();
  const covered=new Array(accepted.length).fill(false);
  let findingIndex=0;
  for(const token of tokens){
    while(findingIndex<accepted.length&&accepted[findingIndex].end<=token.textStart)findingIndex++;
    let probe=findingIndex;
    let overlaps=false;
    while(probe<accepted.length&&accepted[probe].start<token.textEnd){
      if(accepted[probe].end>token.textStart){
        overlaps=true;
        covered[probe]=true;
        if(!rangesByStream.has(token.streamIndex))rangesByStream.set(token.streamIndex,[]);
        const ranges=tokenRanges(token,accepted[probe]);
        for(const range of ranges)rangesByStream.get(token.streamIndex).push(range);
      }
      probe++;
    }
    if(!overlaps)continue;
  }
  if(!rangesByStream.size||covered.some(value=>!value))return null;
  const output=doc.bytes.slice();
  for(const [streamIndex,ranges] of rangesByStream){
    const stream=doc.streams[streamIndex];
    if(!stream||!stream.data||stream.predictor)return null;
    ranges.sort((left,right)=>left[0]-right[0]);
    let data=stream.data.slice();
    let lastEnd=-1;
    for(const [start,end] of ranges){
      if(end<=lastEnd)continue;
      const from=Math.max(start,lastEnd);
      for(let i=from;i<end;i++)data[i]=0x20;
      lastEnd=Math.max(lastEnd,end);
    }
    let replacement;
    if(stream.compressed){
      const targetLength=stream.dataEnd-stream.dataStart;
      if(targetLength<=0)return null;
      replacement=compressToLength(data,targetLength);
      if(!replacement)return null;
    }else{
      replacement=data;
    }
    if(replacement.length!==stream.dataEnd-stream.dataStart)return null;
    output.set(replacement,stream.dataStart);
  }
  blankInfoStrings(output);
  if(!blankMetadataStreams(doc,output))return null;
  const blob=new Blob([output],{type:'application/pdf'});
  blob.preserved=true;
  blob.warnings=doc.warnings||[];
  return blob;
}
function pdfEscape(text){
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\x20-\x7e]/g,'?').replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)');
}
function reconstructPdf(text){
  const lines=[];
  for(const sourceLine of text.split(/\r?\n/)){
    const line=pdfEscape(sourceLine);
    if(!line){lines.push('');continue;}
    for(let i=0;i<line.length;i+=92)lines.push(line.slice(i,i+92));
  }
  const pages=[];
  for(let i=0;i<lines.length;i+=48)pages.push(lines.slice(i,i+48));
  if(!pages.length)pages.push([]);
  const objects=[];
  const add=body=>{objects.push(body);return objects.length;};
  const catalog=add('');
  const pagesId=add('');
  const font=add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const pageIds=[];
  for(const pageLines of pages){
    let content='BT\n/F1 10 Tf\n50 750 Td\n13 TL\n';
    for(let i=0;i<pageLines.length;i++){
      if(i)content+='T*\n';
      content+=`(${pageLines[i]}) Tj\n`;
    }
    content+='ET';
    const contentBytes=new TextEncoder().encode(content);
    const contentId=add(`<< /Length ${contentBytes.length} >>\nstream\n${content}\nendstream`);
    pageIds.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${contentId} 0 R >>`));
  }
  objects[catalog-1]=`<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId-1]=`<< /Type /Pages /Kids [${pageIds.map(id=>`${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
  const encoder=new TextEncoder();
  const parts=['%PDF-1.4\n%AnonimizaDoc\n'];
  const offsets=[0];
  let offset=encoder.encode(parts[0]).length;
  for(let i=0;i<objects.length;i++){
    const chunk=`${i+1} 0 obj\n${objects[i]}\nendobj\n`;
    offsets.push(offset);
    parts.push(chunk);
    offset+=encoder.encode(chunk).length;
  }
  const xref=offset;
  let footer=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`;
  for(let i=1;i<offsets.length;i++)footer+=`${String(offsets[i]).padStart(10,'0')} 00000 n \n`;
  footer+=`trailer\n<< /Size ${objects.length+1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF`;
  parts.push(footer);
  return new Blob(parts,{type:'application/pdf'});
}
function coverageRisk(doc){
  return (doc.warnings||[]).some(warning=>/filtros|preditores|não suportad/i.test(warning));
}
function writePdf(documentOrText,findings){
  if(typeof documentOrText==='string'){
    const blob=reconstructPdf(documentOrText);
    blob.preserved=false;
    blob.warnings=[];
    return blob;
  }
  const list=findings||[];
  const hasAccepted=list.some(item=>item.accepted);
  if(!documentOrText.forceText&&(!hasAccepted||!coverageRisk(documentOrText))){
    const redacted=redactInPlace(documentOrText,list);
    if(redacted)return redacted;
  }
  const text=window.AnonimizaDetection.renderText(documentOrText.text,list);
  const blob=reconstructPdf(text);
  blob.preserved=false;
  const structureNote=documentOrText.forceText?'Anotações, formulários, anexos, scripts e assinatura não foram preservados. ':'';
  blob.warnings=(documentOrText.warnings||[]).concat([`${structureNote}O PDF foi reconstruído como texto simples; layout, imagens e metadados originais não foram preservados.`]);
  return blob;
}
window.AnonimizaPdf={readPdf,writePdf};
})();
