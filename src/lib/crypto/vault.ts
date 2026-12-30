import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const DEFAULT_ENV_KEYS = ['INTEGRATION_ENCRYPTION_SECRET', 'AI_KEY_ENCRYPTION_SECRET'] as const;

function deriveKeyFromRawSecret(raw: string): Buffer {
  const buf = Buffer.from(raw);
  if (buf.length === 32) {
    return buf;
  }
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  return crypto.createHash('sha256').update(raw).digest();
}

function getCandidateKeys(envKeys: readonly string[] = DEFAULT_ENV_KEYS): Buffer[] {
  const keys: Buffer[] = [];
  for (const envName of envKeys) {
    const val = process.env[envName];
    if (val && val.trim().length > 0) {
      keys.push(deriveKeyFromRawSecret(val.trim()));
    }
  }
  if (keys.length === 0) {
    throw new Error(
      `Missing encryption secret. Configure ${envKeys.join(' or ')} in server environment.`
    );
  }
  return keys;
}

export function isEncryptedSecret(value: string | null | undefined): boolean {
  if (!value) return false;
  const parts = value.split(':');
  if (parts.length !== 3) return false;
  return (
    /^[0-9a-f]{32}$/i.test(parts[0]) &&
    /^[0-9a-f]{32}$/i.test(parts[1]) &&
    /^[0-9a-f]+$/i.test(parts[2])
  );
}

export function encryptSecret(
  plain: string,
  envKeys: readonly string[] = DEFAULT_ENV_KEYS
): string {
  const [primaryKey] = getCandidateKeys(envKeys);
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, primaryKey, iv);

  let encrypted = cipher.update(plain, 'utf8', 'hex');
  encrypted += cipher.final('hex');

  const authTag = cipher.getAuthTag().toString('hex');
  return `${iv.toString('hex')}:${authTag}:${encrypted}`;
}

export function decryptSecret(
  cipherText: string,
  envKeys: readonly string[] = DEFAULT_ENV_KEYS
): string {
  const parts = cipherText.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted secret format');
  }

  const iv = Buffer.from(parts[0], 'hex');
  const authTag = Buffer.from(parts[1], 'hex');
  const encryptedText = parts[2];
  const candidateKeys = getCandidateKeys(envKeys);

  let lastError: unknown = null;
  for (const key of candidateKeys) {
    try {
      const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
      decipher.setAuthTag(authTag);
      let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
      decrypted += decipher.final('utf8');
      return decrypted;
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Failed to decrypt secret');
}

export function resolveStoredSecret(
  stored: string,
  markedEncrypted?: boolean | null,
  envKeys: readonly string[] = DEFAULT_ENV_KEYS
): string {
  if (markedEncrypted || isEncryptedSecret(stored)) {
    return decryptSecret(stored, envKeys);
  }
  return stored;
}

export function timingSafeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function createSignedState(payload: Record<string, unknown>): string {
  const [signingKey] = getCandidateKeys();
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', signingKey).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySignedState<T extends Record<string, unknown>>(token: string): T | null {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;

  const encoded = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  const candidateKeys = getCandidateKeys();

  for (const key of candidateKeys) {
    const expectedSig = crypto.createHmac('sha256', key).update(encoded).digest('base64url');
    if (timingSafeCompare(providedSig, expectedSig)) {
      try {
        return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
      } catch {
        return null;
      }
    }
  }

  return null;
}
