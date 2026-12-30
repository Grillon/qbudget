# qbudget — Notes de version

Le [README](README.md) décrit l’utilisation actuelle. Le [CHANGELOG](CHANGELOG.md) conserve le détail historique.

## 0.33.0 — Recherche de fonctions et choix expliqués

**Rechercher une fonction** (menu, ou Ctrl+K) vous mène à n’importe quel écran ou réglage. L’onglet **Rapprochements** s’appelle désormais **À vérifier** : chaque réponse indique ce qu’elle change.

## 0.32.3 — Bandeau des relevés à compléter

Le signalement des relevés à compléter tient dans un bandeau court, avec un bouton **Importer**.

## 0.32.2 — Comptes arrêtés à des dates différentes

Si un compte est importé jusqu’au 28 et les autres jusqu’au 11, les échéances des autres comptes entre ces deux dates restent prévues au lieu de disparaître. Le **Pilotage** signale les relevés à compléter et affiche le total des entrées et des sorties prévues.

## 0.32.1 — Relevé Qonto avec identifiant et statut

Le relevé Qonto peut contenir l’identifiant et le statut des opérations. Celles qui ne sont pas terminées sont écartées et comptées, et une TVA illisible ne bloque plus l’import.

## 0.32.0 — TVA par opération

La TVA se saisit sur n’importe quelle opération, en montant ou en taux, et se lit dans les relevés Qonto. Le **Pilotage** montre la TVA collectée, récupérable et à verser, ainsi que les achats où elle manque. Vos dépenses perso restent ignorées, sauf celles à vous faire rembourser. Pour compléter des opérations déjà importées, réimportez simplement le relevé avec TVA.

## 0.31.1 — Relevé de compte Qonto

Le relevé de compte de Qonto (CSV, colonnes `account`, `Date`, `amount_value`, `side`…) est reconnu. Utilisez toujours le même type d’export : les deux ne donnent ni la même date ni le même libellé.

## 0.31.0 — Relevés Qonto

Importez directement l’« Export complet des données » de Qonto, au format CSV. Les opérations encore en cours sont ignorées et comptées : elles entreront à l’import suivant, une fois réglées.

## 0.30.0 — Virements jumeaux, passé estimé, CSV en ajout

Les virements du même jour et du même montant s’apparient à la main dans **Classer › Transferts**. Dans **Analyser**, une case estime vos récurrences avant votre premier relevé, sans toucher aux soldes. En ligne de commande, plusieurs CSV peuvent être ajoutés les uns aux autres.

## 0.29.0 — Scénarios

« Et si la mission s’arrêtait en mars ? » Dans le **Pilotage**, créez un scénario (fin de mission, congés, récurrences qui s’arrêtent) et comparez-le à votre budget actuel : solde final et point bas, côté perso et côté société. Votre budget n’est pas modifié.

## 0.28.0 — Forfait repas comparé aux repas payés

Réglez le forfait par jour de déplacement dans **Réglages › Récurrences**, avec les tags de vos repas. Le **Pilotage** montre chaque mois si le forfait couvre ce que vous dépensez pour manger, et l’estime pour les mois à venir.

## 0.27.1 — Deux branches : main et dev

L’adresse `/devC/` est retirée. La version principale est à la racine, la version à essayer sur `/dev/`. L’application ne change pas.

## 0.27.0 — Espace Outils et indemnités kilométriques

Un nouvel espace **Outils** accueille le générateur d’IK : choisissez la puissance de votre voiture (le barème est pré-rempli, à vérifier), enregistrez vos trajets habituels, puis ajoutez vos déplacements. qbudget calcule l’IK de chaque mois, trimestre ou année, prévoit le remboursement entre la société et vous, l’ajoute à votre compte courant d’associé et prépare un export CSV pour le comptable.

## 0.26.4 — Compte courant d’associé

Le Pilotage suit ce que votre société vous doit : vos apports (à partir du solde établi par votre comptable, si vous le saisissez) et vos notes de frais. Chaque remboursement reçu est rapproché des frais les plus anciens : vous voyez ce qui reste à rembourser, et un remboursement en double est signalé. Choisissez l’Entité de votre société dans la carte pour commencer.

## 0.26.3 — Aucune donnée personnelle par défaut

qbudget n’impose plus aucune valeur personnelle : la catégorie Lieu est vide, la mission demande votre jour de facturation, votre délai et votre règle de paiement (N jours, N jours fin de mois ou fin de mois + N jours). Vos réglages et vos tags déjà saisis sont conservés.

