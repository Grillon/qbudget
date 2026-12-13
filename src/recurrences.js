// Compatibilité des sauvegardes : les anciennes propositions (0.20.5–0.20.6, recurrenceBacklog) restent des archives passives.
// 0.25.0 : détection lancée à la demande (Classer › Rapprochements). Rien n'est créé ni lié sans acceptation.
(function(root,factory){
 const api=factory(root);
 if(typeof module==='object'&&module.exports)module.exports=api;
 root.QBudgetRecurrences=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(root){
 'use strict';
 const version='0.25.2';
 const engine=()=>root.QBudgetEngine||(typeof require==='function'?require('./engine.js'):null);
 const validFrequency=f=>['ponctuel','quotidien','hebdomadaire','mensuel','trimestriel','semestriel','annuel'].includes(f);
 const validDate=s=>engine().validDate(s);
 const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
 const evidenceValid=e=>plain(e)&&typeof e.id==='string'&&!!e.id&&validDate(e.date)&&typeof e.desc==='string'&&Number.isFinite(e.amount)&&typeof e.bank==='string'&&typeof e.sourceAccount==='string'&&e.currency==='EUR'&&(e.identityAmount===undefined||typeof e.identityAmount==='string'&&Number(e.identityAmount)===e.amount);
 function validate(input=[]){
  if(!Array.isArray(input))throw Error('Backlog de récurrences invalide');
  const ids=new Set();
  for(const c of input){
   if(!plain(c)||typeof c.id!=='string'||!c.id||ids.has(c.id)||!['pending','ignored','accepted'].includes(c.status)||
    typeof c.account!=='string'||!c.account||typeof c.sourceAccount!=='string'||c.currency!=='EUR'||typeof c.desc!=='string'||!c.desc.trim()||
    !validFrequency(c.frequency)||!Number.isFinite(c.amount)||!c.amount||!validDate(c.anchor)||
    c.classificationOnly!==undefined&&typeof c.classificationOnly!=='boolean'||
    c.detectedFrequency!==undefined&&!validFrequency(c.detectedFrequency)||
    !Array.isArray(c.evidence)||c.evidence.length<(c.frequency==='ponctuel'?1:2)||!c.evidence.every(evidenceValid)||
    c.coverageEvidence!==undefined&&(!Array.isArray(c.coverageEvidence)||c.coverageEvidence.length!==2||!c.coverageEvidence.every(evidenceValid)||engine().shiftDate(c.coverageEvidence[0].date,'annuel',1)>c.coverageEvidence[1].date)||
    c.evidence.length===1&&!c.coverageEvidence||
    c.cadenceEvidence!==undefined&&(!Array.isArray(c.cadenceEvidence)||c.cadenceEvidence.length<3||!c.cadenceEvidence.every(evidenceValid)||new Set(c.cadenceEvidence.map(e=>e.id)).size!==c.cadenceEvidence.length||!c.evidence.every(e=>c.cadenceEvidence.some(other=>other.id===e.id)))||
    new Set(c.evidence.map(e=>e.id)).size!==c.evidence.length||c.status==='accepted'&&!c.classificationOnly&&(typeof c.ruleId!=='string'||!c.ruleId))throw Error('Proposition de récurrence invalide');
   ids.add(c.id);
  }
  return JSON.parse(JSON.stringify(input));
 }

 // ---- 0.25.0 : détection à la demande ----
 // 0.25.2 : mensuel, trimestriel (3 occurrences, à 3 jours près) et annuel (2 occurrences, à 7 jours près).
 const FREQUENCIES=['mensuel','trimestriel','annuel'],TOLERANCE=3,MIN_OCCURRENCES=3;
 const toleranceFor=frequency=>frequency==='annuel'?7:TOLERANCE,minimumFor=frequency=>frequency==='annuel'?2:MIN_OCCURRENCES;
 const fold=x=>String(x??'').normalize('NFC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('fr');
 // Libellé sans les éléments qui changent d'un mois à l'autre : tout mot contenant un chiffre (date, référence, n° de carte).
 function labelKey(desc){const full=fold(desc),kept=full.split(' ').filter(word=>!/\d/u.test(word)).join(' ');return kept||full}
 const dayMs=86400000,toTime=iso=>Date.parse(iso+'T00:00:00Z');
 const gap=(a,b)=>Math.round(Math.abs(toTime(a)-toTime(b))/dayMs);
 const addDays=(iso,n)=>new Date(toTime(iso)+n*dayMs).toISOString().slice(0,10);
 const round=x=>Math.round(x*100)/100;
 const linkedRule=(model,row)=>model.notes?.[row.id]?.ruleId;
 function isTransfer(model,row){return engine().tagsFor(model,row).some(tag=>fold(tag)==='transfert_intercomptes')}
 function eligible(model,row){
  return !row.manual&&!row.forecast&&row.nature!=='planned'&&validDate(row.date)&&row.bank&&(row.currency||'EUR')==='EUR'&&
   Number.isFinite(Number(row.amount))&&Number(row.amount)!==0&&!linkedRule(model,row)&&!isTransfer(model,row);
 }
 const groupKey=row=>JSON.stringify([row.bank,row.sourceAccount||'',labelKey(row.desc),Math.sign(Number(row.amount))]);
 const evidence=row=>({id:row.id,date:row.date,amount:Number(row.amount),desc:row.desc||''});
 function amountFor(rows){
  const last=rows.slice(-MIN_OCCURRENCES),values=last.map(r=>Number(r.amount));
  const variable=new Set(values).size>1;
  return {variable,amount:variable?round(values.reduce((a,b)=>a+b,0)/values.length):values[values.length-1]};
 }
 // Occurrences prévues d'une règle autour d'une date (au plus une par échéance, la plus proche).
 function scheduledNear(rule,date){
  const frequency=rule.frequency||'mensuel',step=({mensuel:1,trimestriel:3,semestriel:6,annuel:12})[frequency],anchor=rule.anchor||rule.start;
  if(!step||!validDate(anchor))return null;
  const a=new Date(toTime(anchor)),d=new Date(toTime(date));
  const k0=Math.round(((d.getUTCFullYear()-a.getUTCFullYear())*12+d.getUTCMonth()-a.getUTCMonth())/step);
  let best=null;
  for(const k of [k0-1,k0,k0+1]){const due=engine().shiftDate(anchor,frequency,k);const g=gap(due,date);if(g<=toleranceFor(frequency)&&(!best||g<best.gap))best={due,gap:g}}
  return best;
 }
 function ignoredKeys(model){return new Set((model.recurrenceIgnored||[]).map(entry=>entry.key))}
 function detect(model){
  const ignored=ignoredKeys(model),latest=new Map(),groups=new Map();
  for(const row of model.rows||[]){
   if(!row.manual&&validDate(row.date)&&row.bank&&row.date>(latest.get(row.bank)||''))latest.set(row.bank,row.date);
   if(!eligible(model,row))continue;
   const key=groupKey(row);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row);
  }
  const proposals=[],attachments=[];
  const rules=Object.values(model.rules||{});
  // Une règle peut porter un autre nom que le libellé bancaire (« Netflix » / « CB NETFLIX.COM ») :
  // les opérations déjà liées indiquent aussi à quelle règle appartient un libellé.
  const ruleByLinkedLabel=new Map();
  for(const row of model.rows||[]){
   const id=linkedRule(model,row);if(!id||!model.rules?.[id])continue;
   const key=JSON.stringify([row.bank,labelKey(row.desc),Math.sign(Number(row.amount))]);
   if(!ruleByLinkedLabel.has(key))ruleByLinkedLabel.set(key,new Set());ruleByLinkedLabel.get(key).add(id);
  }
  for(const [key,rows] of groups){
   rows.sort((a,b)=>a.date.localeCompare(b.date)||String(a.id).localeCompare(String(b.id)));
   const [bank,,label,sign]=JSON.parse(key);
   const byName=rules.filter(rule=>rule.account===bank&&Math.sign(Number(rule.amount))===sign&&labelKey(rule.desc)===label);
   const matching=[...new Set([...byName,...[...(ruleByLinkedLabel.get(JSON.stringify([bank,label,sign]))||[])].map(id=>model.rules[id])])];
   if(matching.length){
    // Une récurrence existe déjà : proposer de lui rattacher les opérations tombant sur ses échéances.
    if(matching.length!==1)continue;
    const rule=matching[0],taken=new Set((model.rows||[]).filter(r=>linkedRule(model,r)===rule.id).map(r=>r.date)),byDue=new Map();
    for(const row of rows){
     if(ignored.has('row|'+row.id))continue;
     const near=scheduledNear(rule,row.date);if(!near||[...taken].some(date=>gap(date,near.due)<=toleranceFor(rule.frequency||'mensuel')))continue;
     const current=byDue.get(near.due);if(!current||near.gap<current.gap)byDue.set(near.due,{row,gap:near.gap});
    }
    const found=[...byDue.values()].map(x=>x.row).sort((a,b)=>a.date.localeCompare(b.date));
    if(found.length)attachments.push({key:'attach|'+rule.id,kind:'attach',ruleId:rule.id,account:bank,desc:rule.desc,frequency:rule.frequency||'mensuel',amountMode:rule.amountMode||'',evidence:found.map(evidence)});
    continue;
   }
   // Règle de l'utilisateur : un paiement récurrent revient une seule fois par mois, par trimestre ou par an.
   // Si le libellé revient plus souvent sur la durée de la série, ce n'est pas une récurrence
   // (courses, café…). Seule exception : des paiements jumeaux, le même jour et du même montant.
   let found=[];
   for(const frequency of FREQUENCIES){
    const tolerance=toleranceFor(frequency),used=new Set(),chains=[];
    for(const start of rows){
     if(used.has(start.id))continue;
     const chain=[start];let current=start;
     for(;;){
      const expected=engine().shiftDate(current.date,frequency,1);
      let next=null;
      for(const row of rows){
       if(used.has(row.id)||chain.includes(row)||row.date<=current.date)continue;
       const g=gap(row.date,expected);if(g<=tolerance&&(!next||g<next.gap))next={row,gap:g};
      }
      if(!next)break;chain.push(next.row);current=next.row;
     }
     if(chain.length<minimumFor(frequency))continue;
     for(const row of chain)used.add(row.id);
     chains.push(chain);
    }
    if(!chains.length)continue;
    const twins=chains.every(chain=>chain.length===chains[0].length&&chain.every((row,k)=>row.date===chains[0][k].date&&Number(row.amount)===Number(chains[0][k].amount)));
    const first=chains.map(c=>c[0].date).sort()[0],last=chains.map(c=>c[c.length-1].date).sort().pop();
    const extra=rows.some(row=>!used.has(row.id)&&row.date>=addDays(first,-tolerance)&&row.date<=addDays(last,tolerance));
    if(!twins||extra)continue;
    // Série arrêtée : une échéance attendue manque dans les relevés importés depuis.
    found=chains.filter(chain=>(latest.get(bank)||'')<=addDays(engine().shiftDate(chain[chain.length-1].date,frequency,1),tolerance)).map(chain=>({frequency,chain}));
    break;
   }
   found.sort((a,b)=>a.chain[a.chain.length-1].date.slice(8).localeCompare(b.chain[b.chain.length-1].date.slice(8)));
   found.forEach(({frequency,chain},index)=>{
    const id=key+'|'+frequency+'|'+index,last=chain[chain.length-1];
    proposals.push({key:id,kind:'new',account:bank,sourceAccount:last.sourceAccount||'',desc:last.desc||'',label,frequency,...amountFor(chain),evidence:chain.map(evidence),ignored:ignored.has(id)});
   });
  }
  const order=(a,b)=>a.account.localeCompare(b.account,'fr')||a.desc.localeCompare(b.desc,'fr');
  return {proposals:proposals.sort(order),attachments:attachments.sort(order)};
 }
 // Les preuves doivent toujours exister et rester libres : sinon relancer la détection.
 function fresh(model,item){
  const rows=new Map((model.rows||[]).map(r=>[r.id,r]));
  return item.evidence.every(e=>{const row=rows.get(e.id);return row&&row.date===e.date&&Number(row.amount)===e.amount&&!linkedRule(model,row)});
 }
 const link=(model,id,ruleId)=>{model.notes??={};model.notes[id]={...(model.notes[id]||{}),type:'recurrent',ruleId}};
 function accept(model,proposal,{id}={}){
  if(!fresh(model,proposal))throw Error('Les opérations ont changé : relance la détection.');
  const ruleId=id||'rec-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);
  const first=proposal.evidence[0],last=proposal.evidence[proposal.evidence.length-1];
  model.rules??={};
  model.rules[ruleId]={id:ruleId,account:proposal.account,desc:last.desc,amount:proposal.amount,frequency:proposal.frequency,start:first.date,anchor:last.date,end:'',...(proposal.variable?{amountMode:'moyenne3'}:{})};
  for(const e of proposal.evidence)link(model,e.id,ruleId);
  return model.rules[ruleId];
 }
 function attach(model,item){
  const rule=model.rules?.[item.ruleId];
  if(!rule)throw Error('Récurrence introuvable : relance la détection.');
  if(!fresh(model,item))throw Error('Les opérations ont changé : relance la détection.');
  for(const e of item.evidence)link(model,e.id,rule.id);
  // Comme un rattachement manuel : une règle à montant fixe suit la dernière opération.
  const last=item.evidence[item.evidence.length-1];
  if(last.date>=(rule.anchor||rule.start||'')){rule.anchor=last.date;if(rule.amountMode!=='moyenne3')rule.amount=last.amount}
  return rule;
 }
 function ignore(model,item,at=new Date().toISOString()){
  model.recurrenceIgnored=[...(model.recurrenceIgnored||[])];
  const keys=item.kind==='attach'?item.evidence.map(e=>'row|'+e.id):[item.key];
  for(const key of keys)if(!model.recurrenceIgnored.some(entry=>entry.key===key))model.recurrenceIgnored.push({key,desc:item.desc,account:item.account,frequency:item.frequency,at});
  return model.recurrenceIgnored;
 }
 function restore(model,index){
  const list=[...(model.recurrenceIgnored||[])];
  if(!Number.isInteger(index)||index<0||index>=list.length)throw Error('Proposition écartée introuvable');
  list.splice(index,1);model.recurrenceIgnored=list;return list;
 }
 function validateIgnored(input=[]){
  if(!Array.isArray(input)||input.some(entry=>!plain(entry)||typeof entry.key!=='string'||!entry.key))throw Error('Récurrences écartées invalides');
  return JSON.parse(JSON.stringify(input));
 }
 return Object.freeze({version,validate,labelKey,detect,accept,attach,ignore,restore,validateIgnored,fresh});
});
