# Diagnostic Parkours — repères pour Claude Code

Tests de positionnement en mathématiques et en français, de la 6ème à la
Terminale, pour la prépa Parkours. Destination :
<https://diagnostic.parkours.fr> (Vercel + Supabase).

Service frère d'**admissible.parkours.fr** (dépôt `qcm-annales`, dans
`C:\Users\paul\dev\qcm-annales`), dont la charte, les composants de base et
les règles de travail sont reprises. Les deux projets sont **indépendants** :
dépôts séparés, projets Vercel séparés, **projets Supabase séparés**.

## Où lire avant d'écrire

| Document | Ce qu'il contient |
|---|---|
| [`docs/specifications-diagnostic-v1.0.md`](docs/specifications-diagnostic-v1.0.md) | **source de vérité fonctionnelle**. Les références `§x.y` du code et des commits y renvoient |
| [`README.md`](README.md) | stack, démarrage local, variables d'environnement, état d'avancement des neuf étapes |
| [`docs/passation-du-projet.md`](docs/passation-du-projet.md) | à lire **en premier** si vous arrivez sur ce projet : accès, secrets qui ne se recréent pas, ce qui n'a pas de filet, dossiers ouverts |

Les specs primeront toujours sur l'habitude ou sur un souvenir de
conversation : pour une règle produit, aller les lire.

## Emplacement et commandes

Le code est dans `C:\Users\paul\dev\diagnostic-parkours` — **hors OneDrive**,
comme `qcm-annales` depuis le 19/07/2026 : OneDrive synchronisait
`node_modules`, d'où des builds lents et des erreurs `EPERM`/`EBUSY`. Les
sessions Claude Code démarrent parfois ailleurs, et le répertoire courant du
shell est réinitialisé entre deux appels : **toujours se placer explicitement
dans le dossier**.

Node n'est pas rafraîchi dans le `PATH` des nouveaux shells PowerShell, d'où
le préfixe :

```powershell
$env:Path = [Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [Environment]::GetEnvironmentVariable("Path","User")
Set-Location C:\Users\paul\dev\diagnostic-parkours
```

```powershell
npm run dev     # serveur local (Turbopack) — ne type-checke pas
npm run build   # next build : le seul contrôle de typage complet
npm test        # tests node:test sur src/**/*.test.ts
npm run lint
```

## Trois règles de travail

**1. Un `next build` avant chaque push qui touche du TypeScript.** `next dev`
(Turbopack) ne fait pas le type-check complet : une erreur de typage passe
inaperçue en local et **casse le build de production sur Vercel**. `next build`
tourne sans les variables de prod — le contrôle strict de `src/lib/env.ts` ne
s'active que si `VERCEL_ENV=production` ou `VERIFIER_PROD=1`.

**2. Une étape du §16 à la fois.** Livrer l'étape, la faire vérifier
concrètement (serveur local, `/health`), présenter les arbitrages pris, puis
**s'arrêter et attendre l'accord explicite**. Demande de l'utilisateur au
lancement du projet.

**3. Le SQL n'est couvert par aucun contrôle local.** Pas de PostgreSQL local
(Docker absent) : le build et les tests ne voient que le TypeScript. Une
migration ne se découvre fausse qu'au `npx supabase db push`, sur la base
distante. Donc relire les migrations à la main, puis lancer
`npm run verifier-base` après chaque poussée — il relit la base et vérifie les
invariants de sécurité. Attention à ce qu'il regarde : au premier passage il a
crié sur les privilèges par défaut du rôle interne `supabase_admin`, qui ne
crée aucune de nos tables ; le contrôle a été resserré sur `postgres`, le rôle
des migrations, après vérification sur une table témoin. Et **ne jamais
réécrire un
fichier SQL avec `String.replace()` en JavaScript** — un `$$` dans la chaîne
de remplacement devient un seul `$` et casse la délimitation des corps de
fonction PL/pgSQL. (Les corps de fonction de ce dépôt sont délimités par
`$fonction$` plutôt que `$$`, pour la même raison.)

