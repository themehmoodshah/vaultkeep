const PREFIX = 'pbkdf2-v1:';
function hex(bytes: Uint8Array): string {
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}
async function digest(pin: string, salt: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({name: 'PBKDF2', salt: salt as BufferSource, iterations: 600000, hash: 'SHA-256'}, key, 256);
  return hex(new Uint8Array(bits));
}
export async function createPinVerifier(pin: string): Promise<string> {
  if (!/^\d{4}$/.test(pin)) throw new Error('Invalid PIN');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return PREFIX + hex(salt) + ':' + await digest(pin, salt);
}
export async function upgradePinVerifier(value: string | undefined): Promise<string | undefined> {
  if (!value || value.startsWith(PREFIX)) return value;
  return createPinVerifier(value);
}
export async function verifyPin(pin: string, stored: string): Promise<boolean> {
  if (!/^\d{4}$/.test(pin)) return false;
  if (!stored.startsWith(PREFIX)) return pin === stored; // Legacy web data only.
  const parts = stored.split(':');
  if (parts.length !== 3 || !/^[0-9a-f]{32}$/.test(parts[1]) || !/^[0-9a-f]{64}$/.test(parts[2])) return false;
  const salt = Uint8Array.from(parts[1].match(/../g)!, b => parseInt(b, 16));
  const candidate = await digest(pin, salt);
  let difference = 0;
  for (let i = 0; i < candidate.length; i++) difference |= candidate.charCodeAt(i) ^ parts[2].charCodeAt(i);
  return difference === 0;
}
