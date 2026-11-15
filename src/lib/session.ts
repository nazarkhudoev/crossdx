import "server-only";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/lib/auth";
import { db, schema } from "@/lib/db";

export type PatientProfile = typeof schema.patientProfile.$inferSelect;

export type SignedInUser = { id: string; phoneNumber: string | null };

/** The signed-in user, or null. Cached for the duration of one request. */
export const getSignedInUser = cache(async (): Promise<SignedInUser | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const phone = (session.user as { phoneNumber?: string | null }).phoneNumber ?? null;
  return { id: session.user.id, phoneNumber: phone };
});

export const getProfile = cache(async (userId: string): Promise<PatientProfile | null> => {
  const [profile] = await db
    .select()
    .from(schema.patientProfile)
    .where(eq(schema.patientProfile.userId, userId))
    .limit(1);
  return profile ?? null;
});

/** For pages and actions that need a verified phone session. */
export async function requireUser(): Promise<SignedInUser> {
  const user = await getSignedInUser();
  if (!user) redirect("/log-in");
  return user;
}

/** For the patient portal: a session and a completed profile. */
export async function requirePatient(): Promise<{ user: SignedInUser; profile: PatientProfile }> {
  const user = await requireUser();
  const profile = await getProfile(user.id);
  if (!profile) redirect("/sign-up/profile");
  return { user, profile };
}
