# qbudget V0.33.0 — Pilotage financier local

qbudget aide à explorer ses finances par les tags, suivre ses soldes, anticiper sa trésorerie et comparer des scénarios. Les opérations à dater, prévisions et classifications restent souples. Les données sont locales ; aucun service ne reçoit les relevés.

**0.33.0** : **recherche de fonctions** (Ctrl+K) et choix expliqués dans « À vérifier ». **0.32.3** : bandeau des relevés à compléter. **0.32.2** : prévision corrigée quand les comptes sont arrêtés à des dates différentes. **0.32.1** : identifiant et statut des relevés Qonto. **0.32.0** : **TVA** par opération, récupérable, à verser et à renseigner. **0.31.1** : import des relevés **Qonto**. **0.30.0** : virements jumeaux appariés à la main, récurrences estimées avant le premier import, CSV en ajout pour le CLI et le REPL. **0.29.0** : **scénarios** (fin de mission, congés, récurrences arrêtées) comparés au budget actuel. **0.28.0** : **forfait repas** de grand déplacement comparé aux repas payés, mois par mois. **0.27.0** : nouvel espace **Outils** (entre Analyser et Réglages) avec un **générateur d’indemnités kilométriques** — barème des voitures pré-rempli et modifiable, trajets enregistrés, déplacements (aller-retour, nombre de fois), IK par mois, trimestre ou an au cumul annuel, remboursement prévu côté perso et côté société, IK dues comptées dans le CCA, export CSV pour le comptable ; aucune valeur par défaut. **0.26.4** : **compte courant d’associé (CCA)** dans le Pilotage — apports (solde de départ facultatif, `CCA_apport`, `CCA_remboursement`) et notes de frais (`noteDeFrais`, `payéPerso`), chaque remboursement reçu solde les frais les plus anciens, un remboursement en trop est signalé ; lu depuis les comptes hors Entité société, aucune valeur par défaut. **0.26.3** : **aucune donnée personnelle par défaut** — Lieu livré vide, mission sans jour ni délai imposés ; **règle de paiement au choix** (N jours, N jours fin de mois, fin de mois + N jours) et tags des factures prévues. **0.26.2** : **mission au TJM** (Réglages › Récurrences) — une facture par mois travaillé, jours ouvrés moins les fériés français par défaut, congés corrigeables mois par mois, **TVA mise de côté** et reversée ; factures et TVA entrent dans les prévisions et les trésoreries. **0.26.1** : le Pilotage affiche une **trésorerie par Entité de compte** (par exemple perso et société) avec son solde, sa fin de période et son **point bas** ; elle suit l’argent réel des comptes. **0.26.0** : vocabulaire perso / SASU — **Entité déduite du compte** (Réglages › Comptes, tag de repli qu’un tag manuel remplace), Postes de recette et d’échange (facturation, remboursement_achat, CII, CCA_apport, CCA_remboursement, forfait_repas), nouvelle catégorie **Lieu** (vide, à remplir), Contexte réduit à mission / deplacement / quotidien, une **phrase d’aide** par catégorie au retaggage (recette ou dépense) ; voir [docs/pilotage-sasu.md](docs/pilotage-sasu.md). **0.25.3** : les **tags devinés** par les associations de libellés se confirment ou se refusent dans Classer › À vérifier (« Tout confirmer » par association). **0.25.2** : une récurrence revient **une seule fois** par mois, trimestre ou an (sinon ce n’est pas récurrent, sauf paiements jumeaux) ; annuel détecté dès 2 occurrences ; après chaque import, les nouvelles occurrences sont proposées au rattachement. **0.25.1** écarte les commerces fréquents (café, supermarché…) de la détection. **0.25.0** relance la **détection des récurrences** à la demande (Classer › À vérifier › **Lancer la détection**) : séries mensuelles ou trimestrielles d’au moins 3 occurrences, montant variable prévu en moyenne des 3 dernières. **0.24.1** signale sous la liste les opérations masquées par le camembert lié. **0.24.0** met Analyser sur un seul écran : Sunburst / Treemap et camembert côte à côte, bascule **Dépenses / Recettes / Les deux**, flux mensuels repliables et liste des opérations en dessous ; case **Lier au Sunburst**. **0.23.3** propose en doublon une saisie manuelle suivie de sa ligne bancaire et permet de rétablir une opération écartée. Résumé de tout ce qui a changé depuis la 0.20.0 : [évolutions depuis la 0.20.0](docs/evolutions-depuis-0.20.md). **0.23.2** reconnaît aussi, à l’import, les opérations enregistrées par une ancienne version. **0.23.1** : un relevé importé **s’ajoute** aux opérations déjà présentes au lieu de les remplacer ; les doublons possibles se tranchent en comparatif gauche / droite, et un historique garde la trace de chaque import. **0.23.0** réunit le compte et la période dans une seule barre de temps en haut de Pilotage, Classer et Analyser : **Du**, **Au**, raccourcis **Passé** et **Prévision** ; la date bancaire passe dans Réglages. **0.22.5** affiche toutes les prochaines échéances du Pilotage dans une liste qui défile. **0.22.4** gère les paiements identiques le même jour (deux virements jumeaux = deux récurrences) et remplace la question « OK / Annuler » par un choix explicite. **0.22.3** remet les prévisions en jaune dans les tableaux : le journal de Classer et Analyser › Opérations filtrées les affichent jusqu’à la fin de prévision. **0.22.2** parle une seule langue : dates, nombres et graphiques au format français, un seul mot par notion (opération, prévision, à dater, Périodicité, Réalisé / Prévu). **0.22.1** corrige la création des récurrences : depuis le journal (Classer › Modifier › « Créer une récurrence ») et depuis Réglages › Récurrences (« Ajouter une récurrence »). **0.22.0** introduit un référentiel unique : une période d’analyse (du … au …) et une sélection de tags partagées par Classer, Analyser et l’impact filtré du Pilotage. **0.21.3** ajoute les tags à trois états (sélectionné, exclu, neutre) dans le journal. **0.21.2** rend les filtres de montant signés (valeur absolue en option). **0.21.1** ajoute les analyses de recettes et les totaux du journal. **0.21.0** regroupe le pilotage, les analyses, les opérations et les réglages en quatre espaces. Le tableau de pilotage affiche le point bas prévu et les prochaines échéances. Le classement peut s’échanger séparément du budget, et le retagage assisté peut appliquer un choix à une sélection entière.

