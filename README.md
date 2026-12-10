# Diagnostic Parkours

Tests de positionnement en mathématiques et en français, de la 6ème à la
Terminale. Un élève passe un **diagnostic** d'une trentaine de minutes ; la
famille et le professeur reçoivent la maîtrise compétence par compétence, les
cinq chapitres à revoir en priorité, et la correction expliquée de chaque
question.

Destination : <https://diagnostic.parkours.fr> (Vercel + Supabase). Service
frère d'[admissible.parkours.fr](https://admissible.parkours.fr), dont la
charte graphique et les briques techniques sont reprises.

## Où lire avant d'écrire

| Document | Ce qu'il contient |
|---|---|
| [`docs/specifications-diagnostic-v1.0.md`](docs/specifications-diagnostic-v1.0.md) | **source de vérité fonctionnelle**. Les références `§x.y` du code et des commits y renvoient |
| [`CLAUDE.md`](CLAUDE.md) | repères de travail : emplacement, commandes, invariants à ne pas casser, conventions |
| [`docs/mise-en-ligne.md`](docs/mise-en-ligne.md) | la marche à suivre pour déployer : variables, domaine, DNS Resend, recette |
| [`docs/passation-du-projet.md`](docs/passation-du-projet.md) | pour qui reprend le projet : accès à demander, secrets à ne pas recréer, ce qui n'a pas de filet, dossiers ouverts |

Les specs primeront toujours sur l'habitude ou sur un souvenir de
conversation : pour une règle produit, aller les lire.

## Stack

- **Next 16** (App Router, React 19), TypeScript strict, Tailwind 4
- **Supabase** (Postgres + Auth) — projet **dédié**, distinct de celui
  d'admissible : une migration du diagnostic ne doit jamais s'exécuter sur la
  base où travaillent les élèves d'admissible (§15)
