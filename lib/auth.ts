import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE = "mediflow_session";
const TTL = 60 * 60 * 12;
function secret() { return process.env.SESSION_SECRET || "development-only-session-secret-change-me"; }
function sign(value: string) { return createHmac("sha256", secret()).update(value).digest("hex"); }

export function createSession() {
  const payload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + TTL })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}
export function verifySession(value?: string) {
  if (!value) return false;
  const [payload, signature] = value.split(".");
  if (!payload || !signature) return false;
  const expected = sign(payload);
  if (signature.length !== expected.length || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return false;
  try { return JSON.parse(Buffer.from(payload, "base64url").toString()).exp > Date.now() / 1000; } catch { return false; }
}
export async function isAuthenticated() { return verifySession((await cookies()).get(COOKIE)?.value); }
export async function requireAuth() { if (!(await isAuthenticated())) throw new Error("UNAUTHORIZED"); }
export const sessionCookie = COOKIE;
