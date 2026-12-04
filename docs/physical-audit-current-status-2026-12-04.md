# État de l'audit matériel — 4 décembre 2026

## Verdict

<badge color="warning">Équivalence physique non établie</badge>

Le projet reste un laboratoire logiciel d'architecture 8086. Les tests de l'assembleur, du désassembleur, des instructions, des flags, de l'exécution binaire et des exercices ne démontrent pas le comportement électrique ni temporel d'un processeur physique.

## Éléments à distinguer

| Domaine | État documenté |
|---|---|
| Sémantique instruction / registres / flags | Couverture logicielle importante, limitée aux formes et cas testés |
| Encodage / décodage / ModR/M | Matrices et tests logiciels ; pas de preuve de fonctionnement électrique |
| EU / BIU / file de prélecture | Concepts pédagogiques présents ; modèle dynamique de file et d'ordonnancement non établi |
| Bus T1–T4 / Tw / READY | Pas de séquenceur temporel matériel établi |
| HOLD/HLDA, INTR/INTA, RQ/GT | Pas de protocole de broches et d'arbitrage externe établi |
| Signaux multiplexés AD, BHE, ALE, RD, WR, M/IO | Pas de modèle électrique des broches |
| Mesures sur silicium | Aucune ; aucun processeur ni instrumentation disponible dans le cadre de cet audit |

## Portée des preuves récentes

Les validations CI récentes, notamment les contrôles du simulateur, du navigateur et des exercices EX01–EX48, renforcent les preuves logicielles P2. Elles ne font pas passer une ligne de la matrice au statut de preuve matérielle P4.

Les matrices historiques restent conservées :
- `physical-conformity-matrix-8086.md`
- `physical-audit-traceability-8086.md`

Leurs numéros de lignes et commits de référence sont ceux de l'instantané initial et ne sont pas une cartographie du `main` actuel.

## Critères nécessaires avant toute revendication physique

1. Spécification détaillée, traçable au manuel Intel 8086.
2. Modèle explicite de BIU, prélecture, arbitrage et séquenceur temporel si l'objectif reste une simulation matérielle.
3. Tests temporels et chronogrammes reproductibles.
4. Protocole sur un vrai 8086 identifié, avec instrumentation et captures brutes, pour établir une comparaison sur silicium.

**Conclusion :** conformité logicielle partielle selon les tests documentés ; conformité temporelle et électrique non établie ; équivalence physique non établie. Aucun déploiement.
