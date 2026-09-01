import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { db } from "./db";

/**
 * Single-owner authentication.
 *
 * The session is a signed JWT held in an httpOnly cookie. There is only one
 * account, but the app is internet-facing, so it is still a real password
 * behind a real signature rather than an open door.
 */

const COOKIE_NAME = "asf_session";
const SESSION_DAYS = 30;

function secret(): Uint8Array {
  const value = process.env.AUTH_SECRET;
  if (!value || value.length < 32) {
    throw new Error(
      "AUTH_SECRET is missing or too short — set a 32+ character secret in .env",
    );
  }
  return new TextEncoder().encode(value);
}

export type SessionUser = {
  id: string;
  username: string;
  displayName: string;
};

/** Verifies a username/password pair. Returns null on any failure. */
export async function verifyCredentials(
  username: string,
  password: string,
): Promise<SessionUser | null> {
  const user = await db.user.findUnique({
    where: { username: username.trim() },
  });

  // Compare even when the user is missing, so a wrong username and a wrong
  // password take the same amount of time.
  const hash = user?.passwordHash ?? "$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinv";
  const ok = await bcrypt.compare(password, hash);

  if (!user || !ok) return null;
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
  };
}

export async function createSession(user: SessionUser): Promise<void> {
  const token = await new SignJWT({
    username: user.username,
    displayName: user.displayName,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(secret());

  const store = await cookies();
  store.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  store.delete(COOKIE_NAME);
}

/** Current user, or null if not signed in. Safe to call anywhere. */
export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, secret());
    if (!payload.sub) return null;
    return {
      id: payload.sub,
      username: String(payload.username ?? ""),
      displayName: String(payload.displayName ?? "Owner"),
    };
  } catch {
    // Expired or tampered-with token — treat as signed out.
    return null;
  }
}

/** Current user, or redirect to the login page. Use in every protected route. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}
