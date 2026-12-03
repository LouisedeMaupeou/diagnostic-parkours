"use client";

import { useState } from "react";

import {
  supprimerCetEleve,
  supprimerCettePassation,
} from "@/app/professeur/passation/[id]/actions";

/**
 * Suppression d'un dossier à la demande d'une famille (specs §13).
 *
 * Deux portées, et elles ne se valent pas : ce diagnostic-là, ou l'enfant et
 * tous ses diagnostics. Le bloc reste replié, et la suppression demande une
 * case cochée : c'est définitif, et rien dans ce service ne permet de revenir
 * en arrière — aucun PDF n'est conservé, le bilan est recalculé à chaque
 * téléchargement.
 *
 * Visible du seul administrateur : un professeur lit les dossiers, il n'en
 * efface aucun (§10).
 */
export function SuppressionDossier({
  passationId,
  eleveId,
  elevePrenom,
  eleveNom,
}: {
  passationId: string;
  eleveId: string | null;
  elevePrenom: string;
  eleveNom: string;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [confirme, setConfirme] = useState(false);

  if (!ouvert) {
    return (
      <button
        type="button"
        onClick={() => setOuvert(true)}
        className="cursor-pointer text-sm font-bold text-negatif underline"
      >
        Supprimer ce dossier à la demande de la famille
      </button>
    );
  }

  return (
    <section className="rounded-carte border-2 border-negatif/40 bg-negatif/5 p-5">
      <h2 className="mb-2 text-lg font-extrabold text-encre">
        Supprimer le dossier de {elevePrenom} {eleveNom}
      </h2>
      <p className="mb-3 max-w-[64ch] text-sm">
        Une famille peut demander l&apos;effacement des données de son enfant
        (§13). La suppression est <b>définitive</b>{" "}: les réponses, le bilan,
        les objectifs et les lignes du journal de consultation disparaissent.
        Le bilan PDF n&apos;est stocké nulle part, il est recalculé à chaque
        téléchargement — il disparaît donc aussi.
      </p>

      <label className="mb-4 flex items-start gap-2 text-sm font-bold text-encre">
        <input
          type="checkbox"
          checked={confirme}
          onChange={(e) => setConfirme(e.target.checked)}
          className="mt-1"
        />
        <span>
          Je confirme qu&apos;une famille a demandé cet effacement, et je sais
          qu&apos;il est irréversible.
        </span>
      </label>

      <div className="flex flex-wrap gap-3">
        <form action={supprimerCettePassation.bind(null, passationId)}>
          <button
            type="submit"
            disabled={!confirme}
            className="cursor-pointer rounded-full border-2 border-negatif/50 px-5 py-2.5 text-sm font-bold text-negatif transition hover:bg-negatif/10 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Supprimer ce diagnostic seulement
          </button>
        </form>

        {eleveId && (
          <form action={supprimerCetEleve.bind(null, eleveId)}>
            <button
              type="submit"
              disabled={!confirme}
              className="cursor-pointer rounded-full bg-negatif px-5 py-2.5 text-sm font-bold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Supprimer l&apos;élève et tous ses diagnostics
            </button>
          </form>
        )}

        <button
          type="button"
          onClick={() => {
            setOuvert(false);
            setConfirme(false);
          }}
          className="cursor-pointer rounded-full border-2 border-ligne px-5 py-2.5 text-sm font-bold text-encre transition hover:bg-white"
        >
          Annuler
        </button>
      </div>

      {!eleveId && (
        <p className="mt-3 text-xs text-texte">
          Cette passation vient d&apos;un lien d&apos;invitation : aucun enfant
          n&apos;a été déclaré par une famille, il n&apos;y a donc que ce
          diagnostic à supprimer.
        </p>
      )}
    </section>
  );
}