- **Resend** pour les emails transactionnels (à partir de l'étape 6)
- **Vercel** pour l'hébergement

## Démarrage local

Node n'est pas dans le `PATH` des nouveaux shells PowerShell sur ce poste,
d'où le préfixe :

```powershell
$env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")
Set-Location C:\Users\paul\dev\diagnostic-parkours
```

```powershell
npm install
Copy-Item .env.example .env.local   # puis renseigner les clés Supabase
npm run dev                          # http://localhost:3000
```

| Commande | Ce qu'elle fait |
|---|---|
| `npm run dev` | serveur local (Turbopack) — **ne type-checke pas** |
| `npm run build` | `next build` : le seul contrôle de typage complet |
| `npm test` | tests `node:test` sur `src/**/*.test.ts` |
| `npm run lint` | ESLint |
| `npm run verifier-base` | relit la base distante et vérifie dix invariants de sécurité et de cohérence (§4.2, §10, §12) |
| `npm run definir-role -- <email> <role> [--creer]` | attribue `famille`, `professeur` ou `admin` à un compte (§10, §11.4) |
| `npm run verifier-prod` | contrôle que `.env.local` suffirait à un déploiement de production (§15) |
| `npm run importer-diagnostic -- contenu/x.json --simulation` | contrôle un sujet sans rien écrire |
| `npm run importer-diagnostic -- contenu/x.json` | importe le sujet (idempotent, §4.3) |
| `npm run importer-chantiers -- contenu/chantiers-x.json --simulation` | contrôle les chantiers et les pages du livret d'un sujet, sans rien écrire |
| `npm run importer-chantiers -- contenu/chantiers-x.json` | rattache les compétences aux chantiers (idempotent, §7.3) ; ne touche ni aux questions ni aux réponses |
| `npm run exporter-relecture` | régénère les documents de relecture dans `relecture/` |

### Base de données

Les migrations vivent dans `supabase/migrations`. Pour les appliquer au projet
distant :

```powershell
npx supabase link --project-ref <ref-du-projet>
npx supabase db push
```

Il n'y a **pas de PostgreSQL local** sur ce poste (Docker absent) : une
migration ne se découvre fausse qu'au `db push`, sur la base distante. Les
relire à la main avant de les pousser, puis lancer le contrôle :

```powershell
npm run verifier-base
```

Il relit la base telle qu'elle est et vérifie dix invariants — tables
présentes, RLS active, aucun privilège public sur le contenu et le corrigé,
`profils.role` non modifiable par son titulaire, privilèges par défaut
inversés, référentiels conformes au TypeScript, fonction de recherche du
personnel toujours fermée par défaut, et rôle `admin` toujours adossé à la
liste blanche. C'est le seul filet dont dispose le SQL de ce dépôt.

## Variables d'environnement

Voir [`.env.example`](.env.example). En production, l'absence d'une variable
dont dépend une fonction silencieuse **fait échouer le build**
(`src/lib/env.ts`, appelé depuis `next.config.ts`) : mieux vaut un déploiement
refusé qu'une famille qui ne reçoit jamais son lien.

## État d'avancement

Le projet est découpé en neuf étapes (§16), livrées une par une.

| # | Étape | État |
|---|---|---|
| 1 | Socle : dépôt, Next 16, charte, pages légales, `/health`, schéma + RLS | **livrée** |
| 2 | Modèle de contenu et import des deux diagnostics 6ème | **livrée** |
| 3 | Moteur de passation et notation serveur | **livrée** |
| 4 | Résultats : grille par compétence, cinq objectifs, correction, PDF | **livrée** |
| 5 | Parcours libre : création de compte, espace famille | **livrée** |
| 6 | Parcours lien : jetons, campagnes, emails | **livrée** |
| 7 | Accès professeur : recherche et fiche élève | **livrée** |
| 8 | Admin : import/export xlsx, envois, comptes professeurs | **livrée** |
| 9 | Mise en ligne : Vercel, domaine, Resend, recette | **livrée** — en ligne le 04/12/2026 |

### Ce que l'étape 1 contient

- l'accueil avec la grille des 16 diagnostics (§3), les deux du 6ème ouverts,
  les quatorze autres annoncés ;
- les trois pages légales, en **trame non validée juridiquement** — les
  passages entre crochets restent à compléter (§13) ;
- le bandeau de consentement aux cookies, sans aucun outil de mesure branché ;
- `/health`, la page de contrôle d'infrastructure : configuration, connexion
  au projet, clé de service, schéma appliqué, cohérence des référentiels,
  contenu importé. Ouverte en local, réservée aux administrateurs en
  production ;
- le schéma complet et la RLS (`supabase/migrations`).

### Ce que l'étape 2 contient

- `contenu/mathematiques-6e-v1.json` et `contenu/francais-6e-v1.json` : les deux
  sujets transcrits, avec leurs grilles de compétences, les réponses acceptées
  et les erreurs révélatrices du corrigé ;
- `scripts/importer-diagnostic.mjs` : import idempotent, `--simulation`
  d'abord, et des contrôles qui refusent d'écrire quoi que ce soit si une
  question n'a pas de compétence, si un défi en a une, si une compétence n'est
  évaluée nulle part, ou si un champ noté n'a pas de réponse attendue ;
- `scripts/exporter-relecture.mjs` : un document HTML par diagnostic, montrant
  tout ce qui a été importé — réponses comprises. **Ne pas le transmettre à un
  élève.**

Les questions entrent en base **en statut `a_verifier`** : leurs explications
ont été rédigées hors du corrigé d'origine (celui de français n'en comportait
pas), et elles doivent être relues avant qu'un élève les voie. Relancer
l'import avec `--publier` une fois la relecture faite — le drapeau vaut pour
le diagnostic entier, questions et publication, et un import sans `--publier`
le repasse en relecture.

État au 02/12/2026 : **mathématiques 6ème publié à titre provisoire** pour que
l'étape 3 puisse être développée et testée de bout en bout, **français 6ème en
relecture**. Le diagnostic de maths est donc à relire avant toute mise en
ligne réelle.

### Ce que l'étape 3 contient

Un diagnostic se passe de bout en bout : page d'entrée, prénom et nom, une
partie par écran, sauvegarde à chaque saisie, soumission définitive, notation
côté serveur et bilan figé.

Le cœur testable vit dans `src/lib` et porte **37 tests** (`npm test`) :

- `normalisation.ts` — `3 500` = `3500` = `3500,0`, virgule ou point, accents,
  ponctuation finale, unité réécrite, `:` ou `/` pour une division. Et ce que
  la tolérance ne doit **pas** effacer : `3,05` ≠ `3,5` ;
- `notation.ts` — les cinq types de question, le barème proportionnel du choix
  multiple, les défis comptés à part ;
- `bilan.ts` — les niveaux de maîtrise (§7.1) et le choix des cinq objectifs
  (§7.3).

### Ce que l'étape 4 contient

