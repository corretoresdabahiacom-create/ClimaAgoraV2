// Acesso ao Firestore via API REST, autenticado com o token da Service
// Account (escopo "datastore") — isso executa como servidor confiável,
// sem passar pelas Security Rules do cliente (o mesmo princípio do
// Firebase Admin SDK, só que reimplementado com fetch puro porque o
// SDK oficial não roda bem no runtime do Cloudflare Workers).
//
// FIRESTORE_BASE permite apontar para o emulador nos testes locais.

export interface FirestoreFavorite {
  id: string;
  name: string;
  state: string;
  lat: number;
  lon: number;
  ibgeCode?: string;
}

export interface FirestoreUser {
  uid: string;
  fcmTokens: string[];
  favoriteCities: FirestoreFavorite[];
  seenAlertIds: string[];
  suspended: boolean;
  blocked: boolean;
  updateTime: string | null; // para gravar só se o documento não mudou
}

export function firestoreBase(projectId: string, base = "https://firestore.googleapis.com"): string {
  return `${base}/v1/projects/${projectId}/databases/(default)/documents`;
}

export function parseFirestoreValue(value: any): any {
  if (value == null) return null;
  if ("stringValue" in value) return value.stringValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return value.doubleValue;
  if ("booleanValue" in value) return value.booleanValue;
  if ("timestampValue" in value) return value.timestampValue;
  if ("nullValue" in value) return null;
  if ("arrayValue" in value) return (value.arrayValue.values || []).map(parseFirestoreValue);
  if ("mapValue" in value) {
    const obj: any = {};
    for (const [k, v] of Object.entries(value.mapValue.fields || {})) {
      obj[k] = parseFirestoreValue(v);
    }
    return obj;
  }
  return null;
}

export function toFirestoreValue(value: any): any {
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "number") return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (typeof value === "boolean") return { booleanValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(toFirestoreValue) } };
  if (typeof value === "object" && value !== null) {
    const fields: any = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) fields[k] = toFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { nullValue: null };
}

const PAGE_SIZE = 300;
const MAX_PAGES = 20;

// Só os usuários COM token de push (fcmTokens != []) e só os campos que o
// verificador usa — antes a consulta trazia a coleção inteira, com todos
// os campos, a cada execução. Paginado por cursor.
export async function listUsersWithPushTokens(
  accessToken: string,
  projectId: string,
  options: { base?: string; onRequest?: () => void } = {},
): Promise<FirestoreUser[]> {
  const url = `${firestoreBase(projectId, options.base)}:runQuery`;
  const users: FirestoreUser[] = [];
  let cursor: any[] | null = null;

  for (let page = 0; page < MAX_PAGES; page++) {
    const structuredQuery: any = {
      from: [{ collectionId: "users" }],
      select: {
        fields: ["fcmTokens", "favoriteCities", "seenAlertIds", "suspended", "blocked"].map((fieldPath) => ({ fieldPath })),
      },
      where: {
        fieldFilter: { field: { fieldPath: "fcmTokens" }, op: "NOT_EQUAL", value: { arrayValue: {} } },
      },
      orderBy: [
        { field: { fieldPath: "fcmTokens" }, direction: "ASCENDING" },
        { field: { fieldPath: "__name__" }, direction: "ASCENDING" },
      ],
      limit: PAGE_SIZE,
    };
    if (cursor) structuredQuery.startAt = { values: cursor, before: false };

    options.onRequest?.();
    const res = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ structuredQuery }),
    });
    if (!res.ok) throw new Error(`Falha ao listar usuários: ${res.status}`);
    const rows: any[] = await res.json();

    let count = 0;
    let last: any = null;
    for (const row of rows) {
      const doc = row.document;
      if (!doc) continue;
      count++;
      last = doc;
      const fields = doc.fields || {};
      const fcmTokens = (parseFirestoreValue(fields.fcmTokens) || []).filter((t: unknown) => typeof t === "string");
      if (fcmTokens.length === 0) continue;
      users.push({
        uid: String(doc.name).split("/").pop()!,
        fcmTokens,
        // O próprio usuário grava a lista: item sem coordenada numérica derrubava o envio para todos.
        favoriteCities: [parseFirestoreValue(fields.favoriteCities)]
          .flat()
          .filter((f: any) => Number.isFinite(f?.lat) && Number.isFinite(f?.lon)),
        seenAlertIds: Array.isArray(parseFirestoreValue(fields.seenAlertIds)) ? parseFirestoreValue(fields.seenAlertIds) : [],
        suspended: parseFirestoreValue(fields.suspended) === true,
        blocked: parseFirestoreValue(fields.blocked) === true,
        updateTime: doc.updateTime ?? null,
      });
    }
    if (count < PAGE_SIZE || !last) break;
    cursor = [last.fields?.fcmTokens ?? { arrayValue: {} }, { referenceValue: last.name }];
  }
  return users;
}

// Grava a lista de alertas já avisados (só esse campo) e, no mesmo
// commit atômico, tira os tokens mortos.
export async function saveSeenAndRemoveTokens(
  accessToken: string,
  projectId: string,
  uid: string,
  seenAlertIds: string[] | null,
  deadTokens: string[],
  base?: string,
): Promise<boolean> {
  const docName = `projects/${projectId}/databases/(default)/documents/users/${uid}`;
  const writes: any[] = [];
  if (seenAlertIds) {
    writes.push({
      update: { name: docName, fields: { seenAlertIds: toFirestoreValue(seenAlertIds) } },
      updateMask: { fieldPaths: ["seenAlertIds"] },
      currentDocument: { exists: true },
      ...(deadTokens.length > 0
        ? {
            updateTransforms: [
              { fieldPath: "fcmTokens", removeAllFromArray: { values: deadTokens.map((t) => ({ stringValue: t })) } },
            ],
          }
        : {}),
    });
  } else if (deadTokens.length > 0) {
    writes.push({
      transform: {
        document: docName,
        fieldTransforms: [
          { fieldPath: "fcmTokens", removeAllFromArray: { values: deadTokens.map((t) => ({ stringValue: t })) } },
        ],
      },
      currentDocument: { exists: true },
    });
  }
  if (writes.length === 0) return true;
  const res = await fetch(`${firestoreBase(projectId, base)}:commit`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ writes }),
  });
  return res.ok;
}

// Completa o código IBGE dos favoritos — mas SÓ se o documento não mudou
// desde a leitura (precondição updateTime). Se o usuário mexeu nos
// favoritos nesse meio-tempo, nada é gravado e tenta na próxima rodada.
export async function saveFavoritesIfUnchanged(
  accessToken: string,
  projectId: string,
  uid: string,
  favorites: FirestoreFavorite[],
  updateTime: string,
  base?: string,
): Promise<boolean> {
  const docName = `projects/${projectId}/databases/(default)/documents/users/${uid}`;
  const res = await fetch(`${firestoreBase(projectId, base)}:commit`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      writes: [
        {
          update: { name: docName, fields: { favoriteCities: toFirestoreValue(favorites) } },
          updateMask: { fieldPaths: ["favoriteCities"] },
          currentDocument: { updateTime },
        },
      ],
    }),
  });
  return res.ok;
}

// Mantida para compatibilidade (usada antes pelo verificador).
export async function updateSeenAlertIds(
  accessToken: string,
  projectId: string,
  uid: string,
  seenAlertIds: string[],
): Promise<void> {
  await saveSeenAndRemoveTokens(accessToken, projectId, uid, seenAlertIds, []);
}
