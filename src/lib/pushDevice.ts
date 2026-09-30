import {
  app,
  auth,
  db,
  doc,
  updateDoc,
  arrayRemove,
  getMessaging,
  getFcmToken,
  deleteFcmToken,
  onBeforeSignOut,
  VAPID_KEY,
} from "./firebase";
import { getAppServiceWorker } from "./serviceWorker";
import { isDeletingAccount } from "./accountDeletion";

// Escolha de push DESTE aparelho, por conta. Antes a escolha era da conta
// inteira: "Desativar" num aparelho apagava os tokens de todos, e um
// aparelho sem push aparecia como "ativado" só porque outro tinha.
//
// "on"  = a pessoa ativou aqui (guarda o token deste aparelho)
// "off" = a pessoa desativou aqui
// sem registro = nunca decidiu aqui (ou o navegador não guarda dados)

export interface DeviceChoice {
  state: "on" | "off";
  token?: string;
}

const key = (uid: string) => `climaagora-push-aqui:${uid}`;

export function readDeviceChoice(uid: string): DeviceChoice | null {
  try {
    const raw = localStorage.getItem(key(uid));
    if (!raw) return null;
    const v = JSON.parse(raw);
    if (v?.state === "on" || v?.state === "off") {
      return { state: v.state, token: typeof v.token === "string" ? v.token : undefined };
    }
  } catch {
    /* sem armazenamento ou valor inválido */
  }
  return null;
}

export function writeDeviceChoice(uid: string, choice: DeviceChoice) {
  try {
    localStorage.setItem(key(uid), JSON.stringify(choice));
  } catch {
    /* sem armazenamento: vale só nesta visita */
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error("tempo esgotado")), ms)),
  ]);
}

/** Token de push deste navegador (cria a inscrição se ainda não existir). */
export async function currentDeviceToken(timeoutMs = 10000): Promise<string | null> {
  if (!VAPID_KEY) return null;
  const run = async () => {
    const registration = await getAppServiceWorker();
    const token = await getFcmToken(getMessaging(app), {
      vapidKey: VAPID_KEY,
      serviceWorkerRegistration: registration,
    });
    return token || null;
  };
  return withTimeout(run(), timeoutMs);
}

/** Tira este aparelho da lista da conta e cancela a inscrição dele no FCM. */
export async function removeDeviceToken(uid: string, token: string | undefined, unsubscribe: boolean) {
  if (token) {
    // updateDoc (e não setDoc com merge): nunca recria um cadastro apagado.
    await updateDoc(doc(db, "users", uid), { fcmTokens: arrayRemove(token) });
  }
  if (unsubscribe) {
    try {
      await deleteFcmToken(getMessaging(app));
    } catch {
      /* sem inscrição ou sem rede: o servidor limpa tokens mortos */
    }
  }
}

// "Sair": o aparelho deixa de receber os avisos desta conta. A escolha
// "on" fica guardada para esta conta, e o token volta sozinho quando ela
// entrar de novo neste aparelho (outra conta que entrar aqui não herda).
onBeforeSignOut(async () => {
  const uid = auth.currentUser?.uid;
  if (!uid || isDeletingAccount()) return;
  const choice = readDeviceChoice(uid);
  if (choice?.state !== "on" || !choice.token) return;
  await removeDeviceToken(uid, choice.token, false);
});
