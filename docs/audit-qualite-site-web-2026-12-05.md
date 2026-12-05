# Audit qualité du site web — 5 décembre 2026

## Périmètre

Audit du site statique Intel 8086 Lab, à partir de la branche `improve/website-quality-2026-12-05`. Le dépôt reste une application HTML/CSS/JavaScript autonome ; cet audit ne modifie pas le périmètre fonctionnel du processeur.

## Anomalies détectées et corrigées

| Domaine | Constat initial | Correction |
|---|---|---|
| Thème CSS | Quatre propriétés utilisées sans définition : `--p3`, `--text`, `--panel`, `--soft` | Définition de tokens cohérents avec la palette existante |
| Sémantique HTML | 61 boutons sans type explicite | Ajout de `type=button`, y compris dans les fragments HTML générés par JavaScript |
| Accessibilité clavier | La règle `outline: 0` de l'éditeur masquait l'indicateur de focus global | Ajout d'un indicateur `:focus-visible` spécifique à l'éditeur |
| Référencement / partage | Description générale et absence de métadonnées Open Graph/Twitter | Description enrichie et métadonnées de partage social |
| Prévention des régressions | Les contrôles précédents n'étaient pas tous protégés par le test structurel | Assertions CI sur les tokens CSS, les types de boutons, les métadonnées et le focus de l'éditeur |

## Corrections complémentaires de l'interface

- Ajout d'une favicon SVG autonome intégrée au document : aucun fichier externe ni requête supplémentaire n'est nécessaire pour l'icône.
- Renforcement du contraste des numéros de ligne de l'éditeur : le contraste mesuré passe de 3,75:1 à 5,86:1 sur leur fond réel, au-dessus du seuil WCAG AA de 4,5:1 pour du texte courant.
- Ajout d'un test de non-régression calculant le contraste des numéros de ligne à partir des couleurs CSS réellement déclarées.
- Mesure statique reproductible du fichier actuel : `index.html` = 722 103 octets, dont 666 855 octets de JavaScript inline (un seul bloc, environ 92 % du fichier) et 22 072 octets de CSS. Le script se trouve en fin de document. Un diagnostic Playwright sous profil mobile ralenti est maintenant ajouté pour recueillir Navigation Timing, LCP, CLS, tâches longues et transferts. Un audit axe-core des six vues principales est également ajouté. Ces diagnostics produisent des artefacts sans imposer encore de seuils bloquants ; les résultats doivent être examinés et confrontés à des essais terrain. Aucune séparation de bundles n'est appliquée avant les mesures comparatives et les tests de fonctionnement hors ligne.
- L'absence d'URL canonique et d'image Open Graph est maintenue comme point à traiter après confirmation de l'URL publique définitive ; aucune URL d'hébergement n'est inventée.

## Contrôles exécutés

Les contrôles suivants ont réussi sur le commit `4f6a1bb7ad3b9bcfa76a3258fe66c2a8657e9b9d`, workflow GitHub Actions **47520695137** :

- `simulator-smoke-tests` : réussite.
- `course-browser-audit` : réussite sous Chromium, Firefox et WebKit.
- `Certification intégrale EX01–EX48` : réussite.
- Auto-tests intégrés dans chaque moteur : 378/378, sans échec.
- Noms accessibles des contrôles, ordre clavier naturel et navigation clavier.
- Contrôle responsive des vues principales à 320, 390, 768 et 1280 px.
- Ergonomie de l'éditeur : numéros de ligne, métriques, sauvegarde locale, indentation, raccourcis clavier et exécution.
- Outils : validation des entrées, calcul d'adresse 20 bits, table ASCII et résistance à l'injection HTML.
- Sauvegarde/restauration JSON, stockage local indisponible et espace projets.
- Démonstrations interactives du cours et parcours des 36 chapitres.
- Exercices : filtres, corrections et contrats de méthode.

**Résultat CI : 3 jobs sur 3 réussis.** Ces résultats attestent les scénarios effectivement testés ; ils ne constituent pas une certification exhaustive de toutes les configurations de navigateur ou de tous les usages.

## Compatibilité multi-moteur

