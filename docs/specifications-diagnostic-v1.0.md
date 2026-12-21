# Diagnostic Parkours — spécifications fonctionnelles v1.0

Source de vérité fonctionnelle de <https://diagnostic.parkours.fr>. Les
références `§x.y` du code et des messages de commit renvoient à ce document.
Les specs primeront toujours sur l'habitude ou sur un souvenir de
conversation : pour une règle produit, venir la lire ici.

Statut : **à valider**. Les points encore ouverts sont listés au §17.

---

## §1. Objet et périmètre

Faire passer à un élève, en ligne, un **diagnostic** — un test de
positionnement d'une trentaine de minutes — en **mathématiques** et/ou en
**français**, de la 6ème à la Terminale, et en restituer à la famille comme au
professeur :

- un score global et par partie ;
- une **grille de maîtrise par compétence** (c'est elle qui compte, pas la
  note globale) ;
- **cinq grands objectifs** : les chapitres à revoir en priorité ;
- une **correction personnalisée** question par question.

Le diagnostic n'est pas un entraînement : il se passe une fois, en conditions
calmes, sans aide et sans calculatrice quand le sujet le précise.

Hors périmètre v1 : la correction par un professeur des réponses rédigées
(§5.6), l'inscription à un stage depuis le site, le paiement.

## §2. Les quatre accès

| Accès | Qui | Point d'entrée | § |
|---|---|---|---|
| Parcours « lien » | une famille invitée par l'équipe Parkours | un lien reçu par email | §8 |
| Parcours « libre » | une famille qui arrive seule sur le site | la page d'accueil | §9 |
| Professeur | un professeur Parkours | `/professeur`, sur connexion | §10 |
| Administrateur | `stages@parkours.fr` | `/admin`, sur connexion | §11 |

## §3. Niveaux et matières

Niveaux, dans cet ordre : **6ème, 5ème, 4ème, 3ème, 2nde, 1ère,
Terminale**. Matières : **mathématiques**, **français**.

Le niveau « entrée en CM2 », prévu à l'origine, a été retiré le 08/12/2026 :
la plateforme commence à l'entrée en 6ème (migration
`retrait_niveau_cm2`).

Soit 14 diagnostics possibles. En v1, **deux** sont intégrés : mathématiques
et français entrée en 6ème (sujets fournis le 02/12/2026). Le **français
entrée en 5ème** suit le 21/12/2026, adapté du sujet papier de Parkours :
correction entièrement automatique, sans défi ni rédaction libre. Le
**français entrée en 4ème** suit le même jour, construit sur le sommaire du
livret de 4ème : mêmes formats que le 5ème, mais des phrases toutes
nouvelles, pour qu'un élève ne retrouve pas d'une année sur l'autre les
questions qu'il a déjà vues. Le **français entrée en 3ème** suit encore le
même jour, adapté du sujet papier de Parkours sur un extrait du *Horla*
(30 minutes, avec une réécriture façon brevet). Les neuf autres
s'affichent « bientôt disponible » et ne sont pas sélectionnables.

Ouvrir un diagnostic demande deux gestes : l'importer dans la base (§4.3),
puis l'ajouter à `DIAGNOSTICS_PREVUS` dans `src/lib/referentiel.ts`, qui
dessine l'accueil sans requête et garde la page du diagnostic. Dans cet
ordre : une case ouverte sur un diagnostic absent de la base mènerait à une
page qui ne peut rien servir.

Un niveau se dit « entrée en 6ème » côté élève : le diagnostic positionne à
l'entrée dans la classe.

## §4. Modèle de contenu

### §4.1 Tables

Tout en français, comme sur admissible.

