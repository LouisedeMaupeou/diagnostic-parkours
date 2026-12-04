# Mise en ligne de diagnostic.parkours.fr

Étape 9 du §16. Ce document est la marche à suivre, dans l'ordre. Il est écrit
pour être relu dans six mois, quand il faudra redéployer sans se souvenir de
rien.

Trois choses ne peuvent être faites que par le titulaire des comptes, et elles
sont marquées **[vous]** : s'authentifier auprès de GitHub et de Vercel, et
publier des enregistrements DNS.

---

## 0. Avant de commencer : ce qui est déjà vrai

| Élément | État |
|---|---|
| Dépôt git local | 12 commits sur `main`, **jamais poussé** |
| Projet Supabase | `undhlqqpnzqinvpbengy`, région `eu-central-1`, schéma et RLS à jour |
| Contenu en base | mathématiques 6ème **publié**, français 6ème **en relecture** (31 questions) |
| Compte administrateur | `stages@parkours.fr`, rôle `admin` |
| Resend — `admissible.parkours.fr` | **verified** |
| Resend — `diagnostic.parkours.fr` | **verified** le 03/12/2026 — les trois enregistrements sont posés chez OVH et contrôlés, et un envoi réel depuis `diagnostic@diagnostic.parkours.fr` a été accepté |
| DNS `diagnostic.parkours.fr` | les quatre entrées sont posées (OVH, `ns11.ovh.net`) ; le CNAME pointe sur `e2f109d959f25b24.vercel-dns-017.com` |
| **Le site est en ligne** | <https://diagnostic.parkours.fr> répond depuis le 04/12/2026, recette de bout en bout passée (§6) |

Contrôle en une commande, avant tout le reste :

```powershell
npm run verifier-prod
npm run verifier-base
```

Le premier dit si la configuration locale suffirait à un déploiement de
production ; le second relit la base distante et vérifie ses dix invariants.

---

## 1. Pousser le dépôt **[vous]**

Le dépôt n'est sur aucun serveur. GitHub n'est pas indispensable — Vercel sait
déployer depuis un dossier — mais sans lui il n'y a ni historique partagé, ni
déploiement automatique à chaque commit, ni sauvegarde.

```powershell
gh auth login
```

Puis, une fois authentifié :

```powershell
gh repo create diagnostic-parkours --private --source=. --remote=origin --push
```

Dépôt **privé** : il ne contient aucun secret (`.env.local` est ignoré), mais
il contient les corrigés des diagnostics.

---

## 2. Créer le projet Vercel **[vous]**

```powershell
npx vercel login
npx vercel link
```

Puis les variables d'environnement. **Sept**, et pas une de plus :

| Variable | Valeur | Secret |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://undhlqqpnzqinvpbengy.supabase.co` | non |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API | non |
| `SUPABASE_SERVICE_ROLE_KEY` | idem, clé `service_role` | **oui** |
| `RESEND_API_KEY` | la clé du compte Resend partagé avec admissible | **oui** |
| `EMAIL_EXPEDITEUR` | `Diagnostic Parkours <diagnostic@admissible.parkours.fr>` au départ, puis `…@diagnostic.parkours.fr` une fois l'étape 4 faite | non |
| `NEXT_PUBLIC_SITE_URL` | `https://diagnostic.parkours.fr` | non |
| `CLE_JETONS` | la même valeur que `.env.local` | **oui** |

`SUPABASE_DB_PASSWORD` **ne doit pas** être posée sur Vercel : elle ne sert
qu'aux scripts de migration, lancés depuis un poste. Une clé qui ne sert à
rien en production est une clé de plus à voler.

> **`CLE_JETONS` ne se change jamais** une fois que de vraies invitations sont
> parties. Les jetons des liens en sont dérivés (§8.2) : la changer
> transformerait d'un coup tous les liens reçus par les familles en liens
> morts.

Les sept variables sont exigées au build : s'il en manque une, le déploiement
est **refusé** plutôt que de partir avec une fonction muette (`src/lib/env.ts`).
C'est voulu — mieux vaut un déploiement en échec qu'une famille qui n'a jamais
reçu son lien.

```powershell
npx vercel --prod
```

---

### Un réglage à ne pas manquer : la protection de déploiement

Settings → **Deployment Protection** → *Vercel Authentication*. Trois valeurs
possibles, et l'une d'elles ferme le site aux familles :