## Invariants à ne pas casser

- **Le corrigé ne sort jamais avant la soumission (§4.2).**
  `options.est_correcte`, `champs.reponses_acceptees`,
  `elements_ordre.position_attendue`, `questions.explication` et
  `questions.erreur_revelatrice` ne doivent jamais atteindre le navigateur
  d'un élève en cours de passation. La RLS n'accorde **aucun** droit sur les
  tables de contenu — ni à `anon`, ni à `authenticated` : le privilège lui-même
  est révoqué, pas seulement les lignes. Tout passe par du code serveur, et la
  notation se fait côté serveur.
- **Un élève en passation n'est pas authentifié.** Ni dans le parcours lien
  (§8), ni dans le parcours libre avant la création de compte (§9). Donc :
  aucune écriture de réponse par le client, toutes les écritures passent par
  des routes serveur avec la clé de service.
- **Les résultats sont figés à la soumission (§6.4).** `resultats_competences`
  et `objectifs` sont écrits une fois. Une correction du corrigé ne doit pas
  réécrire six mois plus tard le bilan déjà envoyé à une famille.
- **Le contenu jouable se lit par `diagnostics_jouables`, pas par
  `diagnostics`.** `publie` est l'intention de l'administrateur ; la vue
  ajoute la condition « aucune question en relecture » (§4.4). Une requête de
  contenu public qui lit `diagnostics` directement peut servir un diagnostic
  incomplet.
- **Ne jamais embarquer une table de contenu dans une requête faite avec la
  session d'un utilisateur.** `select("…, diagnostics(titre)")` sur
  `passations` échoue *entièrement* côté PostgREST, puisque `diagnostics`
  n'accorde aucun droit à `authenticated` : l'espace famille s'affichait vide
  alors que les passations étaient bien rattachées. Le catalogue se relit
  séparément avec la clé de service. Et **toujours regarder l'`error` d'une
  requête Supabase** : c'est de l'avoir ignorée que venait le symptôme muet.
- **Le rôle vit dans `profils`, pas dans les métadonnées du jeton (§12).** Le
  privilège d'`update` sur `profils` est accordé colonne par colonne et exclut
  `role` : on ne devient pas professeur en modifiant son profil.
- **Les pages du livret Parkours ne sortent que pour le personnel (§7.3).**
  `correction.ts` ne charge le détail d'un chantier (questions ratées,
  `competences.livret_pages`) que si l'accès a été accordé par le rôle du
  personnel ; pour une famille, `ChantierBilan.personnel` vaut `null`. Ne
  jamais remplacer cela par un masquage dans l'écran ou le PDF : une donnée
  qui n'est pas dans l'objet ne peut pas fuiter par la page qui l'oublierait.
- **Une passation porte des chantiers ou des objectifs, jamais les deux.**
  Un diagnostic qui a des chantiers est restitué par chantiers (§7.3) ; les
  autres, et les bilans d'avant le 10/12/2026, gardent les cinq objectifs
  (§7.3 bis). Les deux lectures tolèrent une base où la migration
  `chantiers` n'est pas encore appliquée (`schemaPasEncoreMigre`) : un code
  déployé avant sa migration ne doit pas empêcher un élève de soumettre.
- **L'écran du bilan et le PDF évoluent ensemble.** `src/lib/correction.ts`
  est leur unique source de données ; `bilan.tsx` et `bilan-pdf.tsx` ne font
  que présenter. Jamais un calcul dans l'un des deux.
- **Dans le PDF, pas de `View` imbriquée dans le corps d'une question, ni de
  `wrap={false}` sur sa boîte.** Les deux font échouer *tout* le document sur
  « unsupported number: -1.8e+21 », sans que react-pdf dise laquelle. Une
  ligne de `Text` par champ rend, et se lit aussi bien à l'impression. Les
  caractères hors WinAnsi (signe moins U+2212 en tête) sont remplacés avant le
  rendu, pour la même raison : Helvetica n'a pas leur glyphe, et la largeur
  introuvable fait partir le calcul à l'infini.
