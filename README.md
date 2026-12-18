# Vibe Understand : V1

Quiz pour comprendre son repo, niveau par niveau (racine, dossier, fichier), dans une interface au look GitHub. Une seule interface est servie à la fois comme site web et comme carte MCP App dans Claude. Le parcours et les règles sont dans `CLAUDE.md`, le contrat des données et le barème dans `SPEC-QUIZ-THEA.md`, et les rendus attendus dans `captures/`.

## Lancer

Il faut Node 22 ou plus récent.

```bash
npm install
```

```bash
npm run build
```

### Démo sur la fixture `notes-demo` (mode test)

```bash
npm run dev
```

Ouvre ensuite http://localhost:8787 dans le navigateur ; le serveur MCP écoute sur http://localhost:8787/mcp.

Ce mode charge le repo fictif `fixtures/notes-demo` (un seul instantané, `fixture-v1`) et ses quiz pré-écrits dans `fixtures/notes-demo.quizzes.json`. Les quiz de la fixture passent par la même validation que ceux importés par Claude. Il en contient quatre :
- la racine : 12 questions ;
- `apps/api` : 8 questions ;
- `apps/api/create-note.ts` : 5 questions ;
- `packages/schema/note.ts` : 3 questions, fichier simple.

Le fichier `apps/web/render.ts` est marqué « Pas assez de matière ».

Un correcteur de test corrige les réponses libres à l'aide de motifs fixés dans la fixture. Il n'existe qu'en mode fixture ; `TEST_GRADER=0` le désactive pour tester la boucle avec Claude. Le script `scripts/build-fixture.py` régénère le JSON de la fixture.

### Avec GitHub (lecture seule)

```bash
APP_MODE=github GITHUB_TOKEN=… ALLOWED_REPOS=propriétaire/repo npm start
```

| Variable | Rôle |
| --- | --- |
| `APP_MODE` | `fixture` (défaut) ou `github`. |
| `GITHUB_TOKEN` | Jeton à **lecture seule** (fine-grained « Contents: read » et « Metadata: read »). Il reste côté serveur. |
| `ALLOWED_REPOS` | Liste `propriétaire/nom` séparée par des virgules. Sans elle, ce sont les repos que le jeton peut lire (`/user/repos`). |
| `DATA_FILE` | Fichier JSON des tentatives, scores et quiz (par défaut `data/<mode>.json`). |
| `PORT` | Port d'écoute, 8787 par défaut. |
| `APP_ACCESS_KEY` | Clé partagée facultative. Le web l'accepte en `?key=` (puis la garde dans un cookie), le MCP en `Authorization: Bearer`. |
| `NODE_USE_ENV_PROXY=1` | Nécessaire seulement derrière un proxy HTTP(S), sinon `fetch` de Node l'ignore. |

Le serveur ne fait que des `GET` sur l'API GitHub. Il ne clone rien, n'exécute rien et n'écrit rien. Chaque lecture est épinglée au SHA résolu pour la tentative.

### Brancher Claude (MCP App)

