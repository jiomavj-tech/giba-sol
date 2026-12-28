/* Giba Sol – mapa com a direção do sol, da sombra e ferramentas de obstáculo e telhado. */
(function () {
  const G = window.G, A = G.A, $ = G.$;
  let mapa = null, marcador = null, camada = null, camadaCli = null, ferramenta = null, pontoTelhado = null, cantos = [];

  function iniciar() {
    if (mapa || !window.L) return;
    const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 20, maxNativeZoom: 19, crossOrigin: true, attribution: 'Imagem © Esri, Maxar, Earthstar' });
    const ruas = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 20, maxNativeZoom: 19, crossOrigin: true, attribution: '© OpenStreetMap' });
    // Os quadros do mapa vêm com permissão para o app guardar os já vistos e mostrar sem internet.
    // Se o servidor recusar esse modo, volta ao modo normal (sem guardar) para o mapa nunca ficar em branco.
    [sat, ruas].forEach(cam => {
      let ok = 0, erro = 0;
      cam.on('tileload', () => { ok++; });
      cam.on('tileerror', () => {
        erro++;
        if (cam.options.crossOrigin && ok === 0 && erro >= 6 && navigator.onLine !== false) { cam.options.crossOrigin = false; cam.redraw(); }
      });
    });
    mapa = L.map('mapa', { zoomControl: true, attributionControl: true, layers: [G.D.ler('camadaMapa', 'sat') === 'ruas' ? ruas : sat] }).setView([G.est.lat, G.est.lon], 19);

    mapa.on('baselayerchange', e => G.D.gravar('camadaMapa', e.name === 'Ruas' ? 'ruas' : 'sat'));
    camada = L.layerGroup().addTo(mapa);
    camadaCli = L.layerGroup().addTo(mapa);
    L.control.layers({ 'Satélite': sat, 'Ruas': ruas }, { 'Clientes salvos': camadaCli }, { position: 'topright' }).addTo(mapa);
    marcador = L.marker([G.est.lat, G.est.lon], { draggable: true, title: 'Local do estudo' }).addTo(mapa);
    marcador.on('dragend', () => { const p = marcador.getLatLng(); G.setLocal(p.lat, p.lng, 'Ponto no mapa'); });
    mapa.on('zoomend', desenhar);
    mapa.on('click', clique);
  }

  function linha(az, comprimento, estilo, rotulo) {
    const [la, lo] = A.destino(G.est.lat, G.est.lon, az, comprimento);
    L.polyline([[G.est.lat, G.est.lon], [la, lo]], estilo).addTo(camada);
    if (rotulo) L.marker([la, lo], { icon: L.divIcon({ className: 'rot-mapa', html: '<span style="background:' + (estilo.color) + '">' + rotulo + '</span>', iconSize: null }) }).addTo(camada);
  }

  function desenhar() {
    if (!mapa) return;
    camada.clearLayers();
    const { lat, lon, tz } = G.est, t = G.instante();
    marcador.setLatLng([lat, lon]);
    const mpp = 40075016 * Math.cos(lat * A.RAD) / Math.pow(2, mapa.getZoom() + 8);
    const L1 = 150 * mpp;
    const ano = A.partes(t, tz).year, e = A.estacoes(ano), sul = lat < 0;
    const dVer = A.diaSolar(sul ? e.dezembro : e.junho, lat, lon, tz), dInv = A.diaSolar(sul ? e.junho : e.dezembro, lat, lon, tz);
    const tr = { weight: 3, opacity: .9, dashArray: '8 6' };
    if (dVer.nascer) { linha(dVer.azNascer, L1, Object.assign({ color: '#ff7a1a' }, tr)); linha(dVer.azPor, L1, Object.assign({ color: '#ff7a1a' }, tr)); }
    if (dInv.nascer) { linha(dInv.azNascer, L1, Object.assign({ color: '#4dabf7' }, tr)); linha(dInv.azPor, L1, Object.assign({ color: '#4dabf7' }, tr)); }
    const d = A.diaSolar(t, lat, lon, tz);
    if (d.nascer) { linha(d.azNascer, L1 * 1.1, { color: '#f59f00', weight: 4 }, 'nasce ' + G.hora(d.nascer)); linha(d.azPor, L1 * 1.1, { color: '#e8590c', weight: 4 }, 'põe ' + G.hora(d.por)); }
    // caminho do sol do dia no chão (projeção do azimute)
    const p = A.posicao(t, lat, lon), h = G.lerNum($('altObj').value) || 3;
    if (p.el > 0) {
      linha(p.az, L1 * 1.25, { color: '#ffd43b', weight: 5 }, 'sol ' + G.hora(t));
      const comp = h / Math.tan(p.el * A.RAD);
      const [la, lo] = A.destino(lat, lon, p.az + 180, Math.min(comp, 5000));
      L.polyline([[lat, lon], [la, lo]], { color: '#212529', weight: 8, opacity: .75, lineCap: 'butt' }).addTo(camada);
      $('mapaSombraTxt').textContent = 'Sombra de ' + G.num(comp, 1) + ' m para o ' + A.pontosCardeais(p.az + 180) + ' às ' + G.hora(t) + '.';
    } else $('mapaSombraTxt').textContent = 'Sol abaixo do horizonte às ' + G.hora(t) + '.';
    // obstáculos marcados no mapa
    (G.visita.obstaculos || []).forEach(o => {
      if (o.lat == null) return;
      L.circleMarker([o.lat, o.lon], { radius: 8, color: '#c92a2a', fillColor: '#ff6b6b', fillOpacity: .8 }).bindTooltip(G.esc(o.nome || ''), { permanent: true, direction: 'top', className: 'tt-obst' }).addTo(camada);
      L.polyline([[lat, lon], [o.lat, o.lon]], { color: '#c92a2a', weight: 2, dashArray: '4 4' }).addTo(camada);
    });
    // telhado
    const tel = G.visita.telhado || {};
    if (tel.az != null) {
      const [la, lo] = A.destino(lat, lon, tel.az, L1 * 0.45);
      L.polyline([[lat, lon], [la, lo]], { color: '#0e2a47', weight: 5 }).addTo(camada);
      L.marker([la, lo], { icon: L.divIcon({ className: 'rot-mapa', html: '<span style="background:#0e2a47">telhado ' + A.pontosCardeais(tel.az) + '</span>', iconSize: null }) }).addTo(camada);
    }
    if (pontoTelhado) L.circleMarker(pontoTelhado, { radius: 7, color: '#0e2a47', fillColor: '#ffc21a', fillOpacity: 1 }).addTo(camada);
    // contorno do telhado e placas
    if (tel.contorno && tel.contorno.length > 2 && ferramenta !== 'contorno') {
      L.polygon(tel.contorno, { color: '#ffc21a', weight: 3, fillOpacity: 0.08 }).addTo(camada);
      const r = window.Orcamento.arrumar(tel.contorno, tel, G.visita.placa);
      if (r) {
        r.placas.forEach(c => L.polygon(c, { color: '#9fc3ea', weight: 1, fillColor: '#1c3f66', fillOpacity: 0.85, interactive: false }).addTo(camada));
        $('mapaSombraTxt').textContent += ' Telhado desenhado: ' + G.num(r.areaReal, 0) + ' m², cabem cerca de ' + r.n + ' placas.';
      }
    }
    if (ferramenta === 'contorno' && cantos.length) {
      L.polyline(cantos.concat(cantos.length > 2 ? [cantos[0]] : []), { color: '#ffc21a', weight: 3, dashArray: '6 4' }).addTo(camada);
      cantos.forEach(c => L.circleMarker(c, { radius: 6, color: '#0e2a47', fillColor: '#ffc21a', fillOpacity: 1 }).addTo(camada));
    }
  }

  async function desenharClientes() {
    if (!camadaCli) return;
    camadaCli.clearLayers();
    const l = await G.D.Visitas.todas();
    l.filter(v => v.lat != null).forEach(v => {
      // cor do ponto conforme a situação do cliente
      const COR = { visitar: '#f2b705', orcar: '#0e2a47', enviado: '#1c7ed6', fechado: '#2f9e44', instalado: '#1e6b2e', perdido: '#adb5bd' };
      const NOME = { visitar: 'Visitar', orcar: 'Fazer orçamento', enviado: 'Orçamento enviado', fechado: 'Fechado', instalado: 'Instalado', perdido: 'Não fechou' };
      const sit = v.situacao || 'orcar';
      const m = L.circleMarker([v.lat, v.lon], { radius: 7, color: '#fff', weight: 2, fillColor: COR[sit] || '#0e2a47', fillOpacity: 1 }).addTo(camadaCli);
      const div = document.createElement('div'); div.className = 'pop-cli';
      div.innerHTML = '<b>' + G.esc(v.cliente || 'Sem nome') + '</b><small>' + G.esc(NOME[sit] || '') + (v.endereco ? ' · ' + G.esc(v.endereco) : '') + '</small><br>';
      const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Abrir ficha'; b.onclick = () => window.Visitas.editar(v.id); div.appendChild(b);
      m.bindPopup(div); m.bindTooltip(G.esc(v.cliente || ''), { direction: 'top', offset: [0, -6] });
    });
  }

  function dica(txt) { const e = $('mapaDica'); e.hidden = !txt; e.textContent = txt || ''; }
  function usarFerramenta(f) {
    ferramenta = ferramenta === f ? null : f; pontoTelhado = null; cantos = [];
    $('mapaContorno').hidden = ferramenta !== 'contorno'; $('contornoInfo').textContent = 'Toque em cada canto da água do telhado onde vão as placas, ou em Puxar do mapa para usar o contorno da casa.';
    document.querySelectorAll('#mapaFerr button[data-f]').forEach(b => b.classList.toggle('sel', b.dataset.f === ferramenta));
    dica({ contorno: null, mover: 'Toque no mapa onde fica o telhado.', obstaculo: 'Toque na árvore, prédio ou caixa d\'água que pode fazer sombra.', telhado: 'Toque primeiro na cumeeira (parte alta) e depois no beiral (parte baixa) da água do telhado onde vão as placas.' }[ferramenta]);
    desenhar();
  }
  $('mapaFerr').onclick = (ev) => { const b = ev.target.closest('button[data-f]'); if (b) usarFerramenta(b.dataset.f); };

  async function clique(ev) {
    const { lat, lng } = ev.latlng;
    if (ferramenta === 'contorno') {
      cantos.push([lat, lng]);
      const a = cantos.length > 2 ? window.Orcamento.area(window.Orcamento.paraMetros(cantos, cantos[0])) : 0;
      $('contornoInfo').textContent = cantos.length + ' cantos' + (a ? ' · ' + G.num(a, 0) + ' m² vistos de cima' : '') + '. Toque no próximo canto ou em Concluir.';
      desenhar(); return;
    }
    if (ferramenta === 'mover') { G.setLocal(lat, lng, 'Ponto no mapa'); usarFerramenta(null); G.aviso('Local mudado.'); return; }
    if (ferramenta === 'telhado') {
      if (!pontoTelhado) { pontoTelhado = [lat, lng]; dica('Agora toque no beiral (parte baixa).'); desenhar(); return; }
      const az = Math.round(A.rumo(pontoTelhado[0], pontoTelhado[1], lat, lng));
      pontoTelhado = null; usarFerramenta(null);
      G.setTelhado('az', az);
      G.aviso('Telhado voltado para ' + A.pontosCardeais(az) + ' (' + az + '°).'); return;
    }
    if (ferramenta === 'obstaculo') {
      const dist = A.distancia(G.est.lat, G.est.lon, lat, lng), az = A.rumo(G.est.lat, G.est.lon, lat, lng);
      const r = await G.dialogo({
        titulo: 'Obstáculo no mapa',
        html: `<p class="nota">Fica a ${G.num(dist, 0)} m, para o ${A.pontosCardeais(az)} (${G.graus(az, 0)}).</p>
        <label>O que é<input id="dNome" placeholder="Ex.: árvore"></label>
        <div class="grade2"><label>Altura (m)<input id="dAlt" inputmode="decimal" placeholder="Ex.: 12"></label><label>Largura (m)<input id="dLarg" inputmode="decimal" value="6"></label></div>
        <label>Altura do telhado onde vão as placas (m)<input id="dTel" inputmode="decimal" value="${(G.visita.telhado && G.visita.telhado.altura) || 3}"></label>`,
        botoes: [{ txt: 'Cancelar', v: null, sec: true }, { txt: 'Adicionar', v: () => ({ nome: $('dNome').value.trim() || 'Obstáculo', alt: G.lerNum($('dAlt').value), larg: G.lerNum($('dLarg').value) || 6, tel: G.lerNum($('dTel').value) || 0 }) }]
      });
      if (!r) return;
      if (r.alt == null) { G.aviso('Faltou a altura.'); return; }
      if (dist < 1) { G.aviso('O ponto está em cima do local do estudo.'); return; }
      const el = Math.atan2(r.alt - r.tel, dist) / A.RAD, hw = Math.atan2(r.larg / 2, dist) / A.RAD;
      if (G.visita.telhado) { G.visita.telhado.altura = r.tel; }
      G.addObstaculo({ nome: r.nome, tipo: 'mapa', lat, lon: lng, pontos: [[A.mod(az - hw, 360), +el.toFixed(1)], [A.mod(az + hw, 360), +el.toFixed(1)]], info: G.num(r.alt, 1) + ' m de altura a ' + G.num(dist, 0) + ' m' });
      usarFerramenta(null);
      G.aviso(el > 0 ? 'Obstáculo salvo: ' + G.graus(el, 0) + ' acima do telhado.' : 'Salvo, mas ele é mais baixo que o telhado e não faz sombra.');
    }
  }

  /* ---------- Busca de endereço (OpenStreetMap) ---------- */
  async function buscar() {
    const q = $('buscaEnd').value.trim(); if (!q) return;
    const caixa = $('resultBusca'); caixa.hidden = false; caixa.textContent = 'Buscando…';
    try {
      const r = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=pt-BR&countrycodes=br&q=' + encodeURIComponent(q));
      const l = await r.json();
      if (!l.length) { caixa.textContent = 'Nada encontrado. Tente rua, número e bairro.'; return; }
      caixa.innerHTML = l.map((x, i) => `<button type="button" data-i="${i}">${G.esc(x.display_name)}</button>`).join('');
      caixa.onclick = (ev) => {
        const b = ev.target.closest('button'); if (!b) return; const x = l[+b.dataset.i];
        caixa.hidden = true; G.setLocal(+x.lat, +x.lon, x.display_name.split(',').slice(0, 2).join(','));
        G.ultimoEndereco = x.display_name;
      };
    } catch (e) { caixa.textContent = 'Sem internet para buscar agora.'; }
  }
  /* ---------- Contorno da casa puxado do OpenStreetMap (Overpass API) ---------- */
  function dentro(pt, poly) { // ponto dentro do polígono (lat, lon)
    let d = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [yi, xi] = poly[i], [yj, xj] = poly[j];
      if ((yi > pt[0]) !== (yj > pt[0]) && pt[1] < (xj - xi) * (pt[0] - yi) / (yj - yi) + xi) d = !d;
    }
    return d;
  }
  async function contornoOSM() {
    const lat = G.est.lat, lon = G.est.lon;
    $('contornoInfo').textContent = 'Buscando o contorno da casa no OpenStreetMap…';
    const q = '[out:json][timeout:20];way(around:45,' + lat.toFixed(6) + ',' + lon.toFixed(6) + ')["building"];out geom;';
    let j = null;
    for (const srv of ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']) {
      try {
        const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 25000);
        const r = await fetch(srv, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ctl.signal });
        clearTimeout(t);
        if (r.ok) { j = await r.json(); break; }
      } catch (e) { /* tenta o próximo servidor */ }
    }
    if (!j) { $('contornoInfo').textContent = 'Sem resposta do OpenStreetMap agora. Desenhe tocando nos cantos.'; return; }
    const casas = (j.elements || []).filter(e => e.type === 'way' && Array.isArray(e.geometry) && e.geometry.length >= 4)
      .map(e => { const p = e.geometry.map(g => [g.lat, g.lon]); if (p.length > 3 && p[0][0] === p.at(-1)[0] && p[0][1] === p.at(-1)[1]) p.pop(); return p; })
      .filter(p => p.length >= 3);
    if (!casas.length) { $('contornoInfo').textContent = 'Esta casa não está desenhada no OpenStreetMap. Desenhe tocando nos cantos.'; return; }
    const centro = p => [p.reduce((a, c) => a + c[0], 0) / p.length, p.reduce((a, c) => a + c[1], 0) / p.length];
    let melhor = casas.find(p => dentro([lat, lon], p));
    if (!melhor) melhor = casas.map(p => ({ p, d: A.distancia(lat, lon, ...centro(p)) })).sort((a, b) => a.d - b.d)[0].p;
    if (melhor.length > 24) { G.aviso('O contorno achado tem muitos cantos. Confira antes de concluir.'); }
    cantos = melhor.map(c => [c[0], c[1]]);
    const a = window.Orcamento.area(window.Orcamento.paraMetros(cantos, cantos[0]));
    $('contornoInfo').textContent = 'Contorno do OpenStreetMap (© colaboradores do OSM): ' + cantos.length + ' cantos, ' + G.num(a, 0) + ' m² vistos de cima. É a parede da casa inteira: se as placas vão só numa água, cancele e toque nos cantos dela. Se estiver certo, toque em Concluir.';
    mapa.fitBounds(L.latLngBounds(cantos), { padding: [60, 60], maxZoom: 21 });
    desenhar();
  }
  $('contOSM').onclick = contornoOSM;
  $('contDesfazer').onclick = () => { cantos.pop(); $('contornoInfo').textContent = cantos.length + ' cantos'; desenhar(); };
  $('contCancelar').onclick = () => usarFerramenta(null);
  $('contConcluir').onclick = () => {
    if (cantos.length < 3) { G.aviso('Marque pelo menos 3 cantos.'); return; }
    const t = G.visita.telhado = G.visita.telhado || {};
    t.contorno = cantos.map(c => [+c[0].toFixed(7), +c[1].toFixed(7)]);
    const r = window.Orcamento.arrumar(t.contorno, t, G.visita.placa);
    t.area = Math.round(r.areaReal * 10) / 10;
    G.salvarVisita(); usarFerramenta(null); G.mudou('telhado');
    mapa.fitBounds(L.latLngBounds(t.contorno), { padding: [60, 60], maxZoom: 21 });
    G.aviso('Telhado com ' + G.num(r.areaReal, 0) + ' m²' + (t.incl == null ? ' (sem inclinação medida)' : '') + ': cabem cerca de ' + r.n + ' placas.' + (G.visitaReal ? '' : ' Salve um local de cliente para guardar.'), 6000);
  };
  $('btnSalvarMapa').onclick = async () => { const v = await G.salvarLocalRapido(); if (v) desenharClientes(); };
  $('btnBuscar').onclick = buscar;
  $('buscaEnd').onkeydown = (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); buscar(); } };
  $('btnGPSMapa').onclick = () => G.pegarGPS().then(c => G.setLocal(c.latitude, c.longitude, 'GPS')).catch(e => G.aviso(e.message, 5000));
  $('altObj').oninput = desenhar;

  G.enderecoDe = async (lat, lon) => {
    const r = await fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&accept-language=pt-BR&lat=' + lat + '&lon=' + lon);
    const j = await r.json();
    const a = j.address || {};
    const partes = [[a.road, a.house_number].filter(Boolean).join(', '), a.suburb || a.neighbourhood, a.city || a.town || a.village, a.state].filter(Boolean);
    return partes.join(' - ') || j.display_name;
  };

  G.aoMudar(m => {
    if (G.tela !== 'mapa') return;
    if (!mapa) iniciar();
    if (m === 'tela') setTimeout(() => {
      mapa.invalidateSize();
      const ct = G.visita.telhado && G.visita.telhado.contorno;
      if (ct && ct.length > 2 && A.distancia(ct[0][0], ct[0][1], G.est.lat, G.est.lon) < 200) mapa.fitBounds(L.latLngBounds(ct), { padding: [60, 60], maxZoom: 21 });
      else mapa.setView([G.est.lat, G.est.lon], Math.max(mapa.getZoom(), 17));
      desenhar(); desenharClientes();
    }, 50);
    else { if (m === 'local' || m === 'visita') mapa.setView([G.est.lat, G.est.lon]); if (m === 'visita') desenharClientes(); desenhar(); }
  });
  window.MapaGiba = { ferramenta: (f) => setTimeout(() => usarFerramenta(f), 120), desenhar };
})();
