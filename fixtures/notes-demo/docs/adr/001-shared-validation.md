# ADR 001 : validation partagée

Statut : accepté

## Contexte
Le formulaire web et l'API vérifient tous deux le texte d'une note.

## Décision
Les règles d'une note vivent dans `packages/schema`, importé par le web et par l'API.
Un seul paquet évite deux définitions des règles qui divergeraient avec le temps.
L'API valide quand même chaque requête, même si l'interface a déjà validé : un client peut appeler `POST /notes` sans passer par le formulaire.
