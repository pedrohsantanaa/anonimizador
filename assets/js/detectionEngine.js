(()=>{
const PERSONAL = 'pessoal';
const SENSITIVE = 'sensivel';

const patterns = [
  { category: 'CPF', type: PERSONAL, regex: /\b(?:\d{3}\.?\d{3}\.?\d{3}-?\d{2})\b/g, validate: validCpf },
  { category: 'CNPJ', type: PERSONAL, regex: /\b(?:\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})\b/g, validate: validCnpj },
  { category: 'E-mail', type: PERSONAL, regex: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi },
  { category: 'Telefone', type: PERSONAL, regex: /(?<!\w)(?:\+?55\s*)?(?:\(?\d{2}\)?\s*)?\d{4,5}[\s.-]?\d{4}(?!\w)/g },
  { category: 'CEP', type: PERSONAL, regex: /\b\d{5}-?\d{3}\b/g },
  { category: 'RG', type: PERSONAL, regex: /\b(?:RG\s*(?:n[º°.]?\s*)?:?\s*)\d{1,2}\.?\d{3}\.?\d{3}-?[\dX]\b/gi },
  { category: 'Data de nascimento', type: PERSONAL, regex: /\b(?:\d{1,2}[/-]){2}\d{2,4}\b/g, context: /nasc|nascimento|nascido|nascida|data de/gi },
  { category: 'Endereço', type: PERSONAL, regex: /\b(?:Rua|Avenida|Av\.?|Travessa|Alameda|Rodovia|Praça|Estrada)\s+[\p{L}0-9ºª., -]{3,70}(?=,?\s+(?:n[º°.]?\s*)?\d|\n|$)/giu },
  { category: 'Identificador', type: PERSONAL, regex: /\b(?:matr[ií]cula|passaporte|t[ií]tulo de eleitor|conta|ag[eê]ncia)\s*(?:n[º°.]?\s*)?:?\s*[\w.-]{4,20}\b/giu },
  { category: 'Dado de saúde', type: SENSITIVE, regex: /\b(?:diagn[oó]stic[oa] de|portador[oa] de|tratamento para|soropositiv[oa]|HIV positivo|diabetes tipo|c[aâ]ncer de)\s+[\p{L}0-9 -]{2,50}/giu },
  { category: 'Dado religioso', type: SENSITIVE, regex: /\b(?:cat[oó]lic[oa]|evang[eé]lic[oa]|mu[çc]ulman[oa]|judeu|judaica|umbandista|candomblecista|ateu|ate[ií]sta|budista)\b/giu },
  { category: 'Dado político', type: SENSITIVE, regex: /\b(?:filiad[oa] ao partido|militante do partido|apoia o candidato|vota no candidato|membro do partido)\b[^.\n]{0,50}/giu },
  { category: 'Dado sindical', type: SENSITIVE, regex: /\b(?:filiad[oa] ao sindicato|membro do sindicato|sindicalizad[oa])\b[^.\n]{0,40}/giu },
  { category: 'Dado genético', type: SENSITIVE, regex: /\b(?:DNA|dados gen[eé]ticos|teste gen[eé]tico|perfil gen[eé]tico)\b[^.\n]{0,45}/giu },
  { category: 'Dado biométrico', type: SENSITIVE, regex: /\b(?:impress[aã]o digital|reconhecimento facial|dados biom[eé]tricos|retina|geometria facial)\b[^.\n]{0,45}/giu },
  { category: 'Dado de vida sexual', type: SENSITIVE, regex: /\b(?:orienta[çc][aã]o sexual|vida sexual|HIV|soropositiv[oa])\b[^.\n]{0,45}/giu },
  { category: 'Dado de origem étnica', type: SENSITIVE, regex: /\b(?:origem racial|origem [eé]tnica|ra[çc]a declarada)\b[^.\n]{0,45}/giu }
];

function validCpf(value) {
  const digits = value.replace(/\D/g, '');
  if (digits.length !== 11 || /^(\d)\1+$/.test(digits)) return false;
  const calc = (slice, factor) => { let sum=0; for (const digit of slice) sum += Number(digit)*factor--; const result=(sum*10)%11; return result===10?0:result; };
  return calc(digits.slice(0,9),10)===Number(digits[9]) && calc(digits.slice(0,10),11)===Number(digits[10]);
}
function validCnpj(value) {
  const digits=value.replace(/\D/g,'');
  if(digits.length!==14||/^(\d)\1+$/.test(digits)) return false;
  const check=(base,weights)=>{const sum=[...base].reduce((n,d,i)=>n+Number(d)*weights[i],0);const rem=sum%11;return rem<2?0:11-rem;};
  return check(digits.slice(0,12),[5,4,3,2,9,8,7,6,5,4,3,2])===Number(digits[12])&&check(digits.slice(0,13),[6,5,4,3,2,9,8,7,6,5,4,3,2])===Number(digits[13]);
}
function addFinding(list, text, category, type, start, end) {
  if (!text || list.some(item => item.start === start && item.end === end)) return;
  list.push({ id: crypto.randomUUID(), text, category, type, start, end, accepted: true, manual: false });
}
function detect(text) {
  const findings=[];
  for(const rule of patterns){
    rule.regex.lastIndex=0;
    for(const match of text.matchAll(rule.regex)){
      if(rule.validate && !rule.validate(match[0])) continue;
      if(rule.context){
        const before=text.slice(Math.max(0,match.index-45),match.index+match[0].length);
        rule.context.lastIndex=0;
        if(!rule.context.test(before)) continue;
      }
      addFinding(findings,match[0],rule.category,rule.type,match.index,match.index+match[0].length);
    }
  }
  // Contextual name recognition: capture names only after explicit identity cues.
  const nameRule=/\b(?:nome(?: completo)?|paciente|titular|servidor(?:a)?|respons[aá]vel|declarante)\s*:\s*([\p{Lu}][\p{L}'’-]+(?:\s+[\p{Lu}][\p{L}'’-]+){1,3})/gu;
  for(const match of text.matchAll(nameRule)){
    const value=match[1], start=match.index+match[0].lastIndexOf(value);
    addFinding(findings,value,'Nome',PERSONAL,start,start+value.length);
  }
  return findings.sort((a,b)=>a.start-b.start||a.end-b.end);
}
function renderText(text, findings) {
  const active=findings.filter(item=>item.accepted).sort((a,b)=>a.start-b.start||b.end-a.end);
  const nonOverlapping=[]; let boundary=-1;
  for(const item of active){if(item.start>=boundary){nonOverlapping.push(item);boundary=item.end;}}
  let output='', cursor=0;
  for(const item of nonOverlapping){output+=text.slice(cursor,item.start)+`[${item.category.toLocaleUpperCase('pt-BR')}]`;cursor=item.end;}
  return output+text.slice(cursor);
}
function isSensitive(item){return item.type===SENSITIVE||item.category.toLocaleLowerCase('pt-BR').includes('dado ');}
function validateCpf(value){return validCpf(value);}
window.AnonimizaDetection={detect,renderText,isSensitive,validateCpf};
})();
