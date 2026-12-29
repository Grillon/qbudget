'use strict';
// 0.31.0 : « Export complet des données » de Qonto. Données fictives.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const normalize=require('../src/normalize.js'),e=require('../src/engine.js'),cfg=require('../banques.json');
const text=fs.readFileSync(path.join(__dirname,'fixtures/qonto_exemple.csv'),'utf8');
const run=(content,name='qonto.csv')=>normalize.normalizeFiles([{name,content}],cfg);
test('Qonto : date de valeur locale, montant signé, contrepartie ; en cours ignorée et comptée',async()=>{
 const r=await run(text);
 assert.deepEqual(r.sources,[{name:'qonto.csv',banque:'Qonto',count:3,ignored:1,badVat:0}]);
 assert.deepEqual(e.readCsv(r.csv).map(x=>[x.date,x.bank,x.sourceAccount,x.desc,x.amount,x.category]).sort(),[['2026-11-03','Qonto','Compte principal','LOGICIEL EXEMPLE',-12.5,'Outils'],['2026-11-03','Qonto','Compte principal','LOGICIEL EXEMPLE',-12.5,'Outils'],['2026-11-05','Qonto','Compte principal','CLIENT EXEMPLE',1200,'Outils']]);
 assert.equal(r.duplicates,0,'deux paiements identiques, deux identifiants : pas de doublon');
 assert.ok(e.readCsv(r.csv).every(x=>/^exemple-1-transaction-/.test(x.bankReference)));
});
test('Qonto : du 1er au 3 puis tout le mois, sans doublon ; l’opération en cours entre une fois réglée',async()=>{
 const lines=text.trim().split('\n'),read=async t=>e.readCsv((await run(t)).csv),empty={rows:[],notes:{},references:{},rules:{},accounts:[]};
 const first=e.mergeBankRows(empty,await read(lines.slice(0,3).join('\n'))).model;assert.equal(first.rows.length,2);
 const settled=lines[4].replace('En cours;;;','Exécuté;07-11-2026 08:00:00;07-11-2026 09:00:00;');
 const next=e.mergeBankRows(first,await read([...lines.slice(0,4),settled].join('\n')));
 assert.equal(next.model.rows.length,4);assert.equal(next.log.recognized,2);assert.equal(next.log.review,0);
});
test('Qonto : autres taux de TVA acceptés ; relevé entièrement en cours expliqué',async()=>{
 assert.equal((await run(text.replace('(20.0 %)','(5.5 %)').replace('(20.0 % HT)','(5.5 % HT)'))).rows.length,3);
 const l=text.trim().split('\n');await assert.rejects(run([l[0],l[4]].join('\n')),/encore en cours/);
});
// 0.31.1 : relevé de compte (montant sans signe, sens à part).
const statement=fs.readFileSync(path.join(__dirname,'fixtures/qonto_releve_exemple.csv'),'utf8');
test('relevé Qonto : le sens donne le signe, libellé de repli, soldes lus',async()=>{
 const r=await run(statement),rows=e.readCsv(r.csv);
 assert.equal(r.sources[0].banque,'Qonto');assert.equal(r.duplicates,0);
 assert.deepEqual(rows.map(x=>[x.date,x.bank,x.sourceAccount,x.desc,x.amount,x.currency]),[['2026-11-01','Qonto','Compte principal','Frais de dossier',-100,'EUR'],...Array(2).fill(['2026-11-02','Qonto','Compte principal','Logiciel Exemple',-12.5,'EUR']),['2026-11-05','Qonto','Compte principal','Client Exemple',1200,'EUR']]);
 assert.deepEqual(r.rows.map(x=>x.montant),['-100','-12.5','-12.5','1200']);assert.equal(r.rows[0].solde,'1000.5');
});
test('relevé Qonto : sens inconnu ou absent refusé, jamais deviné',async()=>{
 for(const side of ['','autre'])await assert.rejects(run(statement.replace(',credit,',','+side+',')),x=>/sens inconnu/.test(x.details[0]));
});
test('relevé Qonto : un relevé plus long ajoute seulement les nouvelles opérations',async()=>{
 const l=statement.trim().split('\n'),read=async t=>e.readCsv((await run(t)).csv);
 const first=e.mergeBankRows({rows:[],notes:{},references:{},rules:{},accounts:[]},await read([l[0],l[3],l[4]].join('\n'))).model;
 const next=e.mergeBankRows(first,await read(statement));
 assert.equal(first.rows.length,2);assert.equal(next.log.recognized,2);assert.equal(next.model.rows.length,4);
});
