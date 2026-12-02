import "server-only";

/**
 * Envoi des emails transactionnels (specs §14).
 *
 * Sans `RESEND_API_KEY`, les messages sont **écrits dans la console du
 * serveur** au lieu d'être envoyés. C'est voulu : en local on veut relire le
 * texte et cliquer le lien sans configurer quoi que ce soit, et en production
 * l'absence de clé fait échouer le build (`src/lib/env.ts`) plutôt que de
 * laisser des familles sans invitation.
 *
 * Le corps est écrit en texte **et** en HTML. Le texte n'est pas une
 * politesse : beaucoup de messageries d'établissement scolaire coupent le HTML,
 * et un lien de diagnostic doit rester cliquable partout.
 */

export type Message = {
  destinataire: string;
  sujet: string;
  texte: string;
  html: string;
};

export type ResultatEnvoi =
  | { ok: true; simule: boolean; id?: string }
  | { ok: false; erreur: string };

const EXPEDITEUR_PAR_DEFAUT = "Diagnostic Parkours <onboarding@resend.dev>";

export function expediteur() {
  return process.env.EMAIL_EXPEDITEUR?.trim() || EXPEDITEUR_PAR_DEFAUT;
}

export async function envoyer(message: Message): Promise<ResultatEnvoi> {
  const cle = process.env.RESEND_API_KEY?.trim();

  if (!cle) {
    console.log(
      [
        "",
        "──────── EMAIL SIMULÉ (RESEND_API_KEY absente) ────────",
        `De      : ${expediteur()}`,
        `À       : ${message.destinataire}`,
        `Sujet   : ${message.sujet}`,
        "",
        message.texte,
        "───────────────────────────────────────────────────────",
        "",
      ].join("\n"),
    );
    return { ok: true, simule: true };
  }

  try {
    const reponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cle}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: expediteur(),
        to: [message.destinataire],
        subject: message.sujet,
        text: message.texte,
        html: message.html,
      }),
    });

    const corps = (await reponse.json()) as { id?: string; message?: string };

    if (!reponse.ok) {
      // Le message de Resend est précieux au diagnostic — domaine non vérifié,
      // expéditeur refusé, quota — et il ne doit jamais être montré au
      // destinataire. Journalisé, donc.
      console.error(
        `[email] refus de Resend (${reponse.status}) : ${corps.message ?? "sans détail"}`,
      );
      return {
        ok: false,
        erreur: corps.message ?? `Resend a répondu ${reponse.status}.`,
      };
    }

    return { ok: true, simule: false, id: corps.id };
  } catch (e) {
    console.error(`[email] envoi impossible : ${(e as Error).message}`);
    return { ok: false, erreur: (e as Error).message };
  }
}

/** Gabarit HTML commun : sobre, lisible, sans image ni police distante. */
function gabarit(titre: string, corps: string, lien?: { url: string; libelle: string }) {
  return `<!doctype html><html lang="fr"><body style="margin:0;padding:24px;background:#f1f5fd;font:16px/1.6 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#3d4b5c">
  <table role="presentation" style="max-width:560px;margin:0 auto;background:#fff;border-radius:14px;padding:28px">
    <tr><td>
      <p style="margin:0 0 18px;font-size:14px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#2563eb">Diagnostic Parkours</p>
      <h1 style="margin:0 0 14px;font-size:22px;line-height:1.25;color:#12263a">${titre}</h1>
      ${corps}
      ${
        lien
          ? `<p style="margin:26px 0 8px"><a href="${lien.url}" style="display:inline-block;background:#2563eb;color:#fff;text-decoration:none;font-weight:800;padding:14px 26px;border-radius:999px">${lien.libelle}</a></p>
             <p style="margin:0;font-size:13px;color:#64748b">Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :<br><span style="word-break:break-all">${lien.url}</span></p>`
          : ""
      }
      <p style="margin:26px 0 0;font-size:13px;color:#64748b;border-top:1px solid #e2e8f3;padding-top:14px">
        Diagnostic — un service Parkours. Une question&nbsp;? Répondez à ce message ou écrivez à stages@parkours.fr.
      </p>
    </td></tr>
  </table>
</body></html>`;
}

