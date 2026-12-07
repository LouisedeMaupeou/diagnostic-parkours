import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { seDeconnecter } from "@/app/connexion/actions";
import { Entete } from "@/components/marque";
import { PiedDePage } from "@/components/pied-de-page";
import { estAdmin, estPersonnel } from "@/lib/acces.ts";
import {
  LONGUEUR_MINIMALE_RECHERCHE,
  rechercherPassations,
} from "@/lib/personnel.ts";
import {
  matiere as trouverMatiere,
  niveau as trouverNiveau,
} from "@/lib/referentiel.ts";

/**
 * Accès professeur (§10) : une barre de recherche, et une liste de résultats.
 *
 * Le formulaire est en **GET**, sans JavaScript : la recherche est dans
 * l'URL, donc rechargeable, partageable entre deux professeurs, et le bouton
 * « retour » du navigateur ramène à la liste précédente au lieu de la vider.
 * Un champ de recherche instantané aurait coûté une requête par frappe sur
 * des données d'enfants ; ce n'est pas un bon échange.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Recherche d'un élève — Diagnostic Parkours",
  robots: { index: false, follow: false },
};

const dateCourte = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
  });

export default async function PageProfesseur({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    supprime?: string;
    motdepasse?: string;
    bienvenue?: string;
  }>;
}) {
  // Pas de porte dérobée de développement : la fiche d'un élève contient les
  // réponses d'un enfant (§10, §13).
  if (!(await estPersonnel())) notFound();

  const { q, supprime, motdepasse, bienvenue } = await searchParams;
  const terme = (q ?? "").trim();
  const chercheVraiment = terme.length >= LONGUEUR_MINIMALE_RECHERCHE;
  const resultats = await rechercherPassations(terme);
  const admin = await estAdmin();

  return (
    <div className="mx-auto flex w-full max-w-[940px] flex-1 flex-col px-[22px]">
      <Entete
        droite={
          <div className="flex items-center gap-3">
            {admin && (
              <Link
                href="/admin/campagnes"
                className="text-sm font-bold text-primaire no-underline hover:underline"
              >
                Campagnes
              </Link>
            )}
            <form action={seDeconnecter}>
              <button
                type="submit"
                className="cursor-pointer rounded-full border-2 border-ligne px-5 py-2.5 text-sm font-bold text-encre transition hover:bg-fond-doux"
              >
                Se déconnecter
              </button>
            </form>
          </div>
        }
      />

      <main className="flex-1 py-6">
        {bienvenue && (
          <div className="rounded-carte mb-6 border-2 border-[color:var(--color-maitrise)] bg-[color:var(--color-maitrise)]/10 p-5 text-sm text-encre">
            <p className="mb-1 font-extrabold">Votre accès est ouvert.</p>
            <p>
              Cherchez un élève par son prénom, son nom, son établissement ou
              l&apos;adresse email de son parent. Les dossiers sont en lecture
              seule et chaque consultation est enregistrée à votre nom.
            </p>
          </div>
        )}

        {motdepasse === "change" && (
          <p className="rounded-carte mb-6 border-2 border-[color:var(--color-maitrise)] bg-[color:var(--color-maitrise)]/10 p-4 text-sm font-bold text-encre">
            Votre mot de passe est enregistré.
          </p>
        )}

        {supprime && (
          <p className="rounded-carte mb-6 border-2 border-ligne bg-fond-doux p-4 text-sm font-bold text-encre">
            {supprime === "eleve"
              ? "L'élève et tous ses diagnostics ont été supprimés définitivement (§13)."
              : "Le diagnostic a été supprimé définitivement (§13)."}
          </p>
        )}

        <h1 className="mb-2 text-[clamp(1.7rem,4vw,2.4rem)] font-black">
          Retrouver un élève
        </h1>
        <p className="mb-6 max-w-[64ch] text-sm text-texte">
          Par prénom, par nom, par établissement, ou par l&apos;adresse email
          du parent. Les accents et les majuscules n&apos;ont pas
          d&apos;importance.
        </p>

        <form action="/professeur" method="get" className="mb-8 flex flex-wrap gap-3">
          <label htmlFor="q" className="sr-only">
            Prénom, nom, établissement ou email du parent
          </label>
          <input
            id="q"
            name="q"
            type="search"
            defaultValue={terme}
            placeholder="Léa, Dupont, Jules Ferry…"
            autoComplete="off"
            className="min-w-[260px] flex-1 rounded-full border-2 border-ligne bg-white px-6 py-3.5 text-base text-encre outline-none focus:border-primaire"
          />
          <button
            type="submit"
            className="cursor-pointer rounded-full bg-primaire px-8 py-3.5 text-base font-extrabold text-white transition hover:bg-primaire-fonce"
          >
            Chercher
          </button>
        </form>

        <h2 className="mb-3 text-lg font-extrabold text-encre">
          {chercheVraiment
            ? `${resultats.length} résultat${resultats.length > 1 ? "s" : ""} pour « ${terme} »`
            : "Les derniers diagnostics passés"}
        </h2>
        {!chercheVraiment && terme.length > 0 && (
          <p className="mb-3 text-sm text-texte">
            Deux lettres au minimum pour lancer une recherche.
          </p>
        )}

        {resultats.length === 0 ? (
          <div className="rounded-carte border-2 border-ligne bg-white/80 p-6 text-sm">
            {chercheVraiment ? (
              <>
                <p className="mb-2 font-bold text-encre">
                  Aucun élève ne correspond.
                </p>
                <p>
                  Essayez le prénom seul, ou le nom seul — la recherche porte
                  sur l&apos;un <em>ou</em>{" "}l&apos;autre, pas sur les deux
                  ensemble.
                </p>
              </>
            ) : (
              <p>
                Aucun diagnostic n&apos;a encore été passé. Les liens
                d&apos;invitation se créent depuis l&apos;écran des campagnes.
              </p>
            )}
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {resultats.map((r) => {
              const m = trouverMatiere(r.matiere);
              const n = trouverNiveau(r.niveau);
              const pourcentage =
                r.score !== null && r.scoreMax
                  ? Math.round((r.score / r.scoreMax) * 100)
                  : null;

              return (
                <li
                  key={r.passationId}
                  className="rounded-carte border-2 border-ligne bg-white/80"
                >
                  <Link
                    href={`/professeur/passation/${r.passationId}`}
                    className="flex flex-wrap items-center justify-between gap-4 p-5 no-underline"
                  >
                    <div className="min-w-[220px]">
                      <p className="text-lg font-extrabold text-encre">
                        {r.elevePrenom} {r.eleveNom}
                      </p>
                      <p className="text-sm text-texte">
                        {m?.libelle ?? r.matiere} —{" "}
                        {n?.libelleLong ?? r.niveau}
                        {r.classe ? ` · ${r.classe}` : ""}
                        {r.etablissement ? ` · ${r.etablissement}` : ""}
                      </p>
                      {r.emailParent && (
                        <p className="text-xs text-texte">{r.emailParent}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-6">
                      {r.statut === "soumise" ? (
                        <>
                          <div className="text-right">
                            <p className="text-xl font-black text-encre">
                              {pourcentage}&nbsp;%
                            </p>
                            <p className="text-xs text-texte">
                              le {dateCourte(r.soumiseLe!)}
                            </p>
                          </div>
                          <span className="text-sm font-extrabold text-primaire">
                            Voir la fiche →
                          </span>
                        </>
                      ) : (
                        <span className="rounded-full bg-ligne px-3 py-1 text-xs font-extrabold text-texte">
                          {r.statut === "en_cours"
                            ? `commencé le ${dateCourte(r.commenceeLe)}, pas terminé`
                            : "abandonné"}
                        </span>
                      )}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}

        <p className="mt-8 max-w-[64ch] text-xs text-texte">
          Ces pages contiennent les réponses d&apos;enfants. Chaque
          consultation d&apos;une fiche est enregistrée, avec le compte qui
          l&apos;a ouverte et la date (§10).
        </p>
      </main>

      <PiedDePage />
    </div>
  );
}
