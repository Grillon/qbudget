'use strict';
// 0.32.0 : TVA par opération, importée ou saisie, et relevé de TVA de la société. Données inventées.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const e=require('../src/engine.js'),annotations=require('../src/annotations.js'),normalize=require('../src/normalize.js');
const config=JSON.parse(fs.readFileSync(path.join(__dirname,'../banques.json'),'utf8'));
const mission=(extra={})=>e.validateMission({label:'Mission',account:'Compte pro',tjm:500,start:'2026-10',end:'2026-12',defaultDays:20,invoiceDay:20,paymentDays:30,paymentMode:'net',covers:'current',vatDay:20,...extra});
const row=(id,bank,date,amount,desc=id,extra={})=>({id,bank,account:bank,date,amount,desc,currency:'EUR',nature:'actual',...extra});
const model=(rows=[],notes={},extra={})=>({rows,notes,references:{},rules:{},accounts:['Compte pro','Compte perso'],excludedAccounts:[],labelAssociations:[],tagCategories:[],accountEntities:{'Compte pro':'SASU','Compte perso':'Perso'},...extra});
const tag=(...tags)=>({tags,tag:tags[0]});
const period=(s,key)=>s.periods.find(p=>p.start.startsWith(key));

test('saisie : montant, taux, vide et refus',()=>{
 assert.equal(e.parseVat('3,60',-21.6),3.6);assert.equal(e.parseVat('20 %',-120),20);assert.equal(e.parseVat('5,5%',-105.5),5.5);
 assert.equal(e.parseVat('',-10),null);assert.equal(e.parseVat('0',-10),0);
 for(const bad of ['abc','-2','%','130 %','11'])assert.throws(()=>e.parseVat(bad,-10),/TVA/);
});
test('la saisie l’emporte sur l’import, 0 exclut, sans saisie l’import revient',()=>{
 const r=row('a','Compte pro','2026-10-02',-120,'a',{vat:20});
 assert.equal(e.vatOf(model([r]),r),20);assert.equal(e.vatOf(model([r],{a:{vat:5}}),r),5);assert.equal(e.vatOf(model([r],{a:{vat:0}}),r),0);assert.equal(e.vatOf(model([row('b','x','2026-10-02',-1)]),{id:'b'}),null);
});
test('relevé : société comptée, perso ignoré sauf achats à se faire rembourser',()=>{
 const rows=[row('achat','Compte pro','2026-10-02',-120),row('vente','Compte pro','2026-10-03',600),row('avoir','Compte pro','2026-10-04',12),
  row('courses','Compte perso','2026-10-05',-60),row('frais','Compte perso','2026-10-06',-24),row('retour','Compte pro','2026-10-20',-24),row('recu','Compte perso','2026-10-20',24),
  row('materiel','Compte perso','2026-10-07',-240),row('apport','Compte perso','2026-10-08',-1000),row('sansTva','Compte pro','2026-10-09',-9),row('fraisSans','Compte perso','2026-10-10',-15),row('charges','Compte pro','2026-10-11',-80)];
 const notes={achat:{vat:20},vente:{vat:100},avoir:{...tag('remboursement_achat'),vat:2},courses:{vat:10},frais:{...tag('noteDeFrais'),vat:4},retour:{...tag('noteDeFrais'),vat:4},recu:{...tag('noteDeFrais'),vat:4},
  materiel:{...tag('CCA_apport'),vat:40},apport:tag('CCA_apport'),fraisSans:tag('payéPerso'),charges:tag('urssaf')};
 const s=e.vatStatement(model(rows,notes,{mission:mission({start:'2027-01',end:'2027-01'})}),'2026-10-31','2026-10-31'),p=period(s,'2026-10');
 assert.deepEqual([p.collected,p.deductible,p.payable],[100,62,38]);
 assert.deepEqual(s.missing.map(i=>i.id),['fraisSans','sansTva'],'virement d’apport et charges sociales jamais réclamés');
});
test('facture de mission reçue avec sa TVA : comptée une seule fois',()=>{
 const base=model([],{},{mission:mission()}),inv=e.missionSchedule(base)[0];
 const paid={...base,rows:[row('v','Compte pro',inv.paymentDate,inv.ttc,'v',{vat:inv.vat})]};
 const total=m=>e.vatStatement(m,'2027-03-31','2027-03-31').periods.reduce((t,p)=>t+p.collected,0);
 assert.equal(total(paid),total(base));assert.equal(total(base),6000);
});
test('crédit reporté : jamais de versement négatif, même chiffre en prévision',()=>{
 const m=model([row('ordi','Compte pro','2026-10-05',-15000)],{ordi:{vat:2500}},{mission:mission()});
 const s=e.vatStatement(m,'2026-10-31','2027-03-31'),paid=s.periods.filter(p=>p.payable);
 assert.equal(period(s,'2026-10').credit,2500);assert.deepEqual(s.periods.map(p=>p.payable),[0,0,1500,2000]);assert.equal(s.periods[1].creditUsed,2000);
 const f=e.forecast(m,'2026-10-31','2027-03-31','Compte pro').events.filter(x=>x.mission==='tva');
 assert.deepEqual(f.map(x=>[x.date,-x.amount]),paid.map(p=>[p.dueDate,p.payable]));assert.ok(f.every(x=>x.amount<0));
});
test('la TVA ne dépend pas du compte affiché et ne touche pas les soldes',()=>{
 const m=model([row('frais','Compte perso','2026-11-20',-120)],{frais:{...tag('noteDeFrais'),vat:20}},{mission:mission()}),before=JSON.stringify(m);
 const vat=scope=>e.forecast(m,'2026-11-21','2027-03-31',scope).events.filter(x=>x.mission==='tva').reduce((t,x)=>t+x.amount,0);
 assert.equal(vat('Compte pro'),vat(''));assert.equal(vat('Compte pro'),-5980);assert.equal(JSON.stringify(m),before);
});
test('trimestre et point de départ',()=>{
 const m=model([row('vieux','Compte pro','2026-09-05',-120),row('neuf','Compte pro','2026-10-05',-60),row('vente','Compte pro','2026-12-05',1200)],{vieux:{vat:20},neuf:{vat:10},vente:{vat:200}},{mission:mission({vatFrequency:'trimestriel',start:'2027-06',end:'2027-06'}),vat:e.validateVat({startDate:'2026-10-01',startCredit:'50,00'})});
 const s=e.vatStatement(m,'2026-12-31','2026-12-31');assert.equal(s.periods.length,1);assert.deepEqual([s.periods[0].creditUsed,s.periods[0].payable,s.periods[0].dueDate],[50,140,'2027-01-20']);
 assert.equal(e.validateVat({}),null);assert.throws(()=>e.validateVat({startCredit:5}),/Date/);assert.throws(()=>e.validateVat({startDate:'2026-10-01',startCredit:-5}),/Crédit/);
});

