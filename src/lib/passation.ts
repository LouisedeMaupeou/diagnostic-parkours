import "server-only";

import { createHash, randomBytes } from "node:crypto";

import { createAdminClient } from "@/lib/supabase/admin.ts";
import { schemaPasEncoreMigre } from "@/lib/supabase/schema.ts";
import {
  calculerChantiers,
  calculerCompetences,
  choisirObjectifs,
} from "@/lib/bilan.ts";
import {
  noterQuestion,
  totaliser,
  type QuestionNotable,
  type ReponseSaisie,
} from "@/lib/notation.ts";
import type { TypeSaisie } from "@/lib/normalisation.ts";

/**
 * Tout ce qui touche à une passation, côté serveur uniquement (specs §4.2,
 * §6).
 *
 * L'invariant central de ce module : **le corrigé ne sort jamais d'ici**. Les
 * fonctions qui servent du contenu à l'écran (`chargerContenuJouable`,
 * `chargerPassation`) construisent des objets qui ne portent ni
 * `est_correcte`, ni `reponses_acceptees`, ni `position_attendue`, ni les
 * explications. Un élève en cours de passation n'est pas authentifié : il n'a
 * aucun droit sur ces tables, et c'est la clé de service qui lit pour lui.
 */

// ---------------------------------------------------------------------------
// Contenu jouable — sans le corrigé
// ---------------------------------------------------------------------------

export type OptionJouable = { id: string; lettre: string; libelle: string };
export type ChampJouable = {
  id: string;
  libelle: string | null;
  typeSaisie: TypeSaisie;
  unite: string | null;
};
export type ElementJouable = { id: string; libelle: string };

export type QuestionJouable = {
  id: string;
  numeroAffiche: string;
  section: string | null;
  type: QuestionNotable["type"];
  enonce: string;
  estDefi: boolean;
  options: OptionJouable[];
  champs: ChampJouable[];
  elements: ElementJouable[];
};

export type PartieJouable = {
  id: string;
  ordre: number;
  titre: string;
  dureeMin: number | null;
  consigne: string | null;
  titreSupport: string | null;
  texteSupport: string | null;
  questions: QuestionJouable[];
};

export type DiagnosticJouable = {
  id: string;
  titre: string;
  matiere: string;
  niveau: string;
  dureeIndicativeMin: number;
  consigneGenerale: string;
  materiel: string | null;
  parties: PartieJouable[];
};

const SELECTION_CONTENU =
  "id, ordre, numero_affiche, section, type, enonce, est_defi," +
  "options(id, lettre, libelle, ordre)," +
  "champs(id, ordre, libelle, type_saisie, unite)," +
  "elements_ordre(id, libelle, position_attendue)";

/** Générateur pseudo-aléatoire déterministe (xorshift 32 bits). */
function generateur(graine: string) {
  let etat = 0;
  for (const c of graine) etat = (etat * 31 + c.charCodeAt(0)) | 0;
  etat = etat || 1;
  return () => {
    etat ^= etat << 13;
    etat ^= etat >>> 17;
    etat ^= etat << 5;
    return Math.abs(etat) / 2147483647;
  };
}

/**
 * Mélange les étiquettes d'une question de rangement.
 *
 * Deux exigences qui se contredisent presque : l'ordre doit être **stable**
 * pour un même élève — il recharge sa page et retrouve ses étiquettes au même
 * endroit, sinon il perd son travail — et il ne doit **jamais être l'ordre
 * attendu**, sans quoi la question se répond toute seule.
 *
 * D'où un mélange déterministe, semé par la passation et la question : chaque
 * élève a son propre ordre, toujours le même pour lui. Et si le tirage tombe
 * malgré tout sur la solution, on intervertit les deux premières étiquettes.
 * Un premier essai trop naïf — trier par identifiant — donnait le même ordre à
 * tout le monde, et il se trouvait que c'était le bon.
 */
