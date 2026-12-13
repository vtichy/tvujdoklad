/** Authentication and encryption use separate derivations of the user's password. */
export async function accountCredential(email: string, password: string): Promise<string> {
  if (password.length < 14 || password.length > 256) throw new Error('WEAK_ACCOUNT_PASSWORD');
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      iterations: 600_000,
      salt: encoder.encode(`tvujdoklad-account-auth:1:${email.trim().toLowerCase()}`),
    },
    key,
    256,
  );
  return Array.from(new Uint8Array(bits), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
