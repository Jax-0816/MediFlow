import { cookies } from "next/headers";import { sessionCookie } from "@/lib/auth";export async function POST(){(await cookies()).delete(sessionCookie);return Response.json({ok:true})}
