export const SESSION_COOKIE_NAME = "acu_rn_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface SessionUser {
  id: string;
  username: string;
  displayName: string;
}

interface SessionPayload extends SessionUser {
  exp: number;
}

const USERNAME_REGEX = /^[a-z0-9._-]{3,32}$/;

export function validateUsername(raw: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = raw.trim().toLowerCase();
  if (!USERNAME_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: "Username must be 3–32 characters (letters, numbers, ., _, -).",
    };
  }
  return { valid: true, normalized };
}

export function validatePassword(raw: string): {
  valid: boolean;
  error?: string;
} {
  if (!raw || raw.length < 6) {
    return {
      valid: false,
      error: "Password must be at least 6 characters.",
    };
  }
  if (raw.length > 128) {
    return {
      valid: false,
      error: "Password must be 128 characters or fewer.",
    };
  }
  return { valid: true };
}

export function sanitizeNextPath(nextParam: string | null): string {
  if (!nextParam) return "/";
  const trimmed = nextParam.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return "/";
  if (trimmed === "/login" || trimmed === "/register") return "/";
  return trimmed;
}

function getSessionSecret(): string {
  const secret = process.env.AUTH_SESSION_SECRET;
  if (secret && secret.length >= 16) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SESSION_SECRET must be set in production.");
  }
  return "dev-fallback-session-secret-change-me";
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") +
    "===".slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function getHmacKey(secret: string): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function createSessionToken(
  user: SessionUser,
  ttlSeconds: number = SESSION_TTL_SECONDS,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): Promise<string> {
  const payload: SessionPayload = {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    exp: nowSeconds + ttlSeconds,
  };
  const encodedPayload = toBase64Url(
    new TextEncoder().encode(JSON.stringify(payload))
  );
  const key = await getHmacKey(getSessionSecret());
  const sigBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(encodedPayload)
  );
  const encodedSig = toBase64Url(new Uint8Array(sigBuffer));
  return `${encodedPayload}.${encodedSig}`;
}

export async function verifySessionToken(
  token: string | undefined | null,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): Promise<SessionUser | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encodedPayload, encodedSig] = parts;
  if (!encodedPayload || !encodedSig) return null;

  try {
    const key = await getHmacKey(getSessionSecret());
    const sigBytes = fromBase64Url(encodedSig);
    const sigArrayBuffer = new ArrayBuffer(sigBytes.byteLength);
    new Uint8Array(sigArrayBuffer).set(sigBytes);
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      sigArrayBuffer,
      new TextEncoder().encode(encodedPayload)
    );
    if (!valid) return null;

    const payloadBytes = fromBase64Url(encodedPayload);
    const parsed = JSON.parse(
      new TextDecoder().decode(payloadBytes)
    ) as Partial<SessionPayload>;

    if (
      !parsed ||
      typeof parsed.id !== "string" ||
      typeof parsed.username !== "string" ||
      typeof parsed.displayName !== "string" ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }

    if (parsed.exp <= nowSeconds) return null;

    return {
      id: parsed.id,
      username: parsed.username,
      displayName: parsed.displayName,
    };
  } catch {
    return null;
  }
}
