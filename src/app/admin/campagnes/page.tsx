
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { relancerCampagne } from "./actions";
import { EnteteAdmin } from "@/components/entete-admin";
import { ExportSuivi } from "@/components/export-suivi";
import { FormulaireCampagne } from "@/components/formulaire-campagne";
import { ImportDestinataires } from "@/components/import-destinataires";
import { accesAdministrationAutorise } from "@/lib/acces.ts";
import { resumeCampagnes, suivi } from "@/lib/invitations.ts";
import { createAdminClient } from "@/lib/supabase/admin.ts";
import { expediteur } from "@/lib/emails.ts";
import { matiere as trouverMatiere, niveau as trouverNiveau } from "@/lib/referentiel.ts";
import { enExport, nomFichierSuivi } from "@/lib/suivi-export.ts";

/**
 * Envoi des liens de diagnostic (§11.1, §11.2, §11.3).
 *
 * Deux façons d'ajouter des destinataires, et elles ne se concurrencent pas :
 * la saisie directe pour trois familles qu'on a au téléphone, l'import xlsx
 * pour une classe entière. Les deux passent par la même validation, et
 * l'import montre son rapport avant d'écrire quoi que ce soit.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Campagnes — Diagnostic Parkours",
  robots: { index: false, follow: false },
};

export default async function PageCampagnes() {
  if (!(await accesAdministrationAutorise())) notFound();

  const { data: jouables } = await createAdminClient()
    .from("diagnostics_jouables")
    .select("matiere, niveau")
    .order("matiere");

  const diagnosticsOuverts = (jouables ?? []).map((d) => ({
    matiere: d.matiere,
    niveau: d.niveau,
    libelle: `${trouverMatiere(d.matiere)?.libelle ?? d.matiere} — ${
      trouverNiveau(d.niveau)?.libelleLong ?? d.niveau
    }`,
  }));

  const campagnes = await resumeCampagnes();
  const avecCle = Boolean(process.env.RESEND_API_KEY?.trim());
  const toutLeSuivi = await suivi();

  return (
    <div className="mx-auto flex w-full max-w-[940px] flex-1 flex-col px-[22px]">
      <EnteteAdmin actif="/admin/campagnes" />

      <main className="flex-1 py-6">
        <h1 className="mb-2 text-[clamp(1.7rem,4vw,2.4rem)] font-black">
          Campagnes d&apos;invitation
        </h1>
        <p className="mb-6 max-w-[64ch] text-sm text-texte">
          Chaque destinataire reçoit un lien personnel qui mène au diagnostic,
          puis au bilan. Aucun compte ne lui sera demandé.
        </p>

        <div
          className={`rounded-carte mb-8 border-2 p-4 text-sm ${
            avecCle ? "border-ligne bg-white/70" : "border-soleil bg-soleil/10"
          }`}
        >
          <strong className="block text-encre">
            {avecCle ? "Envoi réel" : "Envoi simulé"}
          </strong>
          {avecCle ? (
            <>
              Les emails partent via Resend, expéditeur{" "}
              <code className="text-xs">{expediteur()}</code>.
            </>
          ) : (
            <>
              <code className="text-xs">RESEND_API_KEY</code>{" "}n&apos;est pas
              configurée : les messages seront écrits dans la console du serveur
              au lieu d&apos;être envoyés. Les liens restent valides et
              utilisables.
            </>
          )}
        </div>

        {diagnosticsOuverts.length === 0 ? (
          <p className="rounded-carte border-2 border-negatif/40 bg-negatif/5 p-4 text-sm">
            Aucun diagnostic n&apos;est jouable : il n&apos;y a rien vers quoi
            inviter. Publiez-en un d&apos;abord.
          </p>
        ) : (
          <>
            <FormulaireCampagne diagnosticsOuverts={diagnosticsOuverts} />
            <div className="mt-6">
              <ImportDestinataires />
            </div>
          </>
        )}

        <div className="mt-12 mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-extrabold">Suivi</h2>
          {toutLeSuivi.length > 0 && (
            <ExportSuivi
              lignes={toutLeSuivi.map(enExport)}
              nomFichier={nomFichierSuivi("toutes-campagnes")}
            />
          )}
        </div>

        {campagnes.length === 0 ? (
          <p className="text-sm text-texte">Aucune campagne pour l&apos;instant.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {campagnes.map((c) => (
              <li
                key={c.id}
                className="rounded-carte flex flex-wrap items-center justify-between gap-4 border-2 border-ligne bg-white/80 p-5"
              >
                <div>
                  <Link
                    href={`/admin/campagnes/${c.id}`}
                    className="font-extrabold text-primaire no-underline hover:underline"
                  >
                    {c.libelle}
                  </Link>
                  <p className="text-sm text-texte">
                    {new Date(c.creeLe).toLocaleDateString("fr-FR")} ·{" "}
                    {c.envoyees} envoyé{c.envoyees > 1 ? "s" : ""} sur{" "}
                    {c.invitations} · {c.commencees} commencé
                    {c.commencees > 1 ? "s" : ""} · {c.soumises} terminé
                    {c.soumises > 1 ? "s" : ""}
                    {c.relancees > 0 && ` · ${c.relancees} relancé(s)`}
                  </p>
                </div>

                {c.envoyees > c.commencees && (
                  <form action={relancerCampagne.bind(null, c.id)}>
                    <button
                      type="submit"
                      className="cursor-pointer rounded-full border-2 border-ligne px-5 py-2.5 text-sm font-bold text-encre transition hover:bg-fond-doux"
                    >
                      Relancer ceux qui n&apos;ont pas commencé
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
