import { useCallback, useEffect, useRef, useState } from "react";
import {
  app,
  db,
  doc,
  getDoc,
  setDoc,
  arrayUnion,
  getMessaging,
  getFcmToken,
  isMessagingSupported,
  VAPID_KEY,
} from "../lib/firebase";
import { getAppServiceWorker } from "../lib/serviceWorker";

// browserPermission = o que o navegador reporta (default/granted/denied) —
// uma vez concedida ou negada, só o próprio usuário consegue mudar isso
// nas configurações do navegador, nunca via código. NENHUM site consegue
// pular essa pergunta do navegador — é proteção de segurança do
// Chrome/Firefox/Safari, não uma limitação nossa.
//
// appEnabled = preferência DENTRO do nosso app.
// pushDisabledByUser = o usuário já disse explicitamente que não quer —
// diferente de "nunca decidiu ainda" (permite avisar no login só quando
// foi uma escolha ativa, e não tentar ativar sozinho de novo).
export type PushStatus = "unsupported" | "loading" | "default" | "denied" | "enabled" | "disabled";

const AUTO_PROMPT_KEY = "climaagora_push_auto_prompted";

export function usePushNotifications(uid: string | null) {
  const [browserPermission, setBrowserPermission] = useState<NotificationPermission | "unsupported" | "loading">(
    "loading",
  );
  const [appEnabled, setAppEnabled] = useState(false);
  const [disabledByUser, setDisabledByUser] = useState(false);
  const autoAttemptedRef = useRef(false);
  const knownTokensRef = useRef<string[]>([]);
  const syncedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    isMessagingSupported().then((supported) => {
      if (cancelled) return;
      if (!supported || typeof Notification === "undefined") {
        setBrowserPermission("unsupported");
        return;
      }
      setBrowserPermission(Notification.permission);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Carrega a preferência real do app a partir do Firestore.
  useEffect(() => {
    if (!uid) return;
    let cancelled = false;
    getDoc(doc(db, "users", uid)).then((snap) => {
      if (cancelled) return;
      const data = snap.exists() ? snap.data() : {};
      const tokens: string[] = data.fcmTokens ?? [];
      knownTokensRef.current = tokens;
      setAppEnabled(tokens.length > 0);
      setDisabledByUser(data.pushDisabledByUser === true);
    });
    return () => {
      cancelled = true;
    };
  }, [uid]);

  const status: PushStatus =
    browserPermission === "loading"
      ? "loading"
      : browserPermission === "unsupported"
        ? "unsupported"
        : browserPermission === "denied"
          ? "denied"
          : browserPermission === "granted" && appEnabled
            ? "enabled"
            : browserPermission === "granted" && !appEnabled
              ? "disabled"
              : "default";

  // (O push com o app aberto é exibido por src/lib/foregroundPush.ts,
  // ligado no App inteiro — não depende desta tela estar montada.)

  // Sincroniza o token DESTE aparelho a cada abertura: o token do FCM
  // pode mudar (renovação, troca do service worker), e um token velho no
  // banco faz o push não chegar. Só roda com o push ligado e permissão
  // concedida; se o token atual já está salvo, não grava nada.
  useEffect(() => {
    if (!uid || syncedRef.current) return;
    if (browserPermission !== "granted" || !appEnabled || disabledByUser || !VAPID_KEY) return;
    syncedRef.current = true;
    (async () => {
      try {
        if (!(await isMessagingSupported())) return;
        const registration = await getAppServiceWorker();
        const token = await getFcmToken(getMessaging(app), {
          vapidKey: VAPID_KEY,
          serviceWorkerRegistration: registration,
        });
        if (token && !knownTokensRef.current.includes(token)) {
          await setDoc(doc(db, "users", uid), { fcmTokens: arrayUnion(token) }, { merge: true });
          knownTokensRef.current = [...knownTokensRef.current, token];
        }
      } catch {
        // Sem rede ou sem suporte agora: tenta de novo na próxima abertura.
      }
    })();
  }, [uid, browserPermission, appEnabled, disabledByUser]);

  const enable = useCallback(async () => {
    if (!uid) return { ok: false, reason: "not_logged_in" as const };
    const supported = await isMessagingSupported();
    if (!supported) return { ok: false, reason: "unsupported" as const };
    if (!VAPID_KEY) return { ok: false, reason: "missing_vapid_key" as const };

    const permission = await Notification.requestPermission();
    setBrowserPermission(permission);
    if (permission !== "granted") return { ok: false, reason: "denied" as const };

    try {
      // O MESMO service worker do app (/sw.js), que agora também recebe o
      // push. Antes era registrado outro (/firebase-messaging-sw.js) no
      // mesmo escopo, e o /sw.js o substituía na abertura seguinte.
      const registration = await getAppServiceWorker();
      const messaging = getMessaging(app);
      const token = await getFcmToken(messaging, {
        vapidKey: VAPID_KEY,
        serviceWorkerRegistration: registration,
      });
      if (!token) return { ok: false, reason: "no_token" as const };

      // arrayUnion: acrescenta sem apagar um token salvo ao mesmo tempo
      // por outro aparelho.
      await setDoc(
        doc(db, "users", uid),
        { fcmTokens: arrayUnion(token), pushDisabledByUser: false },
        { merge: true },
      );
      knownTokensRef.current = knownTokensRef.current.includes(token)
        ? knownTokensRef.current
        : [...knownTokensRef.current, token];
      syncedRef.current = true;
      setAppEnabled(true);
      setDisabledByUser(false);
      return { ok: true as const };
    } catch (err: any) {
      return { ok: false, reason: "error" as const, error: String(err?.message || err) };
    }
  }, [uid]);

  // Ativação automática, silenciosa, na primeira vez que este DISPOSITIVO
  // é usado — representa "vem ativado por padrão". Só o navegador decide
  // se mostra o próprio prompt nativo pra pessoa; nunca conseguimos
  // pular essa etapa dele. Guardamos "já tentei" no localStorage (por
  // APARELHO, já que permissão de notificação é do navegador, não da
  // conta) e "usuário desativou de propósito" no Firestore (por CONTA,
  // pra não insistir de novo se ela já disse que não quer).
  useEffect(() => {
    if (!uid || autoAttemptedRef.current) return;
    if (browserPermission !== "default") return; // já decidiu antes (concedeu/negou no navegador)
    if (disabledByUser) return; // já escolheu desativar de propósito -> não insiste
    if (localStorage.getItem(AUTO_PROMPT_KEY) === "1") return; // já tentou neste aparelho antes

    autoAttemptedRef.current = true;
    localStorage.setItem(AUTO_PROMPT_KEY, "1");
    enable();
  }, [uid, browserPermission, disabledByUser, enable]);

  // Desativa DENTRO do app: registra que foi uma escolha ATIVA do
  // usuário (pra podermos avisar de forma honesta no próximo login,
  // sem inventar re-tentativas automáticas depois disso).
  const disable = useCallback(async () => {
    if (!uid) return { ok: false as const };
    try {
      await setDoc(doc(db, "users", uid), { fcmTokens: [], pushDisabledByUser: true }, { merge: true });
      knownTokensRef.current = [];
      setAppEnabled(false);
      setDisabledByUser(true);
      return { ok: true as const };
    } catch {
      return { ok: false as const };
    }
  }, [uid]);

  return { status, disabledByUser, enable, disable };
}
