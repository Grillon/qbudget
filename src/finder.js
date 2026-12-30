// 0.33.0 : « Rechercher une fonction » (Ctrl+K). Liste des écrans et réglages, avec les mots qu'on emploie pour les chercher.
// Un résultat ouvre l'écran et montre l'endroit ; il n'exécute jamais une action (ni suppression, ni enregistrement).
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 root.QBudgetFinder=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const version='0.33.0';
 // [titre, où, mots-clés, espace, page, destination, bouton d'onglet ou de fenêtre à ouvrir]
 const entries=[
  ['À faire','Pilotage','taches traiter reste todo','pilotage','','todoCard'],
  ['Solde actuel','Pilotage','argent combien compte tresorerie','pilotage','','balanceCard'],
  ['Solde en fin de période','Pilotage','futur prevision projection avenir','pilotage','','projectionCard'],
  ['Point bas prévu','Pilotage','minimum decouvert risque negatif','pilotage','','minimumCard'],
  ['Trésoreries par Entité','Pilotage','perso societe sasu separer argent','pilotage','','treasuryCard'],
  ['Compte courant d’associé (CCA)','Pilotage','apport remboursement notes de frais associe doit','pilotage','','ccaCard'],
  ['Notes de frais à rembourser','Pilotage','frais remboursement paye perso ndf','pilotage','','ccaCard'],
  ['TVA à verser et récupérable','Pilotage','tva collectee deductible credit impot taxe','pilotage','','vatCard'],
  ['Forfait repas comparé aux repas payés','Pilotage','grand deplacement restaurant hellofresh','pilotage','','mealsCompareCard'],
  ['Scénarios','Pilotage','et si simulation simuler conges fin mission hypothese comparer','pilotage','','scenarioCard'],
  ['Courbe de trésorerie','Pilotage','trajectoire graphique evolution solde','pilotage','','cashChartCard'],
  ['Prochaines échéances','Pilotage','a venir prelevement agenda calendrier facture','pilotage','','agendaCard'],
  ['Importer un relevé bancaire','Importer','csv banque qonto boursobank bps revolut fichier ajouter','imports','','importCard'],
  ['Historique des imports','Importer','fichiers deja importes journal','imports','','importHistory'],
  ['Restaurer une sauvegarde','Importer','reprendre recuperer backup ordinateur json','imports','','restoreCard'],
  ['Charger une démo','Importer','exemple essai fictif','imports','','sample'],
  ['Journal des opérations','Classer','liste modifier corriger montant date compte','editor','journal','editorJournal','editorJournalTab'],
  ['Opérations sans tags','Classer','non classees a taguer','editor','journal','editorJournal','editorUntaggedTab'],
  ['Taguer plusieurs opérations','Classer › Journal','lot masse selection ajouter retirer tag','editor','journal','editorBulkTag','editorJournalTab'],
  ['Opérations à dater','Classer','sans date planifier','editor','pending','pendingCard'],
  ['Doublons possibles','Classer › À vérifier','double deux fois rapprochement meme operation','editor','matches','importReviewList'],
  ['Opérations à reconnaître','Classer › À vérifier','rapprochement identite reprendre tags','editor','matches','bankMatchesList'],
  ['Détecter les récurrences','Classer › À vérifier','rapprochement abonnement automatique recurrent trouver','editor','matches','recurrenceDetect'],
  ['Confirmer les tags devinés','Classer › À vérifier','rapprochement automatique refuser association','editor','matches','guessedTags'],
  ['Opérations écartées, à rétablir','Classer › À vérifier','supprimee retiree annuler doublon recuperer','editor','matches','importReviewList'],
  ['Virements entre mes comptes','Classer › Transferts','interne intercomptes transfert virement','editor','transfers','transferBacklogCard'],
  ['Tags automatiques selon le libellé','Classer › Associations','association regle automatique deviner libelle','editor','associations','labelAssociationsCard'],
  ['Catégories et tags','Classer › Catégories','dictionnaire poste entite projet creer renommer','editor','categories','tagCategoriesCard'],
  ['Exporter ou importer le classement','Classer › Catégories','dictionnaire tags fichier','editor','categories','exportClassification'],
  ['Ajouter une opération à la main','Partout','saisir creer depense recette manuelle especes','','','','openManual'],
  ['Dépenses par catégorie','Analyser','camembert sunburst treemap graphique repartition','analysis','expenses','expenseSide'],
  ['Recettes par catégorie','Analyser','revenus entrees camembert sunburst graphique','analysis','income','incomeSide'],
  ['Flux mensuels','Analyser','mois recettes depenses barres evolution comparer','analysis','flows','flowsCard'],
  ['Liste des opérations analysées','Analyser','rechercher filtrer tableau','analysis','rows','analysisRowsCard'],
  ['Filtrer par tags','Analyser','filtre inclure exclure','analysis','expenses','analysisTagFilter'],
  ['Indemnités kilométriques (IK)','Outils','voiture trajet km bareme deplacement','tools','','ikCard'],
  ['Ajouter un compte','Réglages › Comptes','creer banque nouveau','settings','accounts','newAccountCard'],
  ['Solde de référence','Réglages › Comptes','solde faux corriger depart initial','settings','accounts','referenceCard'],
  ['Date bancaire','Réglages › Comptes','realise jusqu au depart prevision','settings','accounts','bankDateCard'],
  ['Entité de chaque compte','Réglages › Comptes','perso societe sasu micro','settings','accounts','accountEntitiesCard'],
  ['Comptes inclus dans le total','Réglages › Comptes','cumul exclure masquer','settings','accounts','includedAccountsCard'],
  ['Mission et factures prévues','Réglages › Récurrences','tjm client facture jours travailles conges','settings','rules','missionCard'],
  ['Régler le forfait repas','Réglages › Récurrences','grand deplacement montant jour','settings','rules','mealsCard'],
  ['Récurrences','Réglages › Récurrences','loyer abonnement salaire mensuel regle','settings','rules','rulesCard'],
  ['Sauvegarder le budget','Partout','exporter copie backup fichier ordinateur json','','','exportBackup'],
  ['Exporter annotations et saisies','Réglages › Fichiers','fichier json cli','settings','files','filesCard'],
  ['Effacer les données locales','Réglages › Fichiers','supprimer vider remettre a zero','settings','files','clearData'],
  ['Exporter un CSV d’audit','Réglages › Fichiers','comptable controle tableur excel','settings','files','auditCard'],
  ['Personnaliser la disposition','Réglages › Fichiers','deplacer cartes ordre affichage','settings','files','layoutCard'],
  ['Versions des modules','Réglages › Fichiers','numero version','settings','files','modulesPanel']
 ].map(([title,where,words,view,page,target,open])=>({title,where,words,view,page,target:target||'',open:open||''}));
 const fold=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('fr').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 // Tous les mots doivent être trouvés (début de mot, singulier ou pluriel) ; le titre passe avant les mots-clés.
 function search(query,list=entries){
  const words=fold(query).split(' ').filter(w=>w&&!['le','la','les','de','du','des','un','une','mes','mon','ma','et','a','l','d','au','en','je','comment','ou','est','sont'].includes(w));
  if(!words.length)return fold(query)?[]:[...list];
  const stem=w=>w.length>3?w.replace(/[sx]$/,''):w,starts=(text,w)=>(' '+text).includes(' '+stem(w));
  return list.map((entry,index)=>{
   const title=fold(entry.title),other=fold(entry.where+' '+entry.words);let score=0;
   for(const w of words){if(starts(title,w))score+=title.startsWith(stem(w))?3:2;else if(starts(other,w))score+=1;else return null}
   return {entry,score,index};
  }).filter(Boolean).sort((a,b)=>b.score-a.score||a.index-b.index).map(x=>x.entry);
 }
 function mount({showView,searchOperations}){
  const doc=document,byId=id=>doc.getElementById(id),dialog=byId('finderDialog'),input=byId('finderInput'),list=byId('finderResults');
  let results=[],active=0;
  const reveal=id=>{
   const target=byId(id);if(!target)return;
   for(let d=target.closest('details');d;d=d.parentElement?.closest('details'))d.open=true;
   setTimeout(()=>{
    target.scrollIntoView({block:target.offsetHeight>innerHeight*.6?'start':'center'});
    if(target.matches('button,input,select'))target.focus({preventScroll:true});
    target.classList.add('finder-target');setTimeout(()=>target.classList.remove('finder-target'),2200);
   },60);
  };
  const go=item=>{
   dialog.close();
   if(item.query)return searchOperations(item.query);
   if(item.view)showView(item.view,item.page||undefined);
   if(item.open)byId(item.open).click();
   if(item.target)reveal(item.target);
  };
  const highlight=()=>[...list.children].forEach((li,i)=>{const on=i===active;li.setAttribute('aria-selected',String(on));if(on){input.setAttribute('aria-activedescendant',li.id);li.scrollIntoView({block:'nearest'})}});
  const render=()=>{
   const text=input.value.trim();results=search(text);if(text)results.push({title:`Chercher « ${text} » dans les opérations`,where:'Classer › Journal',query:text});
   active=0;list.replaceChildren(...results.map((item,i)=>{
    const li=doc.createElement('li'),name=doc.createElement('strong'),where=doc.createElement('small');li.id='finder-'+i;li.setAttribute('role','option');
    name.textContent=item.title;where.textContent=item.where;li.append(name,where);li.onclick=()=>go(item);return li;
   }));highlight();
  };
  const open=()=>{if(doc.querySelector('dialog[open]'))return;input.value='';render();dialog.showModal();input.focus()};
  input.addEventListener('input',render);
  input.addEventListener('keydown',event=>{
   if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();if(results.length){active=(active+(event.key==='ArrowDown'?1:-1)+results.length)%results.length;highlight()}}
   else if(event.key==='Enter'){event.preventDefault();if(results[active])go(results[active])}
  });
  dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close()});
  byId('finderClose').onclick=()=>dialog.close();byId('openFinder').onclick=open;
  doc.addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&!event.shiftKey&&!event.altKey&&event.key.toLowerCase()==='k'){event.preventDefault();open()}});
 }
 return Object.freeze({version,entries,search,mount});
});
