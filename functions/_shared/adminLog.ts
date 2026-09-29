// Registro das ações do painel admin (coleção adminLog): quem fez, o quê,
// em quem e quando. Gravado pelo servidor nas ações que passam por ele
// (bloquear, desbloquear, excluir, enviar push) e pelo próprio painel nas
// que não passam (suspender, anúncios, avisos) — as regras do banco só
// deixam o admin CRIAR entradas com o próprio uid e a hora do servidor;
// ninguém edita nem apaga.

export interface AdminLogEntry {
  actorUid: string;
  actorEmail: string | null;
  action: string;
  targetUids?: string[];
  detail?: string;
}

export async function writeAdminLog(accessToken: string, projectId: string, entry: AdminLogEntry): Promise<boolean> {
  const fields: Record<string, unknown> = {
    at: { timestampValue: new Date().toISOString() },
    actorUid: { stringValue: entry.actorUid },
    actorEmail: entry.actorEmail ? { stringValue: entry.actorEmail } : { nullValue: null },
    action: { stringValue: entry.action.slice(0, 40) },
  };
  if (entry.targetUids?.length) {
    fields.targetUids = { arrayValue: { values: entry.targetUids.slice(0, 50).map((u) => ({ stringValue: u })) } };
  }
  if (entry.detail) fields.detail = { stringValue: entry.detail.slice(0, 300) };
  try {
    const res = await fetch(
      `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/adminLog`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ fields }),
      },
    );
    return res.ok;
  } catch {
    return false;
  }
}