Le workflow navigateur exécute le même audit Playwright sous Chromium, Firefox et WebKit. La matrice a réussi dans le workflow **47520695137** : les trois exécutions ont terminé sans échec, avec 378/378 auto-tests intégrés réussis par moteur. Les scénarios couvrent notamment navigation clavier, cours, exercices, démonstrations, éditeur, outils, sauvegardes, restauration et projets. Cette couverture automatise une vérification multi-moteur, mais ne remplace pas un essai manuel sur Safari macOS/iOS ni sur des appareils réels.

## Premiers résultats des diagnostics (workflow 47522695514)

L'artefact de performance a été récupéré et lu :
- Profil simulé : 390×844, CPU 4×, latence 150 ms, débit descendant 200 KiB/s.
- Réponse initiale : 153 ms ; `DOMContentLoaded` : 3 831 ms ; `load` : 3 833 ms.
- LCP observé : 340 ms ; CLS observé : 0 ; plus longue tâche observée : 93 ms.
- Document transféré : 722 403 octets, dont 722 103 octets de corps.
- Aucune erreur JavaScript non interceptée.

Ces chiffres proviennent d'une exécution CI unique et ne représentent pas des mesures terrain. Le LCP est observé tôt alors que `DOMContentLoaded` est tardif ; il faut examiner la séquence d'initialisation et répéter les mesures avant de conclure à un goulot précis.

L'audit axe-core initial avait trouvé 8 violations agrégées, affectant 14 nœuds. Les corrections ont été appliquées (régions nommées, hiérarchie de titres, table ASCII accessible au clavier), puis vérifiées dans le workflow **47524022355** : **0 violation et 0 nœud affecté** dans les six vues. axe-core signale toutefois un contrôle `color-contrast` incomplet dans chacune des vues ; les éléments nécessitent une revue manuelle, ce résultat n'est pas un succès de contraste.

La seconde mesure de performance sur le même profil a donné : réponse initiale 152 ms, `DOMContentLoaded` 3 901 ms, `load` 3 902 ms, LCP 360 ms, CLS 0, tâche longue maximale 138 ms et durée maximale observée pour les événements appartenant à l'interaction simulée : 48 ms. Aucun fichier ressource externe n'a été transféré (le document est autonome). Ces chiffres varient d'une exécution CI à l'autre et ne sont pas des mesures terrain.

Le diagnostic est encore renforcé pour recueillir les durées CDP `ScriptDuration`, `TaskDuration`, `LayoutDuration` et `RecalcStyleDuration`. Ces mesures aideront à déterminer si l'initialisation JavaScript explique une part significative du délai de `DOMContentLoaded`, avant toute modification de l'architecture du script.

## Vérifications restant à approfondir

| Domaine | Travail restant |
|---|---|
| Compatibilité navigateurs | Audit automatisé Chromium, Firefox et WebKit réussi ; reste à effectuer une vérification manuelle sur Safari macOS/iOS et appareils réels |
| CI / dépendances | Les actions GitHub ont été mises à jour vers `actions/checkout@v7.0.1`, `actions/setup-node@v7.2.0` et `actions/upload-artifact@v7.0.2`, dont les manifestes déclarent Node.js 24. La CI du commit `44b09d7ccdee4bb14c859bad6af297e8451da64b` a réussi en 3/3 jobs. Le workflow `47524022355` a également réussi en 3/3 jobs, y compris les correctifs d'accessibilité et les audits des trois moteurs. Les avertissements Node.js 20, `punycode` et `url.parse` observés dans les anciens journaux ne réapparaissent plus ; seul subsiste un message informatif de configuration Git sur le nom de branche par défaut. |
| Références externes | Le PDF PUCRS est reconnu comme document PDF de 208 pages ; l'outil de consultation n'a pas pu vérifier les deux autres PDF externes. Les trois liens GitHub de documentation existent bien sur `main` ; la disponibilité des PDF reste à confirmer par un test HTTP indépendant |
| Accessibilité automatisée | Un diagnostic axe-core est ajouté sur les six vues principales (cours, éditeur, références, exercices, projets, outils), avec règles WCAG 2.0/2.1 A/AA et bonnes pratiques. L'artefact `artifacts/accessibility-axe-audit.json` recense les violations, éléments concernés et contrôles incomplets. Cette première passe est diagnostique ; les résultats doivent être triés et corrigés avant de définir des seuils bloquants. |
| Lecteurs d'écran | Effectuer une revue manuelle avec lecteurs d'écran et navigation vocale ; axe-core ne remplace pas cette vérification |
| Contraste | Mesurer systématiquement les contrastes de tous les états et composants générés, selon WCAG |
| Performance | Un diagnostic Playwright est ajouté dans `tests/performance-baseline.cjs` : viewport 390×844, CPU ralenti 4×, latence 150 ms et débit descendant 200 KiB/s. Il relève Navigation Timing, LCP, CLS, tâches longues, durée des événements utilisateur après une interaction réelle, nombre de ressources et octets transférés ; l'artefact `artifacts/performance-baseline.json` sera joint à la CI. Ce premier passage est diagnostique, sans seuil de réussite Core Web Vitals, car une seule mesure CI ne représente pas les utilisateurs réels. INP réel et données terrain restent à collecter. |
| Référencement | Vérifier l'URL canonique réellement publiée, l'indexabilité et les aperçus sociaux sur la version hébergée |
| Liens externes | Vérifier périodiquement la disponibilité des manuels et références externes |
| Stockage local | Compléter les tests de quota, navigation privée et récupération après interruption sur plusieurs moteurs |

