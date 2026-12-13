import { validateEnvelope, isSealed } from '@tvujdoklad/core/crypto';
import { reject } from './auth.ts';

export const maxManifest = 20 * 1024 * 1024;
export const maxBlob = 28 * 1024 * 1024;

export function uuid(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value)
  );
}

export function ciphertext(value: unknown) {
  if (!isSealed(value))
    reject(400, 'INVALID_CIPHERTEXT', 'Only sealed encrypted objects are accepted.');
}

export function objectIds(value: unknown, limit = 100000): string[] {
  if (
    !Array.isArray(value) ||
    value.length > limit ||
    value.some((id) => !uuid(id)) ||
    new Set(value).size !== value.length
  )
    reject(400, 'INVALID_CIPHERTEXT', 'Invalid encrypted object references.');
  return value;
}

export function storedEnvelope(value: unknown) {
  const envelope = validateEnvelope(value);
  if (
    Object.keys(envelope.kdf).sort().join(',') !== 'iterations,name,salt' ||
    (envelope.parent !== null && !uuid(envelope.parent)) ||
    Object.keys(envelope).sort().join(',') !==
      'format,id,index,kdf,parent,passwordKey,records,recoveryKey,revision,version' ||
    !uuid(envelope.id) ||
    !uuid(envelope.revision)
  )
    reject(400, 'INVALID_CIPHERTEXT', 'Invalid encrypted manifest.');
  if (Buffer.byteLength(JSON.stringify(envelope)) > maxManifest)
    reject(413, 'PAYLOAD_TOO_LARGE', 'Manifest exceeds the size limit.');
  return envelope;
}