1. Exposer `/mcp` en HTTPS : déploiement ou tunnel. Ajoute `APP_ACCESS_KEY` si l'URL est publique.
2. Dans Claude (web ou Desktop), ajouter un connecteur personnalisé avec l'URL `https://…/mcp`.
3. Dans une conversation, demander par exemple « Ouvre le quiz de propriétaire/repo ». Claude appelle `open_repo_quiz`, qui ouvre la carte Code.
4. Cliquer sur `Quiz` sur un nœud sans quiz : la carte affiche « Quiz pas prêt » et un bouton **Demander à Claude de le préparer**. Ce bouton envoie un message visible dans la conversation (`ui/message`, que l'hôte peut demander de confirmer). Claude enchaîne ensuite les outils `get_quiz_context`, puis éventuellement `read_repo_file`, puis `submit_quiz`. La carte, qui interroge l'état de la demande, affiche la question 1 dès que le quiz est publié.
5. Une réponse libre passe en « Correction en attente ». Le bouton **Demander la correction à Claude** envoie un message, puis Claude appelle `get_pending_gradings` et `submit_grading` (uniquement des IDs de critères). Le serveur calcule la note.

### Rendre un repo quizzable (recommandé)

Générer un quiz racine prend environ 6 minutes (mesuré dans claude.ai). Mieux vaut tout préparer d'avance : dis à Claude « Rends hugo-esposito-farese/vibe_understand quizzable » (ou utilise le prompt `rendre-quizzable`).
1. Claude appelle `make_repo_quizzable`, qui choisit la racine, les principaux dossiers (6 par défaut) et les fichiers de code les plus importants (8 par défaut). Il ignore les dossiers cachés ou générés, les fichiers verrouillés et les fichiers sensibles, et crée une demande par nœud.
2. Claude prépare ensuite chaque quiz l'un après l'autre (`get_quiz_context` puis `submit_quiz`), sans attendre l'utilisateur. Tu peux faire autre chose pendant ce temps.
3. Ensuite, chaque clic `Quiz` sur ces nœuds s'ouvre tout de suite, sur le site comme dans la carte. Un nœud hors du lot reste possible à la demande, comme avant.

Relancer ne crée pas de doublons, et `repo_quiz_status` montre ce qui est prêt, en attente ou impossible. Après un nouveau push, un quiz reste valable tant que les fichiers qu'il cite n'ont pas changé (voir « Quiz et nouveaux commits »). Relancer la demande ne re-prépare que les quiz devenus périmés. Coût : environ 10 à 15 quiz par repo, soit une longue tâche pour Claude, comptée dans l'usage de ton offre. Les quiz prêts se rejouent ensuite sans coût.

Les outils et ce qu'ils font :

| Outil | Rôle |
| --- | --- |
| `open_repo_quiz` | Seul outil lié à la ressource `ui://vibe-understand/code.html`. Il renvoie aussi un repli texte de l'arbre. |
| `vu_call` | Visible par la carte seulement. Expose les mêmes opérations que l'API web `/api/:op`. |
| `make_repo_quizzable`, `repo_quiz_status`, `list_pending`, `get_quiz_context`, `read_repo_file`, `submit_quiz`, `mark_quiz_not_ready`, `get_pending_gradings`, `submit_grading` | Voie modèle. Ces outils n'ouvrent pas de carte. |

Sur le web seul, sans session Claude, les quiz déjà préparés se jouent entièrement. Un quiz absent affiche « Quiz pas prêt » avec la demande à copier, et une réponse libre affiche « Correction en attente ». Aucun score n'est inventé, et aucun appel payant n'est caché derrière un bouton.

## Tests

| Commande | Ce qu'elle couvre |
| --- | --- |
| `npm test` | 17 tests de l'engine (critères d'acceptation §6, détail ci-dessous). |
| `npm run check` | Types du serveur et de l'interface. |
| `npm run e2e:web` | Navigateur réel sur la fixture (détail ci-dessous). |
| `npm run e2e:mcp` | Carte dans un hôte MCP Apps simulé et boucle « Claude » par les outils (détail ci-dessous). |

Ce que vérifie `npm test` :
- la fixture contient 12 questions, dont 6 what et 6 why, dans 5 formats ;
- aucune fuite de la clé ni de `goal` dans les vues ;
- le parcours de démo donne 81 % ;
- double clic, saut, réponses invalides ;
- correction en attente, puis import par Claude idempotent ;
- un score proposé par le modèle est refusé ;
- reprise d'une tentative et réessai ;
- un résultat plus bas remplace le précédent, et 0 % reste distinct de « Non évalué » ;
- la révision ciblée n'écrit pas dans l'arbre ;
- déplacement de HEAD : un quiz dont les fichiers cités n'ont pas changé reste jouable et son score reste courant ; sinon le score passe en « Révision précédente » et le nœud demande un quiz à jour ;
- isolation par utilisateur et par repo, chemins hors périmètre ;
- secrets et instruction trompeuse ;
- validation des quiz importés ;
- GitHub en `GET` seulement, avec un `fetch` simulé.

