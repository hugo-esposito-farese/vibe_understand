# Vibe Understand

Comprendre son repo avec des quiz « quoi et pourquoi », du haut de l'arbre jusqu'au fichier. Voir [`CLAUDE.md`](CLAUDE.md) pour le brief produit.

## Le principe

1. **Générer une fois.** Dans Claude Code, sur le repo à apprendre, lancer le prompt `make_quizzable`. Claude lit le repo, écrit les quiz de la racine, des dossiers et des fichiers importants, et les enregistre via nos outils MCP. Notre serveur n'appelle aucun LLM : c'est la session Claude de l'utilisateur qui génère.
2. **Jouer partout.** Les quiz sont stockés. On les joue :
   - **sur le site** (`/?repo=<id>`), sans IA ;
   - **dans Claude** (« je veux réviser ce repo ») : l'outil `vu_study` ouvre une seule carte avec l'arbre, les quiz et les scores.

Le score est calculé par le serveur, pas par le modèle. Un élément jamais testé affiche « Non évalué ».

## Lancer

```bash
npm install
npm run build
npm start          # http://localhost:3000, MCP sur /mcp
```

Variables : `PORT` (3000), `PUBLIC_URL` (lien du site affiché dans Claude), `DATA_DIR` (`./data`).

Vérifications : `npm test` (règles du stockage) et `npm run check` (types).

## Brancher à Claude

- **Claude Code** (génération) :
  ```bash
  claude mcp add --transport http vibe-understand http://localhost:3000/mcp
  ```
  Puis, dans le repo à apprendre : `/mcp__vibe-understand__make_quizzable`.
- **Claude web / Desktop** (la carte) : ajouter un connecteur personnalisé qui pointe vers l'URL publique `https://<ton-domaine>/mcp`. Le serveur doit être accessible depuis Internet.

## Outils MCP

| Outil | Pour | Rôle |
| --- | --- | --- |
| `make_quizzable` (prompt) | Claude | La méthode : du haut vers le bas, preuves, quoi/pourquoi, motif déduit signalé |
| `vu_register_repo` | Claude | Enregistre le repo : nom, commit, liste des fichiers, URL |
| `vu_save_quiz` | Claude | Enregistre le quiz d'un élément (racine `""`, dossier ou fichier). Refuse les chemins et preuves hors de l'arbre |
| `vu_quiz_status` | Claude | Ce qui est fait, ce qui manque, ce qui date d'un ancien commit |
| `vu_study` | Claude | Ouvre la carte (texte seul si l'hôte n'affiche pas les cartes) |
| `vu_get_view`, `vu_record_attempt` | Carte seulement | Recharger l'état, envoyer les réponses |

## Structure

```text
src/
├── shared/   schéma des quiz (zod) et types partagés
├── server/   serveur Express : MCP (/mcp), API du site (/api), stockage JSON
└── ui/       interface unique, compilée en un seul HTML : site et carte Claude
```

## Limites actuelles (MVP)

- Pas de comptes : un seul utilisateur, données dans des fichiers JSON.
- Questions à choix multiples seulement.
- Règle de score provisoire : dernière tentative par quiz. L'indicateur global affiche seulement la couverture (« Quiz faits »), en attendant la décision sur la formule (voir `CLAUDE.md`).
- Les quiz écrits sur un ancien commit sont signalés. Pour les mettre à jour, relancer `make_quizzable`.
