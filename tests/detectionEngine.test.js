const {detect,renderText,validateCpf,normalizeFindings}=window.AnonimizaDetection;
const {readZip,writeZip}=window.AnonimizaZip;
const {readDocx,writeDocx}=window.AnonimizaDocx;
const {readPdf,writePdf}=window.AnonimizaPdf;
const results=[];
const decode=new TextDecoder();
const enc=new TextEncoder();
function assert(condition,message){if(!condition)throw Error(message);}
function check(name,run){try{run();results.push({name,ok:true});}catch(error){results.push({name,ok:false,error:error.message});}}
function setU32(bytes,offset,value){
  bytes[offset]=value&255;
  bytes[offset+1]=(value>>>8)&255;
  bytes[offset+2]=(value>>>16)&255;
  bytes[offset+3]=(value>>>24)&255;
}
function findSignature(bytes,signature){
  for(let i=0;i<=bytes.length-4;i++){
    if(bytes[i]===signature[0]&&bytes[i+1]===signature[1]&&bytes[i+2]===signature[2]&&bytes[i+3]===signature[3])return i;
  }
  return -1;
}

check('valida CPF correto e rejeita dígitos verificadores inválidos',()=>{
  assert(validateCpf('529.982.247-25'),'CPF válido não aceito');
  assert(!validateCpf('111.111.111-11'),'CPF repetido aceito');
  assert(!validateCpf('529.982.247-24'),'CPF inválido aceito');
});
check('detecta CPF e CNPJ válidos',()=>{
  const found=detect('CPF: 529.982.247-25; CNPJ: 11.222.333/0001-81');
  assert(found.some(x=>x.category==='CPF'),'CPF não detectado');
  assert(found.some(x=>x.category==='CNPJ'),'CNPJ não detectado');
});
check('detecta e-mail, telefone, CEP, RG e nome contextual',()=>{
  const found=detect('Nome: Maria Oliveira\nRG: 12.345.678-X\nE-mail maria@example.com\nTelefone (11) 98765-4321\nCEP 01310-100');
  for(const category of ['Nome','RG','E-mail','Telefone','CEP'])assert(found.some(x=>x.category===category),`${category} não detectado`);
});
check('não captura a linha seguinte como parte do nome',()=>{
  const found=detect('Nome: Maria Oliveira\nRG: 12.345.678-X');
  const name=found.find(x=>x.category==='Nome');
  assert(name&&name.text==='Maria Oliveira',`Nome capturado incorretamente: ${name&&name.text}`);
});
check('detecta nome com conectores',()=>{
  const found=detect('Nome: Maria de Oliveira dos Santos');
  const name=found.find(x=>x.category==='Nome');
  assert(name&&name.text==='Maria de Oliveira dos Santos',`Nome com conectores capturado incorretamente: ${name&&name.text}`);
});
check('detecta data de nascimento apenas no contexto da mesma frase',()=>{
  const found=detect('Data de nascimento: 01/02/1990. Enviado em 03/04/2024.');
  assert(found.some(x=>x.category==='Data de nascimento'&&x.text==='01/02/1990'),'Data de nascimento não detectada');
  assert(!found.some(x=>x.text==='03/04/2024'),'Data sem contexto de nascimento foi detectada');
});
check('detecta informação sensível contextual',()=>{
  const found=detect('O paciente tem diagnóstico de diabetes tipo 2.');
  assert(found.some(x=>x.category==='Dado de saúde'&&x.type==='sensivel'),'Dado de saúde não detectado');
});
check('anonimiza todas as ocorrências e preserva o restante',()=>{
  const text='Contato maria@example.com ou maria@example.com';
  assert(renderText(text,detect(text))==='Contato [E-MAIL] ou [E-MAIL]','Substituição incorreta');
});
check('prioriza ocorrências manuais em sobreposições',()=>{
  const normalized=normalizeFindings([
    {id:'a',text:'Maria',category:'Nome',type:'pessoal',start:0,end:5,accepted:true,manual:false},
    {id:'b',text:'Maria',category:'Nome',type:'pessoal',start:0,end:5,accepted:true,manual:true}
  ]);
  assert(normalized.length===1&&normalized[0].manual===true,'Ocorrência manual não teve prioridade');
});

