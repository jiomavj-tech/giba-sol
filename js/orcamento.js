/* Giba Sol – contorno do telhado, placas que cabem e dimensionamento rápido para orçamento.
   A arrumação das placas segue a ideia do SuryaCheck (MIT, Swastik Kaushal):
   fileiras alinhadas ao telhado, várias posições de partida testadas, fica a que cabe mais. */
(function () {
  const A = window.Astro, RAD = Math.PI / 180;
  const PADRAO = { placaW: 610, comp: 2.38, larg: 1.13, hsp: 4.3, rendimento: 0.78, recuo: 0.3, folga: 0.02 };
  const DISPONIBILIDADE = { mono: 30, bi: 50, tri: 100 }; // kWh mínimos cobrados (ANEEL, REN 1000/2021)

  // lat/lon -> metros (leste, norte) em volta de uma origem
  function paraMetros(pts, o) {
    const kx = 111320 * Math.cos(o[0] * RAD), ky = 110540;
    return pts.map(p => [(p[1] - o[1]) * kx, (p[0] - o[0]) * ky]);
  }
  function paraLatLon(xy, o) {
    const kx = 111320 * Math.cos(o[0] * RAD), ky = 110540;
    return [o[0] + xy[1] / ky, o[1] + xy[0] / kx];
  }
  function area(poly) { let s = 0; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; }
  function dentro(p, poly) {
    let d = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) d = !d;
    }
    return d;
  }
  function distSeg(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
    let t = l ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l : 0; t = Math.max(0, Math.min(1, t));
    return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
  }
  function distBorda(p, poly) { let m = Infinity; for (let i = 0; i < poly.length; i++) m = Math.min(m, distSeg(p, poly[i], poly[(i + 1) % poly.length])); return m; }
  const girar = (p, ang) => { const c = Math.cos(ang), s = Math.sin(ang); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c]; };

  /* Arruma as placas dentro do contorno.
     contorno: [[lat,lon],...]; tel: {incl, az}; placa: {comp, larg}
     Devolve { areaPlanta, areaReal, placas: [[[lat,lon]x4], ...], n, angulo } */
  // Placa com valores válidos (campos vazios ou zerados voltam ao padrão)
  function placaOk(placa) {
    const pl = { w: PADRAO.placaW, comp: PADRAO.comp, larg: PADRAO.larg };
    for (const k of ['w', 'comp', 'larg']) { const x = placa && placa[k]; if (typeof x === 'number' && x > 0) pl[k] = x; }
    return pl;
  }
  function arrumar(contorno, tel, placa) {
    if (!contorno || contorno.length < 3) return null;
    placa = placaOk(placa);
    const o = contorno[0];
    const xy = paraMetros(contorno, o);
    const areaPlanta = area(xy);
    const incl = tel && tel.incl != null ? tel.incl : 0;
    const areaReal = areaPlanta / Math.cos(Math.min(60, incl) * RAD);
    // ângulo do quadro: eixo y apontando para onde a água do telhado desce (azimute), ou ao longo da maior aresta
    let ang;
    if (tel && tel.az != null) ang = tel.az * RAD; // gira o mundo para a direção da água ficar no +y
    else {
      let melhor = 0; ang = 0;
      xy.forEach((p, i) => { const q = xy[(i + 1) % xy.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > melhor) { melhor = l; ang = -Math.atan2(q[1] - p[1], q[0] - p[0]); } });
    }
    const pr = xy.map(p => girar(p, ang));
    const xs = pr.map(p => p[0]), ys = pr.map(p => p[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const cosI = Math.cos(incl * RAD);
    const tentar = (pw, ph) => {
      const passoX = pw + PADRAO.folga, passoY = ph + PADRAO.folga * cosI;
      let melhor = [];
      for (const fx of [0, 0.25, 0.5, 0.75]) for (const fy of [0, 0.25, 0.5, 0.75]) {
        const cel = [];
        for (let y = minY + PADRAO.recuo + fy * passoY; y + ph <= maxY; y += passoY)
          for (let x = minX + PADRAO.recuo + fx * passoX; x + pw <= maxX; x += passoX) {
            const c = [[x, y], [x + pw, y], [x + pw, y + ph], [x, y + ph]];
            if (c.every(p => dentro(p, pr) && distBorda(p, pr) >= PADRAO.recuo)) cel.push(c);
          }
        if (cel.length > melhor.length) melhor = cel;
      }
      return melhor;
    };
    // retrato: lado comprido descendo a água (projetado na planta); paisagem: deitado
    const retrato = tentar(placa.larg, placa.comp * cosI), paisagem = tentar(placa.comp, placa.larg * cosI);
    const usar = retrato.length >= paisagem.length ? retrato : paisagem;
    const placas = usar.map(c => c.map(p => paraLatLon(girar(p, -ang), o)));
    return { areaPlanta, areaReal, placas, n: placas.length, posicao: usar === retrato ? 'em pé' : 'deitadas' };
  }

  /* Dimensionamento rápido.
     v: visita; est: estimativa de sombra {perdaAnual, aproveitamento} */
  function dimensionar(v, est) {
    // valores da placa: só aceita números positivos; o que faltar ou vier errado usa o padrão
    const pl = placaOk(v.placa);
    const hsp = v.hsp > 0 && v.hsp < 12 ? v.hsp : PADRAO.hsp;
    const lig = v.ligacao || 'bi';
    const minimo = DISPONIBILIDADE[lig] || 50;
    // geração por kWp num plano do telhado (com sombra e orientação; mês a mês com o sol da NASA)
    const plano = (e) => {
      const fator = (1 - ((e && e.perdaAnual) || 0) / 100) * (((e && e.aproveitamento) || 100) / 100);
      const p = { fator, porKwp: hsp * 30 * PADRAO.rendimento * fator };
      const sol = v.solLocal;
      if (sol && Array.isArray(sol.ghi) && sol.ghi.length === 12 && e && e.rb && window.Sombra && window.Sombra.planoMensal) {
        const dias = (window.Clima && window.Clima.DIAS) || [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
        const pm = window.Sombra.planoMensal(e, sol.ghi, sol.dif);
        // Rendimento de cada mês: com a temperatura da NASA, a placa rende menos no calor
        // (0,86 sem calor; −0,35% por grau da célula acima de 25 °C; célula ≈ ar + 26 °C de dia). Dá perto de 0,78 no ano.
        const rend = sol.t2m ? sol.t2m.map(t => 0.86 * (1 - 0.0035 * (t + 26 - 25))) : null;
        p.porKwpMes = pm.map((h, m) => h * dias[m] * (rend ? rend[m] : PADRAO.rendimento));
        if (rend) p.rendimentoMes = rend;
        p.porKwp = p.porKwpMes.reduce((a, b) => a + b, 0) / 12;
        p.planoMes = pm;
        p.hspPlano = pm.reduce((a, h, m) => a + h * dias[m], 0) / 365.25;
        p.hspChao = sol.ghi.reduce((a, h, m) => a + h * dias[m], 0) / 365.25;
        p.fonteSol = sol.fonte || 'NASA POWER';
      }
      return p;
    };
    const p1 = plano(est);
    let porKwp = p1.porKwp; // kWh por mês para cada kWp
    const r = { hsp, minimo, lig, placaW: pl.w, porKwp, fator: p1.fator };
    for (const k of ['porKwpMes', 'rendimentoMes', 'planoMes', 'hspPlano', 'hspChao', 'fonteSol']) if (p1[k] != null) r[k] = p1[k];
    // segunda água do telhado (ex.: metade para leste e metade para oeste)
    const a2 = v.agua2, lat0 = v.lat != null ? v.lat : (window.G && window.G.est ? window.G.est.lat : null), lon0 = v.lon != null ? v.lon : (window.G && window.G.est ? window.G.est.lon : null);
    let p2 = null;
    if (a2 && a2.placas > 0 && a2.incl != null && a2.az != null && lat0 != null && window.Sombra && window.Sombra.estimativa) {
      const est2 = window.Sombra.estimativa(window.Sombra.montarHorizonte(v), lat0, lon0, a2.incl, ((a2.az % 360) + 360) % 360);
      p2 = plano(est2); p2.est = est2; r.agua2 = { placas: Math.round(a2.placas), incl: a2.incl, az: a2.az, porKwp: p2.porKwp, aproveitamento: est2.aproveitamento, perdaAnual: est2.perdaAnual };
      r.agua1 = { porKwp: p1.porKwp };
    }
    // mistura as duas águas pela parte das placas em cada uma
    const misturar = (nTotal) => {
      if (!p2 || !(nTotal > 0)) return;
      const f2 = Math.min(r.agua2.placas, nTotal) / nTotal;
      r.fracaoAgua2 = f2;
      porKwp = p1.porKwp * (1 - f2) + p2.porKwp * f2; r.porKwp = porKwp;
      if (p1.porKwpMes && p2.porKwpMes) r.porKwpMes = p1.porKwpMes.map((x, m) => x * (1 - f2) + p2.porKwpMes[m] * f2);
      if (p1.hspPlano != null && p2.hspPlano != null) r.hspPlano = p1.hspPlano * (1 - f2) + p2.hspPlano * f2;
      if (p1.planoMes && p2.planoMes) r.planoMes = p1.planoMes.map((x, m) => x * (1 - f2) + p2.planoMes[m] * f2);
    };
    // consumo que vai aumentar (ar-condicionado novo, carro elétrico...) entra no dimensionamento
    const extra = v.consumo > 0 && v.consumoExtra > 0 ? v.consumoExtra : 0, cons = v.consumo > 0 ? v.consumo + extra : v.consumo;
    if (extra) r.consumoExtra = extra;
    if (cons != null && cons > 0 && cons <= minimo) r.abaixoDoMinimo = true;
    if (cons != null && cons > minimo) {
      r.compensar = Math.max(0, cons - minimo);
      if (p2) { // duas passadas: a parte de cada água depende do total de placas
        const n0 = v.placasOrc > 0 ? Math.round(v.placasOrc) : Math.ceil(r.compensar / p1.porKwp * 1000 / pl.w);
        misturar(n0); if (!(v.placasOrc > 0)) misturar(Math.ceil(r.compensar / porKwp * 1000 / pl.w));
      }
      r.kwpNecessario = r.compensar / porKwp;
      r.placasNecessarias = Math.ceil(r.kwpNecessario * 1000 / pl.w);
      r.kwpProposto = r.placasNecessarias * pl.w / 1000;
      r.areaNecessaria = r.placasNecessarias * pl.comp * pl.larg * 1.08;
    }
    const cabe = v.telhado && v.telhado.contorno ? arrumar(v.telhado.contorno, v.telhado, pl) : null;
    if (cabe) { r.cabem = cabe.n; r.areaReal = cabe.areaReal; r.posicao = cabe.posicao; }
    else if (v.telhado && v.telhado.area) r.cabem = Math.floor(v.telhado.area / (pl.comp * pl.larg * 1.15));
    if (r.cabem != null) r.kwpMaximo = r.cabem * pl.w / 1000;
    if (p2 && r.fracaoAgua2 == null) misturar(v.placasOrc > 0 ? Math.round(v.placasOrc) : (v.kwp ? Math.round(v.kwp * 1000 / pl.w) : 0));
    if (p2 && v.placasOrc > 0) misturar(Math.round(v.placasOrc));
    else if (p2 && r.placasNecessarias) misturar(r.placasNecessarias); // a geração bate com as placas que vão na proposta
    const kwp = r.kwpProposto || v.kwp || null;
    if (kwp) { r.kwpUsado = kwp; r.geracaoMes = kwp * porKwp; if (r.porKwpMes) r.geracaoMeses = r.porKwpMes.map(x => x * kwp); }
    if (r.placasNecessarias != null && r.cabem != null) r.cabeTudo = r.cabem >= r.placasNecessarias;
    // Inversor sugerido: o menor tamanho comum com as placas até 35% acima dele (sobrecarga usual)
    const kwpInv = (v.placasOrc ? v.placasOrc * pl.w / 1000 : null) || r.kwpProposto || null;
    if (kwpInv) {
      const tam = [2, 3, 3.6, 4, 5, 6, 7.5, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 75];
      r.inversorKw = tam.find(k => kwpInv / k <= 1.35) || null;
      if (r.inversorKw) r.sobrecarga = (kwpInv / r.inversorKw - 1) * 100;
      // microinversor: quantos, pelo número de placas por micro
      if (v.tipoInversor === 'micro' || (!v.tipoInversor && /micro/i.test(v.inversorModelo || ''))) {
        const cfg = dadosProposta(), nPl = Math.round(kwpInv * 1000 / pl.w);
        r.micro = { qtd: Math.ceil(nPl / (cfg.microPlacas || 4)), w: cfg.microW || 2250, porMicro: cfg.microPlacas || 4 };
        r.micro.sobrecarga = (kwpInv * 1000 / (r.micro.qtd * r.micro.w) - 1) * 100;
      }
    }
    // potência que a entrada libera (rede 380/220 V da Celesc): mono 220 V × A; bi 2 fases; tri 3 fases
    if (v.disjuntor > 0) r.limiteRede = v.disjuntor * 220 * ({ mono: 1, bi: 2, tri: 3 }[r.lig] || 1) / 1000;
    return r;
  }

  // Desenho do telhado com as placas (para o PDF e para a ficha)
  function desenharTelhado(v, tam) {
    const t = v.telhado || {}, pl = placaOk(v.placa);
    if (!t.contorno || t.contorno.length < 3) return null;
    const res = arrumar(t.contorno, t, pl);
    const o = t.contorno[0];
    const poly = paraMetros(t.contorno, o), placas = res.placas.map(c => paraMetros(c, o));
    const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const W = tam || 900, H = Math.round(W * 0.66), m = 60;
    const esc = Math.min((W - 2 * m) / (maxX - minX || 1), (H - 2 * m) / (maxY - minY || 1));
    const ox = (W - (maxX - minX) * esc) / 2, oy = (H - (maxY - minY) * esc) / 2;
    const P = p => [ox + (p[0] - minX) * esc, H - (oy + (p[1] - minY) * esc)];
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#e9edf2'; g.strokeStyle = '#0e2a47'; g.lineWidth = 3;
    g.beginPath(); poly.forEach((p, i) => { const q = P(p); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#1c3f66'; g.strokeStyle = '#9fc3ea'; g.lineWidth = 1.2;
    for (const pc of placas) { g.beginPath(); pc.forEach((p, i) => { const q = P(p); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); }); g.closePath(); g.fill(); g.stroke(); }
    // norte
    g.fillStyle = '#0e2a47'; g.beginPath(); g.moveTo(W - 40, 18); g.lineTo(W - 52, 50); g.lineTo(W - 28, 50); g.closePath(); g.fill();
    g.font = 'bold 20px sans-serif'; g.fillText('N', W - 47, 72);
    // escala
    const metros = [1, 2, 5, 10, 20, 50].find(x => x * esc > 80) || 50;
    g.fillRect(20, H - 30, metros * esc, 6); g.font = '16px sans-serif'; g.fillText(metros + ' m', 20, H - 38);
    // direção do telhado
    if (t.az != null) {
      const cx = W / 2, cy = H / 2, d = 60, a = t.az * RAD;
      g.strokeStyle = '#ffc21a'; g.lineWidth = 6; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + d * Math.sin(a), cy - d * Math.cos(a)); g.stroke();
    }
    return { url: c.toDataURL('image/png'), n: res.n, posicao: res.posicao };
  }

  /* ---------- Mão de obra ---------- */
  // Padrões a partir do que o Jio passou: 300 a 400 por placa (cerâmica é a mais cara) e 800 do inversor longe do quadro.
  const PRECOS_PADRAO = {
    porTipo: { 'Cerâmica': 400, 'Fibrocimento': 300, 'Metálico (zinco)': 320, 'Metálico (sanduíche)': 320, 'Laje': 350, 'Solo': 350, 'Outro': 350 },
    altura: [{ ate: 4, add: 0 }, { ate: 7, add: 30 }, { ate: null, add: 50 }],
    inversor: { incluso: 10, valor: 800, alem: 30, porMetro: 0 }
  };
  function precos() {
    const p = window.Dados ? window.Dados.ler('precos', null) : null;
    const b = JSON.parse(JSON.stringify(PRECOS_PADRAO));
    if (!p) return b;
    return { porTipo: Object.assign(b.porTipo, p.porTipo || {}), altura: p.altura && p.altura.length === 3 ? p.altura : b.altura, inversor: Object.assign(b.inversor, p.inversor || {}) };
  }
  function maoDeObra(v, nPlacas) {
    const P = precos(), t = v.telhado || {};
    const tipo = t.tipo || 'Outro';
    const base = P.porTipo[tipo] != null ? P.porTipo[tipo] : P.porTipo['Outro'];
    const h = t.altura;
    let add = 0, faixaAlt = 'altura não informada';
    if (h != null) {
      const f = P.altura.find(x => x.ate == null || h <= x.ate) || P.altura[P.altura.length - 1];
      add = +f.add || 0;
      const i = P.altura.indexOf(f);
      faixaAlt = i === 0 ? 'até ' + P.altura[0].ate + ' m de altura' : (f.ate == null ? 'acima de ' + P.altura[i - 1].ate + ' m' : 'de ' + P.altura[i - 1].ate + ' a ' + f.ate + ' m');
    }
    const porPlaca = base + add;
    const r = { tipo, base, add, faixaAlt, porPlaca, placas: nPlacas || 0, totalPlacas: (nPlacas || 0) * porPlaca, inversor: 0, invTxt: '' };
    const d = v.distQuadro, I = P.inversor;
    if (d != null) {
      if (d <= I.incluso) { r.inversor = 0; r.invTxt = 'inversor a ' + d + ' m do quadro'; }
      else {
        r.inversor = +I.valor || 0;
        if (I.porMetro > 0 && d > I.alem) r.inversor += (d - I.alem) * I.porMetro;
        r.invTxt = 'inversor a ' + d + ' m do quadro';
      }
    }
    r.total = r.totalPlacas + r.inversor;
    return r;
  }

  // Gráfico de barras da geração por mês (para o PDF), com a linha do que o cliente precisa compensar
  function graficoGeracao(kwh, alvo, W, H) {
    W = W || 1000; H = H || 380;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'), nomes = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    const m = { e: 20, d: 20, t: 34, b: 40 }, aw = W - m.e - m.d, ah = H - m.t - m.b;
    const max = Math.max(...kwh, alvo || 0) * 1.08 || 1, bw = aw / 12;
    const pos = kwh.map((k, i) => { const h = k / max * ah; return { k, x: m.e + i * bw + bw * 0.12, y: m.t + ah - h, h }; });
    pos.forEach(p => { g.fillStyle = alvo != null && p.k < alvo ? '#f08a24' : '#ffc21a'; g.fillRect(p.x, p.y, bw * 0.76, p.h); });
    g.strokeStyle = '#c8d0da'; g.lineWidth = 2; g.beginPath(); g.moveTo(m.e, m.t + ah); g.lineTo(W - m.d, m.t + ah); g.stroke();
    if (alvo != null) {
      const y = m.t + ah - alvo / max * ah;
      g.strokeStyle = '#0e2a47'; g.setLineDash([10, 8]); g.lineWidth = 3; g.beginPath(); g.moveTo(m.e, y); g.lineTo(W - m.d, y); g.stroke(); g.setLineDash([]);
    }
    g.textAlign = 'center'; g.lineJoin = 'round';
    pos.forEach((p, i) => {
      g.font = '600 22px sans-serif'; g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeText(String(Math.round(p.k)), p.x + bw * 0.38, p.y - 8);
      g.fillStyle = '#0e2a47'; g.fillText(String(Math.round(p.k)), p.x + bw * 0.38, p.y - 8);
      g.font = '22px sans-serif'; g.fillStyle = '#555'; g.fillText(nomes[i], p.x + bw * 0.38, H - 12);
    });
    return c.toDataURL('image/png');
  }

  /* ---------- Proposta comercial: números de geração, conta de luz e retorno ---------- */
  // Valores padrão da proposta (o Jio muda em Clientes > Dados da proposta; fica em localStorage 'proposta')
  const PROPOSTA_PADRAO = {
    empresa: 'Giba Soluções', telefone: '(48) 98476-2698', cnpj: '', email: '', cidade: 'Florianópolis/SC', responsavel: '', registro: '',
    apresentacao: 'A Giba Soluções atende a Grande Florianópolis com instalação de energia solar, elétrica residencial e comercial, segurança eletrônica e refrigeração. Fazemos a visita técnica no local, medimos o telhado, a direção e as sombras, e instalamos o sistema com a mesma equipe que fez o estudo.',
    pagamento: 'À vista, no cartão de crédito ou por financiamento bancário, conforme combinado entre as partes. O valor total inclui equipamentos e mão de obra.',
    naoInclusos: 'Reforço de telhado ou de estrutura\nAdequação do padrão de entrada ou do quadro, se a distribuidora exigir\nObras de alvenaria ou sapatas de concreto\nTaxas da distribuidora e de órgãos públicos\nManutenção e limpeza periódica das placas',
    prazo: 'Instalação em até 30 dias após a chegada dos equipamentos. A ligação do sistema depende da vistoria e da troca do medidor pela distribuidora.',
    etapas: 'Aceite da proposta e pagamento combinado\nProjeto e pedido de ligação na distribuidora (Celesc)\nCompra e entrega dos equipamentos\nInstalação no telhado e no quadro\nVistoria e troca do medidor pela distribuidora\nSistema ligado e acompanhamento configurado no celular',
    conferencias: 'Fixação da estrutura e vedação do telhado\nLigação das placas, polaridade e tensão de cada entrada\nAterramento, proteção contra surtos (DPS) e disjuntor do sistema\nInversor ligado e gerando energia\nAcompanhamento configurado no celular do cliente',
    orientacoes: 'Acompanhe a geração pelo aplicativo no celular. Se ele parar de mostrar energia num dia de sol, chame a Giba Soluções.\nSem luz da rede, o sistema desliga sozinho por segurança: em falta de energia ele não alimenta a casa.\nOs créditos começam a aparecer na conta depois que a distribuidora troca o medidor.\nLimpe as placas só com água e pano ou escova macia, de manhã cedo ou no fim da tarde, sem produtos e sem andar sobre elas. Se preferir, a Giba Soluções faz a limpeza (perto do mar, o ideal é a cada 6 meses).\nNão desligue nem mexa no inversor e no quadro, a não ser em emergência.\nMantenha árvores podadas para não fazer sombra nas placas.',
    opcionais: '',       // serviços opcionais oferecidos na proposta (um por linha), ex.: limpeza das placas
    validadeDias: 15,
    garantias: 'Placas: 12 anos contra defeito de fabricação e 25 anos de desempenho (80% da potência)\nInversor: 10 anos contra defeito de fabricação\nEstrutura de fixação: conforme o fabricante\nInstalação: 1 ano',
    fatorCO2: 0.03,       // kg de CO2 por kWh evitado (média recente do sistema elétrico brasileiro, MCTI)
    reajuste: 0,          // % ao ano de aumento da tarifa usado no retorno (0 = conta simples)
    degradacao: 0.5,      // % ao ano de perda de potência das placas
    microPlacas: 4, microW: 2250, // microinversor padrão: placas por micro e potência
    logo: null,           // imagem da logo (PNG em texto), opcional
    fioB: null,           // R$ por kWh compensado cobrado pelo uso da rede (Lei 14.300); vazio = não entra na conta
    taxaFin: null, mesesFin: null, // financiamento (% ao mês e prazos em meses, ex.: "36, 48, 60"); vazio = não mostra simulação
    tarifa: null          // R$/kWh com impostos, último usado
  };
  function dadosProposta() {
    const salvo = (window.Dados && window.Dados.ler && window.Dados.ler('proposta', null)) || {};
    return Object.assign({}, PROPOSTA_PADRAO, salvo);
  }

  // Parte do Fio B paga sobre a energia compensada (Lei 14.300/2022, sistemas ligados depois de 7/1/2023).
  // De 2029 em diante a regra ainda será definida pela ANEEL: o cálculo usa 100%, o caso mais cauteloso.
  function pctFioB(ano) { return ano <= 2022 ? 0 : ano >= 2029 ? 100 : { 2023: 15, 2024: 30, 2025: 45, 2026: 60, 2027: 75, 2028: 90 }[ano]; }

  // f = { consumoMes[12] (kWh total do mês), minimo, geracaoMes[12], tarifa, investimento, cfg }
  function financeiro(f) {
    const cfg = Object.assign({}, PROPOSTA_PADRAO, f.cfg || {});
    const meses = [];
    let saldo = 0, semAno = 0, comAno = 0, compAno = 0, gerAno = 0, usadoAno = 0;
    for (let m = 0; m < 12; m++) {
      const consumo = Math.max(0, f.consumoMes[m] || 0), ger = Math.max(0, f.geracaoMes[m] || 0);
      const compensavel = Math.max(0, consumo - f.minimo);
      const disponivel = ger + saldo, usado = Math.min(disponivel, compensavel);
      saldo = disponivel - usado;
      const faturado = Math.max(consumo - usado, Math.min(consumo, f.minimo));
      meses.push({ consumo, compensavel, geracao: ger, atendimento: compensavel ? ger / compensavel * 100 : null, credito: saldo, faturado });
      semAno += consumo; comAno += faturado; compAno += compensavel; gerAno += ger; usadoAno += usado;
    }
    const r = { meses, consumoAno: semAno, compensavelAno: compAno, geracaoAno: gerAno, atendimento: compAno ? gerAno / compAno * 100 : null, creditoFinal: saldo };
    r.co2Ano = gerAno * cfg.fatorCO2;
    if (f.tarifa > 0) {
      r.fioBAno = cfg.fioB > 0 ? usadoAno * cfg.fioB : 0; // parte do uso da rede sobre a energia compensada
      r.contaSem = semAno * f.tarifa; r.contaCom = comAno * f.tarifa + r.fioBAno; r.economiaAno = r.contaSem - r.contaCom;
    }
    // 2º ano em diante: o crédito que sobrou em dezembro é usado nos meses fracos do ano seguinte (crédito vale 5 anos)
    let ecoSeguinte = r.economiaAno;
    if (f.tarifa > 0 && saldo > 0) {
      let s2 = saldo, com2 = 0, usado2 = 0;
      for (let m = 0; m < 12; m++) {
        const consumo = Math.max(0, f.consumoMes[m] || 0), ger = Math.max(0, f.geracaoMes[m] || 0), compensavel = Math.max(0, consumo - f.minimo);
        const disp = ger + s2, usado = Math.min(disp, compensavel); s2 = disp - usado;
        com2 += Math.max(consumo - usado, Math.min(consumo, f.minimo)); usado2 += usado;
      }
      const fioB2 = cfg.fioB > 0 ? usado2 * cfg.fioB : 0;
      ecoSeguinte = r.contaSem - (com2 * f.tarifa + fioB2);
      r.economiaAnoSeguinte = ecoSeguinte; r.fioBAnoSeguinte = fioB2;
    }
    // 25 anos com perda de potência das placas e reajuste da tarifa
    const deg = cfg.degradacao / 100, reaj = cfg.reajuste / 100, anoBase = f.ano || new Date().getFullYear();
    let ger25 = 0, eco = 0, retorno = null; const fluxo = []; // saldo acumulado ano a ano (economia menos investimento)
    for (let a = 0; a < 25; a++) {
      const fator = Math.pow(1 - deg, a);
      ger25 += gerAno * fator;
      if (r.economiaAno != null && f.investimento > 0) {
        // Fio B sobe ano a ano pela Lei 14.300 (60% em 2026, 75% em 2027, 90% em 2028, 100% depois): o valor digitado vale para este ano
        const escalaFioB = pctFioB(anoBase + a) / pctFioB(anoBase);
        const ecoBase = a === 0 ? r.economiaAno : ecoSeguinte, fioBBase = a === 0 ? (r.fioBAno || 0) : (r.fioBAnoSeguinte != null ? r.fioBAnoSeguinte : (r.fioBAno || 0));
        const ecoAno = ((ecoBase + fioBBase) - fioBBase * escalaFioB) * fator * Math.pow(1 + reaj, a);
        if (retorno == null && eco + ecoAno >= f.investimento) retorno = a + (f.investimento - eco) / ecoAno;
        eco += ecoAno; fluxo.push(eco - f.investimento);
        // quanto a família gasta em 25 anos: só conta de luz (sem) ou investimento + contas menores (com)
        const semA = r.contaSem * Math.pow(1 + reaj, a); r.total25Sem = (r.total25Sem || 0) + semA; r.total25Com = (r.total25Com || f.investimento) + (semA - ecoAno);
      }
    }
    if (fluxo.length) {
      r.fluxo = fluxo;
      // taxa interna de retorno: os juros ao ano que o dinheiro investido renderia, pela economia de 25 anos
      const anual = fluxo.map((x, i) => x - (i ? fluxo[i - 1] : -f.investimento));
      const vpl = (t) => anual.reduce((s, e, i) => s + e / Math.pow(1 + t, i + 1), -f.investimento);
      if (vpl(0) > 0) { let lo = 0, hi = 5; for (let k = 0; k < 80; k++) { const mid = (lo + hi) / 2; if (vpl(mid) > 0) lo = mid; else hi = mid; } r.tir = (lo + hi) / 2 * 100; r.tirMes = (Math.pow(1 + r.tir / 100, 1 / 12) - 1) * 100; }
    }
    r.geracao25 = ger25;
    if (f.investimento > 0) {
      r.investimento = f.investimento;
      r.kwhGerado = ger25 ? f.investimento / ger25 : null; // custo de cada kWh que o sistema vai gerar em 25 anos
      if (r.economiaAno != null) { r.economia25 = eco; r.retornoAnos = retorno; }
      // financiamento: um ou vários prazos (ex.: "36, 48, 60"), parcela fixa pela tabela Price
      const prazos = String(cfg.mesesFin == null ? '' : cfg.mesesFin).match(/\d+/g) || [];
      if (cfg.taxaFin > 0 && prazos.length) {
        const i = cfg.taxaFin / 100;
        r.parcelas = prazos.map(Number).filter(n => n > 0 && n <= 240).slice(0, 4).map(n => ({ meses: n, parcela: f.investimento * i / (1 - Math.pow(1 + i, -n)) }));
        if (r.parcelas.length) { r.parcela = r.parcelas[0].parcela; r.mesesFin = r.parcelas[0].meses; r.taxaFin = cfg.taxaFin; }
      }
    }
    return r;
  }

  // Roteiro da visita técnica (o que conferir no local)
  const ROTEIRO = [
    ['padrao', 'Padrão de entrada e disjuntor geral (anotar a corrente)'],
    ['terra', 'Aterramento existente (haste no padrão)'],
    ['quadro', 'Quadro com espaço para o disjuntor e o DPS do sistema'],
    ['localInv', 'Local do inversor: parede na sombra, ventilada, perto do quadro'],
    ['wifi', 'Wi-Fi chega no local do inversor (aplicativo de acompanhamento)'],
    ['estado', 'Estado do telhado e da madeira (telhas quebradas, infiltração)'],
    ['acesso', 'Acesso ao telhado (escada, altura, necessidade de andaime)'],
    ['cabos', 'Caminho dos cabos do telhado até o inversor e o quadro (medido)'],
    ['sombras', 'Sombras marcadas (árvores, prédios, caixa d\'água, antenas)'],
    ['fotos', 'Fotos do padrão, do quadro, do telhado e do local do inversor'],
    ['conta', 'Conta de luz: consumo dos 12 meses e número da UC']
  ];
  // antes de subir no telhado (NR-35 trabalho em altura e NR-10 eletricidade): conferência rápida, só para controle interno
  const SEGURANCA = [
    ['riscos', 'Riscos do local vistos: fios da rede perto do telhado, telhas frágeis, animais'],
    ['clima', 'Tempo bom: sem chuva, sem vento forte e sem telhado molhado'],
    ['epi', 'Cinto tipo paraquedista com talabarte duplo, capacete com jugular, luvas e calçado firme'],
    ['ancoragem', 'Ponto de ancoragem firme ou linha de vida antes de sair da escada'],
    ['escada', 'Escada amarrada, em chão firme, passando 1 m acima do beiral'],
    ['solo', 'Alguém no chão sabendo do trabalho (ninguém sobe sozinho)'],
    ['cc', 'Placas geram tensão com sol: conectores abertos sem carga e luvas isolantes'],
    ['quadro', 'Disjuntor do circuito desligado e sinalizado antes de mexer no quadro'],
    ['ferramentas', 'Ferramentas presas ou na bolsa, nada solto no telhado']
  ];
  window.Orcamento = { ROTEIRO, SEGURANCA, pctFioB, PROPOSTA_PADRAO, dadosProposta, financeiro, placaOk, graficoGeracao, maoDeObra, precos, PRECOS_PADRAO, arrumar, dimensionar, desenharTelhado, PADRAO, DISPONIBILIDADE, area, paraMetros };
})();