Le bilan complet, à l'écran et en PDF : score, grille de maîtrise par domaine,
cinq objectifs, et la correction question par question — ce qui a été répondu,
ce qui était attendu, l'explication, et l'erreur révélatrice quand c'est bien
celle que l'élève a commise.

`src/lib/correction.ts` est la **seule** source de données des deux
présentations (`src/components/bilan.tsx` pour l'écran,
`src/components/bilan-pdf.tsx` pour le PDF). Un bilan imprimé qui ne dirait
pas la même chose que l'écran serait pire que pas de PDF.

### Ce que l'étape 5 contient

Le parcours libre complet : le diagnostic se passe sans compte, puis la
soumission mène à la création du compte parent, qui ouvre le bilan et
l'espace famille `/mes-diagnostics`. Connexion, déconnexion, et accès au bilan
par deux chemins — le jeton du navigateur, ou le compte propriétaire depuis
n'importe quel appareil.

`src/proxy.ts` rafraîchit la session à chaque requête (convention Next 16, qui
remplace `middleware.ts`). Il ne garde aucune route : les pages vérifient, la
RLS tranche.

**En attente de l'étape 6** : aucun email de confirmation ne part encore, et
la connexion ne l'exige donc pas. Le service d'email intégré à Supabase est
plafonné à deux envois par heure et n'est pas utilisé ; tout passera par
Resend (§9.4, §14).

### Ce que l'étape 6 contient

Le parcours lien, de l'envoi au bilan. `/admin/campagnes` crée une campagne,
envoie les invitations et relance ceux qui n'ont pas commencé ; `/d/<jeton>`
est la seule adresse que la famille conserve — elle sert à commencer, à
reprendre, puis à consulter le bilan, sans aucun compte.

Le jeton d'un lien est **dérivé** de l'identifiant de l'invitation par un HMAC
(`CLE_JETONS`), et non tiré au hasard : la base n'en garde que l'empreinte,
mais le serveur peut le reproduire — c'est ce qui permet de relancer une
famille **avec le même lien** plutôt que d'en émettre un nouveau qui tuerait
le premier (§8.2).

Les emails passent par **Resend**, compte partagé avec admissible. Sans
`RESEND_API_KEY`, ils sont écrits dans la console du serveur et les liens
restent utilisables : le parcours se teste entièrement sans configuration.

**À faire pour que les emails portent le bon nom** : poser les enregistrements
DNS de `diagnostic.parkours.fr` (ils sont listés dans le tableau de bord
Resend, domaine déjà créé), puis remplacer `EMAIL_EXPEDITEUR` par
`diagnostic@diagnostic.parkours.fr`. En attendant, l'expéditeur est
`diagnostic@admissible.parkours.fr`, seul domaine vérifié — il fonctionne mais
annonce le mauvais service.

### Ce que l'étape 7 contient

L'accès professeur (§10). `/professeur` : une barre de recherche par prénom,
nom, établissement ou email du parent, insensible à la casse **et aux
accents** — « lea » trouve Léa. `/professeur/passation/<id>` : la fiche, qui
répond à une autre question que le bilan de la famille — **par où commencer**.
Score global, score de chaque partie du sujet, les cinq objectifs, la grille
compétence par compétence, ce que l'élève a rédigé dans les zones non notées,
le temps passé, les autres diagnostics du même enfant, le PDF, et la
correction question par question à un clic.

La recherche est une fonction SQL `rechercher_passations`, en SECURITY DEFINER,
gardée par `est_personnel()`. Ce détour n'est pas de la coquetterie : elle doit
chercher sur `auth.users` et `invitations`, que personne d'autre ne peut lire,
et `unaccent()` n'existe pas dans le langage de filtres de PostgREST. Une seule
porte, donc un seul endroit où vérifier le droit d'entrer — et
`npm run verifier-base` contrôle que ce garde-fou y est toujours.

Chaque consultation d'un bilan par le personnel est journalisée dans
`journal_consultations` (§10), et la fiche l'affiche. L'écriture du journal est
posée dans la fonction d'autorisation de `correction.ts`, par laquelle passent
l'écran du bilan, son PDF et la fiche : une journalisation écrite dans chaque
page est une journalisation qu'on oublie à la quatrième.

Il n'existe **aucune porte dérobée de développement** sur ces pages,
contrairement à `/health` et `/admin/campagnes` : sans rôle, elles répondent
404 — en local comme en production. Le premier compte professeur se crée donc
en ligne de commande :

