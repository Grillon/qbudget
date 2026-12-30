# qbudget V0.33.0 — Recherche de fonctions et choix expliqués

- **Rechercher…** (menu, ou Ctrl+K) : trouve un écran ou un réglage avec les mots de tous les jours (« solde faux », « doublon », « km »), sans tenir compte des accents ni des pluriels. Le résultat ouvre l’écran et montre l’endroit, sans jamais exécuter d’action. La dernière proposition cherche le texte dans les opérations.
- **Classer › Rapprochements devient « À vérifier »**. Chaque choix est une réponse en clair, avec sa conséquence en dessous : « C’est la même : garder l’ancienne », « Oui, c’est elle », « Lier à la récurrence »… Les effets sont inchangés. Même principe pour les transferts proposés.
- Dates au format français dans les opérations à reconnaître.
- Nouveau module `src/finder.js` ; un test vérifie que chaque destination existe et qu’aucune carte n’est oubliée.

# qbudget V0.32.3 — Bandeau des relevés à compléter

- **Pilotage** : les comptes en retard sont signalés par un bandeau court sur toute la largeur, regroupés par date, avec un accès direct à Importer.

# qbudget V0.32.2 — Comptes arrêtés à des dates différentes

- **Correctif de prévision** : quand un relevé récent fait avancer la date bancaire, les échéances des autres comptes tombées depuis leur dernière opération (ou leur solde de référence) n’étaient plus comptées nulle part et la fin de période était trop haute. Elles restent prévues, au lendemain de la date bancaire et avec leur date d’origine, jusqu’à l’import du relevé. Le solde à la date bancaire ne change pas.
- **Pilotage** : les comptes en retard sont signalés avec leur dernière date connue. **Prochaines échéances** affiche le total des entrées et des sorties prévues.
- Audit, liste d’Analyser, scénarios, CLI et REPL suivent le même calcul. Moteur : `lateAccounts`.

# qbudget V0.32.1 — Relevé Qonto avec identifiant et statut

- Relevé de compte Qonto : `ID` devient la référence bancaire (deux paiements identiques le même jour restent distincts) et seules les opérations `completed` sont importées ; les autres sont ignorées et comptées (`garder_si` dans `banques.json`).
- Une TVA illisible (`null`, `n/a`) ne bloque plus le fichier : elle reste à renseigner.

# qbudget V0.32.0 — TVA par opération

- **TVA sur toute opération** : importée de Qonto ou saisie dans Analyser, Classer › Modifier ou les notes de frais du CCA, en montant (`3,60`) ou en taux (`20 %`). La saisie l’emporte sur l’import ; `0` = rien à récupérer ; vider le champ rétablit la valeur importée.
- **Pilotage › TVA** : collectée, récupérable, crédit reporté et montant à verser, par mois ou trimestre selon la mission ; liste des achats dont la TVA manque. Les opérations perso sont ignorées, sauf les achats tagués `noteDeFrais`, `payéPerso` ou `CCA_apport`. Le remboursement par la société n’est pas recompté. Point de départ et crédit initial facultatifs.
- **Prévision** : le versement de TVA déduit la TVA récupérable connue et n’est jamais négatif. La TVA des dépenses récurrentes à venir n’est pas estimée. Une facture encaissée compte à sa date de réception réelle.
- **Import** : nouvelle colonne finale « TVA » du CSV normalisé (vide = inconnue). Une TVA non confirmée ou incohérente avec le total reste à renseigner. Réimporter un relevé complète la TVA des opérations déjà présentes sans toucher aux tags ni aux saisies.
- `banques.json` : champs `tva`, `ht`, `tva_connue` et option `facultatif`. Moteur : `vatOf`, `parseVat`, `validateVat`, `vatStatement`.

# qbudget V0.31.1 — Relevé de compte Qonto

- **Importer** reconnaît aussi le relevé de compte Qonto (CSV à virgules : `account`, `Date`, `amount_value`, `side`, `Counterparty`, `Description`, `running_balance`). Le signe vient de `side` ; un sens autre que `debit` ou `credit` arrête l’import au lieu d’être deviné.
- `banques.json` : nouveau champ `sens` pour les relevés dont le montant n’est pas signé.

# qbudget V0.31.0 — Relevés Qonto

- **Importer** reconnaît l’« Export complet des données » de Qonto (CSV), quels que soient les taux de TVA présents en colonnes. Date retenue : date de la valeur, heure locale. Montant : total TTC signé.
- Les opérations sans date de valeur (en cours) sont ignorées et comptées dans le compte rendu (`ignorer_si_vide` dans `banques.json`).
- L’identifiant de transaction devient la **référence bancaire** : deux paiements identiques le même jour restent distincts. Nouvelle colonne facultative « Référence bancaire » en fin de CSV normalisé, vide pour les autres banques.

# qbudget V0.30.0 — Virements jumeaux, passé estimé, CSV en ajout

- **Classer › Transferts** : quand plusieurs virements du même jour ont le même montant, chaque sortie propose ses entrées possibles ; choisir une paire tague ses deux lignes, et la suite est recalculée. Les opérations encore à rapprocher ne sont pas proposées.
- **Analyser › Estimer les récurrences avant le premier import** (décoché par défaut) : prolonge vers le passé les récurrences déjà présentes au début des relevés, jusqu’à la date « Du ». Graphiques et liste seulement : ni les soldes, ni la courbe, ni l’audit ne changent.
- **CLI et REPL** : `--csv` peut être répété et le REPL gagne `import FICHIER`. Les fichiers s’ajoutent ; une ligne identique n’est comptée qu’une fois et les doublons possibles sont signalés. Aucune écriture sur disque.
- La garde de langue couvre aussi le Pilotage, les Récurrences et les Outils une fois réglés (28 écrans).

# qbudget V0.29.0 — Scénarios

- **Pilotage › Scénarios** : dernier mois travaillé (avancé, prolongé ou mission annulée), jours de congés par mois, récurrences qui s’arrêtent avec la mission. Comparaison sur 6, 12, 18 ou 24 mois : fin de période, écart et point bas de chaque trésorerie, CCA compris.
- Un scénario ne modifie ni les données ni les prévisions affichées ailleurs. Les mois déjà facturés à la date bancaire restent acquis. TVA et forfait repas suivent la mission.
- Scénarios conservés dans les annotations et la sauvegarde complète (`scenarios`). Moteur : `validateScenarios`, `applyScenario`, `compareScenario`.

# qbudget V0.28.0 — Forfait repas comparé aux repas payés

- **Réglages › Récurrences › Forfait repas** : montant par jour avec son mois de départ (un nouveau montant ne change pas les mois passés), tags qui désignent un repas, comptes et délai facultatifs. Les jours viennent de la mission et se corrigent mois par mois. Aucune valeur par défaut.
- **Pilotage › Forfait repas et repas payés** : forfait, repas payés et écart, mois par mois. Comptes de la société exclus, avoirs déduits, repas tagués `noteDeFrais` ou `payéPerso` à part. Mois à venir estimés à la moyenne des 3 derniers mois complets.
- Avec un compte perso : remboursement prévu chaque mois (origine d’audit `forfait_repas`) et forfait dû ajouté aux notes de frais du CCA, soldé par le virement tagué `forfait_repas`. Un même virement ne solde jamais à la fois une IK et un forfait.
- **Correctif CLI et REPL** : la prévision tient compte de la mission, des IK, du CCA et des entités des comptes, jusque-là ignorés.

# qbudget V0.27.1 — Deux branches : main et dev

- `main`, `dev` et `devC` sont réunies ; `devC` et son adresse `/devC/` sont retirées. On essaie sur `/dev/`, puis on fusionne dans `main`.
- Publication allégée : deux versions testées et assemblées au lieu de trois. Application inchangée.

# qbudget V0.27.0 — Espace Outils et indemnités kilométriques

- **Nouvel espace Outils**, entre Analyser et Réglages (six onglets, navigation mobile comprise).
- **Générateur d’IK** : puissance fiscale (3 à 7 CV), véhicule électrique (+ 20 %), barème des voitures **pré-rempli** (dernier barème connu, inchangé depuis 2023 : d × a jusqu’à 5 000 km, d × a + b jusqu’à 20 000 km, d × a au-delà) et **modifiable** ; rythme de remboursement (mois, trimestre, an), délai après la fin de période, compte perso qui reçoit, compte de la société qui paie (facultatif). Aucun trajet, compte ni rythme par défaut.
- **Trajets enregistrés** (libellé, distance aller) et **déplacements** (date, aller-retour, nombre de fois). Chaque période vaut le barème du cumul annuel en fin de période moins celui d’avant : la somme des périodes égale l’IK de l’année, le cumul repart au 1er janvier.
- **Prévisions** : chaque période devient un remboursement prévu (entrée perso, sortie société), dans les trésoreries, la courbe, le journal (tag `IK`) et l’audit (`origine: ik`). Un virement reçu du même montant (à 1 € près) solde la période.
- **CCA** : les IK dues s’ajoutent aux notes de frais ; un virement reçu tagué `IK` les solde.
- **Export CSV** pour le comptable : déplacements, périodes, barème. Réglage sauvegardé dans les annotations (`ik`). Moteur 0.27.0 (`validateIk`, `ikSchedule`, `ikEvents`, `ikAmount`, `ikScales`). Chiffres de référence identiques dans 25 situations ; 7 tests unitaires, 8 contrôles navigateur.
- Déploiement : un envoi sur devC publie directement ; le test Firefox de dev est retiré du déploiement, Firefox est démarré à vide avant le test, la publication est retentée une fois.

# qbudget V0.26.4 — Compte courant d’associé

