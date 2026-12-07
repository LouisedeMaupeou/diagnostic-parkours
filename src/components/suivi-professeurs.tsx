"use client";

import { useActionState } from "react";

import {
  relancer,
  revoquer,
  type EtatActionPersonnel,
} from "@/app/admin/professeurs/actions";
import { LIBELLE_ETAT_PERSONNEL } from "@/lib/etats.ts";
import type { LigneSuiviPersonnel } from "@/lib/invitations-personnel.ts";

/**
 * Le suivi des invitations du personnel (§11.4).
 *
 * Le **lien** y figure, reconstruit à la volée : il est dérivé de
 * l'identifiant de l'invitation, et la base n'en garde que l'empreinte. C'est
 * ce qui permet de le redonner à un professeur qui a perdu son email sans
 * invalider celui qu'il a reçu — et c'est pourquoi la page qui l'affiche est
 * réservée à l'administrateur.
 */

const DATE = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("fr-FR", {
        day: "2-digit",
        month: "2-digit",
        year: "2-digit",
      })
    : "—";

const COULEUR: Record<string, string> = {
  acceptee: "bg-[color:var(--color-maitrise)]/15 text-encre",
  envoyee: "bg-soleil/20 text-encre",
  creee: "bg-ligne text-texte",
  expiree: "bg-negatif/10 text-encre",
  revoquee: "bg-negatif/15 text-encre",
};

export function SuiviProfesseurs({ lignes }: { lignes: LigneSuiviPersonnel[] }) {
  const [etatRelance, actionRelance] = useActionState<
    EtatActionPersonnel,
    FormData
  >(relancer, null);
  const [etatRevocation, actionRevocation] = useActionState<
    EtatActionPersonnel,
    FormData
  >(revoquer, null);

  const message = etatRelance ?? etatRevocation;

  if (lignes.length === 0) {
    return (
      <p className="rounded-carte border-2 border-ligne bg-white/80 p-6 text-sm">
        Aucune invitation pour l&apos;instant.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {message && (
        <p
          role="status"
          className={`rounded-carte border-2 p-4 text-sm font-bold ${
            message.ok
              ? "border-[color:var(--color-maitrise)] bg-[color:var(--color-maitrise)]/10 text-encre"
              : "border-negatif/40 bg-negatif/5 text-encre"
          }`}
        >
          {message.ok ? message.message : message.erreur}
        </p>
      )}

      {lignes.map((l) => {
        const ouverte = l.etat === "envoyee" || l.etat === "creee" || l.etat === "expiree";

        return (
          <article
            key={l.id}
            className="rounded-carte border-2 border-ligne bg-white/80 p-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-[240px]">
                <p className="font-extrabold text-encre">
                  {l.prenom || l.nom ? `${l.prenom ?? ""} ${l.nom ?? ""}`.trim() : l.email}
                </p>
                {(l.prenom || l.nom) && (
                  <p className="text-sm text-texte">{l.email}</p>
                )}
                {l.etablissement && (
                  <p className="text-sm text-texte">{l.etablissement}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-extrabold ${COULEUR[l.etat]}`}
                >
                  {LIBELLE_ETAT_PERSONNEL[l.etat]}
                </span>

                {ouverte && (
                  <>
                    <form action={actionRelance}>
                      <input type="hidden" name="id" value={l.id} />
                      <button
                        type="submit"
                        className="cursor-pointer rounded-full border-2 border-ligne px-4 py-2 text-xs font-bold text-encre transition hover:bg-fond-doux"
                      >
                        Renvoyer le lien
                      </button>
                    </form>
                    <form action={actionRevocation}>
                      <input type="hidden" name="id" value={l.id} />
                      <button
                        type="submit"
                        className="cursor-pointer rounded-full border-2 border-negatif/40 px-4 py-2 text-xs font-bold text-negatif transition hover:bg-negatif/5"
                      >
                        Révoquer
                      </button>
                    </form>
                  </>
                )}
              </div>
            </div>

            <p className="mt-3 text-xs text-texte">
              invitée le {DATE(l.creeLe)}
              {l.envoyeLe ? ` · envoyée le ${DATE(l.envoyeLe)}` : " · pas encore envoyée"}
              {l.nbRelances > 0 ? ` · relancée le ${DATE(l.relanceLe)}` : ""}
              {l.etat === "acceptee"
                ? ` · compte créé le ${DATE(l.accepteeLe)}`
                : ` · valable jusqu'au ${DATE(l.expireLe)}`}
            </p>

            {ouverte && (
              <details className="mt-2">
                <summary className="cursor-pointer text-xs font-bold text-primaire">
                  Voir le lien
                </summary>
                <p className="mt-1 text-xs break-all text-texte">{l.lien}</p>
              </details>
            )}
          </article>
        );
      })}
    </div>
  );
}