```powershell
npm run definir-role -- prof@parkours.fr professeur --creer
```

Le mot de passe est tiré au hasard et affiché une seule fois. Le rôle `admin`
n'est accordé qu'à une adresse déjà inscrite dans `administrateurs_autorises`
(§11) ; la liste blanche est en base, pas dans le script. L'écran
d'administration des comptes professeurs vient à l'étape 8 (§11.4) ; il
appellera du code serveur qui fait exactement ce que fait ce script.

### Ce que l'étape 8 contient

L'administration (§11), sous `/admin` : **campagnes**, **comptes**,
**contenu**, plus la recherche d'élève du professeur.

- **Import xlsx** (§11.2) : un classeur aux colonnes *email, nom, prénom
  élève, nom élève, matière, niveau*, un modèle téléchargeable, et surtout
  une **simulation d'abord** — lignes retenues, lignes rejetées avec leur
  motif — puis une confirmation avant d'écrire et d'envoyer. Déposer un
  fichier n'envoie rien.
- **Suivi** (§11.1) : `/admin/campagnes/<id>` montre chaque destinataire, son
  état (créée, envoyée, commencée, terminée, expirée) et **son lien**,
  reconstruit à la volée puisque la base n'en garde que l'empreinte (§8.2) —
  de quoi le redonner à un parent qui a perdu son email, sans casser celui
  qu'il avait reçu.
- **Export xlsx** (§11.3) : par campagne ou global, avec le lien, les dates,
  le score et les cinq objectifs en clair.
- **Comptes** (§11.4) : créer un professeur, lui donner un mot de passe
  provisoire affiché **une seule fois**, le régénérer, désactiver et
  réactiver un compte.
- **Contenu** (§11.4) : l'état de publication de chaque sujet, et la
  distinction qui compte — *publié* n'est pas *ouvert aux élèves* tant
  qu'une question attend une relecture (§4.4).
- **Suppression** (§13) : sur la fiche d'un élève, et pour l'administrateur
  seul, l'effacement d'un diagnostic ou de l'élève et de tous les siens.

Deux choix méritent une ligne.

**SheetJS vient de son CDN, pas de npm** (§11.3) : le paquet npm `xlsx` est
figé à une version vulnérable à la pollution de prototype, et le chemin
d'attaque serait exactement le nôtre — un fichier déposé dans un écran
d'administration. Le classeur est donc lu **dans le navigateur**, seules les
lignes extraites arrivent au serveur en JSON, et celui-ci revalide tout. Le
script est chargé avec son empreinte SHA-384 (`src/lib/sheetjs.ts`).

**Les écrans d'administration n'ont plus de porte dérobée de développement.**
Ils étaient ouverts hors production jusqu'à l'étape 7 ; ils envoient des
emails à des familles, téléchargent un fichier d'adresses d'enfants et
suppriment des passations. Le rôle `admin` est maintenant exigé partout,
`/health` compris, et il est adossé à `administrateurs_autorises` **à chaque
requête** : retirer une adresse de cette table révoque l'administration à
l'instant. Le premier administrateur se crée en ligne de commande :

```powershell
npm run definir-role -- stages@parkours.fr admin --creer
```

Un compte du personnel se **désactive**, il ne se supprime pas :
`journal_consultations` porte l'identifiant de qui a ouvert le dossier d'un
enfant, et un journal qui ne nomme plus personne ne protège plus personne.

### Ce que l'étape 9 contient

Tout ce qui pouvait être préparé sans toucher à un compte : le durcissement
de la configuration de production, `robots.txt` et `sitemap.xml`, les en-têtes
de sécurité, et [`docs/mise-en-ligne.md`](docs/mise-en-ligne.md) — la marche à
suivre complète, variables, domaine, DNS Resend et recette.

Un ajout mérite d'être noté : **`EMAIL_EXPEDITEUR` est maintenant exigée au
build en production.** Sans elle, l'expéditeur retombait sur
`onboarding@resend.dev`, l'adresse de test partagée que Resend ne délivre
qu'au titulaire du compte : toutes les invitations seraient parties dans le
vide, sans la moindre erreur. C'est exactement le genre de panne silencieuse
que `src/lib/env.ts` existe pour empêcher.

