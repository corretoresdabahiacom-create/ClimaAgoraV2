// Limite de consultas por conta, por minuto (usado pelo porteiro das
// rotas /api, functions/api/_middleware.ts).

const LIMIT_PER_MINUTE = 180;
const WINDOW_MS = 60_000;

// Contagem por conta, na memória deste servidor (cada região da
// Cloudflare conta separado — suficiente para barrar uso automatizado).
const counters = new Map<string, { start: number; count: number }>();

export function takeRequest(uid: string, now = Date.now()): { ok: boolean; retryAfter: number } {
  let c = counters.get(uid);
  if (!c || now - c.start >= WINDOW_MS) {
    c = { start: now, count: 0 };
    counters.set(uid, c);
    if (counters.size > 5000) {
      for (const [k, v] of counters) if (now - v.start >= WINDOW_MS) counters.delete(k);
    }
  }
  c.count++;
  if (c.count > LIMIT_PER_MINUTE) {
    return { ok: false, retryAfter: Math.max(1, Math.ceil((c.start + WINDOW_MS - now) / 1000)) };
  }
  return { ok: true, retryAfter: 0 };
}

