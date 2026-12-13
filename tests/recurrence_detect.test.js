'use strict';
// 0.25.0 : détection des récurrences à la demande (Classer › Rapprochements).
const test=require('node:test');const assert=require('node:assert/strict');
global.QBudgetEngine=require('../src/engine.js');
const e=global.QBudgetEngine;
const rec=require('../src/recurrences.js');
const ann=require('../src/annotations.js');
let n=0;
const row=(date,desc,amount,bank='BPS')=>({id:'r'+(++n),bank,account:bank,sourceAccount:'Courant',date,desc,amount,currency:'EUR',nature:'actual'});
const model=rows=>({rows,notes:{},references:{},rules:{},accounts:[]});
const detect=m=>rec.detect(m);

test('libellé : les mots contenant des chiffres (dates, références) sont ignorés',()=>{
 assert.equal(rec.labelKey('PRLV SEPA EDF ECH/050326 REF 123456'),'prlv sepa edf ref');
 assert.equal(rec.labelKey('CARTE 05/03/26 NETFLIX CB*1234'),'carte netflix');
 assert.equal(rec.labelKey('12345'),'12345');
});
test('3 mois, même montant, même date ±3 jours (week-end) : récurrence mensuelle à montant fixe',()=>{
 const m=model([row('2026-08-05','PRLV FREE 0805',-19.99),row('2026-09-07','PRLV FREE 0709',-19.99),row('2026-10-05','PRLV FREE 0510',-19.99),row('2026-10-20','Autre',-5)]);
 const {proposals}=detect(m);
 assert.equal(proposals.length,1);const p=proposals[0];
 assert.equal(p.frequency,'mensuel');assert.equal(p.variable,false);assert.equal(p.amount,-19.99);assert.equal(p.evidence.length,3);
});
test('2 mois seulement : rien de proposé',()=>{
 const m=model([row('2026-09-05','Netflix',-15.99),row('2026-10-05','Netflix',-15.99)]);
 assert.equal(detect(m).proposals.length,0);
});
test('date qui dérive de plus de 3 jours : pas de série',()=>{
 const m=model([row('2026-08-05','Netflix',-15.99),row('2026-09-12','Netflix',-15.99),row('2026-10-05','Netflix',-15.99)]);
 assert.equal(detect(m).proposals.length,0);
});
test('montant variable : moyenne des 3 dernières, mode moyenne',()=>{
 const m=model([row('2026-07-12','EDF',-70),row('2026-08-12','EDF',-80),row('2026-09-12','EDF',-90),row('2026-10-12','EDF',-100)]);
 const p=detect(m).proposals[0];
 assert.equal(p.variable,true);assert.equal(p.amount,-90);assert.equal(p.evidence.length,4);
});
test('fin de mois : 31 janvier, 28 février, 31 mars reconnus',()=>{
 const m=model([row('2026-01-31','Loyer',-900),row('2026-02-28','Loyer',-900),row('2026-03-31','Loyer',-900)]);
 assert.equal(detect(m).proposals.length,1);
});
test('série arrêtée (échéance manquante depuis) : pas proposée',()=>{
 const m=model([row('2026-03-05','Ancien abonnement',-9.99),row('2026-04-05','Ancien abonnement',-9.99),row('2026-05-05','Ancien abonnement',-9.99),row('2026-10-25','Courses',-50)]);
 assert.equal(detect(m).proposals.length,0);
});
test('trimestriel détecté, mensuel prioritaire',()=>{
 const m=model([row('2026-01-16','Charges copro',-255),row('2026-04-16','Charges copro',-255),row('2026-07-16','Charges copro',-255),row('2026-10-16','Charges copro',-255)]);
 const p=detect(m).proposals;
 assert.equal(p.length,1);assert.equal(p[0].frequency,'trimestriel');
});
test('deux paiements identiques chaque mois : deux propositions jumelles, jamais fusionnées',()=>{
 const rows=[];for(const mo of ['08','09','10'])rows.push(row(`2026-${mo}-01`,'Ticket métro',-2.5),row(`2026-${mo}-01`,'Ticket métro',-2.5));
 const p=detect(model(rows)).proposals;
 assert.equal(p.length,2);assert.notEqual(p[0].key,p[1].key);
 assert.equal(new Set([...p[0].evidence,...p[1].evidence].map(x=>x.id)).size,6);
});
test('remboursements et débits du même libellé ne se mélangent pas ; transferts exclus',()=>{
 const rows=[row('2026-08-05','Mutuelle',-30),row('2026-09-05','Mutuelle',45),row('2026-10-05','Mutuelle',-30)];
 const t=[row('2026-08-10','Virement épargne',-100),row('2026-09-10','Virement épargne',-100),row('2026-10-10','Virement épargne',-100)];
 const m=model([...rows,...t]);for(const r of t)m.notes[r.id]={tags:['transfert_intercomptes']};
 assert.equal(detect(m).proposals.length,0);
});
test('accepter : crée la règle, lie les opérations, la prévision apparaît (moyenne)',()=>{
 const m=model([row('2026-08-12','EDF',-80),row('2026-09-12','EDF',-90),row('2026-10-12','EDF',-100)]);
 const p=detect(m).proposals[0];
 const rule=rec.accept(m,p,{id:'rule-edf'});
 assert.equal(rule.amountMode,'moyenne3');assert.equal(rule.anchor,'2026-10-12');assert.equal(rule.frequency,'mensuel');
 for(const x of p.evidence)assert.deepEqual(m.notes[x.id],{type:'recurrent',ruleId:'rule-edf'});
 const events=e.recurrenceEvents(m,'2026-10-25','2026-12-31','BPS').filter(x=>x.ruleId==='rule-edf');
 assert.deepEqual(events.map(x=>[x.date,x.amount]),[['2026-11-12',-90],['2026-12-12',-90]]);
 assert.equal(detect(m).proposals.length,0,'plus rien à proposer une fois lié');
 assert.throws(()=>rec.accept(m,p),/relance la détection/);
});
test('nouvelle occurrence : proposée au rattachement, la moyenne se recalcule',()=>{
 const m=model([row('2026-08-12','EDF',-80),row('2026-09-12','EDF',-90),row('2026-10-12','EDF',-100)]);
 rec.accept(m,detect(m).proposals[0],{id:'rule-edf'});
 m.rows.push(row('2026-11-13','EDF',-130),row('2026-11-20','EDF hors échéance',-1));
 const {attachments}=detect(m);
 assert.equal(attachments.length,1);assert.equal(attachments[0].evidence.length,1);assert.equal(attachments[0].evidence[0].date,'2026-11-13');
 rec.attach(m,attachments[0]);
 assert.equal(e.ruleAmount(m,'rule-edf','2026-11-30'),-106.67);
 assert.equal(m.rules['rule-edf'].anchor,'2026-11-13');
 assert.equal(detect(m).attachments.length,0);
});
test('règle à montant fixe existante : rattachement des opérations passées et nouvelles, montant suit la dernière',()=>{
 const m=model([row('2026-08-03','Loyer',-900),row('2026-09-03','Loyer',-900),row('2026-10-04','Loyer',-950)]);
 m.rules.loyer={id:'loyer',account:'BPS',desc:'Loyer',amount:-900,frequency:'mensuel',anchor:'2026-09-03',end:''};
 m.notes[m.rows[1].id]={ruleId:'loyer',type:'recurrent'};
 const {proposals,attachments}=detect(m);
 assert.equal(proposals.length,0);assert.deepEqual(attachments[0].evidence.map(x=>x.date),['2026-08-03','2026-10-04']);
 rec.attach(m,attachments[0]);
 assert.equal(m.rules.loyer.amount,-950);assert.equal(m.rules.loyer.anchor,'2026-10-04');
});
test('ignorer : survit à une nouvelle détection, rétablir la fait revenir',()=>{
 const m=model([row('2026-08-05','Netflix',-15.99),row('2026-09-05','Netflix',-15.99),row('2026-10-05','Netflix',-15.99)]);
 const p=detect(m).proposals[0];rec.ignore(m,p,'2026-12-13T10:00:00.000Z');
 assert.equal(detect(m).proposals[0].ignored,true);
 rec.restore(m,0);assert.equal(detect(m).proposals[0].ignored,false);
});
test('sauvegarde : récurrences écartées exportées et relues',()=>{
 const m=model([row('2026-08-05','Netflix',-15.99)]);m.tagCategories=[];
 m.recurrenceIgnored=[{key:'k1',desc:'Netflix',account:'BPS',frequency:'mensuel',at:'2026-12-13T10:00:00.000Z'}];
 const out=ann.exportObject(m);assert.deepEqual(out.recurrenceIgnored,m.recurrenceIgnored);
 assert.throws(()=>rec.validateIgnored([{key:''}]),/invalides/);
});
test('règles sans mode moyenne : prévisions inchangées ; une simulation de montant prime sur la moyenne',()=>{
 const m=model([row('2026-09-12','EDF',-80),row('2026-10-12','EDF',-100)]);
 m.rules.a={id:'a',account:'BPS',desc:'EDF',amount:-50,frequency:'mensuel',anchor:'2026-10-12',end:''};
 for(const r of m.rows)m.notes[r.id]={ruleId:'a',type:'recurrent'};
 assert.equal(e.recurrenceEvents(m,'2026-10-25','2026-11-30','BPS')[0].amount,-50);
 m.rules.a.amountMode='moyenne3';
 assert.equal(e.recurrenceEvents(m,'2026-10-25','2026-11-30','BPS')[0].amount,-90);
 assert.equal(e.forecast(m,'2026-10-25','2026-11-30','BPS',{rules:{a:{amount:-10}}}).events[0].amount,-10);
});
test('18 mois avec commerces fréquents (café, supermarché, pharmacie, boulangerie) : seuls les vrais paiements réguliers sont proposés',()=>{
 for(const start of [7,42,2024]){
  let seed=start;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  const rows=[],iso=t=>new Date(t).toISOString().slice(0,10);
  for(let t=Date.parse('2025-06-01');t<=Date.parse('2026-11-30');t+=86400000){
   const d=iso(t),dm=d.slice(8)+'/'+d.slice(5,7);
   if(new Date(t).getUTCDay()===6||rnd()<0.08)rows.push(row(d,'CB CARREFOUR '+dm,-Math.round(3000+rnd()*9000)/100));
   if(rnd()<0.75)rows.push(row(d,'CB CAFE DU COIN '+dm,-Math.round(200+rnd()*400)/100));
   if(rnd()<0.07)rows.push(row(d,'CB PHARMACIE '+dm,-Math.round(500+rnd()*3000)/100));
   if(rnd()<0.12)rows.push(row(d,'CB BOULANGERIE '+dm,-Math.round(100+rnd()*800)/100));
  }
  for(let k=0;k<18;k++){const ym=iso(Date.UTC(2025,5+k,1)).slice(0,8);
   rows.push(row(ym+'10','CB NETFLIX.COM '+k,-15.99),row(ym+'12','PRLV EDF REF '+(1000+k),-Math.round(6000+rnd()*4000)/100),row(ym+'01','Ticket métro',-2.5),row(ym+'01','Ticket métro',-2.5));}
  const found=detect(model(rows)).proposals.map(p=>rec.labelKey(p.desc)).sort();
  assert.deepEqual(found,['cb netflix.com','prlv edf ref','ticket métro','ticket métro'],'graine '+start);
 }
});
test('règle au nom différent du libellé bancaire : les nouvelles opérations vont au rattachement, pas à une deuxième récurrence',()=>{
 const m=model([row('2026-07-10','CB NETFLIX.COM',-15.99),row('2026-08-10','CB NETFLIX.COM',-15.99),row('2026-09-10','CB NETFLIX.COM',-15.99),row('2026-10-10','CB NETFLIX.COM',-15.99)]);
 m.rules.nf={id:'nf',account:'BPS',desc:'Netflix',amount:-15.99,frequency:'mensuel',anchor:'2026-07-10',end:''};
 m.notes[m.rows[0].id]={ruleId:'nf',type:'recurrent'};
 const {proposals,attachments}=detect(m);
 assert.equal(proposals.length,0);assert.equal(attachments.length,1);assert.equal(attachments[0].ruleId,'nf');assert.equal(attachments[0].evidence.length,3);
});
test('0.25.2 : plus d’une fois par mois sur la durée de la série → pas récurrent (sauf jumeaux)',()=>{
 const m=model([row('2026-08-10','CB AMAZON',-6.99),row('2026-09-10','CB AMAZON',-6.99),row('2026-09-22','CB AMAZON',-35),row('2026-10-10','CB AMAZON',-6.99)]);
 assert.equal(detect(m).proposals.length,0);
 const t=model([row('2026-08-01','Virement',-50),row('2026-08-01','Virement',-50),row('2026-09-01','Virement',-50),row('2026-09-01','Virement',-50),row('2026-10-01','Virement',-50),row('2026-10-01','Virement',-50)]);
 assert.equal(detect(t).proposals.length,2,'jumeaux : même jour, même montant');
 const notTwins=model([row('2026-08-01','Virement',-50),row('2026-08-15','Virement',-50),row('2026-09-01','Virement',-50),row('2026-09-15','Virement',-50),row('2026-10-01','Virement',-50),row('2026-10-15','Virement',-50)]);
 assert.equal(detect(notTwins).proposals.length,0,'deux fois par mois à des dates différentes : pas récurrent');
});
test('0.25.2 : annuel avec 2 occurrences, à 7 jours près ; même montant ou moyenne',()=>{
 const m=model([row('2025-10-15','Taxe foncière',-1150),row('2026-10-20','Taxe foncière',-1180),row('2026-11-20','Courses',-40)]);
 const p=detect(m).proposals;
 assert.equal(p.length,1);assert.equal(p[0].frequency,'annuel');assert.equal(p[0].amount,-1165);assert.equal(p[0].variable,true);
 const far=model([row('2025-10-01','Taxe foncière',-1150),row('2026-10-20','Taxe foncière',-1180)]);
 assert.equal(detect(far).proposals.length,0,'19 jours d’écart : hors tolérance');
 const once=model([row('2025-10-15','Assurance auto',-400),row('2025-12-03','Assurance auto',-30),row('2026-10-15','Assurance auto',-400)]);
 assert.equal(detect(once).proposals.length,0,'une autre opération du même libellé dans l’année : pas annuel');
});
