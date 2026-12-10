import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";

import { seDeconnecter } from "@/app/connexion/actions";
import { BoutonLien } from "@/components/bouton";
import { Entete } from "@/components/marque";
import { PiedDePage } from "@/components/pied-de-page";
import { mesDiagnostics, utilisateurCourant } from "@/lib/comptes.ts";
import { matiere as trouverMatiere, niveau as trouverNiveau } from "@/lib/referentiel.ts";

/**
 * L'espace famille (§9.5) : les diagnostics passés par ses enfants, leurs
 * bilans, et de quoi en lancer un autre.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mes diagnostics — Parkours",
  robots: { index: false, follow: false },
};

export default async function PageMesDiagnostics({
  searchParams,
}: {
  searchParams: Promise<{ confirmation?: string; motdepasse?: string }>;
}) {
  const utilisateur = await utilisateurCourant();
  if (!utilisateur) redirect("/connexion");

  const { confirmation, motdepasse } = await searchParams;
  const diagnostics = await mesDiagnostics();

  return (
    <div className="mx-auto flex w-full max-w-[820px] flex-1 flex-col px-[22px]">
      <Entete
        droite={
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/nouveau-mot-de-passe"
              className="text-sm font-bold text-primaire no-underline hover:underline"
            >
              Mot de passe
            </Link>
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
        {motdepasse === "change" && (
          <p className="rounded-carte mb-6 border-2 border-[color:var(--color-maitrise)] bg-[color:var(--color-maitrise)]/10 p-4 text-sm font-bold text-encre">
            Votre mot de passe est enregistré.
          </p>
        )}

        {confirmation === "ok" && (
          <p className="rounded-carte mb-6 border-2 border-[color:var(--color-maitrise)] bg-[color:var(--color-maitrise)]/10 p-4 text-sm font-bold text-encre">
            Votre adresse est confirmée. Vous pourrez vous reconnecter quand
            vous voudrez.
          </p>
        )}

        <h1 className="mb-2 text-[clamp(1.7rem,4vw,2.4rem)] font-black">
          Mes diagnostics
        </h1>
        <p className="mb-8 max-w-[62ch] text-sm text-texte">
          Les diagnostics passés par vos enfants et leurs bilans. Les bilans
          sont figés : ils ne changeront plus.
        </p>

        {diagnostics.length === 0 ? (
          <div className="rounded-carte border-2 border-ligne bg-white/80 p-6">
            <p className="mb-4">
              Aucun diagnostic rattaché à ce compte pour l&apos;instant.
            </p>
            <BoutonLien href="/#choisir">Choisir un diagnostic</BoutonLien>
          </div>
        ) : (
          <ul className="mb-10 flex flex-col gap-3">
            {diagnostics.map((d) => {
              const m = trouverMatiere(d.matiere);
              const n = trouverNiveau(d.niveau);
              const pourcentage =
                d.score !== null && d.scoreMax ? Math.round((d.score / d.scoreMax) * 100) : null;

              return (
                <li
                  key={d.passationId}
                  className="rounded-carte flex flex-wrap items-center justify-between gap-4 border-2 border-ligne bg-white/80 p-5"
                >
                  <div>
                    <p className="text-lg font-extrabold text-encre">
                      {d.elevePrenom} {d.eleveNom}
                    </p>
                    <p className="text-sm text-texte">
                      {m?.libelle ?? d.matiere} — {n?.libelleLong ?? d.niveau}
                      {d.soumiseLe
                        ? ` · passé le ${new Date(d.soumiseLe).toLocaleDateString("fr-FR")}`
                        : " · commencé, pas encore terminé"}
                    </p>
                  </div>

                  <div className="flex items-center gap-5">
                    {d.statut === "soumise" && pourcentage !== null && (
                      <div className="text-right">
                        <p className="text-xl font-black text-encre">
                          {pourcentage} %
                        </p>
                        <p className="text-xs text-texte">
                          {d.aTravailler.unite === "chantier"
                            ? `${d.aTravailler.nombre} chantier${d.aTravailler.nombre > 1 ? "s" : ""} à travailler en priorité`
                            : `${d.aTravailler.nombre} chapitre${d.aTravailler.nombre > 1 ? "s" : ""} à revoir`}
                        </p>
                      </div>
                    )}
                    {d.statut === "soumise" ? (
                      <Link
                        href={`/passation/${d.passationId}/resultat`}
                        className="inline-flex cursor-pointer items-center rounded-full bg-primaire px-6 py-3 text-sm font-extrabold text-white no-underline transition hover:bg-primaire-fonce"
                      >
                        Voir le bilan
                      </Link>
                    ) : (
                      <span className="text-sm text-texte">
                        Reprise possible depuis l&apos;appareil utilisé
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <section className="rounded-carte border-2 border-ligne bg-white/70 px-6 py-6">
          <h2 className="mb-2 text-lg font-extrabold">Passer un autre diagnostic</h2>
          <p className="mb-4 max-w-[62ch] text-sm">
            Dans l&apos;autre matière, ou à un autre niveau. Le bilan viendra
            rejoindre ceux de cette page.
          </p>
          <BoutonLien href="/#choisir" variante="discret">
            Choisir un diagnostic
          </BoutonLien>
        </section>
      </main>

      <PiedDePage />
    </div>
  );
}