```
matieres(code, libelle)                       -- mathematiques, francais
niveaux(code, libelle, ordre)                 -- 6e … terminale

diagnostics(id, matiere, niveau, version, titre, duree_indicative_min,
            consigne_generale, materiel, publie, cree_le)
  -- unicité (matiere, niveau, version)

parties(id, diagnostic_id, ordre, titre, duree_min, consigne,
        titre_support, texte_support)
  -- texte_support porte le texte à lire (ex. « Le passage secret »),
     affiché au-dessus des questions de la partie et consultable en
     permanence pendant cette partie.

questions(id, partie_id, ordre, numero_affiche, section, type, enonce,
          points, est_defi, explication, erreur_revelatrice, statut)
  -- section : le sous-titre du sujet (« A. Les classes grammaticales »),
     nullable.
  -- numero_affiche : le numéro tel qu'il figure au sujet (« 1 », « Défi »).
  -- explication : la correction personnalisée montrée après la passation.
  -- erreur_revelatrice : la confusion la plus fréquente derrière une
     mauvaise réponse (colonne du corrigé maths). Montrée à l'élève
     seulement s'il a commis cette erreur-là.
  -- statut : publie | a_verifier (cf. §4.4)

options(id, question_id, lettre, libelle, est_correcte, ordre)
  -- pour choix_unique et choix_multiple

champs(id, question_id, ordre, libelle, type_saisie, reponses_acceptees,
       points, unite)
  -- pour saisie_courte : une question peut porter plusieurs champs
     (« 25/100 : … » et « 3 unités et 4 centièmes : … »).
  -- type_saisie : nombre | texte | fraction | libre
  -- reponses_acceptees : liste de variantes acceptées (§5.3)

elements_ordre(id, question_id, libelle, position_attendue)
  -- pour le type ordre (« range ces nombres dans l'ordre croissant »)

competences(id, diagnostic_id, code, domaine, libelle, objectif, chapitre, ordre)
  -- la grille de synthèse du corrigé, une ligne par compétence.
  -- code : clé métier stable (« nb-comparer-ranger »), unique dans le
     diagnostic. C'est elle qui sert d'idempotence à l'import, et non `ordre` :
     insérer une compétence au milieu de la grille décalerait tout le reste et
     réécrirait les libellés de bilans déjà figés.
  -- objectif : l'objectif de travail rédigé, réutilisé tel quel dans les
     cinq grands objectifs (§7.3 bis, ancien calcul).
  -- chapitre : le chapitre à revoir ; sert à dédoublonner les objectifs de
     l'ancien calcul.

questions_competences(question_id, competence_id, poids)
  -- une question peut évaluer plusieurs compétences.

chantiers(id, diagnostic_id, code, libelle, ordre, prioritaire)
  -- les grands thèmes du bilan (§7.3), cinq à sept par diagnostic.
  -- code : clé métier stable (« fr-mots-role »), unique dans le diagnostic,
     même rôle que competences.code pour l'idempotence de l'import.
  -- prioritaire : décision pédagogique de Parkours. Un chantier prioritaire
     passe devant les autres dans le choix des priorités (§7.3). En français
     6ème : la grammaire et la conjugaison (décision du 10/12/2026).

competences.chantier_id  -- le chantier auquel la compétence appartient ;
                            nullable tant qu'un diagnostic n'a pas de chantiers
competences.livret_pages -- les pages du livret Parkours où travailler la
                            notion (« 30 à 42 »), en texte libre ; nullable.
                            Réservé au personnel (§7.3), jamais montré à une
                            famille.
```

### §4.2 Invariant : le corrigé ne sort jamais avant la soumission

`options.est_correcte`, `champs.reponses_acceptees`,
`elements_ordre.position_attendue`, `questions.explication` et
`questions.erreur_revelatrice` **ne sont jamais servis au navigateur d'un
élève en cours de passation**. Le contenu jouable passe exclusivement par
`src/lib/passation.ts`, côté serveur, qui retire ces colonnes ; la notation se
fait côté serveur (§6.4). Aucune table de contenu n'est lisible par le rôle
`anon` ni `authenticated` : RLS bloque tout, les routes serveur passent par la
clé de service. Même règle que sur admissible, pour la même raison : exposées
via PostgREST, ces colonnes seraient lisibles par n'importe qui avec la clé
publique.

### §4.3 Import d'un diagnostic

Un script `scripts/importer-diagnostic.mjs` lit un fichier de description
(JSON versionné dans `contenu/`, produit à la main ou depuis un `.docx`) et
écrit le diagnostic, ses parties, questions, options, champs et compétences.
Il est **idempotent** : clé `(matiere, niveau, version, numero_externe)`. Il
propose `--simulation` et refuse d'écrire si un contrôle échoue (une question
sans compétence, une compétence sans question, un barème incohérent, une
option correcte manquante).

### §4.4 Statut d'une question

Une question importée d'une source dégradée entre en `a_verifier` : visible
dans `/admin/relecture`, **invisible à l'élève**. Un diagnostic n'est
`publie` que si toutes ses questions le sont ; le statut du diagnostic est
dérivé, pas écrit à la main.

## §5. Types de question et notation

### §5.1 `choix_unique`
Options A, B, C, D. Une seule correcte. Juste = `points`, faux = 0. Pas de
point négatif (ce n'est pas un concours : un diagnostic doit mesurer, pas
sanctionner le hasard).

### §5.2 `choix_multiple`
Plusieurs correctes (ex. les sept conjonctions de coordination parmi dix
mots). L'énoncé le dit explicitement. Notation **proportionnelle** :
`points × (bonnes cochées − mauvaises cochées) / nombre de bonnes`, borné à 0.

