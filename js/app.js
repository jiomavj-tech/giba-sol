/* Giba Sol – núcleo do app: estado, telas Sol e Sombras, local e data. */
(function () {
  const A = window.Astro, S = window.Sombra, D = window.Dados;
  const $ = (i) => document.getElementById(i);
  const VERSAO = '2.35.2';
  const FLORIPA = { lat: -27.5822, lon: -48.5402, nome: 'Florianópolis' };
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

  /* ---------- Formatação ---------- */
  const num = (x, c) => (x == null || !isFinite(x)) ? '—' : x.toLocaleString('pt-BR', { minimumFractionDigits: c || 0, maximumFractionDigits: c || 0 });
  const graus = (x, c) => num(x, c == null ? 1 : c) + '°';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function hora(t, tz, seg) {
    if (t == null) return '—';
    const p = A.partes(t, tz || G.est.tz);
    return String(p.hour).padStart(2, '0') + ':' + String(p.minute).padStart(2, '0') + (seg ? ':' + String(p.second).padStart(2, '0') : '');
  }
  function data(t, tz, curta) {
    const p = A.partes(t, tz || G.est.tz);
    return curta ? String(p.day).padStart(2, '0') + '/' + String(p.month).padStart(2, '0')
      : String(p.day).padStart(2, '0') + '/' + String(p.month).padStart(2, '0') + '/' + p.year;
  }
  function dataExtensa(t) { const p = A.partes(t, G.est.tz); return p.day + ' de ' + ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][p.month - 1] + ' de ' + p.year; }
  function duracao(ms) { if (ms == null) return '—'; const m = Math.floor(ms / 60000); return Math.floor(m / 60) + 'h ' + String(m % 60).padStart(2, '0') + 'min'; }
  function lerNum(v) { if (v == null) return null; const s = String(v).trim().replace(',', '.'); if (s === '') return null; const n = parseFloat(s); return isFinite(n) ? n : null; }

  /* ---------- Estado ---------- */
  const fusoAparelho = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo'; } catch (e) { return 'America/Sao_Paulo'; } })();
  const salvo = D.ler('estado', null);
  const G = window.G = {
    VERSAO, A, S, D, $, num, graus, esc, hora, data, dataExtensa, duracao, lerNum, MESES,
    est: Object.assign({ lat: FLORIPA.lat, lon: FLORIPA.lon, nome: FLORIPA.nome, tz: fusoAparelho, agora: true, t: Date.now() }, salvo || {}),
    visita: null, visitaReal: false, H: null, tela: 'sol', ouvintes: []
  };
  if (G.est.agora) G.est.t = Date.now();
  G.instante = () => G.est.agora ? Date.now() : G.est.t;
  G.aoMudar = (fn) => G.ouvintes.push(fn);
  G.mudou = (motivo) => { D.gravar('estado', G.est); G.ouvintes.forEach(f => { try { f(motivo); } catch (e) { console.error(e); } }); };
  G.setLocal = (lat, lon, nome) => {
    G.est.lat = +(+lat).toFixed(6); G.est.lon = +(+lon).toFixed(6); G.est.nome = nome || 'Local escolhido';
    G.mudou('local');
  };
  G.setInstante = (t) => { G.est.agora = false; G.est.t = t; G.mudou('tempo'); };

  /* ---------- Avisos e diálogos ---------- */
  let toastT = null;
  // acao opcional: { rotulo, fn } vira um botão no aviso (ex.: Desfazer)
  G.aviso = (txt, ms, acao) => {
    const t = $('toast'); t.textContent = txt; t.hidden = false; clearTimeout(toastT);
    if (acao && acao.rotulo) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'toast-acao'; b.textContent = acao.rotulo;
      b.onclick = () => { clearTimeout(toastT); t.hidden = true; acao.fn(); };
      t.appendChild(b);
    }
    toastT = setTimeout(() => { t.hidden = true; }, ms || (acao ? 8000 : 3200));
  };
  /* ---------- Botão Voltar do Android ----------
     Com uma janela, a folha de data ou a ficha aberta, o Voltar fecha só ela em vez de sair do app. */
  const aoVoltar = []; // funções que fecham algo aberto; devolvem true se fecharam
  // texto curto para rodapé de PDF: corta na palavra e põe reticências
  // modo sol forte: alto contraste para usar no telhado
  const aplicarSolForte = (on) => { document.body.classList.toggle('sol-forte', !!on); const c = document.getElementById('optSolForte'); if (c) c.checked = !!on; };
  aplicarSolForte(D.ler('solForte', false));
  document.addEventListener('change', (ev) => { if (ev.target && ev.target.id === 'optSolForte') { D.gravar('solForte', ev.target.checked); aplicarSolForte(ev.target.checked); } });
  G.curto = (t, n) => { t = String(t || ''); n = n || 45; return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t; };
  G.aoVoltar = (fn, primeiro) => (primeiro ? aoVoltar.unshift(fn) : aoVoltar.push(fn)); // primeiro: telas por cima de tudo
  G.armarVoltar = () => { if (!(history.state && history.state.gibasol)) history.pushState({ gibasol: 1 }, ''); };
  window.addEventListener('popstate', () => {
    for (const fn of aoVoltar) { try { if (fn()) break; } catch (e) { console.error(e); } }
    // se ainda ficou algo aberto (ex.: a ficha depois de fechar uma janela), arma de novo
    if (!$('dialogo').hidden || !$('folha').hidden || (window.Visitas && window.Visitas.fichaAberta && window.Visitas.fichaAberta())) G.armarVoltar();
  });
  let fecharDialogoAtual = null;
  G.aoVoltar(() => { if (!$('dialogo').hidden && fecharDialogoAtual) { fecharDialogoAtual(null); return true; } return false; });
  G.aoVoltar(() => { if (!$('folha').hidden) { $('folha').hidden = true; return true; } return false; });

  G.dialogo = ({ titulo, html, botoes }) => {
    $('dlgTitulo').textContent = titulo || ''; $('dlgCorpo').innerHTML = html || '';
    const bx = $('dlgBotoes'); bx.innerHTML = '';
    return new Promise(ok => {
      const fechar = (v) => { $('dialogo').hidden = true; fecharDialogoAtual = null; ok(v); };
      fecharDialogoAtual = fechar; G.armarVoltar();
      (botoes || [{ txt: 'Fechar', v: null }]).forEach(b => {
        const e = document.createElement('button'); e.type = 'button'; e.className = 'btn' + (b.sec ? ' sec' : '') + (b.perigo ? ' perigo' : ''); e.textContent = b.txt;
        e.onclick = () => fechar(typeof b.v === 'function' ? b.v() : b.v); bx.appendChild(e);
      });
      $('dlgFechar').onclick = () => fechar(null);
      $('dialogo').hidden = false;
      const f = $('dlgCorpo').querySelector('input,select,textarea'); if (f) setTimeout(() => f.focus(), 50);
    });
  };
  G.confirmar = (titulo, txt, sim) => G.dialogo({ titulo, html: '<p>' + esc(txt) + '</p>', botoes: [{ txt: 'Cancelar', v: false, sec: true }, { txt: sim || 'Confirmar', v: true, perigo: /apagar/i.test(sim || '') }] });

  /* ---------- Visita ativa ---------- */
  function carregarRascunho() {
    const r = D.ler('rascunho', null);
    G.visita = D.Visitas.nova(Object.assign({ id: 'rascunho' }, r || {}));
    G.visita.id = 'rascunho'; G.visitaReal = false;
  }
  carregarRascunho();
  let salvarT = null;
  G.salvarVisita = (imediato) => {
    G.H = null;
    const v = G.visita;
    const fazer = () => {
      if (G.visitaReal) return D.Visitas.salvar(v).then(() => { const e = $('edSalvo'); if (e) e.textContent = 'Salvo'; });
      D.gravar('rascunho', Object.assign({}, v)); return Promise.resolve();
    };
    const e = $('edSalvo'); if (e && G.visitaReal) e.textContent = 'Salvando…';
    clearTimeout(salvarT);
    if (imediato) return fazer();
    salvarT = setTimeout(fazer, 400);
    return Promise.resolve();
  };
  G.abrirVisita = (v) => {
    G.visita = v; G.visitaReal = true; G.H = null;
    D.gravar('ativa', v.id);
    if (v.lat != null && v.lon != null) { G.est.lat = v.lat; G.est.lon = v.lon; G.est.nome = v.cliente || 'Visita'; }
    atualizarFaixa(); G.mudou('visita');
  };
  G.fecharVisita = () => { D.gravar('ativa', null); carregarRascunho(); G.H = null; atualizarFaixa(); G.mudou('visita'); };
  function atualizarFaixa() {
    $('faixaVisita').hidden = !G.visitaReal;
    if (G.visitaReal) $('faixaNome').textContent = G.visita.cliente || 'sem nome';
  }
  $('faixaSair').onclick = () => G.fecharVisita();
  $('faixaAbrir').onclick = () => { G.irPara('visitas'); window.Visitas && window.Visitas.editar(G.visita.id); };
  G.horizonte = () => { if (!G.H) G.H = S.montarHorizonte(G.visita); return G.H; };
  G.telhado = () => {
    const t = G.visita.telhado || {};
    return { incl: t.incl != null ? t.incl : null, az: t.az != null ? t.az : null };
  };

  /* ---------- Navegação ---------- */
  G.irPara = (tela) => {
    if (!$('tela-' + tela)) tela = 'sol';
    if (location.hash !== '#' + tela) history.pushState(null, '', '#' + tela);
    mostrar(tela);
  };
  function mostrar(tela) {
    const antes = G.tela; G.tela = tela;
    document.querySelectorAll('.tela').forEach(s => s.classList.toggle('ativa', s.id === 'tela-' + tela));
    document.querySelectorAll('#abas button').forEach(b => { b.classList.toggle('sel', b.dataset.t === tela); if (b.dataset.t === tela) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    document.body.dataset.tela = tela;
    if (tela === 'visitas' && G.mostrarMapasGuardados) G.mostrarMapasGuardados();
    if (antes !== tela) G.ouvintes.forEach(f => { try { f('tela'); } catch (e) { console.error(e); } });
    window.scrollTo(0, 0);
  }
  document.querySelectorAll('#abas button').forEach(b => b.onclick = () => G.irPara(b.dataset.t));
  window.addEventListener('popstate', () => mostrar((location.hash || '#sol').slice(1)));

  /* ---------- Topo ---------- */
  function atualizarTopo() {
    $('chipNome').textContent = G.est.nome || (num(G.est.lat, 4) + ', ' + num(G.est.lon, 4));
    const t = G.instante();
    $('chipData').textContent = (G.est.agora ? 'Agora · ' : '') + data(t) + ' ' + hora(t);
  }

  /* ---------- Tela Sol ---------- */
  function telaSol() {
    const t = G.instante(), { lat, lon, tz } = G.est;
    const p = A.posicao(t, lat, lon);
    $('tituloPos').textContent = (G.est.agora ? 'Sol agora' : 'Sol às ' + hora(t)) + (G.est.agora ? '' : ' de ' + data(t, null, true));
    $('vAz').textContent = graus(p.az); $('vAzNome').textContent = A.pontosCardeais(p.az);
    $('vEl').textContent = graus(p.el); $('vElTxt').textContent = p.el < 0 ? 'abaixo do horizonte' : 'acima do horizonte';
    if (p.el > 0.5) {
      const r = 1 / Math.tan(p.el * A.RAD);
      $('vSombra').textContent = '1 : ' + num(r, 2);
      $('vSombraTxt').textContent = 'cada 1 m faz ' + num(r, 2) + ' m de sombra';
    } else { $('vSombra').textContent = '—'; $('vSombraTxt').textContent = 'sol abaixo do horizonte'; }
    const H = G.horizonte();
    const est = $('estadoSol');
    if (p.el <= 0) { est.textContent = 'Noite'; est.className = 'pilula noite'; }
    else if (S.temSombra(H, p)) { est.textContent = 'Atrás de obstáculo'; est.className = 'pilula sombra'; }
    else { est.textContent = 'Sol direto'; est.className = 'pilula sol'; }
    const pp = A.partes(t, tz);
    const sl = $('sliderHora'); if (document.activeElement !== sl) sl.value = pp.hour * 60 + pp.minute;
    $('saidaHora').textContent = hora(t);

    const d = A.diaSolar(t, lat, lon, tz);
    const linhas = [
      ['Nascer do sol', d.nascer ? hora(d.nascer) + ' · azimute ' + graus(d.azNascer) : '—'],
      ['Meio-dia solar', hora(d.meioDia) + ' · elevação ' + graus(d.elMeioDia)],
      ['Pôr do sol', d.por ? hora(d.por) + ' · azimute ' + graus(d.azPor) : '—'],
      ['Duração do dia', duracao(d.duracao)],
      ['Sol útil (acima de 15°)', d.util && d.util.sobe && d.util.desce ? hora(d.util.sobe) + '–' + hora(d.util.desce) + ' · ' + duracao(d.util.desce - d.util.sobe) : 'o sol não passa de 15° neste dia'],
      ['Hora dourada (sol baixo, até 6°)', d.nascer && d.dourada.sobe ? hora(d.nascer) + '–' + hora(d.dourada.sobe) + ' e ' + hora(d.dourada.desce) + '–' + hora(d.por) : '—'],
      ['Crepúsculo civil', (d.civil.sobe ? hora(d.civil.sobe) : '—') + ' e ' + (d.civil.desce ? hora(d.civil.desce) : '—')],
      ['Crepúsculo náutico', (d.nautico.sobe ? hora(d.nautico.sobe) : '—') + ' e ' + (d.nautico.desce ? hora(d.nautico.desce) : '—')],
      ['Crepúsculo astronômico', (d.astro.sobe ? hora(d.astro.sobe) : '—') + ' e ' + (d.astro.desce ? hora(d.astro.desce) : '—')]
    ];
    if (S.temHorizonte(H) && d.nascer) {
      const j = S.janelasDeSombra(H, t, lat, lon, tz);
      linhas.splice(4, 0, ['Sol direto (com obstáculos)', duracao(j.solDireto) + (j.janelas.length ? ' · sombra ' + j.janelas.map(w => hora(w.ini) + '–' + hora(w.fim)).join(', ') : '')]);
    }
    $('tabDia').innerHTML = linhas.map(([a, b]) => '<dt>' + esc(a) + '</dt><dd>' + esc(b) + '</dd>').join('');

    const ano = pp.year, e = A.estacoes(ano);
    const sul = lat < 0;
    const linhaEst = (nome, te) => { const dd = A.diaSolar(te, lat, lon, tz); return [nome, data(te) + ' ' + hora(te) + ' · dia de ' + duracao(dd.duracao) + ' · sol ao meio-dia a ' + graus(dd.elMeioDia, 0)]; };
    $('anoEst').textContent = ano;
    const est4 = sul ? [['Inverno (solstício)', e.junho], ['Verão (solstício)', e.dezembro], ['Outono (equinócio)', e.marco], ['Primavera (equinócio)', e.setembro]]
      : [['Verão (solstício)', e.junho], ['Inverno (solstício)', e.dezembro], ['Primavera (equinócio)', e.marco], ['Outono (equinócio)', e.setembro]];
    $('tabEst').innerHTML = est4.map(([n, te]) => linhaEst(n, te)).map(([a, b]) => '<dt>' + esc(a) + '</dt><dd>' + esc(b) + '</dd>').join('');

    grafico();
    lua();
    mundo();
  }

  /* ---------- Lua (SunCalc, BSD-2) ---------- */
  function lua() {
    if (!window.SunCalc) return;
    const t = G.instante(), { lat, lon, tz } = G.est, d = new Date(t);
    const il = SunCalc.getMoonIllumination(d), pos = SunCalc.getMoonPosition(d, lat, lon);
    const pp = A.partes(t, tz), meio = new Date(A.localParaUTC(pp.year, pp.month, pp.day, 12, 0, tz));
    const tm = SunCalc.getMoonTimes(meio, lat, lon);
    const f = il.phase;
    const nome = f < 0.03 || f > 0.97 ? 'Lua nova' : f < 0.22 ? 'Crescente' : f < 0.28 ? 'Quarto crescente' : f < 0.47 ? 'Crescente gibosa' : f < 0.53 ? 'Lua cheia' : f < 0.72 ? 'Minguante gibosa' : f < 0.78 ? 'Quarto minguante' : 'Minguante';
    const az = A.mod(pos.azimuth / A.RAD + 180, 360), el = pos.altitude / A.RAD;
    $('tabLua').innerHTML = [['Fase', nome + ' · ' + num(il.fraction * 100, 0) + '% iluminada'],
      ['Posição', el > 0 ? 'azimute ' + graus(az, 0) + ' ' + A.pontosCardeais(az) + ' · ' + graus(el, 0) + ' de altura' : 'abaixo do horizonte'],
      ['Nasce', tm.rise ? hora(+tm.rise) : '—'], ['Se põe', tm.set ? hora(+tm.set) : '—']]
      .map(([a, b]) => '<dt>' + esc(a) + '</dt><dd>' + esc(b) + '</dd>').join('');
    // desenho da fase (hemisfério sul: o lado iluminado aparece invertido)
    const c = $('luaDesenho'), g = c.getContext('2d'), r = 40, cx = 48, cy = 48;
    g.clearRect(0, 0, 96, 96);
    g.fillStyle = '#1f2f45'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
    const img = g.getImageData(0, 0, 96, 96), cf = Math.cos(f * 2 * Math.PI);
    for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) {
      const ny = (y + 0.5 - cy) / r; let nx = (x + 0.5 - cx) / r;
      if (nx * nx + ny * ny > 1) continue;
      if (lat < 0) nx = -nx; // no hemisfério sul a Lua aparece espelhada
      const w = Math.sqrt(1 - ny * ny);
      const acesa = f <= 0.5 ? nx > w * cf : nx < -w * cf;
      if (acesa) { const k = (y * 96 + x) * 4; img.data[k] = 244; img.data[k + 1] = 241; img.data[k + 2] = 222; img.data[k + 3] = 255; }
    }
    g.putImageData(img, 0, 0);
  }

  // chips de data
  $('chipsData').onclick = (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    const k = b.dataset.d;
    if (k === 'escolher') { abrirFolha(); return; }
    if (k === 'agora') { G.est.agora = true; G.est.t = Date.now(); G.mudou('tempo'); return; }
    const pp = A.partes(G.instante(), G.est.tz);
    const e = A.estacoes(pp.year);
    const alvo = { inverno: G.est.lat < 0 ? e.junho : e.dezembro, verao: G.est.lat < 0 ? e.dezembro : e.junho, marco: e.marco }[k];
    const q = A.partes(alvo, G.est.tz);
    G.setInstante(A.localParaUTC(q.year, q.month, q.day, pp.hour, pp.minute, G.est.tz));
    G.diaChip = k;
  };
  function marcarChip() {
    let k = G.est.agora ? 'agora' : null;
    if (!k) {
      const q = A.partes(G.est.t, G.est.tz), e = A.estacoes(q.year), dd = (te) => { const r = A.partes(te, G.est.tz); return r.month === q.month && r.day === q.day; };
      if (dd(e.junho)) k = G.est.lat < 0 ? 'inverno' : 'verao';
      else if (dd(e.dezembro)) k = G.est.lat < 0 ? 'verao' : 'inverno';
      else if (dd(e.marco)) k = 'marco'; else k = 'escolher';
    }
    document.querySelectorAll('#chipsData button').forEach(b => b.classList.toggle('sel', b.dataset.d === k));
  }
  $('sliderHora').oninput = (ev) => {
    const m = +ev.target.value, pp = A.partes(G.instante(), G.est.tz);
    G.est.agora = false; G.est.t = A.localParaUTC(pp.year, pp.month, pp.day, Math.floor(m / 60), m % 60, G.est.tz);
    G.mudou('tempo');
  };

  /* ---------- Gráficos (SVG simples) ---------- */
  let tipoGraf = 'dia';
  $('abasGraf').onclick = (ev) => { const b = ev.target.closest('button'); if (!b) return; tipoGraf = b.dataset.g; document.querySelectorAll('#abasGraf button').forEach(x => x.classList.toggle('sel', x === b)); grafico(); };
  function grafico() {
    const svg = $('grafico'); const W = Math.max(280, svg.clientWidth || 340), Hh = 220;
    const m = { e: 40, d: 12, t: 12, b: 28 };
    const { lat, lon, tz } = G.est, t = G.instante();
    let series = [], xMin, xMax, yMin, yMax, xTicks = [], yRot = '', marcador = null, area = null;
    if (tipoGraf === 'dia') {
      const t0 = A.inicioDoDia(t, tz);
      const pts = [], obs = [], H = G.horizonte(), temH = S.temHorizonte(H);
      for (let i = 0; i <= 288; i++) { const x = t0 + i * 300000, p = A.posicao(x, lat, lon); pts.push([i / 12, p.el]); if (temH) obs.push([i / 12, p.el > 0 ? Math.min(p.el, S.alturaEm(H, p.az)) : 0]); }
      series.push({ pts, cor: '#f08c00', larg: 2.5 });
      if (temH) area = obs;
      xMin = 0; xMax = 24; yMin = -90; yMax = 90; xTicks = [0, 3, 6, 9, 12, 15, 18, 21, 24].map(v => [v, v + 'h']); yRot = '°';
      const pp = A.partes(t, tz); marcador = [pp.hour + pp.minute / 60, A.posicao(t, lat, lon).el];
    } else {
      const ano = A.partes(t, tz).year, pts = [], pts2 = [];
      for (let d = 0; d < 366; d += 3) {
        const x = Date.UTC(ano, 0, 1 + d, 15);
        const dd = A.diaSolar(x, lat, lon, tz);
        pts.push([d, dd.elMeioDia]); pts2.push([d, dd.duracao / 3600000]);
      }
      if (tipoGraf === 'ano') { series.push({ pts, cor: '#f08c00', larg: 2.5 }); yMin = 0; yMax = 90; yRot = '°'; }
      else { series.push({ pts: pts2, cor: '#1c6dd0', larg: 2.5 }); yMin = Math.floor(Math.min(...pts2.map(p => p[1])) - 1); yMax = Math.ceil(Math.max(...pts2.map(p => p[1])) + 1); yRot = 'h'; }
      xMin = 0; xMax = 365; xTicks = MESES.map((n, i) => [Date.UTC(ano, i, 15) / 864e5 - Date.UTC(ano, 0, 1) / 864e5, n]);
      const doy = (t - Date.UTC(ano, 0, 1)) / 864e5;
      const dd = A.diaSolar(t, lat, lon, tz);
      marcador = [doy, tipoGraf === 'ano' ? dd.elMeioDia : dd.duracao / 3600000];
    }
    const X = v => m.e + (v - xMin) / (xMax - xMin) * (W - m.e - m.d);
    const Y = v => m.t + (yMax - v) / (yMax - yMin) * (Hh - m.t - m.b);
    let h = '';
    const passoY = tipoGraf === 'duracao' ? 1 : (tipoGraf === 'dia' ? 30 : 15);
    for (let v = Math.ceil(yMin / passoY) * passoY; v <= yMax; v += passoY) h += `<line x1="${m.e}" x2="${W - m.d}" y1="${Y(v)}" y2="${Y(v)}" class="gl${v === 0 ? ' zero' : ''}"/><text x="${m.e - 5}" y="${Y(v) + 4}" text-anchor="end" class="gt">${v}${yRot}</text>`;
    for (const [v, r] of xTicks) h += `<line x1="${X(v)}" x2="${X(v)}" y1="${m.t}" y2="${Hh - m.b}" class="gl v"/><text x="${X(v)}" y="${Hh - 9}" text-anchor="middle" class="gt">${r}</text>`;
    if (tipoGraf === 'dia') h += `<rect x="${m.e}" y="${Y(0)}" width="${W - m.e - m.d}" height="${Hh - m.b - Y(0)}" class="noite"/>`;
    if (area) h += `<path d="M${area.map(p => X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('L')}L${X(24)} ${Y(0)}L${X(0)} ${Y(0)}Z" class="obsarea"/>`;
    for (const s of series) h += `<path d="M${s.pts.map(p => X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('L')}" fill="none" stroke="${s.cor}" stroke-width="${s.larg}" stroke-linejoin="round"/>`;
    if (marcador) h += `<circle cx="${X(marcador[0])}" cy="${Y(marcador[1])}" r="6" fill="#ffc21a" stroke="#7a4b00" stroke-width="1.5"/>`;
    svg.setAttribute('viewBox', `0 0 ${W} ${Hh}`); svg.setAttribute('height', Hh);
    svg.innerHTML = h;
  }

  /* ---------- Mapa-múndi dia/noite ---------- */
  function mundo() {
    const c = $('mundo'); const W = c.clientWidth || 340, Hh = Math.round(W / 2);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = W * dpr; c.height = Hh * dpr; c.style.height = Hh + 'px';
    const ctx = c.getContext('2d'); ctx.scale(dpr, dpr);
    const t = G.instante(), s = A.solar(t), d = new Date(t);
    const utcH = d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600;
    const lonSol = A.mod(-15 * (utcH - 12) - s.eot / 4 + 180, 360) - 180, latSol = s.decl;
    const w = 360, hh = 180, img = ctx.createImageData(w, hh);
    const sd = Math.sin(latSol * A.RAD), cd = Math.cos(latSol * A.RAD);
    for (let y = 0; y < hh; y++) {
      const la = 90 - (y + 0.5), sl = Math.sin(la * A.RAD), cl = Math.cos(la * A.RAD);
      for (let x = 0; x < w; x++) {
        const lo = -180 + (x + 0.5);
        const el = Math.asin(sl * sd + cl * cd * Math.cos((lo - lonSol) * A.RAD)) / A.RAD;
        let cor = el > 0 ? [255, 249, 230] : el > -6 ? [165, 205, 245] : el > -12 ? [95, 150, 215] : el > -18 ? [55, 95, 160] : [25, 45, 80];
        const k = (y * w + x) * 4; img.data[k] = cor[0]; img.data[k + 1] = cor[1]; img.data[k + 2] = cor[2]; img.data[k + 3] = 255;
      }
    }
    const tmp = document.createElement('canvas'); tmp.width = w; tmp.height = hh; tmp.getContext('2d').putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.drawImage(tmp, 0, 0, W, Hh);
    const px = (lo, la) => [(lo + 180) / 360 * W, (90 - la) / 180 * Hh];
    ctx.fillStyle = 'rgba(70,90,60,.35)'; ctx.strokeStyle = 'rgba(40,55,35,.7)'; ctx.lineWidth = 0.6;
    for (const pol of (window.TERRA || [])) {
      ctx.beginPath();
      for (let i = 0; i < pol.length; i += 2) { const [x, y] = px(pol[i], pol[i + 1]); (i && Math.abs(pol[i] - pol[i - 2]) < 180) ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    const [sx, sy] = px(lonSol, latSol);
    ctx.fillStyle = '#ffc21a'; ctx.strokeStyle = '#7a4b00'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(sx, sy, 7, 0, 7); ctx.fill(); ctx.stroke();
    const [mx, my] = px(G.est.lon, G.est.lat);
    ctx.fillStyle = '#c92a2a'; ctx.beginPath(); ctx.arc(mx, my, 4, 0, 7); ctx.fill();
  }

  /* ---------- Folha local e data ---------- */
  function preencherFusos() {
    const sel = $('fFuso'); let lista = [];
    try { lista = Intl.supportedValuesOf('timeZone'); } catch (e) { lista = ['America/Sao_Paulo', 'America/Manaus', 'America/Noronha', 'America/Rio_Branco', 'UTC']; }
    if (!lista.includes(G.est.tz)) lista.unshift(G.est.tz);
    const nomes = { 'America/Sao_Paulo': 'Horário de Brasília', 'America/Manaus': 'Amazonas', 'America/Noronha': 'Fernando de Noronha', 'America/Rio_Branco': 'Acre' };
    sel.innerHTML = lista.map(z => `<option value="${esc(z)}">${esc(nomes[z] ? nomes[z] + ' (' + z + ')' : z)}</option>`).join('');
    sel.value = G.est.tz;
  }
  function abrirFolha() {
    const t = G.instante(), p = A.partes(t, G.est.tz);
    $('fLocalTxt').textContent = (G.est.nome ? G.est.nome + ' · ' : '') + num(G.est.lat, 5) + ', ' + num(G.est.lon, 5);
    $('fLat').value = String(G.est.lat).replace('.', ','); $('fLon').value = String(G.est.lon).replace('.', ',');
    $('fData').value = p.year + '-' + String(p.month).padStart(2, '0') + '-' + String(p.day).padStart(2, '0');
    $('fHora').value = String(p.hour).padStart(2, '0') + ':' + String(p.minute).padStart(2, '0');
    preencherFusos(); listarLocais();
    $('folha').hidden = false; G.armarVoltar();
  }
  G.abrirFolha = abrirFolha;
  $('chipLocal').onclick = abrirFolha;
  $('folhaFechar').onclick = () => { $('folha').hidden = true; };
  $('folha').onclick = (ev) => { if (ev.target.id === 'folha') $('folha').hidden = true; };
  $('dialogo').onclick = (ev) => { if (ev.target.id === 'dialogo') $('dlgFechar').click(); };
  function mudarDataHora() {
    const d = $('fData').value, h = $('fHora').value || '12:00';
    if (!d) return;
    const [y, mo, da] = d.split('-').map(Number), [hh, mi] = h.split(':').map(Number);
    G.setInstante(A.localParaUTC(y, mo, da, hh, mi, G.est.tz));
  }
  $('fData').onchange = mudarDataHora; $('fHora').onchange = mudarDataHora;
  $('fAgora').onclick = () => { G.est.agora = true; G.est.t = Date.now(); G.mudou('tempo'); $('folha').hidden = true; };
  $('fFuso').onchange = (ev) => { G.est.tz = ev.target.value; G.mudou('tempo'); abrirFolha(); };
  $('fAplicarCoord').onclick = () => {
    const la = lerNum($('fLat').value), lo = lerNum($('fLon').value);
    if (la == null || lo == null || Math.abs(la) > 90 || Math.abs(lo) > 180) { G.aviso('Coordenadas inválidas. Exemplo: -27,5822 e -48,5402'); return; }
    G.setLocal(la, lo, 'Coordenadas digitadas'); $('folha').hidden = true;
  };
  $('fMapa').onclick = () => { $('folha').hidden = true; G.irPara('mapa'); window.MapaGiba && window.MapaGiba.ferramenta('mover'); };
  G.pegarGPS = () => new Promise((ok, erro) => {
    if (!navigator.geolocation) { erro(new Error('Este aparelho não tem GPS no navegador.')); return; }
    G.aviso('Procurando o GPS…', 8000);
    navigator.geolocation.getCurrentPosition(
      p => { G.ultimoGPS = { lat: p.coords.latitude, lon: p.coords.longitude }; G.aviso('GPS com precisão de ' + num(p.coords.accuracy, 0) + ' m'); ok(p.coords); },
      e => erro(new Error(e.code === 1 ? 'O GPS foi bloqueado. Libere a localização para o app nas configurações do navegador.' : 'Não consegui pegar o GPS agora. Tente perto de uma janela ou ao ar livre.')),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 10000 });
  });
  $('fGPS').onclick = () => G.pegarGPS().then(c => { G.setLocal(c.latitude, c.longitude, 'GPS'); $('folha').hidden = true; }).catch(e => G.aviso(e.message, 5000));
  function listarLocais() {
    const l = D.ler('locais', []);
    $('fLocais').innerHTML = l.length ? l.map((x, i) => `<li><button type="button" data-i="${i}" class="usar"><b>${esc(x.nome)}</b><small>${num(x.lat, 4)}, ${num(x.lon, 4)}</small></button><button type="button" data-x="${i}" class="tirar" aria-label="Tirar da lista">×</button></li>`).join('') : '<li class="nota">Nenhum local guardado.</li>';
  }
  $('fLocais').onclick = (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    const l = D.ler('locais', []);
    if (b.dataset.i != null) { const x = l[+b.dataset.i]; G.setLocal(x.lat, x.lon, x.nome); $('folha').hidden = true; }
    if (b.dataset.x != null) { l.splice(+b.dataset.x, 1); D.gravar('locais', l); listarLocais(); }
  };
  $('fGuardar').onclick = async () => {
    const nome = await G.dialogo({ titulo: 'Guardar local', html: '<label>Nome do local<input id="dlgNome" value="' + esc(G.est.nome || '') + '"></label>', botoes: [{ txt: 'Cancelar', v: null, sec: true }, { txt: 'Guardar', v: () => $('dlgNome').value.trim() }] });
    if (!nome) return;
    const l = D.ler('locais', []); l.unshift({ nome, lat: G.est.lat, lon: G.est.lon }); D.gravar('locais', l.slice(0, 50));
    G.est.nome = nome; G.mudou('local'); listarLocais();
  };

  /* ---------- Tela Sombras ---------- */
  let estimT = null;
  function telaCarta() {
    const { lat, lon, tz } = G.est, t = G.instante(), H = G.horizonte(), tel = G.telhado();
    $('cartaContexto').textContent = (G.visitaReal ? 'Visita: ' + (G.visita.cliente || 'sem nome') + ' · ' : 'Estudo rápido (sem visita aberta) · ') + num(lat, 4) + ', ' + num(lon, 4);
    const svg = $('carta');
    window.Carta.desenhar(svg, { lat, lon, tz, ano: A.partes(t, tz).year, H, t, largura: Math.min(560, svg.parentElement.clientWidth - 4), telhadoAz: tel.az });
    // telhado
    if (document.activeElement !== $('cIncl')) $('cIncl').value = tel.incl == null ? '' : tel.incl;
    if (document.activeElement !== $('cAz')) $('cAz').value = tel.az == null ? '' : tel.az;
    // janelas de sombra
    const ano = A.partes(t, tz).year, e = A.estacoes(ano), sul = lat < 0;
    const dias = [[sul ? 'Inverno' : 'Verão', e.junho], ['Equinócio', e.marco], [sul ? 'Verão' : 'Inverno', e.dezembro]];
    if (!G.est.agora) dias.push(['Dia escolhido', t]);
    if (!S.temHorizonte(H)) $('janelas').innerHTML = '<p class="nota">Nenhum obstáculo marcado ainda. Marque árvores, prédios e caixas d\'água pela câmera ou no mapa, ou calcule o relevo em volta.</p>';
    else $('janelas').innerHTML = dias.map(([n, te]) => {
      const j = S.janelasDeSombra(H, te, lat, lon, tz);
      const obs = G.visita.obstaculos || [];
      const lis = j.janelas.map(w => '<li>' + hora(w.ini) + ' às ' + hora(w.fim) + ' <small>' + esc(w.fonte === -2 ? 'relevo' : (obs[w.fonte] ? obs[w.fonte].nome : '')) + '</small></li>').join('');
      return `<div class="janela"><b>${esc(n)} · ${data(te, null, true)}</b><span>Sol direto ${duracao(j.solDireto)} de ${duracao(j.dia.duracao)}</span>${lis ? '<ul>' + lis + '</ul>' : '<small>Sem sombra nesse dia.</small>'}</div>`;
    }).join('');
    listarObstaculos();
    // telhado info
    const info = [];
    if (tel.az != null) info.push('Voltado para ' + A.pontosCardeais(tel.az) + ' (' + graus(tel.az, 0) + ').');
    $('telhadoInfo').textContent = info.join(' ');
    // estimativa (um pouco depois, para não travar a digitação)
    clearTimeout(estimT);
    estimT = setTimeout(() => {
      const incl = tel.incl != null ? tel.incl : Math.round(Math.abs(lat) * 0.8);
      const az = tel.az != null ? tel.az : (sul ? 0 : 180);
      const r = S.estimativa(H, lat, lon, incl, az, ano);
      G.ultimaEstimativa = r;
      $('perdaAno').textContent = num(r.perdaAnual, 1) + '%';
      let pior = 0; r.perdaMes.forEach((v, i) => { if (v > r.perdaMes[pior]) pior = i; });
      if (r.perdaMes[pior] < 0.5) { $('perdaPior').textContent = '—'; $('perdaPiorMes').textContent = 'sem perda'; } else { $('perdaPior').textContent = num(r.perdaMes[pior], 0) + '%'; $('perdaPiorMes').textContent = MESES[pior]; }
      $('aprov').textContent = num(r.aproveitamento, 0) + '%';
      const mx = Math.max(10, ...r.perdaMes);
      $('barrasMes').innerHTML = r.perdaMes.map((v, i) => `<div class="barra"><span style="height:${(v / mx * 100).toFixed(0)}%" title="${num(v, 1)}%"></span><small>${MESES[i][0].toUpperCase()}</small></div>`).join('');
      const falta = [];
      if (tel.incl == null) falta.push('inclinação');
      if (tel.az == null) falta.push('direção');
      $('telhadoInfo').textContent = info.join(' ') + ' Aqui o melhor é voltado para o ' + (sul ? 'norte' : 'sul') + ' com cerca de ' + r.inclIdeal + '° de inclinação.' + (falta.length ? ' Sem ' + falta.join(' e ') + ' do telhado, a conta usa ' + graus(incl, 0) + ' para o ' + (sul ? 'norte' : 'sul') + '.' : '');
      pvgis(incl, az, r);
    }, 60);
  }
  function pvgis(incl, az, est) {
    // potência: a informada na ficha, ou a do orçamento rápido, ou 1 kWp
    let kwp = G.visita.kwp || null;
    if (!kwp && window.Orcamento) {
      try { const d = window.Orcamento.dimensionar(G.visita, est); const pl = (G.visita.placa && G.visita.placa.w) || d.placaW; kwp = G.visita.placasOrc ? G.visita.placasOrc * pl / 1000 : (d.kwpProposto || null); } catch (e) { kwp = null; }
    }
    kwp = kwp ? Math.round(kwp * 100) / 100 : 1;
    const H = G.horizonte(), hz = S.horizontePVGIS(H).join(','), asp = S.aspectoPVGIS(az);
    const { lat, lon } = G.est;
    $('tabPVGIS').innerHTML = [
      ['Latitude', lat.toFixed(4)], ['Longitude', lon.toFixed(4)], ['Inclinação (slope)', Math.round(incl) + '°'],
      ['Azimute (PVGIS: 0 = sul, -90 = leste, 90 = oeste)', asp + '°'], ['Potência', num(kwp, 2) + ' kWp'], ['Perdas do sistema', '14%'],
      ['Horizonte (36 valores a partir do norte)', S.temHorizonte(H) ? hz : 'sem obstáculos marcados']
    ].map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('');
    const url = 'https://re.jrc.ec.europa.eu/api/v5_3/PVcalc?lat=' + lat.toFixed(4) + '&lon=' + lon.toFixed(4) + '&peakpower=' + kwp + '&loss=14&angle=' + Math.round(incl) + '&aspect=' + asp + (S.temHorizonte(H) ? '&userhorizon=' + hz : '') + '&outputformat=basic';
    $('lnkPVGISTexto').href = url;
    G.textoPVGIS = `Latitude: ${lat.toFixed(4)}\nLongitude: ${lon.toFixed(4)}\nInclinação: ${Math.round(incl)}°\nAzimute (PVGIS): ${asp}°\nPotência: ${kwp} kWp\nPerdas: 14%\nHorizonte (do norte, sentido horário, de 10 em 10 graus): ${S.temHorizonte(H) ? hz : 'nenhum'}`;
  }
  $('btnCopiarPVGIS').onclick = () => {
    const txt = G.textoPVGIS || '';
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => G.aviso('Dados copiados. Cole no PVGIS.'))
      .catch(() => G.dialogo({ titulo: 'Dados para o PVGIS', html: '<textarea rows="8" readonly>' + esc(txt) + '</textarea>' }));
  };
  const setTelhado = (campo, v) => { G.visita.telhado = G.visita.telhado || {}; G.visita.telhado[campo] = v; G.salvarVisita(); G.mudou('telhado'); };
  $('cIncl').onchange = (ev) => setTelhado('incl', lerNum(ev.target.value));
  $('cAz').onchange = (ev) => { const v = lerNum(ev.target.value); setTelhado('az', v == null ? null : A.mod(v, 360)); };
  G.setTelhado = setTelhado;

  function listarObstaculos() {
    const obs = G.visita.obstaculos || [];
    const tipo = { camera: 'câmera', mapa: 'mapa', manual: 'digitado' };
    let h = obs.map((o, i) => {
      const azs = o.pontos.map(p => p[0]), els = o.pontos.map(p => p[1]);
      const de = azs[0], ate = azs[azs.length - 1];
      return `<li class="${o.oculto ? 'oculto' : ''}"><div><b>${esc(o.nome)}</b><small>${tipo[o.tipo] || ''} · ${A.pontosCardeais(de)}${azs.length > 1 ? ' a ' + A.pontosCardeais(ate) : ''} (${graus(de, 0)}${azs.length > 1 ? '–' + graus(ate, 0) : ''}) · até ${graus(Math.max(...els), 0)} de altura${o.info ? ' · ' + esc(o.info) : ''}</small></div>
        <button type="button" data-a="ren" data-i="${i}">Nome</button><button type="button" data-a="ocu" data-i="${i}">${o.oculto ? 'Mostrar' : 'Ocultar'}</button><button type="button" data-a="apa" data-i="${i}" class="perigo">Apagar</button></li>`;
    }).join('');
    const tr = G.visita.terreno;
    if (tr) h += `<li class="${G.visita.usarTerreno === false ? 'oculto' : ''}"><div><b>Relevo em volta</b><small>morros até ${graus(Math.max(...tr.valores), 1)} · calculado em ${esc(tr.quando || '')}</small></div></li>`;
    $('listaObst').innerHTML = h || '<li class="nota">Nenhum obstáculo.</li>';
    $('usarTerreno').checked = G.visita.usarTerreno !== false;
    $('relevoInfo').textContent = tr ? 'Relevo calculado para ' + num(tr.lat, 4) + ', ' + num(tr.lon, 4) + '.' : '';
  }
  $('listaObst').onclick = async (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    const i = +b.dataset.i, obs = G.visita.obstaculos, o = obs[i];
    if (b.dataset.a === 'ren') {
      const n = await G.dialogo({ titulo: 'Nome do obstáculo', html: '<label>Nome<input id="dlgNome" value="' + esc(o.nome) + '"></label>', botoes: [{ txt: 'Cancelar', v: null, sec: true }, { txt: 'Salvar', v: () => $('dlgNome').value.trim() }] });
      if (n) o.nome = n;
    } else if (b.dataset.a === 'ocu') o.oculto = !o.oculto;
    else if (b.dataset.a === 'apa') { if (!(await G.confirmar('Apagar obstáculo', 'Apagar "' + o.nome + '"?', 'Apagar'))) return; obs.splice(i, 1); }
    G.salvarVisita(); G.mudou('obstaculos');
  };
  $('usarTerreno').onchange = (ev) => { G.visita.usarTerreno = ev.target.checked; G.salvarVisita(); G.mudou('obstaculos'); };
  G.addObstaculo = (o) => { o.id = o.id || D.novoId(); G.visita.obstaculos = G.visita.obstaculos || []; G.visita.obstaculos.push(o); G.salvarVisita(); G.mudou('obstaculos'); };
  $('obsCamera').onclick = () => { G.irPara('camera'); };
  $('obsMapa').onclick = () => { G.irPara('mapa'); window.MapaGiba && window.MapaGiba.ferramenta('obstaculo'); };
  $('obsManual').onclick = async () => {
    const r = await G.dialogo({
      titulo: 'Digitar obstáculo',
      html: `<label>Nome<input id="dNome" placeholder="Ex.: prédio do vizinho"></label>
      <div class="grade2"><label>Da direção (graus)<input id="dDe" inputmode="decimal" placeholder="Ex.: 60"></label><label>Até a direção (graus)<input id="dAte" inputmode="decimal" placeholder="Ex.: 95"></label></div>
      <p class="nota">Direção a partir do norte, no sentido do relógio: norte 0, leste 90, sul 180, oeste 270.</p>
      <label>Altura vista do telhado (graus)<input id="dEl" inputmode="decimal" placeholder="Ex.: 25"></label>
      <p class="nota">Ou, se souber a altura e a distância, preencha estes e deixe o campo de cima vazio:</p>
      <div class="grade2"><label>Altura do obstáculo (m)<input id="dAlt" inputmode="decimal"></label><label>Distância até ele (m)<input id="dDist" inputmode="decimal"></label></div>`,
      botoes: [{ txt: 'Cancelar', v: null, sec: true }, {
        txt: 'Adicionar', v: () => ({ nome: $('dNome').value.trim() || 'Obstáculo', de: lerNum($('dDe').value), ate: lerNum($('dAte').value), el: lerNum($('dEl').value), alt: lerNum($('dAlt').value), dist: lerNum($('dDist').value) })
      }]
    });
    if (!r) return;
    let el = r.el, info = '';
    if (el == null && r.alt != null && r.dist) {
      const hTel = (G.visita.telhado && G.visita.telhado.altura) || 0;
      el = Math.atan2(r.alt - hTel, r.dist) / A.RAD; info = num(r.alt, 1) + ' m de altura a ' + num(r.dist, 0) + ' m';
    }
    if (r.de == null || el == null) { G.aviso('Faltou a direção ou a altura.'); return; }
    const ate = r.ate == null ? r.de : r.ate;
    G.addObstaculo({ nome: r.nome, tipo: 'manual', pontos: [[A.mod(r.de, 360), el], [A.mod(ate, 360), el]], info });
  };

  // Relevo em volta (Open-Meteo, modelo Copernicus de 90 m)
  $('btnRelevo').onclick = async () => {
    const { lat, lon } = G.est, b = $('btnRelevo');
    const N = 48, dist = [150, 300, 500, 750, 1000, 1500, 2000, 3000, 4000, 5500, 7500, 10000, 14000, 20000];
    const pts = [[lat, lon]];
    for (let i = 0; i < N; i++) for (const d of dist) pts.push(A.destino(lat, lon, i * 360 / N, d));
    b.disabled = true; b.textContent = 'Calculando…';
    try {
      const alts = [];
      for (let k = 0; k < pts.length; k += 100) {
        const lote = pts.slice(k, k + 100);
        const url = 'https://api.open-meteo.com/v1/elevation?latitude=' + lote.map(p => p[0].toFixed(5)).join(',') + '&longitude=' + lote.map(p => p[1].toFixed(5)).join(',');
        const r = await fetch(url); if (!r.ok) throw new Error('relevo ' + r.status);
        const j = await r.json(); alts.push(...j.elevation);
        b.textContent = 'Calculando… ' + Math.round(alts.length / pts.length * 100) + '%';
      }
      const h0 = alts[0] + ((G.visita.telhado && G.visita.telhado.altura) || 3);
      const Re = 6371000 / (1 - 0.13), vals = [];
      for (let i = 0; i < N; i++) {
        let mx = 0;
        dist.forEach((d, j) => { const hz = alts[1 + i * dist.length + j]; const ang = Math.atan2(hz - h0 - d * d / (2 * Re), d) / A.RAD; if (ang > mx) mx = ang; });
        vals.push(+mx.toFixed(2));
      }
      G.visita.terreno = { valores: vals, lat, lon, altitude: alts[0], quando: data(Date.now()), fonte: 'Open-Meteo (Copernicus DEM 90 m)' };
      G.visita.usarTerreno = true; G.salvarVisita(); G.mudou('obstaculos');
      G.aviso('Relevo calculado. Maior morro: ' + graus(Math.max(...vals), 1) + ' acima do horizonte.');
    } catch (e) { G.aviso('Não consegui calcular o relevo agora. Precisa de internet.', 5000); console.error(e); }
    b.disabled = false; b.textContent = 'Calcular relevo';
  };

  /* ---------- Atualização ---------- */
  function atualizar(motivo) {
    atualizarTopo(); marcarChip();
    if (G.tela === 'sol') telaSol();
    if (G.tela === 'carta') telaCarta();
  }
  G.aoMudar(atualizar);
  G.telaSol = telaSol; G.telaCarta = telaCarta;
  setInterval(() => { if (G.est.agora && !document.hidden) { atualizarTopo(); if (G.tela === 'sol') telaSol(); } }, 30000);
  window.addEventListener('resize', () => { if (G.tela === 'sol') { grafico(); mundo(); } if (G.tela === 'carta') telaCarta(); });
  $('versaoApp').textContent = VERSAO;
  // Novidades: depois de uma atualização, mostra uma vez o que mudou desde a última versão vista
  (function novidades() {
    // quem já usava o app antes desta função (tem estado salvo) vê as novidades mais recentes uma vez
    const vista = D.ler('versaoVista', null) || (salvo ? '0.0.0' : null);
    D.gravar('versaoVista', VERSAO);
    if (!vista || vista === VERSAO) return; // primeira vez no aparelho, ou nada novo
    const n = (t) => t.split('.').map(Number), maior = (a, b) => { const x = n(a), y = n(b); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
    fetch('CHANGELOG.md').then(r => r.ok ? r.text() : '').then(txt => {
      const itens = [], blocos = [];
      for (const bloco of txt.split(/^## /m).slice(1)) {
        const ver = bloco.split(/\s/)[0];
        if (!/^\d+\.\d+\.\d+$/.test(ver) || !maior(ver, vista)) continue;
        const b = bloco.split('\n').filter(l => l.startsWith('- ')).map(l => l.slice(2));
        blocos.push(b); itens.push(...b);
      }
      if (!itens.length) return;
      // as grandes novidades (marcadas em negrito no histórico) vêm primeiro; o resto fica em "ver as outras"
      // (as grandes na ordem em que chegaram, da mais antiga para a mais nova, como uma história)
      const grandes = blocos.slice().reverse().flatMap(b => b.filter(i => /\*\*/.test(i))), outras = itens.filter(i => !/\*\*/.test(i));
      const li = (i) => '<li>' + esc(i).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>') + '</li>';
      let html;
      if (itens.length <= 10) html = '<ul class="novidades">' + grandes.concat(outras).map(li).join('') + '</ul>';
      else {
        // muitas versões de uma vez: só o nome de cada novidade grande, e o resto (com os detalhes) recolhido
        const nome = (i) => { const m = i.match(/\*\*([^*]+)\*\*/), t = m ? m[1] : i; return t.charAt(0).toUpperCase() + t.slice(1); };
        html = '<p class="nota">' + itens.length + ' melhorias desde a sua última atualização. As principais:</p>' + (grandes.length > 12
            // muitas: em linha corrida, separadas por ponto, para caber numa tela
            ? '<p class="novidades-curtas">' + grandes.map(i => '<b>' + esc(nome(i)) + '</b>').join(' · ') + '</p>'
            : '<ul class="novidades">' + grandes.map(i => '<li><b>' + esc(nome(i)) + '</b></li>').join('') + '</ul>') +
          '<details><summary>Ver tudo com os detalhes</summary><ul class="novidades">' + grandes.concat(outras).map(li).join('') + '</ul></details>' +
          '<p class="nota">O passo a passo do app está em Clientes, "Como usar, do começo ao fim".</p>';
      }
      G.dialogo({ titulo: 'Novidades da versão ' + VERSAO, html, botoes: [{ txt: 'Entendi', v: true }] });
    }).catch(() => { });
  })();

  // Volta à visita que estava aberta
  const ativa = D.ler('ativa', null);
  const iniciar = () => {
    atualizarFaixa();
    // atalhos do ícone do app (segurar o ícone no Android): #salvar abre o "Salvar local do cliente"
    const pedido = (location.hash || '#sol').slice(1), TELAS = ['sol', 'camera', 'mapa', 'carta', 'visitas'];
    if (pedido === 'salvar') { history.replaceState(null, '', '#sol'); mostrar('sol'); atualizar('inicio'); setTimeout(() => { const b = $('btnSalvarLocal'); if (b) b.click(); }, 300); return; }
    mostrar(TELAS.includes(pedido) ? pedido : 'sol');
    atualizar('inicio');
  };
  if (ativa) D.Visitas.pegar(ativa).then(v => { if (v) { G.visita = v; G.visitaReal = true; } iniciar(); }).catch(iniciar);
  else setTimeout(iniciar, 0);

  /* ---------- App instalável e versão nova ---------- */
  // Quanto de mapa está guardado para usar sem internet (só os quadros já vistos)
  async function mostrarMapasGuardados() {
    const e = $('mapasGuardados'); if (!e || !window.caches) return;
    try {
      const n = (await (await caches.open('gibasol-mapas')).keys()).length;
      e.innerHTML = n ? 'Mapa sem internet: ' + n + ' pedaços de mapa já vistos estão guardados no celular. <button type="button" class="btn sec" id="btnLimparMapas">Apagar mapas guardados</button>' : 'Os pedaços de mapa que você abrir ficam guardados para ver sem internet.';
      const bt = $('btnLimparMapas');
      if (bt) bt.onclick = async () => { await caches.delete('gibasol-mapas'); G.aviso('Mapas guardados apagados. Visitas e clientes continuam.'); mostrarMapasGuardados(); };
    } catch (err) { /* sem acesso ao cache */ }
  }
  G.mostrarMapasGuardados = () => { mostrarMapasGuardados(); mostrarErros(); };
  // Registro de erros (só no celular): dá para copiar e mandar quando algo não funcionar
  function mostrarErros() {
    const e = $('errosApp'); if (!e || !window.Erros) return;
    const l = window.Erros.lista();
    if (!l.length) { e.textContent = ''; return; }
    e.innerHTML = 'O app anotou ' + l.length + ' erro(s) neste celular. <button type="button" class="btn sec" id="btnCopiarErros">Copiar registro de erros</button> <button type="button" class="btn sec" id="btnLimparErros">Limpar</button>';
    $('btnCopiarErros').onclick = async () => {
      const txt = 'Giba Sol ' + VERSAO + ' · ' + navigator.userAgent + '\n' + l.map(x => x.t + ' ' + x.msg + ' (' + x.onde + ')').join('\n');
      try { await navigator.clipboard.writeText(txt); G.aviso('Registro copiado. Pode colar na conversa comigo.'); }
      catch (err) { G.dialogo({ titulo: 'Registro de erros', html: '<textarea rows="10" readonly>' + esc(txt) + '</textarea>' }); }
    };
    $('btnLimparErros').onclick = () => { window.Erros.limpar(); mostrarErros(); };
  }
  setTimeout(() => G.mostrarMapasGuardados(), 2000);
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').then(reg => {
      const avisar = (w) => { $('avisoVersao').hidden = false; $('btnAtualizar').onclick = () => w.postMessage('pular'); };
      if (reg.waiting && navigator.serviceWorker.controller) avisar(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) avisar(w); });
      });
      setInterval(() => reg.update().catch(() => { }), 3600000);
      // ao voltar para o app (ele fica aberto por dias no celular), procura versão nova, no máximo a cada 10 minutos
      let ultimaBusca = Date.now();
      document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - ultimaBusca > 600000) { ultimaBusca = Date.now(); reg.update().catch(() => { }); } });
    }).catch(() => { });
    let recarregou = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!recarregou) { recarregou = true; location.reload(); } });
  }
})();
