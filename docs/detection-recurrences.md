# Détection des récurrences

Depuis la **0.25.0**, qbudget peut chercher dans les relevés importés les opérations qui reviennent régulièrement et proposer d’en faire des récurrences, avec leur prévision. La détection se lance **à la main** et ne crée rien sans ton accord.

## Lancer la détection

**Classer › Rapprochements › Récurrences › Lancer la détection.** Les propositions ne sont pas enregistrées : elles sont recalculées à chaque clic et après chaque décision.

Depuis la 0.25.2, **après chaque import** (et à l’ouverture), les nouvelles occurrences des récurrences existantes sont proposées au **rattachement** sans relancer la détection : un clic sur **Rattacher** reste nécessaire, et la moyenne se met alors à jour. Les nouvelles récurrences, elles, ne sont cherchées que sur demande.

Une série est proposée quand :
- les opérations sont sur **le même compte**, avec **le même libellé** une fois retirés les mots contenant des chiffres (dates, références, numéros de carte : `PRLV SEPA EDF REF 123456` et `PRLV SEPA EDF REF 654321` sont le même libellé) ;
- elles sont de même sens (un remboursement ne se mélange pas avec un débit) ;
- elles reviennent **chaque mois**, **chaque trimestre** ou **chaque année**, à la même date : **3 jours près** de l’échéance précédente (week-ends, 31 du mois), **7 jours** pour l’annuel ;
- il y en a **au moins 3** (mensuel, trimestriel) ou **au moins 2** (annuel) ;
- elles reviennent **une seule fois par période** (règle 0.25.2) : si le libellé apparaît une fois de plus sur la durée de la série (courses, café, pharmacie, achat ponctuel chez le même marchand), ce n’est pas une récurrence. Seule exception : des **paiements jumeaux**, le même jour et du même montant à chaque échéance, qui donnent deux récurrences ;
- la série est **toujours en cours** : si une échéance attendue manque dans les relevés importés depuis, l’abonnement est considéré comme arrêté et n’est pas proposé.

Sont ignorées : les opérations déjà liées à une récurrence, les saisies manuelles, les opérations prévues ou à dater, les devises autres que l’euro et les transferts intercomptes (tag `transfert_intercomptes`). Le mensuel est cherché d’abord, puis le trimestriel, puis l’annuel. Des jumeaux donnent deux propositions, jamais fusionnées.

## Montant fixe ou moyenne

- Si les 3 dernières occurrences ont le même montant, la récurrence a un **montant fixe**.
- Sinon elle prévoit la **moyenne des 3 dernières** opérations qui lui sont liées. Cette moyenne se recalcule dès qu’une nouvelle occurrence est rattachée. Le mode se change dans l’éditeur (champ **Montant prévu**) ; Réglages › Récurrences affiche le montant moyen en vigueur.
- Une simulation de montant (CLI, REPL, perspectives) prime sur la moyenne.

## Décisions

- **Créer la récurrence** : la règle est créée (fréquence détectée, dernière occurrence comme date de référence), les opérations de la série passent en « Récurrent » et lui sont liées, la prévision apparaît.
- **Rattacher** : pour une récurrence qui existe déjà (créée à la main ou par la détection, reconnue par son libellé ou par celui des opérations qui lui sont déjà liées, même si son nom diffère), les opérations non liées qui tombent sur ses échéances (à 3 jours près) lui sont rattachées. Une règle à montant fixe prend alors le montant de la plus récente, comme un rattachement manuel.
- **Ignorer** : la proposition ne revient plus. Elle est listée dans **Récurrences écartées** et peut être **rétablie**. Cette liste est enregistrée dans la sauvegarde (`recurrenceIgnored`).

## Anciennes sauvegardes (0.20.5 – 0.20.7)

Une première détection, essayée en 0.20.5 et 0.20.6, avait été retirée en 0.20.7. Ses anciennes propositions (`recurrenceBacklog`) restent lues et réexportées telles quelles, comme archives passives : la nouvelle détection ne les lit pas et ne les modifie pas. Les règles déjà validées, y compris semestrielles, gardent exactement leurs prévisions.