### §5.3 `saisie_courte`
Un ou plusieurs champs, chacun noté indépendamment. La comparaison est faite
sur une **forme normalisée** : espaces (y compris insécables et séparateurs de
milliers) supprimés, minuscules, comparaison insensible aux accents, virgule
et point décimaux équivalents, `:`, `/` et `÷` équivalents pour une division,
`cm2` et `cm²` équivalents, **ponctuation finale ignorée** (un élève qui
recopie la phrase du sujet garde souvent le point), et **unité réécrite
tolérée** sur un champ numérique dont l'unité est déjà affichée à l'écran
(« 13,50 € » vaut « 13,50 »). Pour `type_saisie = nombre`, comparaison
numérique après normalisation : `3 500`, `3500`, `3500,0` valent pareil.
`reponses_acceptees` liste les variantes rédactionnelles acceptées
(« ils prenaient », « prenaient »). Un champ non renseigné vaut 0 et compte
comme non maîtrisé.

La tolérance s'arrête là où commence la notion mesurée : `3,05` et `3,5`
restent deux réponses différentes, et `0,375` ne vaut pas `3/8` sur un champ
de type fraction — la question demandait une fraction.

### §5.4 `ordre`
Ranger des éléments (« 3,05 < 3,15 < 3,5 < 3,51 »). L'élève ordonne des
étiquettes. Tout juste = `points`, sinon 0 (un rangement partiellement correct
ne prouve pas la compétence).

Les étiquettes sont présentées dans un ordre **mélangé, propre à chaque
passation** et stable d'un chargement à l'autre : un élève qui recharge sa
page doit retrouver son travail, mais deux élèves ne doivent pas voir le même
point de départ — et ce point de départ ne doit jamais être la solution.

### §5.5 Questions Défi
`est_defi = true`. Notées **à part**, elles n'entrent ni dans le score global
ni dans les niveaux de maîtrise ; elles repèrent les élèves les plus à l'aise.
Le résultat les affiche sur une ligne séparée (« défis réussis : 4 / 6 »).

### §5.6 `texte_libre` — non noté automatiquement
Certaines demandes du sujet papier ne sont pas corrigeables par une machine :
« explique ta méthode », « réponds par une phrase ». Adaptation en ligne :

- chaque problème porte **un champ noté** (le résultat numérique, avec unité
  attendue) **et** une zone de rédaction facultative non notée ;
- la zone est conservée, montrée dans la correction à côté de la réponse
  attendue, et visible du professeur (§10) ;
- elle ne pèse ni sur le score, ni sur les niveaux de maîtrise, ni sur les
  objectifs.

C'est le seul écart assumé par rapport au sujet papier : il préserve
l'automatisation de la restitution. La rédaction reste lisible par un humain.

## §6. La passation

### §6.1 Identification de l'élève
Avant la première question : **prénom et nom** (obligatoires), et selon le
parcours la classe et l'établissement (§8, §9). Aucune date de naissance.

### §6.2 Déroulé
Une partie par écran, questions numérotées comme au sujet, texte support
toujours visible. Le temps indicatif de la partie est affiché **sans compte à
rebours bloquant** : un diagnostic n'est pas une épreuve chronométrée, et un
élève de CM2 ne doit pas être mis en échec par une horloge. Le temps
réellement passé est enregistré et restitué au professeur.

Navigation libre entre les questions d'une partie, et entre parties, tant que
le diagnostic n'est pas soumis. Les questions Défi sont présentées en fin de
partie, clairement facultatives.

### §6.3 Sauvegarde et reprise
Chaque réponse est enregistrée dès la saisie (`reponses`). Si l'élève ferme la
page, il reprend où il en était en réouvrant son lien (parcours lien) ou
depuis le même navigateur (parcours libre, cookie de session anonyme, 30
jours). Une passation non soumise après 30 jours est considérée comme
abandonnée et n'apparaît plus aux familles.

### §6.4 Soumission et notation
La soumission est **définitive** : l'écran le dit avant. La notation se fait
côté serveur, en une transaction, et **fige** les résultats :

```
passations(id, diagnostic_id, origine, invitation_id, compte_id, eleve_prenom,
           eleve_nom, classe, etablissement, commencee_le, soumise_le,
           secondes_passees, score, score_max, score_defi, score_defi_max,
           statut)
reponses(id, passation_id, question_id, champ_id, valeur, correcte,
         points_obtenus, repondue_le)
resultats_competences(passation_id, competence_id, points, points_max,
                      niveau_maitrise)
objectifs(passation_id, rang, competence_id, intitule, pourquoi)
resultats_chantiers(passation_id, chantier_id, points, points_max,
                    questions_evaluees, questions_ratees, statut, rang)
  -- statut : priorite | a_surveiller | acquis ; rang : 1 à 3 pour les
     priorités, null sinon (§7.3).
```