## 0.26.2 — Mission au TJM et TVA

Dans Réglages › Récurrences, décrivez votre mission : TJM, jour de facturation, délai de paiement. qbudget prévoit chaque encaissement à la bonne date, compte les jours ouvrés hors fériés (corrigeables pour les congés) et met la TVA de côté pour la reverser. Votre trésorerie SASU et son point bas en tiennent compte.

## 0.26.1 — Trésoreries Perso / SASU

Le Pilotage montre maintenant chaque trésorerie séparément (par exemple la société d’un côté, vos comptes perso de l’autre), avec son solde, sa fin de période et son point bas. Il suffit d’associer une Entité à chaque compte dans Réglages › Comptes.

## 0.26.0 — Vocabulaire perso / SASU

Première étape du pilotage perso / société ([modèle](docs/pilotage-sasu.md)). Dans Réglages › Comptes, chaque compte peut recevoir une Entité ; un tag posé à la main l’emporte toujours. Le dictionnaire gagne les Postes de recette et d’échange, la catégorie Lieu, et un Contexte simplifié, sans perdre vos propres tags. Au retaggage, chaque catégorie explique quoi choisir, pour une recette comme pour une dépense.

## 0.25.3 — Tags devinés à confirmer

Les tags posés automatiquement par une association de libellés apparaissent dans Classer › Rapprochements : confirmez-les (un par un ou tous d’un coup) ou refusez-les pour une opération précise. Un refus peut être rétabli.

## 0.25.2 — Une seule fois par période

Une opération est récurrente si elle revient une seule fois par mois, par trimestre ou par an ; plus souvent, ce n’est pas une récurrence (sauf deux paiements identiques le même jour). Les paiements annuels sont détectés dès deux années. Après chaque import, les nouvelles occurrences de vos récurrences sont proposées au rattachement sans relancer la détection.

## 0.25.1 — Moins de fausses récurrences

Les commerces où l’on passe souvent (café, supermarché, pharmacie) ne sont plus proposés comme récurrences. Une récurrence renommée reconnaît toujours ses nouvelles opérations.

## 0.25.0 — Détection des récurrences à la demande

Dans Classer › Rapprochements, « Lancer la détection » propose les opérations qui reviennent chaque mois ou chaque trimestre (au moins 3 fois, à 3 jours près). Un clic crée la récurrence et sa prévision ; si le montant varie, la prévision prend la moyenne des 3 dernières. Les nouvelles occurrences se rattachent de la même façon. Rien n’est créé sans ton accord, et une proposition ignorée peut être rétablie.

## 0.24.1 — Masquage du camembert lié signalé

Quand le camembert est lié au Sunburst, la liste des opérations indique combien d’opérations sont masquées par les catégories retirées.

## 0.24.0 — Analyser sur un seul écran

Plus besoin de changer d’onglet pour analyser : dépenses, recettes ou les deux en vis-à-vis, Sunburst et camembert côte à côte, flux mensuels repliables et liste des opérations en dessous. Le camembert garde sa légende cliquable pour retirer des catégories ; la case « Lier au Sunburst » applique ces retraits au Sunburst et à la liste.

## 0.23.3 — Saisies manuelles en doublon, opérations rétablissables

Une dépense saisie à la main puis retrouvée dans le relevé bancaire est proposée en doublon. Une opération écartée par erreur se rétablit depuis la liste « Opérations écartées ». Un [résumé des évolutions depuis la 0.20.0](docs/evolutions-depuis-0.20.md) est disponible.

## 0.23.2 — Anciennes opérations reconnues

Les opérations importées avec une version plus ancienne de qbudget sont reconnues au réimport, avec leurs tags, au lieu d’apparaître en double.

## 0.23.1 — Importer sans effacer

Importer un relevé ne supprime plus les autres : il s’ajoute. Les lignes déjà connues sont reconnues avec leurs tags. Les doublons possibles se tranchent dans Classer › Rapprochements, en comparatif gauche / droite (garder l’une, l’autre ou les deux, tags reportés au choix). Un historique des imports garde la trace de chaque fichier importé.

## 0.23.0 — Une seule barre de temps