## État de livraison

- Branche : `improve/website-quality-2026-12-05`
- PR : [#47 — Improve website quality, accessibility and metadata](https://github.com/GLLR-Spirit/Intel-8086/pull/47)
- PR maintenue en brouillon pendant la poursuite de l'audit.
- `main` n'a pas été modifiée directement.
- Aucun déploiement n'a été lancé.
- Le diagnostic de performance sous profil mobile ralenti et l'audit axe-core des six vues sont ajoutés ; leurs premières exécutions CI et artefacts sont à confirmer.
- Mise à niveau des actions CI vers Node.js 24 : commits `fa82aa47549e694e0d129f30e64c03595188e5a8` et `44b09d7ccdee4bb14c859bad6af297e8451da64b`, validés par le workflow **47521868182** (3/3 jobs réussis).


## Résultats consolidés du workflow 47524493646

Le commit contrôlé est `78b11529c09d46c6d6b96ac72d80ff5352d236b2`. Les trois jobs du workflow **47524493646** ont terminé avec succès : simulateur, audit navigateur et certification EX01–EX48. L'artefact navigateur a été généré (13 053 348 octets, conservation jusqu'au 5 mars 2027).

### Performance — profil mobile synthétique

Mesure unique sous Chromium, viewport 390×844, CPU 4× ralenti, latence 150 ms et débit descendant 200 KiB/s :

| Mesure | Résultat |
|---|---:|
| Réponse initiale | 153 ms |
| DOMContentLoaded | 3 866 ms |
| Événement load | 3 868 ms |
| LCP | 336 ms (élément H2) |
| CLS | 0 |
| Plus longue tâche | 113 ms |
| Événement de clic mesuré | 32 ms |
| JavaScript CDP cumulé | 73 ms |
| Tâches CDP cumulées | 451 ms |
| Layout CDP cumulé | 61 ms |
| Recalcul de style CDP | 17 ms |
| Document transféré | 722 577 octets |
| Ressources externes | 0 |

Le délai de DOMContentLoaded est cohérent avec le transfert d'un document de 722 Ko sous le débit artificiel de 200 KiB/s. LCP et CLS sont bons dans cette exécution synthétique ; ces valeurs ne sont ni des Core Web Vitals terrain, ni une garantie pour tous les appareils. Le temps de script mesuré par CDP (73 ms) ne justifie pas à lui seul un découpage du JavaScript inline.

La prochaine mesure ajoute une estimation locale des tailles gzip et Brotli. Ces estimations servent à comparer la compressibilité du document ; elles ne prouvent pas que l'hébergeur applique réellement ces compressions. Il faudra vérifier les en-têtes HTTP de la version publiée avant d'attribuer un gain à la compression.

### Accessibilité automatisée

Sur les six vues (cours, éditeur, références, exercices, projets, outils), axe-core rapporte **0 violation, 0 nœud affecté et aucune erreur JavaScript**. Les contrôles classés « incomplete » sont maintenant détaillés dans la sortie de CI avec leurs sélecteurs, afin de cibler les vérifications manuelles, notamment le contraste. Ce résultat automatique n'est pas une certification WCAG et ne remplace pas les lecteurs d'écran.

