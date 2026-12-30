# Évolutions de qbudget depuis la 0.20.0

Ce document résume ce qui a changé entre la **0.20.0** et la **0.33.0**, regroupé par usage. Le détail technique de chaque version se trouve dans le [CHANGELOG](../CHANGELOG.md).

## En bref

- **Importer** : un relevé **s’ajoute** aux opérations déjà présentes au lieu de les remplacer. Les doublons possibles se tranchent en comparatif gauche / droite. Un historique conserve la trace de chaque import.
- **Se repérer** : quatre espaces suivent le cycle *importer → classer → piloter → analyser*. Une **seule barre de temps** (Compte, Du, Au, Passé, Prévision) est commune au Pilotage, à Classer et à Analyser.
- **Prévoir** : la date bancaire sépare le réalisé de la prévision. La prévision est partout marquée à part : pointillés, hachures, lignes jaunes.
- **Classer** : tags à trois états (sélectionné, exclu, neutre), retagage opération par opération, nouveau dictionnaire de catégories.
- **Analyser** : tout sur un seul écran (dépenses, recettes ou les deux ; Sunburst et camembert côte à côte ; liste en dessous), Sunburst / Treemap guidés, flux mensuels avec prévision.
- **Sauvegarder** : une sauvegarde complète restaure le budget sans CSV.
- **Fiabilité** : interface entièrement en français, et un filet de non-régression contrôle les chiffres à chaque version.

## Importer ses relevés

| Version | Changement |
|---|---|
| 0.20.0 | Un seul normaliseur pour le navigateur et Node ; les scripts Python sont supprimés. |
| 0.20.8 | **Sauvegarde complète** : un seul fichier réunit les opérations bancaires, les annotations et les saisies. La restauration se fait sans CSV et sans doublon. |
| 0.23.1 | **Un import s’ajoute** au lieu de tout remplacer. Une ligne identique (compte, date, libellé, montant) est reconnue avec ses tags. Les opérations identiques le même jour sont appariées une à une. |
| 0.23.1 | **Doublons à examiner** (Classer › Rapprochements) : même compte, même montant, à 3 jours près. Choix entre *Garder la gauche* (existante), *Garder la droite* (nouvelle) et *Garder les deux*, avec **Reporter les tags**. Une opération absente du nouveau relevé est signalée, jamais supprimée d’office. |
| 0.23.1 | **Historique des imports** dans Importer : date, fichier, opérations ajoutées, reconnues et à examiner, par compte. |
| 0.23.1 | Le remplacement total reste possible, mais seulement sur choix explicite. |
| 0.23.2 | Les opérations enregistrées par une ancienne version sont reconnues au réimport, avec leurs tags. |
| 0.23.3 | Une **saisie manuelle** suivie de la ligne bancaire correspondante est proposée en doublon. La liste **Opérations écartées** permet de **rétablir** une opération retirée par erreur. |

## Se repérer dans l’application

| Version | Changement |
|---|---|
| 0.20.4 | Interface mobile complète : fiches d’opérations, retagage plein écran, tri sans en-têtes. |
| 0.21.0 | Quatre espaces dédiés : Pilotage, Analyses, Opérations, Réglages. |
| devC | **Navigation latérale** (en bas sur mobile) selon le cycle *importer → classer → piloter → analyser*. Carte **À faire** dans le Pilotage. **Classer** réunit Journal, Sans tags, À dater, Rapprochements, Transferts, Associations et Catégories. |
| 0.22.0 | **Référentiel unique** : la période et les tags choisis sont les mêmes dans Classer, Analyser et la courbe d’impact du Pilotage. |
| 0.22.2 | Interface **100 % française** : dates `13/12/2026` ou `13 déc. 2026`, montants `1 234,56 €`, info-bulles des graphiques traduites, vocabulaire unifié (*opération*, *prévision*, *à dater*…). |
| 0.23.0 | **Une seule barre de temps** en haut : Compte, **Du**, **Au**, raccourcis **Passé** (Mois en cours, 12 mois, Année en cours, Tout) et **Prévision** (Aucune, 1, 3, 12 mois). Par défaut, 12 mois de réalisé et 1 mois de prévision. La date bancaire se règle dans Réglages › Comptes. |

