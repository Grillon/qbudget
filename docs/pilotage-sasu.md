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

## Compte courant d'associé (0.26.4)

Le CCA est ce que la société doit à l'associé. Une note de frais non remboursée en fait partie : qbudget les suit ensemble, en deux sous-totaux. Carte **Pilotage › Compte courant d'associé**, sans aucune valeur par défaut :
- **Entité société** (obligatoire) : ses comptes sont ignorés, seuls les comptes perso comptent, pour ne pas compter deux fois un même virement ;
- **solde de départ** (facultatif, celui du comptable) et sa **date d'arrêté** : seules les opérations postérieures s'y ajoutent.

| Sous-total | Augmente avec | Diminue avec |
|---|---|---|
| Apports | solde de départ, dépenses taguées `CCA_apport` | virements reçus tagués `CCA_remboursement` |
| Notes de frais | dépenses taguées `noteDeFrais` ou `payéPerso` | virements reçus tagués `noteDeFrais` |

Chaque remboursement solde les notes de frais les plus anciennes d'abord ; un virement groupé peut en solder plusieurs. Chaque note affiche « Remboursée le … », « Partiellement remboursée » ou « À rembourser ». Un excédent est signalé « Trop remboursé » (remboursement en double ou frais non tagués). Aucun remboursement n'est prévu automatiquement : une opération prévue taguée `CCA_remboursement` apparaît dans le solde de fin de période et dans les deux trésoreries.

## Forfait repas (0.28.0)

Réglage dans **Réglages › Récurrences**, comparaison dans le **Pilotage**, sans valeur par défaut.
- Forfait du mois = jours × montant par jour en vigueur ce mois-là. Les jours viennent de la mission et se corrigent mois par mois.
- Repas payés = opérations réalisées des comptes hors société portant un des tags choisis, avoirs déduits. Un repas tagué `noteDeFrais` ou `payéPerso` est à part : il est à rembourser.
- Mois à venir : moyenne des 3 derniers mois complets.
- Avec un compte perso, le forfait dû s'ajoute aux notes de frais du CCA et le virement reçu tagué `forfait_repas` le solde.

## TVA (0.32.0)

Carte **Pilotage › TVA**. Chaque opération peut porter une TVA, importée ou saisie.

- **Comptes de la société** : la TVA d'une dépense est récupérable, celle d'une recette est collectée, celle d'un `remboursement_achat` réduit la récupérable. Notes de frais, IK, forfaits, CCA, impôts, charges et virements internes sont exclus.
- **Comptes perso** : ignorés, sauf les dépenses taguées `noteDeFrais`, `payéPerso` ou `CCA_apport`. La date retenue est celle de l'achat.
- **Factures de mission** : TVA calculée par la mission, comptée une seule fois même si le virement importé en porte une.
- Un excédent de TVA récupérable est reporté en crédit. qbudget ne prévoit pas de remboursement de crédit.

À valider avec votre comptable : la part récupérable de chaque achat, les justificatifs au nom de la société pour les achats payés en perso, et les fournisseurs étrangers (autoliquidation).

## Scénarios (0.29.0)

Carte **Pilotage › Scénarios** : dernier mois travaillé, jours de congés par mois, récurrences qui s'arrêtent avec la mission. Le scénario est calculé sur une copie du budget. Les mois déjà facturés restent acquis ; la TVA et le forfait repas suivent la mission.

## Étapes

| Version | Contenu |
|---|---|
| 0.26.0 | Vocabulaire, Entité d'après le compte, phrases d'aide au retaggage |
| 0.26.1 | Trésoreries par Entité de compte, avec point bas |
| 0.26.2 | Mission au TJM et TVA mise de côté |
| 0.26.3 | Aucune donnée personnelle par défaut ; règle de paiement modifiable |
| 0.26.4 | CCA : apports et notes de frais, rapprochement des remboursements |
| 0.27.0 | Espace Outils : générateur d'IK (barème pré-rempli modifiable), remboursement prévu, IK dans le CCA |
| 0.28.0 | Forfait repas : jours de la mission, comparaison avec les repas payés, remboursement prévu, forfait dans le CCA |
| 0.29.0 | Scénarios : fin de mission, congés, récurrences arrêtées ; trésoreries et CCA comparés |

Les règles fiscales (frais, forfaits, plafonds, TVA) sont à valider avec un comptable. qbudget enregistre ce qui a été payé, ce qui est dû et ce qui a été remboursé ; il ne tranche pas le droit fiscal.