Ce que joue `npm run e2e:web` dans un navigateur réel sur la fixture :
- liste, arbre, dépliage ;
- quiz racine complet en double-cliquant sur `Valider` (résultat 81 %, pas de décompte binaire) ;
- retour à l'arbre : la racine passe à 81 % et le dossier reste « Non évalué » ;
- quiz pas prêt, pas assez de matière ;
- refaire puis interrompre sans perdre l'ancien score.

Ce que joue `npm run e2e:mcp`, avec la carte dans un hôte MCP Apps simulé (`AppBridge` dans `scripts/mcp-host/host.ts`) et un client MCP qui fait « Claude » :
- la ressource est lue une seule fois et une seule carte existe ;
- `vu_call` est réservé à l'app ;
- clic `Quiz` → message à Claude → contexte → un quiz invalide est refusé, le quiz valide est publié → question dans la même carte ;
- réponse libre → correction par « Claude » ;
- un score proposé par le modèle est refusé ;
- carte étroite (460 px) sans défilement horizontal ;
- résultat 83 % ;
- retour avec la note du fichier et le dépliage conservé ;
- dossier fermé sans dépliage ;
- aucun libellé interne.

Les deux scripts e2e démarrent un serveur jetable sur un autre port. Playwright doit être installé ; il l'est déjà dans l'environnement de développement.

## Coût d'une tentative (estimation, aucune dépense engagée)

| Poste | Ordre de grandeur |
| --- | --- |
| Génération par Claude (dans la session de l'utilisateur) | Entrée : contexte ≤ 60 000 caractères, soit environ 15 à 20 k jetons au plus, le plus souvent 3 à 8 k pour un fichier. Sortie : JSON du quiz, environ 8 k caractères (≈ 2,5 k jetons) pour un fichier de 5 questions et environ 22 k caractères (≈ 6 à 7 k jetons) pour une racine de 12 questions. Ces chiffres sont mesurés sur la fixture et sur le quiz réel décrit plus bas. Une génération est faite une fois par nœud, puis rejouée sans coût tant que les fichiers qu'elle cite ne changent pas. |
| Correction d'une réponse libre | Environ 1 à 2 k jetons en entrée (question, critères, preuves, réponse) et 100 à 200 en sortie. |
| Où ces jetons sont comptés | Dans l'usage de l'offre Claude de l'utilisateur, avec ses limites (voir la page d'aide « usage and length limits »). Le produit n'appelle aucune API payante. |
| GitHub | Ouvrir un arbre coûte 2 requêtes (branche et arbre récursif, mis en cache par commit), plus une requête par fichier lu. La limite authentifiée est de 5 000 requêtes par heure : gratuit et largement suffisant. |
| Stockage | Un fichier JSON : environ 4 à 22 Ko par quiz et quelques Ko par tentative. |
| Hébergement | Un petit service Node, n'importe où. Aucune dépendance payante n'est ajoutée. |

## Ce qui a été prouvé, et où

