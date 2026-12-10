import "server-only";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { acceSanteAutorise } from "@/lib/acces";
import { MATIERES, NIVEAUX } from "@/lib/referentiel";

// Page de contrôle d'infrastructure, outil de vérification de fin d'étape.
// Rien n'est mis en cache : l'intérêt est de refléter l'état réel de la base au
// moment où on la regarde.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "État du système — Diagnostic Parkours",
  robots: { index: false, follow: false },
};

type Etat = "ok" | "ko" | "attention";
type Voyant = { titre: string; etat: Etat; detail: string };

// Tables attendues après application des migrations (§4, §6, §8, §12). Une
// table absente ici signale une migration non appliquée — et c'est exactement
// ce décalage entre le code et la base qui se paie le plus cher.
const TABLES_CLES = [
  "matieres",
  "niveaux",
  "diagnostics",
  "parties",
  "questions",
  "options",
  "champs",
  "elements_ordre",
  "competences",
  "questions_competences",
  "profils",
  "eleves",
  "administrateurs_autorises",
  "campagnes",
  "invitations",
  "passations",
  "reponses",
  "resultats_competences",
  "objectifs",
  "journal_consultations",
  "chantiers",
  "resultats_chantiers",
] as const;

/** Compte les lignes d'une table sans les rapatrier (head + count exact). */
async function compter(db: SupabaseClient, table: string) {
  const { count, error } = await db
    .from(table)
    .select("*", { count: "exact", head: true });
  if (error) throw new Error(error.message);
  return count ?? 0;
}

/**
 * Version déployée : commit, branche et message.
 *
 * Ce voyant répond à la question qui revient à chaque mise en ligne — « quel
 * code tourne en ce moment ? ». Un écran qui semble ne pas avoir changé est
 * presque toujours un déploiement en retard.
 */
function voyantVersion(): Voyant {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA;
  const branche = process.env.VERCEL_GIT_COMMIT_REF;
  const message = process.env.VERCEL_GIT_COMMIT_MESSAGE;

  if (!sha) {
    return {
      titre: "Version déployée",
      etat: "attention",
      detail:
        "Aucune information de déploiement : ce serveur tourne en local, le code affiché est celui du dossier de travail.",
    };
  }

  return {
    titre: "Version déployée",
    etat: "ok",
    detail:
      `Commit ${sha.slice(0, 7)}${branche ? ` sur ${branche}` : ""}` +
      (message ? ` — « ${message.split(/\r?\n/)[0]} »` : ""),
  };
}