## Validation consolidée après correction du diagnostic axe-core

Le workflow **47559254332** a terminé avec succès sur le commit `5f0c3fbaf1a29828e866756fb9ae3e44d23ca170` : **3 jobs sur 3 réussis**.

- Simulateur : réussite.
- Certification automatisée EX01–EX48 : 48/48.
- Audit navigateur : Chromium, Firefox et WebKit réussis ; 378/378 auto-tests intégrés par moteur.
- Les contrôles Playwright incluent les vues, les parcours clavier, les exercices, l'éditeur, les outils, les projets et les sauvegardes/restaurations.
- Audit axe-core des six vues : **0 violation, 0 nœud affecté, aucune erreur JavaScript**.

Les résultats axe-core contiennent néanmoins des vérifications « incomplete », notamment `color-contrast`, dont les éléments doivent être examinés manuellement. « 0 violation » signifie qu'aucune violation automatique certaine n'a été remontée par cette passe ; ce n'est pas une preuve de conformité WCAG complète.

### Mesure de performance du workflow 47559254332

Profil synthétique Chromium : viewport 390×844, CPU 4× ralenti, latence 150 ms, débit descendant 200 KiB/s.

| Mesure | Résultat |
|---|---:|
| Réponse initiale | 153 ms |
| DOMContentLoaded | 3 853 ms |
| Document transféré | 722 577 octets |
| Corps du document décodé | 722 277 octets |
| LCP | 328 ms |
| CLS | 0 |
| Plus longue tâche | 111 ms |
| Événement d'interaction le plus long observé | 40 ms (pointerdown) |
| JavaScript CDP cumulé | 71 ms |
| Tâches CDP cumulées | 451 ms |
| Layout CDP cumulé | 69 ms |
| Recalcul de style CDP | 13 ms |
| Estimation gzip hors ligne | 197 122 octets |
| Estimation Brotli hors ligne | 157 444 octets |
| Ressources externes | 0 |

Les tailles gzip/Brotli sont calculées localement à partir du document ; elles ne représentent pas les octets réellement servis par l'hébergement. Les mesures de timing sont une exécution synthétique unique, pas des Core Web Vitals terrain. L'événement pointerdown observé n'est pas une mesure INP réelle.

### État à la date de cette validation

Le correctif du script d'accessibilité est vérifié par une exécution CI verte. Les résultats de performance et d'accessibilité sont consignés, mais la revue manuelle des contrôles incomplets, le contraste global, les lecteurs d'écran, Safari sur appareils réels et la vérification HTTP de la compression sur l'URL publique restent à effectuer.

## Vérification de publication et des métadonnées — commit 74982a2

Le workflow **47559844109**, déclenché sur le commit `74982a220fad8ebde0e60dced4deac46954001df`, a terminé avec succès : **3/3 jobs** (`simulator-smoke-tests`, `course-browser-audit`, `Certification intégrale EX01–EX48`). Le job navigateur a exécuté les audits Chromium, Firefox et WebKit, les diagnostics de performance et axe-core, ainsi que les parcours réels de l'éditeur et des outils.

### URL de publication

Le README indique l'adresse GitHub Pages `https://gllr-spirit.github.io/Intel-8086/`, mais précise que GitHub Pages doit d'abord être activé manuellement dans les paramètres du dépôt, sur `main` et le dossier racine. La disponibilité effective de cette publication n'a donc pas été établie par l'audit. La consultation externe de cette URL n'a pas abouti dans l'outil de vérification ; cela ne suffit pas à conclure que le site est indisponible.

**Conséquence :** ne pas ajouter de balise `canonical` ni de `og:url` avec cette adresse avant confirmation de l'URL effectivement publiée. Ne pas déclarer de compression gzip/Brotli réelle sans mesurer les en-têtes HTTP de l'hébergement.

### Métadonnées sociales manquantes

L'inspection de `index.html` confirme la présence de `title`, `description`, `og:type`, `og:locale`, `og:site_name`, `og:title`, `og:description`, `twitter:card`, `twitter:title` et `twitter:description`. Les champs `canonical`, `og:url` et `og:image` ne sont pas présents. L'absence d'image de partage empêche d'avoir un aperçu social illustré. L'ajout doit être fait avec l'URL publique confirmée et une image de prévisualisation hébergée à une adresse absolue stable, puis contrôlé sur la page publiée.

