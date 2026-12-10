const {detect,renderText,validateCpf,normalizeFindings}=window.AnonimizaDetection;
const {readZip,writeZip}=window.AnonimizaZip;
const {readDocx,writeDocx}=window.AnonimizaDocx;
const {readPdf,writePdf}=window.AnonimizaPdf;
const results=[];
function assert(condition,message){if(!condition)throw Error(message);}
function check(name,run){try{run();results.push({name,ok:true});}catch(error){results.push({name,ok:false,error:error.message});}}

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