## Prévoir sa trésorerie

| Version | Changement |
|---|---|
| 0.20.5 – 0.20.7 | Une détection automatique des périodicités a été essayée puis **abandonnée**. Les récurrences restent créées à la main ; les règles existantes sont conservées. |
| 0.22.1 | On peut de nouveau **lier une opération existante à une récurrence** depuis le journal (« ＋ Créer une récurrence… ») et en créer une depuis Réglages. |
| 0.22.3 | Les **prévisions en jaune** sont de retour dans le journal et dans Opérations filtrées. |
| 0.25.0 | **Détection des récurrences relancée, à la demande** : Classer › Rapprochements › *Lancer la détection*. Même compte, même libellé (sans dates ni références), à 3 jours près, au moins 3 fois, mensuel ou trimestriel, série toujours en cours. Montant variable : prévision en moyenne des 3 dernières. Nouvelles occurrences proposées au rattachement. *Créer / Ignorer / Rétablir*. 0.25.2 : **une seule fois par mois, trimestre ou an**, sinon ce n’est pas récurrent (jumeaux exceptés) ; **annuel** dès 2 occurrences ; nouvelles occurrences proposées au rattachement **après chaque import**. |
| 0.25.3 | **Tags devinés à confirmer** (Classer › Rapprochements) : les tags posés par une association de libellés sont listés par association. *Confirmer* en fait un tag manuel, *Refuser* le retire de cette opération seulement (l’association reste), *Tout confirmer* d’un coup, *Rétablir* un refus. Le détail d’une opération indique ses tags devinés. |
| 0.26.0 | **Vocabulaire perso / société** ([modèle](pilotage-sasu.md)) : Entité déduite du compte (Réglages › Comptes, un tag manuel l’emporte), Postes de recette et d’échange, catégorie **Lieu**, Contexte simplifié, phrases d’aide au retaggage. Le dictionnaire se met à jour par fusion, sans perdre vos tags. |
| 0.26.1 | **Trésoreries par Entité** dans le Pilotage : Perso et SASU séparées par compte, chacune avec son solde, sa fin de période et son point bas. |
| 0.26.2 | **Mission au TJM** : factures prévues selon le jour et le délai saisis, jours ouvrés hors fériés, congés par mois, **TVA mise de côté** et reversée. |
| 0.27.0 | Espace **Outils** et **générateur d’IK** : barème pré-rempli modifiable, trajets, déplacements, remboursement prévu, IK dues dans le CCA, export CSV. |
| 0.28.0 | **Forfait repas** comparé aux repas payés, mois par mois, avec estimation des mois à venir. |
| 0.29.0 | **Scénarios** : fin de mission, congés, récurrences arrêtées, comparés au budget actuel. |
| 0.30.0 | Virements jumeaux appariés à la main ; récurrences estimées avant le premier import (Analyser) ; CSV en ajout pour le CLI et le REPL. |
| 0.31.0 | Import des relevés **Qonto** (« Export complet des données », CSV). |
| 0.31.1 | Relevé de compte Qonto (`amount_value` et `side`). |
| 0.32.0 | TVA par opération, relevé de TVA dans le Pilotage |
| 0.32.1 | Relevé Qonto : identifiant et statut lus, opérations non terminées écartées. |
| 0.32.2 | Prévision corrigée quand les comptes sont arrêtés à des dates différentes ; relevés à compléter signalés. |
| 0.32.3 | Bandeau court pour les relevés à compléter, avec accès à Importer. |
| 0.33.0 | **Rechercher une fonction** (Ctrl+K) ; « Rapprochements » devient « À vérifier », avec la conséquence de chaque choix. |
| 0.26.4 | **Compte courant d’associé** dans le Pilotage : apports et notes de frais, chaque remboursement rapproché des frais les plus anciens, remboursement en trop signalé ; aucun solde par défaut. |
| 0.26.3 | **Aucune donnée personnelle par défaut** (Lieu vide, mission sans valeur imposée) ; règle de paiement au choix (N jours, N jours fin de mois, fin de mois + N jours). |
| 0.22.4 | **Deux paiements identiques le même jour** (par exemple deux virements) donnent deux récurrences, donc deux prévisions par mois. Un choix explicite remplace la question « OK / Annuler ». |
| 0.22.5 | **Prochaines échéances** : toutes les échéances s’affichent dans une liste qui défile. |
| 0.23.0 | La courbe du Pilotage va de **Du à Au**, avec un trait **« Date bancaire »**. « Solde en fin de période » remplace la projection. |

