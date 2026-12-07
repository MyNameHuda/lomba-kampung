// Auth helpers — sealed session cookies (h3 useSession) + scrypt password hashing.
import { type H3Event, createError, useSession } from "h3";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { getAdminPasswordHash } from "./db/settings";

export type SessionData = {
  isAdmin?: boolean;
  loginAt?: number;
  pwToken?: string;
};

const SESSION_COOKIE_NAME = "lomba_kampung_session";
const SESSION_TTL_SEC = 60 * 60 * 8; // 8 hours
const SESSION_TTL_MS = SESSION_TTL_SEC * 1000;

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;

function getSessionPassword(): string {
  const pwd = process.env.NUXT_SESSION_PASSWORD || "";
  if (process.env.NODE_ENV === "production") {
    if (!pwd || pwd.length < 32) {
      throw new Error(
        "NUXT_SESSION_PASSWORD env var is required in production and must be at least 32 characters. " +
          "Generate one with: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\""
      );
    }
    return pwd;
  }
  return pwd || "dev_password_min_32_chars_change_me_please_xx";
}

// Short fingerprint of the current admin password hash stored inside the sealed
// session cookie. Changing the admin password immediately changes this token
// and revokes all other active admin sessions across serverless instances.
export function computePasswordToken(passwordHash: string): string {
  return createHash("sha256")
    .update("pw_tok_v1:" + passwordHash)
    .digest("hex")
    .slice(0, 24);
}

function safeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export async function getAdminSession(event: H3Event) {
  return await useSession<SessionData>(event, {
    password: getSessionPassword(),
    name: SESSION_COOKIE_NAME,
    maxAge: SESSION_TTL_SEC,
    sessionHeader: false,
    cookie: {
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      path: "/",
    },
  });
}

// Passive check for presence of the session cookie without calling useSession.
export function hasSessionCookie(event: H3Event): boolean {
  const cookieHeader = event.node.req.headers.cookie;
  if (!cookieHeader) return false;
  return cookieHeader.includes(`${SESSION_COOKIE_NAME}=`);
}

export async function isAuthenticated(event: H3Event): Promise<boolean> {
  const session = await getAdminSession(event);
  if (!session.data.isAdmin) return false;

  // Enforce absolute session TTL server-side in addition to cookie maxAge.
  const loginAt = session.data.loginAt;
  if (typeof loginAt !== "number" || Date.now() - loginAt > SESSION_TTL_MS) {
    await session.clear();
    return false;
  }

  // Verify password token so password changes immediately revoke old sessions.
  const pwToken = session.data.pwToken;
  if (typeof pwToken !== "string" || !pwToken) {
    await session.clear();
    return false;
  }
  const currentHash = await getAdminPasswordHash();
  if (!currentHash) return false;

  const expectedToken = computePasswordToken(currentHash);
  if (!safeEqualString(pwToken, expectedToken)) {
    await session.clear();
    return false;
  }

  return true;
}

// Throw 401 if not authenticated. Use at the top of every admin API handler.
export async function requireAuth(event: H3Event) {
  const ok = await isAuthenticated(event);
  if (!ok) {
    throw createError({ statusCode: 401, statusMessage: "Unauthorized" });
  }
  return await getAdminSession(event);
}

// Strong password hashing using Node's built-in scrypt (per-password random 16-byte salt).
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  }).toString("hex");
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt}$${derived}`;
}

export function needsPasswordRehash(hash: string): boolean {
  return !hash.startsWith("scrypt$");
}

function legacySha256(password: string): string {
  return "sha256$" + createHash("sha256").update(password + "lomba_salt_2026").digest("hex");
}

// Supports both scrypt$ and legacy sha256$ hashes using constant-time comparison.
export function verifyPassword(password: string, hash: string): boolean {
  if (!hash) return false;

  if (hash.startsWith("scrypt$")) {
    const parts = hash.split("$");
    if (parts.length !== 6) return false;
    const N = Number(parts[1]);
    const r = Number(parts[2]);
    const p = Number(parts[3]);
    const salt = parts[4];
    const expectedHex = parts[5];
    if (!Number.isInteger(N) || !Number.isInteger(r) || !Number.isInteger(p) || !salt || !expectedHex) {
      return false;
    }
    try {
      const expectedBuf = Buffer.from(expectedHex, "hex");
      const actualBuf = scryptSync(password, salt, expectedBuf.length, { N, r, p });
      if (actualBuf.length !== expectedBuf.length) return false;
      return timingSafeEqual(actualBuf, expectedBuf);
    } catch {
      return false;
    }
  }

  if (hash.startsWith("sha256$")) {
    return safeEqualString(legacySha256(password), hash);
  }

  return false;
}