- **Le jeton d'un lien de diagnostic est dérivé, pas tiré au hasard (§8.2).**
  `HMAC(CLE_JETONS, invitation_id)`, dont seule l'empreinte est stockée. Ne
  jamais remplacer cela par un tirage aléatoire : on perdrait la possibilité de
  relancer une famille avec **le même** lien, et le premier email reçu
  deviendrait un lien mort. Changer `CLE_JETONS` invalide tous les liens
  envoyés.
- **Les liens de diagnostic dérivent de l'identifiant nu, les invitations du
  personnel d'un identifiant préfixé** (`personnel:<id>`), et la clé ne se lit
  que dans `src/lib/jetons.ts`. Ne jamais préfixer les liens de diagnostic
  après coup : tous ceux déjà envoyés aux familles mourraient. Tout nouvel
  usage prend un domaine à lui, pour qu'un jeton émis pour une chose ne vaille
  jamais pour une autre.
- **Une invitation de professeur est bornée plus court qu'une invitation de
  famille** (quatorze jours contre soixante), **une seule vivante par adresse**
  (index unique partiel, pas seulement du code), et **révocable sans
  suppression de la ligne**. Un compte professeur lit les réponses de tous les
  enfants (§10) : ces trois bornes sont ce qui rend l'envoi en masse
  acceptable, et l'écran rappelle l'étendue de l'accès **à l'endroit où l'on
  confirme**.
- **Un lien d'invitation ne promeut jamais un compte existant sans sa
  session.** Si l'adresse porte déjà un compte, `/professeur/inscription`
  exige la connexion avant d'ajouter le rôle : sans cela, un lien intercepté
  élèverait le compte de quelqu'un d'autre.
- **Les jetons de lien sont stockés hachés (§8.2).** Un dump de la base ne
  doit pas donner accès aux bilans. Même chose pour le jeton de navigateur
  d'une passation, déposé en cookie `httpOnly` : l'identifiant d'une passation
  ne suffit jamais à l'ouvrir.
- **Les étiquettes d'une question de rangement sont mélangées par passation**
  (§5.4), et le mélange évite explicitement l'ordre attendu. Un premier essai
  trié par identifiant donnait le même ordre à tout le monde — et c'était le
  bon.
- **Un « pourquoi » d'objectif ne s'affiche que si la question a été
  répondue** (§7.3). Une case vide fait baisser le niveau de maîtrise, mais ne
  prouve aucune confusion : afficher l'erreur révélatrice d'une question non
  traitée raconte à la famille une erreur qui n'a pas eu lieu.
- **La recherche du personnel est gardée dans le SQL, pas dans la page**
  (§10). `rechercher_passations` est SECURITY DEFINER — elle lit `auth.users`
  et `invitations`, fermées à tous les rôles publics — et sa première
  condition est `est_personnel()`. Ne jamais la rappeler avec la clé de
  service « pour simplifier » : le contrôle d'accès reviendrait dans une page,
  où il s'oublie. Un contrôle de `npm run verifier-base` vérifie que le
  garde-fou, le `search_path` figé et la fermeture à `anon` sont toujours là.
- **La consultation d'un bilan par le personnel est journalisée dans
  `accesAutorise`** (`correction.ts`), pas dans les pages (§10). L'écran du
  bilan, son PDF et la fiche élève passent tous par cette porte ; une
  journalisation posée page par page est une journalisation qu'on oublie à la
  quatrième. Seul le chemin du personnel est tracé — une famille qui relit le
  bilan de son enfant n'a pas à être suivie.
- **Aucune porte dérobée de développement, nulle part.** Ni sur
  `/professeur`, ni sur `/admin`, ni sur `/health` : ces écrans envoient des
  emails à des familles, téléchargent un fichier d'adresses d'enfants et
  suppriment des passations. Sans rôle, 404, en local comme ailleurs. Les
  comptes se créent par `npm run definir-role` — le premier administrateur
  n'a pas d'autre chemin, et c'est voulu.
