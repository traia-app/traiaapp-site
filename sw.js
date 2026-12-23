/* TraiaApp — service worker da casca (instalável no celular).
   Subir ESTE arquivo ao lado do app.html, com o nome sw.js.
   Regras:
   - NUNCA guarda conteúdo Premium nem resposta de API: só a casca
     pública (app.html, manifest e ícones).
   - app.html é rede-primeiro: versão nova publicada chega na hora;
     o cache só segura a casca se a pescaria ficar sem sinal.
   - Pedido com ta_saiu/assinatura (sair da conta, volta do pagamento)
     nunca é respondido nem guardado pelo cache. */
var CACHE = 'traiaapp-casca-v20261223-achadinhos-fechado';
var CASCA = [
  'app.html',
  'assets/manifest.webmanifest',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'assets/icon-maskable-512.png',
  'assets/apple-touch-icon.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE)
      .then(function (c) { return c.addAll(CASCA); })
      .catch(function () { /* casca entra no primeiro uso com rede */ })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (nomes) {
      return Promise.all(nomes.map(function (n) {
        return n === CACHE ? null : caches.delete(n);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('message', function (e) {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  /* API, clima, Mercado Livre e qualquer outro domínio: direto na rede,
     sem passar pelo cache — Premium nunca fica guardado no aparelho. */
  if (url.origin !== self.location.origin) return;
  if (/[?&](ta_saiu|assinatura)=/.test(url.search)) return;

  var ehPagina = req.mode === 'navigate' || /\.html$/.test(url.pathname);
  if (ehPagina) {
    /* rede primeiro: atualização de versão e sair-sem-Premium sempre
       valem; cache só como reserva sem sinal. */
    e.respondWith(
      fetch(req).then(function (resp) {
        if (resp && resp.ok && !/[?&]v=/.test(url.search)) {
          var copia = resp.clone();
          caches.open(CACHE).then(function (c) { c.put('app.html', copia); });
        }
        return resp;
      }).catch(function () {
        return caches.match('app.html', { ignoreSearch: true });
      })
    );
    return;
  }

  /* manifest e ícones: cache com revalidação em segundo plano */
  if (/assets\/(manifest\.webmanifest|icon-[^/]+\.png|apple-touch-icon\.png)$/.test(url.pathname)) {
    e.respondWith(
      caches.match(req).then(function (guardado) {
        var rede = fetch(req).then(function (resp) {
          if (resp && resp.ok) {
            var copia = resp.clone();
            caches.open(CACHE).then(function (c) { c.put(req, copia); });
          }
          return resp;
        }).catch(function () { return guardado; });
        return guardado || rede;
      })
    );
  }
  /* qualquer outra coisa: rede normal, sem cache */
});
