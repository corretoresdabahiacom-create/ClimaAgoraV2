// Push com o app ABERTO na tela.
//
// Com o app fechado ou em segundo plano, o service worker (/sw.js) exibe
// a notificação sozinho. Com o app visível, o Firebase entrega a mensagem
// para a página — e, se ninguém a exibir, ela se perde. Por isso este
// ouvinte fica ligado no nível do App inteiro (não só na tela inicial):
// vale também no painel admin e em qualquer outra tela.
//
// A notificação é exibida pelo service worker (registration.showNotification),
// não por `new Notification()`, que dá erro no Chrome do Android.

import { app, getMessaging, onMessage, isMessagingSupported } from "./firebase";

export async function startForegroundPush(): Promise<() => void> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return () => {};
  if (typeof Notification === "undefined") return () => {};
  if (!(await isMessagingSupported().catch(() => false))) return () => {};

  let messaging;
  try {
    messaging = getMessaging(app);
  } catch {
    return () => {};
  }
  return onMessage(messaging, async (payload) => {
    if (Notification.permission !== "granted") return;
    const title = payload.notification?.title || "ClimaAgora";
    const body = payload.notification?.body || "";
    const rawLink = payload.fcmOptions?.link || "/";
    const link = rawLink.startsWith("/") ? rawLink : "/";
    try {
      const reg = (await navigator.serviceWorker.getRegistration("/")) ?? (await navigator.serviceWorker.ready);
      await reg.showNotification(title, {
        body,
        icon: "/icon-192.png",
        badge: "/icon-192.png",
        // Mesmo id = a mesma notificação: com duas abas abertas, a segunda
        // substitui a primeira em vez de aparecer duplicada.
        tag: payload.messageId || undefined,
        data: { link },
      });
    } catch {
      // Sem service worker ativo não há como exibir; nada a fazer.
    }
  });
}
