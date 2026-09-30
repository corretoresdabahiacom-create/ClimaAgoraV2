// Service worker ÚNICO do ClimaAgora — faz duas coisas:
//   1. guarda o "esqueleto" do app (HTML, JS, CSS, ícones) para abrir
//      rápido e mostrar a tela mesmo sem internet;
//   2. recebe as notificações push do Firebase com o app fechado.
//
// Por que um só: o navegador permite UM service worker por escopo. Antes
// havia dois no mesmo escopo "/" (este e o firebase-messaging-sw.js); a
// cada abertura do app este aqui era registrado de novo e tomava o lugar
// do outro — e este não sabia exibir push. Resultado: notificação com o
// app fechado não aparecia. Agora o push mora aqui dentro.
//
// REGRA DE OURO do cache: só arquivos do PRÓPRIO site, só GET, nunca
// /api/*. Antes, TODA requisição passava pelo cache — inclusive as do
// Firestore e do login do Google, com dados pessoais, que ficavam
// gravadas no aparelho. Dado de clima nunca é servido do cache.

// ---------------------------------------------------------------------
// Push (Firebase Cloud Messaging)
// ---------------------------------------------------------------------
// Mesma versão do SDK usado pela página (package.json). Estes valores são
// públicos por natureza — são os mesmos que já vão no JavaScript do app.
importScripts("https://www.gstatic.com/firebasejs/12.18.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/12.18.0/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyB2_rU8Tp-0vYxfzaCK3EEMr4hKL2ECD28",
  authDomain: "climaagora-v2-completo.firebaseapp.com",
  projectId: "climaagora-v2-completo",
  storageBucket: "climaagora-v2-completo.firebasestorage.app",
  messagingSenderId: "107121144",
  appId: "1:107121144:web:ed6099c02751539228ae0d",
});

// Só criar o messaging já registra os ouvintes de "push" e
// "notificationclick" do Firebase. Com o app fechado ou em segundo plano,
// o próprio SDK exibe a notificação (não chamamos showNotification aqui,
// senão ela apareceria duplicada). Com o app aberto na tela, o SDK entrega
// a mensagem à página, que a exibe (src/lib/foregroundPush.ts).
try {
  firebase.messaging();
} catch (err) {
  // Navegador sem suporte a push: o cache continua funcionando.
}

// Clique em notificação exibida pela PÁGINA (app aberto): o Firebase só
// trata as dele (marcadas com FCM_MSG); estas abrem ou focam o app.
self.addEventListener("notificationclick", (event) => {
  const data = event.notification.data || {};
  if (data.FCM_MSG) return;
  event.notification.close();
  const link = typeof data.link === "string" && data.link.startsWith("/") ? data.link : "/";
  event.waitUntil(
    (async () => {
      const target = new URL(link, self.location.origin).href;
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const same = windows.find((w) => w.url.startsWith(self.location.origin));
      if (same) {
        await same.focus();
        if (same.url !== target && "navigate" in same) await same.navigate(target).catch(() => {});
        return;
      }
      await self.clients.openWindow(target);
    })(),
  );
});

// ---------------------------------------------------------------------
// Cache do esqueleto do app
// ---------------------------------------------------------------------
// Versão nova do nome = o activate apaga o cache antigo, que tinha
// respostas do Firestore misturadas.
const CACHE_NAME = "climaagora-shell-v2";
const SHELL_ASSETS = ["/", "/theme-init.js", "/manifest.json", "/icon-192.png", "/icon-512.png"];
const MAX_ENTRIES = 60;
const STATIC_RE = /\.(?:js|css|png|jpg|jpeg|svg|ico|webp|woff2?|json|webmanifest)$/i;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .catch(() => {
        // Sem internet na instalação: o cache se forma depois, no uso.
      }),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

// Quantos arquivos guardar no máximo: a cada deploy o Vite gera nomes
// novos em /assets, e os antigos não podem se acumular para sempre.
async function trimCache(cache) {
  const keys = await cache.keys();
  const extra = keys.length - MAX_ENTRIES;
  if (extra <= 0) return;
  const removable = keys.filter((req) => new URL(req.url).pathname !== "/");
  await Promise.all(removable.slice(0, extra).map((req) => cache.delete(req)));
}

async function networkFirst(request, isNavigation) {
  const cache = await caches.open(CACHE_NAME);
  const cacheKey = isNavigation ? "/" : request;
  try {
    const response = await fetch(request);
    // Só guarda resposta completa, do próprio site e sem redirecionamento
    // (resposta redirecionada não pode ser usada numa navegação depois).
    if (response.ok && response.type === "basic" && !response.redirected) {
      const copy = response.clone();
      ignoreErrors(cache.put(cacheKey, copy).then(() => trimCache(cache)));
    }
    return response;
  } catch (err) {
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
    throw err;
  }
}

function ignoreErrors(promise) {
  promise.catch(() => {});
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  if (request.headers.has("range")) return;

  const url = new URL(request.url);
  // Outros domínios (Firestore, login do Google, gstatic, APIs): nunca.
  if (url.origin !== self.location.origin) return;
  // Dados de clima, maré, notícias, alertas: sempre da rede.
  if (url.pathname.startsWith("/api/")) return;
  if (url.pathname === "/sw.js" || url.pathname === "/firebase-messaging-sw.js") return;

  const isNavigation = request.mode === "navigate";
  const isStatic = url.pathname.startsWith("/assets/") || STATIC_RE.test(url.pathname);
  if (!isNavigation && !isStatic) return;

  event.respondWith(networkFirst(request, isNavigation));
});
