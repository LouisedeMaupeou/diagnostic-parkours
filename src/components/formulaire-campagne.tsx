"use client";

import { useActionState } from "react";

import { envoyerCampagne, type EtatEnvoi } from "@/app/admin/campagnes/actions";

const CHAMP =
  "w-full rounded-xl border-2 border-ligne bg-white px-4 py-3 text-base text-encre outline-none focus:border-primaire";

export function FormulaireCampagne({
  diagnosticsOuverts,
}: {
  diagnosticsOuverts: { matiere: string; niveau: string; libelle: string }[];
}) {
  const [etat, action, enCours] = useActionState<EtatEnvoi, FormData>(
    envoyerCampagne,
    null,
  );

  const resultats = etat && "resultats" in etat ? etat.resultats : null;
  const reussis = resultats?.filter((r) => r.ok) ?? [];
  const echoues = resultats?.filter((r) => !r.ok) ?? [];

  return (
    <>
      <form action={action} className="rounded-carte border-2 border-ligne bg-white/80 p-5">
        <div className="mb-4 grid gap-4 sm:grid-cols-2">
          <label>
            <span className="mb-1 block text-sm font-bold text-encre">
              Libellé de la campagne
            </span>
            <input
              name="libelle"
              required
              placeholder="Stage de Noël 2026 — 6ème"
              className={CHAMP}
            />
          </label>
          <label>
            <span className="mb-1 block text-sm font-bold text-encre">
              Diagnostic
            </span>
            <select name="cible" className={CHAMP} defaultValue="" required
              onChange={(e) => {
                const [m, n] = e.target.value.split("/");
                const form = e.target.form;
                if (!form) return;
                (form.elements.namedItem("matiere") as HTMLInputElement).value = m ?? "";
                (form.elements.namedItem("niveau") as HTMLInputElement).value = n ?? "";
              }}
            >
              <option value="" disabled>
                Choisir…
              </option>
              {diagnosticsOuverts.map((d) => (
                <option key={`${d.matiere}/${d.niveau}`} value={`${d.matiere}/${d.niveau}`}>
                  {d.libelle}
                </option>
              ))}
            </select>
            <input type="hidden" name="matiere" />
            <input type="hidden" name="niveau" />
          </label>
        </div>

        <label className="block">
          <span className="mb-1 block text-sm font-bold text-encre">
            Destinataires — une ligne par famille
          </span>
          <span className="mb-2 block text-xs text-texte">
            <code>email ; nom du destinataire ; prénom de l&apos;élève ; nom de
            l&apos;élève</code>. Seul l&apos;email est obligatoire. Le prénom de
            l&apos;élève, s&apos;il est renseigné, personnalise le message et
            pré-remplit le formulaire.
          </span>
          <textarea
            name="destinataires"
            required
            rows={7}
            spellCheck={false}
            placeholder={"marie.durand@exemple.fr ; Mme Durand ; Léa ; Durand\npaul.martin@exemple.fr ; M. Martin ; Tom ; Martin"}
            className={`${CHAMP} font-mono text-sm`}
          />
        </label>

        {etat && "erreur" in etat && (
          <p role="alert" className="mt-4 text-sm font-bold text-negatif">
            {etat.erreur}
          </p>
        )}

        <button
          type="submit"
          disabled={enCours}
          className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-full bg-primaire px-8 py-3.5 font-extrabold text-white transition hover:bg-primaire-fonce disabled:cursor-wait disabled:opacity-60"
        >
          {enCours ? "Envoi en cours…" : "Créer la campagne et envoyer"}
        </button>
      </form>

      {resultats && (
        <div className="rounded-carte mt-6 border-2 border-ligne bg-white/80 p-5">
          <h3 className="mb-3 font-extrabold text-encre">
            {reussis.length} envoi{reussis.length > 1 ? "s" : ""} réussi
            {reussis.length > 1 ? "s" : ""}
            {echoues.length > 0 && `, ${echoues.length} en échec`}
          </h3>

          {reussis.some((r) => r.simule) && (
            <p className="rounded-carte mb-4 border-2 border-soleil bg-soleil/10 p-3 text-sm">
              <strong className="text-encre">Emails simulés</strong>{" "}— aucune
              clé Resend n&apos;est configurée. Les messages, liens compris, ont
              été écrits dans la console du serveur.
            </p>
          )}

          <ul className="flex flex-col gap-1.5 text-sm">
            {resultats.map((r, i) => (
              <li key={i} className="flex flex-wrap items-baseline gap-x-3">
                <span
                  className={`font-bold ${r.ok ? "text-[color:var(--color-maitrise)]" : "text-negatif"}`}
                >
                  {r.ok ? "envoyé" : "échec"}
                </span>
                <span className="text-encre">{r.email}</span>
                {r.motif && <span className="text-texte">— {r.motif}</span>}
                {r.lien && (
                  <span className="w-full font-mono text-xs break-all text-texte">
                    {r.lien}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