`robots.txt` écarte `/d/`, `/passation/`, `/professeur`, `/admin` et
`/mes-diagnostics` — y compris le PDF d'un bilan, qui est une route et
qu'aucune métadonnée de page ne couvrait. `sitemap.xml` ne liste que les
diagnostics **réellement** ouverts, lus dans `diagnostics_jouables` : annoncer
à un moteur une page qui répond « pas encore ouvert » ne sert personne.

Côté en-têtes, HSTS sur deux ans et les directives CSP qui ne peuvent rien
casser (`base-uri`, `object-src`, `frame-ancestors`, `form-action`). La
politique sur les scripts, qui demande des nonces sur tout le rendu de Next,
est un chantier à part — elle est décrite en fin de `docs/mise-en-ligne.md`
plutôt que glissée dans un déploiement.

Ce qui reste exige les comptes : `gh auth login`, `vercel login`, et la
publication des enregistrements DNS.

### Mot de passe oublié

`/mot-de-passe-oublie` envoie un lien, `/nouveau-mot-de-passe` le reçoit.
Un seul parcours pour les trois rôles — famille, professeur, administrateur :
ce sont les mêmes comptes.

Le lien est produit par `generateLink` **sans que Supabase envoie quoi que ce
soit**, puis acheminé par Resend : le service d'email intégré est plafonné à
deux envois par heure (§9.4), et il porterait le nom de domaine de Supabase
plutôt que le nôtre — un lien qu'on apprend aux familles à ne pas ouvrir.

Le formulaire répond la **même chose** que l'adresse existe ou non. Sinon il
dirait à n'importe qui quelles familles ont un compte, et donc quels enfants
ont passé un diagnostic.

La page du nouveau mot de passe sert aussi à qui est simplement connecté : un
compte du personnel créé avec un mot de passe provisoire (§11.4) n'avait
jusqu'ici aucun moyen d'en sortir. Elle est accessible depuis l'espace famille
et depuis la barre d'administration.

### Invitation des professeurs

`/admin/professeurs` : on dépose un classeur `.xlsx` aux colonnes **email**,
**prénom**, **nom**, **établissement**, et chaque professeur reçoit un lien
pour **créer son compte et choisir son mot de passe**. Aucun mot de passe ne
circule donc par email, à la différence de la création à la main (§11.4), où
un mot de passe provisoire s'affiche une fois et se transmet de vive voix —
ce chemin reste en place pour un professeur seul.

Le lien part sur `/professeur/inscription?jeton=…`. Le jeton est dérivé de
l'identifiant de l'invitation (`src/lib/jetons.ts`), dans un **domaine
distinct** de celui des liens de diagnostic : seule l'empreinte est stockée, et
un jeton de diagnostic ne vaut jamais pour une inscription.

Les bornes, et pourquoi elles sont là — un compte professeur lit **toutes** les
passations (§10) :

- **quatorze jours** de validité, contre soixante pour une famille ;
- **une seule invitation vivante par adresse**, tenue par un index unique
  partiel et pas seulement par le code : deux imports coup sur coup
  donneraient deux liens, et le premier reçu mourrait sans prévenir ;
- **révocation** à tout moment, sans supprimer la ligne : qui a été invité,
  par qui et quand reste lisible ;
- **cinquante** invitations par dépôt, contre cinq cents destinataires pour
  les familles ;
- la simulation d'abord, l'écriture ensuite, et l'écran rappelle à l'endroit
  où l'on confirme ce que l'accès ouvre.

Une invitation expirée se **prolonge sur la même ligne** : le jeton étant
dérivé, le lien ne change pas et celui que le professeur a déjà reçu continue
de marcher.

Si un compte existe déjà avec l'adresse — un professeur qui est aussi parent —
le lien ne crée rien : il **promeut** le compte existant, et la connexion est
exigée avant la promotion. Un lien intercepté ne donne donc aucun accès à qui
ne détient pas le mot de passe.

Le tri des lignes est isolé dans `src/lib/tri-personnel.ts`, sans aucune
dépendance : c'est lui qui décide qui reçoit un accès aux réponses de tous les
enfants, et c'est la seule partie du mécanisme qu'un test couvre sans base
(neuf tests).

### Ce qu'il reste à faire avant une vraie mise en production

- faire relire les trois pages légales et compléter les mentions entre
  crochets (§13) ;
- vérifier un domaine d'expédition dans Resend et poser les enregistrements
  DNS (§14, §17.1) ;
- créer le projet Vercel, poser le CNAME `diagnostic` et les variables
  d'environnement (§15) ;
- intégrer les douze diagnostics manquants (§17.3).
