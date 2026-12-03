import "server-only";

import { createHash } from "node:crypto";

import { estPersonnel } from "@/lib/acces.ts";
import { createAdminClient } from "@/lib/supabase/admin.ts";
import { utilisateurCourant } from "@/lib/comptes.ts";
import type { TypeSaisie } from "@/lib/normalisation.ts";
import { journaliserConsultation } from "@/lib/personnel.ts";

/**
 * Le bilan complet d'une passation soumise : scores figés, grille de maîtrise,
 * cinq objectifs, et la correction question par question (specs §7.2).
 *
 * Une seule source de données pour l'écran et pour le PDF. Les deux
 * présentations évoluent ensemble ; ce qui est dupliqué, c'est la mise en
 * forme, **jamais un calcul**. Un bilan imprimé qui ne dirait pas la même
 * chose que l'écran est pire que pas de PDF du tout.
 *
 * Ici, contrairement à `passation.ts`, le corrigé **doit** sortir : la
 * passation est soumise, les résultats sont figés, et c'est précisément ce que
 * la famille vient lire.
 */

const hacher = (jeton: string) =>
  createHash("sha256").update(jeton).digest("hex");

export type NiveauMaitrise = "non_maitrise" | "a_consolider" | "maitrise";

export type ChampCorrige = {
  libelle: string | null;
  typeSaisie: TypeSaisie;
  unite: string | null;
  /** Ce que l'élève a écrit, tel quel. */
  saisie: string;
  /** La réponse attendue, vide pour une zone de rédaction. */
  attendue: string;
  /** `null` pour une zone de rédaction : elle n'est pas notée (§5.6). */
  correcte: boolean | null;
};

export type OptionCorrigee = {
  lettre: string;
  libelle: string;
  estCorrecte: boolean;
  choisie: boolean;
};

export type QuestionCorrigee = {
  id: string;
  numeroAffiche: string;
  section: string | null;
  enonce: string;
  estDefi: boolean;
  points: number;
  pointsMax: number;
  correcte: boolean | null;
  aRepondu: boolean;
  options: OptionCorrigee[];
  ordreDonne: string[];
  ordreAttendu: string[];
  champs: ChampCorrige[];
  explication: string | null;
  /** Déjà filtrée : présente seulement si l'élève a répondu et s'est trompé. */
  erreurRevelatrice: string | null;
};

export type PartieCorrigee = {
  ordre: number;
  titre: string;
  questions: QuestionCorrigee[];
};

export type BilanComplet = {
  passationId: string;
  elevePrenom: string;
  eleveNom: string;
  /** L'enfant déclaré par la famille ; nul pour une passation par lien. */
  eleveId: string | null;
  diagnosticTitre: string;
  matiere: string;
  niveau: string;
  score: number;
  scoreMax: number;
  scoreDefi: number;
  scoreDefiMax: number;
  defisReussis: number;
  defisTotal: number;
  secondesPassees: number;
  soumiseLe: string;
  competences: {
    domaine: string;
    libelle: string;
    points: number;
    pointsMax: number;
    niveau: NiveauMaitrise;
    ordre: number;
  }[];
  objectifs: { rang: number; intitule: string; pourquoi: string | null }[];
  parties: PartieCorrigee[];
};

type LigneReponse = {
  question_id: string;
  champ_id: string | null;
  valeur: Record<string, unknown>;
  correcte: boolean | null;
  points_obtenus: string | number | null;
};

/** Mise en forme de ce que l'élève a réellement saisi dans un champ. */
const texteSaisi = (ligne: LigneReponse | undefined) =>
  String(ligne?.valeur?.texte ?? "").trim();

/**
 * Trois façons légitimes d'ouvrir un bilan (§8.5, §9.5, §10) :
 *
 *  - le **jeton du navigateur** où le diagnostic a été passé, déposé en
 *    cookie — c'est ce qui permet à une famille de lire son bilan sans compte,
 *    juste après la passation ;
 *  - le **compte parent** auquel la passation est rattachée, qui retrouve le
 *    bilan depuis n'importe quel appareil ;
 *  - le **personnel Parkours** — professeur ou admin — qui lit tous les
 *    bilans, et dont chaque consultation est journalisée (§10).
 *
 * Le journal est écrit **ici**, dans la fonction d'autorisation, et pas dans
 * les pages : l'écran du bilan, son PDF et la fiche élève passent tous les
 * trois par cette porte, et une journalisation posée dans chaque page est une
 * journalisation qu'on oublie à la quatrième. Seul le chemin du personnel est
 * tracé — une famille qui relit le bilan de son enfant n'a pas à être suivie.
 */
