'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const engine=require('../src/engine.js');
const header='Date;Banque;Compte;Libellé;Montant;Devise;Identifiant;Référence bancaire\n';
const line=(desc,amount,ref)=>`2026-11-01;BPS;Courant;${desc};${amount};EUR;;${ref||''}`;
const csv=(...rows)=>header+rows.join('\n');
const deferred=(m,text)=>engine.reimportBankRows(m,engine.readCsv(text),()=> 'defer');
function history(tagsA,tagsB){
 const m=engine.mergeAnnotations(engine.readCsv(csv(line('Courses','-25,00','A'),line('Courses','-25,00','B'),line('Péage','-2,50','P1'),line('Péage','-2,50','P2'))),{});
 m.notes[m.rows[0].id]={tags:tagsA};m.notes[m.rows[1].id]={tags:tagsB};
 m.notes[m.rows[2].id]={tags:['peage']};m.notes[m.rows[3].id]={tags:['autoroute']};
 return m;
}

test('rapprochements sans risque : candidats aux annotations identiques repris, surplus confirmé distinct',()=>{
 const m=history(['courses'],['courses']);
 const imported=deferred(m,csv(line('Courses','-25,00'),line('Courses','-25,00'),line('Courses','-25,00')));
 assert.equal(engine.pendingBankMatches(imported).length,3);
 assert.ok(engine.pendingBankMatches(imported).every(issue=>engine.safeBankMatchChoice(imported,issue)!==null));
 const before=JSON.stringify(imported);
 const result=engine.resolveSafeBankMatches(imported);
 assert.equal(JSON.stringify(imported),before,'le modèle d’origine n’est pas modifié');
 assert.equal(result.attached,2);assert.equal(result.distinct,1);assert.equal(result.skipped,0);assert.equal(result.remaining,0);
 const courses=result.model.rows.filter(r=>r.desc==='Courses');
 assert.equal(courses.length,3);
 assert.deepEqual(courses.map(r=>engine.manualTagsFor(result.model,r).join('|')).sort(),['','courses','courses']);
 assert.equal(engine.totalBalance(result.model,'2026-11-02'),engine.totalBalance(imported,'2026-11-02'),'montants inchangés');
});

test('rapprochements sans risque : annotations différentes laissées au choix manuel',()=>{
 const m=history(['premier'],['second']);
 const imported=deferred(m,csv(line('Courses','-25,00'),line('Courses','-25,00')));
 assert.ok(engine.pendingBankMatches(imported).every(issue=>engine.safeBankMatchChoice(imported,issue)===null));
 const result=engine.resolveSafeBankMatches(imported);
 assert.equal(result.attached+result.distinct,0);assert.equal(result.remaining,2);
 assert.equal(JSON.stringify(result.model),JSON.stringify(imported));
});

test('rapprochements sans risque : une note propre différente de celle des candidats bloque le traitement',()=>{
 const m=history(['courses'],['courses']);
 const imported=deferred(m,csv(line('Courses','-25,00'),line('Courses','-25,00')));
 const first=engine.pendingBankMatches(imported)[0];imported.notes[first.id]={tags:['saisie récente']};
 assert.equal(engine.safeBankMatchChoice(imported,first),null);
 const result=engine.resolveSafeBankMatches(imported);
 assert.equal(result.attached,1);assert.equal(result.remaining,1);
 assert.equal(engine.pendingBankMatches(result.model)[0].id,first.id);
 assert.deepEqual(result.model.notes[first.id],{tags:['saisie récente']});
});

test('rapprochements sans risque : limité à une liste d’identifiants (un groupe)',()=>{
 const m=history(['courses'],['courses']);
 m.notes[m.rows[3].id]={tags:['peage']};
 const imported=deferred(m,csv(line('Courses','-25,00'),line('Courses','-25,00'),line('Péage','-2,50'),line('Péage','-2,50')));
 const tolls=engine.pendingBankMatches(imported).filter(issue=>issue.row.desc==='Péage').map(issue=>issue.id);
 assert.equal(tolls.length,2);
 const result=engine.resolveSafeBankMatches(imported,tolls);
 assert.equal(result.attached,2);assert.equal(result.remaining,2);
 assert.ok(engine.pendingBankMatches(result.model).every(issue=>issue.row.desc==='Courses'));
});

test('rapprochements sans risque : le traitement groupé donne le même résultat que le traitement un par un',()=>{
 const m=history(['courses'],['courses']);m.notes[m.rows[3].id]={tags:['peage']};
 const imported=deferred(m,csv(line('Courses','-25,00'),line('Péage','-2,50'),line('Courses','-25,00'),line('Courses','-25,00'),line('Péage','-2,50')));
 let sequential=imported;
 for(;;){
  const issue=engine.pendingBankMatches(sequential).find(i=>engine.safeBankMatchChoice(sequential,i)!==null);
  if(!issue)break;sequential=engine.resolveBankMatch(sequential,issue.id,engine.safeBankMatchChoice(sequential,issue));
 }
 const batch=engine.resolveSafeBankMatches(imported).model;
 const signature=x=>JSON.stringify([x.rows.map(r=>[r.id,!!r.identityConfirmed]).sort(),Object.entries(x.notes).sort(),x.bankIdentities.map(e=>[e.id,[...e.aliases].sort(),!!e.pendingMatch]).sort()]);
 assert.equal(signature(batch),signature(sequential));
});
