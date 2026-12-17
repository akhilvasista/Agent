// Evidence-first agent. All date computations use UTC calendar days.
export const DAY = 86400000;
export function dateISO(value = new Date()) { return new Date(value).toISOString().slice(0, 10); }
export function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && dateISO(value) === value;
}
export function addDays(value, days) {
  if (!validDate(value) || !Number.isInteger(days)) return null;
  return dateISO(Date.parse(value) + days * DAY);
}
export function dayDifference(a,b) { return validDate(a)&&validDate(b) ? Math.round((Date.parse(a)-Date.parse(b))/DAY):null; }
export function statusOf(item, today = dateISO()) {
  if (item.resolution) return 'Resolved';
  const remaining = dayDifference(item.dueDate, today);
  if (remaining === null) return 'Needs review';
  return remaining < 0 ? 'Overdue' : remaining <= 3 ? 'Due soon' : 'On track';
}
export function currency(amount, code) {
  if (amount === null || !Number.isFinite(amount) || !['INR','USD','EUR','GBP'].includes(code)) return '—';
  return new Intl.NumberFormat(code==='INR'?'en-IN':'en-US',{style:'currency',currency:code,maximumFractionDigits:2,minimumFractionDigits:0}).format(amount);
}
const categories = [
  ['Refund', /\b(refund|reimburse|money back|credited)\b/i],
  ['Replacement', /\b(replace(?:ment)?|exchange)\b/i],
  ['Service', /\b(technician|repair|service visit|installation|visit)\b/i],
  ['Warranty', /\b(warranty|guarantee)\b/i],
  ['Delivery', /\b(delivery|deliver|shipment|dispatch)\b/i],
  ['Cancellation', /\b(cancel(?:lation|led)?|subscription)\b/i]
];
export const CATEGORIES = [...categories.map(c=>c[0]),'Other'];
export function retrieveEvidence(text, quote) {
  return Boolean(quote && text.toLowerCase().replace(/\s+/g,' ').includes(quote.toLowerCase().replace(/\s+/g,' ').trim()));
}
const clean = value => typeof value==='string' ? value.trim().slice(0,1000) : '';
export function normalizeCandidate(candidate, source, sourceDate, { image = false } = {}) {
  const evidence = clean(candidate.evidence);
  if (!evidence || (!image && !retrieveEvidence(source,evidence))) return null;
  const kind = CATEGORIES.includes(candidate.category)?candidate.category:'Other';
  const amount=typeof candidate.amount==='number'&&Number.isFinite(candidate.amount)&&candidate.amount>=0?candidate.amount:null;
  return {
    merchant:clean(candidate.merchant)||'Unknown provider', title:clean(candidate.title)||kind+' commitment',
    category:kind, promisedDate: validDate(candidate.promisedDate)?candidate.promisedDate:sourceDate,
    dueDate:validDate(candidate.dueDate)?candidate.dueDate:null,
    amount, currency:['INR','USD','EUR','GBP'].includes(candidate.currency)?candidate.currency:null,
    evidence, evidenceType:image?'Image transcription · verify visually':'Exact source excerpt',
    reviewRequired: image || !validDate(candidate.dueDate) || candidate.reviewRequired===true
  };
}
/** Local fallback: conservative parsing; no external calls or model masquerading. */
export function extractLocal(source, sourceDate = dateISO()) {
  if (!validDate(sourceDate)) throw new Error('Enter a valid evidence date.');
  const merchant = source.match(/^(?:From|Provider|Company|Merchant|Business):\s*(.+)$/im)?.[1]?.trim() || 'Unknown provider';
  const base = source.match(/^(?:Date|Sent):\s*(\d{4}-\d{2}-\d{2})\b/im)?.[1];
  const promisedDate=validDate(base)?base:sourceDate;
  const lines=source.split(/\n+/).flatMap(line=>line.split(/(?<=[.!?])\s+(?=[A-Z])/)).map(s=>s.trim()).filter(Boolean);
  const result=[];
  for (const line of lines) {
    if (/^(?:From|Provider|Company|Merchant|Business|Date|Sent):/i.test(line)) continue;
    if (/^(?:Customer|Me|User):/i.test(line) || /\b(?:not received|has not|haven't|did not|no refund|never promised|not promised|cannot promise|can't promise|no guarantee|unable to promise)\b/i.test(line)) continue;
    const category=categories.find(([,regex])=>regex.test(line))?.[0]||'Other';
    if (!/\b(?:will|promise(?:d)?|within|by|expires?|valid until|scheduled|due|guarantee)\b/i.test(line) || (category==='Other'&&!/\b(?:promise(?:d)?|scheduled)\b/i.test(line))) continue;
    const explicit=line.match(/\b(\d{4}-\d{2}-\d{2})\b/)?.[1];
    const relative=line.match(/\b(?:within|in)\s+(\d{1,3})\s+(business\s+)?(days?|weeks?)\b/i);
    let dueDate=validDate(explicit)?explicit:null;
    if (!dueDate && relative && !relative[2]) dueDate=addDays(promisedDate,Number(relative[1])*(relative[3].toLowerCase().startsWith('week')?7:1));
    if (!dueDate && /\btomorrow\b/i.test(line)) dueDate=addDays(promisedDate,1);
    const money=line.match(/(?:₹|INR\s*|Rs\.?\s*|USD\s*|\$|EUR\s*|€|GBP\s*|£)\s*([\d,]+(?:\.\d{1,2})?)/i);
    const code=money ? /₹|INR|Rs/i.test(money[0])?'INR':/USD|\$/i.test(money[0])?'USD':/EUR|€/i.test(money[0])?'EUR':'GBP':null;
    const amount=money?Number(money[1].replaceAll(',','')):null;
    const candidate=normalizeCandidate({merchant,title:category+' commitment',category,promisedDate,dueDate,amount,currency:code,evidence:line},source,sourceDate);
    if(candidate) result.push(candidate);
  }
  return result;
}
export function identify(item) {
  // Stable, non-cryptographic deduplication key; not an authentication identifier.
  const text=[item.merchant,item.category,item.promisedDate,item.dueDate,item.evidence].join('|').toLowerCase().replace(/\s+/g,' ');
  let hash=2166136261; for(const char of text){hash^=char.codePointAt(0); hash=Math.imul(hash,16777619);}
  return 'pg-'+(hash>>>0).toString(36);
}
export function track(existing, candidate) {
  const id=identify(candidate);
  if(existing.some(item=>item.id===id)) return existing;
  return [{...candidate,id,createdAt:new Date().toISOString(),resolution:null},...existing];
}
export function followup(item, today=dateISO()) {
  const provider=item.merchant==='Unknown provider'?'Support team':item.merchant;
  const amount=currency(item.amount,item.currency);
  const due=item.dueDate? ' The stated deadline was '+item.dueDate+'.':' Could you confirm the expected completion date?';
  const deadline=statusOf(item,today)==='Overdue'?' That date has passed; could you please share the current status?':' Could you confirm the current status?';
  return `Hello ${provider},\n\nI'm following up on the ${item.category.toLowerCase()} commitment${amount==='—'?'':' of '+amount} discussed on ${item.promisedDate}.${due}${deadline}\n\nReference: “${item.evidence}”\n\nPlease let me know the next steps and expected completion. Thank you.`;
}
export function resolve(item, evidence, today=dateISO()) {
  if(typeof evidence!=='string'||evidence.trim().length<5) throw new Error('Add a short confirmation or reference.');
  return {...item,resolution:{evidence:evidence.trim().slice(0,1000),date:today,verifiedBy:'User confirmation'}};
}
export function getScenarios(today=dateISO()) {
  const examples=[
    {key:'refund',icon:'↩',label:'Missing refund',provider:'Northstar Electronics',date:addDays(today,-10),text:'Support: We will refund ₹2,499 to your original payment method within 7 days.\nCustomer: Thank you. I have not received the refund yet.',category:'Refund'},
    {key:'repair',icon:'⌁',label:'Repair appointment',provider:'BrightHome Services',date:today,text:'Support: Our technician will visit tomorrow for the washing machine repair.\nCustomer: Please confirm the appointment.',category:'Service'},
    {key:'delivery',icon:'▣',label:'Delayed delivery',provider:'Parcel & Co.',date:addDays(today,-8),text:'Support: Your replacement package will be delivered within 5 days.\nCustomer: The parcel has not arrived.',category:'Replacement'},
    {key:'warranty',icon:'◇',label:'Warranty expiry',provider:'Cedar Appliances',date:addDays(today,-30),text:'Your warranty is valid until '+addDays(today,12)+'. Keep your invoice as proof of purchase.',category:'Warranty'}
  ];
  return examples.map(x=>({...x,source:'From: '+x.provider+'\nDate: '+x.date+'\n'+x.text}));
}
export function seed(today=dateISO()) {
  return getScenarios(today).reduce((all,x)=>extractLocal(x.source,x.date).reduce((items,c)=>track(items,c),all),[]);
}