Une passation porte soit des `objectifs` (diagnostic sans chantiers, ou
passation soumise avant le 10/12/2026), soit des `resultats_chantiers`,
jamais les deux. Les bilans déjà rendus ne sont pas recalculés.

Figer les résultats est volontaire : une correction du corrigé ne doit pas
réécrire, six mois plus tard, le bilan déjà envoyé à une famille.

## §7. Les résultats

### §7.1 Niveaux de maîtrise
Par compétence, sur les questions non-défi qui l'évaluent :

| Taux de réussite | Niveau |
|---|---|
| ≥ 75 % | **Maîtrisé** — l'élève applique correctement la notion |
| > 0 % et < 75 % | **À consolider** — la notion est connue, des erreurs subsistent |
| 0 % | **Non maîtrisé** — l'élève ne parvient pas encore à appliquer la notion |

Beaucoup de compétences ne portent qu'une ou deux questions : « à consolider »
n'apparaît donc que là où la grille le permet. C'est voulu — mieux vaut un
niveau franc qu'une fausse précision.

### §7.2 Restitution
- score global (hors défis) et par partie, en points et en pourcentage ;
- la grille complète par **domaine** puis par **compétence**, avec le niveau ;
- les **chantiers** du diagnostic et leurs priorités (§7.3), ou, pour un
  diagnostic qui n'a pas encore de chantiers, les cinq grands objectifs
  (§7.3 bis) ;
- la **correction personnalisée** : pour chaque question, la réponse de
  l'élève, la réponse attendue, l'explication, et — seulement si l'élève a
  commis précisément cette erreur — l'erreur révélatrice (« 3,5 placé en
  premier : plus il y a de chiffres, plus le nombre est grand ») ;
- les défis sur une ligne à part ;
- un **PDF** téléchargeable, mêmes données que l'écran (`@react-pdf/renderer`,
  déjà en service sur admissible). L'écran et le PDF évoluent ensemble :
  même source de données, seule la présentation est dupliquée, jamais un
  calcul.

### §7.3 Les chantiers et les priorités

Décidé le 10/12/2026, d'abord pour le français 6ème. Les cinq grands
objectifs (§7.3 bis) manquaient de pertinence : 35 compétences sur 51 ne
portent qu'une question, si bien qu'une étourderie suffisait à placer un
chapitre en tête, et l'égalité se départageait par l'ordre du programme. Une
même confusion se retrouvait éclatée en deux ou trois objectifs, et le texte,
identique pour tous les enfants, ne disait pas quoi faire.

**Les chantiers.** Les compétences d'un diagnostic sont regroupées en cinq à
sept chantiers (`chantiers`, §4.1). Un chantier porte plusieurs questions,
ce qui rend son constat plus fiable que celui d'une compétence isolée.

**Calcul, à la soumission, figé (§6.4).** Pour chaque chantier, sur les
questions non-défi qui évaluent au moins une de ses compétences :

1. `points` / `points_max` : la somme des points des compétences du chantier,
   avec leurs poids, comme au §7.1 ; le **taux de réussite** en découle ;
2. `questions_evaluees` et `questions_ratees` : une question est ratée si
   elle n'a pas obtenu tous ses points, qu'elle ait été répondue ou non ;
3. **statut** :
   - `acquis` si le taux est d'au moins 75 % (seuil du §7.1) ;
   - sinon `priorite` si **au moins deux questions** du chantier sont
     ratées ;
   - sinon `a_surveiller` : une seule question ratée peut être une
     étourderie, et ne justifie pas d'alerter la famille.
4. **rang des priorités** : les chantiers prioritaires (§4.1) d'abord, puis
   le taux de réussite croissant, puis l'ordre du chantier. On ne garde que
   les **trois** premiers ; les priorités suivantes deviennent
   `a_surveiller`.

**Ce que voit la famille** : chaque chantier, son taux de réussite et son
statut écrit en toutes lettres (« acquis », « à surveiller », « à travailler
en priorité ») — jamais la seule couleur. Rien de plus sur ce point : ni
pages du livret, ni consigne de travail.

**Ce que voit le personnel** (tuteur, professeur, administrateur — fiche
élève §10, et PDF du personnel) : la même liste, et pour chaque chantier en
priorité ou à surveiller :

- les questions ratées, par leur numéro au sujet (« P2 3, P2 4 »), et
  l'erreur révélatrice de chacune quand l'élève a répondu (même règle que la
  correction : une case vide ne prouve aucune confusion) ;
- **« Exercez-vous dans le livret Parkours, pages … »** : les pages
  (`competences.livret_pages`) des compétences du chantier qui ont une
  question ratée, chaque plage citée une seule fois. Plus tard : un lien vers
  le PDF du livret.