### Références PDF externes

- Le manuel Intel hébergé par l'université PUCRS est accessible à l'outil de consultation et reconnu comme PDF de 208 pages.
- Les URL Bitsavers et Mark Ogden n'ont pas pu être ouvertes par l'outil de consultation. Ce résultat est **inconclusif** : il ne prouve pas que ces fichiers sont absents ou cassés.
- Aucun test HTTP direct depuis un navigateur externe n'a été réalisé dans cette passe. La vérification périodique des liens reste à mettre en place.

### Actions restantes prioritaires

1. Confirmer dans les paramètres GitHub si Pages est activé et quelle URL sert réellement la version de production.
2. Tester les en-têtes HTTP de cette URL (`Content-Encoding`, `Cache-Control`, `Content-Type`) et mesurer les octets transférés réellement.
3. Une fois l'URL confirmée, ajouter `canonical` et `og:url`, puis préparer une image Open Graph 1200×630 hébergée à une URL stable.
4. Vérifier les aperçus sociaux et l'indexabilité de la page publiée.
5. Tester les trois références PDF depuis un contrôle HTTP indépendant et consigner les codes de réponse, redirections et types MIME.

La PR reste en brouillon ; aucune fusion vers `main` et aucun déploiement n'ont été effectués.

## Validation finale du commit abbf8f0 — workflow 47560573595

Le commit réellement contrôlé est `abbf8f004b5f4b41c7588cf8aa567ce88e1e0121`. Le workflow GitHub Actions **47560573595** est terminé avec la conclusion **success** : les trois jobs sont réussis.

- `simulator-smoke-tests` : succès.
- `course-browser-audit` : succès.
- `Certification intégrale EX01–EX48` : succès.
- Le job navigateur a terminé l'audit Chromium desktop/mobile, Firefox et WebKit, le diagnostic de performance mobile, axe-core, les parcours clavier, l'éditeur et les outils.
- Les scénarios de démonstration XLAT, XCHG, LEA, LDS/LES et CALL/RETF ont été exécutés par les contrôles réels du navigateur.
- L'artefact `intel8086-course-browser-audit` a été produit (13 057 789 octets).

### Limites d'accessibilité à conserver

