// Arquivo antigo, mantido só por compatibilidade.
//
// Aparelhos que ativaram o push antes da unificação têm o service worker
// registrado com este endereço. Ele apenas carrega o service worker único
// do app (/sw.js), que agora faz tudo: push e cache. Na próxima abertura
// do app, o registro passa a apontar direto para /sw.js.
importScripts("/sw.js");