- **Pilotage › Compte courant d’associé (CCA)** : ce que la société doit à l’associé, notes de frais comprises. Réglage sans valeur par défaut : Entité société (obligatoire), solde de départ facultatif et sa date d’arrêté (exigée avec un solde). Seuls les comptes hors Entité société comptent, pour ne pas compter deux fois un virement ; seules les opérations postérieures à la date d’arrêté s’ajoutent.
- Deux sous-totaux : **Apports** (solde de départ + dépenses `CCA_apport` − virements reçus `CCA_remboursement`) et **Notes de frais** (dépenses `noteDeFrais` ou `payéPerso` − virements reçus `noteDeFrais`), plus le **CCA total** à la date bancaire et en fin de période (opérations prévues comprises).
- **Rapprochement** : chaque remboursement solde les notes les plus anciennes d’abord (virement groupé possible) ; liste des notes avec « Remboursée le … », « Partiellement remboursée · reste … » ou « À rembourser » ; un excédent s’affiche **Trop remboursé**. Aucun remboursement prévu automatiquement.
- Réglage sauvegardé dans les annotations (`cca`) et validé à l’import. Moteur 0.26.4 (`validateCca`, `ccaStatement`). Chiffres de référence identiques dans 25 situations ; 7 tests unitaires, 7 contrôles navigateur.

# qbudget V0.26.3 — Aucune donnée personnelle par défaut

- **Valeurs par défaut génériques** : Lieu est livré vide ; les projets et lieux ajoutés au dictionnaire en 0.26.0 sont retirés des valeurs par défaut (un budget qui les a déjà les garde, ce sont ses tags) ; la démo n’en porte plus ; le nom de compte n’est plus pré-rempli.
- **Mission** : jour d’émission, délai, règle de paiement, mois couvert et jour de versement de la TVA sont à saisir, sans valeur imposée (TVA au taux normal de 20 %, versement mensuel et jours ouvrés restent proposés). **Règle de paiement au choix** : N jours après la facture, N jours fin de mois (date + N, puis fin du mois), fin de mois + N jours. Une mission enregistrée en 0.26.2 garde sa règle. **Tags des factures prévues** réglables (facturation, plus les vôtres) ; plus aucun tag imposé.
- Textes d’aide sans exemple de compte particulier. [docs/pilotage-sasu.md](docs/pilotage-sasu.md) devient un modèle générique.
- Chiffres de référence identiques dans 25 situations ; 2 tests unitaires, 2 contrôles navigateur.

# qbudget V0.26.2 — Mission au TJM et TVA

- **Réglages › Récurrences › Mission au TJM** : libellé, compte encaissé, TJM HT, TVA (20 %), jour d’émission, délai « N jours fin de mois » (date + N jours, puis fin du mois atteint), mois couvert (précédent ou en cours), premier et dernier mois travaillés (MM/AAAA, dernier vide = sans fin), jours par mois (vide = **jours ouvrés moins les 11 fériés français**, Pâques calculée), versement de la TVA chaque mois ou trimestre et son jour. Calendrier des factures (mois, jours, émise, payée, HT, TVA, TTC) avec jours corrigeables mois par mois (congés), mis en évidence.
- Les factures TTC et la TVA à reverser entrent dans les prévisions : trésoreries, point bas, échéances, courbe, journal (prévisions taguées facturation ou impots) et audit (`origine: mission`). La TVA est collectée à l’encaissement. Une facture déjà encaissée (opération réelle du compte, même montant à 1 € près, chaque virement ne soldant qu’une facture) n’est plus prévue ; sa TVA reste due. Mission sauvegardée dans les annotations (`mission`) et validée à l’import.
- Correctif : un rendu différé (recherche) ne fait plus perdre le focus clavier à l’onglet de dimension en cours de réordonnancement.
- Moteur 0.26.2 (`validateMission`, `missionSchedule`, `missionEvents`, `workingDays`). Chiffres de référence identiques dans 25 situations ; 9 tests unitaires, 6 contrôles navigateur.

# qbudget V0.26.1 — Trésoreries Perso / SASU

- **Pilotage › Trésoreries par Entité** : une trésorerie par Entité de compte (Réglages › Comptes) — solde à la date bancaire, fin de période, **point bas** et sa date, sur la période du Pilotage. Les comptes sans Entité forment « Sans entité ». Sans réglage, la carte invite à associer une Entité aux comptes.
- Une trésorerie suit l’argent de ses comptes, pas le tag Entité des opérations : une dépense SASU payée avec une carte perso pèse sur Perso jusqu’à son remboursement. La somme des trésoreries égale le total quand tous les comptes sont inclus ; l’exclusion du cumul ne retire pas un compte de son groupe.
- Moteur 0.26.1 : `treasuries(model, at, until)`, calculé avec la prévision existante, sans mutation. Chiffres de référence identiques dans 25 situations ; 3 tests unitaires, 2 contrôles navigateur.

# qbudget V0.26.0 — Vocabulaire perso / SASU

- **Modèle de référence** [docs/pilotage-sasu.md](docs/pilotage-sasu.md) : sortes de mouvements, catégories, étapes.
- **Dictionnaire 4, par fusion** (le passage 3 → 4 ne remplace plus le dictionnaire) : les tags de l’utilisateur sont conservés ; Poste reçoit facturation, remboursement_achat, CII, CCA_apport, CCA_remboursement, forfait_repas ; `facturation` quitte Traitement / État ; nouvelle catégorie **Lieu** après Projet (des exemples de projets et de lieux, retirés en 0.26.3) ; Contexte ne garde que mission, deplacement, quotidien (Pro, travail, projets, contexte_loisirs, essentiel_quotidien restent sur les opérations comme tags libres). Un tag déjà présent dans une autre catégorie n’est pas ajouté. Aucune opération n’est modifiée.
- **Entité déduite du compte** (Réglages › Comptes › Entité de chaque compte, `accountEntities`, sauvegardé dans les annotations, vide par défaut) : tag de repli appliqué seulement si l’opération n’a aucun tag de la catégorie (manuel ou par association), prévisions comprises. Il n’est pas traité comme une association : le retaggage peut poser une exception, « Sans tag » revient au compte. Vide par défaut.
- **Retaggage** : une phrase d’aide sous chaque catégorie, différente pour une recette et une dépense ; « D’après le compte : … » quand l’Entité vient du compte.
- Démo et fixtures au nouveau vocabulaire (Lieu illustré). Chiffres de référence identiques dans 25 situations ; 4 tests unitaires, 5 contrôles navigateur.

# qbudget V0.25.3 — Tags devinés à confirmer

- **Classer › Rapprochements › Tags devinés à confirmer** : les tags posés par une association de libellés et pas encore confirmés sont listés par association (motifs affichés), opération par opération.
- **Confirmer** : le tag devient un tag manuel de l’opération (il reste si l’association change ou disparaît). **Tout confirmer** : toutes les opérations de l’association. **Refuser** : l’association ne pose plus ce tag sur cette opération seulement (`refusedTags` dans la note, sauvegardé) ; un tag manuel prime toujours. **Tags refusés** : liste avec **Rétablir**.
- Le compteur et le bandeau des rapprochements incluent les tags devinés en attente. Le détail d’une opération indique « Tags devinés : … · à confirmer dans Classer › Rapprochements ».
- Moteur 0.25.3 (refus par opération dans les associations). Chiffres de référence identiques dans 25 situations ; 5 tests unitaires, 4 contrôles navigateur.

# qbudget V0.25.2 — Récurrence : une seule fois par période ; annuel ; rattachement après import

- **Règle « une fois par période »** (remplace le filtre de la 0.25.1) : un libellé n’est récurrent que s’il revient une seule fois par mois, par trimestre ou par an sur la durée de la série. Une opération de plus du même libellé dans cette durée (courses, café, achat ponctuel chez le même marchand) : pas de proposition. Exception : paiements jumeaux, le même jour et du même montant à chaque échéance.
- **Annuel** : proposé dès 2 occurrences, à 7 jours près (taxe foncière, assurance). Moyenne des 2 si le montant varie.
- **Après chaque import** (et à l’ouverture) : les nouvelles occurrences des récurrences existantes apparaissent dans Rapprochements, à rattacher d’un clic, sans relancer la détection ; elles comptent dans le bandeau « à traiter ». Les nouvelles récurrences restent cherchées à la demande.
- 2 tests unitaires (une fois par période et jumeaux, annuel), 2 contrôles navigateur (rattachement proposé après import, moyenne recalculée).

# qbudget V0.25.1 — Détection des récurrences : commerces fréquents écartés

- Un libellé fréquent (café, supermarché, pharmacie, boulangerie) formait des séries « mensuelles » par hasard : sur 18 mois de données simulées, des dizaines de fausses propositions. Désormais, un libellé n’est proposé que si ses séries expliquent au moins 80 % de ses opérations sur la période, et s’il ne donne pas plus de deux séries (deux paiements jumeaux au plus). Vérifié sur 8 jeux simulés : seuls l’abonnement, l’électricité et les tickets jumeaux restent.
- Une récurrence dont le nom diffère du libellé bancaire (« Netflix » / « CB NETFLIX.COM ») est reconnue par les opérations qui lui sont déjà liées : ses nouvelles occurrences sont proposées au rattachement, plus jamais en deuxième récurrence (prévision doublée).
- REPL : `rules` affiche le montant moyen en vigueur des règles en moyenne.
- 2 nouveaux tests unitaires (18 mois avec commerces fréquents, règle renommée).

# qbudget V0.25.0 — Détection des récurrences à la demande

