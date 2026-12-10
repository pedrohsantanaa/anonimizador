(()=>{
'use strict';
const compat=window.AnonimizaCompat||{};
const makeId=compat.makeId||(()=>String(Date.now())+Math.random());
const forEachMatch=compat.forEachMatch||((regex,text,callback)=>{
  regex.lastIndex=0;let match;
  while((match=regex.exec(text))!==null){callback(match);if(match[0]==='')regex.lastIndex++;}
});

const PERSONAL='pessoal';
const SENSITIVE='sensivel';

const PRIORITY={
  'CPF':100,
  'CNPJ':95,
  'E-mail':90,
  'Dado de saúde':92,
  'Dado genético':91,
  'Dado biométrico':91,
  'Dado de vida sexual':89,
  'Dado religioso':88,
  'Dado político':87,
  'Dado sindical':87,
  'Dado de origem étnica':87,
  'Telefone':85,
  'Dado bancário':82,
  'CEP':80,
  'RG':78,
  'Nome':75,
  'Data de nascimento':70,
  'Identificador':65,
  'Endereço':50
};

function onlyDigits(value){return value.replace(/\D/g,'');}

function validCpf(value){
  const digits=onlyDigits(value);
  if(digits.length!==11||/^(\d)\1+$/.test(digits))return false;
  const calc=(slice,factor)=>{
    let sum=0;
    for(const digit of slice)sum+=Number(digit)*factor--;
    const result=(sum*10)%11;
    return result===10?0:result;
  };
  return calc(digits.slice(0,9),10)===Number(digits[9])&&calc(digits.slice(0,10),11)===Number(digits[10]);
}

function validCnpj(value){
  const digits=onlyDigits(value);
  if(digits.length!==14||/^(\d)\1+$/.test(digits))return false;
  const check=(base,weights)=>{
    const sum=[...base].reduce((total,digit,index)=>total+Number(digit)*weights[index],0);
    const remainder=sum%11;
    return remainder<2?0:11-remainder;
  };
  return check(digits.slice(0,12),[5,4,3,2,9,8,7,6,5,4,3,2])===Number(digits[12])
    &&check(digits.slice(0,13),[6,5,4,3,2,9,8,7,6,5,4,3,2])===Number(digits[13]);
}

function validPhone(value){
  let digits=onlyDigits(value);
  if(digits.length>11&&digits.startsWith('55'))digits=digits.slice(2);
  if(digits.length!==10&&digits.length!==11)return false;
  const ddd=Number(digits.slice(0,2));
  if(ddd<11||ddd>99)return false;
  if(/^(\d)\1+$/.test(digits))return false;
  return true;
}

function trimEdges(value){
  return value.replace(/^[\s,;:.-]+/,'').replace(/[\s,;:.-]+$/,'');
}

function contextBefore(text,start){
  const boundary=Math.max(
    text.lastIndexOf('.',start-1),
    text.lastIndexOf('!',start-1),
    text.lastIndexOf('?',start-1),
    text.lastIndexOf(';',start-1),
    text.lastIndexOf('\n',start-1)
  );
  return text.slice(Math.max(0,boundary+1,start-60),start);
}

const patterns=[
  {category:'CPF',type:PERSONAL,regex:/\b(?:\d{3}\.?\d{3}\.?\d{3}-?\d{2})\b/g,validate:validCpf},
  {category:'CNPJ',type:PERSONAL,regex:/\b(?:\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})\b/g,validate:validCnpj},
  {category:'E-mail',type:PERSONAL,regex:/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi},
  {
    category:'Telefone',
    type:PERSONAL,
    regex:/(^|[^\d])((?:\+?55[\s.-]?)?(?:\(?\d{2}\)?[\s.-]?)?(?:9?\d{4})[\s.-]?\d{4})(?!\d)/g,
    extract:match=>({text:match[2],start:match.index+match[1].length}),
    validate:validPhone
  },
  {category:'CEP',type:PERSONAL,regex:/\b\d{5}-\d{3}\b/g},
  {category:'RG',type:PERSONAL,regex:/\b(?:RG|SSP|documento)\s*(?:n[º°.]?\s*)?:?\s*(\d{1,2}\.?\d{3}\.?\d{3}-?[\dX])\b/giu,extract:match=>{const text=match[1];return {text,start:match.index+match[0].lastIndexOf(text)};}},
  {
    category:'Data de nascimento',
    type:PERSONAL,
    regex:/\b(?:\d{1,2}[/-]){2}\d{2,4}\b/g,
    context:/nasc|nascimento|nascid[oa]|data de nascimento/gi
  },
  {
    category:'Endereço',
    type:PERSONAL,
    regex:/\b(?:Rua|Avenida|Av\.?|Travessa|Alameda|Rodovia|Pra[çc]a|Estrada|Largo|Viela)\s+[^\n;]{2,70}?\d{1,6}\b[^\n;]{0,25}/giu,
    extract:match=>{
      const text=trimEdges(match[0]);
      return {text,start:match.index};
    }
  },
  {category:'Identificador',type:PERSONAL,regex:/\b(?:matr[ií]cula|passaporte|t[ií]tulo de eleitor|conta|ag[eê]ncia)\s*(?:n[º°.]?\s*)?:?\s*([\w.-]{4,20})\b/giu,extract:match=>{const text=match[1];return {text,start:match.index+match[0].lastIndexOf(text)};}},
  {
    category:'Dado bancário',
    type:PERSONAL,
    regex:/\b(?:ag[eê]ncia|conta(?: corrente| poupan[çc]a)?|banco|chave pix|pix)\b\s*(?:n[º°.]?\s*)?:?\s*(\d[\d.\-/]{3,24})\b/giu,
    extract:match=>{const text=match[1];return {text,start:match.index+match[0].lastIndexOf(text)};}
  },
  {
    category:'Dado de saúde',
    type:SENSITIVE,
    regex:/\b(?:diagn[oó]stic[oa] de|portador[oa] de|tratamento para|soropositiv[oa]|HIV positivo|diabetes tipo [12]|c[aâ]ncer de|diagn[oó]stico|diabetes|c[aâ]ncer|HIV|AIDS|hipertens[ãa]o|depress[ãa]o|ansiedade)\b[^.!?;\n]{0,40}/giu
  },
  {
    category:'Dado religioso',
    type:SENSITIVE,
    regex:/\b(?:cat[oó]lic[oa]|evang[eé]lic[oa]|mu[çc]ulman[oa]|judeu|judaica|umbandista|candomblecista|ateu|ate[ií]sta|budista)\b/giu
  },
  {
    category:'Dado político',
    type:SENSITIVE,
    regex:/\b(?:filiad[oa] (?:ao|à) partido|militante do partido|apoia o candidato|vota no candidato|membro do partido|opini[ãa]o pol[ií]tica)\b[^.!?;\n]{0,40}/giu
  },
  {
    category:'Dado sindical',
    type:SENSITIVE,
    regex:/\b(?:filiad[oa] (?:ao|à) sindicato|membro do sindicato|sindicalizad[oa]|filia[çc][ãa]o sindical)\b[^.!?;\n]{0,40}/giu
  },
  {
    category:'Dado genético',
    type:SENSITIVE,
    regex:/\b(?:DNA|dados gen[eé]ticos|teste gen[eé]tico|perfil gen[eé]tico)\b[^.!?;\n]{0,40}/giu
  },
  {
    category:'Dado biométrico',
    type:SENSITIVE,
    regex:/\b(?:impress[ãa]o digital|reconhecimento facial|dados biom[eé]tricos|retina|geometria facial|biometria)\b[^.!?;\n]{0,40}/giu
  },
  {
    category:'Dado de vida sexual',
    type:SENSITIVE,
    regex:/\b(?:orienta[çc][ãa]o sexual|vida sexual|soropositiv[oa]|HIV)\b[^.!?;\n]{0,40}/giu
  },
  {
    category:'Dado de origem étnica',
    type:SENSITIVE,
    regex:/\b(?:origem racial|origem [eé]tnica|ra[çc]a declarada|cor declarada)\b[^.!?;\n]{0,40}/giu
  }
];

const nameRule=/\b(?:nome(?: completo)?|paciente|titular|servidor(?:a)?|respons[aá]vel|declarante|cliente|aluno(?:a)?)[ \t]*:[ \t]*([\p{Lu}][\p{L}'’-]+(?:[ \t]+(?:d[aeo]s?|e)[ \t]+[\p{Lu}][\p{L}'’-]+|[ \t]+[\p{Lu}][\p{L}'’-]+){1,5})/giu;

function addFinding(list,text,category,type,start,end,extra){
  if(!text||start<0||end<=start)return;
  if(list.some(item=>item.start===start&&item.end===end))return;
  list.push({id:makeId(),text,category,type,start,end,accepted:true,manual:false,...(extra||{})});
}

function priority(item){
  if(item.manual)return 1000;
  const base=PRIORITY[item.category]||60;
  return item.type===SENSITIVE?base+5:base;
}

function normalizeFindings(list){
  const ordered=[...list].sort((left,right)=>{
    const byPriority=priority(right)-priority(left);
    if(byPriority)return byPriority;
    const byLength=(right.end-right.start)-(left.end-left.start);
    if(byLength)return byLength;
    return left.start-right.start;
  });
  const selected=[];
  for(const item of ordered){
    const overlaps=selected.some(other=>item.start<other.end&&item.end>other.start);
    if(!overlaps)selected.push(item);
  }
  return selected.sort((left,right)=>left.start-right.start||left.end-right.end);
}

function detect(text){
  const findings=[];
  for(const rule of patterns){
    forEachMatch(rule.regex,text,match=>{
      const extracted=rule.extract?rule.extract(match):{text:match[0],start:match.index};
      if(!extracted||!extracted.text)return;
      const value=extracted.text;
      const start=extracted.start;
      if(rule.validate&&!rule.validate(value))return;
      if(rule.context){
        const before=contextBefore(text,start);
        rule.context.lastIndex=0;
        if(!rule.context.test(before))return;
      }
      addFinding(findings,value,rule.category,rule.type,start,start+value.length);
    });
  }
  forEachMatch(nameRule,text,match=>{
    const value=match[1];
    const start=match.index+match[0].lastIndexOf(value);
    addFinding(findings,value,'Nome',PERSONAL,start,start+value.length);
  });
  return normalizeFindings(findings);
}

function renderParts(text,findings){
  const active=findings.filter(item=>item.accepted).sort((left,right)=>left.start-right.start||right.end-left.end);
  for(const item of active){
    if(!Number.isInteger(item.start)||!Number.isInteger(item.end)||item.start<0||item.end>text.length||item.start>=item.end){
      throw Error('Ocorrência inválida para este documento. Recarregue o arquivo e revise as identificações.');
    }
  }
  const parts=[];
  let cursor=0;
  let boundary=-1;
  for(const item of active){
    if(item.start<boundary)continue;
    parts.push(text.slice(cursor,item.start));
    parts.push({label:`[${item.category.toLocaleUpperCase('pt-BR')}]`,category:item.category,start:item.start,end:item.end});
    cursor=item.end;
    boundary=item.end;
  }
  parts.push(text.slice(cursor));
  return parts;
}

function renderText(text,findings){
  let output='';
  for(const part of renderParts(text,findings))output+=typeof part==='string'?part:part.label;
  return output;
}

function isSensitive(item){
  return item.type===SENSITIVE||item.category.toLocaleLowerCase('pt-BR').includes('dado ');
}

function stats(findings){
  const normalized=normalizeFindings(findings);
  const personal=normalized.filter(item=>!isSensitive(item)).length;
  const sensitive=normalized.filter(isSensitive).length;
  const categories=new Set(normalized.map(item=>item.category)).size;
  return {personal,sensitive,categories,total:normalized.length};
}

window.AnonimizaDetection={
  detect,
  renderText,
  renderParts,
  isSensitive,
  normalizeFindings,
  stats,
  validateCpf:validCpf,
  validateCnpj:validCnpj,
  validatePhone:validPhone,
  PRIORITY
};
})();