| Réglage | Conséquence |
|---|---|
| **Standard Protection** | préproductions protégées, **domaine public ouvert** — c'est ce qu'il faut, et c'est ce qui est configuré |
| Only Preview Deployments | équivalent ici |
| **All Deployments** | ☠️ une famille qui ouvre son lien de diagnostic tombe sur une page de connexion Vercel |

Ce réglage ne se voit pas : le site répond parfaitement quand on est connecté
à Vercel, et renvoie une page de connexion à tous les autres. Celui qui déploie
est précisément celui qui ne peut pas s'en apercevoir. À vérifier depuis une
fenêtre de navigation privée, ou en demandant à quelqu'un d'autre d'ouvrir le
lien.

## 3. Brancher le domaine **[vous]**

Dans Vercel, ajouter le domaine `diagnostic.parkours.fr` au projet. Vercel
affiche alors **un enregistrement CNAME** à poser dans la zone `parkours.fr` —
sa valeur est propre au projet. Pour comparaison, le site frère pointe
aujourd'hui sur `8460c6ae8dceeef6.vercel-dns-017.com` ; celui du diagnostic
sera différent.

| Type | Nom | Valeur |
|---|---|---|
| CNAME | `diagnostic` | *(celle que Vercel affiche)* |

---

## 4. Vérifier le domaine d'expédition Resend — ✅ fait le 03/12/2026

> Les trois enregistrements ci-dessous sont posés chez OVH, leur valeur a été
> contrôlée, la vérification Resend est passée, et un envoi réel depuis
> `diagnostic@diagnostic.parkours.fr` a été accepté. Il reste à poser
> `EMAIL_EXPEDITEUR=Diagnostic Parkours <diagnostic@diagnostic.parkours.fr>`
> **sur Vercel** et à redéployer ; c'est déjà fait dans `.env.local`.
>
> Conservé pour mémoire, et pour le jour où il faudra recommencer.

Trois enregistrements, dans la zone `parkours.fr`. Les noms sont **relatifs**
à la zone ; si le registrar demande le nom complet, ajouter `.parkours.fr`.

| Type | Nom | Valeur |
|---|---|---|
| TXT | `resend._domainkey.diagnostic` | `p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQCwbgtwxqr86N04PGWdP1D69p3+wCSXroEwsloWvBKCTB0hSjE17cdeyULqovvP5TqMr5N+VtRw2ULvDU7FchMH68mhG6GdYZ82+uRm5VNZxJEaKdwup/Ph01AviEb7ZBcZJ1tpNO7zmG6zM0IbFxa76RH9hE7kBjMUSPGIcnXM1wIDAQAB` |
| CNAME | `rsend.diagnostic` | `rsend-euw1.forge.rmta.net.` |
| CNAME | `send.diagnostic` | `send.forge.rmta.net.` |

Puis, dans Resend, cliquer **Verify** sur `diagnostic.parkours.fr`. Une fois le
domaine `verified`, remplacer `EMAIL_EXPEDITEUR` sur Vercel par :

```
Diagnostic Parkours <diagnostic@diagnostic.parkours.fr>
```

et redéployer. Tant que ce n'est pas fait, les invitations partent de
`diagnostic@admissible.parkours.fr` : elles arrivent, mais elles annoncent le
mauvais service à la famille.

Le domaine `parkours.fr` lui-même est en échec dans Resend. Ce n'est pas
bloquant — c'est précisément pour cela qu'admissible expédie depuis un
sous-domaine — mais cela mérite d'être réglé un jour.

---

## 5. Changer les secrets qui ont traîné **[vous]**

Trois valeurs ont circulé pendant le développement et ne doivent pas protéger
un service en ligne :

1. **le mot de passe de la base Supabase** — Project Settings → Database →
   Reset database password ; puis mettre à jour `.env.local` ;
2. **le mot de passe de `stages@parkours.fr`** — bouton « Nouveau mot de
   passe » sur `/admin/comptes`, une fois connecté ;
3. tout compte professeur créé pendant les essais — même bouton, ou
   désactivation.

---

## 6. Recette en production — ✅ passée le 04/12/2026

