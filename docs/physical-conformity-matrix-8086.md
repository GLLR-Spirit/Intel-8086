# Matrice de conformité matérielle — objectif Intel 8086 physique

**Date de l'audit initial :** 30 novembre 2026  
**Dépôt :** `GLLR-Spirit/Intel-8086`  
**Branche de référence historique :** `main` au commit `2ce8e77fbba4aecb951e613e873b90870542b361`  
**Commit de référence :** `2ce8e77fbba4aecb951e613e873b90870542b361`  
**Objectif déclaré :** conformité matérielle maximale, jusqu'aux signaux et chronogrammes physiques.  
**Accès à un processeur Intel 8086 physique :** aucun à la date de cet audit.

> **Verdict provisoire : NON ÉTABLI.** Le dépôt contient un simulateur pédagogique logiciel et un ensemble substantiel de tests architecturaux et d'encodage. Le code actuellement audité ne contient pas de modèle explicite de BIU/file de prélecture, de cycles de bus T1–T4/Tw, de signaux de broches, d'arbitrage matériel, ni de temporisation électrique. Sans processeur physique ni instrumentation, aucune équivalence physique ne peut être expérimentalement démontrée.

Ce document est une matrice de travail fondée sur l'inspection statique de `main`, des documents d'audit existants, du code de `index.html` et du workflow CI. Les statuts ne sont pas une certification.

## 1. Échelle de statut

| Statut | Signification |
|---|---|
| **LOGICIEL — PARTIEL** | Une abstraction ou une partie de la sémantique existe et dispose de tests ciblés ; le comportement matériel complet n'est pas démontré. |
| **ABSENT DU MODÈLE** | Aucun composant logiciel explicite correspondant n'a été identifié dans le code audité. |
| **DOCUMENTÉ — À RÉCONCILIER** | Des documents ou tableaux existent, mais leur couverture exacte et leur correspondance avec le silicium restent à établir. |
| **NON TESTÉ SUR SILICIUM** | Une comparaison avec un véritable Intel 8086 est nécessaire et n'a pas été réalisée. |
| **NON APPLICABLE AU SIMULATEUR ACTUEL** | Le point relève de caractéristiques électriques ou de la carte externe qui ne sont pas représentées par le modèle logiciel actuel. |

Une suite CI verte ne change jamais **NON TESTÉ SUR SILICIUM** en réussite matérielle.

## 2. État du dépôt inspecté

### 2.1 Structure et exécution