Les pages du livret ne sont **pas figées** : elles sont lues au moment de
l'affichage. C'est le seul élément du bilan dans ce cas, et c'est voulu : un
tuteur a besoin de la pagination du livret qu'il a entre les mains, pas de
celle de l'édition en vigueur le jour du diagnostic.

Aucun chantier en priorité : on le dit (« aucun chantier à travailler en
priorité »), et l'on garde la liste des chantiers à surveiller s'il y en a.

### §7.3 bis Les cinq grands objectifs — ancien calcul

S'applique aux diagnostics qui n'ont pas encore de chantiers (les
mathématiques 6ème au 10/12/2026), et reste affiché pour les passations
soumises avant le passage aux chantiers.

Dérivés à la soumission, jamais saisis à la main :

1. candidats = les compétences dont le niveau n'est pas « maîtrisé » ;
2. tri : « non maîtrisé » d'abord, puis « à consolider » ; à niveau égal, taux
   de réussite croissant ; à égalité, l'ordre de la grille (progression du
   programme) ;
3. dédoublonnage par `chapitre` : on ne donne pas deux fois le même chapitre à
   revoir, on garde la compétence la plus faible ;
4. les cinq premiers, rang 1 à 5 ;
5. chaque objectif affiche l'`objectif` rédigé de la compétence (« Revoir la
   valeur des chiffres et la comparaison des décimaux ») et un **pourquoi**
   tiré des erreurs effectivement commises.

« Effectivement commises » exclut les questions **sans réponse**. Une case
vide fait bien baisser le niveau de maîtrise — ne pas répondre est une
information — mais elle ne dit rien de la confusion de l'élève. Un objectif
dont la question n'a pas été traitée s'affiche donc sans « pourquoi », plutôt
qu'avec une erreur que l'élève n'a pas faite.

Moins de cinq candidats : on affiche ceux qui existent, et on le dit
(« trois chapitres à revoir seulement — c'est un bon diagnostic »). Aucun
candidat : on félicite, et on propose les défis manqués comme pistes
d'approfondissement.

## §8. Parcours « lien » — invitation par l'équipe Parkours

1. L'admin crée une **campagne** et y ajoute des destinataires (saisie ou
   import xlsx, §11.2) : email, nom du destinataire, prénom/nom de l'élève
   (facultatif), **matière** et **niveau**.
2. Le site génère pour chacun un **lien unique** `/d/<jeton>`, dont seule
   l'**empreinte** est stockée. Le lien porte déjà la matière et le niveau :
   la famille n'a rien à choisir.

   Le jeton n'est pas tiré au hasard : il est **dérivé** de l'identifiant de
   l'invitation par un HMAC-SHA256, avec une clé qui ne vit que dans
   l'environnement du serveur (`CLE_JETONS`). Un dump de la base ne donne donc
   ni le jeton ni le moyen de le recalculer — la propriété recherchée — mais
   le serveur, lui, peut le reproduire. C'est ce qui permet de **relancer une
   famille sans casser son premier lien** : avec un jeton tiré puis haché, il
   aurait fallu en générer un nouveau, et le lien déjà reçu serait mort dans
   la boîte mail d'un parent qui s'y fierait.
3. L'email part de l'adresse de l'équipe (§14) vers le parent.
4. L'enfant ouvre le lien, saisit prénom et nom (pré-remplis si connus),
   confirme sa classe et son établissement, fait le diagnostic.
5. **Le même lien** donne ensuite accès aux résultats et à la correction, sans
   compte. L'élève ne peut pas refaire le diagnostic avec ce lien.
6. Validité : **60 jours** après l'envoi tant que le diagnostic n'est pas
   commencé ; **12 mois** pour la consultation des résultats après soumission.
   Un lien expiré affiche une page qui invite à contacter l'équipe, jamais une
   erreur technique.

```
campagnes(id, libelle, cree_par, cree_le)
invitations(id, campagne_id, email, nom_destinataire, eleve_prenom, eleve_nom,
            matiere, niveau, jeton_hache, cree_le, envoye_le, expire_le,
            passation_id, nb_relances, derniere_relance_le)
```

## §9. Parcours « libre » — la famille arrive seule sur le site

1. Page d'accueil : choix de la **matière** et du **niveau** (les 14
   diagnostics non intégrés sont visibles mais désactivés, §3).
2. L'enfant saisit prénom et nom et fait le diagnostic — **sans compte**, pour
   ne pas perdre la famille avant même le test.
3. À la soumission : **création de compte obligatoire pour voir les
   résultats** — email, mot de passe, prénom/nom du **parent**, prénom/nom de
   **l'enfant**, **classe**, **établissement scolaire**. La passation déjà
   faite est rattachée au compte créé.