Le compte et la période se règlent à un seul endroit, en haut de Pilotage, Classer et Analyser : **Du**, **Au**, et deux rangées de raccourcis, **Passé** et **Prévision**. Par défaut, 12 mois de réalisé et 1 mois de prévision. La prévision est toujours marquée à part (pointillés, hachures, jaune). La date bancaire se règle désormais dans Réglages › Comptes. Les flux mensuels montrent enfin la prévision.

## 0.22.5 — Toutes les échéances

La carte **Prochaines échéances** du Pilotage liste toutes les échéances jusqu'à la fin de prévision, dans une liste qui défile, sans changer de taille.

## 0.22.4 — Deux paiements identiques, deux récurrences

Deux opérations identiques le même jour, par exemple deux virements que la banque ne distingue pas, deviennent chacune récurrente sans question piège, et la prévision affiche bien les deux chaque mois. Quand une récurrence de même libellé existe, qbudget demande clairement s'il s'agit du même paiement ou d'un paiement de plus.

## 0.22.3 — Les prévisions reviennent en jaune

Le journal de **Classer** et **Analyser › Opérations filtrées** affichent de nouveau les prévisions en jaune, de la date bancaire à la fin de prévision. Elles sont en lecture seule et ne changent pas les totaux ; un clic ouvre leur récurrence.

## 0.22.2 — Tout en français

Dates, nombres et graphiques sont au format français partout, et chaque notion n'a plus qu'un nom : opération, prévision, à dater, Périodicité, Réalisé ou prévu. Un filet de tests vérifie à chaque version que les chiffres affichés ne bougent pas et qu'aucun format anglais ne revient.

## 0.22.1 — Créer une récurrence depuis le journal

Dans **Classer › Journal › Modifier**, une opération peut de nouveau devenir récurrente : « Récurrent » propose **Créer une récurrence**, et n’est plus accepté sans règle (ce qui ne produisait aucune prévision). **Réglages › Récurrences** permet aussi d’**ajouter une récurrence** directement.

## 0.22.0 — Un seul référentiel pour classer, analyser et piloter

Une **période d’analyse** (du … au …, 12 derniers mois par défaut) et une **sélection de tags** (sélectionnés, exclus, OU / ET) sont partagées par **Classer**, **Analyser** et la courbe **Impact filtré** du **Pilotage**. Par défaut, l’analyse ne porte que sur le réalisé, jusqu’à la dernière date bancaire ; la prévision n’y entre que sur demande. Sur tous les comptes, avec les mêmes filtres et les transferts intercomptes exclus, les dépenses du journal égalent le total du sunburst ; les opérations à dater sont comptées à part.

## 0.21.3 — Tags à trois états

Dans **Classer › Journal**, les tags cliquables se sélectionnent (bleu), s'excluent (rouge) ou reviennent à neutre. Les tags sélectionnés se combinent en OU ou en ET ; l'exclusion prime, sauf avec l'option **Accepter les compositions**.

## 0.21.2 — Filtres de montant signés

Dans **Classer › Journal**, les filtres de montant acceptent des valeurs signées (dépenses négatives). La case **Valeur absolue** compare les montants sans leur signe, comme auparavant.

## 0.21.1 — Recettes et totaux du journal

**Analyser** ajoute les onglets **Recettes** et **Répartition des recettes**, construits comme leurs équivalents pour les dépenses. Dans **Classer › Journal**, le compteur indique le total des opérations filtrées et celui des opérations sélectionnées.

## 0.21.0 — Un tableau de bord centré sur la trésorerie

**Pilotage** présente le solde actuel, la projection, le point bas et les cinq prochaines échéances. Le compte et l’horizon restent à portée de main. **Analyses** partage ses filtres entre graphiques et écritures, tandis que **Opérations** donne accès au journal, aux opérations à dater et à la saisie rapide. Les imports et réglages courants ont leur espace dédié.

