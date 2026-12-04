# Réconciliation pédagogique EX01–EX48 — 4 décembre 2026

## Portée

Cette réconciliation reprend les cinq matrices historiques de méthode et de correction pédagogique de la PR #11, sans réintroduire sa copie obsolète de `index.html`, son ancien workflow CI ni ses anciennes versions des tests.

Les matrices documentent les objectifs, résultats, méthodes attendues et scénarios de contournement. Les mentions de certification historiques ont été remplacées par un avertissement : elles ne constituent pas une certification actuelle indépendante.

## Changements de code portés sur le `main` courant

- EX20 est distingué de l'exercice de branchement signé EX14 : comparaison de +127 (`7Fh`) et −128 (`80h`), avec branchement signé.
- EX20 accepte la forme inverse valide `JLE` et rejette `JAE`, même lorsque ce dernier donne le bon résultat sur le vecteur ciblé.
- EX41 vérifie la préservation de BX dans une procédure appelée par `CALL`.
- EX46 vérifie la préservation de BX dans un gestionnaire d'interruption appelé par `INT`, avec restauration avant `IRET`.
- Les tests de méthodes et l'audit navigateur sont alignés sur ces énoncés.
- Le workflow CI déjà présent sur `main` est conservé ; aucun workflow historique n'est réintroduit.

## Règle de validation

Pour chaque exercice, distinguer :
1. le résultat calculé ;
2. la méthode réellement exécutée et ses opérandes ;
3. la qualité pédagogique de la consigne, des indices, des étapes et de la correction.

La réussite des contrôles automatisés ne remplace pas la revue pédagogique indépendante. Cette réconciliation n'accorde pas d'équivalence avec un Intel 8086 physique.

## État

- Portage sélectif effectué sur la base du `main` courant.
- CI complète à exécuter sur le nouveau commit avant toute fusion.
- Aucun déploiement.