- **Classer › Rapprochements › Récurrences › Lancer la détection** : propose les séries mensuelles ou trimestrielles d’au moins 3 occurrences (même compte, même sens, même libellé sans les mots contenant des chiffres, à 3 jours près), toujours en cours. Ignorées : opérations déjà liées, saisies manuelles, prévues, à dater, autres devises, transferts intercomptes. Jumelles jamais fusionnées ; mensuel avant trimestriel.
- **Créer la récurrence** : règle créée, opérations liées (« Récurrent »), prévision affichée. **Rattacher** : nouvelles occurrences d’une récurrence existante. **Ignorer** / **Rétablir** : propositions écartées enregistrées dans la sauvegarde (`recurrenceIgnored`).
- **Montant variable** : nouveau mode de règle « moyenne des 3 dernières » (`amountMode: 'moyenne3'`), calculé par le moteur pour la prévision, le tableau de bord, l’audit et le CLI ; modifiable dans l’éditeur (**Montant prévu**), affiché dans Réglages › Récurrences. Une simulation de montant prime sur la moyenne. Règles existantes inchangées.
- Le compteur de Rapprochements inclut les propositions de la dernière détection.
- Les archives 0.20.x (`recurrenceBacklog`) restent passives et intactes. Moteur 0.25.0.
- Non-régression : chiffres de référence identiques dans 25 situations ; 16 nouveaux tests unitaires (libellés à références, week-end, fin de mois, série arrêtée, trimestriel, jumelles, sens, transferts, moyenne recalculée, rattachement, ignorer/rétablir, sauvegarde, simulation) ; 5 contrôles navigateur.

# qbudget V0.24.1 — Camembert lié : masquage signalé sous la liste

- Avec **Lier au Sunburst**, la ligne d’information de la liste des opérations indique « N masquée(s) : catégories retirées du camembert (lié au Sunburst) », pour que l’écart avec le journal de Classer soit visible. La sélection groupée et « Taguer toutes les correspondances » ne portent que sur les opérations affichées (inchangé, vérifié).
- Contrôle navigateur : la légende du camembert est désormais testée par un vrai clic souris (avant : appel direct à Plotly), avec et sans lien.

# qbudget V0.24.0 — Analyser sur un seul écran

- **Plus d’onglets dans Analyser.** Une bascule **Dépenses / Recettes / Les deux** ; pour chaque côté, Sunburst / Treemap et camembert côte à côte. « Les deux » met dépenses et recettes en vis-à-vis (une colonne sous 1 100 px de large, tout empilé sur mobile).
- Les onglets **Répartition**, **Répartition des recettes**, **Flux mensuels** et **Opérations filtrées →** disparaissent : le camembert est à côté du Sunburst, les **Flux mensuels** sont un bloc repliable (fermé par défaut), la liste des **Opérations** est en bas du même écran.
- Clic sur une zone ou un secteur : la liste en bas se limite aux opérations concernées, sans changer d’écran ; **← Retour au graphique** remonte au graphique cliqué ; **Classer ces opérations** ouvre le journal de Classer.
- **Camembert** : choix de la catégorie (**Camembert par**) dans les réglages du graphique ; une catégorie retirée par la légende est mémorisée et signalée (« Retiré du camembert : … · Tout réafficher ») et reste retirée quand les filtres changent.
- **Lier au Sunburst** (une case, décochée par défaut) : le camembert prend la première dimension du Sunburst, et une catégorie retirée de sa légende disparaît aussi du Sunburst et de la liste. Changer de catégorie efface les retraits, qui ne s’appliquent plus.
- **Étiquettes du camembert** : pourcentages à l’intérieur des secteurs, masqués quand le secteur est trop petit pour être lisible (survol et légende restent complets) ; plus de chevauchement.
- La ligne de périmètre indique les prévisions des deux côtés (« dont … de dépenses prévues · dont … de recettes prévues »).
- Non-régression : montants identiques à la 0.23.3 (dépenses 7 676,01 €, recettes 8 445 €, flux, tags, compte BPS) ; référence mise à jour pour la nouvelle disposition (graphiques et liste visibles ensemble, situation « Les deux » ajoutée). 176 contrôles navigateur.

# qbudget V0.23.3 — Saisies manuelles en doublon, opérations écartées rétablissables

- À l’import, une **saisie manuelle datée** (réalisée ou prévue) du même compte, de même montant et à 3 jours près d’une nouvelle ligne bancaire est proposée dans **Doublons à examiner** (« Gauche · saisie manuelle réalisée / prévue »). Garder la droite remplace la saisie par la ligne bancaire et reporte ses tags et sa récurrence.
- **Opérations écartées** (Classer › Rapprochements) : chaque opération retirée lors d’un examen y est listée avec sa date de retrait ; **Rétablir** la remet dans le budget avec ses tags. Les opérations écartées en 0.23.1 / 0.23.2 restent écartées et peuvent être sorties de la liste.
- Nouveau document : [évolutions depuis la 0.20.0](docs/evolutions-depuis-0.20.md), lié depuis le README.
- Moteur 0.23.3 : `restoreIgnored` ; 3 tests unitaires et 3 contrôles navigateur ajoutés.

# qbudget V0.23.2 — Anciennes opérations reconnues à l’import

- Correction de la 0.23.1 : une opération enregistrée par une version ancienne (sans compte source) n’était pas reconnue au réimport et apparaissait en double, sans ses tags. Elle est maintenant reconnue par date, libellé et montant ; la ligne du nouveau relevé reprend ses tags et sa récurrence.
- Vérifié : réimporter un relevé brut normalisé (BoursoBank, BPS, Revolut) n’ajoute rien. Importer la démo mois par mois (septembre puis octobre) ne produit aucun doublon à examiner.
- Documentation : import en ajout dans le README et le guide des rapprochements ; le CLI et le REPL gardent le remplacement.

# qbudget V0.23.1 — Importer sans effacer

- Correction : importer un relevé remplaçait toutes les opérations bancaires ; importer un deuxième compte effaçait le premier. Un relevé **s’ajoute** désormais.
- Une ligne strictement identique à une opération déjà présente (compte, date, libellé, montant) est reconnue et garde ses tags, récurrence et identifiant. Les opérations identiques le même jour sont appariées une à une ; un surplus est ajouté et signalé.
- **Doublons à examiner** (Classer › Rapprochements, compteur À faire) : une opération ajoutée qui ressemble à une existante (même compte, même montant, à 3 jours près) est présentée en comparatif. Gauche = déjà présente, droite = nouvelle ; « Garder la gauche », « Garder la droite » ou « Garder les deux », avec **Reporter les tags** (coché par défaut). En gardant un seul côté, la récurrence liée suit aussi ; en gardant les deux, seuls les tags sont recopiés.
- Une opération déjà présente sur la période couverte par le nouveau relevé mais absente de celui-ci est signalée (« Garder » / « Retirer »), jamais supprimée d’office.
- Une opération écartée ne revient pas au réimport du même fichier.
- **Historique des imports** dans Importer : date, fichier, opérations ajoutées / reconnues / à examiner par compte, liste dépliable des opérations ajoutées. Sauvegardé avec le budget.
- Le remplacement total reste disponible (« remplace toutes les opérations bancaires »), confirmé, puis retour automatique à l’ajout. La démo reste un remplacement.
- Moteur 0.23.1 : `mergeBankRows`, `resolveImportReview`. 11 tests unitaires, 6 contrôles navigateur ajoutés ; garde-fou : chiffres identiques dans les 27 situations.

# qbudget V0.23.0 — Une seule barre de temps

- **Une barre en haut**, commune à Pilotage, Classer › Journal et Analyser : Compte, **Du**, **Au**, raccourcis **Passé** (Mois en cours, 12 mois, Année en cours, Tout) et **Prévision** (Aucune, 1, 3, 12 mois : Au = fin du mois N mois après la date bancaire). Saisir Au fixe la date. Défaut : 12 mois de réalisé + 1 mois de prévision.
- Supprimés : l’horizon du Pilotage, « Prolonger jusqu’à la fin de prévision », les dates Du / Au propres au journal, la case « Afficher les prévisions ». Une seule période partout.
- **Date bancaire** déplacée dans Réglages › Comptes (« Réalisé jusqu’au »), avec « Revenir à la dernière date bancaire ». Dans Réglages › Comptes, la barre ne garde que le choix du compte.
- **Pilotage** : la courbe s’affiche de Du à Au, avec un trait pointillé « Date bancaire ». « Solde en fin de période » remplace la projection ; sans prévision, il donne le solde réalisé à Au. Les soldes restent calculés sur tout l’historique.
- **Flux mensuels** : correction, la prévision était ignorée. Les recettes et dépenses prévues s’ajoutent en barres hachurées.
- **Analyser** inclut la prévision quand Au dépasse la date bancaire, signalée à part (« dont X € de dépenses prévues »).
- **Classer › Journal** suit le compte choisi dans la barre.
- Filet de non-régression : réalisé identique dans les 27 situations ; écarts attendus (prévision d’un mois incluse par défaut dans Analyser, flux prévus) vérifiés puis référence mise à jour. 158 contrôles navigateur.

# qbudget V0.22.5 — Toutes les échéances dans le Pilotage