- L'application est principalement contenue dans un grand fichier `index.html` (environ 659 ko au commit audité), avec code JavaScript embarqué.
- Les répertoires `docs/`, `tests/` et `.github/workflows/` contiennent les registres d'audit, les tests et le workflow CI.
- Aucun `package.json` n'a été trouvé à la racine lors de la vérification.
- Le workflow `.github/workflows/ci.yml` exécute les tests Node.js et l'audit navigateur.
- Le dernier workflow sur le commit de référence `main` est le run [46330605634](https://github.com/GLLR-Spirit/Intel-8086/actions/runs/46330605634), terminé avec succès. Ce résultat valide uniquement les contrôles logiciels configurés.

### 2.2 Architecture réellement visible dans le code

L'état CPU créé par `fresh()` contient notamment :

- `reg` : registres généraux, registres de segment et IP ;
- `flags` : CF, ZF, SF, OF, PF, AF, TF, IF et DF ;
- `mem`, `io`, `stack`, `output`, `steps` et `instructionTrace`.

Aucun état explicite de file de prélecture de six octets, de BIU, de bus, de T-state, de signal électrique ou de coprocesseur n'a été identifié dans cet état CPU.

Le compteur `steps` compte les instructions exécutées ; l'interface l'affiche comme « Instructions exécutées ». Ce n'est pas un compteur de cycles d'horloge.

Le chemin binaire dynamique lit une fenêtre d'octets initialisés à partir de CS:IP, la transmet au désassembleur pour décoder une instruction, puis l'exécute. C'est un chemin de fetch/décodage logiciel, pas un cycle de bus matériel ni une prélecture BIU.

La fonction `physicalAddress` calcule une adresse physique par `(segment << 4) + offset`, avec repliement sur 20 bits. C'est une abstraction utile de l'espace d'adressage ; elle ne simule pas les broches d'adresse multiplexées ni les transferts physiques.

## 3. Matrice de conformité architecturale

| ID | Domaine | Exigence de référence 8086 | État constaté dans le dépôt | Statut | Preuve supplémentaire requise |
|---|---|---|---|---|---|
| A01 | Registres | AX/BX/CX/DX, registres d'index et de base, CS/DS/ES/SS, IP | Représentés dans l'état logiciel ; sous-registres 8 bits accessibles via les registres parents | LOGICIEL — PARTIEL | Vérifier toutes les transitions, états réservés et effets de chaque instruction contre la référence Intel |
| A02 | FLAGS | CF/PF/AF/ZF/SF/TF/IF/DF/OF et bits réservés | Neuf indicateurs nommés sont représentés ; les bits réservés/indéfinis ne constituent pas un modèle physique complet | LOGICIEL — PARTIEL | Matrice par instruction, conservation des bits non affectés, valeurs indéfinies et comportement observable |
| A03 | ALU | Résultats arithmétiques, logiques, retenues et débordements | Fonctions arithmétiques/logiques et nombreuses suites ciblées | LOGICIEL — PARTIEL | Oracle indépendant par forme, cas limites et comparaison physique lorsque possible |
| A04 | Adressage effectif | Huit formes EA 8086, déplacements, règles DS/SS | Analyseur d'adresses, sélection DS/SS et tests ciblés présents | LOGICIEL — PARTIEL | Exhaustivité sémantique, tous les contextes d'instruction et cas de frontière |
| A05 | Segmentation | Adresse physique 20 bits, repliement, segments et offsets 16 bits | Calcul logiciel segment:offset et repliement 20 bits | LOGICIEL — PARTIEL | Comparaison des accès réels, limites et interactions avec le bus externe |
| A06 | Mémoire | Lectures/écritures octet et mot, little-endian, alignement et accès impairs | Mémoire sparse logicielle et accès byte/word | LOGICIEL — PARTIEL | Vérifier toutes les formes de cycle, mots impairs, octets hauts/bas et signaux BHE/A0 |
| A07 | Pile | SS:SP, PUSH/POP, CALL/RET, cadres d'interruption | Pile et mémoire synchronisées dans le modèle, tests de frontières et cas PUSH SP | LOGICIEL — PARTIEL | Vérifier les cycles réels d'accès pile, ordre des transferts et cas de débordement |
| A08 | Transferts de contrôle | JMP/CALL/RET near/far, cibles et IP/CS | Nombreuses formes simulées ; le chemin source multi-segment reste limité selon l'audit de couverture | LOGICIEL — PARTIEL | Vérifier toutes les formes et transferts réels, y compris chargement/fetch depuis segments de code arbitraires |
| A09 | Jeu d'instructions | Toutes les instructions et formes exactes du 8086 original | Inventaire documentaire de 93 entrées canoniques ; registre des formes et couverture encore incomplets | DOCUMENTÉ — À RÉCONCILIER | Décomposer chaque opcode, extension, forme d'opérande, restriction et état invalide |
| A10 | ModR/M | Tous les champs mod/reg/rm, groupes et restrictions par opcode | Matrices et balayages structurels présents ; 17 152 combinaisons ModR/M citées dans les audits | LOGICIEL — PARTIEL | Distinguer validité structurelle, sémantique, encodage, décodage et exécution pour chaque forme |
| A11 | Préfixes | Préfixes de segment, LOCK, REP/REPE/REPNE et interactions | Sous-ensemble de préfixes analysé et testé ; politique de rejet de certaines séquences | LOGICIEL — PARTIEL | Matrice complète des combinaisons légales/illégales et comportement matériel exact |
| A12 | Interruptions logicielles | INT n, IVT, empilement FLAGS/CS/IP, IRET | INT/IRET et IVT mémoire pris en charge dans des scénarios ciblés | LOGICIEL — PARTIEL | Comparaison de l'état exact et de l'ordre des cycles sur processeur |
| A13 | Interruptions matérielles | INTR, INTA, NMI, priorité, échantillonnage et événements asynchrones | Les interruptions matérielles et leur arbitrage sont explicitement hors modèle | ABSENT DU MODÈLE | Modèle de contrôleur externe et campagne matérielle d'acquittement |
| A14 | Entrées/sorties | Cycles I/O, espace de ports et signaux associés | Carte de ports logicielle ; aucun périphérique électrique | LOGICIEL — PARTIEL | Cycle I/O physique, décodage externe, READY et comportement de périphériques |
| A15 | WAIT / TEST | Échantillonnage de l'entrée TEST et attente jusqu'à condition satisfaite | WAIT est traité comme opération sans effet dans le modèle ; TEST matériel absent | ABSENT DU MODÈLE | Modèle d'entrée TEST, échantillonnage et chronologie réelle |
| A16 | ESC / 8087 | Transfert et synchronisation avec coprocesseur 8087 | ESC/WAIT ne simulent pas le coprocesseur ni les transferts externes | ABSENT DU MODÈLE | Modèle de protocole coprocesseur et tests avec matériel compatible |
| A17 | HLT / reprise | Arrêt du CPU et reprise selon événements reconnus | HLT arrête le moteur pédagogique ; reprise par événements matériels non modélisée | LOGICIEL — PARTIEL | Mesurer et vérifier l'état d'arrêt et les conditions de reprise réelles |
| A18 | RESET | État et séquence de remise à zéro du composant | Réinitialisation logicielle de l'état CPU ; séquence électrique RESET non représentée | LOGICIEL — PARTIEL | Séquence de reset physique, états de broches et adresse de départ observée |

## 4. Matrice BIU, EU et prélecture

| ID | Domaine | Exigence matérielle | État constaté | Statut | Preuve supplémentaire requise |
|---|---|---|---|---|---|
| B01 | EU | Exécution, registres, ALU et contrôle des instructions | Représentation fonctionnelle par interpréteur logiciel | LOGICIEL — PARTIEL | Modèle de micro-états ou preuve de comportement observable équivalent |
| B02 | BIU | Génération d'adresses et gestion des accès mémoire/I/O | Calcul d'adresses et mémoire logicielle ; BIU distincte absente | ABSENT DU MODÈLE | Implémenter une BIU explicite avec requêtes et réponses de bus |
| B03 | Queue | File d'instruction 8086 de six octets | Aucune file BIU de six octets identifiée | ABSENT DU MODÈLE | File de six octets, pointeurs, occupation et règles d'alimentation |
| B04 | Prélecture | Transferts de prélecture, normalement par mots, et cas d'adresse impaire | Le décodeur logiciel lit une fenêtre de mémoire ; pas de séquence de prélecture physique | ABSENT DU MODÈLE | Traces de prélecture et comparaison des états de queue |
| B05 | Vidage de queue | Branches, appels, interruptions et changements de flot | IP/CS modifiés dans le moteur ; invalidation de queue matérielle non modélisée | ABSENT DU MODÈLE | Vérifier le vidage, redémarrage de prélecture et frontières exactes |
| B06 | Chevauchement | Chevauchement BIU/EU et périodes d'inactivité | Exécution séquentielle au niveau instruction ; pas de chevauchement temporel | ABSENT DU MODÈLE | Ordonnanceur à événements/cycles et traces de référence |
| B07 | Queue status | QS0/QS1 et états observables de la queue en mode maximum | Non représentés dans l'état CPU | ABSENT DU MODÈLE | Modèle des états de queue et validation des transitions de broches |

## 5. Matrice des cycles de bus et du minutage

| ID | Domaine | Exigence matérielle | État constaté | Statut | Preuve supplémentaire requise |
|---|---|---|---|---|---|
| C01 | T-states | Cycles de bus T1, T2, T3, T4 | Aucun compteur ou état T-state identifié | ABSENT DU MODÈLE | Générateur de cycles avec transitions et traces |
| C02 | Wait states | Insertion de Tw selon READY | READY et Tw non modélisés | ABSENT DU MODÈLE | Modèle d'échantillonnage READY et insertion exacte des attentes |
| C03 | Idle states | Périodes Ti entre cycles BIU | Non représentées | ABSENT DU MODÈLE | Horloge et ordonnanceur BIU/EU |
| C04 | Read/write | Séquences de lecture et d'écriture mémoire | Lecture/écriture directe dans une structure mémoire | LOGICIEL — PARTIEL | Chronogrammes de lecture/écriture, données et commandes par cycle |
| C05 | Fetch | Cycle de lecture d'instruction | Décodage d'octets depuis la mémoire logicielle | LOGICIEL — PARTIEL | Cycle de bus fetch, adresse, statut et données mesurés |
| C06 | I/O bus | Cycle de lecture/écriture port | Accès à une carte de ports logicielle | LOGICIEL — PARTIEL | Cycles I/O physiques et signaux de sélection |
| C07 | Timing instruction | Durées par forme, EA et conditions de bus | Quelques références théoriques de cycles dans la documentation ; aucune simulation du temps réel | DOCUMENTÉ — À RÉCONCILIER | Vérifier les tables Intel et modéliser les variations de bus, alignement et prélecture |
| C08 | Mot impair | Surcoût d'accès mémoire 16 bits non aligné | Non établi comme modèle de cycles | ABSENT DU MODÈLE | Chronogrammes et comptage comparatif adresse paire/impaire |
| C09 | Fréquence | Relation entre CLK, T-state et durée réelle | Aucun modèle d'horloge identifié | ABSENT DU MODÈLE | Horloge paramétrée et comparaison de fréquence/mesures |
| C10 | Chronométrage | Temps de bout en bout incluant BIU, bus, attentes et événements externes | `steps` compte les instructions, pas les cycles | ABSENT DU MODÈLE | Trace horodatée complète et comparaison instrumentée |

## 6. Matrice des signaux et des modes matériels

Le 8086 distingue le **minimum mode** et le **maximum mode**. Les signaux multiplexés et les fonctions des broches dépendent du mode.

| ID | Groupe de signaux / fonction | État du projet | Statut | Preuve supplémentaire requise |
|---|---|---|---|---|
| D01 | CLK, RESET, READY, TEST | Pas de broches ni d'échantillonnage électrique | ABSENT DU MODÈLE | Chronogrammes d'entrée et de sortie |
| D02 | AD0–AD15 multiplexés adresse/données | Adresse et données séparées dans la mémoire logicielle | ABSENT DU MODÈLE | Modèle de bus multiplexé et phases de conduite |
| D03 | A16/S3–A19/S6 et BHE/S7 | Pas de bus d'adresse/statut ni d'octet haut | ABSENT DU MODÈLE | Transitions d'adresse/statut et sélection des banques mémoire |
| D04 | RD, WR, M/IO | Pas de signaux de commande de cycle | ABSENT DU MODÈLE | Chronogrammes de lecture/écriture mémoire et I/O |
| D05 | ALE, DEN, DT/R | Pas de latch externe ni de transceiver | ABSENT DU MODÈLE | Modèle d'interface et validation des fenêtres d'activation |
| D06 | Minimum mode : HOLD/HLDA | DMA et cession de bus absents | ABSENT DU MODÈLE | Requêtes HOLD, réponse HLDA, relâchement et reprise |
| D07 | Minimum mode : INTA | Acquittement d'interruption matérielle absent | ABSENT DU MODÈLE | Séquence INTA et fourniture du vecteur |
| D08 | Maximum mode : S0/S1/S2 | États de statut de bus absents | ABSENT DU MODÈLE | Décodage de statuts et comparaison des cycles |
| D09 | Maximum mode : 8288 | Contrôleur de bus externe absent | ABSENT DU MODÈLE | Modèle 8288 ou environnement de validation équivalent |
| D10 | Maximum mode : LOCK | Préfixe reconnu sur un sous-ensemble ; signal physique absent | LOGICIEL — PARTIEL | Activation/désactivation du signal et arbitrage d'un autre maître |
| D11 | Maximum mode : RQ/GT0/RQ/GT1 | Requête/grant multiprocesseur absente | ABSENT DU MODÈLE | Handshake demande, grant et release |
| D12 | Maximum mode : QS0/QS1 | États de queue absents | ABSENT DU MODÈLE | Séquences de statuts observées |
| D13 | INTR/NMI | Vecteurs logiciels distincts des interruptions matérielles | ABSENT DU MODÈLE | Requête, échantillonnage, priorité et entrée en interruption |
| D14 | Tri-state / bus flottant | Pas de notion de haute impédance | ABSENT DU MODÈLE | États électriques et cession de lignes |

## 7. Matrice électrique et physique

| ID | Domaine | État actuel | Statut | Preuve nécessaire |
|---|---|---|---|---|
| E01 | Niveaux logiques et seuils électriques | Non modélisés | NON APPLICABLE AU SIMULATEUR ACTUEL | Fiche électrique du composant et mesures |
| E02 | Délais de propagation et setup/hold | Non modélisés | NON APPLICABLE AU SIMULATEUR ACTUEL | Oscilloscope/analyseur logique et protocole calibré |
| E03 | Capacité de charge et intégrité du signal | Non modélisées | NON APPLICABLE AU SIMULATEUR ACTUEL | Carte de test, charge documentée et mesures |
| E04 | Horloge réelle et tolérances | Non modélisées | NON APPLICABLE AU SIMULATEUR ACTUEL | Source d'horloge mesurée et incertitude consignée |
| E05 | Température, alimentation et révision du composant | Non représentées | NON APPLICABLE AU SIMULATEUR ACTUEL | Identification du composant et conditions de fonctionnement |
| E06 | Brochage, package et révision/stepping | Non représentés | NON APPLICABLE AU SIMULATEUR ACTUEL | Référence exacte du silicium et documentation correspondante |

## 8. État des preuves déjà présentes

| Preuve | Présence dans le dépôt | Portée réelle |
|---|---|---|
| Inventaire 93 entrées canoniques | Oui, `docs/instruction-inventory-8086.md` | Inventaire de travail, exhaustivité encore à confirmer |
| Matrice de couverture des instructions | Oui, `docs/coverage-audit-8086.md` | Couverture logicielle, pas preuve électrique |
| Registre de formes | Oui, `docs/form-coverage-register-8086.md` | Matrices par formes, réconciliation incomplète |
| Audit ModR/M | Oui, `docs/audit-matrice-modrm-8086.md` | Couverture structurelle et familles ciblées |
| Tests indépendants d'instructions | Oui, répertoire `tests/` | Vecteurs ciblés, limites par famille |
| Comparaison GNU as | Oui, tests ciblés | Contrôle d'encodage/désassemblage, pas oracle du silicium |
| Différentiel source/binaire | Oui | Contrôle logiciel ; certaines primitives peuvent être partagées |
| Balayage 256 opcodes et ModR/M | Oui | Robustesse structurelle, ne prouve pas la sémantique de tous les opcodes |
| Tests BIU / bus T-states | Aucun test dédié identifié | Pas de preuve de cycle bus |
| Tests des signaux minimum/maximum | Aucun test dédié identifié | Pas de preuve de protocole de broches |
| Tests électriques sur 8086 physique | Aucun | NON TESTÉ SUR SILICIUM |
| Revue humaine EX39 | En attente dans `docs/EX39-HUMAN-AND-8086-HARDWARE-REVIEW.md` | Évaluation pédagogique distincte, ne certifie pas le matériel |

## 9. Écarts bloquants classés par priorité

### P0 — Bloquants pour toute revendication d'équivalence physique

1. Aucun processeur Intel 8086 physique disponible pour les mesures.
2. Aucun modèle BIU et aucune file de prélecture de six octets.
3. Aucun moteur de cycles T1–T4, Tw et Ti.
4. Aucun modèle des bus multiplexés AD0–AD15, A16–A19, BHE et des signaux de commande.
5. Aucun modèle minimum mode / maximum mode et de leurs protocoles.
6. Aucun modèle d'arbitrage HOLD/HLDA ou RQ/GT, ni de l'acquittement INTR/INTA/NMI.
7. Aucun modèle électrique : niveaux, délais, tri-state et contraintes temporelles.
8. WAIT/TEST et ESC/8087 ne reproduisent pas les interactions matérielles.

### P1 — Bloquants pour une conformité architecturale exhaustive

1. Terminer l'inventaire exact des opcodes et formes du 8086 original.
2. Terminer la matrice sémantique par forme, extension ModR/M et préfixe.
3. Documenter les bits FLAGS réservés/indéfinis et les comportements dépendants du composant.
4. Terminer les cas limites mémoire, segments, transferts far et événements asynchrones.
5. Séparer strictement les preuves de validité, d'assemblage, de désassemblage et d'exécution.

### P2 — Traçabilité et reproductibilité

1. Chaque exigence doit citer le document Intel, le chapitre/table/figure et sa révision.
2. Chaque test doit avoir un identifiant stable, des entrées, un état initial et un résultat attendu.
3. Chaque preuve doit être classée : documentation, test logiciel, comparaison indépendante ou mesure physique.
4. Les écarts et comportements non spécifiés doivent rester visibles, jamais convertis artificiellement en PASS.

## 10. Plan de travail recommandé

| Phase | Travail | Livrable | Condition de sortie |
|---|---|---|---|
| P0 | Geler l'inventaire des exigences et les références Intel | Registre de traçabilité | Chaque exigence a une source primaire et un statut |
| P1 | Audit statique exhaustif du moteur actuel | Rapport code ↔ exigences | Chaque domaine est classé présent, partiel ou absent |
| P2 | Modèle temporel EU/BIU | Spécification de la queue, prélecture et ordonnancement | Règles et hypothèses documentées avant implémentation |
| P3 | Modèle de bus | Machine d'états T1–T4/Tw/Ti, lecture, écriture, I/O | Traces de cycles reproductibles |
| P4 | Modes et signaux | Minimum/maximum mode, HOLD/HLDA, RQ/GT, LOCK, QS | Tests de transitions et d'interactions |
| P5 | Interruptions et coprocesseur | INTR/NMI/INTA, TEST/WAIT, ESC/8087 | Scénarios matériels spécifiés et testables |
| P6 | Validation indépendante logicielle | Oracle séparé et suites différentielles | Pas de dépendance circulaire entre moteur et oracle |
| P7 | Validation sur silicium | Dossier de mesures et traces brutes | Matériel réel identifié, instrumentation calibrée, écarts expliqués |
| P8 | Revue indépendante | Rapport de conformité | Conclusions limitées aux cas effectivement démontrés |

## 11. Références primaires à figer

1. Intel, *The 8086 Family User's Manual*, octobre 1979, notamment les chapitres sur l'architecture EU/BIU, le jeu d'instructions et les informations matérielles/bus :  
   - https://bitsavers.trailing-edge.com/components/intel/8086/9800722-03_The_8086_Family_Users_Manual_Oct79.pdf
   - https://www.inf.pucrs.br/~calazans/undergrad/orgcomp_EC/mat_microproc/intel-8086_family_Users_Manual.pdf
2. Fiches techniques Intel 8086 correspondant exactement à la révision de silicium qui sera testée. Les limites électriques et temporelles ne doivent pas être extrapolées d'une autre famille ou d'un 8088.
3. Documentation du contrôleur de bus 8288 et des composants externes effectivement utilisés pour les essais en maximum mode.
4. Documentation de l'environnement mémoire, d'horloge et des périphériques de la carte de test.

Les documents secondaires et émulateurs peuvent aider à générer des hypothèses et des tests croisés ; ils ne remplacent pas la documentation Intel primaire ni les observations physiques.

## 12. Règles de conclusion

- **Tests logiciels réussis** signifie uniquement que les cas logiciels listés ont réussi.
- **Conformité architecturale partielle** signifie que les domaines explicitement couverts correspondent aux références retenues, avec limites documentées.
- **Conformité temporelle partielle** exige un modèle de cycles documenté et vérifié ; elle ne signifie pas conformité électrique.
- **Conformité physique testée** exige des mesures sur un vrai Intel 8086 identifié et des traces brutes reproductibles.
- **Équivalence matérielle complète** ne doit pas être revendiquée sur la seule base d'une campagne finie ou de tests d'émulateurs. Toute conclusion doit décrire précisément le périmètre effectivement observé.

## 13. Verdict de l'audit initial

**État : NON ÉTABLI — aucun test physique possible dans les conditions actuelles.**

Le dépôt présente une base logicielle pédagogique importante : interpréteur, exécution binaire, assembleur/désassembleur partiels, inventaires, tests ciblés et workflow CI. Il ne présente pas encore une architecture de simulation matérielle temporelle et électrique.

La prochaine étape technique raisonnable est de compléter le registre de traçabilité Intel et l'audit code ↔ exigences avant toute réécriture du moteur. Les travaux doivent rester sur une branche dédiée et ne doivent pas être fusionnés ni déployés sans autorisation distincte.

---

## Annexe A — fichiers du dépôt examinés

- `README.md`
- `index.html`
- `.github/workflows/ci.yml`
- `docs/coverage-audit-8086.md`
- `docs/instruction-inventory-8086.md`
- `docs/form-coverage-register-8086.md`
- `docs/audit-reference-8086.md`
- `docs/audit-complet-initial-2026-11-27.md`
- `docs/audit-matrice-modrm-8086.md`
- `docs/audit-groupes-opcodes-8086.md`
- `docs/audit-chargement-binaire-8086.md`
- `docs/registre-validation-dynamique-8086.md`
- `docs/operand-encoding-8086.md`
- `docs/EX39-HUMAN-AND-8086-HARDWARE-REVIEW.md`
- Le répertoire `tests/` et ses suites référencées dans le workflow CI.

**Limite de cette passe :** l'inspection est statique et documentaire. Les tests n'ont pas été relancés localement pendant la rédaction de cette matrice ; le statut CI cité correspond au run GitHub Actions du commit de référence.


## 14. Traçabilité détaillée et vérification CI

Le registre complémentaire [`physical-audit-traceability-8086.md`](./physical-audit-traceability-8086.md) relie les exigences matérielles aux fonctions observées de `index.html`, aux suites de tests et aux preuves manquantes. Il précise notamment la distinction entre les oracles pédagogiques sur la BIU et une véritable file de prélecture simulée.

Le workflow PR #15, run [#2167](https://github.com/GLLR-Spirit/Intel-8086/actions/runs/46331062255), s'est terminé avec succès sur le commit initial de la matrice. Les trois jobs ont réussi. Cette exécution constitue une preuve de validation logicielle uniquement ; elle ne constitue pas une mesure sur silicium.

**Limite de version :** le registre de traçabilité a été ajouté après ce run CI. Un nouveau run CI sur le commit contenant les deux documents devra confirmer les contrôles documentaires et la cohérence du dépôt.
