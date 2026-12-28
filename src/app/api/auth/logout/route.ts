import { cookies } from "next/headers";
import { SESSION_COOKIE, deleteSession, getAuthToken } from "@/lib/auth";

export async function POST() {
  const { token } = await getAuthToken();
  if (token) deleteSession(token);
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  return Response.json({ ok: true });
}