function melanger(
  elements: { id: string; libelle: string; position_attendue: number }[],
  graine: string,
): ElementJouable[] {
  const attendu = [...elements]
    .sort((a, b) => a.position_attendue - b.position_attendue)
    .map((e) => e.id);

  const melange = [...elements];
  const hasard = generateur(graine);
  for (let i = melange.length - 1; i > 0; i--) {
    const j = Math.floor(hasard() * (i + 1));
    [melange[i], melange[j]] = [melange[j], melange[i]];
  }

  const estLaSolution =
    melange.length > 1 && melange.every((e, i) => e.id === attendu[i]);
  if (estLaSolution) [melange[0], melange[1]] = [melange[1], melange[0]];

  return melange.map(({ id, libelle }) => ({ id, libelle }));
}

function versQuestionJouable(
  q: Record<string, unknown>,
  graine: string,
): QuestionJouable {
  const options = (q.options ?? []) as {
    id: string;
    lettre: string;
    libelle: string;
    ordre: number;
  }[];
  const champs = (q.champs ?? []) as {
    id: string;
    ordre: number;
    libelle: string | null;
    type_saisie: TypeSaisie;
    unite: string | null;
  }[];
  const elements = (q.elements_ordre ?? []) as {
    id: string;
    libelle: string;
    position_attendue: number;
  }[];

  return {
    id: q.id as string,
    numeroAffiche: q.numero_affiche as string,
    section: (q.section as string | null) ?? null,
    type: q.type as QuestionNotable["type"],
    enonce: q.enonce as string,
    estDefi: Boolean(q.est_defi),
    options: [...options]
      .sort((a, b) => a.ordre - b.ordre)
      .map(({ id, lettre, libelle }) => ({ id, lettre, libelle })),
    champs: [...champs]
      .sort((a, b) => a.ordre - b.ordre)
      .map(({ id, libelle, type_saisie, unite }) => ({
        id,
        libelle,
        typeSaisie: type_saisie,
        unite,
      })),
    // La graine mêle la passation et la question : chaque élève a son ordre,
    // et il ne change pas entre deux chargements.
    elements: melanger(elements, `${graine}:${q.id as string}`),
  };
}

/** Charge le contenu d'un diagnostic *jouable* (§4.4), sans son corrigé. */
export async function chargerContenuJouable(
  matiere: string,
  niveau: string,
): Promise<DiagnosticJouable | null> {
  const db = createAdminClient();

  // `diagnostics_jouables` et non `diagnostics` : publié ne suffit pas, il
  // faut qu'aucune question ne soit en relecture.
  const { data: diagnostic } = await db
    .from("diagnostics_jouables")
    .select("id, titre, matiere, niveau, duree_indicative_min, consigne_generale, materiel")
    .eq("matiere", matiere)
    .eq("niveau", niveau)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!diagnostic) return null;
  return chargerContenuParId(diagnostic.id, diagnostic.id);
}

/**
 * `graine` sème le mélange des étiquettes de rangement : passer l'identifiant
 * de la passation donne à chaque élève son propre ordre (cf. `melanger`).
 */