async function accesAutorise(
  passation: {
    id: string;
    jeton_navigateur: string | null;
    compte_id: string | null;
  },
  jeton: string | undefined,
): Promise<boolean> {
  if (jeton && passation.jeton_navigateur === hacher(jeton)) return true;

  const user = await utilisateurCourant();
  if (!user) return false;
  if (passation.compte_id && user.id === passation.compte_id) return true;

  if (await estPersonnel()) {
    await journaliserConsultation(user.id, passation.id);
    return true;
  }

  return false;
}

export async function chargerBilanComplet(
  passationId: string,
  jeton: string | undefined,
): Promise<BilanComplet | null> {
  const db = createAdminClient();

  const { data: p } = await db
    .from("passations")
    .select(
      "id, statut, jeton_navigateur, compte_id, diagnostic_id, eleve_id, eleve_prenom, eleve_nom, score, score_max, score_defi, score_defi_max, secondes_passees, soumise_le, diagnostics(titre, matiere, niveau)",
    )
    .eq("id", passationId)
    .maybeSingle();

  if (!p || !(await accesAutorise(p, jeton))) return null;
  if (p.statut !== "soumise") return null;

  const diagnostic = p.diagnostics as unknown as {
    titre: string;
    matiere: string;
    niveau: string;
  };

  // --- réponses de l'élève, indexées
  const { data: lignesBrutes } = await db
    .from("reponses")
    .select("question_id, champ_id, valeur, correcte, points_obtenus")
    .eq("passation_id", passationId);
  const lignes = (lignesBrutes ?? []) as unknown as LigneReponse[];

  const parChamp = new Map<string, LigneReponse>();
  const parQuestion = new Map<string, LigneReponse>();
  for (const ligne of lignes) {
    if (ligne.champ_id) parChamp.set(ligne.champ_id, ligne);
    else parQuestion.set(ligne.question_id, ligne);
  }
  const pointsParQuestion = new Map<string, number>();
  for (const ligne of lignes) {
    pointsParQuestion.set(
      ligne.question_id,
      (pointsParQuestion.get(ligne.question_id) ?? 0) +
        Number(ligne.points_obtenus ?? 0),
    );
  }

  // --- contenu, corrigé compris
  const { data: partiesBrutes } = await db
    .from("parties")
    .select("id, ordre, titre")
    .eq("diagnostic_id", p.diagnostic_id)
    .order("ordre");

  const parties: PartieCorrigee[] = [];
  let defisReussis = 0;
  let defisTotal = 0;

  for (const partie of partiesBrutes ?? []) {
    const { data: questions } = await db
      .from("questions")
      .select(
        "id, ordre, numero_affiche, section, type, enonce, points, est_defi, explication, erreur_revelatrice, options(lettre, libelle, est_correcte, ordre), champs(id, ordre, libelle, type_saisie, reponses_acceptees, unite), elements_ordre(id, libelle, position_attendue)",
      )
      .eq("partie_id", partie.id)
      .eq("statut", "publie")
      .order("ordre");

    const corrigees: QuestionCorrigee[] = (questions ?? []).map((q) => {
      const champsBruts = (q.champs ?? []) as {
        id: string;
        ordre: number;
        libelle: string | null;
        type_saisie: TypeSaisie;
        reponses_acceptees: string[];
        unite: string | null;
      }[];
      const optionsBrutes = (q.options ?? []) as {
        lettre: string;
        libelle: string;
        est_correcte: boolean;
        ordre: number;
      }[];
      const elementsBruts = (q.elements_ordre ?? []) as {
        id: string;
        libelle: string;
        position_attendue: number;
      }[];

      const ligneQuestion = parQuestion.get(q.id);
      const choisies = new Set(
        (ligneQuestion?.valeur?.optionIds as string[] | undefined) ?? [],
      );
      // Les options sont stockées par identifiant ; on les retrouve par lettre
      // pour l'affichage, et par identifiant pour savoir ce qui a été coché.
      const idsChoisis = new Set(choisies);

      const champs: ChampCorrige[] = champsBruts
        .sort((a, b) => a.ordre - b.ordre)
        .map((c) => {
          const ligne = parChamp.get(c.id);
          return {
            libelle: c.libelle,
            typeSaisie: c.type_saisie,
            unite: c.unite,
            saisie: texteSaisi(ligne),
            attendue:
              c.type_saisie === "libre"
                ? ""
                : (c.reponses_acceptees?.[0] ?? ""),
            correcte: c.type_saisie === "libre" ? null : (ligne?.correcte ?? false),
          };
        });

      const ordreDonne = (
        (ligneQuestion?.valeur?.ordreIds as string[] | undefined) ?? []
      )
        .map((id) => elementsBruts.find((e) => e.id === id)?.libelle)
        .filter((l): l is string => Boolean(l));

      const ordreAttendu = [...elementsBruts]
        .sort((a, b) => a.position_attendue - b.position_attendue)
        .map((e) => e.libelle);

      const aRepondu =
        idsChoisis.size > 0 ||
        ordreDonne.length > 0 ||
        champs.some((c) => c.saisie !== "");

      const notes = champs.filter((c) => c.correcte !== null);
      const correcte =
        champsBruts.length > 0
          ? notes.length === 0
            ? null
            : notes.every((c) => c.correcte === true)
          : (ligneQuestion?.correcte ?? false);

      if (q.est_defi) {
        defisTotal += 1;
        if (correcte === true) defisReussis += 1;
      }

      return {
        id: q.id,
        numeroAffiche: q.numero_affiche,
        section: q.section,
        enonce: q.enonce,
        estDefi: q.est_defi,
        points: pointsParQuestion.get(q.id) ?? 0,
        pointsMax: Number(q.points),
        correcte,
        aRepondu,
        options: optionsBrutes
          .sort((a, b) => a.ordre - b.ordre)
          .map((o) => ({
            lettre: o.lettre,
            libelle: o.libelle,
            estCorrecte: o.est_correcte,
            // Les identifiants d'options ne sont pas resélectionnés ici : on
            // compare sur ce que la réponse a enregistré.
            choisie: false,
          })),
        ordreDonne,
        ordreAttendu,
        champs,
        explication: q.explication,
        // Même règle que pour les objectifs (§7.3) : on ne reproche à un élève
        // qu'une erreur qu'il a faite, pas une case qu'il a laissée vide.
        erreurRevelatrice:
          aRepondu && correcte === false ? q.erreur_revelatrice : null,
      };
    });

    parties.push({
      ordre: partie.ordre,
      titre: partie.titre,
      questions: corrigees,
    });
  }

  // Les options cochées sont connues par identifiant : on refait une passe
  // ciblée pour les marquer, plutôt que de charger deux fois le contenu.
  const { data: toutesOptions } = await db
    .from("options")
    .select("id, lettre, question_id");
  const lettreParId = new Map(
    (toutesOptions ?? []).map((o) => [o.id, `${o.question_id}:${o.lettre}`]),
  );
  const cochees = new Set<string>();
  for (const ligne of lignes) {
    for (const id of (ligne.valeur?.optionIds as string[] | undefined) ?? []) {
      const cle = lettreParId.get(id);
      if (cle) cochees.add(cle);
    }
  }
  for (const partie of parties) {
    for (const q of partie.questions) {
      for (const o of q.options) {
        o.choisie = cochees.has(`${q.id}:${o.lettre}`);
      }
    }
  }

  // --- grille et objectifs, figés à la soumission
  const { data: resultats } = await db
    .from("resultats_competences")
    .select("points, points_max, niveau_maitrise, competences(domaine, libelle, ordre)")
    .eq("passation_id", passationId);

  const { data: objectifs } = await db
    .from("objectifs")
    .select("rang, intitule, pourquoi")
    .eq("passation_id", passationId)
    .order("rang");

  return {
    passationId: p.id,
    elevePrenom: p.eleve_prenom,
    eleveId: p.eleve_id,
    eleveNom: p.eleve_nom,
    diagnosticTitre: diagnostic.titre,
    matiere: diagnostic.matiere,
    niveau: diagnostic.niveau,
    score: Number(p.score ?? 0),
    scoreMax: Number(p.score_max ?? 0),
    scoreDefi: Number(p.score_defi ?? 0),
    scoreDefiMax: Number(p.score_defi_max ?? 0),
    defisReussis,
    defisTotal,
    secondesPassees: p.secondes_passees,
    soumiseLe: p.soumise_le as string,
    competences: (resultats ?? [])
      .map((r) => {
        const c = r.competences as unknown as {
          domaine: string;
          libelle: string;
          ordre: number;
        };
        return {
          domaine: c.domaine,
          libelle: c.libelle,
          points: Number(r.points),
          pointsMax: Number(r.points_max),
          niveau: r.niveau_maitrise as NiveauMaitrise,
          ordre: c.ordre,
        };
      })
      .sort((a, b) => a.ordre - b.ordre),
    objectifs: objectifs ?? [],
    parties,
  };
}

/** Les trois niveaux, avec leur libellé et leur couleur — partagés écran/PDF. */
export const NIVEAUX_MAITRISE: Record<
  NiveauMaitrise,
  { libelle: string; couleur: string }
> = {
  maitrise: { libelle: "Maîtrisé", couleur: "#15713c" },
  a_consolider: { libelle: "À consolider", couleur: "#b06a00" },
  non_maitrise: { libelle: "Non maîtrisé", couleur: "#c43d2f" },
};
