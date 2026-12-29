#!/usr/bin/env node
'use strict';
// Filet de non-régression de l'interface (Firefox WebDriver BiDi, sans bibliothèque).
// 1. Chiffres de référence : les montants affichés et les données des graphiques, sur la démo
//    et dans plusieurs situations (période, prévision, tags, compte), doivent rester identiques.
//    Les montants sont relus quel que soit leur format : un changement de libellé ou de format ne
//    les modifie pas, un changement de calcul si.
//    GOLDEN_UPDATE=1 réécrit tests/fixtures/ui_golden.json (à faire seulement si un calcul change exprès).
// 2. Langue : aucun format anglais ni mot banni dans le texte visible de chaque écran.
//    GUARD_LANG=report liste les écarts sans échouer.
const fs=require('node:fs'),path=require('node:path'),net=require('node:net'),{spawn}=require('node:child_process'),{once}=require('node:events');
const {startServer}=require('./serve.js');
const root=path.resolve(__dirname,'..'),goldenFile=path.join(root,'tests/fixtures/ui_golden.json');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function freePort(){const s=net.createServer();s.listen(0,'127.0.0.1');await once(s,'listening');const p=s.address().port;await new Promise(r=>s.close(r));return p}

// Relevé effectué dans la page : uniquement des nombres, indépendants des libellés.
const MEASURE=`
 const amounts=t=>(String(t||'').match(/[−-]?\\d{1,3}(?:[\\s\\u00a0\\u202f.,]\\d{3})*(?:[.,]\\d{2})(?=\\s*€)/g)||[]).map(x=>{x=x.replace(/[\\s\\u00a0\\u202f]/g,'').replace('−','-');const dec=x.slice(-3,-2);x=x.slice(0,-3).replace(/[.,]/g,'')+'.'+x.slice(-2);return Math.round(Number(x)*100)/100});
 const vis=id=>{const e=$(id);return !!e&&e.getClientRects().length>0&&!e.closest('details:not([open]) > :not(summary)')};
 const r2=n=>Math.round(Number(n)*100)/100;
 const sum=a=>r2((a||[]).reduce((s,v)=>s+(Number(v)||0),0));
 const plot=id=>{if(!vis(id))return null;const d=$(id).data||[];return d.map(t=>{const v=t.values||t.y||[];return {n:v.length,sum:sum(v),max:v.length?r2(Math.max(...v.map(Number).filter(Number.isFinite))):null,x0:t.x?.[0]??null,x1:t.x?.[t.x.length-1]??null}})};
 const sun=(id='sunburstChart')=>{if(!vis(id))return null;const t=($(id).data||[])[0];if(!t)return [];const rootIndex=t.parents.findIndex(p=>p==='');return {nodes:t.values.length,root:r2(t.values[rootIndex]),leaves:sum(t.values.filter((v,i)=>!t.ids.some(id=>t.parents[t.ids.indexOf(id)]===t.ids[i])))}};
 const out={};
 for(const id of ['balance','projection','minBalance','filteredInfo','periodInfo','analysisScopeInfo','editorCount','tableInfo'])if(vis(id))out[id]=amounts($(id).textContent);
 for(const id of ['chart','flowsChart','donutChart','donutIncomeChart'])if(vis(id))out[id]=plot(id);
 const s=sun();if(s)out.sunburst=s;
 const si=sun('sunburstIncomeChart');if(si)out.sunburstIncome=si;
 if(vis('editorCount'))out.journalRows=document.querySelectorAll('#editorJournal tbody tr').length;
 if(vis('rows'))out.analysisRows=document.querySelectorAll('#rows > tr, #rows > tbody > tr').length;
 out.tableRows=[...document.querySelectorAll('main tbody tr')].filter(t=>t.getClientRects().length).length;
 return out;`;

// Écarts de langue et de format interdits dans le texte visible (axes des graphiques compris).
const LANG=`
 const vis=e=>e&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden';
 const rules=[
  ['date ISO',/\\b\\d{4}-\\d{2}-\\d{2}\\b/],
  ['mois anglais',/\\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\\b/],
  ['décimale à point',/\\d\\.\\d+\\s*(€|%)/],
  ['milliers à virgule',/(^|[^\\d,])[1-9]\\d{0,2},\\d00(?![\\d,%])/],
  ['FORECAST',/\\bFORECAST\\b/],
  ['écriture → opération',/\\bécritures?\\b/i],
  ['élément → opération',/\\béléments?\\b/i],
  ['flottante → à dater',/\\bflottantes?\\b/i],
  ['en attente → à dater',/\\ben attente\\b/i],
  ['Nature → Réalisé / Prévu',/\\bNature\\b/],
  ['État → Réalisé / Prévu',/^État$/],
  ['Type → Périodicité',/^Type$/]
 ];
 const found=new Map();
 const add=(rule,text)=>{const list=found.get(rule)||[];if(list.length<4&&!list.includes(text))list.push(text);found.set(rule,list)};
 const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;
 while(n=walker.nextNode()){
  const p=n.parentElement;if(!p||p.closest('script,style,code,pre,[data-guard-ignore]')||!vis(p))continue;
  const t=n.textContent.replace(/\\s+/g,' ').trim();if(!t)continue;
  for(const [rule,re] of rules)if(re.test(t))add(rule,t.slice(0,80));
 }
 for(const e of document.querySelectorAll('[title],[placeholder],[aria-label],[data-title]'))if(vis(e)||e.closest('.modebar')){
  for(const attr of ['title','placeholder','aria-label','data-title']){const t=e.getAttribute(attr);if(!t)continue;
   for(const [rule,re] of rules.slice(4))if(re.test(t))add(rule,attr+': '+t.slice(0,70));
   if(/^(Zoom in|Zoom out|Pan|Reset|Autoscale|Download|Box Select|Lasso|Toggle|Compare|Show closest|Produced with)/.test(t))add('infobulle anglaise',t.slice(0,60));
  }
 }
 return Object.fromEntries(found);`;