export async function chargerContenuParId(
  diagnosticId: string,
  graine: string,
): Promise<DiagnosticJouable | null> {
  const db = createAdminClient();

  const { data: diagnostic } = await db
    .from("diagnostics")
    .select("id, titre, matiere, niveau, duree_indicative_min, consigne_generale, materiel")
    .eq("id", diagnosticId)
    .maybeSingle();
  if (!diagnostic) return null;

  const { data: parties } = await db
    .from("parties")
    .select("id, ordre, titre, duree_min, consigne, titre_support, texte_support")
    .eq("diagnostic_id", diagnosticId)
    .order("ordre");

  const partiesJouables: PartieJouable[] = [];
  for (const p of parties ?? []) {
    const { data: questions } = await db
      .from("questions")
      .select(SELECTION_CONTENU)
      .eq("partie_id", p.id)
      .eq("statut", "publie")
      .order("ordre");

    partiesJouables.push({
      id: p.id,
      ordre: p.ordre,
      titre: p.titre,
      dureeMin: p.duree_min,
      consigne: p.consigne,
      titreSupport: p.titre_support,
      texteSupport: p.texte_support,
      questions: (questions ?? []).map((q) =>
        versQuestionJouable(q as unknown as Record<string, unknown>, graine),
      ),
    });
  }

  return {
    id: diagnostic.id,
    titre: diagnostic.titre,
    matiere: diagnostic.matiere,
    niveau: diagnostic.niveau,
    dureeIndicativeMin: diagnostic.duree_indicative_min,
    consigneGenerale: diagnostic.consigne_generale,
    materiel: diagnostic.materiel,
    parties: partiesJouables,
  };
}

// ---------------------------------------------------------------------------
// Jetons de navigateur
// ---------------------------------------------------------------------------

const hacher = (jeton: string) =>
  createHash("sha256").update(jeton).digest("hex");

/**
 * Fabrique un jeton de navigateur : la valeur à déposer en cookie, et
 * l'empreinte à stocker. La base ne voit jamais la valeur en clair (§8.2).
 */
export function fabriquerJetonNavigateur() {
  const jeton = randomBytes(32).toString("hex");
  return { jeton, empreinte: hacher(jeton) };
}

/** Nom du cookie qui porte le droit d'accès à une passation (§6.3). */
export const nomCookie = (passationId: string) => `passation-${passationId}`;

/** Durée du cookie de reprise : trente jours (§6.3). */
export const DUREE_COOKIE_PASSATION = 30 * 24 * 60 * 60;

// ---------------------------------------------------------------------------
// Cycle de vie d'une passation
// ---------------------------------------------------------------------------

export type Identification = {
  elevePrenom: string;
  eleveNom: string;
  classe?: string | null;
  etablissement?: string | null;
};

export async function creerPassation(
  diagnosticId: string,
  identite: Identification,
): Promise<{ id: string; jeton: string }> {
  const db = createAdminClient();
  const jeton = randomBytes(32).toString("hex");

  const { data, error } = await db
    .from("passations")
    .insert({
      diagnostic_id: diagnosticId,
      origine: "libre",
      eleve_prenom: identite.elevePrenom.trim(),
      eleve_nom: identite.eleveNom.trim(),
      classe: identite.classe?.trim() || null,
      etablissement: identite.etablissement?.trim() || null,
      jeton_navigateur: hacher(jeton),
    })
    .select("id")
    .single();

  if (error) throw new Error(`création de la passation : ${error.message}`);
  return { id: data.id, jeton };
}

export type EtatPassation = {
  id: string;
  statut: "en_cours" | "soumise" | "abandonnee";
  elevePrenom: string;
  eleveNom: string;
  diagnostic: DiagnosticJouable;
  /** questionId -> réponse déjà enregistrée, pour reprendre où on en était. */
  reponses: Record<string, ReponseSaisie>;
  secondesPassees: number;
};

/**
 * Charge une passation si le jeton du navigateur correspond. Renvoie `null`
 * dans tous les autres cas — identifiant inconnu, jeton absent ou faux. On ne
 * distingue pas les causes : un message plus précis aiderait surtout celui qui
 * essaie des identifiants au hasard.
 */
