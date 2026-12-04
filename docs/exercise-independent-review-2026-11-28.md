# Revue indépendante des 48 exercices — première passe de détection

Date : 28 novembre 2026  
Branche : `audit/exercise-independent-review-2026-11-28`  
Base examinée : `main` au commit `9fd63e2f59607e58e957f3f93cf2cd457353e75f`

## Portée réelle de cette passe

Cette passe a relu les 48 intitulés, consignes et programmes de départ présents dans le tableau `exercises`. Elle vise à détecter les répétitions de compétences, les exercices dont la consigne promet davantage que ce que le programme vérifie, et les différences de niveau cognitif entre exercices proches.

Ce travail est une **revue statique de détection**, pas une certification pédagogique complète. Les solutions guidées, les traces d'exécution, les validateurs, les prérequis, les pièges fréquents et les explications de chaque exercice doivent encore être confrontés individuellement avant de déclarer un exercice certifié. Les résultats CI ne sont pas utilisés comme preuve de qualité pédagogique.

## Résultats principaux

### Écarts éditoriaux à traiter

| Groupe | Exercices | Constat | Risque pédagogique | Action recommandée |
|---|---|---|---|---|
| D1 | EX14 et EX20 | Même situation numérique (FCh = −4, 02h = +2), même comparaison signée et même résultat attendu. EX20 demande de choisir le saut, tandis qu'EX14 fournit déjà JL dans le programme. | Répétition presque directe de la même question ; progression faible entre les deux entrées. | Conserver EX14 comme application guidée de JL et redéfinir EX20 autour d'un autre cas signé (par exemple JGE/JLE ou une comparaison dont les opérandes ont le même bit de signe), avec un oracle distinct. |
| D2 | EX27 et EX41 | Les deux exercices demandent une procédure DOUBLE appelée par CALL, doublant AX=5, puis retournant avec RET. Les programmes de départ sont pratiquement identiques ; EX41 ajoute explicitement AX=10 à la consigne. | Deux cartes peuvent être perçues comme le même exercice, sans nouvelle compétence mesurable. | Garder EX27 pour construire CALL/RET et vérifier la pile ; transformer EX41 en analyse/débogage d'un cadre d'appel ou en procédure avec sauvegarde/restauration d'un registre, sans simplement répéter le même programme. |
| D3 | EX33 et EX46 | Même vecteur 30h, même séquence MOV AX,0 / INT 30h / HLT, même gestionnaire qui charge 1234h et exécute IRET. | Duplication quasi exacte d'une compétence et d'une trace d'exécution. | Garder EX33 pour construire le vecteur et le gestionnaire ; donner à EX46 un objectif distinct (par exemple préserver un registre ou transmettre un statut au gestionnaire), avec exigences et oracle correspondants. |

### Chevauchements acceptables, à différencier explicitement

- **EX02 / EX23** : les deux concernent un échange de registres avec DX. EX02 est une construction directe ; EX23 est un exercice de débogage où l'ordre des transferts détruit une valeur. Le contraste est pédagogique, à condition que la correction d'EX23 explique précisément la perte de valeur.
- **EX30 / EX42** : les deux utilisent MUL. EX30 porte sur le produit non signé et les indicateurs CF/OF ; EX42 combine MUL et DIV et vérifie quotient/reste. La progression est pertinente si les corrections expliquent AX comme destination implicite de MUL/DIV.
- **EX44 / EX47** : EX44 isole REP MOVSB ; EX47 réutilise la copie dans un problème d'intégration avec vérification, pile et interruption. Progression acceptable.
- **EX25 / EX48** : les deux utilisent STD et REP MOVSW en parcours décroissant. EX48 ajoute comparaison, sauvegarde de registre et interruption ; il faut vérifier que l'objectif supplémentaire est réellement évalué et pas seulement présent dans le code de référence.
- **EX03 / EX15** : les deux utilisent LOOP, mais EX03 répète une constante tandis qu'EX15 parcourt une suite avec incrémentation. La différence est suffisante si elle reste visible dans les critères de réussite.

## Points de vigilance ciblés

