// Reads the parts of a CliQ receipt we need, from the text that OCR found on the picture.
// Only the amount, the reference, the date and name-like lines leave the browser:
// account numbers and IBANs on the receipt are never sent.
const AR="٠١٢٣٤٥٦٧٨٩",FA="۰۱۲۳۴۵۶۷۸۹";
export const latinDigits=s=>String(s||"").replace(/[٠-٩]/g,d=>AR.indexOf(d)).replace(/[۰-۹]/g,d=>FA.indexOf(d)).replace(/٫/g,".").replace(/٬/g,",");

export function normName(s){
 return latinDigits(s).toLowerCase()
  .replace(/[ً-ْٰـ]/g,"")
  .replace(/[أإآٱ]/g,"ا").replace(/ة/g,"ه").replace(/ى/g,"ي").replace(/ؤ/g,"و").replace(/ئ/g,"ي")
  .replace(/[^a-zء-ي\s]/g," ").replace(/\s+/g," ").trim();
}
const tokens=s=>normName(s).split(" ").filter(t=>t.length>1);
// A receipt name matches when every word of one of the owner's names appears on it (or the other way round),
// with at least two words in common so a lone first name never matches.
export function nameMatches(candidate,names){
 const c=new Set(tokens(candidate));
 for(const name of names||[]){
  const n=tokens(name);if(n.length<2)continue;
  const common=n.filter(t=>c.has(t)).length;
  if(common>=2&&(common===n.length||common===c.size))return name;
 }
 return null;
}
export function normRef(s){
 const r=latinDigits(s).toUpperCase().replace(/[^A-Z0-9]/g,"");
 return r.length>=6&&r.length<=40&&/\d/.test(r)&&!/^JO\d\d/.test(r)?r:"";
}
function toFils(raw){
 let s=raw.replace(/\s/g,"");
 if(s.includes(",")&&s.includes("."))s=s.replace(/,/g,"");
 else if(/,\d{1,3}$/.test(s)&&!/,\d{3},/.test(s)&&s.split(",").length===2&&!/^\d{1,3},\d{3}$/.test(s))s=s.replace(",",".");
 else s=s.replace(/,/g,"");
 const v=Number(s);
 return Number.isFinite(v)&&v>0&&v<=100000?Math.round(v*1000):null;
}
const CUR="(?:JOD|JD|د\\.?\\s?أ\\.?|دينار(?:\\s*أردني)?)";
const NUM="(\\d{1,3}(?:[,\\s]\\d{3})*(?:[.,]\\d{1,3})?|\\d+(?:[.,]\\d{1,3})?)";
const AMOUNT_WORDS=/(amount|المبلغ|القيمة|مبلغ)/i;
const REF_WORDS=/(reference|ref\b|ref\.|rrn|transaction\s*(?:id|no|number)?|trx|المرجع|مرجعي|رقم\s*العملي[ةه]|رقم\s*الحرك[ةه]|رقم\s*المعامل[ةه]|رقم\s*الحوال[ةه])/i;
const ACCOUNT_WORDS=/(iban|account|acc\b|حساب|آيبان|ايبان)/i;
const NAME_WORDS=/(beneficiary|receiver|recipient|creditor|to\b|name|المستفيد|المستلم|المحوّل\s*إليه|المحول\s*اليه|إلى|الى|اسم)/i;
const NOT_NAME=/(cliq|bank|amount|date|time|status|success|transfer|reference|alias|jod|iban|account|instant|payment|بنك|مبلغ|المبلغ|تاريخ|الوقت|حال[ةه]|ناجح|تحويل|حوال[ةه]|مرجع|كليك|حساب|دينار|خدم[ةه]|الدفع|فوري)/i;

export function parseReceipt(text){
 const lines=latinDigits(text).split(/\r?\n/).map(l=>l.replace(/\s+/g," ").trim()).filter(Boolean);
 let fils=null,ref="",date="";
 const names=[];
 for(let i=0;i<lines.length&&fils===null;i++){
  const l=lines[i];
  const m=l.match(new RegExp(CUR+"\\s*"+NUM,"i"))||l.match(new RegExp(NUM+"\\s*"+CUR,"i"));
  if(m)fils=toFils(m[1]);
  else if(AMOUNT_WORDS.test(l)){const n=(l.replace(AMOUNT_WORDS,"")+" "+(lines[i+1]||"")).match(new RegExp(NUM));if(n)fils=toFils(n[1]);}
 }
 for(let i=0;i<lines.length&&!ref;i++){
  if(!REF_WORDS.test(lines[i])||ACCOUNT_WORDS.test(lines[i]))continue;
  for(const l of [lines[i].replace(REF_WORDS,""),lines[i+1]||""]){
   if(ACCOUNT_WORDS.test(l))continue;
   const best=(l.toUpperCase().match(/[A-Z0-9][A-Z0-9-]{5,}/g)||[]).map(normRef).filter(Boolean).sort((a,b)=>b.length-a.length)[0];
   if(best){ref=best;break;}
  }
 }
 for(const l of lines){
  const d=l.match(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/)||l.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/);
  if(!d)continue;
  const [y,mo,da]=d[1].length===4?[d[1],d[2],d[3]]:[d[3].length===2?"20"+d[3]:d[3],d[2],d[1]];
  if(+mo>=1&&+mo<=12&&+da>=1&&+da<=31){date=y+"-"+String(mo).padStart(2,"0")+"-"+String(da).padStart(2,"0");break;}
 }
 const addName=s=>{const v=s.replace(/[:：|]/g," ").replace(/\s+/g," ").trim();if(/\d/.test(v)||NOT_NAME.test(v.replace(NAME_WORDS,"")))return;const w=tokens(v);if(w.length>=2&&w.length<=7&&!names.includes(v))names.push(v.slice(0,80));};
 lines.forEach((l,i)=>{
  if(ACCOUNT_WORDS.test(l))return;
  if(NAME_WORDS.test(l)){addName(l.replace(NAME_WORDS,""));if(lines[i+1])addName(lines[i+1]);}
  else addName(l);
 });
 return {fils,ref,date,names:names.slice(0,8)};
}