export async function chargerPassation(
  passationId: string,
  jeton: string | undefined,
): Promise<EtatPassation | null> {
  if (!jeton) return null;
  const db = createAdminClient();

  const { data: passation } = await db
    .from("passations")
    .select(
      "id, statut, diagnostic_id, eleve_prenom, eleve_nom, jeton_navigateur, secondes_passees",
    )
    .eq("id", passationId)
    .maybeSingle();

  if (!passation || passation.jeton_navigateur !== hacher(jeton)) return null;

  const diagnostic = await chargerContenuParId(
    passation.diagnostic_id,
    passation.id,
  );
  if (!diagnostic) return null;

  const { data: lignes } = await db
    .from("reponses")
    .select("question_id, champ_id, valeur")
    .eq("passation_id", passationId);

  const reponses: Record<string, ReponseSaisie> = {};
  for (const ligne of lignes ?? []) {
    const valeur = ligne.valeur as Record<string, unknown>;
    if (ligne.champ_id) {
      const courant = reponses[ligne.question_id];
      const valeurs =
        courant?.type === "champs" ? { ...courant.valeurs } : {};
      valeurs[ligne.champ_id] = String(valeur.texte ?? "");
      reponses[ligne.question_id] = { type: "champs", valeurs };
    } else if (Array.isArray(valeur.optionIds)) {
      reponses[ligne.question_id] = {
        type: "choix",
        optionIds: valeur.optionIds as string[],
      };
    } else if (Array.isArray(valeur.ordreIds)) {
      reponses[ligne.question_id] = {
        type: "ordre",
        ordreIds: valeur.ordreIds as string[],
      };
    }
  }

  return {
    id: passation.id,
    statut: passation.statut,
    elevePrenom: passation.eleve_prenom,
    eleveNom: passation.eleve_nom,
    diagnostic,
    reponses,
    secondesPassees: passation.secondes_passees,
  };
}

export type ResumePassation = {
  id: string;
  statut: "en_cours" | "soumise" | "abandonnee";
  origine: "lien" | "libre";
  compteId: string | null;
  elevePrenom: string;
  eleveNom: string;
  matiere: string;
  niveau: string;
  diagnosticTitre: string;
};

/**
 * Le strict nécessaire pour décider quoi montrer après une soumission, sans
 * charger tout le contenu du diagnostic (§9.3).
 */
export async function resumePassation(
  passationId: string,
  jeton: string | undefined,
): Promise<ResumePassation | null> {
  if (!jeton) return null;
  const db = createAdminClient();

  const { data } = await db
    .from("passations")
    .select(
      "id, statut, origine, compte_id, jeton_navigateur, eleve_prenom, eleve_nom, diagnostics(titre, matiere, niveau)",
    )
    .eq("id", passationId)
    .maybeSingle();

  if (!data || data.jeton_navigateur !== hacher(jeton)) return null;

  const diagnostic = data.diagnostics as unknown as {
    titre: string;
    matiere: string;
    niveau: string;
  };

  return {
    id: data.id,
    statut: data.statut,
    origine: data.origine,
    compteId: data.compte_id,
    elevePrenom: data.eleve_prenom,
    eleveNom: data.eleve_nom,
    matiere: diagnostic.matiere,
    niveau: diagnostic.niveau,
    diagnosticTitre: diagnostic.titre,
  };
}

/**
 * Enregistre une réponse au fil de la saisie (§6.3).
 *
 * La valeur n'est jamais corrigée ici : `correcte` et `points_obtenus`
 * restent nuls jusqu'à la soumission. Noter au fil de l'eau reviendrait à
 * garder le corrigé à portée d'une requête pendant toute la passation.
 */
export async function enregistrerReponse(
  passationId: string,
  questionId: string,
  champId: string | null,
  valeur: unknown,
): Promise<void> {
  const db = createAdminClient();

  const { error } = await db.from("reponses").upsert(
    {
      passation_id: passationId,
      question_id: questionId,
      champ_id: champId,
      valeur: valeur as never,
      repondue_le: new Date().toISOString(),
    },
    { onConflict: "passation_id,question_id,champ_id" },
  );
  if (error) throw new Error(`enregistrement de la réponse : ${error.message}`);

  await db
    .from("passations")
    .update({ derniere_activite_le: new Date().toISOString() })
    .eq("id", passationId);
}


// ---------------------------------------------------------------------------
// Soumission
// ---------------------------------------------------------------------------

