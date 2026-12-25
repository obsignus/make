# Consignes pour Claude

## Git, CI et livraison

Regle de Jamal (25/10/2026), prioritaire sur le flux par defaut de l'app (worktree, branche
`claude/*`, PR). Copie de ses consignes globales, que les sessions cloud ne chargent pas :
elle doit figurer dans le CLAUDE.md de chaque depot.

- **Trunk-based** : commit sur `main` (depuis un worktree : `git fetch`, rebase si
  `origin/main` a avance, `git push origin HEAD:main`). Pas de PR sauf demande explicite.
  Branche de session supprimee apres fusion.
- **Un go = livre** : un go sur un changement vaut commit + fusion sur `main` + push, en une
  fois. Ne jamais redemander pour le push ni pour la fusion. Sans go : commiter, puis
  demander le go en une question. Le deploiement chez Make et la demande de publication
  de l'app restent a part : go explicite.
- Une PR qui existe quand meme (session cloud, Dependabot) se fusionne dans le tour du go,
  jamais laissee en attente d'une relance.
- **Valider en local**, pas sur GitHub Actions : `node scripts/make-app.mjs check` lit les
  fichiers et lance les tests des fonctions IML, sans reseau. Pas de CI sur les pushes ;
  `ci.yml` se lance a la main (`workflow_dispatch`). Regrouper les commits avant de pousser.
- Pas de tag ni de release GitHub : une app Make n'a pas de numero de version (regle du
  22/11/2026). Le CHANGELOG garde « Unreleased » jusqu'a la publication, datee ensuite.
- **Depot suivi en « Watch → All Activity »** (regle du 10/12/2026).

## Ce depot

- App Make officielle de l'API Obsignus, au format de developpement local de Make
  (`src/makecomapp.json`) : modules Time-stamp a file, Verify a time stamp, Get quota et
  Make an API call (module universel, exige par Make).
- Les fonctions IML de Make n'ont ni `crypto` ni `zlib` : SHA-256 (`sha256Hex`) et lecture
  des ZIP (`inflateRaw`, `readZip`, `openProof`) sont ecrits en JavaScript pur. Chaque
  fonction tient en 5 000 caracteres et commence par `function nom(` (sinon Make la refuse) ;
  une fonction en appelle une autre par `iml.nom()`. Les tests sont au format de Make
  (`it`, `assert`), sans zlib, et passent dans `check`.
- Deploiement par l'API SDK Apps (`node scripts/make-app.mjs deploy`) avec un jeton dans
  `.secrets/apikey` (ignore par git) : ne jamais le lire, l'afficher ni le commiter. Ce depot
  n'en a pas (19 et 25/12/2026) et celui d'un autre depot ne se prend pas : passer alors par
  l'editeur de Make, dans le Chrome de Jamal (`/apps/obsignus-sxva7v/1/functions/<nom>`,
  `modules/<nom>/expect`, `docs`). Une fonction se pose avant celle qui l'appelle, et
  l'empreinte de chaque element se compare au fichier du depot avant d'enregistrer.
- Jamais de cle live ni d'horodatage live depuis un essai : un horodatage live consomme un
  vrai jeton. Un essai reel se fait avec une cle de test (`obs_test_`).
- Textes publics en anglais (README, CHANGELOG, `src/README.md`, libelles et aides des
  champs) : guillemets courbes, ni « ... » ni tiret cadratin, orthographe britannique.
  Aucun prix ; le prestataire n'est jamais nomme : « a qualified trust service provider
  under the EU eIDAS regulation » ; un horodatage n'est pas une signature. Le fichier passe
  par Make : dire que seule l'empreinte part chez Obsignus, pas que le document reste sur
  vos serveurs.
- Meme comportement que le serveur MCP (`obsignus/mcp`), le noeud n8n (`obsignus/n8n`) et
  l'integration Zapier (`obsignus/zapier`) : empreinte par defaut, PDF horodate sur
  demande, dossier de preuve rendu tel quel, verification du dossier sans le dezipper. Une
  correction de l'un se reporte sur les autres.
