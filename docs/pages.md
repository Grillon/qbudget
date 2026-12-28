# Comparaison en ligne

- Version principale (`main`) : https://grillon.github.io/qbudget/
- Version de développement (`dev`) : https://grillon.github.io/qbudget/dev/

GitHub Pages reçoit un seul site complet. Chaque publication assemble `main` à la racine et `dev` dans `/dev/` : un push sur l’une conserve l’autre version.

## Méthode

1. Travailler et pousser sur `dev`, puis essayer le résultat sur `/dev/`.
2. Une fois validé, fusionner dans `main` : `git switch main && git merge --ff-only dev && git push`.

## Activation

1. Le workflow récupère `main` et `dev` : les deux branches doivent exister sur GitHub.
2. Dans **Settings → Environments → github-pages → Deployment branches and tags**, autoriser `main` et `dev`. Conserver les autres protections.
3. Conserver **Settings → Pages → Source → GitHub Actions**. Le workflow `Deploy qbudget (static)` publie les deux versions après leurs tests, y compris les parcours Firefox de `dev`.

## Données navigateur

Les deux URL partagent la même origine. L’aperçu utilise donc ses propres clés de stockage :

| Version | Clés |
| --- | --- |
| `/` | `qbudget-mvp-1`, `qbudget-layout-v1` |
| `/dev/` | `qbudget-dev-mvp-1`, `qbudget-dev-layout-v1` |

Aucune donnée existante n’est copiée ou effacée. Pour comparer les mêmes opérations, importer les fichiers voulus séparément dans chaque version, ou restaurer la même sauvegarde. Le bandeau de l’aperçu l’identifie et renvoie vers la version principale.

Cette séparation s’applique aux fichiers publiés. Le site contient `index.html` et les scripts et feuilles de style locaux qu’il référence. Les annotations et données personnelles restent dans le navigateur.

## Vérification locale

```sh
node scripts/build-pages.js /chemin/vers/main /chemin/vers/dev /tmp/qbudget-public
node scripts/serve.js --directory /tmp/qbudget-public --port 8000
```

Le dossier de sortie doit être nouveau et extérieur aux dossiers sources. Consulter `/` et `/dev/` ; les imports, modifications et effacements dans une version ne doivent pas changer les données de l’autre.