async function processorChecks(){
  try{
    const enc=new TextEncoder();
    const docXml='<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Contato maria@example.com</w:t></w:r></w:p><w:p><w:r><w:t>Telefone (11) 98765-4321</w:t></w:r></w:p></w:body></w:document>';
    const headerXml='<?xml version="1.0"?><w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:r><w:t>Nome: Maria Oliveira</w:t></w:r></w:p></w:hdr>';
    const commentsXml='<?xml version="1.0"?><w:comments xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:comment w:id="0" w:author="João Autor" w:initials="JA"><w:p><w:r><w:t>Anexar contato maria@example.com</w:t></w:r></w:p></w:comment></w:comments>';
    const types='<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/comments.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>';
    const rels='<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>';
    const input=writeZip(new Map([
      ['[Content_Types].xml',enc.encode(types)],
      ['_rels/.rels',enc.encode(rels)],
      ['word/document.xml',enc.encode(docXml)],
      ['word/header1.xml',enc.encode(headerXml)],
      ['word/comments.xml',enc.encode(commentsXml)],
      ['word/media/image1.png',new Uint8Array([1,2,3])],
      ['docProps/core.xml',enc.encode('original metadata')]
    ]));
    const parsed=await readDocx(new Uint8Array(await input.arrayBuffer()));
    const findings=detect(parsed.text);
    const output=writeDocx(parsed,findings);
    const outBytes=new Uint8Array(await output.arrayBuffer());
    const outFiles=await readZip(outBytes);
    const outDoc=await readDocx(outBytes);
    const core=new TextDecoder().decode(outFiles.get('docProps/core.xml'));
    const comments=new TextDecoder().decode(outFiles.get('word/comments.xml'));
    assert(outDoc.text.includes('[E-MAIL]'),'DOCX anonimizado não contém a substituição');
    assert(outDoc.text.includes('[NOME]'),'Cabeçalho do DOCX não foi anonimizado');
    assert(!outDoc.text.includes('maria@example.com'),'DOCX de saída contém o e-mail original');
    assert(!outDoc.text.includes('Maria Oliveira'),'DOCX de saída contém o nome original');
    assert(outFiles.has('word/media/image1.png'),'DOCX perdeu a imagem');
    assert(outFiles.has('word/header1.xml'),'DOCX perdeu o cabeçalho');
    assert(comments.includes('[E-MAIL]')&&!comments.includes('maria@example.com'),'Comentário do DOCX não foi anonimizado');
    assert(!comments.includes('João Autor')&&!comments.includes('w:initials="JA"'),'Autoria do comentário não foi removida');
    assert(!core.includes('original metadata'),'DOCX reteve metadados originais');
    results.push({name:'edita DOCX no lugar e preserva imagem, cabeçalho, comentários e estrutura',ok:true});
  }catch(error){
    results.push({name:'edita DOCX no lugar e preserva imagem, cabeçalho, comentários e estrutura',ok:false,error:error.message});
  }
  try{
    const source='Contato: teste@example.com';
    const pdf=writePdf(renderText(source,detect(source)));
    const parsed=await readPdf(new Uint8Array(await pdf.arrayBuffer()));
    assert(parsed.text.includes('[E-MAIL]'),'PDF gerado não contém substituição');
    assert(!parsed.text.includes('teste@example.com'),'PDF gerado reteve o e-mail original');
    results.push({name:'gera PDF textual novo sem o dado substituído',ok:true});
  }catch(error){
    results.push({name:'gera PDF textual novo sem o dado substituído',ok:false,error:error.message});
  }
  try{
    const source='Contato: teste@example.com obrigado';
    const generated=writePdf(source);
    const parsed=await readPdf(new Uint8Array(await generated.arrayBuffer()));
    const findings=detect(parsed.text);
    const redacted=writePdf(parsed,findings);
    const output=await readPdf(new Uint8Array(await redacted.arrayBuffer()));
    assert(redacted.preserved===true,'PDF compatível não foi editado no lugar');
    assert(!output.text.includes('teste@example.com'),'PDF editado no lugar reteve o e-mail original');
    assert(output.text.includes('Contato'),'PDF editado no lugar perdeu o texto ao redor');
    results.push({name:'edita PDF no lugar e preserva o texto ao redor',ok:true});
  }catch(error){
    results.push({name:'edita PDF no lugar e preserva o texto ao redor',ok:false,error:error.message});
  }
  try{
    const source='Contato: teste@example.com\nOutra linha';
    const generated=writePdf(source);
    const parsed=await readPdf(new Uint8Array(await generated.arrayBuffer()));
    const gap=parsed.text.indexOf('\n');
    assert(gap>=0,'PDF de teste não contém quebra de linha');
    const findings=detect(parsed.text).concat([{
      id:'unmapped',
      text:'\n',
      category:'Identificador',
      type:'pessoal',
      start:gap,
      end:gap+1,
      accepted:true,
      manual:true
    }]);
    const redacted=writePdf(parsed,findings);
    const output=await readPdf(new Uint8Array(await redacted.arrayBuffer()));
    assert(redacted.preserved===false,'PDF com trecho não mapeado não foi reconstruído');
    assert(!output.text.includes('teste@example.com'),'PDF de fallback reteve o e-mail original');
    assert(output.text.includes('Outra linha'),'PDF de fallback perdeu o restante do texto');
    results.push({name:'reconstrói o PDF quando um trecho aceito não pode ser mapeado',ok:true});
  }catch(error){
    results.push({name:'reconstrói o PDF quando um trecho aceito não pode ser mapeado',ok:false,error:error.message});
  }
  try{
    const base=new Uint8Array(await writePdf('Contato: teste@example.com').arrayBuffer());
    const xmp='<x:xmpmeta><dc:creator>Maria XMP</dc:creator></x:xmpmeta>';
    const extra=`\n2 0 obj\n<< /Type /Metadata /Subtype /XML /Length ${xmp.length} >>\nstream\n${xmp}\nendstream\nendobj\n`;
    const extraBytes=new TextEncoder().encode(extra);
    const combined=new Uint8Array(base.length+extraBytes.length);
    combined.set(base);
    combined.set(extraBytes,base.length);
    const parsed=await readPdf(combined);
    const redacted=writePdf(parsed,detect(parsed.text));
    const redactedRaw=new TextDecoder('windows-1252').decode(new Uint8Array(await redacted.arrayBuffer()));
    assert(redacted.preserved===true,'PDF com metadados XMP não foi editado no lugar');
    assert(!redactedRaw.includes('Maria XMP'),'PDF editado no lugar reteve o XMP');
    const untouched=writePdf(parsed,[]);
    const untouchedRaw=new TextDecoder('windows-1252').decode(new Uint8Array(await untouched.arrayBuffer()));
    assert(!untouchedRaw.includes('Maria XMP'),'PDF sem achados reteve o XMP');
    results.push({name:'remove metadados XMP do PDF sem perder o layout',ok:true});
  }catch(error){
    results.push({name:'remove metadados XMP do PDF sem perder o layout',ok:false,error:error.message});
  }
  try{
    const docXml='<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:delText>Excluído: maria@example.com</w:delText></w:r></w:p><w:p><w:r><w:instrText>HYPERLINK "mailto:joao@example.com"</w:instrText></w:r></w:p><w:p><w:r><w:t>Visível</w:t></w:r></w:p><w:object><o:OLEObject r:id="rId9"/></w:object></w:body></w:document>';
    const docRels='<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId9" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/oleObject" Target="embeddings/oleObject1.bin"/></Relationships>';
    const input=writeZip(new Map([
      ['word/document.xml',enc.encode(docXml)],
      ['word/_rels/document.xml.rels',enc.encode(docRels)],
      ['word/embeddings/oleObject1.bin',new Uint8Array([9,9,9])]
    ]));
    const parsed=await readDocx(new Uint8Array(await input.arrayBuffer()));
    assert(parsed.text.includes('maria@example.com')&&parsed.text.includes('joao@example.com'),'Texto excluído ou instrução de campo não foi extraído');
    assert(parsed.warnings.some(warning=>/incorporad/i.test(warning)),'Aviso sobre objeto incorporado não foi gerado');
    const output=writeDocx(parsed,detect(parsed.text));
    const outFiles=await readZip(new Uint8Array(await output.arrayBuffer()));
    const outDoc=await readDocx(new Uint8Array(await output.arrayBuffer()));
    const outRels=decode.decode(outFiles.get('word/_rels/document.xml.rels'));
    const outXml=decode.decode(outFiles.get('word/document.xml'));
    assert(![...outFiles.keys()].some(name=>/^word\/embeddings\//.test(name)),'Objeto incorporado não foi removido');
    assert(!outRels.includes('embeddings/'),'Relacionamento do objeto incorporado não foi removido');
    assert(!outXml.includes('<w:object'),'Elemento do objeto incorporado não foi removido');
    assert(!outDoc.text.includes('maria@example.com')&&!outDoc.text.includes('joao@example.com'),'Texto excluído ou instrução de campo reteve o e-mail');
    results.push({name:'edita texto excluído/instruções de campo e remove objetos incorporados do DOCX',ok:true});
  }catch(error){
    results.push({name:'edita texto excluído/instruções de campo e remove objetos incorporados do DOCX',ok:false,error:error.message});
  }
  try{
    const input=writeZip(new Map([['word/document.xml',enc.encode('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body/></w:document>')]]));
    const bytes=new Uint8Array(await input.arrayBuffer());
    const central=findSignature(bytes,[0x50,0x4b,0x01,0x02]);
    assert(central>=0,'Entrada ZIP de teste não encontrada');
    setU32(bytes,central+24,0x7fffffff);
    let message='';
    try{await readZip(bytes);}catch(error){message=error.message;}
    assert(/limite|64 MB/i.test(message),`ZIP acima do limite não foi rejeitado: ${message}`);
    results.push({name:'rejeita DOCX cujo tamanho declarado excede o limite expandido',ok:true});
  }catch(error){
    results.push({name:'rejeita DOCX cujo tamanho declarado excede o limite expandido',ok:false,error:error.message});
  }
  try{
    const payload=new Uint8Array(64*1024*1024+1);
    const packed=window.AnonimizaInflate.rawSync(payload,6);
    const name=enc.encode('word/document.xml');
    const local=new Uint8Array(30+name.length);
    const localView=new DataView(local.buffer);
    localView.setUint32(0,0x04034b50,true);
    localView.setUint16(4,20,true);
    localView.setUint16(8,8,true);
    localView.setUint32(18,packed.length,true);
    localView.setUint32(22,1,true);
    localView.setUint16(26,name.length,true);
    local.set(name,30);
    const central=new Uint8Array(46+name.length);
    const centralView=new DataView(central.buffer);
    centralView.setUint32(0,0x02014b50,true);
    centralView.setUint16(4,20,true);
    centralView.setUint16(6,20,true);
    centralView.setUint16(10,8,true);
    centralView.setUint32(20,packed.length,true);
    centralView.setUint32(24,1,true);
    centralView.setUint16(28,name.length,true);
    central.set(name,46);
    const end=new Uint8Array(22);
    const endView=new DataView(end.buffer);
    endView.setUint32(0,0x06054b50,true);
    endView.setUint16(8,1,true);
    endView.setUint16(10,1,true);
    endView.setUint32(12,central.length,true);
    endView.setUint32(16,local.length+packed.length,true);
    const bytes=new Uint8Array(local.length+packed.length+central.length+end.length);
    let at=0;
    for(const part of [local,packed,central,end]){bytes.set(part,at);at+=part.length;}
    let message='';
    try{await readZip(bytes);}catch(error){message=error.message;}
    assert(/limite/i.test(message),`ZIP com expansão real acima do limite não foi rejeitado: ${message}`);
    results.push({name:'rejeita DOCX cuja expansão real excede o limite mesmo com cabeçalhos incorretos',ok:true});
  }catch(error){
    results.push({name:'rejeita DOCX cuja expansão real excede o limite mesmo com cabeçalhos incorretos',ok:false,error:error.message});
  }
  try{
    const base=new Uint8Array(await writePdf('Contato: teste@example.com').arrayBuffer());
    const extra=enc.encode('\n7 0 obj\n<< /Type /Annots /Annots [8 0 R] /Contents (Anotacao Maria) >>\nendobj\n');
    const combined=new Uint8Array(base.length+extra.length);
    combined.set(base);
    combined.set(extra,base.length);
    const parsed=await readPdf(combined);
    assert(parsed.forceText===true,'PDF com anotação não foi marcado para reconstrução');
    assert(parsed.warnings.some(warning=>/anota/i.test(warning)),'Aviso sobre anotação não foi gerado');
    const redacted=writePdf(parsed,detect(parsed.text));
    const raw=decode.decode(new Uint8Array(await redacted.arrayBuffer()));
    assert(redacted.preserved===false,'PDF com anotação foi mantido no lugar');
    assert(!raw.includes('Anotacao Maria'),'PDF reconstruído reteve o conteúdo da anotação');
    results.push({name:'reconstrói PDF com anotações em vez de preservar conteúdo não tratado',ok:true});
  }catch(error){
    results.push({name:'reconstrói PDF com anotações em vez de preservar conteúdo não tratado',ok:false,error:error.message});
  }
  try{
    const base=new Uint8Array(await writePdf('Contato: teste@example.com').arrayBuffer());
    const extra=enc.encode('\n7 0 obj\n<< /Type /XObject /Subtype /Image /Width 1 /Height 1 >>\nendobj\n');
    const combined=new Uint8Array(base.length+extra.length);
    combined.set(base);
    combined.set(extra,base.length);
    const parsed=await readPdf(combined);
    assert(parsed.forceText===false,'PDF só com imagem não deveria forçar reconstrução');
    assert(parsed.warnings.some(warning=>/imag/i.test(warning)),`Aviso sobre imagens do PDF não foi gerado: ${parsed.warnings.join(' | ')}`);
    const redacted=writePdf(parsed,detect(parsed.text));
    assert(redacted.preserved===true,'PDF com imagem perdeu a edição no lugar');
    results.push({name:'avisa que imagens do PDF não são verificadas',ok:true});
  }catch(error){
    results.push({name:'avisa que imagens do PDF não são verificadas',ok:false,error:error.message});
  }
  try{
    const base=new Uint8Array(await writePdf('Contato: teste@example.com').arrayBuffer());
    const extra=enc.encode('\n/Encrypt 9 0 R\n');
    const combined=new Uint8Array(base.length+extra.length);
    combined.set(base);
    combined.set(extra,base.length);
    let message='';
    try{await readPdf(combined);}catch(error){message=error.message;}
    assert(/criptografado/i.test(message),`PDF criptografado não foi rejeitado: ${message}`);
    results.push({name:'rejeita PDF criptografado',ok:true});
  }catch(error){
    results.push({name:'rejeita PDF criptografado',ok:false,error:error.message});
  }
  try{
    const empty=new Uint8Array(await writePdf('').arrayBuffer());
    let message='';
    try{await readPdf(empty);}catch(error){message=error.message;}
    assert(/texto selecion/i.test(message),`PDF sem texto não foi rejeitado: ${message}`);
    results.push({name:'rejeita PDF sem texto selecionável',ok:true});
  }catch(error){
    results.push({name:'rejeita PDF sem texto selecionável',ok:false,error:error.message});
  }
  try{
    const payload=new Uint8Array(64*1024*1024+1);
    const compressed=window.AnonimizaInflate.zlibSync(payload,9);
    const base=new Uint8Array(await writePdf('Contato: teste@example.com').arrayBuffer());
    const head=enc.encode(`\n8 0 obj\n<< /Length ${compressed.length} /Filter /FlateDecode >>\nstream\n`);
    const tail=enc.encode('\nendstream\nendobj\n');
    const combined=new Uint8Array(base.length+head.length+compressed.length+tail.length);
    combined.set(base);
    combined.set(head,base.length);
    combined.set(compressed,base.length+head.length);
    combined.set(tail,base.length+head.length+compressed.length);
    let message='';
    try{await readPdf(combined);}catch(error){message=error.message;}
    assert(/limite/i.test(message),`PDF acima do limite expandido não foi rejeitado: ${message}`);
    results.push({name:'rejeita PDF cujo conteúdo descompactado excede o limite',ok:true});
  }catch(error){
    results.push({name:'rejeita PDF cujo conteúdo descompactado excede o limite',ok:false,error:error.message});
  }
  const list=document.querySelector('#results');
  for(const item of results){
    const li=document.createElement('li');
    li.textContent=`${item.ok?'PASSOU':'FALHOU'} — ${item.name}${item.error?`: ${item.error}`:''}`;
    li.style.color=item.ok?'green':'red';
    list.append(li);
  }
  const passed=results.filter(x=>x.ok).length;
  document.querySelector('#status').textContent=`${passed}/${results.length} testes passaram.`;
  if(passed!==results.length)document.title='FALHA — '+document.title;
}
processorChecks();
