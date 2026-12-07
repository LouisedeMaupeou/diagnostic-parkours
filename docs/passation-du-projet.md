# Passation du projet

Ce document est écrit **pour la personne qui reprend le développement** de
`diagnostic.parkours.fr`. Il dit quels accès demander, lesquels ne servent à
rien, quoi lire, et ce qui n'a pas de filet. Il ne contient **aucun secret** :
c'est volontaire, il est dans le dépôt.

Deux marques dans ce qui suit :

- **[Paul]** — seul le titulaire des comptes peut le faire ;
- **[vous]** — c'est à vous, la personne qui reprend.

---

## 0. Ce que vous recevez, et ce que vous ne recevez pas

Vous recevez un site **en service**. Des familles l'utilisent : le premier
diagnostic réel a été passé le 07/12/2026. Une erreur de manipulation sur la
base ne casse pas une maquette, elle efface le bilan d'un enfant.

Vous recevez aussi la totalité de la réflexion : les specs, les invariants, et
la raison de chaque choix. Le dépôt est écrit pour être relu, pas seulement
exécuté. Si un commentaire dit *pourquoi* quelque chose est fait de travers en
apparence, c'est que la solution évidente avait un défaut — lisez-le avant de
simplifier.

Vous ne recevez **pas** un environnement de développement isolé. Il n'y a
qu'une base, celle de production. Voir le §6.

---

## 1. Les accès à demander

| Service | Ce qu'il faut | Rôle | Qui agit |
|---|---|---|---|
| **GitHub** | collaborateur sur `LouisedeMaupeou/diagnostic-parkours` (dépôt **privé**) | **Write** | **[Paul]** Settings → Collaborators → Add people |
| **Supabase** | membre de l'organisation qui porte le projet `undhlqqpnzqinvpbengy` | **Developer** | **[Paul]** Organization → Team → Invite member |
| **Resend** | une **clé d'API à vous**, pas celle de Paul | — | **[Paul]** API Keys → Create |
| **Vercel** | le plus souvent **inutile** — voir ci-dessous | — | — |

GitHub veut un **nom d'utilisateur GitHub**, pas une adresse email de compte
Claude : ces services ne connaissent pas Claude, ils connaissent la personne
qui s'authentifie. C'est vous qui ferez `gh auth login` sur votre poste.

**Vercel n'est pas nécessaire pour déployer.** L'intégration GitHub est en
place : pousser sur `main` déclenche le déploiement. L'accès Vercel ne sert
qu'à modifier une variable d'environnement ou lire les journaux d'exécution, et
Paul peut rester le seul à le faire. Si le projet est sur un plan *Hobby*,
Vercel n'accepte de toute façon aucun membre d'équipe.

**Un avertissement sur Supabase.** L'invitation se fait au niveau de
l'**organisation**, pas du projet : si l'autre site de Parkours — celui des
concours blancs — vit dans la même organisation, l'invitation donne aussi accès
à sa base, où travaillent de vrais élèves. À vérifier avant d'inviter, et à
corriger le cas échéant en déplaçant le projet diagnostic dans une organisation
à lui (Project Settings → General → Transfer project).

---

## 2. Les secrets : sept à reprendre à la source, un à transmettre

Le fichier `.env.local` n'est pas dans git, et ne doit jamais y entrer. Il
porte huit variables, listées dans le README. Sept d'entre elles **se
reprennent à la source**, une fois vos accès ouverts — rien ne doit circuler
par email ni par messagerie :

| Variable | Où la prendre |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | idem |
| `SUPABASE_SERVICE_ROLE_KEY` | idem — **contourne toute la RLS**, voir §7 |
| `SUPABASE_DB_PASSWORD` | Supabase → Database → réinitialisable sans rien casser |
| `RESEND_API_KEY` | votre clé à vous, créée par Paul |
| `NEXT_PUBLIC_SITE_URL` | `https://diagnostic.parkours.fr` |
| `EMAIL_EXPEDITEUR` | documenté dans le README |

**`CLE_JETONS` est l'exception, et elle est sérieuse.** Tous les liens déjà
envoyés — invitations de familles, inscriptions de professeurs — sont
**dérivés** de cette clé : `HMAC(CLE_JETONS, identifiant)`, et la base n'en
garde que l'empreinte. La changer ne « casse » pas une configuration : elle
**tue chaque lien en circulation**, y compris ceux qui dorment dans la boîte
mail d'un parent. Elle ne se recrée donc pas, elle se transmet :

1. **par Vercel**, si vous y avez accès : elle est dans les variables
   d'environnement du projet, et rien ne transite ;
2. **par un gestionnaire de mots de passe** en partage direct (1Password,
   Bitwarden, Dashlane).

Jamais par email, Slack, WhatsApp, ni dans une *issue* du dépôt.

---

## 3. Installer le poste de travail

```bash
git clone https://github.com/LouisedeMaupeou/diagnostic-parkours.git
cd diagnostic-parkours
npm install
# créer .env.local avec les huit variables (§2)
npm run dev
```

Puis, avant d'écrire la moindre ligne, les deux contrôles qui disent si votre
environnement est juste :

```bash
npm run verifier-base   # 11 invariants lus dans la base réelle
npm run verifier-prod   # ce que le site en ligne expose vraiment
```

`npm run verifier-base` est le **seul filet** du SQL de ce dépôt. S'il n'est
pas à 11 sur 11 au vert, ne poussez rien : quelque chose a bougé en base que
personne n'a voulu.

Pour relier la CLI Supabase au projet :

```bash
npx supabase link --project-ref undhlqqpnzqinvpbengy
```

---

## 4. Lire avant d'écrire

Dans cet ordre, et vraiment avant :