4. Les résultats sont accessibles **immédiatement** après la création du
   compte : le diagnostic vient d'être passé dans ce navigateur, attendre une
   confirmation d'email ferait perdre la famille. Un email de confirmation
   part en parallèle ; **la confirmation est exigée pour toute reconnexion
   ultérieure** et pour recevoir le bilan par email.

   Le compte est créé par l'API d'administration de Supabase, et non par son
   inscription publique : **le service d'email intégré à Supabase est plafonné
   à deux envois par heure** sur un projet gratuit, et l'inscription échouait
   sur ce quota. Tous les emails du service passent donc par Resend (§14), y
   compris la confirmation d'adresse. Le double opt-in est tenu par
   `profils.confirme_le`, pas par l'état de confirmation Supabase — c'est notre
   règle, elle doit vivre chez nous. **Tant que l'étape 6 n'est pas livrée,
   aucun email de confirmation ne part et la connexion ne l'exige pas** :
   exiger une confirmation qu'aucun email ne permet d'obtenir fermerait la
   porte à tout le monde.
5. Espace famille `/mes-diagnostics` : les diagnostics passés par ses enfants,
   leurs bilans, et la possibilité d'en lancer un autre (autre matière, autre
   niveau).

## §10. Accès professeur

Compte à rôle `professeur`, créé par l'admin (§11.4). Écran unique :

- une **barre de recherche** par nom **ou** prénom d'élève, insensible à la
  casse et aux accents, qui cherche aussi sur l'établissement et l'email du
  parent ; résultats triés par date de passation décroissante ;
- la **fiche élève** : ses passations, et pour chacune le score global, le
  score par partie, la grille par compétence, les chantiers avec les pages du
  livret Parkours (§7.3) — ou les cinq objectifs (§7.3 bis) —, les réponses
  rédigées non notées (§5.6), le temps passé, et le PDF.

Le professeur a un accès **en lecture** à toutes les passations. Il ne peut ni
modifier une réponse, ni supprimer une passation, ni voir les mots de passe.
Chaque consultation est journalisée (`journal_consultations`) : ce sont des
données d'enfants.

Précisions arrêtées à la livraison (étape 7) :

- **la fiche est identifiée par la passation**, pas par l'élève. Une passation
  ouverte par lien n'a pas de ligne dans `eleves` — elle ne porte que le
  prénom et le nom saisis par l'enfant (§6.1). Inventer une identité d'élève à
  partir de ces deux champs reviendrait à risquer d'attribuer à un enfant le
  bilan d'un homonyme. La fiche affiche donc **les autres diagnostics du même
  élève** en rapprochant sur `eleve_id` quand il existe, et sur le prénom et le
  nom sinon — insensible à la casse, mais pas aux accents : ici, à la
  différence de la recherche, un rapprochement trop large serait une erreur
  grave et non une commodité ;
- **la recherche est une fonction SQL** `rechercher_passations`, en SECURITY
  DEFINER, dont la première condition est `est_personnel()`. Elle doit chercher
  sur `auth.users` (parcours libre) et `invitations` (parcours lien), fermées à
  tous les rôles publics, et `unaccent()` n'existe pas dans le langage de
  filtres de PostgREST. Un terme vide renvoie les dernières passations : c'est
  ce que l'écran montre avant toute frappe ;
- **aucune porte dérobée de développement** sur ces pages, à la différence de
  `/health` et de `/admin/campagnes` : sans rôle, elles répondent 404 en local
  comme en production ;
- le premier compte professeur se crée en ligne de commande
  (`npm run definir-role`), faute d'écran d'administration des comptes avant
  l'étape 8 (§11.4).

## §11. Accès administrateur

Réservé aux emails inscrits dans `administrateurs_autorises`, dont
`stages@parkours.fr`. L'admin a tout ce que le professeur a, plus :

### §11.1 Campagnes et envois
Créer une campagne, ajouter des destinataires, générer les liens, **envoyer**
les emails, relancer ceux qui n'ont pas commencé, suivre l'état de chaque
invitation (créée / envoyée / commencée / soumise / expirée).

### §11.2 Import xlsx des destinataires
Dépôt d'un fichier `.xlsx` colonnes **email**, **nom**, **prénom élève**,
**nom élève**, **matière**, **niveau**. Un modèle est téléchargeable depuis
l'écran. L'import est présenté **en simulation d'abord** : lignes valides,
lignes rejetées avec le motif (email invalide, niveau inconnu, diagnostic non
disponible, doublon), puis confirmation avant écriture et envoi.