L’échange de classement reprend les catégories, tags, mémos et associations sur le budget courant. Les écritures sont rapprochées par identité, avec validation manuelle des correspondances ambiguës. Le retagage assisté peut présélectionner les affinités d’un poste, mémoriser les choix et les appliquer à toute une sélection. [Guide du classement](docs/sauvegardes.md#classement-seul)

## 0.20.8 — Sauvegarde complète en un fichier

**Exporter sauvegarde complète** réunit les opérations bancaires chargées, les saisies manuelles et toutes les annotations dans `qbudget-sauvegarde.json`. **Restaurer sauvegarde complète** permet de retrouver ce budget sans CSV complémentaire, après validation du fichier et confirmation du remplacement si des données sont déjà présentes.

Les saisies manuelles réalisées, prévues et flottantes sont incluses. Elles restent aussi dans l’export séparé des annotations, conservé pour les échanges et le CLI. Les échéances calculées sont recalculées depuis les règles et ne sont pas dupliquées comme opérations. [Guide des sauvegardes](docs/sauvegardes.md).

## 0.20.7 — Retrait du rapprochement automatique des récurrences

Le rapprochement automatique des mouvements répétés est abandonné. Les boutons de détection, la validation automatique des périodicités et le backlog associé sont retirés de l’interface.

Les récurrences manuelles et le forecast restent disponibles, ainsi que toutes les améliorations de l’exploration, des catégories, du retagage et du mobile. Le rapprochement des transferts intercomptes reste actif.

Les propositions et décisions des versions précédentes sont conservées dans les sauvegardes comme archives passives. Les tags, annotations et règles déjà validés ne sont pas effacés. Les règles semestrielles existantes restent calculables et éditables. Le retour arrière ne réécrit pas les décisions déjà enregistrées dans les données de l’utilisateur.

## Récapitulatif des versions 0.20

| Version | Évolution | État dans 0.20.8 |
|---|---|---|
| 0.20.0 | Fiabilité des annotations et réimports, exports CLI complets, erreurs de stockage visibles, calendrier partagé, contrôles des devises et outils Node unifiés. | Conservé |
| 0.20.1 | Perspectives guidées du Sunburst / Treemap, choix des dimensions, ordre libre, profondeur de 1 à 8 et sauvegarde des préférences. | Conservé |
| 0.20.2 | Dictionnaire Entité, Projet, Poste, Contexte, Finalité, Périodicité, Traitement / État et Variabilité ; tags libres et catégories personnalisables. | Conservé |
| 0.20.3 | Retagage opération par opération sur les résultats ou la sélection, un choix par catégorie, navigation et conservation des tags libres. | Conservé |
| 0.20.4 | Interface mobile, fiches d’opérations, tri et retagage tactiles ; fusion de personnel vers Perso. | Conservé |
| 0.20.5 | Expérimentation de rapprochements par libellé et montant, six périodicités et validation dans un backlog. | Retiré |
| 0.20.6 | Expérimentation de priorité aux rythmes courts, contexte sur deux ans et propositions ponctuelles. | Retiré |
| 0.20.7 | Abandon du rapprochement automatique, compatibilité des anciennes données et documentation actualisée. | Conservé |
| 0.20.8 | Sauvegarde complète restaurable sans CSV, avec toutes les saisies manuelles et annotations. | Conservé |

## Évolutions précédentes de la série 0.19

| Versions | Évolution | État actuel |
|---|---|---|
| 0.19.3 | Identités bancaires stables et conservation des annotations lors des réimports ; publication principale et développement avec stockages séparés. | Conservé |
| 0.19.4 | Associations de libellés vers des tags, sans réécriture des libellés bancaires. | Conservé |
| 0.19.5 | Backlog des identités bancaires ambiguës, sans attribution arbitraire des annotations. | Conservé |
| 0.19.6 | Retrait groupé d’un tag manuel, autres annotations conservées. | Conservé |
| 0.19.7 | Première détection indicative de récurrences. | Détection retirée en 0.20.7 ; règles manuelles conservées |
| 0.19.8 | Ajout groupé de plusieurs tags, sans doublons. | Conservé |
| 0.19.9 | Repérage des opérations sans tags et suggestions communes pour les libellés partiellement classés. | Conservé |
| 0.19.10 | Tri de l’éditeur, pagination réglable et sélection conservée. | Conservé |
| 0.19.11–0.19.12 | Détection des transferts intercomptes, contrôle des ambiguïtés et validation par tags en un clic. | Conservé |

## Données et fonctionnement

qbudget reste local, sans base de données ni serveur applicatif obligatoire. Les CSV et le JSON natif d’annotations restent utilisables séparément. La sauvegarde complète réunit les opérations bancaires chargées, les manuelles et les annotations pour une restauration en un seul fichier. Les données sont propres au navigateur et à l’appareil ; leur transfert passe par l’export et l’import des fichiers.

Les graphiques conservent une seule contribution par opération à chaque niveau, même si une opération porte plusieurs tags d’une catégorie. Les flottantes restent hors calcul financier. Les nouvelles dimensions automatiques Compte / Support et Flux ne sont pas ajoutées par ce retour arrière.
