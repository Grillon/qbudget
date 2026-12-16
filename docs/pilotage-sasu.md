# Pilotage perso / société

Modèle de référence de la série 0.26. Il sert à piloter deux trésoreries, la vôtre et celle de votre société (SASU, EURL…), et les échanges entre elles. Le modèle est générique : **qbudget ne contient aucune donnée personnelle par défaut**. Comptes, lieux, projets, montants, jours et délais se saisissent dans l'application.

## Le risque à surveiller

La société a de la trésorerie, vous non : il faudrait alors vous verser une rémunération non prévue. Pour l'anticiper, qbudget sépare les deux trésoreries et prévoit ce qui circule entre elles : remboursements du compte courant d'associé (CCA), notes de frais, indemnités kilométriques (IK).

## Trois sortes de mouvements

| Sorte | Exemples |
|---|---|
| Externe | factures clients, achats, remboursements d'achat, crédit d'impôt |
| Échange perso / société | notes de frais, IK, forfait repas, apports et remboursements de CCA |
| Virement interne | entre vos propres comptes (`transfert_intercomptes`) |

## Catégories (dictionnaire version 4)

| Catégorie | Question pour une recette | Question pour une dépense |
|---|---|---|
| Entité | Qui encaisse ? | Pour le compte de qui ? |
| Poste | De quelle nature ? | Qu'est-ce qui a été acheté ? |
| Projet | Quelle activité a produit cette recette ? | Quelle activité a causé cette dépense ? |
| Lieu | Où le travail a-t-il été fait ? | Où a eu lieu la dépense ? |
| Contexte | Dans quelle situation ? Facultatif. | Mission, déplacement ou quotidien ? |
| Finalité | À quoi servira cet argent ? Facultatif. | À quoi sert cette dépense ? |
| Traitement / État | Où en est le suivi ? | `payéPerso` = avancé par vous, à vous faire rembourser |

- **Poste** contient des recettes génériques (`facturation`, `remboursement_achat`, `CII`) et des échanges (`IK`, `noteDeFrais`, `forfait_repas`, `CCA_apport`, `CCA_remboursement`).
- **Lieu** est livré **vide** : chacun y met ses propres lieux.
- **Contexte** se limite à `mission`, `deplacement` et `quotidien`.
- **La mise à jour du dictionnaire** se fait par fusion : vos tags sont conservés, et aucune opération n'est modifiée.

**Entité d'après le compte** (Réglages › Comptes, vide par défaut) : chaque compte peut recevoir une Entité. C'est un tag de repli, que tout tag d'Entité posé sur l'opération remplace.

## Trésoreries (0.26.1)

Une trésorerie regroupe les comptes de même Entité. Elle suit l'argent réel : une dépense de la société payée avec une carte perso pèse sur la trésorerie perso jusqu'à son remboursement. Chaque trésorerie affiche son solde, sa fin de période et son point bas.

## Mission au TJM (0.26.2, règles modifiables en 0.26.3)

Une facture par mois travaillé. Tous ces réglages sont à saisir :
- jour d'émission de la facture ;
- mois couvert par la facture (précédent ou en cours) ;
- délai et règle de paiement :
  - « N jours » : date de facture + N ;
  - « N jours fin de mois » : date + N, puis fin du mois atteint ;
  - « fin de mois + N jours » ;
- jour de versement de la TVA.

Par défaut :
- les jours facturés sont les jours ouvrés du mois, fériés français retirés, et se corrigent mois par mois ;
- la TVA est au taux normal (20 %), collectée à l'encaissement et reversée chaque mois (ou chaque trimestre si vous le choisissez).

Une facture déjà encaissée n'est plus prévue.

## Étapes

| Version | Contenu |
|---|---|
| 0.26.0 | Vocabulaire, Entité d'après le compte, phrases d'aide au retaggage |
| 0.26.1 | Trésoreries par Entité de compte, avec point bas |
| 0.26.2 | Mission au TJM et TVA mise de côté |
| 0.26.3 | Aucune donnée personnelle par défaut ; règle de paiement modifiable |
| à venir | CCA (montant de départ facultatif, aucun par défaut ; remboursements prévus ; alerte « CCA épuisé ») |
| à venir | Trajets et IK (taux saisi par l'utilisateur), notes de frais dues, forfait repas comparé aux repas payés |
| à venir | Scénarios (fin de mission, congés) |

Les règles fiscales (frais, forfaits, plafonds, TVA) sont à valider avec un comptable. qbudget enregistre ce qui a été payé, ce qui est dû et ce qui a été remboursé ; il ne tranche pas le droit fiscal.
