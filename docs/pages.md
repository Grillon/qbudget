# Comparaison en ligne

- Version principale (`main`) : https://grillon.github.io/qbudget/
- Version de développement (`dev`) : https://grillon.github.io/qbudget/dev/
- Proposition de nouvelle interface (`devC`) : https://grillon.github.io/qbudget/devC/

GitHub Pages reçoit un seul site complet. Chaque publication assemble `main` à la racine, `dev` dans `/dev/` et `devC` dans `/devC/`. Le workflow `pages.yml` doit être **identique sur les trois branches**. Ainsi, un push sur n’importe laquelle d’entre elles conserve les deux autres versions. Le code applicatif de chaque branche reste indépendant.

## Activation

1. Publier la branche `devC` en premier, puis le même workflow, le même script et les mêmes tests de publication sur `dev` et `main`. Le workflow récupère les trois branches : chacune doit exister sur GitHub.
2. Dans **Settings → Environments → github-pages → Deployment branches and tags**, autoriser `main`, `dev` et `devC`. Conserver les autres protections. Sans cette autorisation, un push sur `devC` est refusé au déploiement.
3. Conserver **Settings → Pages → Source → GitHub Actions**. Le workflow `Deploy qbudget (static)` publie les trois versions après leurs tests, y compris les parcours Firefox de `dev` et `devC`.

## Données navigateur

Les trois URL partagent la même origine. Chaque aperçu utilise donc ses propres clés de stockage :

| Version | Clés |
| --- | --- |
| `/` | `qbudget-mvp-1`, `qbudget-layout-v1` |
| `/dev/` | `qbudget-dev-mvp-1`, `qbudget-dev-layout-v1` |
| `/devC/` | `qbudget-devC-mvp-1`, `qbudget-devC-layout-v1` |

Aucune donnée existante n’est copiée ou effacée. Pour comparer les mêmes opérations, importer les fichiers voulus séparément dans chaque version, ou restaurer la même sauvegarde. Le bandeau de chaque aperçu l’identifie et renvoie vers les autres versions.

Cette séparation s’applique aux fichiers publiés. Le site contient `index.html` et les scripts et feuilles de style locaux qu’il référence. Les annotations et données personnelles restent dans le navigateur.

## Vérification locale

```sh
node scripts/build-pages.js /chemin/vers/main /chemin/vers/dev /tmp/qbudget-public /chemin/vers/devC
node scripts/serve.js --directory /tmp/qbudget-public --port 8000
```

Le dernier argument est facultatif : sans lui, seuls `/` et `/dev/` sont produits. Le dossier de sortie doit être nouveau et extérieur aux dossiers sources. Consulter `/`, `/dev/` et `/devC/` ; les imports, modifications et effacements dans une version ne doivent pas changer les données des autres.