- **Le rôle `admin` est adossé à `administrateurs_autorises` à chaque
  requête** (§11), pas seulement au moment où on l'accorde. `est_admin()`
  joint la table ; retirer une adresse révoque l'administration à l'instant.
  Et `est_personnel()` est écrite comme « professeur actif **ou**
  `est_admin()` », jamais comme `role in ('professeur','admin')` : sans cela,
  un admin retiré de la liste blanche garderait l'accès en lecture à tous les
  dossiers d'enfants, ce qu'on voulait précisément lui retirer.
- **Un compte du personnel se désactive, il ne se supprime pas** (§11.4).
  `journal_consultations` porte l'identifiant de qui a ouvert le dossier d'un
  enfant ; supprimer le compte laisserait ces lignes anonymes, et un journal
  qui ne nomme plus personne ne protège plus personne.
- **SheetJS vient du CDN, jamais de npm** (§11.3), et le classeur se lit dans
  le navigateur. Le paquet npm `xlsx` est figé à une version vulnérable à la
  pollution de prototype, et notre cas d'usage — un fichier déposé dans un
  écran d'administration — est exactement le chemin d'attaque. Le script est
  chargé avec son empreinte SHA-384 ; en changer la version impose de
  recalculer l'empreinte (la commande est dans `src/lib/sheetjs.ts`). Le
  serveur ne reçoit que des lignes JSON, et **il revalide tout** : ce que le
  navigateur annonce n'engage personne.
- **Un import montre avant d'écrire** (§11.2). Déposer un fichier ne doit
  jamais envoyer un email. La même fonction, `validerDestinataires()`, sert à
  la simulation et à l'envoi : deux validations différentes feraient découvrir
  les refus après coup, une fois les emails partis.
- **Le référentiel des matières et des niveaux est écrit deux fois** — dans
  `src/lib/referentiel.ts` et dans la migration `referentiels` — pour que
  l'accueil se dessine sans requête. Toute modification se fait des deux
  côtés ; un voyant de `/health` compare les deux listes.

- **Une entité HTML dans un texte JSX mange l'espace qui le précède.** Un
  nœud de texte qui suit une balise fermante ou une expression **et** qui
  contient une entité (`&apos;`, `&nbsp;`, `&laquo;`…) perd son espace de
  tête — espace simple comme retour à la ligne. `<b>définitive</b> : les
  réponses` donne « définitive: les réponses », `{n} fois. Le retirer
  n&apos;efface` donne « 1fois ». Le compilateur ne dit rien, le typage non
  plus, et la relecture du code non plus : cela ne se voit qu'à l'écran. Dans
  ce cas précis, écrire `{" "}` explicitement. Treize occurrences ont été
  corrigées le 03/12/2026 ; le détecteur tient en une expression régulière :
  un `>` de balise fermante ou un `}`, puis de l'espace, puis un texte
  contenant `&xxx;`.

## Conventions

- **Tout en français** : interface, libellés, noms de colonnes et de
  fonctions, commentaires, messages de commit.
- **Messages de commit** : sujet court en français, sous la forme
  « Sujet : ce qui change », puis un corps en prose qui explique **pourquoi** —
  ce que l'ancien comportement faisait de travers, ce que le nouveau fait, et
  les garde-fous. Pas de préfixe type `feat:`. Terminer par la ligne
  `Co-Authored-By:` de l'agent.
- **Import de contenu** : toujours passer par `--simulation` d'abord ; les
  scripts d'import sont idempotents (clé `numero_externe` dans la partie).
- Une question importée d'une source dégradée entre en statut `a_verifier`
  (visible en relecture, invisible à l'élève tant qu'un humain ne l'a pas
  validée), jamais publiée directement (§4.4).
- **Accessibilité** : un niveau de maîtrise n'est jamais indiqué par la seule
  couleur ; toujours doublé d'un libellé écrit. Les élèves de CM2 passent le
  diagnostic sur le téléphone de leurs parents : zones tactiles confortables,
  aucun compte à rebours bloquant (§6.2).
