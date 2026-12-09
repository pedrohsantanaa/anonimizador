(()=>{
const {readZip,writeZip}=window.AnonimizaZip;
const {renderText}=window.AnonimizaDetection;
const decoder=new TextDecoder('utf-8',{fatal:true});
const NS='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
async function readDocx(bytes){
 const files=await readZip(bytes);const docs=[...files.keys()].filter(n=>/^word\/(?:document|header\d+|footer\d+)\.xml$/.test(n));
 if(!docs.includes('word/document.xml'))throw Error('Este arquivo não contém um documento DOCX válido.');
 const paragraphs=[];
 for(const name of docs){const parsed=new DOMParser().parseFromString(decoder.decode(files.get(name)),'application/xml');if(parsed.querySelector('parsererror'))throw Error(`XML inválido em ${name}.`);
  for(const p of parsed.getElementsByTagNameNS(NS,'p')){const text=[...p.getElementsByTagNameNS(NS,'t')].map(node=>node.textContent).join('');if(text)paragraphs.push(text);}
 }
 let text='';const ranges=[];for(const paragraph of paragraphs){const start=text.length;text+=paragraph+'\n';ranges.push({text:paragraph,start,end:start+paragraph.length});}
 if(!text.trim())throw Error('Não foi encontrado texto editável no DOCX.');
 return {text,paragraphs,ranges};
}
const xmlEscape=value=>value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function writeDocx(document,findings){
 const paragraphs=document.ranges.map(range=>{
  const local=findings.filter(f=>f.end>range.start&&f.start<range.end).map(f=>({...f,start:Math.max(0,f.start-range.start),end:Math.min(range.text.length,f.end-range.start)}));
  return renderText(range.text,local);
 });
 const body=paragraphs.map(text=>`<w:p><w:r><w:t xml:space="preserve">${xmlEscape(text)}</w:t></w:r></w:p>`).join('');
 const documentXml=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`;
 const contentTypes=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;
 const rels=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
 const enc=new TextEncoder();return writeZip(new Map([['[Content_Types].xml',enc.encode(contentTypes)],['_rels/.rels',enc.encode(rels)],['word/document.xml',enc.encode(documentXml)]]));
}
window.AnonimizaDocx={readDocx,writeDocx};
})();
