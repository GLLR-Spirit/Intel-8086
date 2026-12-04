# Registre de traçabilité — audit matériel Intel 8086

**Date :** 30 novembre 2026  
**Branche :** `audit/physical-8086-conformity-matrix-2026-11-30`  
**Commit de la matrice initiale :** `3951d8d5f1b1f122384848b78facc0d16900c0f7`  
**Workflow vérifié :** [CI #2167](https://github.com/GLLR-Spirit/Intel-8086/actions/runs/46331062255) — succès  
**Référence matérielle principale :** Intel, *8086 Family User's Manual*, October 1979.

> Ce registre relie les exigences du matériel Intel aux éléments réellement observés dans le code et les tests. Il distingue strictement une preuve logicielle, une explication pédagogique et une preuve matérielle. Aucune ligne ne constitue une mesure sur silicium.

## 1. Règles de preuve

| Classe | Signification |
|---|---|
| **P1 — code observé** | Comportement ou structure directement repéré dans le code de la branche auditée. |
| **P2 — test logiciel** | Test automatisé ou comparaison logicielle exécutée avec succès ; ne prouve que son périmètre. |
| **P3 — référence documentaire** | Exigence décrite dans la documentation Intel ou dans les documents du dépôt. |
| **P4 — matériel** | Mesure ou comparaison sur un véritable 8086 avec montage et instrumentation documentés. Aucune preuve P4 n'est disponible. |

Un test qui vérifie une valeur constante dans un oracle pédagogique est une preuve de connaissance du cours, pas la preuve que le simulateur implémente le sous-système matériel correspondant.

## 2. Traçabilité code → comportement → tests

Les numéros de lignes ci-dessous correspondent au fichier `index.html` de la branche d'audit, commit `3951d8d`.

| ID | Exigence / comportement | Localisation du code | Tests ou documents du dépôt | Conclusion vérifiable |
|---|---|---|---|---|
| TR-01 | État des registres généraux, segments, IP et FLAGS | `index.html:1218`, `fresh()` | Suites d'instructions, vecteurs indépendants et tests de FLAGS du workflow CI | État logiciel présent. Les neuf flags nommés ne modélisent pas à eux seuls tous les bits réservés/indéfinis du registre FLAGS physique. |
| TR-02 | Adresse physique segment:offset sur 20 bits | `index.html:1240`, `physicalAddress()` | `tests/byte-offset-execution.cjs`, tests d'adressage et de déplacement | Calcul logiciel présent avec masque 20 bits. Pas de preuve des lignes d'adresse multiplexées ni des cycles de lecture/écriture physiques. |
| TR-03 | Lecture/écriture mémoire | `index.html:1241` et fonctions voisines `get()` / `set()` | Tests mémoire, segments, accès octet/mot, pile et exécution binaire | Mémoire sparse logicielle. Les accès sont des opérations immédiates de programme, pas des transactions de bus chronométrées. |
| TR-04 | Exécution pas à pas et comptage | `index.html:1574`, `tick()` | Tests simulateur et audit navigateur | `steps` est incrémenté une fois par instruction exécutée. Ce compteur n'est pas un compteur de T-states ou de cycles d'horloge. |
| TR-05 | Fetch/décodage du flux binaire | `index.html:1579–1620`, `executeBinary()` | `tests/byte-offset-execution.cjs`, `tests/dynamic-differential.cjs`, audit de chargement binaire | Le code lit une fenêtre mémoire depuis CS:IP, appelle le désassembleur puis exécute l'instruction décodée. C'est une boucle fetch/decode/execute logicielle. |
| TR-06 | File de prélecture 8086 de six octets | Aucun état de file identifié dans `fresh()` ; aucune file dynamique identifiée dans `executeBinary()` | `tests/question-oracle-certification.cjs` et `tests/learning-quality.cjs` contiennent des règles pédagogiques sur la file | La capacité de six octets apparaît dans les connaissances évaluées, mais le moteur CPU inspecté ne gère pas une file BIU avec occupation, pointeurs, remplissage, vidage et arbitrage EU/BIU. |
| TR-07 | Chevauchement EU/BIU et priorité des accès | Aucun ordonnanceur EU/BIU identifié dans le chemin d'exécution | Documents de cours et oracles de questions | Concept expliqué et évalué pédagogiquement ; aucun chevauchement temporel entre unités n'est simulé par le moteur observé. |
| TR-08 | Cycles de bus T1–T4 | Aucun état T1/T2/T3/T4 ni séquenceur de bus identifié | Aucun test de chronogramme matériel identifié | Absent du modèle d'exécution observé. |
| TR-09 | Wait states Tw, idle states Ti, entrée READY | Aucun état READY/Tw/Ti identifié | Documentation Intel de référence | Absent du modèle. Les délais ne peuvent pas être déduits du nombre d'instructions exécutées. |
| TR-10 | Modes minimum et maximum | Aucun état de mode MN/MX ni générateur de commandes 8288 identifié | Documentation Intel de référence | Absent du modèle. |
| TR-11 | HOLD/HLDA et RQ/GT0/RQ/GT1 | Aucun état de requête, d'accord ou de bus flottant identifié | Documentation Intel de référence | Arbitrage externe et transfert de propriété du bus absents du modèle. |
| TR-12 | Signal LOCK et atomicité bus | Le parseur conserve un attribut `lock`; la documentation de support du moteur précise que le verrouillage bus/atomicité multi-maître n'est pas simulé | Tests de préfixes LOCK et interactions répétées | Reconnaissance/validation logicielle d'un préfixe ne vaut pas assertion d'une broche LOCK ni exclusion d'un autre maître de bus. |
| TR-13 | WAIT/TEST et ESC/coprocesseur | Les mnémoniques et leur traitement logiciel sont présents dans l'inventaire ; aucun état d'entrée TEST ni modèle de coprocesseur n'a été identifié | Audit indépendant WAIT/ESC dans le workflow | Les formes logicielles testées ne démontrent pas la synchronisation par entrée TEST ni le protocole réel d'un coprocesseur. |
| TR-14 | Interruptions externes et INTA | État CPU sans ligne INTR/NMI ni séquence de deux cycles INTA identifiée | Tests INT/IRET et interruptions logicielles | Les interruptions logicielles testées ne prouvent pas la reconnaissance des interruptions matérielles ni le protocole INTA. |
| TR-15 | Broches, niveaux électriques, bus multiplexé, BHE/A0 | Aucun modèle de broches, de niveaux ou de transceiver identifié | Chapitre 4 du manuel Intel | Hors du modèle actuel ; aucune mesure électrique disponible. |
| TR-16 | Durées et timings par instruction | Aucun compteur d'horloge ou calcul de timing complet identifié | Tables de timing Intel utilisées comme référence documentaire dans le cours | Les timings documentaires ne sont pas produits ni validés par une simulation temporelle du processeur. |

## 3. Ce que le workflow CI #2167 prouve réellement

Le workflow associé au commit de la branche s'est terminé avec succès. Les trois jobs sont terminés avec la conclusion `success` :

1. `course-browser-audit` : audit navigateur desktop/mobile et vérifications de scénarios via le bouton Step.
2. `simulator-smoke-tests` : suites de tests du simulateur, tests de régression, vecteurs d'instructions, encodage/décodage, matrices ModR/M, FLAGS, préfixes, pile, interruptions logicielles et exécution binaire.
3. `Certification intégrale EX01–EX48` : validateurs et corrections pédagogiques des 48 exercices.

**Limite de portée :** aucun de ces jobs n'utilise un processeur Intel 8086 physique, une carte de test, un analyseur logique, un oscilloscope ou un relevé de broches. Le succès CI est donc une preuve P2, jamais P4.

## 4. Références Intel à rattacher aux futures exigences

Le *8086 Family User's Manual* (October 1979) est la référence primaire retenue. Les localisations suivantes sont des repères de lecture dans le manuel :

| Sujet | Repère Intel |
|---|---|
| EU, BIU, file de prélecture 8086 de six octets, prélecture par mots, vidage après transfert de contrôle | Chapitre 2, section CPU, pages imprimées 2-5 et suivantes |
| HOLD/HLDA et demande d'accès au bus | Chapitre 2, section multiprocessing ; chapitre 4, section minimum mode |
| LOCK en mode maximum, durée et interaction avec les demandes de bus | Chapitre 2, section Bus Lock |
| WAIT et entrée TEST ; ESC | Chapitre 2, sections WAIT and TEST / Escape |
| Cycles de bus T1–T4, états inactifs et wait states Tw | Chapitre 4, section Hardware Reference Information, pages imprimées 4-5 et suivantes |
| Modes minimum/maximum, signaux et RQ/GT | Chapitre 4, sections Minimum Mode / Maximum Mode |
| Chronogrammes, caractéristiques électriques et brochage | Chapitre 4 et appendices de fiches techniques |

Lien vers la copie consultée : [Intel 8086 Family User's Manual, October 1979 (PDF)](https://www.inf.pucrs.br/~calazans/undergrad/orgcomp_EC/mat_microproc/intel-8086_family_Users_Manual.pdf).

## 5. Priorités de l'audit à poursuivre

| Priorité | Travail | Critère de sortie |
|---|---|---|
| P0 | Transformer chaque exigence Intel en fiche atomique avec section/page/table/figure précise et comportement observable attendu | Référentiel de spécifications traçable, sans exigences vagues |
| P0 | Cartographier toutes les fonctions CPU et les branches d'exécution de `index.html` | Chaque comportement relié à une fonction et à des tests ciblés |
| P0 | Séparer les tests d'architecture logicielle des tests de timing, de bus et de broches | Aucun test logiciel présenté comme preuve physique |
| P1 | Définir une architecture de simulation temporelle EU/BIU, file, bus et séquenceur T-state | Spécification technique validée avant toute modification du moteur |
| P1 | Établir les chronogrammes de référence par type de transfert et conditions d'attente/arbitrage | Cas de test déterministes avec hypothèses explicites |
| P2 | Définir un protocole comparatif sur silicium, lorsqu'un matériel et une instrumentation seront disponibles | Mesures reproductibles, captures et tolérances documentées |

## 6. Verdict actualisé

- **Conformité fonctionnelle logicielle :** couverture importante, mais partielle et dépendante des formes testées.
- **Modèle EU/BIU et prélecture :** connaissances documentées et testées comme contenu pédagogique ; pas de simulation dynamique de la BIU identifiée dans le moteur CPU inspecté.
- **Modèle temporel et bus :** non implémenté dans le chemin d'exécution inspecté.
- **Modèle électrique et broches :** non implémenté.
- **Équivalence physique avec un Intel 8086 : NON ÉTABLIE.**

Aucun changement du moteur, aucune fusion et aucun déploiement ne sont inclus dans cette étape.


## Note de portée — réconciliation du 4 décembre 2026

Ce registre reste un instantané de l'audit initial. Les références de lignes et le commit de référence ci-dessus ne doivent pas être interprétés comme une cartographie ligne par ligne du `main` actuel. Depuis cet instantané, le dépôt a reçu des changements de simulateur, d'éditeur et de validation pédagogique. Le verdict de portée matérielle reste inchangé : ces changements et leurs tests CI sont des preuves logicielles P2 ; aucun test sur silicium P4 n'a été effectué.