| Élément | Statut |
| --- | --- |
| Parcours complet sur la fixture (web) | **Prouvé** dans un navigateur réel (Playwright) : liste → arbre → question → correction → résultat → retour avec score → refaire. |
| Carte MCP (même interface) | **Prouvé dans claude.ai (web), le 18/12/2026**, via l'aperçu GitHub Actions et un tunnel Cloudflare. Vérifié sur captures d'écran : la carte s'affiche (liste des repos → Ouvrir → arbre réel avec la branche), Claude prépare dans la session un quiz racine de 12 questions sur ce repo, les questions s'affichent dans la carte, le résultat montre un seul pourcentage (17 %, sans décompte car le quiz contient des réponses libres), et au retour la note apparaît sur la racine seule. Prouvé aussi dans un hôte simulé (`AppBridge`, tests e2e). |
| Lecture GitHub réelle | **Prouvé** sur ce repo (`hugo-esposito-farese/vibe_understand`, commit `be54958`), le seul repo autorisé pour l'essai. Vérifié : liste limitée à `ALLOWED_REPOS`, vrai arbre, contexte de génération, extraits relus par le serveur, lien GitHub épinglé au commit. |
| Génération et correction par Claude | **Prouvé avec Claude Code dans la session de construction**, en appelant les outils MCP par un client en ligne de commande (`scripts/mcp-call.mjs`) : contexte réel, quiz de 5 questions sur `src/server/secrets.ts` publié et validé, quiz joué dans le web sur les vraies données, réponse libre corrigée par Claude (1 critère sur 2), score de 70 % calculé par le serveur et inscrit dans l'arbre. Ce n'est **pas** une preuve que le clic dans une carte affichée par Claude déclenche le modèle : ce trajet passe par `ui/message`, qui reste à vérifier sur l'hôte réel. |
| Claude Code comme hôte | Il appelle les outils, mais n'affiche pas la carte. `open_repo_quiz` renvoie un repli texte de l'arbre, présenté comme tel. |
| Racine et dossier sur un vrai repo | Racine : générée par Claude et jouée dans claude.ai, réponses réelles. Le clic « Demander à Claude de le préparer » a suffi : Claude a enchaîné contexte → publication seul, environ 2 validations d'outil demandées, **environ 6 minutes** pour 12 questions, tout dans la même carte. Dossier : pas encore généré en réel. Boucle de correction des réponses libres dans claude.ai : à confirmer. |

Ce que ces essais ont permis de corriger :
- **Faux positif du filtre de secrets.** Le motif refusait tout fichier nommé `secrets.<ext>`, donc aussi `secrets.ts`. Il est maintenant limité aux extensions de configuration. Le quiz réel contient une question sur ce faux positif, telle qu'il existait au commit `be54958`.
- **Proxy de l'environnement de construction.** Le `fetch` de Node demande `NODE_USE_ENV_PROXY=1` derrière un proxy.

## Quiz et nouveaux commits (décision du 18/12/2026)

La spec range un score par commit : après un push, l'ancien score devenait « Révision précédente » et chaque nœud redemandait un quiz. Sur un repo actif, tout était donc à régénérer après chaque push. Il a été décidé de s'écarter de cette règle :

- un quiz fait à une révision antérieure reste valable à HEAD si le nœud existe toujours et si **chaque fichier cité par ses preuves** a le même contenu (même empreinte de blob GitHub) ;
- dans ce cas, le score reste affiché sans « Révision précédente ». `Quiz` rejoue le même quiz, et une nouvelle tentative est rangée au commit courant. Les preuves et leurs liens restent épinglés à la révision du quiz, dont les lignes sont identiques ;
- dès qu'un fichier cité change, que le nœud disparaît ou que l'ancienne révision n'est plus lisible, le quiz est périmé. L'ancien score reste visible avec « Révision précédente », et `Quiz` affiche « Quiz à mettre à jour », avec une demande de préparation pour ce nœud seulement ;
- une tentative commencée avant le push se termine sur sa révision. Elle se reprend normalement si son quiz est encore valable.

Limite : un fichier ajouté dans un dossier ne périme pas le quiz du dossier, puisque seuls les fichiers cités comptent. Pour couvrir le nouveau code, relancer « rends ce repo quizzable » ou préparer le quiz du fichier.

## Limites connues de la V1

- **Utilisateur unique par déploiement.** L'identité est le propriétaire du jeton GitHub, ou `local` en mode fixture. Le code isole déjà tentatives, quiz et scores par utilisateur et par repo, et les tests le vérifient avec deux utilisateurs. Un vrai multi-comptes demandera un OAuth GitHub App.
- **Rafraîchissement de la carte.** La carte interroge le serveur toutes les 2,5 s pendant une préparation ou une correction en attente. Elle n'utilise pas de notification de l'hôte.
- **Variantes au réessai.** « Refaire le quiz » rejoue les mêmes questions et le signale à l'écran.
- **Révision ciblée.** Elle existe dans l'engine (sans écrire dans l'arbre), mais aucun bouton ne la propose.
- **Persistance.** Un fichier JSON suffit pour une instance ; une base est à prévoir au-delà.