- **Prochaines échéances** affiche toutes les échéances jusqu'à la fin de prévision, et non plus les 5 premières. La carte garde sa hauteur (environ cinq lignes) : la liste défile dans la carte, molette, glisser ou clavier après tabulation.
- Le pied de carte indique le nombre total (« 29 échéance(s) jusqu'au 25 janv. 2027 · faire défiler la liste »). Les dates restent sur une ligne.
- Aucun calcul modifié ; filet de non-régression : chiffres identiques.

# qbudget V0.22.4 — Paiements identiques le même jour

- Correction : deux opérations identiques le même jour (même compte, libellé, montant, par exemple deux virements vers deux comptes que le CSV ne distingue pas) ne pouvaient devenir récurrentes que si l'on répondait « Annuler » à « Rattacher à la même récurrence ? ». Répondre OK les liait à une seule règle : une seule prévision par mois au lieu de deux.
- Règle : une récurrence ne tombe qu'une fois par jour. Une règle déjà liée à une opération de la même date n'est plus proposée au rattachement ; le deuxième paiement identique reçoit sa propre récurrence (fenêtre de fréquence avec explication, même fréquence pré-remplie).
- La question `confirm()` « OK / Annuler = créer » est remplacée par une fenêtre de choix aux boutons explicites et de même poids : « C'est le même paiement : rattacher » (une ligne par règle, les règles jumelles regroupées) ou « C'est un paiement de plus : nouvelle récurrence ». Aucun choix par défaut.
- Les récurrences sont reconnaissables partout où on les choisit : « libellé · compte · mensuel, le 5 · N opération(s) liée(s) ». Dans Classer › Modifier › Récurrence liée, une règle déjà liée à une opération ce jour-là est signalée et désactivée ; l'enregistrement la refuse aussi.
- Moteur inchangé (il gérait déjà plusieurs règles de même libellé) ; filet de non-régression : chiffres identiques.

# qbudget V0.22.3 — Prévisions en jaune dans les tableaux

- Régression corrigée (depuis 0.22.0) : Analyser › Opérations filtrées n'affichait plus les prévisions, car elles suivaient la période d'analyse qui s'arrête à la date bancaire. Elles reviennent en jaune jusqu'à la **fin de prévision**, comme avant, sans cocher « Prolonger » ; les graphiques d'analyse restent sur le réalisé.
- Le journal de Classer affiche aussi les prévisions en jaune (badge « Prévision »), de la date bancaire à la fin de prévision, tous comptes du cumul, même au-delà de la fin de période. Elles sont en lecture seule : non sélectionnables, jamais taguées en lot ; « Modifier » ou un clic ouvre leur récurrence. Filtre **Afficher › Prévisions**.
- Le total du journal ne change pas : les prévisions sont annoncées à part (« N prévision(s) en jaune jusqu'au …, non comptée(s) »). La recherche, les tags et les montants les filtrent comme les opérations ; « Sans tags » et « Libellés partiellement tagués » les masquent.
- Filet de non-régression : seules les situations attendues changent (lignes du journal et des opérations filtrées) ; tous les montants existants restent identiques.

# qbudget V0.22.2 — Une seule langue, un seul format

- Graphiques en français : mois (« 6 sept. », « oct. 2026 »), espaces des milliers (7 000), virgule décimale (28,2 %), infobulles de la barre d'outils. La traduction Plotly (`src/plotly-fr.js`) n'était jamais chargée : `locale:'fr'` retombait sur l'anglais.
- Dates : 01/09/2026 dans les tableaux et listes (journal, formulaire Modifier, opérations filtrées, aperçu des associations), « 1 sept. 2026 » dans les phrases ; plus aucune date 2026-09-01 à l'écran.
- Vocabulaire unique : **opération** (au lieu d'écriture / élément ; « ligne » pour le journal qui mêle opérations, récurrences et comptes), **prévision** (au lieu de FORECAST), **à dater** (au lieu d'en attente / flottante), **Périodicité** (au lieu de Type), **Réalisé ou prévu** (au lieu de Nature / État), badge **RÉALISÉ · importé**. Sunburst et Treemap gardent leur nom.
- Correction : le graphique du Pilotage n'est plus rogné en bas après un redimensionnement de la fenêtre (dates de l'axe coupées).
- Nouveau filet de non-régression `scripts/browser-guard.js` (lancé par `npm run test:browser`) : 27 situations (écrans, période, prévision, tags, compte) dont les montants affichés et les données des graphiques doivent rester identiques à `tests/fixtures/ui_golden.json`, et un contrôle de langue qui refuse dates ISO, mois anglais, décimales à point et mots bannis sur chaque écran.
- Moteur, calculs, soldes, prévisions et formats de fichiers inchangés (vérifié par le filet).

# qbudget V0.22.1 — Création des récurrences rétablie

- Régression corrigée : dans Classer › Journal › Modifier, choisir Périodicité « Récurrent » enregistrait le type sans créer de règle, donc sans aucune prévision et sans avertissement. La création n’était plus accessible que depuis Analyser › Écritures filtrées.
- Le champ **Récurrence liée** propose « Créer une récurrence… », sélectionné automatiquement quand on choisit « Récurrent » ; Enregistrer ouvre la fenêtre de fréquence habituelle (rattachement proposé si une règle de même libellé existe sur le compte). Une opération à dater doit d’abord être datée.
- « Récurrent » sans règle liée est refusé avec un message ; une ancienne annotation déjà dans cet état reste modifiable.
- **Réglages › Récurrences › Ajouter une récurrence** : compte, libellé, montant, fréquence, première échéance et fin facultative.
- Moteur, soldes, prévisions et formats de fichiers inchangés.

# qbudget V0.22.0 — Référentiel unique : période et tags partagés

- **Période d’analyse** « Analyser du … au … » choisie librement, avec raccourcis **Mois en cours**, **12 derniers mois** (par défaut), **Année en cours**, **Tout l’historique** et **Prolonger jusqu’à la fin de prévision**. La dernière date bancaire sépare le réalisé de la prévision : par défaut, l’analyse ne contient que du réalisé.
- La même période s’applique aux graphiques (dépenses, recettes, répartitions, flux mensuels), aux écritures filtrées et au journal (**Période du / au** en haut de Classer). Les opérations à dater, les règles et les comptes ne sont jamais masqués par la période.
- **Tags partagés** : la sélection à trois états du journal (✓ / ✕ / neutre, OU / ET, compositions) est celle d’Analyser, qui remplace le champ texte par les mêmes tags cliquables. La courbe **Impact filtré** du Pilotage suit ces tags et démarre au début de la période.
- Correction : le sunburst n’additionne plus tout l’historique jusqu’à la fin de prévision. Concordance vérifiée (tests unitaire et navigateur) : sur **Tous les comptes**, même période et mêmes tags, avec **✕ transfert_intercomptes** dans le journal, les dépenses du journal égalent la racine du sunburst. Le journal compte à part les opérations **à dater** (« N à dater non comptée(s) ») ; il inclut les comptes hors cumul, que les analyses excluent.
- Classer : le journal s’ouvre sur la période partagée (12 derniers mois). « Taguer toutes les correspondances », ici comme dans Analyser, n’agit que dans la période : choisir **Tout l’historique** pour classer l’ancien. « N sans tags hors période » signale ce qui reste à classer en dehors.
- Les tags choisis se combinent par défaut en **OU** (Analyser était en ET) ; le moteur et le CLI restent en ET. Un tag de catégorie « type » (Récurrent / Ponctuel) est maintenant reconnu aussi par Analyser.
- Performance : les tags d’une opération sont lus une seule fois par filtre ; l’analyse d’environ 10 000 opérations avec 40 associations passe de ~440 ms (0.21.3) à ~280 ms.
- Moteur : `operationMatchesFilter` accepte `excludeTags` et `compose` ; un tag est reconnu à travers sa catégorie (y compris Récurrent / Ponctuel issus du type) ; `hasOperationFilter` compte les exclusions. Le ET reste le mode par défaut du moteur et du CLI. `analysisRows` accepte une date de début.
- Les soldes, la projection et les formats de fichiers sont inchangés ; la sélection de tags et la période ne sont pas enregistrées.

---

# qbudget V0.21.3 — Tags à trois états dans le journal

- Classer › Journal › **Catégories → tags → opérations** : chaque tag cliquable a trois états. 1er clic **✓ sélectionné** (bleu), 2e clic **✕ exclu** (rouge), 3e clic neutre. Plusieurs tags peuvent être choisis ; « Voir tout » remet tout à neutre.
- Tags sélectionnés combinés en **Au moins un (OU, +)** par défaut, ou **Tous (ET, ×)** en option.
- Par défaut l’**exclusion prime** : une opération portant un tag exclu est masquée même si elle porte un tag sélectionné. L’option **Accepter les compositions** garde les opérations qui portent aussi un tag sélectionné (famille + epargne reste visible, epargne seul est masqué).
- Les tags se combinent désormais avec la recherche, les montants et les dates au lieu de les effacer ; le compteur, le total et « Taguer toutes les correspondances » suivent ce résultat.
- Interface uniquement : moteur et formats de fichiers inchangés.

---

# qbudget V0.21.2 — Filtres de montant signés

- Classer › Journal › Filtres avancés : les bornes **Montant min / max** sont désormais **signées** par défaut (les dépenses sont négatives : de -200 à -50 pour les dépenses entre 50 et 200 €). La case **Valeur absolue** retrouve l’ancien comportement (débits et crédits sans leur signe).
- Interface uniquement : moteur et formats de fichiers inchangés.

---

# qbudget V0.21.1 — Recettes et totaux du journal

- Analyser : nouveaux onglets **Recettes** (sunburst ou treemap) et **Répartition des recettes** (anneau par catégorie). Mêmes dimensions, filtres et exclusion des transferts intercomptes que pour les dépenses ; un clic ouvre les écritures correspondantes.
- Classer › Journal : le compteur affiche le **total signé** de tous les résultats filtrés, et la sélection affiche le **total des opérations cochées**. Le détail dépenses / recettes apparaît quand le filtre mélange les deux ; les autres devises sont totalisées à part.
- Interface uniquement : le moteur de calcul et les formats de fichiers sont inchangés.

---

# qbudget devC — Proposition d’interface (branche `devC`, publiée sur /devC/)

- Navigation latérale (barre d’onglets en bas sur mobile) qui suit le cycle importer → classer → piloter → analyser. **+ Ajouter une opération** et **Sauvegarder le budget** restent toujours accessibles.
- Pilotage : carte **À faire** avec les rapprochements, transferts, opérations sans tags et à dater. Chaque compteur ouvre la liste concernée, et le badge de **Classer** reprend le total.
- **Importer** devient un espace à part entière : relevés, démo et restauration de sauvegarde.
- **Classer** remplace Opérations et réunit Journal, Sans tags, À dater, Rapprochements, Transferts, Associations et Catégories, sans volet replié.
- Analyser : depuis un graphique, **Classer ces opérations** ouvre le journal limité aux opérations sélectionnées, et **← Retour au graphique** revient à la vue d’origine.
- Réglages : Comptes, Récurrences, Fichiers et affichage. Les textes d’aide longs sont repliés derrière un « ? ».
- Rapprochements groupés : regroupement par compte, libellé et montant ; **Traiter les cas sans risque** (global ou par groupe) reprend les identités dont tous les candidats portent les mêmes annotations ; **Confirmer comme distinctes** pour un groupe entier. 1 000 rapprochements sont traités en quelques dizaines de millisecondes.
- Le focus reste dans les filtres du journal après la fermeture d’un retagage ou d’une fiche, et le décompte « À faire » ne ralentit plus les rafraîchissements.
- Publication Pages : `/devC/` utilise ses propres clés de stockage et son bandeau ; moteur et formats de fichiers inchangés.

---

# qbudget V0.21.0 — Pilotage et classement

- Quatre espaces dédiés. Pilotage rassemble le solde, la projection, le point bas et les prochaines échéances, avec choix du compte et raccourcis d’horizon à un, trois et douze mois.
- Analyses partage la recherche et les filtres par tags entre dépenses, répartition, flux mensuels et écritures. Un clic sur un secteur ouvre les écritures correspondantes.
- Opérations réunit le journal, les opérations à dater et la saisie rapide. Réglages regroupe les relevés, les comptes, les récurrences et les catégories.
- Le retagage assisté présélectionne les affinités du poste et réutilise les derniers choix enregistrés. Une action applique les choix à toute la sélection.
- Le fichier de classement contient les tags, mémos, catégories et associations de libellés. Il se raccorde aux écritures reconnues et laisse les correspondances ambiguës à valider.

---

# qbudget V0.20.8 — Sauvegarde complète et restauration sans CSV

- Exporter sauvegarde complète produit un fichier réunissant les opérations bancaires chargées et les annotations natives, dont toutes les opérations manuelles réalisées, prévues et flottantes.
- Restaurer sauvegarde complète valide le fichier puis remplace le budget local après confirmation si nécessaire. Les identifiants, comptes, règles, tags, archives et préférences des graphiques sont conservés ; les dates de consultation sont restaurées. Aucun CSV complémentaire et aucun ajout en double lors d’une restauration répétée.
- Les échéances calculées ne sont pas figées comme écritures, le forecast est recalculé depuis les règles. Les fichiers invalides et les annulations ne changent pas les données ; les échecs de stockage restent signalés.
- L’export séparé des annotations reste inchangé et conserve déjà les saisies manuelles. Le bouton CLI est renommé Exporter annotations pour le CLI pour clarifier son contenu.
- Tests de restauration à l’identique, précision et devises, rapprochements en attente, archives, fichiers incomplets, annulation, persistance et parcours mobile après ajout de trois saisies manuelles.

---

# qbudget V0.20.7 — Abandon du rapprochement automatique des récurrences

- Retrait de la détection, des actions de validation automatique de périodicité et du backlog de récurrences dans l’interface. Les expériences 0.20.5 et 0.20.6 sont abandonnées ; aucun nouveau rapprochement de récurrences n’est produit.
- Récurrences manuelles, forecast, transferts, perspectives, catégories, retagage et interface mobile conservés.
- Anciennes propositions maintenues comme archives passives dans les annotations et leurs exports, sans action de détection. Les tags, annotations, liens et règles déjà validés ne sont pas effacés.
- Calendrier semestriel conservé pour que les règles déjà enregistrées restent calculables et éditables. Périodicité analytique revenue au fonctionnement Récurrent / Ponctuel.
- README actualisé et récapitulatif des évolutions ajouté dans RELEASE_NOTES.md. Tests de non-régression sur l’import, le rechargement, l’audit et les règles existantes.

---

# qbudget V0.20.6 — Priorité aux rythmes courts et propositions ponctuelles

- Ordre de recherche quotidien, hebdomadaire, mensuel, trimestriel, semestriel, annuel. Le contexte de dates du même libellé sert à privilégier le rythme court observé, même si un montant précis ne revient qu’une fois par an.
- Les montants restent séparés pour la validation ; les preuves de rythme sont affichées et revérifiées sans classer silencieusement les opérations de contexte. Les propositions et anciens brouillons annuels sont actualisés au nouveau scan.
- Ponctuel proposé uniquement pour une occurrence unique sur une plage bancaire d’au moins un an, sur le même compte source. Pas de règle prévisionnelle depuis une opération isolée. Une seconde occurrence peut faire revenir le groupe à valider.
- Annuel fondé sur un intervalle calendaire d’un an, jamais sur le seul changement de millésime. Classification et forecast restent séparés ; les règles existantes ne sont pas réécrites.
- Tests sur 24 mois à montants alternés, trous d’historique, vraies séries annuelles, plages insuffisantes, validation de ponctuel et actualisation du backlog.

---

# qbudget V0.20.5 — Rapprochement et validation des périodicités

- Détection stricte dès deux occurrences : libellé normalisé, montant signé exact, compte et devise identiques. Montants variables et regroupements par association ne sont plus utilisés pour proposer un groupe.
- Six rythmes proposés : quotidien, hebdomadaire, mensuel, trimestriel, semestriel et annuel, avec calendrier ancré et tolérances de dates visibles dans la documentation.
- Action Valider la périodicité dans le backlog : tags et annotations conservés, fréquence affichée dans la dimension automatique Périodicité, aucune règle ou modification du forecast. Création d’une règle explicite dans un volet facultatif séparé.
- Calendrier, prévision, audit et éditeurs compatibles avec semestriel. Fréquence détaillée issue des validations ou règles liées, sans tags manuels artificiels ; visible et recherchable dans l’éditeur.
- Preuves revérifiées avant validation, décisions sauvegardées et réexaminables, anciennes propositions compatibles, nouvelles occurrences soumises à validation sans doublon.
- Tests des six fréquences, changements de montant, validation sans effet financier, import/export, calendrier semestriel et backlog mobile.

---

# qbudget V0.20.4 — Mobile et fusion du tag personnel

- Interface mobile : actions de fichiers repliables, onglets accessibles pendant le défilement, champs et boutons agrandis, formulaires et catégories sur une colonne.
- Fiches d’opérations lisibles sur téléphone avec sélection, compte, montant et tags ; tri par champ et sens du tri disponibles sans les en-têtes du tableau. Tableaux détaillés conservés dans des zones défilables.
- Retagage et détail en plein écran, commandes accessibles pendant le défilement et blocage du fond de page. Réorganisation des dimensions par boutons tactiles ; flèches de déplacement des cartes conservées.
- Fusion explicite de personnel vers Perso dans les tags, anciennes annotations, dictionnaires et associations. Déduplication des tags et conservation de tous les motifs d’association. Les catégories personnalisées, champs libres, liens et calculs financiers sont préservés.
- Parcours Firefox à 320, 390, 768 et 844 pixels, retour au bureau et régressions sur la normalisation des tags.

---

# qbudget V0.20.3 — Retagage opération par opération

- Parcours depuis les résultats filtrés ou la sélection de l’éditeur, dans l’ordre du tableau et au-delà de la pagination. Compteur, Précédent, Passer et Enregistrer et suivant ; liste stable malgré les changements de tags.
- Tous les tags proposés par catégorie, y compris les catégories personnalisées. Un choix remplace uniquement les tags manuels de cette catégorie ; les catégories non modifiées, tags libres et autres annotations sont conservés.
- Tags par association identifiés, choix concurrents désactivés ; périodicité existante en lecture seule. Aucune règle ni fréquence créée par le retagage.
- Sauvegarde locale et exports habituels, erreurs de stockage visibles, navigation clavier dans le panneau et fermeture par Échap. Aucun changement aux écritures ou calculs financiers.
- Tests de remplacement atomique, tags libres, associations, export/import et parcours Firefox sur 205 opérations.

---

# qbudget V0.20.2 — Nouveau dictionnaire d’exploration

- Remplacement initial des anciennes catégories par Entité, Projet, Poste, Contexte, Finalité, Périodicité, Traitement / État et Variabilité. Même schéma de catégories version 1 ; exemples JSON synchronisés.
- Aucun tag d’opération supprimé ou renommé. Les tags absents du dictionnaire restent libres. Noms distincts pour les usages de loisirs et quotidien ; remboursement reste un traitement.
- Perspectives Projet et Finalité disponibles ; choix graphiques Nature et Traitement adaptés aux nouveaux noms. Création et édition des catégories toujours disponibles, personnalisations ultérieures conservées dans le navigateur et les annotations.
- IK et noteDeFrais restent dans Poste. Flux calculé, Compte / Support et fréquence détaillée différés, sans simulation par tags ni modification des calculs financiers.
- Régressions couvertes : ancien stockage navigateur, anciens imports, tags libres, absence de double comptage et création persistante d’une catégorie.

---

# qbudget V0.20.1 — Perspectives guidées et exploration libre

- Questions compactes dans le Sunburst / Treemap : répartition perso/pro et contextes, puis projets et finalités lorsque leurs catégories sont configurées. Compatibilité avec Nature et priorité à Poste ; aucun renommage automatique.
- Sélection et ordre des dimensions propres au graphique, indépendants du dictionnaire et du camembert. Masquer ou réintroduire une dimension conserve ses tags ; profondeur de 1 à 8, ordre modifiable par glisser-déposer ou Alt + flèches.
- Préférences conservées dans le navigateur et les annotations JSON, anciens fichiers compatibles. Filtres et calculs inchangés ; Compte, Flux calculé et périodicité détaillée différés.
- Vérifications des totaux, de la navigation vers les opérations, de la persistance et du clavier.

---

# qbudget V0.20.0 — Corrections de fiabilité et outils Node uniques

- Rattacher une annotation ne crée plus d’alias concurrent d’une autre identité bancaire : les tags futurs ne peuvent plus être détournés lors du retour d’une opération absente d’un import partiel.
- Export CLI au format natif incluant toutes les manuelles et flottantes, et restauration des anciens exports qui les stockaient dans `rows`. Échecs de stockage signalés durablement, sans message de sauvegarde réussie ; les données en mémoire restent exportables.
- Noms de comptes contenant « · » préservés ; ancienne migration limitée aux correspondances prouvées et sans fusion de références ambiguës.
- Dates calendaires strictes, horizons CLI/REPL cohérents en fin de mois et comptes sans transaction accessibles dans le REPL. Calendrier de récurrences partagé par prévision et audit, sans plafond silencieux de 600 échéances.
- Soldes et projections EUR indisponibles avec diagnostic si le périmètre contient une devise incompatible, sans conversion ou suppression de ligne. Le tableau de bord utilise directement la prévision du moteur.
- Index locaux de rapprochement et contextes de lecture par calcul/rendu, formatteurs monétaires réutilisés, absence de reconstruction des backlogs cachés et préservation des brouillons ouverts.
- Importateur Node utilisant le même normaliseur que le navigateur, générateurs Node et suppression des quatre scripts Python. Formats numériques configurables, encodages, précision décimale et CSV multilignes couverts sans moteur d’import parallèle.
- Tests de régression sur les défauts reproduits et parcours fonctionnels Firefox versionnés, exécutés en CI avant publication. Documentation courante réécrite, historique conservé ici.

---

# qbudget V0.19.12 — Validation des transferts en un clic

- Suppression de la confirmation supplémentaire pour ajouter `transfert_intercomptes` depuis le backlog, sur une paire ou en groupe. Le clic sur le bouton constitue la validation.
- Vérification des correspondances au moment de l’ajout et refus atomique des données devenues ambiguës conservés.

---

# qbudget V0.19.11 — Transferts intercomptes potentiels

- Détection manuelle des paires lisibles : même date, même devise, montants exactement opposés et comptes distincts, y compris deux comptes sources d’une même banque.
- Backlog sauvegardé avec preuves et décisions d’ignorer ; ambiguïtés signalées sans choix arbitraire. Les doubles débits restent manuels.
- Valider ajoute uniquement `transfert_intercomptes` aux deux lignes. Les tags présents déterminent le traitement, y compris après une édition manuelle ; aucun état de validation indépendant.
- Validation groupée revérifiée et atomique ; imports partiels, réordonnancement et anciennes sauvegardes compatibles. Aucun changement aux montants, soldes ou exports d’audit.
- Proposition de catégories d’exploration documentée et JSON facultatif, sans modification du catalogue par défaut ou des données personnelles.

---

# qbudget V0.19.10 — Tri et nombre de lignes dans l’éditeur

- En-têtes de données cliquables au clavier comme à la souris : date, compte, élément, montant signé et tags. Alternance croissant/décroissant avec flèche et indication accessible du sens.
- Tri de toutes les correspondances avant découpage de l’affichage, valeurs absentes en fin de liste dans les deux sens et égalités stables. Filtres et sélection restent actifs.
- Choix de 120, 250, 500 ou 1 000 lignes par affichage, conservé lors des recherches ; le bouton d’affichage supplémentaire utilise le même nombre.
- Aucun changement de l’ordre bancaire enregistré, des annotations, des calculs financiers ou du format JSON.

---

# qbudget V0.19.9 — Repérage et suggestion de tags dans l’éditeur

- Cases Sans tags et Libellés partiellement tagués, combinables avec la recherche et les filtres existants. Les résultats sont les correspondances du tableau, taguables par sélection ou en totalité sans mot-clé.
- Comparaison du même libellé normalisé sur le même compte source, dans tout l’historique chargé ; tags manuels et automatiques pris en compte.
- Préremplissage modifiable avec les tags communs aux opérations similaires taguées. Aucun choix arbitraire en cas de contradiction, aucune application automatique et aucune saisie manuelle écrasée.
- Repérage sans modification des opérations, annotations, règles, montants ou calculs. Les corrections utilisent le format JSON existant.

---

# qbudget V0.19.8 — Ajout groupé de plusieurs tags

- Ajout de plusieurs tags séparés par des virgules, sur la sélection ou sur tous les résultats filtrés, dans le tableau de bord et l’éditeur.
- Seuls les tags manquants sont ajoutés, sans doublons de casse ; les tags existants, annotations et calculs sont préservés. Les compteurs portent sur les opérations modifiées.
- Le retrait reste limité à un seul tag, avec une aide explicite lorsque plusieurs sont saisis. Le format JSON ne change pas.

---

# qbudget V0.19.7 — Backlog des récurrences potentielles

- Détection déclenchée manuellement sur les opérations réalisées : compte source, libellé normalisé ou alias explicites, au moins trois occurrences régulières.
- Backlog persistant avec opérations observées, montant et fréquence proposés, création modifiable puis confirmée ou décision d’ignorer réversible.
- Aucune modification financière avant validation. Création d’une règle native, tags conservés et échéances auditables par les exports existants.
- Scans sans doublons, décisions exportées et restaurées en JSON ; création refusée sur un historique devenu absent ou modifié.

---

# qbudget V0.19.6 — Retrait groupé des tags manuels

- Retrait d’un tag sur la sélection ou sur tous les résultats filtrés, dans le tableau de bord et l’éditeur, y compris au-delà des limites d’affichage.
- Aperçu du nombre d’opérations concernées et confirmation avant retrait ; correspondance exacte et insensible à la casse.
- Autres tags, annotations, identifiants, opérations flottantes, règles et montants conservés. Le champ historique `tag` est mis à jour pour éviter toute réapparition du tag supprimé.
- Les tags d’associations ne sont pas supprimés : le nombre d’opérations où le tag restera automatique est signalé. Les associations et le type restent gérés dans leurs réglages.

---

# qbudget V0.19.5 — Rapprochements à traiter après import

- Les ambiguïtés d’identité sont reportées dans une liste persistante : plus de questions de rapprochement pendant l’import navigateur.
- Toutes les lignes sont conservées et comptées ; les annotations incertaines ne sont pas attribuées automatiquement. Le bandeau indique que les statistiques par tags peuvent évoluer après traitement.
- Rattachement à une identité historique ou confirmation d’une opération distincte après import, sans fusion de lignes ni écrasement d’annotations différentes.
- Liste sauvegardée dans le registre d’identités du JSON existant. Imports partiels, opérations flottantes et associations de libellés préservés ; mode CLI strict inchangé.

---

# qbudget V0.19.4 — Réimports fiables et associations de libellés

- Identités bancaires stables et rapprochement au réimport, avec migration compatible des annotations et résolution explicite des ambiguïtés. Opérations manuelles et flottantes préservées.
- Associations de mots ou expressions littérales vers un tag existant, avec conditions OU, aperçu avant enregistrement et modification/suppression dans l’éditeur.
- Classement recalculé sur les opérations existantes et les futurs imports, sans copier les tags automatiques dans les annotations manuelles ni modifier les libellés originaux.
- Associations persistantes dans le navigateur et dans les annotations JSON ; même comportement dans le moteur Node et le navigateur. Anciens fichiers acceptés.
- Version produit, interface, éditeur, annotations et moteur en 0.19.4 sur dev. Aucune modification des calculs financiers ou création automatique de récurrences.

---

# qbudget V0.19.3 — Éditeur compact, sélection multiple et filtres montant/période

- **Tableau compact pleine largeur** dans l'onglet Éditeur ; aucune liste latérale étroite, pas de défilement horizontal au format bureau. Détail modifiable dans une fenêtre à la demande, non ouvert par le simple fait de sélectionner une ligne.
- Clic, `Ctrl/Cmd + clic`, `Shift + clic` pour la sélection ; recherche **Texte et Regex inchangée**, avec actions séparées pour taguer la sélection ou **toutes** les correspondances, même au-delà du lot affiché.
- Filtres **montant absolu min/max** (positifs, inclusifs, virgule ou point décimal) et **date de début/fin** inclusives, tous combinables avec recherche Texte/Regex. Filtre montant ou date seul suffit à autoriser l'action groupée ; valeurs invalides bloquées. Les opérations flottantes sont exclues uniquement si la période les exclut.
- Bouton « Effacer ces filtres » sans effacer la recherche ; les filtres sont une sélection temporaire, ni règles ni données persistées.
- Moteur financier, tags, prévisions, import/export JSON et CSV **inchangés**. Seul le module Éditeur est en 0.19.3 ; l'enveloppe produit affiche 0.19.3.
- Tests unitaires de sélection, de bornes, de combinaison Regex+période+montant, de taggage et de conservation des montants ; vérification de l'interface sous Chromium via chargement direct des scripts, sans publication distante.

---

# qbudget V0.19.2 — Recherche Regex et taggage des correspondances

**Sélectionner → vérifier → taguer, sans règle implicite.** La recherche existante du tableau de bord et celle de l'éditeur acceptent désormais un mode **Texte** (comportement historique) ou **Regex** (expressions régulières natives JavaScript, insensibles à la casse).

Exemples :

- `CARREFOUR|AUCHAN|LECLERC` : plusieurs commerçants en une recherche.
- `^VIR|VIREMENT` : libellés qui commencent par VIR ou comportent VIREMENT.
- `ESSENCE|CARBURANT|PÉAGE` : regrouper les frais de déplacement pour inspection.

La recherche s'applique comme avant aux **libellés, comptes et tags** (ainsi qu'à la devise côté tableau de bord). Les filtres Compte, Type et Tags ET/OU restent combinables. **Le tableau lui-même constitue l'aperçu** ; une ligne indique combien d'opérations enregistrées correspondent et combien d'échéances `FORECAST` ne sont pas modifiables. Dans l'éditeur, le compteur donne aussi le nombre d'opérations taguables dans les résultats.

