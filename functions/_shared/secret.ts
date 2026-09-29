// Comparação de segredos em tempo constante: compara os hashes SHA-256
// byte a byte, sem parar no primeiro byte diferente (evita que o tempo de
// resposta revele quantos caracteres do segredo alguém acertou).

async function sha256(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

export async function secretMatches(given: string, expected: string): Promise<boolean> {
  if (!given || !expected) return false;
  const [a, b] = await Promise.all([sha256(given), sha256(expected)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
