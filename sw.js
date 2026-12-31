/* TraiaApp — service worker do app leve (instalável no celular).
   Subir ESTE arquivo ao lado do app.html, com o nome sw.js, junto da
   pasta assets/ (fotos separadas, baixadas sob demanda).
   Regras:
   - NUNCA guarda resposta de API: só a casca pública (app.html,
     imagens da Home, manifest, ícones) e as FOTOS públicas de
     assets/ que a pessoa realmente abriu (cache sob demanda).
     O guia Premium offline mora no IndexedDB do app, amarrado à
     conta/sessão — aqui no SW, Premium não entra.
   - app.html é rede-primeiro: versão nova publicada chega na hora;
     o cache só segura a casca se a pescaria ficar sem sinal.
   - Foto de assets/: cache primeiro com revalidação em segundo
     plano — reabrir Achadinhos/Receitas/Peixes não baixa tudo de
     novo no 4G. Nada é pré-baixado: foto que nunca abriu não entra.
   - Pedido com ta_saiu/assinatura (sair da conta, volta do pagamento)
     nunca é respondido nem guardado pelo cache. Ao sair, o app apaga
     o Premium guardado no aparelho; casca e fotos públicas ficam
     pra o app continuar abrindo sem rede, já deslogado. */
var CACHE = 'traiaapp-casca-v20261231-contador-visitas';
var CACHE_FOTOS = 'traiaapp-fotos-v20261223-app-leve';
var CASCA = [
  'app.html',
  'assets/home-hero-ref.webp',
  'assets/home-logo-peixe.webp',
  'assets/home-peixe-traira.webp',
  'assets/home-peixe-tucunare.webp',
  'assets/home-peixe-tilapia.webp',
  'assets/home-premium-badge.webp',
  'assets/home-premium-sol.webp',
  'assets/home-dica-isca.webp',
  'assets/home-icone-lampada.webp',
  'assets/home-icone-peixe-amarelo.webp',
  'assets/home-icone-peixe-azul.webp',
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
        return (n === CACHE || n === CACHE_FOTOS) ? null : caches.delete(n);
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
  /* sair/volta do pagamento: rede primeiro (versão nova e estado
     fresco sempre valem) e nunca guarda essa resposta; sem rede,
     a casca guardada abre o app já deslogado pelo ta_saiu da URL */
  var naoGuardar = /[?&](ta_saiu|assinatura)=/.test(url.search);

  var ehPagina = req.mode === 'navigate' || /\.html$/.test(url.pathname);
  if (ehPagina) {
    /* rede primeiro: atualização de versão e sair-sem-Premium sempre
       valem; cache só como reserva sem sinal. */
    e.respondWith(
      fetch(req).then(function (resp) {
        if (resp && resp.ok && !naoGuardar && !/[?&]v=/.test(url.search)) {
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
    return;
  }

  /* fotos separadas de assets/ (produtos, receitas, peixes, capa):
     só entram no cache depois de abertas na tela; na volta, servem
     do aparelho e revalidam em segundo plano. Vídeo fica fora
     (pedido em pedaços/range não vai pro cache). */
  if (/\/assets\/.+\.(webp|jpe?g|png)$/i.test(url.pathname)) {
    e.respondWith(
      caches.open(CACHE_FOTOS).then(function (cache) {
        return cache.match(req, { ignoreSearch: true }).then(function (guardado) {
          var rede = fetch(req).then(function (resp) {
            if (resp && resp.ok && resp.status === 200) {
              cache.put(req, resp.clone()).catch(function () {});
            }
            return resp;
          }).catch(function () { return guardado; });
          return guardado || rede;
        });
      })
    );
  }
  /* qualquer outra coisa: rede normal, sem cache */
});