## Classer ses opérations

| Version | Changement |
|---|---|
| 0.20.2 | **Nouveau dictionnaire** : Entité, Projet, Poste, Contexte, Finalité, Périodicité, Traitement / État, Variabilité. Aucun tag n’est supprimé. |
| 0.20.3 | **Retagage opération par opération** : *Précédent*, *Passer*, *Enregistrer et suivant*. |
| 0.20.4 | Le tag *personnel* est fusionné dans *Perso*. |
| 0.21.0 | Retagage assisté (affinités du poste, derniers choix réutilisés) et **fichier de classement** échangeable. |
| 0.21.1 | Le journal affiche le **total** des résultats filtrés et celui des opérations cochées. |
| 0.21.2 | Filtres de montant **signés** (dépenses négatives), avec une option *Valeur absolue*. |
| 0.21.3 | **Tags à trois états** : 1er clic ✓ sélectionné, 2e clic ✕ exclu, 3e clic neutre. Combinaison OU / ET et option *Accepter les compositions*. |
| devC | **Rapprochements groupés**, avec *Traiter les cas sans risque* en un clic. |

## Analyser ses dépenses et recettes

| Version | Changement |
|---|---|
| 0.20.1 | **Sunburst / Treemap guidés** : questions prêtes à l’emploi, dimensions et profondeur (1 à 8) propres au graphique. |
| 0.21.1 | Onglets **Recettes** et **Répartition des recettes**. |
| 0.22.0 | Période d’analyse libre. Le Sunburst n’additionne plus tout l’historique : ses totaux concordent avec ceux du journal. |
| 0.23.0 | **Flux mensuels** : la prévision, jusque-là ignorée, s’affiche en barres hachurées. Les analyses incluent la prévision quand la période dépasse la date bancaire, et l’indiquent (« dont X € de dépenses prévues »). |
| 0.24.0 | **Un seul écran, sans onglets** : bascule *Dépenses / Recettes / Les deux*, Sunburst / Treemap et camembert côte à côte, *Flux mensuels* repliable, liste des opérations en bas (un clic sur un graphique la filtre). Camembert : catégories retirées par la légende mémorisées, case **Lier au Sunburst** (décochée par défaut), étiquettes sans chevauchement. |

## Fiabilité et non-régression

| Version | Changement |
|---|---|
| 0.20.0 | Correctifs : annotations rattachées sans détournement, dates strictes, devises incompatibles signalées. Tests navigateur exécutés avant chaque publication. |
| 0.22.2 | **Filet de non-régression** : 27 situations ont leurs chiffres de référence (soldes, totaux, graphiques), et une garde rejette tout format anglais ou mot banni sur chaque écran. |
| 0.23.x | Plus de 330 tests unitaires et 170 contrôles navigateur ; les chiffres de référence sont vérifiés à chaque version. |

## Prochaines pistes

Toutes les étapes identifiées à ce jour sont livrées.