Résultat : l'accueil répond ; `/health`, `/professeur` et les trois écrans
`/admin` renvoient **404** à un inconnu ; `robots.txt` et `sitemap.xml` sont
conformes et le sitemap ne liste que le diagnostic réellement ouvert ; les six
en-têtes de sécurité sont en place ; le français 6ème s'annonce fermé et le
maths sert son formulaire. Une campagne a été envoyée, **l'email délivré**
depuis `diagnostic@diagnostic.parkours.fr`, le lien a ouvert le diagnostic avec
le prénom pré-rempli, la passation a été soumise, le bilan affiché, le PDF
produit (60 Ko), la fiche professeur ouverte et **la consultation journalisée**,
l'export xlsx téléchargé avec ses 20 colonnes, puis la passation supprimée
depuis la fiche (§13). Les données de recette ont été effacées.

Deux pièges rencontrés, notés pour la prochaine fois :

- **l'intégration Vercel↔Supabase** avait posé ses propres variables et créé
  une base vide ; la production lisait celle-là, et annonçait le diagnostic de
  maths « en cours de relecture » alors qu'il était publié chez nous. Vercel
  refusant de *créer* une variable qui existe déjà, il faut **modifier** les
  valeurs existantes plutôt que tenter de les recréer ;
- `NEXT_PUBLIC_SITE_URL` et `NEXT_PUBLIC_SUPABASE_URL` se ressemblent assez
  pour qu'on mette l'une à la place de l'autre. Le symptôme est lisible de
  l'extérieur : `robots.txt` et `sitemap.xml` annoncent alors la mauvaise
  adresse, et **tous les liens envoyés par email pointeraient vers elle**.

À refaire, dans l'ordre, sur le site en ligne :

- [ ] `/` s'affiche, la grille des 16 diagnostics est là, deux sont ouverts ;
- [ ] `/health` répond **404** à un visiteur anonyme, et s'ouvre pour
      `stages@parkours.fr` — tous les voyants au vert ;
- [ ] `/robots.txt` interdit `/d/`, `/passation/`, `/professeur`, `/admin`,
      `/mes-diagnostics` ; `/sitemap.xml` ne liste que les pages publiques et
      les diagnostics réellement ouverts ;
- [ ] une campagne d'une seule adresse — **la vôtre** — part depuis
      `/admin/campagnes` ; l'email arrive, l'expéditeur est le bon, le lien
      fonctionne ;
- [ ] le diagnostic se passe sur un téléphone, du début à la fin (§6.2 : c'est
      le vrai terrain, les élèves de CM2 le passent sur le téléphone de leurs
      parents) ;
- [ ] le bilan s'affiche, le PDF se télécharge et dit la même chose que
      l'écran ;
- [ ] le parcours libre : diagnostic sans compte, création du compte à la fin,
      bilan, `/mes-diagnostics` ;
- [ ] `/professeur` retrouve l'élève par son prénom ; la fiche s'ouvre et la
      consultation est journalisée ;
- [ ] l'export xlsx du suivi se télécharge et s'ouvre dans un tableur ;
- [ ] puis **effacer les données de cette recette** depuis la fiche élève
      (§13).

---

## 7. Ce qui reste, et qui n'est pas technique

- **Faire relire les trois pages légales** par un conseil, et compléter les
  passages entre crochets (§13). Elles sont en trame non validée, et la page le
  dit en haut.
- **Faire relire le diagnostic de mathématiques 6ème.** Il est publié à titre
  provisoire depuis l'étape 2, pour que le reste puisse être développé et
  testé. Ses explications ont été rédigées hors du corrigé d'origine.
- **Relire les 31 questions du français 6ème**, puis
  `npm run importer-diagnostic -- contenu/francais-6e-v1.json --publier`.
  Tant que ce n'est pas fait, le sujet reste fermé aux élèves, même publié.
- **Arbitrer « De magnifiques fleurs rouges » / « Des magnifiques fleurs
  rouges »** : le corrigé d'origine donne la seconde, la première est plus
  correcte. Les deux sont acceptées aujourd'hui.
- **Intégrer les quatorze diagnostics manquants** (§17.3).

---

## 8. Une politique de sécurité des contenus

Les en-têtes posés aujourd'hui (`next.config.ts`) ferment les détournements
les plus simples : `base-uri`, `object-src`, `frame-ancestors`, `form-action`,
plus HSTS sur deux ans. Il manque une politique sur les **scripts**, qui
demande des nonces sur tout le rendu de Next et un peu de soin avec le script
SheetJS chargé depuis son CDN (lui-même déjà contrôlé par son empreinte
SHA-384). C'est un chantier à part, à mener une fois le service en ligne et
observé, pas à glisser dans un déploiement.
