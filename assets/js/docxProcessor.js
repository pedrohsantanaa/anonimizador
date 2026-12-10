(()=>{
'use strict';
const {readZip,writeZip}=window.AnonimizaZip;
const decoder=new TextDecoder('utf-8',{fatal:true});
const encoder=new TextEncoder();
const TEXT_PART=/^word\/(?:document|header\d+|footer\d+|footnotes|endnotes|comments)\.xml$/;
const TEXT_TAGS='t|delText|instrText|delInstrText';
const TOKEN_REGEX=new RegExp(`<w:(${TEXT_TAGS})(?:\\s[^>]*)?>([\\s\\S]*?)<\\/w:\\1>|<\\/w:p>`,'g');

function decodeXml(value){
  return value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi,(all,entity)=>{
    const key=entity.toLowerCase();
    if(key==='amp')return '&';
    if(key==='lt')return '<';
    if(key==='gt')return '>';
    if(key==='quot')return '"';
    if(key==='apos')return "'";
    if(key[0]==='#'){
      const code=key[1]==='x'?parseInt(key.slice(2),16):parseInt(key.slice(1),10);
      if(Number.isFinite(code)&&code>=0&&code<=0x10ffff)return String.fromCodePoint(code);
    }
    return all;
  });
}

function escapeXml(value){
  return value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function partOrder(name){
  if(name==='word/document.xml')return 0;
  if(/^word\/header/.test(name))return 1;
  if(/^word\/footer/.test(name))return 2;
  return 3;
}

function removeRelationships(files,remove){
  for(const [name,data] of [...files]){
    if(!/\.rels$/i.test(name))continue;
    let text;
    try{text=decoder.decode(data);}catch{continue;}
    const cleaned=text.replace(/<Relationship\b[^>]*\/>/gi,tag=>remove(tag)?'':tag);
    if(cleaned!==text)files.set(name,encoder.encode(cleaned));
  }
}
function removeContentTypes(files,remove){
  const types=files.get('[Content_Types].xml');
  if(!types)return;
  let text;
  try{text=decoder.decode(types);}catch{return;}
  const cleaned=text.replace(/<Override\b[^>]*\/>/gi,tag=>{
    const part=tag.match(/PartName="([^"]*)"/i);
    return part&&remove(part[1])?'':tag;
  });
  if(cleaned!==text)files.set('[Content_Types].xml',encoder.encode(cleaned));
}
function removeUnsafeParts(files){
  const removed=[];
  for(const name of [...files.keys()]){
    if(/^_xmlsignatures\//i.test(name)||/^word\/embeddings\//i.test(name)||/^word\/afchunk\./i.test(name)){
      files.delete(name);
      removed.push(name);
    }
  }
  if(!removed.length)return;
  removeRelationships(files,tag=>/Target="[^"]*(?:_xmlsignatures\/|embeddings\/|afchunk\.)/i.test(tag)
    ||/relationships\/digital-signature/i.test(tag));
  removeContentTypes(files,part=>/^\/(?:_xmlsignatures|word\/embeddings|word\/afchunk)/i.test(part));
}
function stripEmbeddedElements(files){
  for(const [name,data] of [...files]){
    if(!TEXT_PART.test(name))continue;
    let text;
    try{text=decoder.decode(data);}catch{continue;}
    const cleaned=text.replace(/<w:object\b[\s\S]*?<\/w:object>/gi,'').replace(/<w:altChunk\b[^>]*\/>/gi,'');
    if(cleaned!==text)files.set(name,encoder.encode(cleaned));
  }
}
function sanitizeMetadata(files){
  const core='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"/>';
  const app='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"/>';
  if(files.has('docProps/core.xml'))files.set('docProps/core.xml',encoder.encode(core));
  if(files.has('docProps/app.xml'))files.set('docProps/app.xml',encoder.encode(app));
  if(files.has('docProps/custom.xml')){
    files.set('docProps/custom.xml',encoder.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"/>'));
  }
  for(const name of [...files.keys()]){
    if(/^docProps\/thumbnail\./i.test(name))files.delete(name);
  }
  const rels=files.get('_rels/.rels');
  if(rels){
    const text=decoder.decode(rels);
    const cleaned=text.replace(/<Relationship\b[^>]*Target="docProps\/[^"]*"[^>]*\/>/gi,'');
    if(cleaned!==text)files.set('_rels/.rels',encoder.encode(cleaned));
  }
  const types=files.get('[Content_Types].xml');
  if(types){
    const text=decoder.decode(types);
    const cleaned=text.replace(/<Override\b[^>]*PartName="\/docProps\/(?:custom|thumbnail)[^"]*"[^>]*\/>/gi,'');
    if(cleaned!==text)files.set('[Content_Types].xml',encoder.encode(cleaned));
  }
  removeUnsafeParts(files);
  stripEmbeddedElements(files);
  for(const [name,data] of [...files]){
    if(!/^word\/[^/]+\.xml$/i.test(name))continue;
    let text;
    try{text=decoder.decode(data);}catch{continue;}
    const cleaned=text.replace(/<[^>]+>/g,tag=>tag.replace(/(\b(?:[\w.-]+:)?(?:author|initials|userId)\s*=\s*")[^"]*(")/gi,'$1$2'));
    if(cleaned!==text)files.set(name,encoder.encode(cleaned));
  }
}
function packageWarnings(files,xmlParts){
  const names=[...files.keys()];
  const warnings=[];
  if(names.some(name=>/^word\/media\//i.test(name)))warnings.push('O DOCX contém imagens; dados dentro de imagens não são lidos nem anonimizados.');
  if(names.some(name=>/^word\/embeddings\//i.test(name)))warnings.push('Objetos incorporados capazes de guardar dados pessoais são removidos do arquivo.');
  if(names.some(name=>/^word\/afchunk\./i.test(name))||[...xmlParts.values()].some(xml=>/<w:altChunk\b/i.test(xml)))warnings.push('Conteúdo alternativo (altChunk) é removido do arquivo.');
  if(names.some(name=>/^customXml\//i.test(name)))warnings.push('Partes customXml podem guardar dados pessoais e não são verificadas.');
  if(names.some(name=>/^word\/charts\//i.test(name)||/^word\/diagrams\//i.test(name)))warnings.push('Gráficos e diagramas podem conter dados em cache que não são verificados.');
  if(names.some(name=>/vbaProject\.bin$/i.test(name)))warnings.push('O DOCX contém macros; o código não é analisado.');
  if(names.some(name=>/^_xmlsignatures\//i.test(name)))warnings.push('A assinatura digital é removida e deixa de ser válida.');
  return warnings;
}

async function readDocx(bytes){
  const files=await readZip(bytes);
  if(!files.has('word/document.xml'))throw Error('Este arquivo não contém um documento DOCX válido.');
  const parts=[...files.keys()].filter(name=>TEXT_PART.test(name)).sort((left,right)=>partOrder(left)-partOrder(right)||left.localeCompare(right));
  const xmlParts=new Map();
  const segments=[];
  let text='';
  for(const name of parts){
    let xml;
    try{xml=decoder.decode(files.get(name));}
    catch{throw Error(`Texto inválido em ${name}.`);}
    xmlParts.set(name,xml);
    TOKEN_REGEX.lastIndex=0;
    let match;
    while((match=TOKEN_REGEX.exec(xml))!==null){
      if(match[2]!==undefined){
        const raw=match[2];
        const contentStart=match.index+match[0].indexOf('>')+1;
        const decoded=decodeXml(raw);
        const globalStart=text.length;
        text+=decoded;
        segments.push({part:name,contentStart,contentEnd:contentStart+raw.length,raw,decoded,globalStart,globalEnd:text.length});
      }else{
        text+='\n';
      }
    }
    text+='\n';
  }
  if(!text.trim())throw Error('Não foi encontrado texto editável no DOCX.');
  return {text,files,xmlParts,segments,parts,warnings:packageWarnings(files,xmlParts)};
}

function redactSegment(segment,findings){
  let result='';
  let cursor=0;
  let changed=false;
  for(const finding of findings){
    const localStart=Math.max(0,finding.start-segment.globalStart);
    const localEnd=Math.min(segment.decoded.length,finding.end-segment.globalStart);
    if(localStart>=localEnd)continue;
    if(finding.start>=segment.globalStart){
      result+=segment.decoded.slice(cursor,localStart)+`[${finding.category.toLocaleUpperCase('pt-BR')}]`;
      changed=true;
    }else{
      result+=segment.decoded.slice(cursor,localStart);
      changed=true;
    }
    cursor=localEnd;
  }
  result+=segment.decoded.slice(cursor);
  return changed?result:null;
}

function applyFindings(document,findings){
  const accepted=findings.filter(item=>item.accepted).sort((left,right)=>left.start-right.start||left.end-right.end);
  const byPart=new Map();
  for(const segment of document.segments){
    if(!byPart.has(segment.part))byPart.set(segment.part,[]);
    byPart.get(segment.part).push(segment);
  }
  const output=new Map(document.files);
  for(const [part,partSegments] of byPart){
    const original=document.xmlParts.get(part);
    if(original==null)continue;
    const replacements=new Map();
    for(const segment of partSegments){
      const redacted=redactSegment(segment,accepted);
      if(redacted!==null)replacements.set(segment,escapeXml(redacted));
    }
    if(!replacements.size)continue;
    let xml='';
    let cursor=0;
    for(const segment of partSegments){
      xml+=original.slice(cursor,segment.contentStart);
      xml+=replacements.has(segment)?replacements.get(segment):original.slice(segment.contentStart,segment.contentEnd);
      cursor=segment.contentEnd;
    }
    xml+=original.slice(cursor);
    output.set(part,encoder.encode(xml));
  }
  sanitizeMetadata(output);
  return output;
}

function writeDocx(document,findings){
  const list=findings||[];
  for(const item of list){
    if(!item.accepted)continue;
    if(!Number.isInteger(item.start)||!Number.isInteger(item.end)||item.start<0||item.end>document.text.length||item.start>=item.end){
      throw Error('Ocorrência inválida para este documento. Recarregue o arquivo e revise as identificações.');
    }
  }
  const files=applyFindings(document,list);
  return writeZip(files);
}

window.AnonimizaDocx={readDocx,writeDocx};
})();