async function construireVoyants(): Promise<Voyant[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const clePub = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const cleSecrete = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  const voyants: Voyant[] = [voyantVersion()];

  // 1 — Configuration : présence et format des trois variables. Les nouvelles
  // clés Supabase (sb_publishable_ / sb_secret_) comme les anciennes (JWT eyJ…)
  // sont acceptées ; on signale un format inattendu sans bloquer.
  {
    const manquantes = [
      ["NEXT_PUBLIC_SUPABASE_URL", url],
      ["NEXT_PUBLIC_SUPABASE_ANON_KEY", clePub],
      ["SUPABASE_SERVICE_ROLE_KEY", cleSecrete],
    ]
      .filter(([, v]) => !v)
      .map(([n]) => n);

    if (manquantes.length > 0) {
      voyants.push({
        titre: "Configuration (.env.local)",
        etat: "ko",
        detail: `Variable(s) absente(s) : ${manquantes.join(", ")}.`,
      });
    } else {
      const formatDouteux: string[] = [];
      if (!/^https:\/\/.+\.supabase\.co\/?$/.test(url!))
        formatDouteux.push("URL");
      if (!/^(sb_publishable_|eyJ)/.test(clePub!))
        formatDouteux.push("clé publiable");
      if (!/^(sb_secret_|eyJ)/.test(cleSecrete!))
        formatDouteux.push("clé secrète");

      voyants.push({
        titre: "Configuration (.env.local)",
        etat: formatDouteux.length > 0 ? "attention" : "ok",
        detail:
          formatDouteux.length > 0
            ? `Trois variables présentes, format inattendu : ${formatDouteux.join(", ")}.`
            : "Trois variables présentes et au format attendu.",
      });
    }
  }

  // 2 — Connexion au projet avec la clé publiable. La passerelle valide la clé
  // avant de servir /auth/v1/health : 200 prouve que l'URL est joignable et la
  // clé acceptée. On ne lit aucune table — `anon` n'a aucun droit (§12).
  if (url && clePub) {
    try {
      const reponse = await fetch(`${url.replace(/\/$/, "")}/auth/v1/health`, {
        headers: { apikey: clePub },
        cache: "no-store",
      });
      voyants.push({
        titre: "Connexion au projet (clé publiable)",
        etat: reponse.ok ? "ok" : "ko",
        detail: reponse.ok
          ? "Le projet répond et accepte la clé publiable."
          : `Le serveur a répondu ${reponse.status} : clé publiable rejetée ou projet injoignable.`,
      });
    } catch (e) {
      voyants.push({
        titre: "Connexion au projet (clé publiable)",
        etat: "ko",
        detail: `Projet injoignable : ${(e as Error).message}.`,
      });
    }
  } else {
    voyants.push({
      titre: "Connexion au projet (clé publiable)",
      etat: "ko",
      detail: "URL ou clé publiable absente — connexion non testée.",
    });
  }

  // Client service_role partagé par les voyants suivants. Contourne la RLS.
  const admin =
    url && cleSecrete
      ? createClient(url, cleSecrete, {
          auth: { autoRefreshToken: false, persistSession: false },
        })
      : null;

  // 3 — La clé secrète contourne bien la RLS. `questions` est fermée à tout le
  // monde (§4.2) : la lire prouve que la clé est bien une clé secrète et non la
  // publiable.
  if (admin) {
    try {
      const n = await compter(admin, "questions");
      voyants.push({
        titre: "Clé service_role (accès serveur)",
        etat: "ok",
        detail: `Lecture de « questions » autorisée : la RLS est contournée (${n} questions).`,
      });
    } catch (e) {
      voyants.push({
        titre: "Clé service_role (accès serveur)",
        etat: "ko",
        detail: `Lecture refusée : ${(e as Error).message}. La clé n'est pas une clé secrète valide.`,
      });
    }
  } else {
    voyants.push({
      titre: "Clé service_role (accès serveur)",
      etat: "ko",
      detail: "Clé secrète absente — accès serveur non testé.",
    });
  }

  // 4 — Schéma appliqué : les tables clés des migrations existent.
  if (admin) {
    const manquantes: string[] = [];
    for (const table of TABLES_CLES) {
      try {
        await compter(admin, table);
      } catch {
        manquantes.push(table);
      }
    }
    voyants.push({
      titre: "Schéma appliqué (migrations)",
      etat: manquantes.length === 0 ? "ok" : "ko",
      detail:
        manquantes.length === 0
          ? `Les ${TABLES_CLES.length} tables du schéma répondent.`
          : `Table(s) absente(s) : ${manquantes.join(", ")}. Lancer « npx supabase db push ».`,
    });
  } else {
    voyants.push({
      titre: "Schéma appliqué (migrations)",
      etat: "ko",
      detail: "Clé secrète absente — schéma non testé.",
    });
  }

  // 5 — Référentiels : les codes de matières et de niveaux sont écrits à la
  // fois en TypeScript et en base (§3, cf. src/lib/referentiel.ts). Ce voyant
  // existe pour que la duplication ne dérive jamais en silence.
  if (admin) {
    try {
      const { data: mBase, error: eM } = await admin
        .from("matieres")
        .select("code");
      if (eM) throw new Error(eM.message);
      const { data: nBase, error: eN } = await admin
        .from("niveaux")
        .select("code");
      if (eN) throw new Error(eN.message);

      const ecarts = [
        ...ecart(
          "matières",
          MATIERES.map((m) => m.code),
          (mBase ?? []).map((m) => m.code as string),
        ),
        ...ecart(
          "niveaux",
          NIVEAUX.map((n) => n.code),
          (nBase ?? []).map((n) => n.code as string),
        ),
      ];

      voyants.push({
        titre: "Référentiels TypeScript / base",
        etat: ecarts.length === 0 ? "ok" : "ko",
        detail:
          ecarts.length === 0
            ? `${MATIERES.length} matières et ${NIVEAUX.length} niveaux, identiques de part et d'autre.`
            : ecarts.join(" "),
      });
    } catch (e) {
      voyants.push({
        titre: "Référentiels TypeScript / base",
        etat: "ko",
        detail: `Lecture impossible : ${(e as Error).message}.`,
      });
    }
  }

  // 6 — Contenu : ce qui est importé et ce qui attend une relecture (§4.4).
  if (admin) {
    try {
      const { data: diagnostics, error } = await admin
        .from("diagnostics")
        .select("matiere, niveau, publie");
      if (error) throw new Error(error.message);

      const total = diagnostics?.length ?? 0;
      const publies = (diagnostics ?? []).filter((d) => d.publie).length;
      const { count: nbAVerifier, error: eQ } = await admin
        .from("questions")
        .select("*", { count: "exact", head: true })
        .eq("statut", "a_verifier");
      if (eQ) throw new Error(eQ.message);
      const aVerifier = nbAVerifier ?? 0;

      voyants.push({
        titre: "Contenu des diagnostics",
        etat: total === 0 ? "attention" : "ok",
        detail:
          total === 0
            ? "Aucun diagnostic en base : c'est l'état attendu à la fin de l'étape 1, l'import des sujets vient à l'étape 2."
            : `${total} diagnostic(s) en base, dont ${publies} publié(s). ${aVerifier} question(s) en attente de relecture.`,
      });
    } catch (e) {
      voyants.push({
        titre: "Contenu des diagnostics",
        etat: "ko",
        detail: `${(e as Error).message}.`,
      });
    }
  }

  return voyants;
}