async function main(){
 const profile=fs.mkdtempSync(path.join(root,'.qbudget-guard-'));
 let server,child,ws;const pend=new Map();
 try{
  server=await startServer({port:0});const port=await freePort();
  child=spawn(process.env.FIREFOX_BIN||'firefox',['--headless','--no-remote','--profile',profile,'--remote-debugging-port',String(port),'about:blank'],{cwd:root,env:{...process.env,MOZ_CRASHREPORTER_DISABLE:'1'}});
  for(let i=0;i<150&&!ws;i++){try{ws=await new Promise((res,rej)=>{const w=new WebSocket(`ws://127.0.0.1:${port}/session`);const t=setTimeout(()=>{w.close();rej()},500);w.onopen=()=>{clearTimeout(t);res(w)};w.onerror=()=>{clearTimeout(t);rej()}})}catch{await delay(200)}}
  if(!ws)throw Error('Firefox inaccessible');
  let seq=0;ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pend.has(m.id)){const p=pend.get(m.id);pend.delete(m.id);m.type==='error'?p.rej(Error(m.message)):p.res(m.result)}};
  const send=(method,params={})=>new Promise((res,rej)=>{const id=++seq;pend.set(id,{res,rej});ws.send(JSON.stringify({id,method,params}))});
  await send('session.new',{capabilities:{}});const {context}=await send('browsingContext.create',{type:'tab'});
  await send('browsingContext.setViewport',{context,viewport:{width:1400,height:900}});
  const ev=async b=>{const r=await send('script.evaluate',{expression:`(async()=>{const v=await(async()=>{${b}})();return JSON.stringify(v??null)})()`,target:{context},awaitPromise:true});if(r.type!=='success')throw Error(JSON.stringify(r.exceptionDetails));return JSON.parse(r.result.value)};
  const settle=()=>delay(450);
  await send('browsingContext.navigate',{context,url:`http://127.0.0.1:${server.address().port}/?smoke=1`,wait:'complete'});
  await ev(`window.confirm=()=>true;window.alert=()=>{};`);
  await ev(`$('viewImports').click();$('sample').click();`);await delay(900);

  const figures={},language={};
  const visit=async(name,action)=>{await ev(action);await settle();figures[name]=await ev(MEASURE);language[name]=await ev(LANG)};
  const views={
   'pilotage':`$('viewDashboard').click()`,
   'classer journal':`$('viewEditor').click();$('editorJournalTab').click()`,
   'classer sans tags':`$('editorUntaggedTab').click()`,
   'classer à dater':`$('editorPendingTab').click()`,
   'classer catégories':`$('editorCategoriesTab').click()`,
   'classer modifier':`$('editorJournalTab').click();document.querySelector('#editorJournal tbody tr button').click()`,
   'analyser dépenses':`$('viewAnalysis').click();$('analysisExpenses').click()`,
   'analyser recettes':`$('analysisIncome').click()`,
   'analyser les deux':`$('analysisBoth').click()`,
   'analyser flux':`$('analysisExpenses').click();$('flowsCard').open=true;$('flowsCard').dispatchEvent(new Event('toggle'))`,
   'réglages comptes':`$('flowsCard').open=false;$('viewSettings').click();$('settingsAccounts').click()`,
   'réglages récurrences':`$('settingsRules').click()`,
   'réglages fichiers':`$('settingsFiles').click()`,
   'importer':`$('viewImports').click()`
  };
  for(const [name,action] of Object.entries(views))await visit(name,action);
  // Situations : tout l'historique avec prévision, tag sélectionné puis exclu, un seul compte.
  await ev(`$('viewAnalysis').click();document.querySelector('[data-period="all"]').click();document.querySelector('[data-horizon="1"]').click();`);
  for(const tab of ['Expenses','Income'])await visit('tout + prévision · '+tab,`$('analysis${tab}').click()`);
  await visit('tout + prévision · Flows',`$('analysisExpenses').click();$('flowsCard').open=true;$('flowsCard').dispatchEvent(new Event('toggle'))`);
  await visit('tout + prévision · pilotage',`$('flowsCard').open=false;$('viewDashboard').click()`);
  await ev(`document.querySelector('[data-period="12m"]').click();document.querySelector('[data-horizon="0"]').click();$('viewAnalysis').click();$('analysisExpenses').click();const d=$('analysisTagFilter').querySelector('details');if(d)d.open=true;`);await settle();
  await ev(`[...$('analysisTagFilter').querySelectorAll('button[data-tag]')].find(b=>b.dataset.tag==='courses').click()`);
  for(const [name,action] of [['tag courses · dépenses',`$('analysisExpenses').click()`],['tag courses · flux',`$('flowsCard').open=true;$('flowsCard').dispatchEvent(new Event('toggle'))`],['tag courses · pilotage',`$('flowsCard').open=false;$('viewDashboard').click()`],['tag courses · journal',`$('viewEditor').click();$('editorJournalTab').click()`]])await visit(name,action);
  await ev(`$('viewAnalysis').click();$('analysisExpenses').click()`);await settle();
  await ev(`[...$('analysisTagFilter').querySelectorAll('button[data-tag]')].find(b=>b.dataset.tag==='courses').click()`);
  await visit('sans courses · dépenses',`$('analysisExpenses').click()`);
  await ev(`[...$('analysisTagFilter').querySelectorAll('button[data-tag]')].find(b=>b.dataset.tag==='courses').click()`);
  await visit('compte BPS · pilotage',`$('viewDashboard').click();$('account').value='BPS';$('account').dispatchEvent(new Event('change'))`);
  await visit('compte BPS · dépenses',`$('viewAnalysis').click();$('analysisExpenses').click()`);

  // Écrans des réglages facultatifs, remplis (langue seulement : sans référence de chiffres).
  await ev(`$('account').value='';$('account').dispatchEvent(new Event('change'));const at=$('asof').value,m=at.slice(0,7),end=QBudgetEngine.addMonths(at,5).slice(0,7);model.accountEntities={Qonto:'SASU',BoursoBank:'Perso',BPS:'Perso',Revolut:'Perso'};model.mission=QBudgetEngine.validateMission({account:'Qonto',tjm:100,invoiceDay:20,paymentDays:30,paymentMode:'net',covers:'current',vatDay:20,start:m,end});model.cca=QBudgetEngine.validateCca({company:'SASU'});model.ik=QBudgetEngine.validateIk({cv:'5',frequency:'mensuel',personalAccount:'BPS',companyAccount:'Qonto',trips:[{label:'Trajet',km:12.5}],journeys:[{date:at,label:'Trajet',km:12.5}]});model.meals=QBudgetEngine.validateMeals({rates:[{from:m,amount:20.5}],tags:['courses'],personalAccount:'BPS',companyAccount:'Qonto'});model.scenarios=QBudgetEngine.validateScenarios([{name:'Fin avancée',missionEnd:QBudgetEngine.addMonths(at,2).slice(0,7),leave:{[m]:2.5}}]);model.vat=QBudgetEngine.validateVat({startDate:QBudgetEngine.addMonths(at,-2),startCredit:12.5});for(const r of model.rows.filter(r=>r.bank==='Qonto'&&r.amount<0).slice(0,3))model.notes[r.id]={...model.notes[r.id],vat:1.5};save();document.querySelector('[data-horizon="3"]').click();`);
  await visit('pilotage réglé',`$('viewDashboard').click()`);
  await visit('récurrences réglées',`$('viewSettings').click();$('settingsRules').click()`);
  await visit('outils réglés',`$('viewTools').click()`);

  let failed=false;
  if(process.env.GOLDEN_UPDATE==='1'){fs.writeFileSync(goldenFile,JSON.stringify(figures,null,1)+'\n');console.log('Chiffres de référence réécrits : '+path.relative(root,goldenFile))}
  else{
   const golden=JSON.parse(fs.readFileSync(goldenFile,'utf8'));let diffs=0;
   for(const name of Object.keys(golden)){
    const a=JSON.stringify(golden[name]),b=JSON.stringify(figures[name]);
    if(a!==b){diffs++;console.log('ÉCART chiffres · '+name+'\n  attendu '+a+'\n  obtenu  '+b)}
   }
   if(diffs){failed=true;console.log(diffs+' situation(s) aux chiffres modifiés')}
   else console.log('OK : chiffres identiques à la référence dans '+Object.keys(golden).length+' situations');
  }
  const issues=Object.entries(language).filter(([,f])=>Object.keys(f).length);
  if(issues.length){
   for(const [name,found] of issues){console.log('LANGUE · '+name);for(const [rule,samples] of Object.entries(found))console.log('  '+rule+' : '+samples.join(' | '))}
   const total=issues.reduce((s,[,f])=>s+Object.keys(f).length,0);
   console.log(total+' écart(s) de langue ou de format sur '+issues.length+' écran(s)');
   if(process.env.GUARD_LANG!=='report')failed=true;
  }else console.log('OK : aucun format anglais ni mot banni sur '+Object.keys(language).length+' écrans');
  if(failed)process.exitCode=1;
 }finally{try{ws?.close()}catch{}child?.kill();server?.close();fs.rmSync(profile,{recursive:true,force:true})}
}
main().catch(e=>{console.error(e);process.exit(1)});
