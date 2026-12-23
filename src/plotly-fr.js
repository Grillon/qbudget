// Traduction française de Plotly (mois, jours, séparateurs et infobulles de la barre d'outils).
// Plotly ne fournit pas ce fichier dans plotly.min.js : sans lui, config.locale:'fr' retombe sur l'anglais.
(function(root){'use strict';
 const version='0.27.0';
 const NNBSP=' ';// espace fine insécable, comme Intl.NumberFormat('fr-FR')
 const locale={
  moduleType:'locale',name:'fr',
  dictionary:{
   'Autoscale':'Échelle automatique','Box Select':'Sélection rectangulaire','Compare data on hover':'Comparer les données au survol',
   'Double-click on legend to isolate one trace':'Double-cliquer sur la légende pour isoler une série','Double-click to zoom back out':'Double-cliquer pour dézoomer',
   'Download plot':'Télécharger le graphique','Download plot as a PNG':'Télécharger le graphique en PNG','Download plot as a png':'Télécharger le graphique en PNG',
   'Lasso Select':'Sélection au lasso','Pan':'Déplacer','Produced with Plotly.js':'Réalisé avec Plotly.js','Reset':'Réinitialiser','Reset axes':'Réinitialiser les axes',
   'Reset view':'Réinitialiser la vue','Reset views':'Réinitialiser les vues','Show closest data on hover':'Afficher la donnée la plus proche au survol',
   'Snapshot succeeded':'Image enregistrée','Sorry, there was a problem downloading your snapshot!':'Désolé, l’image n’a pas pu être téléchargée.',
   'Taking snapshot - this may take a few seconds':'Création de l’image, quelques secondes…','Toggle Spike Lines':'Afficher / masquer les repères',
   'Toggle show closest data on hover':'Afficher / masquer la donnée la plus proche','Zoom':'Zoom','Zoom in':'Zoom avant','Zoom out':'Zoom arrière',
   'trace':'série','new text':'nouveau texte','max:':'max :','min:':'min :','mean:':'moyenne :','median:':'médiane :'
  },
  format:{
   days:['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'],shortDays:['dim.','lun.','mar.','mer.','jeu.','ven.','sam.'],
   months:['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'],
   shortMonths:['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'],
   date:'%d/%m/%Y',decimal:',',thousands:NNBSP
  }
 };
 const DAY=86400000;
 // Axe de dates : jour + mois sur quelques semaines, mois + année au-delà, année seule sur plusieurs années.
 const dateAxis=Object.freeze({hoverformat:'%-d %b %Y',tickformatstops:[{dtickrange:[null,DAY*27],value:'%-d %b'},{dtickrange:[DAY*27,DAY*360],value:'%b %Y'},{dtickrange:[DAY*360,null],value:'%Y'}]});
 if(root.Plotly&&root.Plotly.register)root.Plotly.register(locale);
 const api={version,locale,dateAxis,separators:','+NNBSP};
 if(typeof module==='object'&&module.exports)module.exports=api;
 root.QBudgetPlotlyFr=api;
})(typeof globalThis!=='undefined'?globalThis:this);