1. **EX18 — SS et BP** : le programme initialise SS et BP et le validateur vérifie ces deux registres. Il ne réalise toutefois aucun accès mémoire via [BP] ; la règle du segment SS par défaut est expliquée dans l'indice, mais n'est pas démontrée par l'exécution. Si l'objectif annoncé reste uniquement l'initialisation des registres, ce n'est pas un défaut bloquant. Si l'exercice prétend enseigner l'adressage basé sur BP, ajouter un accès mémoire et vérifier la bonne adresse physique.
2. **EX24 — parité** : vérifier que la correction utilise effectivement TEST BX,1 puis un branchement conditionnel, et que le validateur exige cette méthode. Un total de 12 seul ne prouve pas que seules les valeurs paires ont été ajoutées.
3. **EX25 / EX48 — DF** : vérifier les états SI/DI après les deux transferts, la restauration de DF par CLD et l'ordre réel des mots en mémoire destination.
4. **EX33 / EX46 — reprise après IRET** : vérifier l'adresse de reprise et l'équilibre de pile, mais ne pas confondre l'adresse séquentielle après HLT avec l'exécution du gestionnaire après l'arrêt.
5. **EX39 — justification** : le contrôle lexical ne peut pas certifier la qualité du raisonnement sur les cycles physiques. L'autoévaluation et la justification restent à noter humainement.
6. **EX47 / EX48 — contrats de méthode** : vérifier que les traces imposent les séquences pertinentes dans le programme soumis, et pas uniquement dans les solutions guidées.

## Registre de couverture de cette passe

Les 48 entrées ont été parcourues au niveau intitulé / consigne / programme de départ. Cela ne signifie pas que les 48 exercices ont été validés.

| Exercices | État de la passe statique |
|---|---|
| EX01–EX13 | Intitulé, consigne et programme de départ parcourus ; revue détaillée solution/validateur encore requise. |
| EX14–EX20 | Parcourus ; répétition D1 signalée pour EX14/EX20. |
| EX21–EX26 | Parcourus ; cohérence des chemins et méthodes à vérifier dans la revue détaillée. |
| EX27–EX29 | Parcourus ; répétition D2 signalée pour EX27/EX41. |
| EX30–EX32 | Parcourus ; vérifier destinations implicites et FLAGS dans les corrections. |
| EX33–EX38 | Parcourus ; répétition D3 signalée pour EX33/EX46 ; contrôles d'encodage/adressage à maintenir. |
| EX39–EX40 | Parcourus ; justification EX39 à examiner humainement. |
| EX41–EX48 | Parcourus ; répétitions et intégrations listées ci-dessus à vérifier sur les critères réellement évalués. |

## Décision

- **48/48** consignes et programmes de départ parcourus dans cette passe statique.
- **3 groupes de répétition prioritaires** signalés : EX14/EX20, EX27/EX41 et EX33/EX46.
- **5 chevauchements de progression** identifiés et jugés potentiellement acceptables sous réserve de vérification des critères.
- **Aucun exercice n'est déclaré certifié** par cette passe.
- Aucune correction fonctionnelle n'a été appliquée à cette étape : les changements de consigne, de programme et de validateur doivent être conçus ensemble afin de ne pas casser les oracles ou les associations de chapitres.
- Aucun déploiement n'a été effectué.

## Étape suivante

Traiter D1, D2 et D3 comme trois décisions de conception distinctes, puis effectuer la revue détaillée de chaque exercice : consigne, prérequis, solution, méthode obligatoire, branches alternatives, état final, erreurs fréquentes, difficulté et adéquation au chapitre. Pour chaque correction, ajouter un contrôle négatif démontrant qu'une solution qui contourne la méthode exigée est refusée.


## Vérification ciblée des contrats de méthode — première lecture du validateur

La lecture du mécanisme `exerciseMethodSatisfied`, des appels `setExerciseMethod` et de `exerciseTraceContracts` montre que la présence d'un validateur d'état final ne garantit pas l'emploi des méthodes annoncées. Les contrats sont bien contrôlés sur la trace réellement exécutée, mais ils ne couvrent pas encore toutes les consignes explicites.

### Cas explicites à traiter

