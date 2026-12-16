# Pilotage perso / SASU

Modèle de référence validé en décembre 2026, avant la série 0.26. Chaque étape s'appuie sur ce document. Toute évolution du modèle est d'abord discutée, puis reportée ici.

## Situation à piloter

- L'ancienne micro-entreprise encaissait ses recettes sur un compte perso (Boursorama). Cet historique reste tagué `Micro`, sans retraitement : l'objectif est de piloter, pas de faire de l'archéologie.
- La SASU, à l'IR, a son siège à Béziers et son compte chez Qonto. Les comptes BPS, Boursorama et Revolut sont perso.
- Le dirigeant n'est pas rémunéré. Jusqu'à la fin de l'exercice (décembre 2027), son côté perso vit du remboursement du CCA, des notes de frais et des IK.
- **Le risque à surveiller** : que la SASU ait de la trésorerie et lui non, ce qui l'obligerait à se verser un salaire non prévu.
- **Les recettes externes** :
  - des factures au TJM, via une ESN, pour un client final à Paris et à Lille. Facture émise le 20 de chaque mois, payée à 45 jours fin de mois : date + 45 jours, puis fin du mois atteint (20 décembre → 3 février → payée le 28 février). Sûr jusqu'en mars 2027, probable jusqu'en septembre ;
  - des remboursements ponctuels (train, matériel) ;
  - plus tard, le CII.
- **Trois activités**, qui donnent les trois Projets :
  - `mission_ESN`, à Paris et Lille ;
  - `implantation_locale`, à Béziers, Montpellier et Lodève (associations, mairies, networking) ;
  - `maintenance_infra`, un service en préparation avec des partenaires.

## Trois sortes de mouvements

| Sorte | Exemples |
|---|---|
| Externe | factures clients, achats, remboursements ponctuels, CII |
| Échange pro/perso | notes de frais, IK, forfait repas, apports et remboursements de CCA |
| Virement interne | entre comptes perso (`transfert_intercomptes`) |

## Catégories (dictionnaire version 4, 0.26.0)

| Catégorie | Question pour une recette | Question pour une dépense |
|---|---|---|
| Entité | Qui encaisse ? | Pour le compte de qui ? |
| Poste | De quelle nature ? | Qu'est-ce qui a été acheté ? |
| Projet | Quelle activité a produit cette recette ? | Quelle activité a causé cette dépense ? |
| Lieu | Où le travail a-t-il été fait ? | Où a eu lieu la dépense ? |
| Contexte | Dans quelle situation ? Facultatif. | Mission, déplacement ou quotidien ? |
| Finalité | À quoi servira cet argent ? Facultatif. | À quoi sert cette dépense ? |
| Traitement / État | Où en est le suivi ? | `payéPerso` = avancé par le dirigeant, à se faire rembourser |

Ce que la version 4 change :
- **Poste** : ajout des recettes `facturation`, `remboursement_achat`, `CII`, et des échanges `CCA_apport`, `CCA_remboursement`, `forfait_repas`. `noteDeFrais` et `IK` existaient déjà.
- **`facturation`** quitte Traitement / État pour rejoindre Poste.
- **Projet** : ajout de `mission_ESN`, `implantation_locale`, `maintenance_infra`.
- **Lieu**, nouvelle catégorie : Paris, Lille, Béziers, Montpellier, Lodève.
- **Contexte** ne garde que `mission`, `deplacement` et `quotidien`. Les tags retirés (`Pro`, `travail`, `projets`, `contexte_loisirs`, `essentiel_quotidien`) restent sur les opérations comme tags libres.
- **La mise à jour du dictionnaire** se fait par fusion : les tags ajoutés par l'utilisateur sont conservés, et aucune opération n'est modifiée.

**Entité d'après le compte.** Dans Comptes, chaque compte peut recevoir une Entité (Qonto → SASU, comptes perso → Perso). C'est un tag par défaut : il ne s'applique que si l'opération n'a aucun tag d'Entité. Un tag posé à la main l'emporte toujours, comme pour une dépense SASU payée en perso ou l'historique Micro. Il ne bloque pas le retaggage, contrairement à une association de libellés. Sans réglage, rien ne change.

## Frais (prévus pour 0.26.4)

| Frais | Payé par | Traitement |
|---|---|---|
| Pied-à-terre à Paris | la SASU | loyer SASU, pendant la mission seulement |
| Train nord ↔ sud (3 à 4 par mois) | à préciser | note de frais s'il est payé en perso |
| Voiture perso (nord ↔ sud par beau temps, Montpellier, Lodève) | le dirigeant | IK au km, avec un taux saisi par l'utilisateur, jamais codé en dur |
| Paris ↔ Lille (1 par mois) | le client final | rien |
| Repas en grand déplacement | — | `forfait_repas` reçu, comparé aux repas réellement payés (Poste repas ou courses, Lieu Paris ou Lille) |

Les règles fiscales (grand déplacement, forfaits, plafonds) sont à valider avec le comptable. qbudget enregistre ce qui a été payé, dû et remboursé ; il ne tranche pas le droit fiscal.

## Étapes

| Version | Contenu |
|---|---|
| 0.26.0 (livrée) | Vocabulaire : Entité d'après le compte, Postes, Projets, Lieu, Contexte nettoyé, phrases d'aide au retaggage |
| 0.26.1 (livrée) | Trésoreries Perso / SASU séparées **par compte** (Entité de chaque compte), avec le point bas de chacune. Un groupe par compte et non par tag : la trésorerie suit l’argent réel. |
| 0.26.2 (livrée) | Mission au TJM (Réglages › Récurrences) : facture le 20, 45 jours fin de mois, jours ouvrés moins les fériés français par défaut (corrigeables par mois pour les congés), TVA 20 % collectée à l'encaissement et reversée chaque mois ou trimestre. Mois couvert par la facture réglable (précédent par défaut). |
| 0.26.3 | CCA : chiffre de départ (macro CCA du comptable), petites dépenses à retrouver, remboursements prévus en une saisie, alerte « CCA épuisé » |
| 0.26.4 | Trajets et IK, notes de frais dues, forfait repas contre repas payés |
| 0.26.5 | Trois scénarios : sûr (mars), probable (septembre, 2 à 3 semaines de congés), optimiste (décembre, 2 mois de congés) ; le loyer de Paris suit la mission |

Questions encore ouvertes : le moyen de paiement du train, le traitement des repas, le préavis du bail de Paris, le rythme de versement de la TVA en 2027 (mensuel par défaut), le mois couvert par la facture (précédent par défaut), et la date et le contenu du macro CCA.
