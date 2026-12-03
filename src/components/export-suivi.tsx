"use client";

import { useState } from "react";

import { chargerSheetJS } from "@/lib/sheetjs.ts";
import type { LigneExport } from "@/lib/suivi-export.ts";

/**
 * Export xlsx du suivi (specs §11.3).
 *
 * Les lignes sont déjà dans la page, rendues par le serveur : le bouton ne
 * va rien rechercher, il met en forme ce qui est affiché. L'export dit donc
 * exactement ce que l'écran dit — un fichier qui raconterait autre chose que
 * la page d'où il sort serait pire que pas d'export.
 *
 * Le classeur est fabriqué dans le navigateur, avec SheetJS chargé depuis son
 * CDN : voir `src/lib/sheetjs.ts` pour la raison, qui n'est pas de confort.
 */

const ENTETES = [
  "Campagne",
  "Email du parent",
  "Nom du destinataire",
  "Prénom de l'élève",
  "Nom de l'élève",
  "Matière",
  "Niveau",
  "État",
  "Lien du diagnostic",
  "Envoyé le",
  "Commencé le",
  "Soumis le",
  "Score",
  "Score max",
  "Réussite",
  "Objectif 1",
  "Objectif 2",
  "Objectif 3",
  "Objectif 4",
  "Objectif 5",
];

/** Date lisible par un tableur français, et par un humain. */
const jour = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("fr-FR") : "";

export function ExportSuivi({
  lignes,
  nomFichier,
}: {
  lignes: LigneExport[];
  nomFichier: string;
}) {
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  async function exporter() {
    setErreur(null);
    setEnCours(true);
    try {
      const XLSX = await chargerSheetJS();

      const grille: unknown[][] = [
        ENTETES,
        ...lignes.map((l) => [
          l.campagne,
          l.email,
          l.nomDestinataire ?? "",
          l.elevePrenom ?? "",
          l.eleveNom ?? "",
          l.matiere,
          l.niveau,
          l.etat,
          l.lien,
          jour(l.envoyeLe),
          jour(l.commenceeLe),
          jour(l.soumiseLe),
          l.score ?? "",
          l.scoreMax ?? "",
          l.score !== null && l.scoreMax
            ? `${Math.round((l.score / l.scoreMax) * 100)} %`
            : "",
          ...[0, 1, 2, 3, 4].map((i) => l.objectifs[i] ?? ""),
        ]),
      ];

      const feuille = XLSX.utils.aoa_to_sheet(grille);
      const classeur = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(classeur, feuille, "Suivi");
      XLSX.writeFile(classeur, nomFichier);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Export impossible.");
    } finally {
      setEnCours(false);
    }
  }

  return (
    <span className="inline-flex flex-col gap-1">
      <button
        type="button"
        onClick={exporter}
        disabled={enCours || lignes.length === 0}
        className="cursor-pointer rounded-full border-2 border-ligne px-5 py-2.5 text-sm font-bold text-encre transition hover:bg-fond-doux disabled:cursor-not-allowed disabled:opacity-50"
      >
        {enCours
          ? "Préparation…"
          : `Exporter le suivi (${lignes.length} ligne${lignes.length > 1 ? "s" : ""})`}
      </button>
      {erreur && (
        <span className="text-xs text-[color:var(--color-non-maitrise)]">
          {erreur}
        </span>
      )}
    </span>
  );
}