Le journal détaillé de ce workflow confirme **0 violation axe-core, 0 nœud affecté et aucune erreur JavaScript** sur les six vues scannées. Le contrôle `color-contrast` reste cependant classé « incomplete » et contient de nombreux sélecteurs (texte, titres, boutons, éléments d'état, liens et composants générés). Il ne faut donc pas transformer le résultat automatique en affirmation de conformité WCAG. Une revue de contraste calculée et manuelle, les lecteurs d'écran et les appareils réels restent nécessaires. Le contraste des numéros de ligne de l'éditeur, lui, est mesuré séparément à 5,86:1.

### État de la livraison

- PR **#47** : ouverte, en brouillon, état GitHub `mergeable` propre.
- Branche : `improve/website-quality-2026-12-05`.
- Commit contrôlé à cette étape : `abbf8f004b5f4b41c7588cf8aa567ce88e1e0121`.
- Base `main` inchangée ; aucune fusion et aucun déploiement n'ont été déclenchés.

Les validations automatisées prévues pour cette branche sont vertes. Les travaux de publication (URL effective, compression HTTP, canonical, og:url, og:image), la vérification des PDF externes et les essais manuels d'accessibilité restent ouverts.


## Contrôle complémentaire des couleurs de la palette — analyse statique

Un calcul WCAG 2.1 de luminance relative a été effectué sur les couples explicites de premier plan/arrière-plan utilisés par la palette sombre et l'éditeur. Les rapports suivants dépassent le seuil AA de 4,5:1 pour le texte courant :

| Premier plan | Arrière-plan | Rapport |
|---|---|---:|
| Texte principal `#e8eef8` | panneau `#142239` | 13,67:1 |
| Texte principal `#e8eef8` | surface secondaire `#0d1829` | 15,27:1 |
| Texte atténué `#9aabc2` | panneau `#142239` | 6,81:1 |
| Texte atténué `#9aabc2` | surface secondaire `#0d1829` | 7,61:1 |
| Bleu d'accent `#65a7ff` | éditeur `#081321` | 7,57:1 |
| Numéros de ligne `#8496ae` | gouttière `#0b192a` | 5,86:1 |
| Commentaires de code `#71869f` | éditeur `#081321` | 4,99:1 |
| Vert d'état `#55d6a2` | fond principal `#0b1220` | 10,28:1 |
| Rouge d'erreur `#ff7885` | fond principal `#0b1220` | 7,38:1 |

Cette vérification porte sur des couples CSS explicites et opaques, pas sur chaque combinaison réellement rendue. Elle ne couvre pas toutes les couleurs dynamiques, les états de survol, les dégradés, les transparences ni les contenus injectés. Elle ne clôt donc pas les éléments axe-core « incomplete » et ne constitue pas un audit WCAG complet. La vérification calculée dans le navigateur de toutes les occurrences visibles reste à faire.

## Validation du dernier commit — workflow 47561257897

Le commit de tête `71077970de0da39cf87f42f55287976c4cd5e86b` a été validé par le workflow GitHub Actions **47561257897**, conclusion **success**, avec **3/3 jobs réussis** :

- `simulator-smoke-tests` : succès.
- `course-browser-audit` : succès, y compris Chromium desktop/mobile, Firefox, WebKit, performance synthétique et axe-core.
- `Certification intégrale EX01–EX48` : succès.

Le diagnostic axe-core sur les six vues principales rapporte **0 violation, 0 nœud affecté et aucune erreur JavaScript**. Le contrôle `color-contrast` reste toutefois « incomplete » : il demande une validation manuelle et ne permet pas de conclure à une conformité WCAG complète. Le rapport de performance reste une mesure synthétique unique, pas une mesure terrain.

Le workflow précédent **47561004199** a été annulé pendant l'étape WebKit ; il est remplacé pour la validation du code courant par le workflow plus récent 47561257897, qui a bien terminé WebKit.

### État exact du dépôt après cette validation

- PR **#47** : ouverte et en brouillon ; GitHub indique `mergeable: true` et `mergeable_state: clean`.
- Branche de travail : `improve/website-quality-2026-12-05`.
- Tête de branche : `71077970de0da39cf87f42f55287976c4cd5e86b`.
- Base `main` : `1001e98b4f24f19f3ea320f91894b6e07b61bddb`, inchangée.
- Aucun merge ni déploiement effectué.

Les vérifications manuelles d'accessibilité, la confirmation de l'URL réellement publiée, les en-têtes HTTP réels, les métadonnées canoniques/sociales et les PDF externes restent à traiter.


## Examen des artefacts — workflow 47561713594

Le workflow **47561713594** a terminé avec succès sur le commit `5636bbb675eb8365d4cb496f2e390796c0c1ebf6`, avec **3/3 jobs réussis** : simulateur, audit navigateur et certification EX01–EX48. L'archive `intel8086-course-browser-audit` a été téléchargée et examinée.

### Accessibilité — détail des contrôles incomplets

L'artefact axe-core confirme, sur les six vues principales :

- **0 violation** et **0 nœud affecté** ;
- aucune erreur JavaScript non interceptée ;
- aucun échec automatique déclaré dans les règles exécutées.

Le contrôle `color-contrast` reste incomplet sur **869 occurrences cumulées entre les six vues** (93 cours, 78 éditeur, 26 références, 30 exercices, 91 projets, 551 outils). Ce total compte les occurrences de chaque capture de vue et ne représente pas 869 éléments uniques. L'explication fournie par axe-core est que la couleur de fond ne peut pas être déterminée à cause d'un **dégradé d'arrière-plan**. Ces occurrences ne sont donc ni des violations confirmées ni des contrastes validés. Une mesure tenant compte du fond effectivement rendu et une revue manuelle restent nécessaires.

### Performance — nouvelle mesure synthétique

Profil : viewport 390×844, ralentissement CPU 4×, latence 150 ms, débit descendant 200 KiB/s.

| Mesure | Résultat |
|---|---:|
| Réponse initiale | 153 ms |
| DOMContentLoaded | 3 876 ms |
| Événement load | 3 878 ms |
| LCP | 352 ms |
| CLS | 0 |
| Plus longue tâche | 120 ms |
| Événement d'interaction le plus long observé | 40 ms |
| JavaScript CDP cumulé | 80,6 ms |
| Tâches CDP cumulées | 553,4 ms |
| Layout CDP cumulé | 85,5 ms |
| Recalcul de style CDP | 17,2 ms |
| Document transféré | 722 577 octets |
| Estimation gzip hors ligne | 197 122 octets |
| Estimation Brotli hors ligne | 157 444 octets |
| Ressources externes | 0 |

Les tailles gzip/Brotli sont des estimations locales et non des mesures de compression HTTP réelle. L'événement d'interaction observé en laboratoire ne constitue pas une mesure INP terrain. Une exécution unique ne permet pas de conclure sur les Core Web Vitals des utilisateurs.

### Sauvegarde et export

Les artefacts de cette exécution contiennent également un aller-retour de sauvegarde navigateur avec données de progression, scores, code et projets, ainsi qu'un export individuel de projet au format JSON version 2. Ces artefacts confirment que les scénarios automatisés correspondants ont été exécutés ; ils ne couvrent pas tous les quotas, interruptions, profils privés ou configurations réelles de stockage.

### État Git après le contrôle

- Commit contrôlé : `5636bbb675eb8365d4cb496f2e390796c0c1ebf6`.
- Workflow : **47561713594**, conclusion `success`, 3/3 jobs.
- PR **#47** : ouverte, en brouillon, non fusionnée.
- Branche : `improve/website-quality-2026-12-05`.
- Aucun merge et aucun déploiement.


## Cartographie structurelle du JavaScript monolithique

Une nouvelle lecture statique du bloc JavaScript embarqué dans `index.html` a permis d'établir un premier découpage fonctionnel avant toute tentative de modularisation. Le fichier contient un seul bloc `<script>` de **655 424 caractères sur 2 666 lignes**, sans dépendance de script externe détectée lors de l'inspection précédente. L'inventaire lexical identifie **152 déclarations de fonctions** et **624 déclarations de variables** (comptage heuristique des déclarations visibles en début de ligne, pas un AST complet).

| Zone indicative | Lignes du script | Responsabilité dominante |
|---|---:|---|
| 1 | 93–229 | Stockage local, validation/restauration des sauvegardes, navigation et statistiques du cours |
| 2 | 230–479 | Rendu des leçons, contenu pédagogique, quiz et visuels de cours |
| 3 | 480–776 | Affichage des registres, traces, pile et références d'instructions |
| 4 | 777–1 154 | Métadonnées d'exercices, filtres, contrats de méthode, oracle de correction et rendu |
| 5 | 1 155–1 321 | Validation des projets, formulaires, persistance et éditeur de code |
| 6 | 1 322–1 515 | Primitives CPU/mémoire, validation et exécution d'instructions, encodage |
| 7 | 1 517–1 681 | Assembleur, émission binaire, désassembleur et rapports d'encodage |
| 8 | 1 682–2 666 | Rendu CPU, exécution, auto-tests intégrés et données d'audit pédagogique |

### Risques et décision technique

- Les responsabilités pédagogiques, de stockage, d'interface et de simulation sont regroupées dans le même script. Cela augmente le coût de maintenance et rend les régressions croisées plus difficiles à isoler.
- L'inventaire lexical montre des noms locaux répétés (par exemple `value`, `raw`, `r`, `a`). Ce sont généralement des variables de portée locale ; ce comptage **ne démontre pas** de collision globale.
- Deux déclarations nommées `renderLessons` apparaissent dans l'inventaire. Leur portée et leur effet réel doivent être déterminés par analyse syntaxique et inspection du contexte avant toute modification.
- Les zones ci-dessus sont des plages de repérage fondées sur les fonctions rencontrées, pas des frontières de modules validées.
- Aucun découpage du script n'est engagé dans cette passe : déplacer du code sans cartographier les dépendances, l'ordre d'initialisation, les gestionnaires d'événements et les références globales serait un risque de régression.

### Prochaine étape technique

Établir une analyse de dépendances syntaxique (déclarations, références, portées, appels et mutations de l'état partagé), puis définir des tests de non-régression ciblés par domaine avant d'extraire le premier module isolable. Le dépôt ne contient pas de `package.json` à sa racine sur cette branche ; l'ajout d'un parseur ou d'une dépendance de build ne doit donc pas être présumé possible sans vérifier l'organisation réelle des outils de test.