### §11.3 Export xlsx de suivi
Un fichier par campagne (ou global) : email, nom, élève, matière, niveau,
**lien**, envoyé le, commencé le, soumis le, score, et les cinq objectifs en
clair — de quoi préparer un rendez-vous ou un stage.
`xlsx` vient du **CDN SheetJS**, pas de npm (le paquet npm est figé à une
version vulnérable à la pollution de prototype, exactement le chemin d'un
import de fichier).

### §11.4 Comptes et contenu
Précisions arrêtées à la livraison (étape 8) :

- un compte du personnel se **désactive** (`profils.desactive_le`), il ne se
  supprime pas : `journal_consultations` porte l'identifiant de qui a consulté
  le dossier d'un enfant, et supprimer le compte rendrait ces lignes anonymes ;
- le rôle `admin` ne s'accorde pas depuis un écran : il exige une adresse
  inscrite dans `administrateurs_autorises`, et se donne par
  `npm run definir-role`. `est_admin()` consulte la liste blanche **à chaque
  requête**, de sorte que retirer une adresse révoque l'administration
  immédiatement ;
- un administrateur ne peut pas désactiver **son propre** compte : aucun écran
  ne permet de rouvrir un compte administrateur, et s'il n'y en a qu'un, le
  service se retrouverait sans personne pour envoyer les liens ;
- les mots de passe provisoires sont affichés une seule fois, à l'écran, et
  ne partent par aucun email — un mot de passe expédié par email reste lisible
  dans une boîte aux lettres aussi longtemps que vit le compte ;
- la relecture question par question reste pour l'instant le document HTML de
  `npm run exporter-relecture` et la republication par
  `npm run importer-diagnostic -- --publier` ; l'écran `/admin/contenu` montre
  l'état de publication et permet de publier ou de retirer un sujet, mais pas
  encore de valider une question une à une.

Créer/désactiver un compte professeur, voir la liste des diagnostics et leur
état de publication, relire les questions en `a_verifier` (§4.4), et supprimer
une passation ou un élève sur demande d'une famille (§13).

## §12. Comptes, rôles, RLS

```
profils(user_id, role, parent_prenom, parent_nom, telephone, confirme_le)
   -- role : famille | professeur | admin
eleves(id, profil_id, prenom, nom, niveau, etablissement)
administrateurs_autorises(email)
journal_consultations(id, user_id, passation_id, consulte_le)
```

Règles RLS :

- une **famille** ne voit que ses propres élèves et leurs passations ;
- un **professeur** lit toutes les passations et leurs résultats, n'écrit rien ;
- un **admin** lit et écrit tout, sauf les tables de contenu de corrigé
  servies uniquement par la clé de service ;
- le rôle `anon` ne lit **aucune** table : un diagnostic ouvert par lien est
  servi par une route serveur qui valide le jeton (§8).

Le rôle est porté par `profils`, pas par les métadonnées du jeton : on ne
devient pas professeur en s'inscrivant.

## §13. Données personnelles et mineurs

Les données traitées sont celles d'un enfant mineur : prénom, nom, classe,
établissement, réponses et résultats. Conséquences assumées :

- aucune date de naissance, aucune adresse postale, aucune donnée que le
  diagnostic n'exige ;
- parcours lien : l'email part **au parent**, c'est lui qui transmet ;
- parcours libre : c'est le **parent** qui crée le compte et déclare l'enfant ;
- conservation : passations et résultats **3 ans** après la dernière
  connexion, puis suppression ; une famille peut demander la suppression
  immédiate (§11.4) ;
- pages légales : mentions légales, politique de confidentialité, CGU,
  bandeau cookies — reprises d'admissible et adaptées ;
- aucune mesure d'audience tierce en v1, donc aucun cookie non essentiel.

## §14. Emails

`Resend`, comme sur admissible. Trois messages : **invitation** (lien de
diagnostic), **relance**, **confirmation d'inscription** ; plus l'envoi
facultatif du **bilan** à la famille après soumission.

L'expéditeur doit appartenir à un domaine vérifié dans Resend — l'enseignement
de la mise en ligne d'admissible, où un expéditeur non vérifié faisait échouer
les envois en silence. Sans `RESEND_API_KEY`, les emails sont écrits dans la
console du serveur (pratique en local) et le **build de production échoue**
(§15).

Le compte Resend est celui d'admissible, partagé entre les deux services.
État au 03/12/2026 : `admissible.parkours.fr` est **vérifié**,
`diagnostic.parkours.fr` existe mais ses enregistrements DNS ne sont **pas
posés**, et `parkours.fr` est en échec. L'expéditeur est donc provisoirement
`diagnostic@admissible.parkours.fr` — qui fonctionne, mais annonce le mauvais
service à la famille. À remplacer par `diagnostic@diagnostic.parkours.fr` dès
que le domaine est vérifié.