export type ContexteInvitation = {
  destinataire: string;
  nomDestinataire?: string | null;
  elevePrenom?: string | null;
  matiereLibelle: string;
  niveauLibelle: string;
  dureeMin: number;
  url: string;
};

/** Invitation à faire passer un diagnostic (§8.3). */
export function messageInvitation(c: ContexteInvitation): Message {
  const enfant = c.elevePrenom ? ` à ${c.elevePrenom}` : " à votre enfant";
  const bonjour = c.nomDestinataire ? `Bonjour ${c.nomDestinataire},` : "Bonjour,";

  const texte = [
    bonjour,
    "",
    `L'équipe Parkours vous propose de faire passer${enfant} un diagnostic de ${c.matiereLibelle.toLowerCase()} — ${c.niveauLibelle.toLowerCase()}.`,
    "",
    `C'est un test de positionnement d'environ ${c.dureeMin} minutes. Il n'y a rien à installer et aucun compte à créer : votre enfant ouvre le lien, écrit son prénom et son nom, et répond seul.`,
    "",
    "À la fin, ce même lien donne accès au bilan : la maîtrise notion par notion, les chapitres à revoir en priorité, et la correction expliquée de chaque question.",
    "",
    c.url,
    "",
    "Conservez ce message : le lien reste valable un an pour consulter le bilan.",
    "",
    "L'équipe Parkours",
  ].join("\n");

  const html = gabarit(
    `Un diagnostic de ${c.matiereLibelle.toLowerCase()} pour${enfant}`,
    `<p style="margin:0 0 14px">${bonjour}</p>
     <p style="margin:0 0 14px">L'équipe Parkours vous propose de faire passer${enfant} un <strong>diagnostic de ${c.matiereLibelle.toLowerCase()}</strong> — ${c.niveauLibelle.toLowerCase()}.</p>
     <p style="margin:0 0 14px">C'est un test de positionnement d'environ <strong>${c.dureeMin} minutes</strong>. Rien à installer, aucun compte à créer : votre enfant ouvre le lien, écrit son prénom et son nom, et répond seul.</p>
     <p style="margin:0">À la fin, ce même lien donne accès au bilan : la maîtrise notion par notion, les chapitres à revoir en priorité, et la correction expliquée de chaque question.</p>`,
    { url: c.url, libelle: "Ouvrir le diagnostic" },
  );

  return {
    destinataire: c.destinataire,
    sujet: `Diagnostic de ${c.matiereLibelle.toLowerCase()} — ${c.niveauLibelle}`,
    texte,
    html,
  };
}

/** Relance d'une invitation restée sans suite (§11.1). */
export function messageRelance(c: ContexteInvitation): Message {
  const enfant = c.elevePrenom ? ` de ${c.elevePrenom}` : " de votre enfant";
  const bonjour = c.nomDestinataire ? `Bonjour ${c.nomDestinataire},` : "Bonjour,";

  const texte = [
    bonjour,
    "",
    `Le diagnostic${enfant} en ${c.matiereLibelle.toLowerCase()} n'a pas encore été commencé. Le lien est toujours actif :`,
    "",
    c.url,
    "",
    `Il faut compter environ ${c.dureeMin} minutes, dans le calme, sans aide.`,
    "",
    "Si ce n'est plus le moment, vous pouvez ignorer ce message — nous ne vous relancerons pas à nouveau.",
    "",
    "L'équipe Parkours",
  ].join("\n");

  const html = gabarit(
    `Le diagnostic${enfant} vous attend`,
    `<p style="margin:0 0 14px">${bonjour}</p>
     <p style="margin:0 0 14px">Le diagnostic${enfant} en <strong>${c.matiereLibelle.toLowerCase()}</strong> n'a pas encore été commencé. Le lien est toujours actif.</p>
     <p style="margin:0">Il faut compter environ <strong>${c.dureeMin} minutes</strong>, dans le calme, sans aide. Si ce n'est plus le moment, ignorez simplement ce message : nous ne relancerons pas une seconde fois.</p>`,
    { url: c.url, libelle: "Ouvrir le diagnostic" },
  );

  return {
    destinataire: c.destinataire,
    sujet: `Rappel — diagnostic de ${c.matiereLibelle.toLowerCase()}`,
    texte,
    html,
  };
}