**Deux actions différentes :**

1. « Ajouter le tag aux lignes sélectionnées » reste disponible et ne touche que les cases cochées.
2. « Taguer toutes les correspondances » ajoute le tag à **toutes les opérations enregistrées** répondant à la recherche, y compris au-delà des 150 premières affichées. L'éditeur propose la même action sur les opérations de ses résultats. L'action exige un motif non vide, un tag et une confirmation explicite. Les tags existants sont conservés, et les tags déjà présents ne sont pas dupliqués.

Une Regex invalide affiche un message et **bloque le taggage groupé** au lieu d'élargir les résultats. Limite de 250 caractères par motif. Les expressions utilisent la syntaxe JavaScript (`RegExp`), sans notation `/.../`. Aucun pattern n'est enregistré comme règle ni appliqué automatiquement aux imports : cette automatisation pourra être envisagée plus tard si elle devient utile.

**Architecture :** aucune dépendance ajoutée, aucun nouveau format, aucun calcul financier changé. Le module Moteur passe en 0.19.2 parce que son **filtre partagé** sait interpréter Regex ; les calculs de soldes et prévisions ne changent pas. Interface et Éditeur passent en 0.19.2 ; les autres modules gardent leur version. Les imports/exports natifs `operations.csv`, `qbudget-annotations.json` et `qbudget-categories.json` ne changent pas. Pense à exporter tes annotations avant mise à jour.

