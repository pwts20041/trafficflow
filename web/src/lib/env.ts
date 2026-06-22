/** Production-safe environment accessors. */

export function isProduction(): boolean {
  return process.env.NODE_ENV === 'production';
}

export function isDemoEnabled(): boolean {
  return process.env.ENABLE_DEMO_FEATURES === 'true' || !isProduction();
}

export function getJwtSecret(): Uint8Array {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret && isProduction()) {
    throw new Error('NEXTAUTH_SECRET is required in production');
  }
  if (secret && secret.length < 32 && isProduction()) {
    throw new Error('NEXTAUTH_SECRET must be at least 32 characters in production');
  }
  return new TextEncoder().encode(secret || 'dev-secret-change-me-local-only');
}

export function assertStorageConfigured(): void {
  if (!isProduction()) return;
  const key = process.env.STORAGE_ACCESS_KEY;
  const secret = process.env.STORAGE_SECRET_KEY;
  if (!key || !secret || key === 'minioadmin' || secret === 'minioadmin') {
    throw new Error('Production requires non-default STORAGE_ACCESS_KEY and STORAGE_SECRET_KEY');
  }
}