/**
 * Les chantiers d'un diagnostic et le rattachement de ses compétences (§7.3).
 *
 * Une base où la migration `chantiers` n'est pas encore appliquée répond
 * « table ou colonne inconnue » : on rend alors un diagnostic sans chantiers,
 * qui garde les cinq objectifs. Sans cela, un déploiement du code arrivé avant
 * la migration ferait échouer la soumission de chaque élève — et c'est un
 * enfant, devant son écran, qui le découvrirait. Toute autre erreur remonte.
 */
async function chantiersDuDiagnostic(
  db: ReturnType<typeof createAdminClient>,
  diagnosticId: string,
): Promise<{
  chantiers: { id: string; ordre: number; prioritaire: boolean }[];
  chantierParCompetence: Map<string, string>;
}> {
  const vide = { chantiers: [], chantierParCompetence: new Map<string, string>() };

  const { data: chantiers, error } = await db
    .from("chantiers")
    .select("id, ordre, prioritaire")
    .eq("diagnostic_id", diagnosticId);
  if (error) {
    if (schemaPasEncoreMigre(error)) return vide;
    throw new Error(`chantiers : ${error.message}`);
  }
  if (!chantiers || chantiers.length === 0) return vide;

  const { data: rattachements, error: erreurRattachements } = await db
    .from("competences")
    .select("id, chantier_id")
    .eq("diagnostic_id", diagnosticId)
    .not("chantier_id", "is", null);
  if (erreurRattachements)
    throw new Error(`rattachement aux chantiers : ${erreurRattachements.message}`);

  return {
    chantiers,
    chantierParCompetence: new Map(
      (rattachements ?? []).map((c) => [c.id, c.chantier_id as string]),
    ),
  };
}

/**
 * Note la passation et fige le bilan (§6.4).
 *
 * supabase-js ne sait pas ouvrir une transaction : l'écriture est donc
 * ordonnée pour que l'échec le plus probable soit aussi le moins grave. Tout
 * est calculé d'abord, puis les résultats sont écrits, et le passage en
 * « soumise » arrive **en dernier**. Si quelque chose casse en route, la
 * passation reste « en cours » et la soumission peut être relancée sans
 * doublon : les résultats figés sont effacés avant d'être réécrits.
 */