**Tests :** tests Node pour les Regex, les motifs invalides, les tags ET/OU, la prévision, l'absence de doublon, les soldes et l'audit. Vérification interactive dans Chromium avec Plotly réel, en chargeant les scripts par injection (le navigateur de cet environnement bloque l'ouverture directe des fichiers locaux). Le déploiement GitHub Pages n'a pas été testé.

---

## 0.19.1 — Accélération des interfaces (9 novembre 2026)

- Évite tous les rendus de vues masquées, notamment Plotly pendant une édition et l'éditeur sur chaque sauvegarde.
- Affichage progressif : 150 lignes par lot dans le tableau, 120 éléments par lot dans l'éditeur ; recherches et filtres restent globaux.
- Rubrique des liens catégories/tags calculée uniquement à son ouverture, en un passage sur les écritures ; sélection d'élément sans reconstruire la liste entière.
- Courbes historiques en O(n log n), module `src/history-plot.js`, moteur financier inchangé et points vérifiés sur données de test.
- Rafraîchissement des graphiques légèrement différé pour les filtres saisis au clavier et redimensionnement sans reconstitution de tous les graphiques.
- Publication GitHub Pages du nouveau module ; annotations JSON et CSV inchangés.

# V0.19.0 — Éditeur de données intégré à qbudget

- Navigation entre **Tableau de bord** et **Éditeur de données**, partageant le même modèle en mémoire, les mêmes opérations, les mêmes catégories et le même stockage local. Une seule application, aucun second outil à installer.
- Vue éditable des saisies manuelles, annotations bancaires, récurrences, comptes/références ; liaisons visibles par leurs libellés plutôt que par leurs identifiants techniques ; références orphelines conservées et recherchables.
- Dictionnaire de catégories **déplacé**, pas recopié ; exploration catégorie → tag → opérations, filtre/recherche.
- `src/annotations.js` centralise le **format natif** d'export/import d'annotations, partagé par les deux vues. `qbudget-categories.json` reste inchangé. Pas de nouveau schéma. Champs JSON inconnus et identifiants conservés. Import atomique et confirmation avant remplacement des annotations locales.
- `src/editor.js` expose l'interface indépendante du moteur ; aucun changement à `src/engine.js`, `src/tags.js`, `src/normalize.js`, `src/visual-select.js`. GitHub Pages, documentation et suite de tests mis à jour.
- Tests : 110 automatisés réussis et 18 étapes interactives Chromium avec Plotly réel (scripts injectés). Aucune erreur JS. Déploiement GitHub Pages non validé en ligne.

## V0.18.5 — Saisies manuelles et prévisions dans les répartitions

- Camembert, Sunburst et Treemap : les **saisies manuelles datées** (réalisées ou prévues) sont incluses, ainsi que les **échéances récurrentes calculées** jusqu’à la date de fin de prévision choisie.
- Les écritures enregistrées sont conservées une seule fois, les récurrences sont virtuelles et non enregistrées ; les opérations flottantes sans date restent exclues.
- Les comptes hors cumul restent exclus de la vue globale et consultables individuellement ; filtres par tags et exclusion `transfert_intercomptes` conservés.
- Rappel explicite du périmètre analysé à côté des graphiques, avec compteurs par provenance. Les graphiques montrent les **dépenses brutes**, non des soldes ou flux nets.
- Navigation depuis le camembert / Sunburst / Treemap : les lignes `FORECAST` sont retrouvables dans le tableau même si la case générale « Afficher les récurrences futures » est décochée. Elles demeurent non éditables.
- Modules modifiés : `src/ui.js` et `src/visual-select.js` (v0.18.5). Moteur `src/engine.js` (v0.16.0) inchangé.
- Tests de régression : présence des opérations manuelles datées, bornes d’horizon, exclusion des flottantes, conservation des comptes exclus et des montants, clic graphique vers FORECAST ; test interactif Chromium avec Plotly.

**Attention** : aucun rapprochement automatique n’est effectué entre une saisie datée et une échéance générée semblable. Les deux peuvent apparaître dans une même répartition et doivent être auditées séparément.

# V0.18.4 — Navigation graphique et Treemap

- Vue au choix **Sunburst / Treemap Plotly** dans le même panneau, sans ajout de dépendance ; partage de l’ordre des catégories, du curseur de profondeur et de la même agrégation de dépenses.
- Cliquer sur une part du camembert ou un nœud Sunburst/Treemap affiche **les écritures exactes qui composent son montant** dans le tableau, avec un compteur, un total et un bouton de retour. La sélection par clic ne change pas les filtres globaux ni les soldes.
- Exclusions de transferts respectées ; aucun montant multiplié par le nombre de niveaux ou de tags. La somme du détail est recomptée une fois par opération source.
- Petit module indépendant `src/visual-select.js` (0.18.4), interface 0.18.4 ; moteur financier 0.16.0, tags 0.18.3 et normalisation 0.15.0 inchangés. Choix de vue exportable en JSON, publication Pages inclut le nouveau module.
- 99 tests automatisés, parcours Chromium/Plotly : affichage Treemap, sélection camembert/Sunburst/Treemap et retour au tableau ; aucun changement du moteur financier.

# V0.18.3 — Transferts intercomptes dans les répartitions

- Nouveau tag prédéfini `transfert_intercomptes` dans la catégorie **Traitement** ; les tags des écritures demeurent libres, aucune détection ou attribution automatique.
- Camembert et Sunburst excluent **par défaut** les opérations portant ce tag, avec option synchronisée sur les deux cartes pour afficher les transferts. Filtre appliqué après les filtres de recherche / période / compte, sans modifier le moteur financier.
- Solde, prévision, audit, flux mensuels, tableau des opérations et courbe d'impact ne sont jamais modifiés par cette préférence d'affichage.
- Préférence conservée dans le navigateur et l'export/import des annotations. Migration ciblée du dictionnaire Traitement conservé à l'identique depuis la version précédente ; les dictionnaires personnalisés restent respectés.
- Versions : interface et module Tags 0.18.3 ; moteur 0.16.0 et normalisation 0.15.0 inchangés.

# V0.18.2 — Tableau compact : données puis tags par catégorie

- Chaque opération enregistrée ou prévisionnelle est affichée sur deux lignes visuelles : informations financières en haut, tags regroupés par catégorie et contrôles en dessous. Le modèle et les calculs restent inchangés.
- La liste de tags, le type, le lien aux récurrences et les alertes de doublon restent accessibles sous chaque écriture. Les prévisions calculées restent en lecture seule ; sélection et ajout groupé de tags inchangés.
- Aucune dépendance ajoutée ; seul le module UI est passé en version 0.18.2.

# V0.18.1 — Onglets de dimensions à côté de leur graphique

- Les onglets de catégories sont déplacés depuis la rubrique d’édition des tags vers le **haut du panneau Sunburst**, directement au-dessus du graphique ; le réordonnancement agit immédiatement sur le Sunburst et les colonnes du tableau.
- Suppression du saut automatique vers l’éditeur lorsqu’on clique sur un onglet : la visualisation reste sous les yeux. Le glisser-déposer et le raccourci Alt + ←/→ restent disponibles.
- Le dictionnaire, son import/export JSON, l’ordre persistant des catégories et le moteur financier sont inchangés. Mise à jour de l’interface seule (0.18.1) ; module Tags toujours 0.18.0.

# V0.18.0 — Ergonomie Sunburst et réorganisation des catégories par onglets

- **Curseur de profondeur stable** : largeur et position fixes (2 à 8), quelle que soit la longueur de la description dynamique des dimensions affichée à droite. Mise en page responsive sans bibliothèque.
- **Onglets de catégories glissables** au-dessus du dictionnaire, à la place des boutons ↑/↓ catégorie par catégorie. Un déplacement réordonne simultanément les colonnes du tableau et les dimensions du Sunburst. Possibilité de réordonner au clavier avec Alt + ←/→.
- L'ordre des catégories est toujours enregistré dans le dictionnaire actuel (local et JSON import/export). Aucune modification des opérations, montants, comptes, soldes, règles, graphiques de flux ou de répartition.
- Versions mises à jour : application, interface et module Tags 0.18.0 ; moteur et normaliseur inchangés. Deux nouveaux tests de non-régression, soit **86 tests**. Vérification interactive Chromium/Plotly du déplacement des onglets et de la position du curseur ; vérification du rechargement local non réalisée en navigateur, mais export/import de l'ordre testé.

# V0.17.0 — Catalogue de catégories, import/export JSON dédié, taggage groupé, modules visibles

- Six catégories de tags fournies par défaut, éditables et remplaçables sans toucher aux opérations ; anciens réglages locaux respectés.
- Export JSON autonome `qbudget-categories.json` + import validé avant modification, sans effet sur les annotations bancaires ou les références ; fichier d'exemple livré.
- Filtrage par mot-clé/compte/tags puis sélection individuelle ou de toutes les lignes affichées ; ajout d’un tag en masse sans écraser les tags précédents. Lignes de forecast calculées jamais modifiables ; sélection remise à zéro aux changements de filtre.
- Extraction de l’interface vers `src/ui.js`, nouvelle bibliothèque autonome `src/tags.js`, versions spécifiques des modules affichées dans l’interface ; scripts GitHub Pages mis à jour pour publier les nouveaux modules.
- 84 tests automatisés, vérification Chromium/Plotly avec 24 opérations « Supermarché », valeur globale inchangée et réimport du catalogue JSON. Pas de dépendance supplémentaire.

# V0.16.0 — Tags organisés et exploration multidimensionnelle façon Wallex

- Dictionnaire éditable de catégories et tags : les tags restent saisis librement, et le tableau les redistribue automatiquement dans une colonne par dimension, dans l’ordre choisi avec ↑/↓. Aucun changement des opérations bancaires ni des formules de solde.
- Nouvelle rubrique de gestion des catégories ; ajout, renommage, édition des valeurs, suppression, réordonnancement. Les tags non classés restent consultables et éditables ; un tag appartient à une catégorie au maximum pour rendre le regroupement déterministe.
- **Sunburst Plotly** : reprend l’ordre des dimensions du tableau et propose un curseur de profondeur de 2 à 8 ; si le dictionnaire possède moins de catégories, il affiche seulement les catégories disponibles. Un même montant apparaît une seule fois par niveau, y compris en présence de plusieurs tags de la même catégorie. Sans dictionnaire, le mode historique tag/libellé reste disponible.
- **Camembert Plotly** : boutons radio indépendants pour choisir la catégorie de répartition, sans modifier le tableau ni le Sunburst.
- La dimension Périodicité peut afficher un tag explicite (`Récurrent`/`Ponctuel`) ou reprendre à défaut la classification historique du tableau, sans créer de récurrence. Ce n’est ni l’état d’une opération (réalisé, prévu, flottant) ni une règle financière.
- Démo avec six dimensions configurées à partir des tags existants ; jusqu’à huit dimensions sont possibles en ajoutant des catégories. Filtres existants, comptes exclus du cumul, opérations flottantes, import bancaire local et exports inchangés.
- Export/import des annotations JSON inclut le dictionnaire, le choix du camembert et la profondeur. Anciens exports sans catégories acceptés. Les fonctions du moteur demeurent accessibles en Node.js pour tester et expérimenter.
- Tests ciblés de taxonomie, niveaux 2 à 8, non-duplication des montants, indépendance des soldes et navigation ; parcours Chromium avec Plotly réel (démo, slider, camembert, réorganisation) sans erreur JavaScript.

# V0.15.0 — Normalisation des relevés dans le navigateur

- Import direct de plusieurs CSV bancaires bruts (BoursoBank, BPS, Revolut), sans dépendance ni serveur : sélection → prévisualisation → import explicite.
- Même configuration `banques.json` embarquée localement ; profils personnalisés rechargeables via l'interface.
- Encodages UTF-8 (avec BOM) et Windows-1252, détection des formats, dates ISO, décimales virgule/point et traitement correct des débits BPS négatifs.
- SHA-256 identiques au script Python (Web Crypto ou repli JS natif), doublons **signalés et conservés**, jamais supprimés ; sortie CSV optionnelle pour le CLI.
- Échec atomique sur fichiers/lignes invalides, sans modifier les données du tableau ; parcours ancien « CSV déjà normalisé » conservé.
- Tests de parité octet pour octet navigateur/Python, sans modification du moteur de soldes ni des prévisions.

# V0.14.0 — Filtrage partagé et impact cumulé indépendant des soldes

- Recherche, type et tags ET/OU partagés entre tableau des opérations et graphiques de flux / répartition / sunburst.
- Superposition conditionnelle sur le graphique de trésorerie d'une courbe d'impact financier filtré (cumul signé partant de zéro, axe droit séparé, réalisé plein / futur tirets). Soldes bancaires et audit inchangés.
- Respect des comptes exclus du cumul ; les opérations flottantes restent hors calcul ; les récurrences futures sont projetées seulement si leur affichage est activé.
- Fonction pure `operationMatchesFilter` et `filteredImpact` dans le moteur, réutilisables pour les tests et la console `qbudget.impact()`.
- 61 tests automatisés réussis, parcours Chromium/Plotly de la démo et filtrage « Essence » sans altération du solde.

# V0.13.0 — Comptes exclus du cumul et sections réorganisables

- Inclusion/exclusion explicite de chaque compte dans les calculs globaux ; consultation indépendante toujours possible, données et audit complet inchangés.
- Vue « Tous les comptes » : cumul des comptes inclus + courbe distincte par compte exclu (légende « hors cumul »), sans double comptage. Flux, catégories et indicateurs agrégés respectent l'inclusion.
- Sauvegarde `excludedAccounts` dans le modèle et l'export/import JSON d'annotations, rétrocompatibilité avec les anciens exports ; le moteur et le CLI partagent les mêmes règles.
- Déplacement de l'ensemble des cartes (y compris les graphiques et indicateurs) via poignée HTML5 Drag & Drop, boutons ↑/↓, remise en ordre d'origine ; ordre sauvegardé séparément dans localStorage, aucun effet sur les calculs.
- `qbudget.comptes()` dans la console ; invariant ajouté à `qbudget.test()`.
- 55 tests automatisés réussis. Vérification complémentaire Chromium avec Plotly réel : Qonto et BPS exclus, consultation individuelle, courbes, glisser-déposer et reset.

# V0.12.0 — Démo pro/perso et affichage des échéances calculées

- Démo fictive enrichie : compte Qonto SASU avec solde 0 €, essence/péage/restaurant datés et payés côté personnel, remboursements IK et note de frais en paires pro (−) / perso (+), flottantes.
- Les tags expriment le contexte et la relation entre contreparties ; aucune génération automatique de remboursement.
- Le tableau des opérations peut afficher ou masquer les occurrences récurrentes futures, calculées depuis l’audit commun. Elles ont un indicateur « FORECAST · calculé », un style distinct, aucune commande d’édition et ne sont jamais écrites dans les données.
- Affichage explicite du statut des autres opérations (réelles importées, réalisées manuellement, prévues saisies).
- API de consultation/test en lecture seule depuis la console navigateur : `qbudget.help()`, `qbudget.test()`, `qbudget.demo()`, `qbudget.pending()`, `qbudget.forecast()`, `qbudget.recurrences()`, `qbudget.snapshot()`.
- 49 tests automatisés réussis incluant des invariants de parité de l’audit, d’exclusion des flottantes et d’import/export.

# V0.11.0 — Opérations flottantes et compte Qonto

- Compte créé explicitement sans transaction, solde de référence initial.
- Opérations manuelles sans date, visibles dans une file filtrable (tags ET/OU), planifiables avec le calendrier.
- Exclusion explicite des opérations flottantes de tous les calculs et de l'audit CSV.
- Import CSV actualisable sans effacer opérations manuelles, comptes, règles ni annotations.
- Export/import d'annotations préservant les comptes et opérations en attente.
- Tests supplémentaires de non-régression, sérialisation et CLI.

# Historique des versions de qbudget

## 0.10.0 — CLI et REPL interactif
- `qbudget` ouvre un REPL dans un terminal interactif, `qbudget repl` le lance explicitement ; les commandes CLI existantes restent disponibles.
- CSV normalisé et annotations chargés une seule fois pendant la session ; consultation des soldes, des récurrences et des prévisions.
- Simulations **non sauvegardées** : ajuster une récurrence avec `set-rule`, comparer plusieurs valeurs avec `compare`, rétablir avec `reset`.
- `export` dans le REPL produit le même CSV d'audit déterministe (virgule décimale) que le CLI, uniquement sur demande explicite.
- Tests automatisés de parité du REPL, d'absence de modification des fichiers et de compatibilité du CLI non interactif.


## 0.9.8 — Cohérence et démonstration unifiée

- Numéro de version affiché dans le navigateur et l'onglet, accessible par `qbudget --version` et `python3 import_releves.py --version`.
- `package.json` fait référence : `scripts/sync-version.py` génère `src/version.js`, et les tests détectent les divergences.
- Le bouton **Charger une démo fictive** utilise les mêmes **92 opérations**, **12 règles** et **3 soldes de référence** que `tests/fixtures/life_2026_*` ; `scripts/build-demo.py` génère `src/demo.js` et les tests en vérifient le contenu exact.
- Les exports normalisés (importateur et CLI) ont **`;` pour séparateur de colonnes** et **`,` pour séparateur décimal**, configurables via `banques.json` pour l'importateur.
- Les opérations et les échéances liées restent toutes visibles, sans suppression automatique ; cette règle est couverte par un test. L'interface de signalement/décision pour ces cas reste à créer.
- Les tests et la cohérence des modules sont vérifiés **avant** le déploiement GitHub Pages.
- `.gitignore` protège aussi tous les CSV à la racine du dépôt ; les fixtures sous `tests/fixtures` restent versionnées.
- 27 tests Node réussis et importateur testé. Une vérification en Chromium, avec chargement de la démo et export CSV, a été effectuée hors GitHub Actions.

## 0.9.7

- Sélection de la date de fin du forecast au calendrier.

## 0.9.6

- Export CSV d'audit depuis le navigateur.

## 0.9.5

- Virgule décimale dans l'export CSV d'audit CLI.

## 0.9.4

- Export CSV déterministe depuis le CLI.

## 0.9.3

- Scénario fictif de 55 jours dans la suite de tests.
