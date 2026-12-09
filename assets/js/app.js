(()=>{
const {detect,renderText,isSensitive}=window.AnonimizaDetection;
const {readDocx,writeDocx}=window.AnonimizaDocx;
const {readPdf,writePdf}=window.AnonimizaPdf;
const MAX_SIZE=20*1024*1024;
const input=document.querySelector('#file-input'),dropzone=document.querySelector('#dropzone'),message=document.querySelector('#file-message'),empty=document.querySelector('#empty-state'),panel=document.querySelector('#review-panel'),findingsNode=document.querySelector('#findings'),preview=document.querySelector('#preview');
let sourceText='',sourceName='',sourceFormat='',findings=[],currentUrl=null,docxDocument=null;
const setMessage=(text,error=false)=>{message.textContent=text;message.style.color=error?'#9b4d3f':'#39765f';};
function render(){
 findingsNode.replaceChildren();
 for(const item of findings){const li=document.createElement('li');li.className='finding';const check=document.createElement('input');check.type='checkbox';check.checked=item.accepted;check.setAttribute('aria-label',`Anonimizar ${item.category}: ${item.text}`);check.addEventListener('change',()=>{item.accepted=check.checked;render();});const text=document.createElement('span');text.className='finding-text';const value=document.createElement('span');value.className='finding-value';value.textContent=item.text;const meta=document.createElement('span');meta.className='finding-meta';meta.textContent=`${item.category}${item.manual?' · adicionado manualmente':''}`;text.append(value,meta);const badge=document.createElement('span');badge.className=`badge${isSensitive(item)?' sensitive':''}`;badge.textContent=isSensitive(item)?'Sensível':'Pessoal';li.append(check,text,badge);findingsNode.append(li);}
 document.querySelector('#personal-count').textContent=findings.filter(x=>!isSensitive(x)).length;document.querySelector('#sensitive-count').textContent=findings.filter(isSensitive).length;document.querySelector('#category-count').textContent=new Set(findings.map(x=>x.category)).size;preview.textContent=renderText(sourceText,findings);document.querySelector('#toggle-all').textContent=findings.some(x=>x.accepted)?'Desmarcar todas':'Selecionar todas';
}
function clearAll(){sourceText='';sourceName='';sourceFormat='';findings=[];docxDocument=null;input.value='';if(currentUrl){URL.revokeObjectURL(currentUrl);currentUrl=null;}preview.textContent='';findingsNode.replaceChildren();panel.hidden=true;empty.hidden=false;setMessage('');}
function verifyFile(ext,bytes){if(ext==='txt')return !bytes.includes(0);if(ext==='pdf')return new TextDecoder('latin1').decode(bytes.subarray(0,8)).startsWith('%PDF-');if(ext==='docx')return bytes[0]===0x50&&bytes[1]===0x4b;return false;}
async function loadFile(file){
 clearAll();if(!file)return;if(file.size>MAX_SIZE){setMessage('Arquivo acima do limite de 20 MB.',true);return;}
 const ext=file.name.split('.').pop().toLowerCase(),validTypes={txt:['text/plain','application/octet-stream'],pdf:['application/pdf','application/octet-stream'],docx:['application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/zip','application/octet-stream']};
 if(!validTypes[ext]||!validTypes[ext].includes(file.type||'application/octet-stream')){setMessage('Extensão e tipo MIME não correspondem a TXT, PDF ou DOCX.',true);return;}
 try{
  const bytes=new Uint8Array(await file.arrayBuffer());if(!verifyFile(ext,bytes)){setMessage('A assinatura do arquivo não corresponde à extensão informada.',true);return;}
  if(ext==='txt')sourceText=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  else if(ext==='pdf')sourceText=(await readPdf(bytes)).text;
  else {docxDocument=await readDocx(bytes);sourceText=docxDocument.text;}
  sourceName=file.name;sourceFormat=ext;findings=detect(sourceText);panel.hidden=false;empty.hidden=true;render();
  const caution=ext==='txt'?'':` Saída ${ext.toUpperCase()} será reconstruída apenas com o texto extraído; layout, imagens e formatação não serão preservados.`;
  setMessage(`Documento processado localmente · ${(file.size/1024).toFixed(1)} KB · ${findings.length} ocorrência(s) para revisar.${caution}`,false);
 }catch(error){clearAll();setMessage(error?.message||'Não foi possível processar este documento.',true);}
}
input.addEventListener('change',()=>loadFile(input.files?.[0]));
for(const name of ['dragenter','dragover'])dropzone.addEventListener(name,event=>{event.preventDefault();dropzone.classList.add('dragging');});for(const name of ['dragleave','drop'])dropzone.addEventListener(name,event=>{event.preventDefault();dropzone.classList.remove('dragging');});dropzone.addEventListener('drop',event=>loadFile(event.dataTransfer.files?.[0]));dropzone.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();input.click();}});
document.querySelector('#toggle-all').addEventListener('click',()=>{const next=!findings.some(x=>x.accepted);findings.forEach(x=>x.accepted=next);render();});
document.querySelector('#manual-form').addEventListener('submit',event=>{event.preventDefault();const field=document.querySelector('#manual-text'),value=field.value.trim();if(!value)return;let from=0,index,added=0;while((index=sourceText.indexOf(value,from))!==-1){findings.push({id:crypto.randomUUID(),text:value,category:document.querySelector('#manual-category').value,type:'pessoal',start:index,end:index+value.length,accepted:true,manual:true});from=index+value.length;added++;}if(!added){setMessage('O texto informado não foi encontrado no documento.',true);return;}field.value='';findings.sort((a,b)=>a.start-b.start);render();setMessage(`Identificação manual adicionada (${added} ocorrência(s)).`);});
document.querySelector('#download-button').addEventListener('click',async()=>{try{const result=renderText(sourceText,findings);let blob,extension=sourceFormat;if(sourceFormat==='txt')blob=new Blob([result],{type:'text/plain;charset=utf-8'});else if(sourceFormat==='pdf')blob=writePdf(result);else blob=writeDocx(docxDocument,findings);if(currentUrl)URL.revokeObjectURL(currentUrl);currentUrl=URL.createObjectURL(blob);const url=currentUrl,anchor=document.createElement('a');anchor.href=url;anchor.download=sourceName.replace(/\.(txt|pdf|docx)$/i,'')+'-anonimizado.'+extension;document.body.append(anchor);anchor.click();anchor.remove();setTimeout(()=>{URL.revokeObjectURL(url);if(currentUrl===url)currentUrl=null;},1000);}catch(error){setMessage(error?.message||'Falha ao preparar o arquivo para download.',true);}});
document.querySelector('#clear-button').addEventListener('click',clearAll);window.addEventListener('pagehide',()=>{if(currentUrl)URL.revokeObjectURL(currentUrl);});
})();