export async function soumettre(passationId: string): Promise<void> {
  const db = createAdminClient();

  const { data: passation } = await db
    .from("passations")
    .select("id, statut, diagnostic_id, commencee_le")
    .eq("id", passationId)
    .maybeSingle();
  if (!passation) throw new Error("passation introuvable");
  if (passation.statut === "soumise") return; // déjà fait, rien à refaire

  // --- le contenu, corrigé compris : on est côté serveur
  const { data: parties } = await db
    .from("parties")
    .select("id")
    .eq("diagnostic_id", passation.diagnostic_id);
  const idsParties = (parties ?? []).map((p) => p.id);

  const { data: questions } = await db
    .from("questions")
    .select(
      "id, type, points, est_defi, erreur_revelatrice, options(id, est_correcte), champs(id, type_saisie, reponses_acceptees, points, unite), elements_ordre(id, position_attendue), questions_competences(competence_id, poids)",
    )
    .in("partie_id", idsParties)
    .eq("statut", "publie");

  const { data: lignes } = await db
    .from("reponses")
    .select("question_id, champ_id, valeur")
    .eq("passation_id", passationId);

  // --- les réponses, remises en forme pour la notation
  const saisies = new Map<string, ReponseSaisie>();
  for (const ligne of lignes ?? []) {
    const valeur = ligne.valeur as Record<string, unknown>;
    if (ligne.champ_id) {
      const courant = saisies.get(ligne.question_id);
      const valeurs: Record<string, string> =
        courant?.type === "champs" ? { ...courant.valeurs } : {};
      valeurs[ligne.champ_id] = String(valeur.texte ?? "");
      saisies.set(ligne.question_id, { type: "champs", valeurs });
    } else if (Array.isArray(valeur.optionIds)) {
      saisies.set(ligne.question_id, {
        type: "choix",
        optionIds: valeur.optionIds as string[],
      });
    } else if (Array.isArray(valeur.ordreIds)) {
      saisies.set(ligne.question_id, {
        type: "ordre",
        ordreIds: valeur.ordreIds as string[],
      });
    }
  }

  // --- notation
  const notables: QuestionNotable[] = (questions ?? []).map((q) => ({
    id: q.id,
    type: q.type,
    points: Number(q.points),
    estDefi: q.est_defi,
    options: (q.options ?? []).map((o: { id: string; est_correcte: boolean }) => ({
      id: o.id,
      estCorrecte: o.est_correcte,
    })),
    elements: (q.elements_ordre ?? []).map(
      (e: { id: string; position_attendue: number }) => ({
        id: e.id,
        positionAttendue: e.position_attendue,
      }),
    ),
    champs: (q.champs ?? []).map(
      (c: {
        id: string;
        type_saisie: TypeSaisie;
        reponses_acceptees: string[];
        points: number;
        unite: string | null;
      }) => ({
        id: c.id,
        typeSaisie: c.type_saisie,
        reponsesAcceptees: c.reponses_acceptees ?? [],
        points: Number(c.points),
        unite: c.unite,
      }),
    ),
  }));

  const notations = notables.map((q) => noterQuestion(q, saisies.get(q.id)));
  const totaux = totaliser(notations);

  const liens = (questions ?? []).flatMap((q) =>
    (q.questions_competences ?? []).map(
      (qc: { competence_id: string; poids: number }) => ({
        questionId: q.id,
        competenceId: qc.competence_id,
        poids: Number(qc.poids),
      }),
    ),
  );
  const resultats = calculerCompetences(notations, liens);

  const { data: competences } = await db
    .from("competences")
    .select("id, libelle, objectif, chapitre, ordre")
    .eq("diagnostic_id", passation.diagnostic_id)
    .order("ordre");

  // Un diagnostic qui a des chantiers est restitué par chantiers (§7.3) ; les
  // autres gardent les cinq objectifs (§7.3 bis). Jamais les deux : une
  // famille ne doit pas lire deux listes de priorités qui se contredisent.
  const { chantiers, chantierParCompetence } = await chantiersDuDiagnostic(
    db,
    passation.diagnostic_id,
  );
  const parChantiers = chantiers.length > 0 && chantierParCompetence.size > 0;

  const resultatsChantiers = parChantiers
    ? calculerChantiers(notations, liens, chantierParCompetence, chantiers)
    : [];

  // Les erreurs révélatrices des questions effectivement ratées, par
  // compétence : c'est ce qui donne le « pourquoi » d'un objectif (§7.3).
  //
  // « Effectivement ratées » exclut les questions **sans réponse**. Une case
  // laissée vide fait bien baisser le niveau de maîtrise — ne pas répondre est
  // une information — mais elle ne dit rien de la confusion de l'élève.
  // Afficher « 3,5 placé en premier » à une famille dont l'enfant n'a rien
  // écrit, c'est lui raconter une erreur qui n'a pas eu lieu.
  const aRepondu = (reponse: ReponseSaisie | undefined) => {
    if (!reponse) return false;
    if (reponse.type === "choix") return reponse.optionIds.length > 0;
    if (reponse.type === "ordre") return reponse.ordreIds.length > 0;
    return Object.values(reponse.valeurs).some((v) => v.trim() !== "");
  };

  const erreursParCompetence: Record<string, string[]> = {};
  const parQuestion = new Map(notations.map((n) => [n.questionId, n]));
  for (const q of questions ?? []) {
    const notation = parQuestion.get(q.id);
    if (!notation || notation.correcte === true || !q.erreur_revelatrice) continue;
    if (!aRepondu(saisies.get(q.id))) continue;
    for (const qc of q.questions_competences ?? []) {
      const cle = (qc as { competence_id: string }).competence_id;
      (erreursParCompetence[cle] ??= []).push(q.erreur_revelatrice);
    }
  }

  const objectifs = parChantiers
    ? []
    : choisirObjectifs(
    resultats,
    (competences ?? []).map((c) => ({
      id: c.id,
      libelle: c.libelle,
      objectif: c.objectif,
      chapitre: c.chapitre,
      ordre: c.ordre,
    })),
    erreursParCompetence,
  );

  // --- écriture : les détails d'abord, le statut en dernier
  //
  // En une seule requête, et non une par champ : l'élève attend devant son
  // écran que son bilan se calcule. Soixante allers-retours jusqu'à Francfort
  // faisaient durer la soumission une dizaine de secondes, pour un travail que
  // la base fait d'un coup.
  const misesAJour = (lignes ?? []).map((ligne) => {
    const notation = parQuestion.get(ligne.question_id);
    const champ = ligne.champ_id
      ? notation?.champs.find((c) => c.champId === ligne.champ_id)
      : null;

    return {
      passation_id: passationId,
      question_id: ligne.question_id,
      champ_id: ligne.champ_id,
      valeur: ligne.valeur,
      correcte: ligne.champ_id
        ? (champ?.correcte ?? null)
        : (notation?.correcte ?? null),
      points_obtenus: ligne.champ_id
        ? (champ?.points ?? 0)
        : (notation?.points ?? 0),
    };
  });

  if (misesAJour.length > 0) {
    const { error } = await db
      .from("reponses")
      .upsert(misesAJour, { onConflict: "passation_id,question_id,champ_id" });
    if (error) throw new Error(`notation des réponses : ${error.message}`);
  }

  await db.from("resultats_competences").delete().eq("passation_id", passationId);
  if (resultats.length > 0) {
    const { error } = await db.from("resultats_competences").insert(
      resultats.map((r) => ({
        passation_id: passationId,
        competence_id: r.competenceId,
        points: r.points,
        points_max: r.pointsMax,
        niveau_maitrise: r.niveau,
      })),
    );
    if (error) throw new Error(`résultats par compétence : ${error.message}`);
  }

  await db.from("objectifs").delete().eq("passation_id", passationId);
  if (objectifs.length > 0) {
    const { error } = await db.from("objectifs").insert(
      objectifs.map((o) => ({
        passation_id: passationId,
        rang: o.rang,
        competence_id: o.competenceId,
        intitule: o.intitule,
        pourquoi: o.pourquoi,
      })),
    );
    if (error) throw new Error(`objectifs : ${error.message}`);
  }

  if (parChantiers) {
    await db.from("resultats_chantiers").delete().eq("passation_id", passationId);
  }
  if (resultatsChantiers.length > 0) {
    const { error } = await db.from("resultats_chantiers").insert(
      resultatsChantiers.map((r) => ({
        passation_id: passationId,
        chantier_id: r.chantierId,
        points: r.points,
        points_max: r.pointsMax,
        questions_evaluees: r.questionsEvaluees,
        questions_ratees: r.questionsRatees.length,
        statut: r.statut,
        rang: r.rang,
      })),
    );
    if (error) throw new Error(`résultats par chantier : ${error.message}`);
  }

  const secondes = Math.max(
    0,
    Math.round((Date.now() - new Date(passation.commencee_le).getTime()) / 1000),
  );

  const { error } = await db
    .from("passations")
    .update({
      statut: "soumise",
      soumise_le: new Date().toISOString(),
      secondes_passees: secondes,
      score: totaux.score,
      score_max: totaux.scoreMax,
      score_defi: totaux.scoreDefi,
      score_defi_max: totaux.scoreDefiMax,
    })
    .eq("id", passationId);
  if (error) throw new Error(`clôture de la passation : ${error.message}`);
}
