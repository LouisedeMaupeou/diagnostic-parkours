import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { publier } from "./actions";
import { EnteteAdmin } from "@/components/entete-admin";
import { accesAdministrationAutorise } from "@/lib/acces.ts";
import { etatDuContenu } from "@/lib/administration.ts";
import {
  matiere as trouverMatiere,
  niveau as trouverNiveau,
} from "@/lib/referentiel.ts";

/**
 * L'état du contenu (§11.4).
 *
 * Deux conditions font qu'un élève peut ouvrir un diagnostic, et l'écran les
 * distingue, parce que les confondre coûte cher : `publie` est l'intention de
 * l'administrateur, et `diagnostics_jouables` y ajoute « aucune question en
 * relecture » (§4.4). Publier un sujet dont des questions restent à vérifier
 * ne l'ouvre donc pas — et il vaut mieux le lire ici que le découvrir en
 * constatant qu'une famille invitée tombe sur une page close.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Contenu — Diagnostic Parkours",
  robots: { index: false, follow: false },
};

export default async function PageContenu() {
  if (!(await accesAdministrationAutorise())) notFound();

  const diagnostics = await etatDuContenu();

  return (
    <div className="mx-auto flex w-full max-w-[940px] flex-1 flex-col px-[22px]">
      <EnteteAdmin actif="/admin/contenu" />

      <main className="flex-1 py-6">
        <h1 className="mb-2 text-[clamp(1.7rem,4vw,2.4rem)] font-black">
          Contenu
        </h1>
        <p className="mb-8 max-w-[66ch] text-sm text-texte">
          Les sujets en base et leur état. Un diagnostic n&apos;est ouvert à un
          élève que s&apos;il est publié <em>et</em>{" "}qu&apos;aucune de ses
          questions n&apos;attend une relecture.
        </p>

        {diagnostics.length === 0 ? (
          <p className="rounded-carte border-2 border-ligne bg-white/80 p-5 text-sm">
            Aucun diagnostic en base. L&apos;import se fait en ligne de
            commande : <code>npm run importer-diagnostic</code>.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {diagnostics.map((d) => (
              <li
                key={d.id}
                className="rounded-carte border-2 border-ligne bg-white/80 p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-lg font-extrabold text-encre">
                      {trouverMatiere(d.matiere)?.libelle ?? d.matiere} —{" "}
                      {trouverNiveau(d.niveau)?.libelleLong ?? d.niveau}
                      <span className="ml-2 text-sm font-normal text-texte">
                        version {d.version}
                      </span>
                    </p>
                    <p className="text-sm text-texte">
                      {d.parties} parties · {d.questions} questions ·{" "}
                      {d.passations} passation{d.passations > 1 ? "s" : ""}
                    </p>

                    <p className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-extrabold ${
                          d.jouable
                            ? "bg-[color:var(--color-maitrise)] text-white"
                            : "bg-ligne text-texte"
                        }`}
                      >
                        {d.jouable ? "ouvert aux élèves" : "fermé aux élèves"}
                      </span>
                      <span className="text-texte">
                        {d.publie ? "publié" : "non publié"}
                      </span>
                      {d.aVerifier > 0 && (
                        <span className="rounded-full bg-soleil/40 px-2.5 py-0.5 font-extrabold text-encre">
                          {d.aVerifier} question{d.aVerifier > 1 ? "s" : ""} en
                          relecture
                        </span>
                      )}
                    </p>

                    {d.publie && d.aVerifier > 0 && (
                      <p className="mt-2 max-w-[60ch] text-sm font-bold text-encre">
                        Publié, mais fermé : {d.aVerifier} question
                        {d.aVerifier > 1 ? "s attendent" : " attend"}{" "}une
                        relecture. Relisez-les, puis relancez l&apos;import avec{" "}
                        <code className="text-xs">--publier</code>.
                      </p>
                    )}
                  </div>

                  <form action={publier.bind(null, d.id, !d.publie)}>
                    <button
                      type="submit"
                      className={`cursor-pointer rounded-full px-5 py-2.5 text-sm font-bold transition ${
                        d.publie
                          ? "border-2 border-negatif/40 text-negatif hover:bg-negatif/5"
                          : "bg-primaire text-white hover:bg-primaire-fonce"
                      }`}
                    >
                      {d.publie ? "Retirer de la publication" : "Publier"}
                    </button>
                  </form>
                </div>

                {d.publie && d.passations > 0 && (
                  <p className="mt-3 text-xs text-texte">
                    Ce sujet a déjà été passé {d.passations}{" "}fois. Le retirer
                    n&apos;efface aucun bilan : les résultats sont figés à la
                    soumission (§6.4).
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}

        <section className="rounded-carte mt-10 border-2 border-ligne bg-white/70 p-6 text-sm">
          <h2 className="mb-2 text-lg font-extrabold text-encre">
            Relire les questions en attente
          </h2>
          <p className="mb-3 max-w-[66ch]">
            La relecture se fait sur un document qui montre tout — énoncés,
            réponses acceptées, explications, erreurs révélatrices. Il
            contient donc le corrigé :{" "}
            <b>ne le transmettez jamais à un élève.</b>
          </p>
          <pre className="overflow-x-auto rounded-lg bg-fond-doux p-3 text-xs">
            npm run exporter-relecture
          </pre>
          <p className="mt-3 max-w-[66ch] text-texte">
            Les documents sont écrits dans <code>relecture/</code>. Une fois la
            relecture faite, <code>npm run importer-diagnostic -- &lt;fichier&gt;
            --publier</code>{" "}fait passer les questions en « publié ». Un écran
            de validation question par question viendra plus tard ; en
            attendant, c&apos;est ce chemin qui fait foi.
          </p>
        </section>
      </main>
    </div>
  );
}
