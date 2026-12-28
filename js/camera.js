/* Giba Sol – sol pela câmera, com bússola, acerto no sol, marcação de obstáculos e medida do telhado. */
(function () {
  const G = window.G, A = G.A, $ = G.$;
  const est = {
    ligada: false, stream: null, R: null, Rs: null, temBussola: false, iosHeading: false,
    ultimoEvento: 0, campo: G.D.ler('campoCamera', 67), offAz: 0, offEl: 0,
    marcando: null, telhado: null, curvas: null, norte: G.D.ler('norte', 'verdadeiro'), hist: [], inicio: 0, mostrar: G.D.ler('camMostrar', { hoje: true, verao: true, inverno: true, equi: false })
  };
  const cal = G.D.ler('calibracao', null);
  if (cal && Date.now() - cal.quando < 2 * 3600000) { est.offAz = cal.offAz; est.offEl = cal.offEl; } // vale por 2 horas

  const declinacaoLocal = () => { try { return window.WMM.declinacao(G.est.lat, G.est.lon, new Date()); } catch (e) { return 0; } };
  const declinacao = () => est.norte === 'magnetico' ? 0 : declinacaoLocal();

  /* ---------- Matriz de rotação (W3C): mundo(Leste, Norte, Cima) = R · aparelho ---------- */
  function matriz(alpha, beta, gamma) {
    const r = A.RAD, cA = Math.cos(alpha * r), sA = Math.sin(alpha * r), cB = Math.cos(beta * r), sB = Math.sin(beta * r), cG = Math.cos(gamma * r), sG = Math.sin(gamma * r);
    return [
      [cA * cG - sA * sB * sG, -cB * sA, cA * sG + cG * sA * sB],
      [cG * sA + cA * sB * sG, cA * cB, sA * sG - cA * cG * sB],
      [-cB * sG, sB, cB * cG]
    ];
  }
  function suavizar(Rn) {
    if (!est.Rs) { est.Rs = Rn.map(l => l.slice()); return; }
    const k = 0.22;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) est.Rs[i][j] += (Rn[i][j] - est.Rs[i][j]) * k;
    // reortonormaliza as colunas (Gram-Schmidt)
    const col = j => [est.Rs[0][j], est.Rs[1][j], est.Rs[2][j]];
    const norm = v => { const n = Math.hypot(...v) || 1; return v.map(x => x / n); };
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    let y = norm(col(1)), z = col(2); const d = dot(z, y); z = norm(z.map((v, i) => v - d * y[i]));
    const x = [y[1] * z[2] - y[2] * z[1], y[2] * z[0] - y[0] * z[2], y[0] * z[1] - y[1] * z[0]];
    for (let i = 0; i < 3; i++) { est.Rs[i][0] = x[i]; est.Rs[i][1] = y[i]; est.Rs[i][2] = z[i]; }
  }

  function aoGirar(ev) {
    let alpha = ev.alpha;
    if (ev.webkitCompassHeading != null) { alpha = 360 - ev.webkitCompassHeading; est.temBussola = true; est.iosHeading = true; }
    else if (ev.type === 'deviceorientationabsolute' || ev.absolute) est.temBussola = true;
    if (alpha == null || ev.beta == null) return;
    // magnético -> verdadeiro (declinação) e acerto no sol
    const a = alpha - declinacao() - est.offAz;
    est.R = matriz(a, ev.beta, ev.gamma);
    suavizar(est.R);
    est.ultimoEvento = Date.now();
    est.precisao = ev.webkitCompassAccuracy;
    // guarda os últimos 2 s para ver se a bússola treme com o celular parado
    est.hist.push([Date.now(), A.mod(-alpha, 360), ev.beta, ev.gamma]);
    while (est.hist.length && est.hist[0][0] < Date.now() - 2000) est.hist.shift();
  }

  // vetor do mundo para coordenadas de tela
  function projetar(az, el, W, H, f) {
    const R = est.Rs; if (!R) return null;
    const ce = Math.cos(el * A.RAD);
    const w = [ce * Math.sin(az * A.RAD), ce * Math.cos(az * A.RAD), Math.sin(el * A.RAD)];
    let dx = R[0][0] * w[0] + R[1][0] * w[1] + R[2][0] * w[2];
    let dy = R[0][1] * w[0] + R[1][1] * w[1] + R[2][1] * w[2];
    const dz = R[0][2] * w[0] + R[1][2] * w[1] + R[2][2] * w[2];
    const ang = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * A.RAD;
    if (ang) { const x = dx * Math.cos(ang) + dy * Math.sin(ang), y = -dx * Math.sin(ang) + dy * Math.cos(ang); dx = x; dy = y; }
    if (dz > -0.05) return null; // atrás da câmera
    return [W / 2 + f * dx / -dz, H / 2 - f * dy / -dz];
  }
  function mira() { // direção do centro da tela
    const R = est.Rs; if (!R) return null;
    const w = [-R[0][2], -R[1][2], -R[2][2]];
    return { az: A.mod(Math.atan2(w[0], w[1]) / A.RAD, 360), el: Math.asin(Math.max(-1, Math.min(1, w[2]))) / A.RAD + est.offEl };
  }
  function focal(W, H) {
    const v = $('video'), vw = v.videoWidth || W, vh = v.videoHeight || H;
    const s = Math.max(W / vw, H / vh);
    return (Math.max(vw, vh) / 2) / Math.tan(est.campo / 2 * A.RAD) * s;
  }

  /* ---------- Curvas do sol ---------- */
  function montarCurvas() {
    const { lat, lon, tz } = G.est, t = G.instante(), ano = A.partes(t, tz).year, e = A.estacoes(ano);
    const curva = (t0, cor, chave) => {
      const d = A.diaSolar(t0, lat, lon, tz), pts = [], horas = [];
      if (!d.nascer) return { pts, horas, cor, chave };
      for (let x = d.nascer; x <= d.por; x += 5 * 60000) { const p = A.posicao(x, lat, lon); pts.push([p.az, Math.max(0, p.el)]); }
      const p0 = A.partes(d.nascer, tz);
      for (let h = p0.hour + 1; h <= 23; h++) {
        const x = A.localParaUTC(p0.year, p0.month, p0.day, h, 0, tz);
        if (x > d.por) break;
        const p = A.posicao(x, lat, lon); horas.push([p.az, p.el, h + 'h']);
      }
      return { pts, horas, cor, chave };
    };
    const sul = lat < 0;
    est.curvas = [
      curva(sul ? e.dezembro : e.junho, '#ff7a1a', 'verao'),
      curva(sul ? e.junho : e.dezembro, '#4dabf7', 'inverno'),
      curva(e.marco, '#51cf66', 'equi'),
      curva(t, '#ffd43b', 'hoje')
    ];
    est.solAgora = A.posicao(t, lat, lon);
  }

  /* ---------- Desenho ---------- */
  function desenhar() {
    if (!est.ligada) return;
    requestAnimationFrame(desenhar);
    const c = $('camCanvas'), W = c.clientWidth, H = c.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
    if (c.width !== Math.round(W * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const ctx = c.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    if (!est.Rs) { $('camMira').textContent = 'Esperando a bússola… mexa o celular'; return; }
    const f = focal(W, H), P = (az, el) => projetar(az, el - est.offEl, W, H, f);
    const linha = (pts, cor, larg, tracejado) => {
      ctx.strokeStyle = cor; ctx.lineWidth = larg; ctx.setLineDash(tracejado || []); ctx.beginPath();
      let ant = null;
      for (const [az, el] of pts) { const q = P(az, el); if (q && ant) ctx.lineTo(q[0], q[1]); else if (q) ctx.moveTo(q[0], q[1]); ant = q; }
      ctx.stroke(); ctx.setLineDash([]);
    };
    const texto = (s, x, y, cor) => { ctx.font = '600 13px system-ui,sans-serif'; ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(s, x, y); ctx.fillStyle = cor || '#fff'; ctx.fillText(s, x, y); };
    // horizonte e direções
    const hz = []; for (let az = 0; az <= 360; az += 2) hz.push([az, 0]);
    linha(hz, 'rgba(255,255,255,.85)', 1.5, [6, 6]);
    for (let az = 0; az < 360; az += 15) {
      const q = P(az, 0); if (!q) continue;
      const n = { 0: 'N', 90: 'L', 180: 'S', 270: 'O', 45: 'NE', 135: 'SE', 225: 'SO', 315: 'NO' }[az];
      ctx.fillStyle = '#fff'; ctx.fillRect(q[0] - 1, q[1] - 6, 2, 12);
      texto(n || az + '°', q[0] + 4, q[1] - 8, n && n.length === 1 ? '#ffd43b' : '#fff');
    }
    // horizonte marcado (obstáculos + relevo)
    const Hz = G.horizonte();
    if (G.S.temHorizonte(Hz)) {
      const pts = []; for (let az = 0; az <= 360; az += 1) pts.push([az, Hz.h[az % 360]]);
      linha(pts, '#ff6b6b', 2.5);
    }
    // curvas do sol
    for (const cv of est.curvas || []) {
      if (!est.mostrar[cv.chave]) continue;
      linha(cv.pts, cv.cor, cv.chave === 'hoje' ? 3 : 2.5);
      if (G.S.temHorizonte(Hz)) {
        let trecho = [];
        const fim = () => { if (trecho.length > 1) linha(trecho, '#ff2d2d', 4, [5, 4]); trecho = []; };
        for (const [az, el] of cv.pts) { if (el > 0 && el < G.S.alturaEm(Hz, az)) trecho.push([az, el]); else fim(); }
        fim();
      }
      for (const [az, el, r] of cv.horas) {
        const q = P(az, el); if (!q) continue;
        ctx.fillStyle = cv.cor; ctx.beginPath(); ctx.arc(q[0], q[1], 4, 0, 7); ctx.fill();
        texto(r, q[0] + 6, q[1] + 4, cv.cor);
      }
    }
    // sol no horário escolhido
    const s = est.solAgora;
    if (s && s.el > -1) {
      const q = P(s.az, s.el);
      if (q) {
        ctx.fillStyle = 'rgba(255,212,59,.35)'; ctx.beginPath(); ctx.arc(q[0], q[1], 22, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffd43b'; ctx.strokeStyle = '#7a4b00'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(q[0], q[1], 12, 0, 7); ctx.fill(); ctx.stroke();
      }
    }
    // gravação contínua: um ponto a cada 1,5° de giro
    if (est.marcando && est.continuo) {
      const mm = mira();
      if (mm) {
        const u = est.marcando[est.marcando.length - 1];
        if (!u || Math.abs(A.mod(mm.az - u[0] + 180, 360) - 180) >= 1.5) {
          est.marcando.push([mm.az, mm.el]);
          $('camPontos').textContent = est.marcando.length + ' pontos · gravando, passe a mira pelo topo dos obstáculos';
        }
      }
    }
    // pontos marcando
    if (est.marcando && est.marcando.length) {
      linha(est.marcando, '#e64980', 3);
      for (const [az, el] of est.marcando) { const q = P(az, el); if (q) { ctx.fillStyle = '#e64980'; ctx.beginPath(); ctx.arc(q[0], q[1], 5, 0, 7); ctx.fill(); } }
    }
    // leitura da mira
    const m = mira();
    if (m) $('camMira').textContent = 'Mira: ' + G.graus(m.az, 0) + ' ' + A.pontosCardeais(m.az) + ' · ' + G.graus(m.el, 0) + ' de altura';
    infoNorte(m);
    // telhado
    if (est.telhado) atualizarTelhado();
    // avisos
    const al = $('camAlerta');
    let msg = '';
    if (Date.now() - est.inicio < 7000) msg = 'Antes de medir, faça um 8 no ar com o celular, 2 ou 3 vezes, longe de metal. Isso calibra a bússola.';
    else if (!est.temBussola) msg = 'Este celular não informa o norte. Use "Acertar no sol" para alinhar.';
    else if (tremendo()) msg = 'A bússola está instável. Faça um 8 no ar com o celular e se afaste de metal, carro e quadro elétrico.';
    else if (est.precisao != null && est.precisao > 20) msg = 'Bússola imprecisa (±' + Math.round(est.precisao) + '°). Faça um 8 no ar com o celular.';
    else if (Date.now() - est.ultimoEvento > 3000) msg = 'A bússola parou de responder.';
    al.hidden = !msg; al.textContent = msg;
  }

  function tremendo() {
    const h = est.hist; if (h.length < 10) return false;
    const faixa = (i) => { const v = h.map(x => x[i]); return Math.max(...v) - Math.min(...v); };
    if (faixa(2) > 4 || faixa(3) > 4) return false; // celular mexendo: normal variar
    const ref = h[0][1]; let mx = 0; for (const x of h) mx = Math.max(mx, Math.abs(A.mod(x[1] - ref + 180, 360) - 180));
    return mx > 6;
  }
  let ultimoInfo = '';
  function infoNorte(m) {
    const dec = declinacaoLocal();
    const magn = A.mod(m.az - declinacao() - est.offAz, 360);
    let t = (est.norte === 'magnetico' ? 'Norte magnético (sem correção)' : 'Norte verdadeiro: bússola corrigida em ' + G.num(Math.abs(dec), 0) + '° (' + (dec < 0 ? 'oeste' : 'leste') + ')')
      + ' · bússola do celular marca ' + G.num(magn, 0) + '°';
    let h = G.esc(t);
    if (est.offAz) h += ' · <b>acertado no sol ' + (est.offAz > 0 ? '+' : '') + G.num(est.offAz, 0) + '°</b> <button type="button" id="camZerar">Zerar</button>';
    if (h !== ultimoInfo) { $('camInfo').innerHTML = h; ultimoInfo = h; }
  }
  document.addEventListener('click', (ev) => { if (ev.target.id === 'camZerar') { est.offAz = 0; est.offEl = 0; est.Rs = null; G.D.gravar('calibracao', null); G.aviso('Acerto no sol zerado.'); } });

  /* ---------- Telhado ---------- */
  const amostras = [];
  function atualizarTelhado() {
    const R = est.Rs; if (!R) return;
    const n = [R[0][2], R[1][2], R[2][2]]; // normal da tela
    amostras.push(n); if (amostras.length > 40) amostras.shift();
    const m = [0, 1, 2].map(i => amostras.reduce((s, v) => s + v[i], 0) / amostras.length);
    const incl = Math.acos(Math.max(-1, Math.min(1, m[2] / Math.hypot(...m)))) / A.RAD;
    const az = A.mod(Math.atan2(m[0], m[1]) / A.RAD, 360);
    est.telhado = { incl, az };
    $('telIncl').textContent = G.graus(incl, 1);
    $('telAz').textContent = incl < 2 ? '—' : G.graus(az, 0); $('telAzNome').textContent = incl < 2 ? 'muito plano' : A.pontosCardeais(az);
  }

  /* ---------- Ligar / desligar ---------- */
  async function ligar() {
    $('camErro').hidden = true;
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        const r = await DeviceOrientationEvent.requestPermission(); if (r !== 'granted') throw new Error('Sem permissão para a bússola.');
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Este navegador não libera a câmera. Abra o app pelo Chrome.');
      est.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
      const v = $('video'); v.srcObject = est.stream; await v.play().catch(() => { });
      if ('ondeviceorientationabsolute' in window) window.addEventListener('deviceorientationabsolute', aoGirar);
      else window.addEventListener('deviceorientation', aoGirar);
      est.ligada = true; est.Rs = null; est.inicio = Date.now(); est.hist = [];
      $('camInicio').hidden = true; $('camVista').hidden = false; document.body.classList.add('cam-on');
      montarCurvas(); requestAnimationFrame(desenhar);
      if (screen.orientation && screen.orientation.lock) screen.orientation.lock('portrait').catch(() => { });
    } catch (e) {
      const m = e && e.name === 'NotAllowedError' ? 'A câmera foi bloqueada. Libere a câmera para o app nas configurações do navegador.' : (e.message || 'Não consegui ligar a câmera.');
      $('camErro').textContent = m; $('camErro').hidden = false;
    }
  }
  function desligar() {
    est.ligada = false;
    if (est.stream) est.stream.getTracks().forEach(t => t.stop());
    est.stream = null;
    window.removeEventListener('deviceorientationabsolute', aoGirar); window.removeEventListener('deviceorientation', aoGirar);
    $('camInicio').hidden = false; $('camVista').hidden = true; document.body.classList.remove('cam-on');
    fecharMarcacao(); fecharTelhado();
  }
  $('camLigar').onclick = ligar;
  G.aoMudar(m => {
    if (m === 'tela' && G.tela !== 'camera' && est.ligada) desligar();
    if (m === 'tela' && G.tela === 'camera' && !est.ligada && est.jaLigou) ligar();
    if (est.ligada && m !== 'tela') montarCurvas();
  });
  $('camLigar').addEventListener('click', () => { est.jaLigou = true; });
  document.addEventListener('visibilitychange', () => { if (document.hidden && est.ligada) desligar(); });

  /* ---------- Acertar no sol ---------- */
  $('camSol').onclick = async () => {
    const agora = Date.now(), s = A.posicao(agora, G.est.lat, G.est.lon);
    if (s.el < 1) { G.aviso('O sol está abaixo do horizonte agora. O acerto só funciona com o sol no céu.'); return; }
    const ok = await G.dialogo({ titulo: 'Acertar no sol', html: '<p>Coloque o sol bem no centro da mira, sem olhar direto para ele, e toque em Acertar. Assim o app corrige o erro da bússola, inclusive perto de telha metálica.</p><p class="nota">O acerto vale por 2 horas ou até você zerar nos Ajustes.</p>', botoes: [{ txt: 'Cancelar', v: false, sec: true }, { txt: 'Acertar', v: true }] });
    if (!ok) return;
    const m = mira(); if (!m) return;
    const dAz = A.mod(s.az - m.az + 180, 360) - 180;
    est.offAz = est.offAz + dAz; // mira passa a ler o azimute do sol
    est.offEl = Math.max(-5, Math.min(5, est.offEl + (s.el - m.el)));
    G.D.gravar('calibracao', { offAz: est.offAz, offEl: est.offEl, quando: Date.now() });
    est.Rs = null;
    G.aviso('Acertado. A bússola errava ' + G.num(Math.abs(dAz), 0) + '°.');
  };

  /* ---------- Marcar obstáculo ---------- */
  function fecharMarcacao() { est.continuo = false; $('camContinuo').textContent = 'Gravar varrendo'; $('camContinuo').classList.remove('sel'); est.marcando = null; $('camMarcando').hidden = true; $('camBarra').hidden = false; }
  $('camMarcar').onclick = () => {
    est.marcando = []; $('camMarcando').hidden = false; $('camBarra').hidden = true; $('camPontos').textContent = 'Mire o topo do obstáculo da esquerda para a direita';
  };
  $('camPonto').onclick = () => {
    const m = mira(); if (!m) return;
    est.marcando.push([m.az, m.el]);
    if (navigator.vibrate) navigator.vibrate(30);
    $('camPontos').textContent = est.marcando.length + (est.marcando.length === 1 ? ' ponto' : ' pontos');
  };
  $('camContinuo').onclick = () => {
    est.continuo = !est.continuo;
    $('camContinuo').textContent = est.continuo ? 'Parar de gravar' : 'Gravar varrendo';
    $('camContinuo').classList.toggle('sel', est.continuo);
    if (est.continuo) G.aviso('Gire devagar, com a mira passando pelo topo das árvores e prédios.');
  };
  $('camDesfazer').onclick = () => { if (est.marcando) est.marcando.pop(); $('camPontos').textContent = (est.marcando || []).length + ' pontos'; };
  $('camCancelar').onclick = fecharMarcacao;
  $('camConcluir').onclick = async () => {
    const p = est.marcando || [];
    if (!p.length) { fecharMarcacao(); return; }
    const nome = await G.dialogo({ titulo: 'Nome do obstáculo', html: '<label>O que é?<input id="dlgNome" placeholder="Ex.: árvore do vizinho"></label><div class="chips" id="dlgSug">' + ['Árvore', 'Prédio', 'Casa vizinha', 'Caixa d\'água', 'Poste', 'Morro', 'Platibanda'].map(s => `<button type="button">${s}</button>`).join('') + '</div>', botoes: [{ txt: 'Cancelar', v: null, sec: true }, { txt: 'Salvar', v: () => $('dlgNome').value.trim() || 'Obstáculo' }] });
    if (!nome) return;
    G.addObstaculo({ nome, tipo: 'camera', pontos: p.map(([a, e]) => [+a.toFixed(1), +e.toFixed(1)]), info: est.offAz ? 'bússola acertada no sol' : 'pela bússola' });
    fecharMarcacao(); G.aviso('Obstáculo salvo. Veja as horas de sombra na aba Sombras.');
  };
  document.addEventListener('click', (ev) => { const b = ev.target.closest('#dlgSug button'); if (b) $('dlgNome').value = b.textContent; });

  /* ---------- Foto com o desenho ---------- */
  $('camFoto').onclick = async () => {
    const v = $('video'), c = $('camCanvas'), W = c.clientWidth, H = c.clientHeight;
    const k = 2, out = document.createElement('canvas'); out.width = W * k; out.height = H * k;
    const ctx = out.getContext('2d');
    const vw = v.videoWidth, vh = v.videoHeight, s = Math.max(W / vw, H / vh);
    ctx.drawImage(v, (W - vw * s) / 2 * k, (H - vh * s) / 2 * k, vw * s * k, vh * s * k);
    ctx.drawImage(c, 0, 0, out.width, out.height);
    const m = mira();
    ctx.font = 'bold 26px system-ui'; ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, out.height - 50, out.width, 50);
    ctx.fillStyle = '#fff'; ctx.fillText('Giba Sol · ' + G.data(Date.now()) + ' ' + G.hora(Date.now()) + (m ? ' · olhando para ' + A.pontosCardeais(m.az) + ' (' + Math.round(m.az) + '°)' : ''), 16, out.height - 16);
    out.toBlob(async (blob) => {
      if (!blob) return;
      const legenda = 'Trajetória do sol pela câmera' + (m ? ', olhando para ' + A.pontosCardeais(m.az) : '');
      if (window.Visitas) await window.Visitas.guardarFoto(blob, legenda);
    }, 'image/jpeg', 0.85);
  };

  /* ---------- Medir telhado ---------- */
  function fecharTelhado() { est.telhado = null; amostras.length = 0; $('camTelhadoPainel').hidden = true; $('camBarra').hidden = false; }
  $('camTelhado').onclick = () => { est.telhado = {}; $('camTelhadoPainel').hidden = false; $('camBarra').hidden = true; };
  G.medirTelhado = () => { G.irPara('camera'); if (!est.ligada) ligar().then(() => $('camTelhado').click()); else $('camTelhado').click(); };
  $('telFechar').onclick = fecharTelhado;
  $('telGuardar').onclick = async () => {
    const t = est.telhado; if (!t || t.incl == null) return;
    const r = await G.dialogo({
      titulo: 'Guardar no telhado', html: `<label class="check"><input type="checkbox" id="dI" checked> Inclinação ${G.graus(t.incl, 1)}</label>
      <label class="check"><input type="checkbox" id="dA" ${t.incl >= 2 ? 'checked' : 'disabled'}> Direção ${t.incl >= 2 ? G.graus(t.az, 0) + ' (' + A.pontosCardeais(t.az) + ')' : '—'}</label>
      <p class="nota">Em telha metálica, desmarque a direção e desenhe no Mapa.</p>`,
      botoes: [{ txt: 'Cancelar', v: null, sec: true }, { txt: 'Guardar', v: () => ({ i: $('dI').checked, a: $('dA').checked }) }]
    });
    if (!r) return;
    if (r.i) G.setTelhado('incl', +t.incl.toFixed(1));
    if (r.a) G.setTelhado('az', Math.round(t.az));
    G.aviso('Telhado guardado' + (G.visitaReal ? ' na visita.' : '. Abra uma visita para ficar no relatório.'));
    fecharTelhado();
  };

  /* ---------- Ajustes ---------- */
  $('camMais').onclick = async () => {
    const mo = est.mostrar;
    await G.dialogo({
      titulo: 'Ajustes da câmera',
      html: `<label>Campo de visão da câmera: <b id="dCampoV">${est.campo}°</b><input type="range" id="dCampo" min="40" max="100" step="1" value="${est.campo}"></label>
      <p class="nota">Com o sol acertado no centro, incline o celular até o sol ficar perto da borda. Ajuste aqui até o desenho do sol ficar em cima do sol de verdade.</p>
      <div class="chips">${[['hoje', 'Dia escolhido'], ['verao', 'Verão'], ['inverno', 'Inverno'], ['equi', 'Equinócio']].map(([k, n]) => `<label class="check"><input type="checkbox" data-k="${k}" ${mo[k] ? 'checked' : ''}> ${n}</label>`).join('')}</div>
      <h3>Norte</h3>
      <label class="check"><input type="radio" name="dNorte" value="verdadeiro" ${est.norte !== 'magnetico' ? 'checked' : ''}> Norte verdadeiro (recomendado, o do mapa e do sol)</label>
      <label class="check"><input type="radio" name="dNorte" value="magnetico" ${est.norte === 'magnetico' ? 'checked' : ''}> Norte magnético (igual a uma bússola comum)</label>
      <p class="nota">Aqui a bússola aponta ${G.num(Math.abs(declinacaoLocal()), 1)}° para ${declinacaoLocal() < 0 ? 'oeste' : 'leste'} do norte verdadeiro (declinação magnética, modelo WMM 2025). Acerto no sol: ${est.offAz ? G.graus(est.offAz, 1) : 'nenhum'}.</p>
      <button type="button" class="btn sec" id="dZerar">Zerar acerto no sol</button>`,
      botoes: [{ txt: 'Pronto', v: true }]
    });
  };
  document.addEventListener('input', (ev) => {
    if (ev.target.id === 'dCampo') { est.campo = +ev.target.value; $('dCampoV').textContent = est.campo + '°'; G.D.gravar('campoCamera', est.campo); }
  });
  document.addEventListener('change', (ev) => {
    if (ev.target.name === 'dNorte') { est.norte = ev.target.value; G.D.gravar('norte', est.norte); est.Rs = null; }
    const k = ev.target.dataset && ev.target.dataset.k;
    if (k && k in est.mostrar) { est.mostrar[k] = ev.target.checked; G.D.gravar('camMostrar', est.mostrar); }
  });
  document.addEventListener('click', (ev) => {
    if (ev.target.id === 'dZerar') { est.offAz = 0; est.offEl = 0; est.Rs = null; G.D.gravar('calibracao', null); G.aviso('Acerto zerado.'); }
  });

  window.CameraGiba = { ligar, desligar, est };
})();