[Notes de version et récapitulatif des évolutions](RELEASE_NOTES.md) · [Historique détaillé](CHANGELOG.md).

## Démarrer

Node.js **22 ou plus récent** suffit aux outils du projet. Aucune installation de dépendances n’est nécessaire.

```sh
node scripts/serve.js
```

Ouvrir <http://127.0.0.1:8000/>. Le serveur n’expose que les fichiers de l’application, de documentation et d’exemples, et écoute uniquement sur la machine locale. On peut également ouvrir `index.html` directement dans un navigateur récent. Conserver ensemble `index.html`, `plotly.min.js` et le dossier `src/`.

Versions en ligne : [principale](https://grillon.github.io/qbudget/) et [développement](https://grillon.github.io/qbudget/dev/). Les données navigateur des versions sont séparées. [Publication Pages](docs/pages.md).

## Se repérer

La barre de gauche (en bas sur mobile) suit le cycle **importer → classer → piloter → analyser**. **+ Ajouter une opération** et **Sauvegarder le budget** y restent toujours accessibles.

- **Pilotage** rassemble le solde, la projection, le point bas et les prochaines échéances. La carte **À faire** compte les rapprochements, les transferts à examiner, les opérations sans tags et celles à dater ; chaque compteur ouvre directement la bonne liste. Le badge de **Classer** reprend ce total. Le départ de la prévision suit par défaut la dernière entrée ou sortie bancaire importée du compte affiché ou du cumul. Une date saisie manuellement peut être remplacée avec **Revenir à la dernière date bancaire**.
- **Importer** réunit les relevés CSV bruts ou normalisés, la démo fictive et **Restaurer le budget**. Par défaut, un relevé **s’ajoute** : les lignes déjà présentes (même compte, date, libellé, montant) sont reconnues, les autres sont ajoutées. Une opération ajoutée qui ressemble à une opération existante (même compte, même montant, à 3 jours près), ou une opération absente du nouveau relevé sur la période qu’il couvre, part dans **Classer › À vérifier › Doublons à examiner** : garder la gauche (existante), la droite (nouvelle) ou les deux, avec report des tags au choix. Une saisie manuelle (réalisée ou prévue) suivie de la ligne bancaire correspondante est aussi proposée. Une opération écartée ne revient pas au réimport ; la liste **Opérations écartées** permet de la rétablir. L’**historique des imports** liste chaque import et ses opérations ajoutées. Le remplacement total reste possible, sur choix explicite.
- **Classer** regroupe tout le classement : **Journal**, **Sans tags**, **À dater**, **À vérifier**, **Transferts**, **Associations** et **Catégories** (avec l’échange du classement). Les tags cliquables de **Catégories → tags → opérations** ont trois états : un clic sélectionne (bleu), un deuxième exclut (rouge), un troisième remet à neutre ; options OU / ET et « Accepter les compositions ». Le journal indique le total des opérations filtrées et celui des opérations cochées.
- **Une seule barre de temps.** En haut de Pilotage, Classer › Journal et Analyser : **Compte**, **Du**, **Au**, raccourcis **Passé** (Mois en cours, 12 mois, Année en cours, Tout) et **Prévision** (Aucune, 1, 3 ou 12 mois après la date bancaire, jusqu’à la fin du mois). Par défaut : 12 mois de réalisé et 1 mois de prévision. La **date bancaire** (dernière opération bancaire importée) sépare le réalisé de la prévision ; elle se règle dans **Réglages › Comptes**. Tout ce qui dépasse la date bancaire est de la prévision, marquée à part : pointillés orange et trait « Date bancaire » sur la courbe, barres hachurées dans les flux, « dont … prévues » dans les répartitions, lignes jaunes dans les listes. La courbe du Pilotage s’affiche de Du à Au ; les soldes restent calculés sur tout l’historique. Les **tags** choisis (✓ sélectionné, ✕ exclu, OU / ET, compositions) sont les mêmes dans Classer, Analyser et la courbe « Impact filtré » du Pilotage.
- **Analyser** tient sur un seul écran, sans onglets. En haut, **Dépenses**, **Recettes** ou **Les deux** (dépenses et recettes en vis-à-vis). Pour chaque côté, le Sunburst / Treemap et le camembert sont côte à côte ; **Camembert par** choisit sa catégorie. Cliquer sur une catégorie de la légende du camembert la retire (« Tout réafficher » la remet) ; les retraits restent en place quand les filtres changent. La case **Lier au Sunburst** (décochée par défaut) aligne le camembert sur la première dimension du Sunburst et retire aussi les catégories retirées du Sunburst et de la liste. **Flux mensuels** est un bloc repliable. La liste des **Opérations** est en bas : un clic sur un graphique la limite aux opérations concernées, avec **← Retour au graphique** et **Classer ces opérations**, qui ouvre le journal de Classer limité à ces opérations.
- **Réglages** regroupe **Comptes**, **Récurrences** et **Fichiers et affichage** (formats séparés, CLI, audit, effacement, disposition, versions des modules).

## Importer et sauvegarder

Dans **Importer**, le navigateur accepte les CSV bruts BoursoBank, BPS, Revolut et Qonto (relevé du compte, ou « Export complet des données »), ou un CSV qbudget déjà normalisé. La configuration des banques vient de `banques.json` et le module navigateur correspondant est généré depuis ce fichier. La prévisualisation précède l’import des CSV bruts. Une erreur de normalisation interrompt tout le lot.

Depuis 0.23.1, un import CSV dans le navigateur **s’ajoute** aux opérations bancaires déjà présentes (voir **Importer** ci-dessus) ; le remplacement total reste un choix explicite. Les opérations manuelles et les annotations sont toujours conservées. Aucune opération distincte n’est fusionnée automatiquement. Le CLI et le REPL lisent un CSV complet et gardent le comportement de remplacement.

**Sauvegarder le budget** produit `qbudget-sauvegarde.json`, qui contient toutes les opérations bancaires chargées, les opérations manuelles et les annotations. **Restaurer le budget** réimporte cet ensemble sans CSV, après validation du fichier et confirmation du remplacement du budget local. Réimporter le même fichier ne crée pas de doublons. [Guide des sauvegardes](docs/sauvegardes.md).

Les opérations ajoutées manuellement — réalisées, prévues ou à dater — sont également conservées dans l’export séparé des annotations.

**Exporter annotations et saisies** sauvegarde les notes, tags, règles, soldes de référence, catégories, associations, opérations manuelles et à dater, ainsi que les backlogs et décisions. **Exporter pour le CLI** utilise ce même format natif afin de conserver aussi les manuelles. Avec cet export séparé, garder le CSV bancaire et le JSON. La sauvegarde complète contient déjà les opérations bancaires et les annotations.

Le JSON d’annotations conserve le schéma natif `version:3`. La sauvegarde complète l’englobe avec les opérations bancaires dans le format `qbudget-backup`, version 1. Les anciens fichiers sont acceptés, y compris les anciens exports CLI qui plaçaient les manuelles dans `rows` ; seuls les champs manuels y sont repris, sans remplacer le CSV bancaire. Les champs supplémentaires sont reconnus ou conservés. Un import d’annotations remplace les annotations et manuelles locales après confirmation ; le fichier original sur disque n’est pas réécrit.

Les modifications sont sauvegardées dans le navigateur. Si ce stockage échoue, une alerte persistante l’indique : les modifications restent en mémoire et peuvent être exportées avant de fermer la page. Un message de succès n’est pas affiché pour une sauvegarde échouée.

### Identifiants et réimports

Une opération bancaire porte une identité `SHA256-SUFFIXE` fondée sur la banque, le compte source, le libellé normalisé, la date, le montant exact et la devise. Le nom du fichier et l’ordre des lignes n’interviennent pas. Le libellé bancaire original reste conservé.

Les suffixes distinguent les véritables opérations identiques. Une référence bancaire stable peut aider à les reconnaître ; la colonne historique `Identifiant` du normaliseur ne constitue pas cette preuve.

Les identités et annotations anciennes sont conservées dans `bankIdentities`. Les ambiguïtés arrivent dans **Classer › À vérifier**, après la fin de l’import. Choisir une identité connue ou confirmer une opération distincte ; aucun tag incertain n’est déplacé automatiquement. Le CLI refuse les ambiguïtés non résolues. [Rapprochements](docs/rapprochements.md).

Un rattachement manuel d’annotation ne fusionne pas deux identités bancaires : une nouvelle annotation sur l’opération source reste attachée à cette source lors des imports suivants. Les anciens alias concurrents sont nettoyés sans déplacer les notes ; une annotation déjà mal attribuée avant ce correctif reste à vérifier manuellement. Les opérations manuelles conservent leur UUID lorsqu’elles changent de date.

Sur téléphone ou tablette, les opérations de l’éditeur deviennent des fiches et les commandes restent utilisables au toucher. [Guide mobile](docs/mobile.md).

## Explorer et classer

Le tableau de bord et l’éditeur partagent les mêmes données et calculs.

- **Retagage guidé** : parcourir les résultats ou la sélection, choisir un tag par catégorie et enregistrer avant de passer à la suivante. Les tags libres et catégories non modifiées restent conservés. [Guide](docs/retagage.md).
- **Tags multiples** : `SASU, IK, mission` ajoute les tags manquants à une sélection ou aux résultats filtrés, sans doublons. Le retrait groupé porte sur un tag à la fois. [Guide](docs/retrait-tags.md).
- **Associations de libellés** : motifs littéraux avec condition OU, insensibles à la casse et par mots entiers, vers un tag existant. Les tags manuels restent distincts des tags déduits. [Guide](docs/associations-libelles.md).
- **Sans tags / Libellés partiellement tagués** : filtres combinables avec la recherche et les bornes de date/montant. Une suggestion commune peut préremplir le champ ; votre saisie reste prioritaire. [Guide](docs/reperage-tags.md).
- **Tri et affichage** : en-têtes Date, Compte, Élément, Montant et Tags, croissants ou décroissants, sur tous les résultats. Choix de 120, 250, 500 ou 1 000 lignes ; sélection conservée après tri. [Guide](docs/tri-editeur.md).
- **Catégories** : dimensions modifiables et réordonnables. Tous les tags restent visibles ; un graphique retient le premier tag de chaque catégorie pour ventiler un montant. Le [dictionnaire d’exploration](docs/categories-exploration.md) remplace les anciennes catégories. Les tags non classés restent libres ; **+ Catégorie** permet de créer ses propres dimensions.

Dans le Sunburst / Treemap, les questions proposées appliquent une sélection de dimensions, un ordre et une profondeur. Les filtres restent actifs. **Dimensions du graphique** permet de masquer ou réintroduire un axe sans supprimer sa catégorie ; les onglets restent réordonnables à la souris ou avec Alt + flèches. La profondeur va de 1 à 8 ; les axes au-delà de la profondeur choisie restent disponibles. Les perspectives Projet et Finalité apparaissent lorsque ces catégories sont configurées. Compte / Flux et la périodicité détaillée restent différés. [Guide](docs/perspectives.md).

Les graphiques de répartition incluent les dépenses réalisées, les manuelles prévues datées et les occurrences récurrentes calculées jusqu’à « Au ». Cliquer sur une part retrouve les opérations correspondantes. Les à dater restent hors calcul. Les transferts tagués peuvent être exclus des répartitions sans modifier les soldes ou l’audit.

Le graphique mensuel montre les recettes et dépenses réalisées, puis, au-delà de la date bancaire, les recettes et dépenses prévues en barres hachurées. Les transferts restent présents dans ces flux et dans l’impact filtré : ces vues montrent les mouvements, tandis que l’exclusion concerne les répartitions de dépenses.

## Prévoir et vérifier

Une opération manuelle peut être **réalisée**, **prévue** ou sans date (**à dater**). Une prévue ne doit pas être déplacée dans le passé sans passer en réalisé ; une à dater n’a jamais d’effet sur le solde ou les prévisions.

- **Récurrences manuelles** : dans Classer › Journal › **Modifier**, choisir Périodicité « Récurrent » puis « Créer une récurrence » (ou une règle existante) ; **Réglages › Récurrences › Ajouter une récurrence** crée une règle sans opération. « Récurrent » sans règle est refusé, car aucune prévision ne serait calculée. On peut ensuite modifier son montant, sa fréquence ou ses dates dans Récurrences ou l’éditeur. Depuis la 0.25.0, **Classer › À vérifier › Lancer la détection** propose aussi les récurrences trouvées dans les relevés et le rattachement des nouvelles occurrences aux récurrences existantes ; rien n’est créé sans ton accord. Une règle peut prévoir un montant fixe ou la **moyenne des 3 dernières** opérations liées. Les règles déjà validées restent actives, y compris les semestrielles. [Détection des récurrences](docs/detection-recurrences.md).
- **Transferts potentiels** : même date, devise et montant opposé, entre comptes distincts. Un clic appose `transfert_intercomptes` aux deux lignes ; les tags constituent la validation, même ajoutés depuis le tableau. Doubles débits et ambiguïtés restent manuels. [Guide](docs/detection-transferts.md).

Un solde de référence est un solde de **fin de journée**. Les calculs historiques partent de cette référence dans les deux sens. Les prévisions et exports utilisent le même calendrier ancré, y compris les fins de mois et années bissextiles. Une règle ancienne ne cesse plus après 600 occurrences.

Les soldes et projections sont exprimés en EUR. Si des mouvements d’une autre devise interviennent dans le périmètre calculé, le résultat est **indisponible avec diagnostic** : aucune conversion implicite ni addition EUR/USD. Les lignes originales restent stockées et présentes dans l’audit exhaustif.

Il n’existe pas de déduplication automatique entre une opération saisie et une occurrence récurrente : elles peuvent représenter deux hypothèses et sont comptées séparément. Leur rapprochement reste une décision utilisateur. Les comptes exclus restent consultables individuellement et figurent dans l’audit, même si le cumul global les omet.

**Exporter CSV d’audit** détaille les opérations datées et, selon le périmètre, les échéances prévisionnelles. Cet export permet de retrouver dates, comptes, montants, origines et règles ; il ne remplace pas une sauvegarde d’annotations et n’inclut pas les à dater.

## Outils Node

### Normalisation des relevés bruts

```sh
node import_releves.js bourso.csv bps.csv revolut.csv -o data/operations.csv
node import_releves.js -c banques.json -o operations_normalisees.csv releve.csv
node import_releves.js --help
node import_releves.js --version
```

L’importateur appelle le même `src/normalize.js` que le navigateur : séparateurs, encodages UTF-8/Windows-1252, montants décimaux, champs multilignes, doublons potentiels et sortie personnalisée. Il n’écrit aucune sortie partielle en cas d’erreur. Par défaut, le CSV qbudget utilise `;` et la virgule décimale.

Les formats de date numériques configurables acceptent `%Y`, `%y`, `%m` et `%d`, dans l’ordre et avec les séparateurs voulus. Les années à deux chiffres suivent le pivot 68/69. Le format ISO `%Y-%m-%d` accepte les horodatages dont il extrait la date. Les directives non prises en charge sont refusées explicitement ; les mois textuels et formats de semaines ne sont pas interprétés.

### CLI et REPL

Copier `.env.example` vers `.env`, adapter les chemins du CSV normalisé et du JSON exporté, puis :

```sh
node src/cli.js forecast --csv data/operations.csv --annotations data/annotations.json --at 2026-10-25 --months 2 --json
node src/cli.js balance --at 2026-10-25 --account BPS
node src/cli.js check --json
node src/cli.js export --scope all --at 2026-10-25 --until 2026-11-30 -o audit.csv
node src/cli.js repl
```

Les arguments priment sur `.env`. Le CLI et le REPL valident les dates calendaires réelles et utilisent le même ajout de mois borné : 31 janvier + un mois = 28 ou 29 février. Le navigateur conserve son horizon par défaut en fin du mois cible.

Le REPL permet `accounts`, `rules`, `forecast`, `balance`, `set`, `set-rule`, `compare`, `reset`, `reload`, `export`, `help` et `quit`. Ses scénarios restent en mémoire ; seule la commande `export` écrit un fichier. Les comptes sans transaction mais possédant un solde de référence sont disponibles.

## Développement et vérifications

```sh
./run-tests.sh
npm run test:browser
```

La première commande vérifie la syntaxe, les générateurs, les tests métier, l’importateur, le CLI et les assets. La seconde lance de vrais parcours Firefox sur des données fictives : export/relecture des manuelles, sauvegarde indisponible, noms de comptes, transferts, tri, pagination, retagage, formats mobiles, relecture des anciennes annotations de récurrence et sauvegarde/restauration complète après saisie manuelle. Firefox doit être installé ; `FIREFOX_BIN` permet d’indiquer son chemin. Les profils de test sont indépendants du navigateur personnel et supprimés après exécution.

Les deux workflows GitHub exécutent les contrôles avant publication. Pages assemble `main` à la racine et `dev` dans `/dev/` sans publier les relevés, annotations ou autres données personnelles.

`package.json` est la source de vérité de la version. Après modification des sources générées :

```sh
node scripts/sync-version.js
node scripts/build-bank-config.js
node scripts/build-demo.js
```

Leur option `--check` détecte un décalage sans écrire de fichier. `banques.json` fournit la configuration ; les fixtures du scénario fictif fournissent la démonstration.

| Module | Responsabilité |
|---|---|
| `src/engine.js` | Dates, soldes, prévisions, audit et lecture des tags |
| `src/identity.js` | Identités stables, rapprochements et migration des notes |
| `src/normalize.js` | Normalisation unique des CSV bruts, navigateur et CLI |
| `src/annotations.js`, `src/tags.js` | Annotations natives, sauvegarde complète, catégories et actions de tags |
| `src/recurrences.js` | Détection des récurrences à la demande (0.25.0) et validation des anciennes archives 0.20.x |
| `src/transfers.js` | Détection des transferts et backlog de propositions |
| `src/ui.js`, `src/editor.js` | Vues sur le même modèle, sans format de données séparé |
| `src/cli.js`, `src/repl.js` | Commandes et scénarios locaux |
| `scripts/` | Génération, publication, serveur local et tests navigateur |

[Historique des versions](CHANGELOG.md).