| Exercice | Méthode demandée dans la consigne | Contrat de trace repéré | Conclusion provisoire |
|---|---|---|---|
| EX20 | Choisir le branchement signé adapté | Aucun contrat dédié repéré | L'état final DX=1 ne prouve pas que le branchement signé a été exécuté. |
| EX24 | Utiliser une boucle et TEST pour sélectionner les nombres pairs | Aucun contrat dédié repéré | Le total AX=12 peut être obtenu sans démontrer TEST ni la boucle demandée. |
| EX26 | Utiliser JMP pour ignorer MOV AX,2 et atteindre SUITE | Aucun contrat dédié repéré | AX=1 et BX=3 ne prouvent pas que le saut demandé a été utilisé. |
| EX36 | Écrire puis relire à l'adresse [BX+SI+4] | Aucun contrat dédié repéré | AX=ABCDh ne prouve pas que le calcul d'adresse et l'opérande mémoire exigés ont été utilisés. |
| EX38 | Lire les deux segments avec des overrides explicites DS: et ES: | Aucun contrat dédié repéré | AX=2211h ne prouve pas que les préfixes de segment ont été employés. |
| EX40 | Parcourir le tableau avec SI et CX, puis stocker le total | Aucun contrat dédié repéré | AX=9 et mémoire[0200h]=9 ne prouvent pas le parcours demandé. |

Cette liste est un **minimum confirmé**, pas encore l'inventaire exhaustif. Les exercices EX01–EX23 et EX27–EX48 doivent être comparés systématiquement à leurs verbes d'action et méthodes imposées. Un contrat ne doit être ajouté que si la méthode est réellement obligatoire dans la consigne ; les variantes légitimes doivent rester possibles.

### Différence entre preuve de résultat et preuve de méthode

Le validateur actuel appelle successivement le contrôle de méthode, l'oracle complémentaire, puis le prédicat d'état final. C'est une architecture appropriée. Le défaut identifié est la couverture incomplète des consignes par les métadonnées, pas l'absence du mécanisme de contrôle.

Pour chaque cas confirmé, la correction devra inclure :
- un contrat d'instructions réellement exécutées, avec opérandes ou cibles quand cela est nécessaire ;
- au moins un cas négatif qui conserve le résultat final mais contourne la méthode ;
- un test de non-régression qui démontre le rejet du contournement ;
- une vérification que le contrat n'interdit pas une variante correcte annoncée comme acceptable.

Aucun contrat n'a été ajouté dans cette passe : les signatures exactes doivent être fondées sur la trace réellement produite par l'exécution et testées contre les solutions de référence.


## Suivi après réconciliation — 4 décembre 2026

Cette revue reste un instantané statique du commit historique indiqué en tête. Les constats ci-dessous ont été rapprochés des changements intégrés depuis ; ils ne doivent pas être relus comme des défauts encore ouverts dans le `main` actuel.

| Constat initial | Évolution portée sur le main courant | État |
|---|---|---|
| D1 — répétition EX14/EX20 | EX20 redéfini autour de +127 (`7Fh`) et −128 (`80h`) ; contrat signé et tests positifs/négatifs dédiés | Corrigé dans la conception et couvert par tests automatisés |
| D2 — répétition EX27/EX41 | EX41 exige désormais la préservation de BX dans une procédure `CALL/RET` | Différenciation portée et testée |
| D3 — répétition EX33/EX46 | EX46 exige la préservation de BX au-dessus du cadre `INT/IRET` | Différenciation portée et testée |
| EX18 — SS:BP sans accès mémoire | L'exercice vérifie désormais une écriture et une relecture via `[BP]` | Méthode couverte par contrat de trace et oracle de résultat |
| EX24 — TEST et boucle | Contrat de méthode et test négatif ajoutés | Couvert par tests automatisés |
| EX26 — JMP | Cible et instruction de saut exigées dans la trace | Couvert par tests automatisés |
| EX36 — `[BX+SI+4]` | Opérande mémoire exigée pour l'écriture et la relecture | Couvert par tests automatisés |
| EX38 — overrides DS/ES | Les accès avec les deux segments sont exigés dans la trace | Couvert par tests automatisés |
| EX40 — parcours SI/CX | Contrat de parcours du tableau et stockage du total | Couvert par tests automatisés |

La campagne automatisée EX01–EX48 a passé ses contrôles positifs et négatifs sur la branche réconciliée ; les trois jobs CI ont aussi réussi après fusion dans `main`. Cela valide le périmètre des scénarios et contrats automatisés, pas une certification indépendante exhaustive de la qualité pédagogique.

EX39 conserve un critère de réflexion sur les limites d'une simulation : une grille et une réponse modèle facilitent l'autoévaluation, mais une appréciation subjective complète demeure humaine. L'absence de matériel réel demeure inchangée ; aucun test logiciel ne démontre l'équivalence physique.
