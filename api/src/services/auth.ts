import { eq } from "drizzle-orm";

import { db } from "@/db";
import { users } from "@/db/schema";
import { deleteSession, getSession } from "@/lib/auth/session";

export async function getCurrentUserFromToken(token?: string) {
  if (!token) {
    return null;
  }

  const session = await getSession(token);

  if (!session) {
    return null;
  }

  const [user] = await db
    .select({
      id: users.id,
      fullName: users.fullName,
      email: users.email,
      imageUrl: users.imageUrl,
      role: users.role,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, session.userId))
    .limit(1);

  return user ? { ...user, role: user.role || "USER" } : null;
}

export async function deleteSessionForToken(token?: string) {
  if (token) {
    await deleteSession(token);
  }
}