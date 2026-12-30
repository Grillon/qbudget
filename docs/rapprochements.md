# À vérifier après un import

**Classer › À vérifier** réunit les questions auxquelles qbudget ne peut pas répondre seul (cet onglet s'appelait « Rapprochements » avant la 0.33.0). L'import est déjà terminé : les opérations importées sont comptées, et tant que vous ne répondez pas, rien n'est retiré.

## Doublons à examiner

Même compte, même montant, à 3 jours près.

| Réponse | Effet |
|---|---|
| C'est la même : garder l'ancienne | La nouvelle est retirée. Compté une fois. |
| C'est la même : garder la nouvelle | L'ancienne est retirée. Compté une fois. |
| Ce sont deux opérations | Les deux restent. Compté deux fois. |

La case **Copier aussi les tags de l'une à l'autre** s'applique aux trois réponses. Une opération retirée ne revient pas au réimport ; elle se rétablit dans **Opérations écartées**.

Quand une opération connue a disparu du relevé importé : **Garder** (elle reste comptée) ou **Retirer** (elle ne l'est plus).

## Opérations à reconnaître

Une opération importée ressemble à une ou plusieurs opérations déjà classées, sans certitude.

| Réponse | Effet |
|---|---|
| Oui, c'est elle | Reprend ses tags et sa récurrence. |
| Non, elle est nouvelle | Reste comptée, sans reprendre de tags. |

Ni les montants ni les soldes ne changent. **Traiter les cas évidents** répond d'un coup quand toutes les réponses donnent les mêmes tags. Si les deux opérations portent des tags différents, rien n'est écrasé.

## Récurrences et tags devinés

- **Lier à la récurrence** : l'opération devient une occurrence de la récurrence. **Ne plus proposer** l'écarte ; elle peut être rétablie.
- **Confirmer** un tag deviné en fait un tag manuel ; **Refuser** le retire de cette opération seulement.

## Pour les développeurs

Les opérations à reconnaître sont conservées dans `bankIdentities[].pendingMatch`, les doublons dans `importReviews` et les opérations écartées dans `importIgnored`. Les exemples `examples/rapprochements-*.csv` reproduisent un cas ambigu.
