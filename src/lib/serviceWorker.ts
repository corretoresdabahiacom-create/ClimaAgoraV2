// O app tem UM service worker só (/sw.js), que cuida do cache e do push.
// Registrar o mesmo endereço de novo não troca nada — o navegador devolve
// o registro existente —, então tanto a abertura do app (main.tsx) quanto
// a ativação do push usam esta função.

const SW_URL = "/sw.js";

function waitForActive(reg: ServiceWorkerRegistration, timeoutMs = 15000): Promise<void> {
  if (reg.active) return Promise.resolve();
  const worker = reg.installing || reg.waiting;
  if (!worker) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("O service worker demorou para ativar.")), timeoutMs);
    worker.addEventListener("statechange", () => {
      if (worker.state === "activated") {
        clearTimeout(timer);
        resolve();
      } else if (worker.state === "redundant") {
        clearTimeout(timer);
        reject(new Error("Não foi possível instalar o service worker."));
      }
    });
  });
}

export async function getAppServiceWorker(): Promise<ServiceWorkerRegistration> {
  const reg = await navigator.serviceWorker.register(SW_URL);
  await waitForActive(reg);
  return reg;
}
