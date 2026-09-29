// Só aceita endereço completo com https:// (nada de javascript:, data:,
// http: ou caminho relativo) — usado nos links e imagens dos anúncios.
export function isSafeHttpsUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 500) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !!url.hostname;
  } catch {
    return false;
  }
}
