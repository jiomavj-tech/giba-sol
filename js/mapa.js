/* Giba Sol – mapa com a direção do sol, da sombra e ferramentas de obstáculo e telhado. */
(function () {
  const G = window.G, A = G.A, $ = G.$;
  let mapa = null, marcador = null, camada = null, ferramenta = null, pontoTelhado = null;

  function iniciar() {
    if (mapa || !window.L) return;
    const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 20, maxNativeZoom: 19, attribution: 'Imagem © Esri, Maxar, Earthstar' });
    const ruas = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 20, maxNativeZoom: 19, attribution: '© OpenStreetMap' });
    mapa = L.map('mapa', { zoomControl: true, attributionControl: true, layers: [G.D.ler('camadaMapa', 'sat') === 'ruas' ? ruas : sat] }).setView([G.est.lat, G.est.lon], 19);
    L.control.layers({ 'Satélite': sat, 'Ruas': ruas }, null, { position: 'topright' }).addTo(mapa);
    mapa.on('baselayerchange', e => G.D.gravar('camadaMapa', e.name === 'Ruas' ? 'ruas' : 'sat'));
    camada = L.layerGroup().addTo(mapa);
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
      L.circleMarker([o.lat, o.lon], { radius: 8, color: '#c92a2a', fillColor: '#ff6b6b', fillOpacity: .8 }).bindTooltip(o.nome, { permanent: true, direction: 'top', className: 'tt-obst' }).addTo(camada);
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
  }

  function dica(txt) { const e = $('mapaDica'); e.hidden = !txt; e.textContent = txt || ''; }
  function usarFerramenta(f) {
    ferramenta = ferramenta === f ? null : f; pontoTelhado = null;
    document.querySelectorAll('#mapaFerr button[data-f]').forEach(b => b.classList.toggle('sel', b.dataset.f === ferramenta));
    dica({ mover: 'Toque no mapa onde fica o telhado.', obstaculo: 'Toque na árvore, prédio ou caixa d\'água que pode fazer sombra.', telhado: 'Toque primeiro na cumeeira (parte alta) e depois no beiral (parte baixa) da água do telhado onde vão as placas.' }[ferramenta]);
    desenhar();
  }
  $('mapaFerr').onclick = (ev) => { const b = ev.target.closest('button[data-f]'); if (b) usarFerramenta(b.dataset.f); };

  async function clique(ev) {
    const { lat, lng } = ev.latlng;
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
    if (m === 'tela') setTimeout(() => { mapa.invalidateSize(); mapa.setView([G.est.lat, G.est.lon], Math.max(mapa.getZoom(), 17)); desenhar(); }, 50);
    else { if (m === 'local' || m === 'visita') mapa.setView([G.est.lat, G.est.lon]); desenhar(); }
  });
  window.MapaGiba = { ferramenta: (f) => setTimeout(() => usarFerramenta(f), 120), desenhar };
})();
