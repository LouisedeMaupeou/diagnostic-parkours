"use server";

import { revalidatePath } from "next/cache";

import { basculerPublication } from "@/lib/administration.ts";

/**
 * Publier ou retirer un diagnostic (§4.4, §11.4).
 *
 * Le contrôle du rôle est dans `basculerPublication`, au plus près de
 * l'écriture.
 */
export async function publier(diagnosticId: string, publie: boolean) {
  await basculerPublication(diagnosticId, publie);
  revalidatePath("/admin/contenu");
  revalidatePath("/");
}
