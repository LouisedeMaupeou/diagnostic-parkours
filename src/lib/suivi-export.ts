import { LIBELLE_ETAT } from "@/lib/etats.ts";
import type { LigneSuivi } from "@/lib/invitations.ts";
import {
  matiere as trouverMatiere,
  niveau as trouverNiveau,
} from "@/lib/referentiel.ts";

/**
 * La ligne du fichier de suivi (specs §11.3), et sa fabrication.
 *
 * Elle est **dérivée de ce que l'écran affiche**, et par la même fonction
 * pour toutes les pages qui proposent l'export : un fichier qui dirait autre
 * chose que la page d'où il sort serait pire que pas d'export du tout.
 *
 * Module sans `server-only` : le composant d'export, qui tourne dans le
 * navigateur, a besoin du type.
 */

export type LigneExport = {
  campagne: string;
  email: string;
  nomDestinataire: string | null;
  elevePrenom: string | null;
  eleveNom: string | null;
  matiere: string;
  niveau: string;
  lien: string;
  etat: string;
  envoyeLe: string | null;
  commenceeLe: string | null;
  soumiseLe: string | null;
  score: number | null;
  scoreMax: number | null;
  objectifs: string[];
};

export function enExport(l: LigneSuivi): LigneExport {
  return {
    campagne: l.campagne,
    email: l.email,
    nomDestinataire: l.nomDestinataire,
    elevePrenom: l.elevePrenom,
    eleveNom: l.eleveNom,
    matiere: trouverMatiere(l.matiere)?.libelle ?? l.matiere,
    niveau: trouverNiveau(l.niveau)?.libelleLong ?? l.niveau,
    lien: l.lien,
    etat: LIBELLE_ETAT[l.etat],
    envoyeLe: l.envoyeLe,
    commenceeLe: l.commenceeLe,
    soumiseLe: l.soumiseLe,
    score: l.score,
    scoreMax: l.scoreMax,
    objectifs: l.objectifs,
  };
}

/** `suivi-6eme-college-jules-ferry.xlsx` — sans accent ni espace. */
export function nomFichierSuivi(libelle: string) {
  const plie = libelle
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
  return `suivi-${plie || "diagnostics"}.xlsx`;
}
