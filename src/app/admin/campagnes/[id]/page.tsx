import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { relancerCampagne } from "../actions";
import { EnteteAdmin } from "@/components/entete-admin";
import { ExportSuivi } from "@/components/export-suivi";
import { accesAdministrationAutorise } from "@/lib/acces.ts";
import { LIBELLE_ETAT } from "@/lib/etats.ts";
import { suivi } from "@/lib/invitations.ts";
import {
  matiere as trouverMatiere,
  niveau as trouverNiveau,
} from "@/lib/referentiel.ts";
import { enExport, nomFichierSuivi } from "@/lib/suivi-export.ts";
import { createAdminClient } from "@/lib/supabase/admin.ts";

/**
 * Le suivi d'une campagne, destinataire par destinataire (§11.1).
 *
 * Le **lien** de chaque famille y figure. Il est reconstruit à la volée, la
 * base n'en gardant que l'empreinte (§8.2) : c'est ce qui permet de le
 * redonner de vive voix à un parent qui a perdu son email, sans invalider
 * celui qu'il avait reçu.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Suivi d'une campagne — Diagnostic Parkours",
  robots: { index: false, follow: false },
};

const COULEUR_ETAT: Record<string, string> = {
  creee: "bg-ligne text-texte",
  envoyee: "bg-ligne text-texte",
  commencee: "bg-soleil/40 text-encre",
  soumise: "bg-[color:var(--color-maitrise)] text-white",
  expiree: "bg-[color:var(--color-non-maitrise)] text-white",
};

export default async function PageSuiviCampagne({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!(await accesAdministrationAutorise())) notFound();

  const { id } = await params;

  const { data: campagne } = await createAdminClient()
    .from("campagnes")
    .select("id, libelle, cree_le")
    .eq("id", id)
    .maybeSingle();
  if (!campagne) notFound();

  const lignes = await suivi(id);
  const aRelancer = lignes.filter((l) => l.etat === "envoyee").length;

  const nomFichier = nomFichierSuivi(campagne.libelle);

  return (
    <div className="mx-auto flex w-full max-w-[1100px] flex-1 flex-col px-[22px]">
      <EnteteAdmin actif="/admin/campagnes" />

      <main className="flex-1 py-6">
        <Link
          href="/admin/campagnes"
          className="text-sm font-bold text-primaire no-underline hover:underline"
        >
          ← Toutes les campagnes
        </Link>

        <h1 className="mt-3 mb-2 text-[clamp(1.6rem,4vw,2.2rem)] font-black">
          {campagne.libelle}
        </h1>
        <p className="mb-6 text-sm text-texte">
          Créée le {new Date(campagne.cree_le).toLocaleDateString("fr-FR")} ·{" "}
          {lignes.length} destinataire{lignes.length > 1 ? "s" : ""}
        </p>

        <div className="mb-6 flex flex-wrap items-center gap-3">
          <ExportSuivi
            lignes={lignes.map(enExport)}
            nomFichier={nomFichier}
          />
          {aRelancer > 0 && (
            <form action={relancerCampagne.bind(null, id)}>
              <button
                type="submit"
                className="cursor-pointer rounded-full border-2 border-ligne px-5 py-2.5 text-sm font-bold text-encre transition hover:bg-fond-doux"
              >
                Relancer les {aRelancer}{" "}qui n&apos;ont pas commencé
              </button>
            </form>
          )}
        </div>

        {lignes.length === 0 ? (
          <p className="text-sm text-texte">
            Aucun destinataire dans cette campagne.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b-2 border-ligne text-left text-xs tracking-wide text-texte uppercase">
                  <th className="py-2 pr-3 font-bold">Destinataire</th>
                  <th className="py-2 pr-3 font-bold">Élève</th>
                  <th className="py-2 pr-3 font-bold">Diagnostic</th>
                  <th className="py-2 pr-3 font-bold">État</th>
                  <th className="py-2 pr-3 font-bold">Score</th>
                  <th className="py-2 font-bold">Lien</th>
                </tr>
              </thead>
              <tbody>
                {lignes.map((l) => (
                  <tr key={l.invitationId} className="border-b border-ligne align-top">
                    <td className="py-2.5 pr-3">
                      <span className="block text-encre">{l.email}</span>
                      {l.nomDestinataire && (
                        <span className="text-xs text-texte">
                          {l.nomDestinataire}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3">
                      {l.passationId ? (
                        <Link
                          href={`/professeur/passation/${l.passationId}`}
                          className="font-bold text-primaire no-underline hover:underline"
                        >
                          {l.elevePrenom} {l.eleveNom}
                        </Link>
                      ) : (
                        <span className="text-texte">
                          {[l.elevePrenom, l.eleveNom].filter(Boolean).join(" ") ||
                            "—"}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-texte">
                      {trouverMatiere(l.matiere)?.libelle ?? l.matiere}
                      <br />
                      <span className="text-xs">
                        {trouverNiveau(l.niveau)?.libelleLong ?? l.niveau}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                          COULEUR_ETAT[l.etat]
                        }`}
                      >
                        {LIBELLE_ETAT[l.etat]}
                      </span>
                      {l.relanceLe && (
                        <span className="mt-1 block text-xs text-texte">
                          relancé le{" "}
                          {new Date(l.relanceLe).toLocaleDateString("fr-FR")}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      {l.score !== null && l.scoreMax ? (
                        <b className="text-encre">
                          {Math.round((l.score / l.scoreMax) * 100)}&nbsp;%
                        </b>
                      ) : (
                        <span className="text-texte">—</span>
                      )}
                    </td>
                    <td className="py-2.5">
                      <code className="text-xs break-all text-texte">
                        {l.lien}
                      </code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="mt-8 max-w-[70ch] text-xs text-texte">
          Les liens ci-dessus sont personnels : chacun ouvre le diagnostic
          d&apos;une famille, puis son bilan, sans mot de passe. Ne les
          diffusez pas autrement qu&apos;à son destinataire.
        </p>
      </main>
    </div>
  );
}