const head='account,Date,amount_value,side,Counterparty,Description,running_balance',vatHead=head+',VAT Amount,net_amount,vat_completeness';
const parse=async text=>{const out=await normalize.normalizeFiles([{name:'releve.csv',content:text}],config);return {out,rows:e.readCsv(out.csv)}};
test('import : TVA lue, état inconnu ou total incohérent laissés à renseigner',async()=>{
 const {out,rows}=await parse([vatHead,'Compte principal,2026-10-02,12.00,debit,Fournisseur A,Achat,988.00,2.000000,10.00,filled_in','Compte principal,2026-10-03,30.00,debit,Fournisseur B,Achat,958.00,5.00,25.00,missing','Compte principal,2026-10-04,24.00,debit,Fournisseur C,Achat,934.00,9.00,20.00,filled_in','Compte principal,2026-10-05,10.00,debit,Fournisseur D,Achat,924.00,0,10.00,filled_in'].join('\n'));
 const by=Object.fromEntries(rows.map(r=>[r.date,r.vat]));
 assert.deepEqual(by,{'2026-10-02':2,'2026-10-03':undefined,'2026-10-04':undefined,'2026-10-05':0});assert.equal(out.sources[0].badVat,1);
});
test('réimport avec TVA : rien d’ajouté, TVA complétée, tags et saisie conservés',async()=>{
 const lines=['Compte principal,2026-10-02,12.00,debit,Fournisseur A,Achat,988.00','Compte principal,2026-10-03,24.00,debit,Fournisseur B,Achat,964.00'];
 const empty=model(),first=e.mergeBankRows(empty,(await parse([head,...lines].join('\n'))).rows,{source:'a.csv'}).model;assert.equal(first.rows.length,2);
 const [a,b]=['2026-10-02','2026-10-03'].map(d=>first.rows.find(r=>r.date===d));first.notes[a.id]=tag('materiel');first.notes[b.id]={vat:1};
 const before=JSON.stringify(first),again=e.mergeBankRows(first,(await parse([vatHead,lines[0]+',2.00,10.00,filled_in',lines[1]+',4.00,20.00,filled_in'].join('\n'))).rows,{source:'b.csv'});
 assert.equal(again.log.added.length,0);assert.equal(again.log.vatUpdated,2);assert.equal(again.model.rows.length,2);
 const of=r=>e.vatOf(again.model,again.model.rows.find(x=>x.id===r.id));assert.deepEqual([of(a),of(b)],[2,1]);assert.deepEqual(again.model.notes[a.id].tags,['materiel']);
 assert.equal(JSON.stringify(first),before,'modèle d’origine intact');
});
test('sauvegarde complète et annotations : TVA et point de départ conservés',()=>{
 const m=model([row('a','Compte pro','2026-10-02',-120,'a',{vat:20,manual:true})],{a:{vat:7}},{vat:e.validateVat({startDate:'2026-10-01',startCredit:5})});
 const raw=JSON.parse(JSON.stringify(annotations.exportObject(m)));assert.deepEqual(raw.vat,{startDate:'2026-10-01',startCredit:5});assert.equal(raw.notes.a.vat,7);
 const cli=e.mergeAnnotations(m.rows,raw);assert.deepEqual(cli.vat,raw.vat);assert.equal(cli.notes.a.vat,7);
});
test('import : identifiant et statut lus, lignes non terminées ou TVA illisible sans blocage',async()=>{
 const h=vatHead+',ID,Status',l=(id,tail)=>`Compte principal,2026-10-02,12.000000,debit,Fournisseur A,,${tail},${id}`;
 const {out,rows}=await parse([h,l('id-1,completed','988.000000,2.000000,10.000000,filled_in'),l('id-2,completed','976.000000,null,null,missing'),l('id-3,pending','null,,,missing'),l('id-4,declined','null,,,missing')].join('\n'));
 assert.deepEqual(rows.map(r=>[r.bankReference,r.vat]).sort(),[['id-1',2],['id-2',undefined]]);assert.equal(out.sources[0].ignored,2);assert.equal(out.duplicates,0,'deux paiements identiques, deux identifiants');
 const old=e.mergeBankRows(model(),(await parse([head,'Compte principal,2026-10-02,12.00,debit,Fournisseur A,,988.00'].join('\n'))).rows).model;
 const next=e.mergeBankRows(old,rows.filter(r=>r.bankReference==='id-1'));assert.equal(next.log.recognized,1);assert.equal(next.model.rows.length,1);assert.equal(next.model.rows[0].vat,2);
});
test('import : l’export complet de Qonto donne aussi la TVA, en valeur positive',async()=>{
 const lines=fs.readFileSync(path.join(__dirname,'fixtures/qonto_exemple.csv'),'utf8').trim().split('\n'),cells=lines[1].split(';'),head=lines[0].split(';');
 cells[head.indexOf('Montant total de la TVA')]='-2,08';cells[head.indexOf('Montant total (HT)')]='-10,42';
 const {rows}=await parse([lines[0],cells.join(';'),lines[2]].join('\n'));
 assert.deepEqual(rows.map(r=>[r.amount,r.vat]).sort((a,b)=>(b[1]||0)-(a[1]||0)),[[-12.5,2.08],[-12.5,undefined]]);
});
