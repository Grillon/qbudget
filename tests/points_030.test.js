'use strict';
// 0.30.0 : virements jumeaux appariés à la main, estimation avant le premier import, CSV en ajout pour le CLI et le REPL.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const e=require('../src/engine.js'),tags=require('../src/tags.js'),transfers=require('../src/transfers.js'),visual=require('../src/visual-select.js'),repl=require('../src/repl.js');
const head='Date;Banque;Compte;Libellé;Montant;Devise\n',cli=path.join(__dirname,'../src/cli.js');
const load=(csv,ann={})=>e.mergeAnnotations(e.readCsv(head+csv),{notes:{},references:{},...ann});

test('jumeaux : choisir une paire tague ses deux lignes, la paire restante est alors proposée',()=>{
 const m=load('2026-11-01;BPS;C;Vers A;-200;EUR\n2026-11-01;Bourso;C;Vers B;-200;EUR\n2026-11-01;Qonto;C;Depuis A;200;EUR\n2026-11-01;Revolut;C;Depuis B;200;EUR');
 const [a,b,c,d]=m.rows,before=JSON.stringify(m),x=transfers.analyze(m);
 assert.equal(x.candidates.length,0);assert.equal(x.choices.length,2);assert.deepEqual(x.choices.find(k=>k.out.id===a.id).incoming.map(r=>r.id).sort(),[c.id,d.id].sort());
 const next=transfers.scan(transfers.pair(m,a.id,c.id)),tagged=id=>e.manualTagsFor(next,{id}).includes(transfers.tag);
 assert.equal(JSON.stringify(m),before,'modèle d’origine intact');
 assert.deepEqual([a,b,c,d].map(r=>tagged(r.id)),[true,false,true,false]);
 assert.deepEqual(next.transferBacklog.filter(k=>transfers.status(next,k)==='pending').map(k=>k.evidence.map(r=>r.id)),[[b.id,d.id]]);
 assert.throws(()=>transfers.pair(m,a.id,b.id),/appariées/);assert.throws(()=>transfers.pair(next,a.id,c.id),/appariées/);
});
test('jumeaux : une identité bancaire encore à rapprocher n’est pas proposée',()=>{
 const m=load('2026-11-01;BPS;C;Vers A;-200;EUR\n2026-11-01;Qonto;C;Depuis A;200;EUR\n2026-11-01;Revolut;C;Depuis B;200;EUR');
 m.bankIdentities.find(x=>x.id===m.rows[1].id).pendingMatch={candidates:[],reason:'ambigu'};
 assert.deepEqual(transfers.analyze(m).choices.map(c=>c.incoming.map(r=>r.id)),[[m.rows[2].id]]);
});
test('avant le premier import : seules les récurrences déjà présentes au début, sans effet sur soldes et audit',()=>{
 const m=load('2026-06-03;BPS;C;Loyer;-500;EUR\n2026-07-03;BPS;C;Loyer;-520;EUR\n2026-09-10;BPS;C;Nouveau;-9;EUR',{references:{BPS:{date:'2026-09-30',balance:0}},rules:{l:{id:'l',account:'BPS',desc:'Loyer',amount:-520,frequency:'mensuel',anchor:'2026-07-03'},n:{id:'n',account:'BPS',desc:'Nouveau',amount:-9,frequency:'mensuel',anchor:'2026-09-10'}}});
 m.tagCategories=tags.defaults();m.notes={[m.rows[0].id]:{ruleId:'l',tags:['logement']},[m.rows[1].id]:{ruleId:'l'},[m.rows[2].id]:{ruleId:'n'}};
 const p=e.pastPreview(m,'2026-04-01');
 assert.deepEqual(p.map(r=>[r.date,r.amount,r.tags[0]]),[['2026-04-03',-500,'logement'],['2026-05-03',-500,'logement']]);
 assert.deepEqual(e.pastPreview(m,''),[]);
 const o={at:'2026-09-30',until:'2026-09-30',from:'2026-04-01'},off=visual.analysisRows(m,o),on=visual.analysisRows(m,{...o,past:true});
 assert.equal(off.rows.length,3);assert.equal(on.rows.length,5);assert.equal(on.pastCount,2);assert.equal(on.actualCount,3);
 assert.ok(!e.auditOperations(m,{at:'2026-01-01',until:'2026-09-30'}).some(r=>r.identifiant.startsWith('past:')));
});
test('CLI et REPL : plusieurs CSV s’ajoutent, une ligne identique compte une fois, aucun fichier modifié',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qbudget-csv-')),f=n=>path.join(dir,n);
 try{
  fs.writeFileSync(f('a.csv'),head+'2026-09-01;BPS;C;Un;-10;EUR\n2026-09-02;BPS;C;Deux;-20;EUR');
  fs.writeFileSync(f('b.csv'),head+'2026-09-02;BPS;C;Deux;-20;EUR\n2026-09-05;Qonto;C;Trois;100;EUR');
  fs.writeFileSync(f('n.json'),JSON.stringify({version:3,notes:{},references:{BPS:{date:'2026-08-31',balance:100},Qonto:{date:'2026-08-31',balance:0}},rules:{}}));
  const {model,messages}=repl.loadModel([f('a.csv'),f('b.csv')],f('n.json'));
  assert.equal(model.rows.length,3);assert.match(messages[0],/1 ajoutée\(s\), 1 reconnue/);
  const r=spawnSync(process.execPath,[cli,'balance','--csv',f('a.csv'),'--csv',f('b.csv'),'--annotations',f('n.json'),'--at','2026-09-30','--json'],{cwd:dir,encoding:'utf8'});
  assert.equal(r.status,0,r.stderr);assert.equal(JSON.parse(r.stdout).balance,170);assert.match(r.stderr,/reconnue/);
  const i=spawnSync(process.execPath,[cli,'repl','--csv',f('a.csv'),'--annotations',f('n.json')],{cwd:dir,encoding:'utf8',input:`import ${f('b.csv')}\nbalance 2026-09-30\nreload\nstatus\nquit\n`});
  assert.match(i.stdout,/1 ajoutée/);assert.match(i.stdout,/170,00/);assert.match(i.stdout,/3 opérations \|/);
  assert.deepEqual(fs.readdirSync(dir).sort(),['a.csv','b.csv','n.json']);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
