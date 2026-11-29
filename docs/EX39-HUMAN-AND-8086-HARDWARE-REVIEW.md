# Revue humaine EX39 et conformité matérielle 8086

## Statut actuel

- Revue humaine indépendante de la réponse EX39 : **PENDING**.
- Exécution sur un processeur Intel 8086 physique : **NOT RUN**.
- Équivalence matérielle complète : **NOT ESTABLISHED**.
- CI logicielle : les résultats automatisés sont consignés dans la PR ; ils ne changent aucun des trois statuts ci-dessus.

Ces statuts ne peuvent pas être transformés en réussite par un test automatisé, une case cochée par le candidat ou la seule présence de ce document.

## A. Évaluation humaine obligatoire de l'argumentation EX39

### Consigne à évaluer

La réponse du candidat doit compter 5 à 8 phrases et distinguer le résultat fonctionnel de la performance temporelle. Elle doit expliquer pourquoi le résultat AX=8 ne démontre pas un gain de cycles sur un 8086 physique.

### Grille de correction

Attribuer pour chaque critère : **2 = exact et expliqué**, **1 = partiel ou imprécis**, **0 = absent ou incorrect**.

1. **Résultat fonctionnel (0–2)** — identifie que MOV AX,4 puis SHL AX,1 produit AX=8 ; précise que cela valide le résultat arithmétique, pas le temps d'exécution.
2. **Coût temporel (0–2)** — explique que le temps dépend des durées d'instruction, des accès mémoire et des conditions de bus.
3. **BIU et prélecture (0–2)** — décrit le chevauchement possible entre prélecture par la BIU et exécution par l'EU ; mentionne que les accès mémoire et les branchements peuvent perturber ce chevauchement.
4. **Limites du simulateur (0–2)** — indique explicitement que le laboratoire ne modélise pas les cycles matériels, les états d'attente ni la contention du bus ; n'en déduit donc aucun gain de cycles.
5. **Conclusion probante (0–2)** — conclut qu'une comparaison fiable nécessite des tables de cycles documentées ou des mesures comparables, dans des conditions identiques ; ne prétend pas avoir effectué une mesure physique.

**Seuil recommandé :** au moins 8/10, sans note de 0 au critère 4 ou 5. Une réponse techniquement erronée sur l'architecture 8086 doit être renvoyée pour correction, même si le total atteint le seuil.

### Fiche de décision — à remplir par un évaluateur humain indépendant

- Nom / identifiant GitHub de l'évaluateur :
- Lien vers la réponse exacte évaluée (copie ou artefact immuable) :
- Date de revue (UTC) :
- Critère 1 — résultat fonctionnel : /2
- Critère 2 — coût temporel : /2
- Critère 3 — BIU et prélecture : /2
- Critère 4 — limites du simulateur : /2
- Critère 5 — conclusion probante : /2
- Total : /10
- Erreurs ou réserves techniques :
- Décision : **PENDING / PASS / REVISE**
- Justification de la décision :

Une décision PASS n'est recevable que si elle est publiée par un évaluateur humain dans une revue GitHub de cette PR, avec le score et la justification. La CI ne doit jamais fabriquer ni déduire cette approbation. L'auteur de la réponse ne peut pas s'auto-attribuer une revue indépendante.

## B. Protocole futur de conformité sur un véritable Intel 8086

**Statut : NOT RUN — aucun matériel 8086 n'est disponible pour cette PR.**

Avant tout essai, consigner :

- référence exacte du processeur (Intel 8086, et non 8088, 80186, V20 ou émulateur) et révision/stepping si identifiable ;
- carte mère ou carte de test, fréquence d'horloge, mémoire, contrôleur et périphériques pertinents ;
- méthode de chargement du binaire, état initial des registres/segments/FLAGS, état mémoire et vecteurs d'interruption ;
- méthode de collecte des résultats et de mesure temporelle, précision et incertitudes de l'instrumentation ;
- conditions de bus, états d'attente, interruptions et toute autre source de variabilité.

### Campagne de tests à documenter

1. Définir les cas de test et résultats attendus avant l'exécution physique.
2. Couvrir les instructions et formes d'opérandes implémentées, les modes d'adressage, les frontières de segment et de pile, les préfixes, les interruptions et les E/S prises en charge.
3. Pour chaque cas, archiver le binaire exact, son SHA-256, les conditions initiales, la méthode d'exécution, les observations brutes et le résultat attendu.
4. Comparer les états architecturaux observables (registres, FLAGS définis, mémoire, pile, IP/CS, interruptions et E/S) en tenant compte des bits indéterminés ou dépendants du matériel.
5. Pour les performances, comparer uniquement des formes et conditions équivalentes ; distinguer cycles d'instruction, cycles de bus et temps mesuré.
6. Documenter chaque écart, reproduction, limite et cas non testable. Ne pas extrapoler les résultats d'un échantillon à toutes les séquences possibles.

### Portée de la conclusion

Une campagne finie sur matériel réel apporte des éléments de conformité pour les cas effectivement testés. Elle ne constitue pas, à elle seule, une preuve formelle d'équivalence exhaustive pour tous les états, entrées, timings, signaux et comportements électriques du processeur.

Tant qu'une campagne matérielle documentée n'a pas été menée, la formulation correcte est : **« simulateur vérifié par tests logiciels et vecteurs indépendants ; conformité physique Intel 8086 non vérifiée »**.

## C. Conditions avant intégration

- [ ] CI logicielle requise au vert sur le dernier commit.
- [ ] Réponse EX39 effectivement fournie et identifiée.
- [ ] Revue humaine indépendante EX39 publiée et décision PASS justifiée.
- [ ] Limitations et couverture des tests logiciels clairement indiquées.
- [ ] Aucun texte ne revendique une équivalence matérielle complète non démontrée.
- [ ] Si une conformité physique est revendiquée : campagne sur véritable 8086 documentée, avec ses limites.

L'absence de matériel n'empêche pas de fusionner ultérieurement une PR limitée à la validation logicielle et pédagogique, mais interdit de présenter cette PR comme une certification matérielle. La revue humaine EX39 reste une condition distincte.