1. **`CLAUDE.md`** — les invariants à ne pas casser et les règles de travail.
   C'est le document le plus important du dépôt. Chaque ligne y est la trace
   d'une erreur commise ou évitée ;
2. **`README.md`**, section « Où lire avant d'écrire », puis l'état
   d'avancement, qui raconte ce que chaque étape contient ;
3. **`docs/specifications-diagnostic-v1.0.md`** — la source de vérité. Les
   paragraphes sont cités partout dans le code sous la forme `(§10)` ;
4. **`docs/mise-en-ligne.md`** — l'état du déploiement, les variables Vercel,
   les enregistrements DNS, et les pièges rencontrés.

---

## 5. Comment on travaille ici

Quatre règles, toutes nées d'un incident :

- **Une étape à la fois, validée avant la suivante.** On livre, on fait
  vérifier concrètement par le propriétaire, on expose les choix faits, et on
  attend son accord. Pas de grande livraison d'un bloc.
- **`next build` en local avant de pousser.** Vercel type-vérifie, `next dev`
  non : une erreur de typage ne se voit qu'au déploiement, donc trop tard.
  `npm run lint` et `npm test` aussi.
- **Un import montre avant d'écrire.** Tout écran qui dépose un fichier
  affiche d'abord une simulation — lignes retenues, lignes rejetées avec le
  motif — et n'écrit qu'après confirmation. Ces écrans envoient des emails à
  des familles ; aucun de ces emails ne se rattrape.
- **Aucune porte dérobée de développement.** Les pages qui montrent des
  données d'enfants répondent 404 sans session, en local comme en production.
  La tentation revient à chaque vérification ; c'est précisément pourquoi la
  règle est écrite.

Le dépôt est **entièrement en français** : interface, colonnes, fonctions,
commentaires, messages de commit. Les messages de commit ont un sujet court
puis un corps en prose qui explique **pourquoi** — ce que l'ancien comportement
faisait de travers, ce que le nouveau fait, et les garde-fous.

---

## 6. Ce qui n'a pas de filet : la base de production

**Il n'y a pas de PostgreSQL local** sur ce projet, et pas de base de
préproduction. Conséquences, à tenir pour acquises :

- une migration ne se découvre fausse qu'au `supabase db push`, **sur la base
  de production** ;
- il n'existe aucun test automatisé du SQL. `npm run verifier-base` lit la base
  telle qu'elle est et vérifie onze invariants — c'est tout ce qu'il y a ;
- donc : relire chaque migration à la main, la pousser, puis contrôler.

Dans la pratique, c'est **Paul [Paul]** qui lance les `db push` : les
changements de schéma sur une base qui porte des données d'enfants ne se
délèguent pas à un automate. Préparez la migration, expliquez-la, donnez-lui la
commande.

Une migration déjà poussée ne se modifie **jamais** : on en écrit une nouvelle
qui corrige la précédente. Le 07/12/2026, une contrainte posée le matin a dû
être corrigée l'après-midi par une seconde migration — c'est la bonne façon.

---

## 7. Ce que vous manipulez

Les données de ce service sont celles d'**enfants mineurs** : prénom, nom,
classe, établissement, réponses, résultats (§13). La clé `service_role`
contourne la RLS et ouvre la base entière, sans journalisation applicative.

Deux conséquences concrètes :

- ne sortez **jamais** de données réelles du système : pas d'export « pour
  déboguer », pas de copie dans un fichier de travail, pas de collage dans une
  conversation. Les fichiers de relecture produits par `scripts/` contiennent
  les réponses et ne se transmettent pas ;
- chaque consultation d'un dossier par un compte du personnel est enregistrée
  dans `journal_consultations`. Ce journal existe pour qu'on sache qui a ouvert
  le dossier d'un enfant. Ne le contournez pas, et ne supprimez pas un compte
  qui y figure — on **désactive** un compte, on ne le supprime pas.

---

## 8. L'état du projet, et les dossiers ouverts

Au **07/12/2026** :

| | |
|---|---|
| En ligne | <https://diagnostic.parkours.fr> |
| Contenu publié | mathématiques et français, entrée en 6ème |
| Usage réel | premier diagnostic passé le 07/12/2026 |
| Comptes | un administrateur (`stages@parkours.fr`), une famille |
| Invariants de base | 11 sur 11 au vert |
| Tests | 51, tous au vert |

Les neuf étapes du §16 sont livrées. Ont suivi : la réinitialisation du mot de
passe pour les trois rôles, et l'invitation des professeurs par fichier xlsx —
chacun crée son compte et choisit son mot de passe.

Trois dossiers restent ouverts, par ordre d'importance :

1. **L'étendue de l'accès professeur.** Un compte professeur lit aujourd'hui
   les diagnostics de **tous** les élèves de la plateforme, pas seulement des
   siens — c'est le modèle du §10, et il a été assumé tant qu'il y avait deux
   ou trois professeurs. Avec l'invitation en masse, la question est posée :
   faut-il restreindre par établissement ? La colonne
   `invitations_personnel.etablissement` est déjà recueillie pour que ce soit
   possible sans réinterroger les professeurs déjà inscrits. **À arbitrer avec
   Paul avant toute campagne large.**
2. **Un projet Supabase fantôme**, `oxyiowztnsegcyxuvzje`, créé par
   l'intégration Vercel et vide. À supprimer. Le bon projet, le seul, est
   `undhlqqpnzqinvpbengy` — se tromper des deux ferait travailler sur une base
   sans données en croyant que le site est cassé. C'est arrivé.
3. **La relecture juridique** des trois pages légales n'est pas faite ; elles
   portent un bandeau qui le dit, et il reste tant que ce n'est pas fait.

Enfin, les quatorze autres diagnostics (§17.3) restent à intégrer : c'est le
gros du travail de contenu à venir.