/** Décrit en français l'écart entre deux listes de codes. */
function ecart(quoi: string, attendus: readonly string[], enBase: string[]) {
  const manquants = attendus.filter((c) => !enBase.includes(c));
  const enTrop = enBase.filter((c) => !attendus.includes(c));
  const messages: string[] = [];
  if (manquants.length)
    messages.push(`${quoi} absentes de la base : ${manquants.join(", ")}.`);
  if (enTrop.length)
    messages.push(`${quoi} en base mais inconnues du code : ${enTrop.join(", ")}.`);
  return messages;
}

const COULEUR: Record<Etat, string> = {
  ok: "#16a34a",
  attention: "var(--color-soleil)",
  ko: "var(--color-negatif)",
};
const LIBELLE: Record<Etat, string> = {
  ok: "OK",
  attention: "À vérifier",
  ko: "En échec",
};

export default async function PageSante() {
  // En production, réservée à un administrateur connecté ; ailleurs, ouverte
  // (§11, cf. src/lib/acces.ts).
  if (!(await acceSanteAutorise())) notFound();

  const voyants = await construireVoyants();
  const nbOk = voyants.filter((v) => v.etat === "ok").length;
  const global: Etat = voyants.some((v) => v.etat === "ko")
    ? "ko"
    : voyants.some((v) => v.etat === "attention")
      ? "attention"
      : "ok";

  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-1 flex-col px-4 sm:px-6">
      <header className="py-5">
        <span className="text-[1.4rem] leading-none font-black tracking-tight text-encre">
          Diagnostic<span className="text-primaire">.</span>
        </span>
      </header>

      <main className="flex-1 py-8">
        <h1 className="mb-1 text-[clamp(1.6rem,4vw,2.2rem)] font-black">
          État du système
        </h1>
        <p className="mb-6 text-sm text-texte">
          Contrôle d&apos;infrastructure — {nbOk}/{voyants.length} voyants au
          vert.
        </p>

        <div
          className="rounded-carte mb-6 flex items-center gap-3 border-2 p-4"
          style={{
            borderColor: COULEUR[global],
            backgroundColor: `color-mix(in srgb, ${COULEUR[global]} 10%, transparent)`,
          }}
        >
          <span
            className="inline-block h-3.5 w-3.5 shrink-0 rounded-full"
            style={{ backgroundColor: COULEUR[global] }}
          />
          <span className="font-bold text-encre">
            {global === "ok"
              ? "Tout est opérationnel."
              : global === "attention"
                ? "Opérationnel, un point à vérifier."
                : "Un ou plusieurs contrôles ont échoué."}
          </span>
        </div>

        <ul className="flex flex-col gap-3">
          {voyants.map((v, i) => (
            <li
              key={i}
              className="rounded-carte flex items-start gap-3 border-2 border-ligne bg-white/70 p-4"
            >
              <span
                className="mt-1 inline-block h-3.5 w-3.5 shrink-0 rounded-full"
                style={{ backgroundColor: COULEUR[v.etat] }}
                aria-hidden
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-bold text-encre">{v.titre}</span>
                  <span
                    className="text-xs font-bold"
                    style={{ color: COULEUR[v.etat] }}
                  >
                    {LIBELLE[v.etat]}
                  </span>
                </div>
                <p className="text-sm text-texte">{v.detail}</p>
              </div>
            </li>
          ))}
        </ul>

        <p className="mt-6 text-xs text-texte">
          Rechargée à chaque visite (aucun cache), non indexée, non liée depuis
          le site. En production, réservée aux administrateurs.
        </p>
      </main>
    </div>
  );
}