**Le service d'email intégré à Supabase n'est pas utilisé** : il est plafonné
à deux envois par heure sur un projet gratuit (§9.4). Tout passe par Resend.

## §15. Infrastructure

- **Next 16** (App Router, React 19), TypeScript strict, Tailwind 4 — même
  stack qu'admissible, charte graphique reprise.
- **Supabase** : projet **dédié**, distinct de celui d'admissible. Décision du
  02/12/2026 : les migrations du diagnostic ne doivent jamais s'exécuter sur la
  base où travaillent les élèves d'admissible. Projet créé le 02/12/2026,
  référence `undhlqqpnzqinvpbengy`, région **eu-central-1 (Francfort)** — c'est
  cette région qui est annoncée dans les pages légales (§13).
- **Vercel** : projet dédié, déploiement automatique sur `main`, domaine
  `diagnostic.parkours.fr` (CNAME à poser chez le registrar de `parkours.fr`).
- **GitHub** : dépôt `diagnostic-parkours`.
- Variables : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
  `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `EMAIL_EXPEDITEUR`,
  `NEXT_PUBLIC_SITE_URL`. Une variable dont l'absence casse une fonction
  silencieusement fait **échouer le build** en production (`src/lib/env.ts`).
- Règles de travail reprises d'admissible : un `next build` avant chaque push
  qui touche du TypeScript (`next dev` ne type-checke pas) ; le SQL n'est
  couvert par aucun contrôle local, donc relire les migrations à la main.

## §16. Étapes de livraison

Une étape à la fois : livrée, vérifiée concrètement, arbitrages présentés,
puis **arrêt et accord explicite** avant la suivante.

| # | Étape | Ce qui est vérifiable à la fin |
|---|---|---|
| 1 | Socle : dépôt, Next 16, charte, pages légales, `/health`, schéma Supabase + RLS | le site tourne en local, `/health` est vert, les tables existent |
| 2 | Modèle de contenu et import des deux diagnostics 6ème | les 2 sujets sont en base, contrôles d'import au vert |
| 3 | Moteur de passation : choix, identification, questions, sauvegarde, soumission, notation serveur | un diagnostic se passe de bout en bout et donne un score |
| 4 | Résultats : grille par compétence, cinq objectifs, correction personnalisée, PDF | le bilan d'une passation est juste et lisible |
| 5 | Parcours libre : création de compte en fin de diagnostic, espace famille | une famille crée son compte et retrouve ses bilans |
| 6 | Parcours lien : jetons, campagnes, emails d'invitation et de relance | un lien reçu par email mène au diagnostic puis au bilan |
| 7 | Accès professeur : recherche et fiche élève | un professeur retrouve un élève par son prénom |
| 8 | Admin : import xlsx, envois, suivi, export xlsx, comptes professeurs | une campagne part et son suivi se télécharge |
| 9 | Mise en ligne : Vercel, domaine, Resend, recette de bout en bout | `diagnostic.parkours.fr` répond et un vrai email arrive |

## §17. Points ouverts

1. **Expéditeur des emails** : `diagnostic.parkours.fr` ou `parkours.fr` à
   vérifier dans Resend, et l'adresse exacte d'expédition (§14). Qui pose les
   enregistrements DNS ?
2. **Accès à créer** : dépôt GitHub, projet Vercel, CNAME du sous-domaine.
   `gh` n'est pas authentifié sur ce poste et la CLI Vercel n'est pas
   installée (§15). Le projet Supabase, lui, existe depuis le 02/12/2026 et le
   schéma y est appliqué ; il reste à renseigner ses deux clés API dans
   `.env.local` pour que l'application puisse le joindre.
3. **Les 12 autres diagnostics** : format d'arrivée des sujets (docx comme
   ceux du 6ème, ou saisie dans un modèle xlsx), et qui rédige.
4. **Seuil de maîtrise à 75 %** (§7.1) : à confirmer sur les deux sujets du
   6ème, où la plupart des compétences ne portent qu'une ou deux questions.
5. **Envoi du bilan par email à la famille** : automatique à la soumission, ou
   sur clic ? (§14)
6. **Relecture du français** : le corrigé du sujet de français n'a pas de
   colonne « erreur révélatrice » (le sujet de maths en a une). Les
   explications de correction seront rédigées à l'import et entreront en
   `a_verifier` pour relecture (§4.4).
7. **Chantiers des mathématiques 6ème** (§7.3) : regroupement à valider,
   pages du livret Parkours à fournir, chantiers prioritaires à désigner.
8. **Ce que la famille voit encore du bilan** une fois les chantiers en
   place : la grille par compétence et la correction question par question
   restent-elles ? (§7.2)
