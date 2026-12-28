/* Giba Sol – guarda o app no celular para abrir sem internet. */
const VERSAO = 'giba-sol-2.11.3';
const ARQUIVOS = ['./', 'index.html', 'app.css', 'manifest.webmanifest', 'CHANGELOG.md',
  'js/erros.js', 'js/astro.js', 'js/sombra.js', 'js/carta.js', 'js/clima.js', 'js/orcamento.js', 'js/dados.js', 'js/app.js', 'js/camera.js', 'js/mapa.js', 'js/visitas.js', 'js/relatorio.js', 'js/proposta.js', 'js/entrega.js', 'js/eletrico.js', 'js/desempenho.js',
  'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css', 'vendor/leaflet/images/marker-icon.png', 'vendor/leaflet/images/marker-icon-2x.png', 'vendor/leaflet/images/marker-shadow.png', 'vendor/leaflet/images/layers.png', 'vendor/leaflet/images/layers-2x.png',
  'vendor/wmm.js', 'vendor/suncalc.js', 'vendor/terra.js', 'vendor/jspdf.umd.min.js', 'vendor/qrcode.js', 'icones/icone-192.png', 'icones/icone-512.png'];
// Quadros do mapa já vistos ficam guardados (até ~1500) para abrir o mapa do cliente sem internet.
// Só guarda o que vem com permissão (CORS); nada é baixado em lote.
const MAPAS = ['server.arcgisonline.com', 'tile.openstreetmap.org'], CACHE_MAPAS = 'gibasol-mapas', LIMITE_MAPAS = 1500;
let novosQuadros = 0;
async function quadroDoMapa(req) {
  const c = await caches.open(CACHE_MAPAS);
  const guardado = await c.match(req);
  if (guardado) return guardado;
  const resp = await fetch(req);
  if (resp.ok && resp.type !== 'opaque') {
    c.put(req, resp.clone());
    if (++novosQuadros % 50 === 0) c.keys().then(ks => { for (let i = 0; i < ks.length - LIMITE_MAPAS; i++) c.delete(ks[i]); });
  }
  return resp;
}
self.addEventListener('install', e => e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSAO && k.startsWith('giba-sol')).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'pular') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (MAPAS.includes(u.hostname)) { e.respondWith(quadroDoMapa(e.request)); return; }
  if (u.origin !== location.origin) return; // relevo, endereços e NASA vão direto para a internet
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request).then(resp => {
    if (resp.ok) { const cp = resp.clone(); caches.open(VERSAO).then(c => c.put(e.request, cp)); }
    return resp;
  }).catch(() => caches.match('index.html'))));
});
