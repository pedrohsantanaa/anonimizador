(()=>{
'use strict';
const compat=window.AnonimizaCompat||{};
const makeId=compat.makeId||(()=>`${Date.now()}-${Math.random().toString(16).slice(2)}`);
const replaceChildren=compat.replaceChildren||((node,...children)=>{
  if(!node)return;
  while(node.firstChild)node.removeChild(node.firstChild);
  for(const child of children){
    if(child)node.appendChild(child instanceof Node?child:document.createTextNode(String(child)));
  }
});
const {detect,renderText,renderParts,isSensitive,normalizeFindings,stats}=window.AnonimizaDetection;
const {readDocx,writeDocx}=window.AnonimizaDocx;
const {readPdf,writePdf}=window.AnonimizaPdf;

const MAX_SIZE=20*1024*1024;
const MIME_TYPES={
  txt:['text/plain','application/octet-stream',''],
  pdf:['application/pdf','application/x-pdf','application/octet-stream',''],
  docx:[
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/zip',
    'application/x-zip-compressed',
    'application/octet-stream',
    ''
  ]
};
const input=document.querySelector('#file-input');
const dropzone=document.querySelector('#dropzone');
const message=document.querySelector('#file-message');
const empty=document.querySelector('#empty-state');
const panel=document.querySelector('#review-panel');
const findingsNode=document.querySelector('#findings');
const preview=document.querySelector('#preview');
const processSteps=document.querySelector('#process-steps');
const categoryFilters=document.querySelector('#category-filters');
const riskNotes=document.querySelector('#risk-notes');
const cancelButton=document.querySelector('#cancel-button');
const downloadButton=document.querySelector('#download-button');
const toggleAll=document.querySelector('#toggle-all');
const manualForm=document.querySelector('#manual-form');
const manualText=document.querySelector('#manual-text');
const manualCategory=document.querySelector('#manual-category');
const personalCount=document.querySelector('#personal-count');
const sensitiveCount=document.querySelector('#sensitive-count');
const categoryCount=document.querySelector('#category-count');
const findingNodes=new Map();
const categoryNodes=new Map();

let sourceText='';
let sourceName='';
let sourceFormat='';
let findings=[];
let currentUrl=null;
let docxDocument=null;
let pdfDocument=null;
let loading=false;
let loadTicket=0;
let findingsScroll=0;
let stepTimer=null;
let showTimer=null;

function setMessage(text,kind){
  message.textContent=text||'';
  message.classList.toggle('error',kind==='error');
  message.classList.toggle('ok',kind==='ok');
}
function renderRisks(list){
  const items=(list||[]).filter(Boolean);
  const fragment=document.createDocumentFragment();
  for(const text of items){
    const item=document.createElement('li');
    item.textContent=text;
    fragment.append(item);
  }
  replaceChildren(riskNotes,fragment);
  riskNotes.hidden=!items.length;
}
function tick(){
  return new Promise(resolve=>setTimeout(resolve,0));
}
function baseName(name){
  return name.replace(/\.[^.]+$/,'').replace(/[\\/:*?"<>|]/g, '_');
}
function resetSteps(){
  for(const item of processSteps.children)item.classList.remove('active','done');
  processSteps.hidden=true;
}
function setStep(index){
  const items=[...processSteps.children];
  items.forEach((item,position)=>{
    item.classList.toggle('done',position<index);
    item.classList.toggle('active',position===index);
  });
}
function finishSteps(){
  setStep(processSteps.children.length);
  if(stepTimer)clearTimeout(stepTimer);
  stepTimer=setTimeout(()=>{
    if(!loading)processSteps.hidden=true;
  },900);
}
function syncFilters(){
  for(const [category,button] of categoryNodes){
    const items=findings.filter(item=>item.category===category);
    const all=items.length>0&&items.every(item=>item.accepted);
    const some=items.some(item=>item.accepted);
    button.classList.toggle('active',all);
    button.classList.toggle('partial',some&&!all);
    button.setAttribute('aria-pressed',all?'true':some?'mixed':'false');
  }
}
function renderPreview(){
  const scroll=preview.scrollTop;
  const fragment=document.createDocumentFragment();
  for(const part of renderParts(sourceText,findings)){
    if(typeof part==='string'){
      fragment.append(document.createTextNode(part));
    }else{
      const marker=document.createElement('span');
      marker.className='redacted';
      marker.textContent=part.label;
      fragment.append(marker);
    }
  }
  replaceChildren(preview,fragment);
  preview.scrollTop=scroll;
}
function updateSummary(){
  const accepted=findings.filter(item=>item.accepted);
  const summary=stats(accepted);
  personalCount.textContent=summary.personal;
  sensitiveCount.textContent=summary.sensitive;
  categoryCount.textContent=summary.categories;
  renderPreview();
  toggleAll.textContent=findings.length&&findings.every(item=>item.accepted)?'Desmarcar todas':'Selecionar todas';
  toggleAll.disabled=!findings.length;
  syncFilters();
}
function renderFindings(){
  const fragment=document.createDocumentFragment();
  findingNodes.clear();
  if(!findings.length){
    const item=document.createElement('li');
    item.className='finding-empty';
    item.textContent='Nenhuma ocorrência identificada. Você pode adicionar um trecho manualmente.';
    fragment.append(item);
  }
  for(const finding of findings){
    const item=document.createElement('li');
    item.className='finding';
    const check=document.createElement('input');
    check.type='checkbox';
    check.checked=finding.accepted;
    check.setAttribute('aria-label',`Anonimizar ${finding.category}: ${finding.text}`);
    check.addEventListener('change',()=>{
      finding.accepted=check.checked;
      updateSummary();
    });
    const text=document.createElement('span');
    text.className='finding-text';
    const value=document.createElement('span');
    value.className='finding-value';
    value.textContent=finding.text;
    const meta=document.createElement('span');
    meta.className='finding-meta';
    meta.textContent=`${finding.category}${finding.manual?' · adicionado manualmente':''}`;
    text.append(value,meta);
    const badge=document.createElement('span');
    badge.className=`badge${isSensitive(finding)?' sensitive':''}`;
    badge.textContent=isSensitive(finding)?'Sensível':'Pessoal';
    item.append(check,text,badge);
    findingNodes.set(finding.id,check);
    fragment.append(item);
  }
  replaceChildren(findingsNode,fragment);
  findingsNode.scrollTop=findingsScroll;
}
function renderFilters(){
  const categories=[...new Set(findings.map(item=>item.category))]
    .sort((left,right)=>left.localeCompare(right,'pt-BR'));
  categoryNodes.clear();
  const fragment=document.createDocumentFragment();
  for(const category of categories){
    const button=document.createElement('button');
    button.type='button';
    button.className='filter-chip';
    button.setAttribute('aria-pressed','false');
    const label=document.createElement('span');
    label.textContent=category;
    const count=document.createElement('span');
    count.className='filter-count';
    const items=findings.filter(item=>item.category===category);
    count.textContent=items.length;
    button.append(label,count);
    button.addEventListener('click',()=>{
      const current=findings.filter(item=>item.category===category);
      const next=!current.every(item=>item.accepted);
      current.forEach(item=>{
        item.accepted=next;
        const check=findingNodes.get(item.id);
        if(check)check.checked=next;
      });
      updateSummary();
    });
    categoryNodes.set(category,button);
    fragment.append(button);
  }
  replaceChildren(categoryFilters,fragment);
  categoryFilters.hidden=!categories.length;
}
function showDocument(){
  panel.hidden=false;
  empty.hidden=true;
  downloadButton.disabled=false;
  const label=sourceFormat==='docx'?'Baixar DOCX anonimizado':sourceFormat==='pdf'?'Baixar PDF anonimizado':'Baixar TXT anonimizado';
  const arrow=document.createElement('span');
  arrow.setAttribute('aria-hidden','true');
  arrow.textContent='↓';
  replaceChildren(downloadButton,document.createTextNode(`${label} `),arrow);
}
function clearAll(){
  if(stepTimer)clearTimeout(stepTimer);
  if(showTimer)clearTimeout(showTimer);
  stepTimer=null;
  showTimer=null;
  sourceText='';
  sourceName='';
  sourceFormat='';
  findings=[];
  docxDocument=null;
  pdfDocument=null;
  findingsScroll=0;
  findingNodes.clear();
  categoryNodes.clear();
  input.value='';
  input.disabled=false;
  if(currentUrl){
    URL.revokeObjectURL(currentUrl);
    currentUrl=null;
  }
  preview.textContent='';
  replaceChildren(findingsNode);
  replaceChildren(categoryFilters);
  categoryFilters.hidden=true;
  personalCount.textContent='0';
  sensitiveCount.textContent='0';
  categoryCount.textContent='0';
  panel.hidden=true;
  empty.hidden=false;
  processSteps.hidden=true;
  resetSteps();
  dropzone.classList.remove('loading','dragging');
  cancelButton.hidden=true;
  renderRisks([]);
  downloadButton.disabled=false;
  setMessage('');
}
function verifyFile(ext,bytes){
  if(ext==='txt')return !bytes.includes(0);
  if(ext==='pdf')return String.fromCharCode(...bytes.subarray(0,5))==='%PDF-';
  if(ext==='docx')return bytes[0]===0x50&&bytes[1]===0x4b;
  return false;
}
function cancelLoad(){
  if(!loading)return;
  loadTicket++;
  loading=false;
  input.disabled=false;
  dropzone.classList.remove('loading','dragging');
  processSteps.hidden=true;
  resetSteps();
  cancelButton.hidden=true;
  setMessage('Processamento cancelado.','');
}
async function loadFile(file){
  if(loading)return;
  const ticket=++loadTicket;
  clearAll();
  if(!file)return;
  if(file.size>MAX_SIZE){
    setMessage('Arquivo acima do limite de 20 MB.','error');
    return;
  }
  const ext=file.name.includes('.')?file.name.split('.').pop().toLowerCase():'';
  if(!MIME_TYPES[ext]){
    setMessage('Formato não suportado. Selecione um arquivo TXT, DOCX ou PDF.','error');
    return;
  }
  const mime=(file.type||'').split(';')[0].trim().toLowerCase();
  if(mime&&!MIME_TYPES[ext].includes(mime)){
    setMessage('Extensão e tipo MIME não correspondem a TXT, PDF ou DOCX.','error');
    return;
  }
  loading=true;
  input.disabled=true;
  dropzone.classList.add('loading');
  cancelButton.hidden=false;
  processSteps.hidden=false;
  setStep(0);
  try{
    const bytes=new Uint8Array(await file.arrayBuffer());
    if(ticket!==loadTicket)return;
    setStep(1);
    await tick();
    if(!verifyFile(ext,bytes))throw Error('A assinatura do arquivo não corresponde à extensão informada.');
    if(ext==='txt'){
      try{
        sourceText=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
      }catch{
        throw Error('O arquivo TXT não está em UTF-8 válido.');
      }
    }else if(ext==='pdf'){
      const parsed=await readPdf(bytes,{isCancelled:()=>ticket!==loadTicket});
      if(ticket!==loadTicket)throw Error('Processamento cancelado.');
      pdfDocument=parsed;
      sourceText=parsed.text;
    }else{
      const parsed=await readDocx(bytes);
      if(ticket!==loadTicket)throw Error('Processamento cancelado.');
      docxDocument=parsed;
      sourceText=parsed.text;
    }
    setStep(2);
    await tick();
    if(ticket!==loadTicket)return;
    findings=detect(sourceText);
    setStep(3);
    await tick();
    setStep(4);
    await tick();
    setStep(5);
    await tick();
    if(ticket!==loadTicket)return;
    sourceName=file.name;
    sourceFormat=ext;
    findingsScroll=0;
    showDocument();
    renderFindings();
    renderFilters();
    updateSummary();
    finishSteps();
    const warnings=[
      ...(ext==='pdf'&&pdfDocument?pdfDocument.warnings||[]:[]),
      ...(ext==='docx'&&docxDocument?docxDocument.warnings||[]:[])
    ];
    renderRisks(warnings);
    setMessage(`${file.name} · ${(file.size/1024).toFixed(1)} KB · ${findings.length} ocorrência(s) para revisar.`,'ok');
  }catch(error){
    if(ticket!==loadTicket)return;
    clearAll();
    setMessage(error?.message||'Não foi possível processar este documento.','error');
  }finally{
    if(ticket===loadTicket){
      loading=false;
      input.disabled=false;
      dropzone.classList.remove('loading');
      cancelButton.hidden=true;
      setStep(processSteps.hidden?0:processSteps.children.length);
    }
  }
}
input.addEventListener('change',()=>loadFile(input.files?.[0]));
cancelButton.addEventListener('click',cancelLoad);
for(const name of ['dragover','drop']){
  document.addEventListener(name,event=>{
    if(!dropzone.contains(event.target))event.preventDefault();
  });
}
for(const name of ['dragenter','dragover']){
  dropzone.addEventListener(name,event=>{
    event.preventDefault();
    if(!loading)dropzone.classList.add('dragging');
  });
}
for(const name of ['dragleave','drop']){
  dropzone.addEventListener(name,event=>{
    event.preventDefault();
    dropzone.classList.remove('dragging');
  });
}
dropzone.addEventListener('drop',event=>{
  if(loading)return;
  loadFile(event.dataTransfer.files?.[0]);
});
dropzone.addEventListener('keydown',event=>{
  if(event.key==='Enter'||event.key===' '){
    event.preventDefault();
    if(!loading)input.click();
  }
});
toggleAll.addEventListener('click',()=>{
  const next=!findings.some(item=>item.accepted);
  findings.forEach(item=>item.accepted=next);
  for(const check of findingNodes.values())check.checked=next;
  updateSummary();
});
manualForm.addEventListener('submit',event=>{
  event.preventDefault();
  const value=manualText.value.trim();
  if(!value)return;
  const category=manualCategory.value;
  const type=category==='Dado sensível'?'sensivel':'pessoal';
  const additions=[];
  let from=0;
  let index;
  while((index=sourceText.indexOf(value,from))!==-1){
    const exists=findings.some(item=>item.start===index&&item.end===index+value.length&&item.category===category);
    if(!exists){
      additions.push({
        id:makeId(),
        text:value,
        category,
        type,
        start:index,
        end:index+value.length,
        accepted:true,
        manual:true
      });
    }
    from=index+value.length;
  }
  if(!additions.length){
    setMessage(sourceText.includes(value)
      ?'Essa ocorrência já foi adicionada.'
      :'O texto informado não foi encontrado no documento.','error');
    return;
  }
  findingsScroll=findingsNode.scrollTop;
  findings=normalizeFindings(findings.concat(additions));
  manualText.value='';
  renderFindings();
  renderFilters();
  updateSummary();
  setMessage(`Identificação manual adicionada (${additions.length} ocorrência(s)).`,'ok');
  manualText.focus();
});
downloadButton.addEventListener('click',async()=>{
  if(loading)return;
  if(!sourceFormat)return;
  if(showTimer){
    clearTimeout(showTimer);
    showTimer=null;
  }
  const accepted=findings.filter(item=>item.accepted);
  try{
    downloadButton.disabled=true;
    let blob;
    if(sourceFormat==='txt'){
      blob=new Blob([renderText(sourceText,findings)],{type:'text/plain;charset=utf-8'});
    }else if(sourceFormat==='pdf'){
      blob=writePdf(pdfDocument,findings);
    }else{
      blob=writeDocx(docxDocument,findings);
    }
    if(currentUrl)URL.revokeObjectURL(currentUrl);
    currentUrl=URL.createObjectURL(blob);
    const url=currentUrl;
    const anchor=document.createElement('a');
    anchor.href=url;
    anchor.download=`${baseName(sourceName)}-anonimizado.${sourceFormat}`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    const notes=[];
    if(!accepted.length)notes.push('Nenhuma ocorrência marcada; o texto foi mantido.');
    if(sourceFormat==='docx'){
      notes.push('DOCX editado no lugar, com metadados de autoria removidos.');
      for(const warning of docxDocument?.warnings||[])notes.push(warning);
    }
    if(sourceFormat==='pdf'){
      if(blob.preserved)notes.push('PDF anonimizado preservando layout e imagens; os trechos identificados foram apagados.');
      else notes.push('PDF reconstruído como texto simples; layout, imagens e metadados não foram preservados.');
      for(const warning of blob.warnings||[])notes.push(warning);
    }
    setMessage(notes.join(' '),'ok');
    showTimer=setTimeout(()=>{
      if(currentUrl===url){
        URL.revokeObjectURL(url);
        currentUrl=null;
      }
    },4000);
  }catch(error){
    setMessage(error?.message||'Falha ao preparar o arquivo para download.','error');
  }finally{
    downloadButton.disabled=false;
  }
});
document.querySelector('#clear-button').addEventListener('click',clearAll);
window.addEventListener('pagehide',()=>{
  if(stepTimer)clearTimeout(stepTimer);
  if(showTimer)clearTimeout(showTimer);
  if(currentUrl)URL.revokeObjectURL(currentUrl);
});
})();
