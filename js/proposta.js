/* Giba Sol – proposta comercial em PDF (sistema, geração mês a mês, economia, retorno, pagamento, garantias e aceite),
   com a identidade da Giba Soluções e no padrão visual do Relatório 01. */
(function () {
  const G = window.G, A = G.A, S = G.S, $ = G.$, O = window.Orcamento;
  const AZUL = [14, 42, 71], AMARELO = [255, 194, 26], CINZA = [238, 241, 245], TEXTO = [33, 37, 41], SUAVE = [100, 112, 125];
  const DIAS = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const brl = (x, c) => x == null || !isFinite(x) ? '—' : x.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: c == null ? 2 : c, maximumFractionDigits: c == null ? 2 : c });
  const num = (x, c) => G.num(x, c);
  // direção por extenso para o cliente (N → norte, NNE → norte-nordeste…)
  const EXT = { N: 'norte', NNE: 'norte-nordeste', NE: 'nordeste', ENE: 'leste-nordeste', L: 'leste', E: 'leste', ESE: 'leste-sudeste', LSE: 'leste-sudeste', SE: 'sudeste', SSE: 'sul-sudeste', S: 'sul', SSO: 'sul-sudoeste', SSW: 'sul-sudoeste', SO: 'sudoeste', SW: 'sudoeste', OSO: 'oeste-sudoeste', WSW: 'oeste-sudoeste', O: 'oeste', W: 'oeste', ONO: 'oeste-noroeste', WNW: 'oeste-noroeste', NO: 'noroeste', NW: 'noroeste', NNO: 'norte-noroeste', NNW: 'norte-noroeste' };
  const direcao = (az) => { const a = A.pontosCardeais(az); return EXT[a] || a; };
  const maiuscula = (t) => t ? t.charAt(0).toUpperCase() + t.slice(1) : t;

  /* ---------- Números da proposta (os mesmos na ficha e no PDF) ---------- */
  // modelo do micro sem repetir a palavra "microinversor" (o texto já diz)
  const semMicro = (t) => String(t || '').replace(/^\s*micro\s*-?\s*inversor(es)?\s*/i, '').trim();
  // gerador de QR code (MIT), carregado só quando a proposta é gerada
  let carregandoQR = null;
  function carregarQR() {
    if (window.qrcode) return Promise.resolve(window.qrcode);
    return carregandoQR || (carregandoQR = new Promise((ok) => {
      const s = document.createElement('script'); s.src = 'vendor/qrcode.js';
      s.onload = () => ok(window.qrcode || null); s.onerror = () => { carregandoQR = null; s.remove(); ok(null); };
      document.head.appendChild(s);
    }));
  }
  // aplicativo de acompanhamento de cada marca de inversor
  function appMonitor(modelo) {
    const m = String(modelo || '').toLowerCase();
    const apps = [[/deye|sofar/, 'Solarman'], [/growatt/, 'ShinePhone'], [/hoymiles/, 'S-Miles Cloud'], [/solis/, 'SolisCloud'], [/sungrow/, 'iSolarCloud'], [/huawei/, 'FusionSolar'], [/fronius/, 'Fronius Solar.web'], [/goodwe/, 'SEMS Portal'], [/apsystems/, 'EMA App'], [/sma\b/, 'Sunny Portal']];
    const a = apps.find(([r]) => r.test(m)); return a ? a[1] : null;
  }

  // Proteções na proposta: usa o projeto elétrico quando a ficha tem, senão o texto geral
  function protecoes(v, dim) {
    let el = null; try { el = window.Eletrico ? window.Eletrico.calcular(window.Eletrico.entrada(v)) : null; } catch (e) { el = null; }
    const disj = el && el.disjuntor ? 'disjuntor exclusivo de ' + el.disjuntor + ' A' : 'disjuntor exclusivo';
    if (dim.micro) return 'Cabos próprios para energia solar, ' + disj + ' para o sistema, proteção contra surtos (DPS) e aterramento.';
    return 'Cabos próprios para energia solar, string box com chave de desligamento e proteção contra surtos (DPS)' + (el && el.fusivel ? ', fusíveis de ' + el.fusivel + ' A' : '') + ', ' + disj + ', DPS no quadro e aterramento.';
  }
  // por que não há números para a proposta (mensagem para o usuário)
  function semNumeros(v, R) {
    if (R && R.dim && R.dim.abaixoDoMinimo) return 'o consumo de ' + num(v.consumo, 0) + ' kWh por mês não passa do mínimo que a Celesc cobra nesta ligação (' + num(R.dim.minimo, 0) + ' kWh), então não sobra energia para compensar. Confira o consumo ou digite as placas no orçamento (item 4) para propor mesmo assim';
    return 'preencha o consumo médio do cliente no item 1 ou as placas no orçamento (item 4)';
  }
  // só a geração prevista mês a mês (rápido: sem conta de luz, retorno nem mão de obra), para listas
  function previstoMes(v) {
    const r = numeros(v, true); return r.n ? r.geracaoMes : null;
  }
  function numeros(v, soGeracao) {
    const lat = v.lat != null ? v.lat : G.est.lat, lon = v.lon != null ? v.lon : G.est.lon, tel = v.telhado || {};
    const incl = tel.incl != null ? tel.incl : Math.round(Math.abs(lat) * 0.8), az = tel.az != null ? tel.az : (lat < 0 ? 0 : 180);
    const est = S.estimativa(S.montarHorizonte(v), lat, lon, incl, az);
    const dim = O.dimensionar(v, est), cfg = O.dadosProposta(), pl = O.placaOk(v.placa);
    const n = (v.placasOrc > 0 ? Math.round(v.placasOrc) : null) || dim.placasNecessarias || null;
    const r = { lat, lon, incl, az, est, dim, cfg, pl, n };
    if (!n) return r;
    r.kwp = n * pl.w / 1000;
    r.area = n * pl.comp * pl.larg * 1.08;
    r.geracaoMes = dim.porKwpMes ? dim.porKwpMes.map(x => x * r.kwp) : DIAS.map(d => r.kwp * dim.porKwp * d / (365.25 / 12));
    r.comNASA = !!dim.porKwpMes;
    if (soGeracao) return r;
    const cm = Array.isArray(v.consumoMes) && v.consumoMes.length === 12 && v.consumoMes.every(x => x > 0) ? v.consumoMes : null;
    r.consumoMes = cm || (v.consumo > 0 ? new Array(12).fill(v.consumo) : null);
    if (r.consumoMes && v.consumoExtra > 0) r.consumoMes = r.consumoMes.map(x => x + v.consumoExtra); // aumento previsto em todos os meses
    r.consumoPorMes = !!cm;
    r.mo = O.maoDeObra(v, n);
    r.maoObra = v.maoObraManual > 0 ? v.maoObraManual : r.mo.total;
    r.investimento = v.kit > 0 ? v.kit + (v.outros > 0 ? v.outros : 0) + r.maoObra : null;
    r.tarifa = v.tarifa > 0 ? v.tarifa : (cfg.tarifa > 0 ? cfg.tarifa : null);
    if (r.consumoMes) r.fin = O.financeiro({ consumoMes: r.consumoMes, minimo: dim.minimo, geracaoMes: r.geracaoMes, tarifa: r.tarifa, investimento: r.investimento, cfg });
    return r;
  }

  /* ---------- Resumo na ficha ---------- */
  function resumoFicha() {
    const v = G.visita, box = $('edProp'); if (!box || !G.visitaReal) return;
    const r = numeros(v), L = [];
    historico(v);
    if (!r.n) { box.innerHTML = '<p>Preencha o consumo médio (item 1) ou as placas no orçamento (item 4) para montar a proposta.</p>'; return; }
    const lin = [['Sistema', r.n + (r.n === 1 ? ' placa de ' : ' placas de ') + num(r.pl.w, 0) + ' W = ' + num(r.kwp, 2) + ' kWp']];
    if (r.fin) {
      lin.push(['Geração estimada', num(r.fin.geracaoAno, 0) + ' kWh por ano']);
      lin.push(['Atende', num(r.fin.atendimento, 0) + '% do consumo compensável']);
    }
    lin.push(['Mão de obra', brl(r.maoObra, 0) + (v.maoObraManual > 0 ? ' (valor digitado)' : ' (do item 4)')]);
    if (r.investimento) lin.push(['Investimento total', brl(r.investimento, 2)]);
    if (r.fin && r.fin.contaSem != null) {
      lin.push(['Conta por ano sem o sistema', brl(r.fin.contaSem)]);
      lin.push(['Conta por ano com o sistema', brl(r.fin.contaCom)]);
      lin.push(['Economia por ano', brl(r.fin.economiaAno) + (r.fin.economiaAnoSeguinte > r.fin.economiaAno * 1.01 ? ' (' + brl(r.fin.economiaAnoSeguinte, 0) + ' do 2º ano em diante)' : '')]);
    }
    if (r.fin && r.fin.retornoAnos != null) lin.push(['Retorno do investimento', 'cerca de ' + num(r.fin.retornoAnos, 1) + ' anos']);
    else if (r.fin && r.investimento > 0 && r.fin.economiaAno != null) lin.push(['Retorno do investimento', 'mais de 25 anos']);
    if (r.fin && r.fin.tir != null && r.fin.tir < 200) lin.push(['Rendimento', 'cerca de ' + num(r.fin.tirMes, 1) + '% ao mês']);
    L.push('<table class="prop-tab">' + lin.map(([a, b]) => '<tr><td>' + G.esc(a) + '</td><td>' + G.esc(b) + '</td></tr>').join('') + '</table>');
    L.push('<div class="botoes"><button type="button" class="btn sec" data-placas="-1">− 1 placa</button><button type="button" class="btn sec" data-placas="1">+ 1 placa</button>' + (v.placasOrc > 0 ? '<button type="button" class="btn sec" data-placas="0">Voltar às sugeridas</button>' : '') + '</div>');
    if (r.fin && r.investimento > 0 && r.fin.retornoAnos == null && r.fin.economiaAno != null) L.push('<p class="aviso">Com este consumo, a economia não paga o investimento em 25 anos. Confira o consumo na conta de luz antes de mandar a proposta.</p>');
    if (r.kwp > 75) L.push('<p class="aviso">Acima de 75 kW é minigeração: o pedido na distribuidora, o projeto e as regras de compensação são outros. Confira antes de mandar.</p>');
    const falta = [];
    if (!(v.kit > 0)) falta.push('o valor dos equipamentos');
    if (!r.tarifa) falta.push('a tarifa da conta');
    if (falta.length) L.push('<p class="nota">Para a proposta mostrar investimento, economia e retorno, falta ' + falta.join(' e ') + '.</p>');
    if (!r.consumoPorMes) L.push('<p class="nota">Sem o consumo mês a mês, a proposta usa a média em todos os meses.</p>');
    if (!r.comNASA) L.push('<p class="nota">Sem o sol médio do local, a geração por mês usa as horas de sol pleno do item 4.</p>');
    // o que deixa a proposta mais completa (nada disso impede de gerar)
    const conf = [];
    if (!v.cliente) conf.push('nome do cliente');
    if (!(v.telhado || {}).tipo) conf.push('tipo de telhado (muda a estrutura e a mão de obra)');
    if (!v.endereco) conf.push('endereço');
    if (!v.modulo) conf.push('modelo da placa');
    if (!v.inversorModelo) conf.push('modelo do inversor (mostra o aplicativo de acompanhamento certo)');
    if (!O.dadosProposta().cnpj) conf.push('CNPJ em Dados da proposta');
    if (conf.length) L.push('<p class="nota"><b>Para a proposta ficar completa:</b> ' + conf.map(G.esc).join(', ') + '.</p>');
    box.innerHTML = L.join('');
  }

  // −1 / +1 placa na proposta (muda "Placas no orçamento" do item 4)
  $('edProp').addEventListener('click', (ev) => {
    const b = ev.target.closest('button[data-placas]'); if (!b || !G.visitaReal) return;
    const v = G.visita, d = +b.dataset.placas, atual = numeros(v).n || 0;
    v.placasOrc = d === 0 ? null : Math.max(1, atual + d);
    G.salvarVisita(); if ($('edPlacasOrc')) $('edPlacasOrc').value = v.placasOrc == null ? '' : v.placasOrc;
    $('edPlacasOrc').dispatchEvent(new Event('change'));
  });

  /* ---------- Gráfico consumo x geração (canvas para o PDF) ---------- */
  function grafico(f, W, H) {
    W = W || 1100; H = H || 460;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    const m = { e: 70, d: 70, t: 30, b: 90 }, aw = W - m.e - m.d, ah = H - m.t - m.b, bw = aw / 12;
    const maxB = Math.max(...f.meses.map(x => Math.max(x.compensavel, x.geracao))) * 1.12 || 1;
    const maxC = Math.max(...f.meses.map(x => x.credito), 1) * 1.12;
    g.strokeStyle = '#e3e8ee'; g.lineWidth = 1; g.font = '20px sans-serif'; g.fillStyle = '#667'; g.textAlign = 'right';
    for (let i = 0; i <= 4; i++) { const y = m.t + ah - ah * i / 4; g.beginPath(); g.moveTo(m.e, y); g.lineTo(W - m.d, y); g.stroke(); g.fillText(Math.round(maxB * i / 4), m.e - 8, y + 6); }
    f.meses.forEach((x, i) => {
      const x0 = m.e + i * bw, w = bw * 0.36;
      const h1 = x.compensavel / maxB * ah, h2 = x.geracao / maxB * ah;
      g.fillStyle = '#c9d3df'; g.fillRect(x0 + bw * 0.12, m.t + ah - h1, w, h1);
      g.fillStyle = '#ffc21a'; g.fillRect(x0 + bw * 0.12 + w, m.t + ah - h2, w, h2);
      g.fillStyle = '#444'; g.textAlign = 'center'; g.font = '20px sans-serif'; g.fillText(MESES[i], x0 + bw / 2, m.t + ah + 26);
    });
    // crédito acumulado (linha, escala à direita)
    g.strokeStyle = '#0e2a47'; g.lineWidth = 3; g.beginPath();
    f.meses.forEach((x, i) => { const px = m.e + i * bw + bw / 2, py = m.t + ah - x.credito / maxC * ah; i ? g.lineTo(px, py) : g.moveTo(px, py); });
    g.stroke();
    f.meses.forEach((x, i) => { const px = m.e + i * bw + bw / 2, py = m.t + ah - x.credito / maxC * ah; g.fillStyle = '#0e2a47'; g.beginPath(); g.arc(px, py, 5, 0, 7); g.fill(); });
    g.textAlign = 'left'; g.fillStyle = '#0e2a47'; g.font = '18px sans-serif';
    for (let i = 0; i <= 4; i++) { const y = m.t + ah - ah * i / 4; g.fillText(Math.round(maxC * i / 4), W - m.d + 8, y + 6); }
    // legenda
    const ly = H - 26; g.font = '20px sans-serif';
    const leg = [['#c9d3df', 'Consumo compensável (kWh)'], ['#ffc21a', 'Geração prevista (kWh)'], ['#0e2a47', 'Crédito acumulado (kWh, à direita)']];
    let lx = m.e; leg.forEach(([cor, t]) => { g.fillStyle = cor; g.fillRect(lx, ly - 14, 18, 18); g.fillStyle = '#333'; g.fillText(t, lx + 26, ly); lx += g.measureText(t).width + 60; });
    return c.toDataURL('image/png');
  }

  /* ---------- Gráfico do retorno: saldo acumulado em 25 anos ---------- */
  function graficoRetorno(fin, W, H) {
    W = W || 1100; H = H || 420;
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    const v = [-fin.investimento].concat(fin.fluxo), m = { e: 120, d: 30, t: 30, b: 80 }, aw = W - m.e - m.d, ah = H - m.t - m.b;
    // marcas redondas (5, 10, 20, 25, 50 mil...) para o cliente ler fácil
    const bruto = (Math.max(...v, 0) - Math.min(...v, 0)) / 5, pot = Math.pow(10, Math.floor(Math.log10(bruto || 1)));
    const passo = [1, 2, 2.5, 5, 10].map(k => k * pot).find(k => k >= bruto) || pot * 10;
    const min = Math.floor(Math.min(...v, 0) / passo) * passo, max = Math.ceil(Math.max(...v, 0) / passo) * passo;
    const esc = (x) => m.t + ah - (x - min) / (max - min || 1) * ah, bw = aw / v.length;
    const rot = (x) => x === 0 ? '0' : (Math.abs(x) >= 1000 ? (x / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : String(Math.round(x)));
    g.font = '20px sans-serif'; g.textAlign = 'right'; g.fillStyle = '#667'; g.strokeStyle = '#e3e8ee'; g.lineWidth = 1;
    for (let x = min; x <= max + passo / 2; x += passo) { const y = esc(x); g.beginPath(); g.moveTo(m.e, y); g.lineTo(W - m.d, y); g.stroke(); g.fillText('R$ ' + rot(x).replace('-', '−'), m.e - 10, y + 7); }
    const y0 = esc(0);
    v.forEach((x, i) => { const y = esc(x); g.fillStyle = x < 0 ? '#e8590c' : '#2f9e44'; g.fillRect(m.e + i * bw + bw * 0.15, Math.min(y, y0), bw * 0.7, Math.abs(y - y0)); });
    g.strokeStyle = '#0e2a47'; g.lineWidth = 2; g.beginPath(); g.moveTo(m.e, y0); g.lineTo(W - m.d, y0); g.stroke();
    g.fillStyle = '#444'; g.textAlign = 'center';
    v.forEach((x, i) => { if (i % 5 === 0 || i === v.length - 1) g.fillText(String(i), m.e + i * bw + bw / 2, H - 46); });
    g.fillText('anos depois da instalação', m.e + aw / 2, H - 10);
    return c.toDataURL('image/png');
  }

  // Capa desenhada quando não há foto: céu, sol e placas
  function capaDesenhada(W, H) {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const ceu = g.createLinearGradient(0, 0, 0, H); ceu.addColorStop(0, '#0e2a47'); ceu.addColorStop(1, '#2f5f8f');
    g.fillStyle = ceu; g.fillRect(0, 0, W, H);
    g.fillStyle = '#ffc21a'; g.beginPath(); g.arc(W * 0.78, H * 0.28, H * 0.13, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,194,26,.5)'; g.lineWidth = 6;
    for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; g.beginPath(); g.moveTo(W * 0.78 + Math.cos(a) * H * 0.17, H * 0.28 + Math.sin(a) * H * 0.17); g.lineTo(W * 0.78 + Math.cos(a) * H * 0.23, H * 0.28 + Math.sin(a) * H * 0.23); g.stroke(); }
    // fileiras de placas em perspectiva
    for (let lin = 0; lin < 3; lin++) for (let col = 0; col < 6; col++) {
      const y0 = H * (0.55 + lin * 0.14), x0 = W * (0.06 + col * 0.15) + lin * W * 0.02, w = W * 0.135, h = H * 0.12;
      g.fillStyle = '#16365a'; g.strokeStyle = '#cfd8e3'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(x0 + w * 0.1, y0); g.lineTo(x0 + w, y0); g.lineTo(x0 + w * 0.9, y0 + h); g.lineTo(x0, y0 + h); g.closePath(); g.fill(); g.stroke();
      g.strokeStyle = 'rgba(207,216,227,.45)'; g.lineWidth = 1.5;
      for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(x0 + w * 0.1 + (w * 0.9) * k / 4, y0); g.lineTo(x0 + (w * 0.9) * k / 4, y0 + h); g.stroke(); }
      g.beginPath(); g.moveTo(x0 + w * 0.05, y0 + h / 2); g.lineTo(x0 + w * 0.95, y0 + h / 2); g.stroke();
    }
    return c.toDataURL('image/jpeg', 0.9);
  }

  /* ---------- PDF ---------- */
  async function gerar(v) {
    const { jsPDF } = await window.Relatorio.carregarJsPDF();
    const R = numeros(v), cfg = R.cfg, f = R.fin, dim = R.dim, tel = v.telhado || {};
    if (!R.n) throw new Error(semNumeros(v, R));
    if (!f) throw new Error('falta o consumo médio do cliente');
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
    const W = 210, H = 297, M = 16, LW = W - 2 * M;
    let y = 0;
    const hoje = G.data(Date.now());
    const validade = G.data(Date.now() + (cfg.validadeDias || 15) * 864e5);
    const numero = v.propostaNum || '—', versao = v.propostaVersao || 1;
    // título e autor que aparecem no leitor de PDF e no WhatsApp
    pdf.setProperties({ title: 'Proposta ' + numero + ' – energia solar – ' + (v.cliente || 'cliente'), subject: 'Proposta comercial de energia solar', author: cfg.empresa, creator: 'Giba Sol' });
    try { pdf.setLanguage('pt-BR'); } catch (e) { /* versão antiga do gerador */ }
    const fonte = (tam, peso, cor) => { pdf.setFont('helvetica', peso || 'normal'); pdf.setFontSize(tam); pdf.setTextColor(...(cor || TEXTO)); };
    const rodape = () => {
      pdf.setDrawColor(...AMARELO); pdf.setLineWidth(0.8); pdf.line(M, H - 14, W - M, H - 14);
      fonte(8, 'normal', SUAVE); pdf.text(cfg.empresa + ' · ' + cfg.telefone + ' · Proposta ' + numero + ' · ' + G.curto(v.cliente), M, H - 9);
    };
    const cabecalhoInterno = () => {
      pdf.setFillColor(...AZUL); pdf.rect(0, 0, W, 10, 'F');
      fonte(8.5, 'bold', [255, 255, 255]); pdf.text(cfg.empresa.toUpperCase(), M, 6.6);
      fonte(8.5, 'normal', [255, 255, 255]); pdf.text('Proposta comercial · Energia solar', W - M, 6.6, { align: 'right' });
      y = 20;
    };
    const novaPagina = () => { pdf.addPage(); cabecalhoInterno(); };
    const cabe = (h) => { if (y + h > H - 20) novaPagina(); };
    let secao = 0, sub = 0;
    const paginas = []; // página onde começa cada seção (para o sumário)
    const titulo = (t, minimo) => {
      cabe(minimo || 24); secao++; sub = 0; paginas.push(pdf.getNumberOfPages());
      pdf.setFillColor(...AZUL); pdf.rect(M, y, LW, 9, 'F'); pdf.setFillColor(...AMARELO); pdf.rect(M, y, 2.5, 9, 'F');
      fonte(11.5, 'bold', [255, 255, 255]); pdf.text(secao + '. ' + t, M + 6, y + 6.2); y += 14;
    };
    const subtitulo = (t, minimo) => { cabe(minimo || 16); sub++; fonte(10.5, 'bold', AZUL); pdf.text(secao + '.' + sub + ' ' + t, M, y); y += 6; };
    const paragrafo = (t, tam, cor) => {
      fonte(tam || 10, 'normal', cor); const ls = pdf.splitTextToSize(t, LW);
      for (const l of ls) { cabe(6); fonte(tam || 10, 'normal', cor); pdf.text(l, M, y); y += (tam || 10) * 0.45; }
      y += 2;
    };
    const lista = (linhas, tam) => {
      linhas.forEach((t, i) => {
        fonte(tam || 9.5, 'normal'); const ls = pdf.splitTextToSize(t, LW - 8);
        cabe(ls.length * 4.6 + 1); fonte(tam || 9.5, 'bold', AZUL); pdf.text((i + 1) + ')', M + 1, y);
        fonte(tam || 9.5, 'normal'); pdf.text(ls, M + 8, y); y += ls.length * 4.4 + 1.4;
      });
      y += 2;
    };
    const tabelaId = (linhas, larg1) => {
      larg1 = larg1 || 70;
      // tabela curta não se divide entre duas páginas
      const alturas = linhas.map(([, b, d]) => { fonte(9.5, d ? 'bold' : 'normal'); return Math.max(7.5, pdf.splitTextToSize(String(b == null || b === '' ? '—' : b), LW - larg1 - 4).length * 4.4 + 3.2); });
      const total = alturas.reduce((a, b) => a + b, 0); if (total <= 90) cabe(total);
      for (const [a, b, destaque] of linhas) {
        fonte(9.5, destaque ? 'bold' : 'normal'); const lv = pdf.splitTextToSize(String(b == null || b === '' ? '—' : b), LW - larg1 - 4);
        const h = Math.max(7.5, lv.length * 4.4 + 3.2); cabe(h);
        pdf.setFillColor(...(destaque ? AMARELO : CINZA)); pdf.rect(M, y, larg1, h, 'F');
        pdf.setDrawColor(205, 212, 220); pdf.setLineWidth(0.2); pdf.rect(M, y, LW, h); pdf.line(M + larg1, y, M + larg1, y + h);
        fonte(9, 'bold', AZUL); pdf.text(pdf.splitTextToSize(a, larg1 - 4), M + 2, y + 5);
        fonte(9.5, destaque ? 'bold' : 'normal'); pdf.text(lv, M + larg1 + 2, y + 5); y += h;
      }
      y += 5;
    };
    const tabela = (cab, linhas, largs, ultimaNegrito) => {
      const total = largs.reduce((a, b) => a + b, 0), k = LW / total, ws = largs.map(x => x * k);
      const linha = (cel, negrito, fundo, corTxt, ehCab) => {
        fonte(8.8, negrito ? 'bold' : 'normal', corTxt || TEXTO);
        const ls = cel.map((c, i) => pdf.splitTextToSize(String(c == null ? '—' : c), ws[i] - 3));
        const h = Math.max(6.6, Math.max(...ls.map(l => l.length)) * 4 + 2.8);
        // cabeçalho nunca fica sozinho no pé da página; se a tabela continua na outra página, o cabeçalho se repete
        if (ehCab) cabe(h + 8); else if (y + h > H - 20) { novaPagina(); linha(cab, true, AZUL, [255, 255, 255], true); }
        fonte(8.8, negrito ? 'bold' : 'normal', corTxt || TEXTO);
        if (fundo) { pdf.setFillColor(...fundo); pdf.rect(M, y, LW, h, 'F'); }
        pdf.setDrawColor(205, 212, 220); pdf.setLineWidth(0.2);
        let x = M; ls.forEach((l, i) => { pdf.rect(x, y, ws[i], h); pdf.text(l, x + ws[i] / 2, y + 4.5, { align: 'center' }); x += ws[i]; });
        y += h;
      };
      linha(cab, true, AZUL, [255, 255, 255], true);
      linhas.forEach((l, i) => linha(l, ultimaNegrito && i === linhas.length - 1, ultimaNegrito && i === linhas.length - 1 ? AMARELO : (i % 2 ? CINZA : null)));
      y += 5;
    };
    const imagemCaixa = async (url, x, yy, w, h) => {
      const dim = await new Promise(ok => { const i = new Image(); i.onload = () => ok(i.naturalWidth > 0 ? [i.naturalWidth, i.naturalHeight] : null); i.onerror = () => ok(null); i.src = url; });
      if (!dim) return 0; // arquivo que o celular não consegue abrir como imagem fica de fora
      const [iw, ih] = dim;
      const e = Math.min(w / iw, h / ih), dw = iw * e, dh = ih * e;
      // foto estragada não derruba a proposta: a caixa fica vazia e o resto sai normal
      try { pdf.addImage(url, url.startsWith('data:image/png') ? 'PNG' : 'JPEG', x + (w - dw) / 2, yy + (h - dh) / 2, dw, dh, undefined, 'FAST'); } catch (err) { console.warn('foto não entrou na proposta', err); return 0; }
      return dh;
    };

    /* Capa */
    pdf.setFillColor(...AZUL); pdf.rect(0, 0, W, 44, 'F');
    // logo da empresa num quadro branco à direita; sem logo, o círculo amarelo
    let comLogo = false;
    if (cfg.logo) { pdf.setFillColor(255, 255, 255); pdf.roundedRect(W - M - 34, 6, 34, 32, 2, 2, 'F'); comLogo = (await imagemCaixa(cfg.logo, W - M - 32, 8, 30, 28)) > 0; }
    if (!comLogo) { pdf.setFillColor(...AZUL); pdf.rect(W - M - 36, 4, 38, 36, 'F'); pdf.setFillColor(...AMARELO); pdf.circle(W - M - 10, 22, 9, 'F'); }
    fonte(24, 'bold', [255, 255, 255]); pdf.text(cfg.empresa.toUpperCase(), M, 21);
    fonte(10.5, 'normal', [220, 228, 238]); pdf.text('Energia solar · Elétrica · Segurança eletrônica · Refrigeração', M, 29);
    pdf.text(cfg.telefone + (cfg.email ? ' · ' + cfg.email : ''), M, 35.5);
    y = 60;
    fonte(24, 'bold', AZUL); pdf.text('Proposta comercial', M, y); y += 9;
    fonte(13, 'normal', SUAVE); pdf.text('Sistema de energia solar fotovoltaica de ' + num(R.kwp, 2) + ' kWp', M, y); y += 8;
    pdf.setFillColor(...AMARELO); pdf.rect(M, y, 30, 1.6, 'F'); y += 8;
    // só as fotos que abrem como imagem (uma foto estragada não deixa buraco na proposta)
    const fotos = [];
    for (const ft of await G.D.Fotos.daVisita(v.id)) {
      try { const u = await G.D.blobParaDataURL(ft.blob); const okImg = await new Promise(ok => { const i = new Image(); i.onload = () => ok(i.naturalWidth > 0); i.onerror = () => ok(false); i.src = u; }); if (okImg) fotos.push(ft); } catch (e) { /* fica de fora */ }
    }
    let capa = null;
    try { capa = fotos.length ? await G.D.blobParaDataURL(fotos[0].blob) : null; } catch (e) { capa = null; }
    pdf.setFillColor(...CINZA); pdf.rect(M, y, LW, 88, 'F');
    if (!capa || !(await imagemCaixa(capa, M, y, LW, 88))) await imagemCaixa(capaDesenhada(1400, 900), M, y, LW, 88);
    y += 94;
    // números principais na capa
    const destaques = [[num(R.kwp, 2) + ' kWp', 'potência'], [num(f.geracaoAno, 0) + ' kWh', 'geração por ano']];
    if (f.economiaAno != null) destaques.push([brl(f.economiaAno, 0), 'economia por ano']);
    if (f.retornoAnos != null) destaques.push([num(f.retornoAnos, 1) + ' anos', 'retorno']);
    const dw = (LW - (destaques.length - 1) * 4) / destaques.length;
    destaques.forEach(([val, rot], i) => {
      const x = M + i * (dw + 4);
      pdf.setFillColor(...AZUL); pdf.rect(x, y, dw, 18, 'F'); pdf.setFillColor(...AMARELO); pdf.rect(x, y + 16.5, dw, 1.5, 'F');
      fonte(13, 'bold', [255, 255, 255]); pdf.text(val, x + dw / 2, y + 8.5, { align: 'center' });
      fonte(8.5, 'normal', [220, 228, 238]); pdf.text(rot, x + dw / 2, y + 13.5, { align: 'center' });
    });
    y += 24;
    const opc = String(v.cliente || '').match(/\(opção ([A-Z])\)$/), nomeCli = String(v.cliente || '').replace(/\s*\(opção [A-Z]\)$/, '');
    tabelaId([['Cliente', nomeCli], v.endereco ? ['Endereço', v.endereco] : null, ['Proposta', numero + ' · versão ' + versao + (opc ? ' · opção ' + opc[1] : '')], ['Data', hoje], ['Válida até', validade]].filter(Boolean), 42);
    rodape();

    /* Carta ao cliente */
    novaPagina();
    fonte(10, 'normal'); pdf.text(cfg.cidade + ', ' + hoje + '.', W - M, y, { align: 'right' }); y += 10;
    fonte(11, 'bold', AZUL); pdf.text((nomeCli || 'Prezado cliente') + ',', M, y); y += 8;
    // houve visita com medição? (telhado medido, obstáculos ou fotos)
    const visitaFeita = (tel.incl != null || tel.az != null || (v.obstaculos || []).length > 0 || fotos.length > 0 || (tel.contorno || []).length > 2);
    paragrafo('Conforme combinado, apresentamos a proposta para gerar a sua própria energia com placas solares. ' + (visitaFeita
      ? 'O sistema foi calculado a partir do seu consumo de energia e da visita técnica ao local' + (v.dataVisita ? ', feita em ' + v.dataVisita.split('-').reverse().join('/') : '') + ', onde medimos o telhado, a direção e as sombras.'
      : 'O sistema foi calculado a partir do seu consumo de energia. Os valores serão confirmados na visita técnica, quando medimos o telhado, a direção e as sombras.'));
    paragrafo('Ficamos à disposição para tirar dúvidas e ajustar o que for preciso.');
    y += 4; fonte(10, 'bold'); pdf.text(cfg.empresa, M, y); y += 5; fonte(10, 'normal'); pdf.text(cfg.telefone, M, y); y += 12;
    // sumário
    fonte(12, 'bold', AZUL); pdf.text('O que está nesta proposta', M, y); y += 7;
    const itens = ['Sobre a ' + cfg.empresa, 'Estudo do local', 'Sistema proposto', 'Investimento e economia', 'Condições', 'Garantias', 'Aceite'];
    const pagSumario = pdf.getNumberOfPages(), ySumario = [];
    itens.forEach((t, i) => { fonte(10, 'normal'); pdf.text((i + 1) + '. ' + t, M + 4, y); ySumario.push(y); y += 6; });
    y += 4;

    /* 1. Sobre */
    titulo('Sobre a ' + cfg.empresa);
    paragrafo(cfg.apresentacao);

    /* 2. Estudo do local */
    titulo('Estudo do local', 40);
    const est = R.est;
    tabelaId([
      ['Local', [v.endereco, R.lat.toFixed(5) + ', ' + R.lon.toFixed(5)].filter(Boolean).join(' · ')],
      ['Telhado', [tel.tipo, tel.incl != null ? num(tel.incl, 0) + '° de inclinação' : null, tel.az != null ? 'voltado para o ' + direcao(tel.az) : null].filter(Boolean).join(', ') || 'a confirmar'],
      ['Sombra no ano', !visitaFeita ? 'a medir na visita técnica' : est.perdaAnual >= 0.5 ? 'cerca de ' + num(est.perdaAnual, 1) + '% de perda (obstáculos medidos na visita)' : 'sem perda relevante pelos obstáculos medidos'],
      ['Aproveitamento da posição', tel.incl != null && tel.az != null ? num(est.aproveitamento, 0) + '% da melhor posição para este local' : 'calculado com o telhado voltado para o ' + (R.lat < 0 ? 'norte' : 'sul') + ' e ' + num(R.incl, 0) + '° de inclinação; confirmar na visita'],
      dim.agua2 && R.n ? ['Duas águas', (R.n - Math.min(dim.agua2.placas, R.n)) + ' placas voltadas para o ' + direcao(R.az) + ' e ' + Math.min(dim.agua2.placas, R.n) + ' para o ' + direcao(dim.agua2.az) + ' (' + num(dim.agua2.incl, 0) + '°), com ' + num(dim.agua2.aproveitamento, 0) + '% da melhor posição. A geração já soma as duas.'] : null,
      ['Sol do local', R.comNASA ? 'média de mais de 20 anos da NASA (' + num(dim.hspChao, 2) + ' kWh/m² por dia no chão; ' + num(dim.hspPlano, 2) + ' no plano do telhado)' : num(dim.hsp, 1) + ' horas de sol pleno por dia (média)']
    ].filter(Boolean));
    // fotos do local (até 4, depois da capa)
    const fotosLocal = fotos.slice(fotos.length > 1 ? 1 : 0, 5);
    if (fotosLocal.length) {
      const cw = (LW - 6) / 2, ch = 52;
      cabe(ch + 12); fonte(9.5, 'bold', AZUL); pdf.text('Fotos do local', M, y); y += 3;
      for (let i = 0; i < fotosLocal.length; i += 2) {
        cabe(ch + 10);
        for (let k = 0; k < 2 && i + k < fotosLocal.length; k++) {
          const x = M + k * (cw + 6); let url = null;
          try { url = await G.D.blobParaDataURL(fotosLocal[i + k].blob); } catch (e) { url = null; }
          pdf.setFillColor(...CINZA); pdf.rect(x, y, cw, ch, 'F'); if (url) await imagemCaixa(url, x, y, cw, ch);
          if (fotosLocal[i + k].legenda) { fonte(8.5, 'normal', SUAVE); pdf.text(pdf.splitTextToSize(fotosLocal[i + k].legenda, cw), x, y + ch + 4); }
        }
        y += ch + 9;
      }
    }
    const desenho = window.Orcamento.desenharTelhado(v, 1000);
    if (desenho) {
      const sobra = H - 20 - y - 18, altD = sobra >= 62 ? Math.min(80, sobra) : 80;
      if (sobra < 62) cabe(90);
      fonte(9.5, 'bold', AZUL); pdf.text('Telhado visto de cima, com as placas que cabem', M, y); y += 3;
      const h = await imagemCaixa(desenho.url, M, y, LW, altD); y += Math.max(h, 50) + 6;
    }

    /* 3. Sistema proposto */
    titulo('Sistema proposto', 70);
    subtitulo('Informações do sistema', 70);
    tabelaId([
      ['Potência instalada', num(R.kwp, 2) + ' kWp', true],
      ['Quantidade de placas', String(R.n)],
      ['Potência de cada placa', num(R.pl.w, 0) + ' W']].concat(v.modulo ? [['Modelo da placa', v.modulo]] : []).concat([
      ['Inversor', dim.micro ? dim.micro.qtd + ' microinversores' + (semMicro(v.inversorModelo) ? ' (' + semMicro(v.inversorModelo) + ')' : ' de ' + num(dim.micro.w, 0) + ' W') + ', até ' + dim.micro.porMicro + ' placas em cada' : v.inversorModelo || (dim.inversorKw ? 'cerca de ' + num(dim.inversorKw, Number.isInteger(dim.inversorKw) ? 0 : 1) + ' kW (definido no projeto)' : 'definido no projeto')],
      ['Estrutura de fixação', tel.tipo ? 'para telhado ' + tel.tipo.toLowerCase() : 'conforme o telhado'],
      ['Consumo compensável por ano', num(f.compensavelAno, 0) + ' kWh'],
      ['Geração prevista por ano', num(f.geracaoAno, 0) + ' kWh', true],
      ['Atendimento', num(f.atendimento, 0) + '% do consumo compensável'],
      ['CO2 que deixa de ser emitido', 'cerca de ' + num(f.co2Ano, 0) + ' kg por ano'],
      ['Área ocupada no telhado', 'cerca de ' + num(R.area, 1) + ' m²']
    ]));
    subtitulo('Geração mês a mês', 100);
    tabela(['Mês', 'Consumo compensável (kWh)', 'Geração prevista (kWh)', 'Atendimento', 'Crédito acumulado (kWh)'],
      f.meses.map((x, i) => [MESES[i], num(x.compensavel, 0), num(x.geracao, 0), x.atendimento != null ? num(x.atendimento, 0) + '%' : '—', num(x.credito, 0)])
        .concat([['Ano', num(f.compensavelAno, 0), num(f.geracaoAno, 0), num(f.atendimento, 0) + '%', '']]), [14, 30, 28, 22, 28], true);
    paragrafo('Consumo compensável é o consumo do mês menos o mínimo que a distribuidora cobra pela ligação (' + dim.minimo + ' kWh na ligação ' + { mono: 'monofásica', bi: 'bifásica', tri: 'trifásica' }[dim.lig] + '). A energia que sobra num mês vira crédito para os meses seguintes.' + (R.consumoPorMes ? '' : ' O consumo de cada mês foi considerado igual à média informada.'), 8.5, SUAVE);
    subtitulo('Consumo e geração ao longo do ano', 95);
    await imagemCaixa(grafico(f), M, y, LW, 80); y += 84;
    subtitulo('Equipamentos e serviço', 60);
    const tipoTel = (v.telhado || {}).tipo || '';
    const estrutura = /Cerâmica/.test(tipoTel) ? 'Ganchos de aço inox presos nos caibros, por baixo das telhas, e trilhos de alumínio. As telhas são recolocadas e vedadas.'
      : /Fibrocimento/.test(tipoTel) ? 'Parafusos estruturais com vedação de borracha presos nas terças, e trilhos de alumínio.'
      : /Metálico/.test(tipoTel) ? 'Fixação de alumínio na própria telha metálica, com vedação, sem furar a estrutura de baixo.'
      : /Laje|Solo/.test(tipoTel) ? 'Estrutura de alumínio com a inclinação certa para o local, presa com chumbadores.'
      : 'Estrutura de alumínio e aço inox própria para o tipo de telhado.';
    const invTxt = dim.micro ? dim.micro.qtd + ' microinversores' + (semMicro(v.inversorModelo) ? ' ' + semMicro(v.inversorModelo) : '') + ', cada um com até ' + dim.micro.porMicro + ' placas. Se uma placa tiver sombra, as outras continuam gerando normalmente.'
      : (v.inversorModelo ? maiuscula(v.inversorModelo) : 'Inversor' + (dim.inversorKw ? ' de cerca de ' + num(dim.inversorKw, Number.isInteger(dim.inversorKw) ? 0 : 1) + ' kW' : '')) + '. Transforma a energia das placas na energia usada na casa e desliga sozinho se faltar luz da rede.';
    tabelaId([
      ['Placas solares', R.n + (R.n === 1 ? ' placa de ' : ' placas de ') + num(R.pl.w, 0) + ' W' + (v.modulo ? ' (' + v.modulo + ')' : '') + ', com selo do Inmetro.'],
      ['Inversor', invTxt],
      ['Acompanhamento', 'Pelo celular, no aplicativo ' + (appMonitor(v.inversorModelo) || 'do fabricante do inversor') + ': geração de cada dia, mês e ano, e aviso se o sistema parar.'],
      ['Estrutura de fixação', estrutura],
      ['Proteções', protecoes(v, dim)],
      ['Serviço', 'Projeto, pedido de ligação na distribuidora, instalação e configuração do acompanhamento pela equipe da ' + cfg.empresa + '.']
    ], 46);
    // Dados técnicos, quando a folha da placa ou do inversor foi preenchida no projeto elétrico
    {
      const e = v.eletrico || {}, linhas = [];
      let el = null; try { el = window.Eletrico ? window.Eletrico.calcular(window.Eletrico.entrada(v)) : null; } catch (err) { el = null; }
      if (e.voc || e.isc) {
        const ef = R.pl.w / (R.pl.comp * R.pl.larg * 1000) * 100;
        linhas.push(['Placa', [num(R.pl.w, 0) + ' W', num(R.pl.comp, 2) + ' × ' + num(R.pl.larg, 2) + ' m', 'eficiência de cerca de ' + num(ef, 1) + '%', e.voc ? 'Voc ' + num(e.voc, 1) + ' V' : null, e.isc ? 'Isc ' + num(e.isc, 1) + ' A' : null].filter(Boolean).join(' · ')]);
      }
      if (!dim.micro && (e.invVmax || e.mpptMin)) linhas.push(['Inversor', [el && el.pCA ? num(el.pCA, 1) + ' kW' : null, e.nMppt ? e.nMppt + (e.nMppt === 1 ? ' entrada MPPT' : ' entradas MPPT') : null, e.mpptMin && e.mpptMax ? 'faixa de ' + num(e.mpptMin, 0) + ' a ' + num(e.mpptMax, 0) + ' V' : null, e.invVmax ? 'até ' + num(e.invVmax, 0) + ' V CC' : null, el ? (el.fases === 'tri' ? 'saída trifásica 380 V' : 'saída monofásica 220 V') : null].filter(Boolean).join(' · ')]);
      if (el && el.arranjo) linhas.push(['Ligação das placas', el.arranjo.entradas.map((en, i) => 'entrada ' + (i + 1) + ': ' + (en.strings > 1 ? en.strings + ' × ' : '') + en.placas + ' placas em série').join('; ') + '.']);
      if (linhas.length) { subtitulo('Dados técnicos', 40); tabelaId(linhas, 46); }
    }

    /* 4. Investimento */
    titulo('Investimento e economia', 80);
    if (f.contaSem != null) paragrafo('Os valores da conta são estimados com a tarifa de ' + brl(R.tarifa, 2) + ' por kWh (com impostos) e podem mudar com os reajustes da distribuidora.', 9, SUAVE);
    const linhasInv = [];
    if (f.contaSem != null) {
      // dois quadros lado a lado: sem e com o sistema
      cabe(44);
      const bw2 = (LW - 6) / 2;
      [[M, 'SEM O SISTEMA', f.contaSem, [201, 42, 42]], [M + bw2 + 6, 'COM O SISTEMA', f.contaCom, [47, 158, 68]]].forEach(([x, rot, val, cor]) => {
        pdf.setFillColor(...cor); pdf.rect(x, y, bw2, 8, 'F');
        fonte(9.5, 'bold', [255, 255, 255]); pdf.text(rot, x + bw2 / 2, y + 5.5, { align: 'center' });
        pdf.setFillColor(...CINZA); pdf.rect(x, y + 8, bw2, 28, 'F');
        fonte(8.5, 'normal', SUAVE); pdf.text('Conta de luz por ano', x + bw2 / 2, y + 14, { align: 'center' });
        fonte(17, 'bold', AZUL); pdf.text(brl(val), x + bw2 / 2, y + 23, { align: 'center' });
        fonte(9, 'normal'); pdf.text('média de ' + brl(val / 12) + ' por mês', x + bw2 / 2, y + 30.5, { align: 'center' });
      });
      y += 42;
      linhasInv.push(['Economia por ano', brl(f.economiaAno) + ' (média de ' + brl(f.economiaAno / 12) + ' por mês)' + (f.economiaAnoSeguinte > f.economiaAno * 1.01 ? ' no 1º ano, e cerca de ' + brl(f.economiaAnoSeguinte, 0) + ' do 2º ano em diante, com o crédito que sobra no verão' : ''), true]);
    }
    if (R.investimento) {
      linhasInv.push(['Investimento total', brl(R.investimento), true]);
      if (f.kwhGerado) linhasInv.push(['Custo de cada kWh gerado', brl(f.kwhGerado, 4) + ' (investimento dividido pela geração de 25 anos), contra ' + brl(R.tarifa, 2) + ' que você paga hoje na conta']);
      if (f.retornoAnos != null) linhasInv.push(['Retorno do investimento', 'cerca de ' + num(f.retornoAnos, 1) + ' anos', true]);
      else if (R.investimento > 0 && f.economiaAno != null) linhasInv.push(['Retorno do investimento', 'mais de 25 anos', true]);
      if (f.economia25 != null) linhasInv.push(['Economia em 25 anos', 'cerca de ' + brl(f.economia25, 0)]);
      if (f.total25Sem != null && f.total25Com != null) linhasInv.push(['Gasto com energia em 25 anos', 'sem o sistema, cerca de ' + brl(f.total25Sem, 0) + ' em contas de luz; com o sistema, cerca de ' + brl(f.total25Com, 0) + ', já contando o investimento']);
      if (f.tir != null && f.tir < 200) linhasInv.push(['Rendimento do investimento', 'cerca de ' + num(f.tirMes, 1) + '% ao mês (' + num(f.tir, 0) + '% ao ano), pela economia na conta em 25 anos']);
    }
    if (linhasInv.length) tabelaId(linhasInv, 78);
    else paragrafo('Investimento e economia a informar.');
    if (f.fluxo && f.fluxo.length) {
      cabe(78); fonte(9.5, 'bold', AZUL); pdf.text('Retorno ao longo de 25 anos', M, y); y += 3;
      await imagemCaixa(graficoRetorno(f), M, y, LW, 62); y += 66;
      paragrafo('Barras em laranja: o investimento ainda não voltou. Barras em verde: o que o sistema já economizou além do valor investido.', 8.5, SUAVE);
    }
    paragrafo(cfg.fioB > 0 ? 'A conta com o sistema já inclui cerca de ' + brl(f.fioBAno, 0) + ' por ano da parte do uso da rede (Fio B) que a distribuidora cobra sobre a energia compensada, pela Lei 14.300/2022. Essa parte é de 60% em 2026, 75% em 2027 e 90% em 2028. De 2029 em diante a regra ainda será definida pela ANEEL, e o retorno considera o caso mais cauteloso (100%).' : 'Desde 2023 a distribuidora cobra uma parte do uso da rede (Fio B) sobre a energia compensada, pela Lei 14.300/2022: 60% em 2026, 75% em 2027 e 90% em 2028. Esse valor não entrou na conta, então a economia real fica um pouco menor que a mostrada.', 8.5, SUAVE);
    subtitulo('Premissas do cálculo', 50);
    tabelaId([
      ['Consumo', (R.consumoPorMes ? 'conta de luz mês a mês informada' : 'média de ' + num(v.consumo, 0) + ' kWh por mês em todos os meses') + (v.consumoExtra > 0 ? ', mais ' + num(v.consumoExtra, 0) + ' kWh por mês de aumento previsto' + (v.consumoExtraMotivo ? ' (' + v.consumoExtraMotivo + ')' : '') : '')],
      ['Tarifa', R.tarifa ? brl(R.tarifa, 2) + ' por kWh, com impostos' : 'não informada'],
      ['Sol do local', R.comNASA ? 'média de mais de 20 anos da NASA, no plano do telhado' : num(dim.hsp, 1) + ' horas de sol pleno por dia'],
      ['Rendimento do sistema', dim.rendimentoMes ? num(Math.min(...dim.rendimentoMes) * 100, 0) + '% a ' + num(Math.max(...dim.rendimentoMes) * 100, 0) + '%, conforme o calor de cada mês' : '78% (perdas no inversor, cabos, sujeira e calor)'],
      ['Sombra', !visitaFeita ? 'a medir na visita técnica' : R.est.perdaAnual >= 0.5 ? 'perda de ' + num(R.est.perdaAnual, 1) + '% no ano, já descontada' : 'sem perda relevante pelos obstáculos medidos'],
      ['Créditos de energia', 'o que sobra num mês abate os meses seguintes; o que sobra no fim do ano é usado no ano seguinte (o crédito vale 5 anos)'],
      ['Perda das placas', num(cfg.degradacao, 1) + '% ao ano'],
      ['Reajuste da tarifa', cfg.reajuste > 0 ? num(cfg.reajuste, 1) + '% ao ano' : 'sem reajuste (tarifa de hoje)'],
      ['Uso da rede (Fio B)', cfg.fioB > 0 ? brl(cfg.fioB, 2) + ' por kWh compensado hoje, subindo até 2028 (depois, 100% no cálculo)' : 'não incluído']
    ], 52);
    subtitulo('Formas de pagamento', 30);
    paragrafo(cfg.pagamento);
    if (R.investimento) {
      const ecoMes = f.economiaAno != null ? f.economiaAno / 12 : null;
      const linhasPag = [['Pagamento à vista', brl(R.investimento), true]];
      (f.parcelas || []).forEach(p => linhasPag.push(['Financiado em ' + p.meses + ' meses', p.meses + ' parcelas de cerca de ' + brl(p.parcela) + (ecoMes ? (p.parcela <= ecoMes ? ', menos que a economia média de ' + brl(ecoMes, 0) + ' por mês' : ', contra economia média de ' + brl(ecoMes, 0) + ' por mês') : '')]));
      tabelaId(linhasPag, 78);
      if (f.parcelas && f.parcelas.length) paragrafo('Simulação com juros de ' + num(f.taxaFin, 2) + '% ao mês. A condição final depende da análise do banco.', 8.5, SUAVE);
    }

    /* 5. Condições */
    titulo('Condições', 50);
    subtitulo('Itens não incluídos');
    lista(String(cfg.naoInclusos || '').split('\n').map(x => x.trim()).filter(Boolean));
    const etapas = String(cfg.etapas || '').split('\n').map(x => x.trim()).filter(Boolean);
    if (etapas.length) { subtitulo('Etapas até o sistema gerar', 20 + etapas.length * 5); lista(etapas); }
    subtitulo('Prazo');
    paragrafo(cfg.prazo);
    if (v.obsProposta && v.obsProposta.trim()) { subtitulo('Observações'); paragrafo(v.obsProposta.trim()); }
    const opcionais = String(cfg.opcionais || '').split('\n').map(x => x.trim()).filter(Boolean);
    if (opcionais.length) { subtitulo('Serviços opcionais', 20 + opcionais.length * 5); lista(opcionais); }
    subtitulo('Validade');
    paragrafo('Esta proposta vale até ' + validade + ' (' + cfg.validadeDias + ' dias). Depois disso, os valores podem ser revistos.');

    /* 6. Garantias */
    titulo('Garantias', 50);
    const gar = String(cfg.garantias || '').split('\n').map(x => x.trim()).filter(Boolean).map(x => { const i = x.indexOf(':'); return i > 0 ? [x.slice(0, i).trim(), x.slice(i + 1).trim()] : [x, '']; });
    if (gar.length) tabelaId(gar, 60);
    paragrafo('As garantias dos equipamentos são as dos fabricantes. A ' + cfg.empresa + ' acompanha o atendimento em caso de defeito.', 8.5, SUAVE);

    /* 7. Aceite */
    const dig = String(cfg.telefone || '').replace(/\D/g, ''), wa = dig.length === 10 || dig.length === 11 ? '55' + dig : (dig.length >= 12 ? dig : null);
    titulo('Aceite', wa ? 96 : 62); // aceite, assinaturas e botão do WhatsApp na mesma página
    paragrafo('Declaro que li e aceito esta proposta.');
    const ac = aceiteValido(v) ? v.aceite : null;
    cabe(ac ? 56 : 40); y += ac ? 32 : 18;
    const assE = window.Entrega && window.Entrega.assinaturaOk(cfg.assinatura) ? cfg.assinatura : null;
    if (assE && !ac) { cabe(56); y += 14; }
    if (ac) { try { pdf.addImage(ac.png, 'PNG', W - M - 72, y - 29.6, 66, 28.6); } catch (e) { /* imagem estragada: segue sem */ } }
    if (assE) { try { pdf.addImage(assE, 'PNG', M + 6, y - 29.6, 66, 28.6); } catch (e) { /* segue sem */ } }
    pdf.setDrawColor(...TEXTO); pdf.setLineWidth(0.3);
    pdf.line(M, y, M + 78, y); pdf.line(W - M - 78, y, W - M, y);
    fonte(9, 'normal'); pdf.text(cfg.empresa + (cfg.cnpj ? ' · CNPJ ' + cfg.cnpj : ''), M, y + 5); pdf.text('Cliente' + (nomeCli ? ' · ' + nomeCli : ''), W - M - 78, y + 5);
    if (ac) { fonte(7.5, 'normal', SUAVE); pdf.text('Assinado na tela do celular em ' + G.data(ac.em) + ' ' + G.hora(ac.em), W - M - 78, y + 9); fonte(9, 'normal'); }
    y += 14; pdf.text(ac ? 'Data: ' + G.data(ac.em) : 'Data: ____/____/________', M, y);
    // aceite também pelo WhatsApp da empresa (link que abre a conversa com o número da proposta)
    if (wa) {
      y += 12;
      const txt = 'Olá! Quero seguir com a proposta ' + numero + ' de energia solar.';
      const url = 'https://wa.me/' + wa + '?text=' + encodeURIComponent(txt);
      pdf.setFillColor(37, 160, 80); pdf.roundedRect(M, y - 6, 92, 10, 2, 2, 'F');
      fonte(10, 'bold', [255, 255, 255]); pdf.text('Aceitar ou tirar dúvidas pelo WhatsApp', M + 46, y, { align: 'center' });
      pdf.link(M, y - 6, 92, 10, { url });
      // QR code do mesmo link, para quem imprimir a proposta (desenhado em quadradinhos, fica nítido)
      let qrOk = false;
      try {
        const qrf = await carregarQR();
        if (qrf) {
          const q = qrf(0, 'M'); q.addData(url); q.make();
          const n = q.getModuleCount(), lado = 26, c = lado / n, qx = W - M - lado, qy = y - 8;
          pdf.setFillColor(255, 255, 255); pdf.rect(qx - 1.5, qy - 1.5, lado + 3, lado + 3, 'F');
          pdf.setFillColor(0, 0, 0);
          for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) pdf.rect(qx + k * c, qy + r * c, c + 0.02, c + 0.02, 'F');
          pdf.link(qx, qy, lado, lado, { url });
          fonte(8.5, 'normal', SUAVE); pdf.text(pdf.splitTextToSize('Toque no botão ou aponte a câmera do celular para o código ao lado para falar com a ' + cfg.empresa + ' no ' + cfg.telefone + '.', LW - 96 - lado - 4), M + 96, y - 2);
          qrOk = true; y += 18;
        }
      } catch (e) { console.warn('QR code não entrou na proposta', e); }
      if (!qrOk) { fonte(8.5, 'normal', SUAVE); pdf.text(pdf.splitTextToSize('Toque no botão para falar com a ' + cfg.empresa + ' no ' + cfg.telefone + '.', LW - 96), M + 96, y - 2); }
    }

    // números de página no sumário, com pontilhado
    pdf.setPage(pagSumario);
    ySumario.forEach((yy, i) => {
      if (paginas[i] == null) return;
      fonte(10, 'normal', SUAVE);
      pdf.setLineDashPattern([0.4, 1.2], 0); pdf.setDrawColor(170, 178, 190); pdf.setLineWidth(0.3);
      pdf.line(M + 4 + pdf.getTextWidth((i + 1) + '. ' + itens[i]) + 3, yy - 1, W - M - 10, yy - 1);
      pdf.setLineDashPattern([], 0);
      pdf.text(String(paginas[i]), W - M, yy, { align: 'right' });
    });
    const n = pdf.getNumberOfPages();
    for (let i = 2; i <= n; i++) { pdf.setPage(i); rodape(); fonte(8, 'normal', SUAVE); pdf.text(i + ' / ' + n, W - M, H - 9, { align: 'right' }); }
    return pdf;
  }

  /* ---------- Número da proposta ---------- */
  function numerar(v, R) {
    // gerar de novo a mesma proposta (mesmas placas, valor e tarifa) não cria versão nova
    const ult = (v.propostas || []).slice(-1)[0];
    if (v.propostaNum && ult && R && ult.num === v.propostaNum && ult.placas === R.n && (ult.investimento || null) === (R.investimento || null) && (ult.tarifa || null) === (R.tarifa || null) && (ult.consumo || null) === (v.consumo || null)) return false;
    if (!v.propostaNum) {
      const ano = new Date().getFullYear(), seq = G.D.ler('propostaSeq', { ano, n: 0 });
      const n = seq.ano === ano ? seq.n + 1 : 1;
      G.D.gravar('propostaSeq', { ano, n });
      v.propostaNum = ano + '-' + String(n).padStart(3, '0'); v.propostaVersao = 1;
    } else v.propostaVersao = (v.propostaVersao || 1) + 1;
    return true;
  }

  $('edProposta').onclick = async () => {
    const b = $('edProposta'), v = G.visita;
    if (!G.visitaReal) return;
    b.disabled = true; b.textContent = 'Gerando…'; $('edPropInfo').textContent = '';
    try {
      const R = numeros(v);
      if (!R.n || !R.fin) throw new Error(semNumeros(v, R));
      // histórico das propostas geradas (número, versão, data, potência e valor), para lembrar o que foi mandado
      const item = { num: null, versao: null, em: Date.now(), kwp: R.kwp, placas: R.n, investimento: R.investimento || null, tarifa: R.tarifa || null, consumo: v.consumo || null };
      if (numerar(v, R)) v.propostas = (v.propostas || []).concat([Object.assign(item, { num: v.propostaNum, versao: v.propostaVersao })]).slice(-20);
      else v.propostas[v.propostas.length - 1].em = item.em;
      await G.salvarVisita(true);
      const pdf = await gerar(v);
      const nome = 'Proposta-' + v.propostaNum + (v.propostaVersao > 1 ? '-v' + v.propostaVersao : '') + '-' + (v.cliente || 'cliente').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.pdf';
      const r = await window.Visitas.compartilharOuBaixar(pdf.output('blob'), nome, 'Proposta comercial');
      $('edPropInfo').textContent = (r === 'compartilhado' ? 'Proposta compartilhada.' : r === 'baixado' ? 'Proposta salva em Downloads: ' + nome : '') + ' Número ' + v.propostaNum + ', versão ' + v.propostaVersao + '.';
      if (r !== 'cancelado' && (!v.situacao || v.situacao === 'visitar' || v.situacao === 'orcar')) {
        const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'btn sec'; bt.textContent = 'Marcar como orçamento enviado';
        bt.onclick = async () => { v.situacao = 'enviado'; await G.salvarVisita(true); if ($('edSituacao')) $('edSituacao').value = 'enviado'; bt.remove(); botaoRetorno(); G.aviso('Situação: orçamento enviado'); };
        $('edPropInfo').append(' ', bt);
      }
      if (v.aceite && !aceiteValido(v)) $('edPropInfo').append(' O aceite assinado era da versão ' + v.aceite.versao + '; esta versão precisa de nova assinatura.');
      historico(v); botaoAceite();
    } catch (e) { console.error(e); $('edPropInfo').textContent = 'Não consegui gerar a proposta: ' + e.message; }
    b.disabled = false; b.textContent = 'Gerar proposta comercial (PDF)';
  };

  /* ---------- Mostrar ao cliente: os números grandes na tela, para apresentar na visita ---------- */
  function mostrarCliente() {
    const v = G.visita; if (!G.visitaReal) return;
    const R = numeros(v), f = R.fin, cfg = R.cfg, box = $('telaCliente');
    if (!R.n || !f) { G.aviso('Não dá para mostrar: ' + semNumeros(v, R) + '.'); return; }
    const c = (rot, val, sub, cls) => '<div class="tc-card' + (cls ? ' ' + cls : '') + '"><span>' + rot + '</span><b>' + val + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>';
    let img = ''; try { img = '<img class="tc-graf" alt="Consumo e geração mês a mês" src="' + grafico(f, 1100, 480) + '">'; } catch (e) { img = ''; }
    const cards = [
      c('Seu sistema', num(R.kwp, 2) + ' kWp', R.n + ' placas de ' + num(R.pl.w, 0) + ' W'),
      c('Gera por mês', num(f.geracaoAno / 12, 0) + ' kWh', 'média do ano · ' + num(f.atendimento, 0) + '% do consumo compensável'),
      f.contaSem != null ? c('Conta de luz hoje', brl(f.contaSem / 12, 0), 'por mês, em média', 'tc-ruim') : '',
      f.contaCom != null ? c('Com o sistema', brl(f.contaCom / 12, 0), 'por mês, em média', 'tc-bom') : '',
      f.economiaAno != null ? c('Economia por ano', brl(f.economiaAno, 0), f.economia25 != null ? 'cerca de ' + brl(f.economia25, 0) + ' em 25 anos' : '', 'tc-bom') : '',
      R.investimento ? c('Investimento', brl(R.investimento, 0), f.retornoAnos != null ? 'volta em cerca de ' + num(f.retornoAnos, 1) + ' anos' : '') : '',
      ...(f.parcelas || []).slice(0, 2).map(pc => c('Financiado em ' + pc.meses + ' meses', brl(pc.parcela, 0) + ' por mês', f.economiaAno != null ? 'economia de ' + brl(f.economiaAno / 12, 0) + ' por mês' : ''))
    ].join('');
    box.innerHTML = '<div class="tc-topo"><div><b>' + G.esc(cfg.empresa) + '</b><small>Energia solar para ' + G.esc(String(v.cliente || '').replace(/\s*\(opção [A-Z]\)\s*$/i, '') || 'você') + '</small></div><button type="button" class="tc-fechar" id="tcFechar" aria-label="Fechar">×</button></div>' +
      '<div class="tc-cards">' + cards + '</div>' + img +
      '<p class="tc-nota">Valores estimados ' + (R.tarifa ? 'com a tarifa de ' + brl(R.tarifa, 2) + ' por kWh e ' : 'com ') + 'o sol médio do local. A proposta em PDF traz o estudo completo.</p>';
    box.hidden = false; G.armarVoltar && G.armarVoltar();
    const origem = document.activeElement;
    $('tcFechar').onclick = () => { box.hidden = true; if (origem && origem.focus) origem.focus(); };
    box.scrollTop = 0; setTimeout(() => $('tcFechar').focus(), 50);
  }
  // mensagem curta para mandar junto com o PDF no WhatsApp (sem o nome do cliente colado no texto)
  function mensagemProposta(v) {
    const R = numeros(v), f = R.fin, cfg = R.cfg;
    if (!R.n || !f) throw new Error(semNumeros(v, R));
    const L = ['Olá! Segue a proposta' + (v.propostaNum ? ' ' + v.propostaNum : '') + ' do seu sistema de energia solar:'];
    L.push('• Sistema de ' + num(R.kwp, 2) + ' kWp (' + R.n + (R.n === 1 ? ' placa' : ' placas') + ')');
    L.push('• Gera cerca de ' + num(f.geracaoAno / 12, 0) + ' kWh por mês');
    if (f.contaSem != null && f.contaCom != null) L.push('• Conta de luz: de cerca de ' + brl(f.contaSem / 12, 0) + ' para cerca de ' + brl(f.contaCom / 12, 0) + ' por mês');
    if (R.investimento) L.push('• Investimento de ' + brl(R.investimento, 0) + (f.retornoAnos != null ? ', que volta em cerca de ' + num(f.retornoAnos, 1) + ' anos' : ''));
    (f.parcelas || []).slice(0, 1).forEach(pc => L.push('• Ou financiado em ' + pc.meses + ' parcelas de cerca de ' + brl(pc.parcela, 0)));
    L.push('', 'A proposta completa está no PDF. Qualquer dúvida, é só chamar.', cfg.empresa + ' · ' + cfg.telefone);
    return L.join('\n');
  }
  if ($('edMsgProp')) $('edMsgProp').onclick = async () => {
    if (!G.visitaReal) return;
    let t; try { t = mensagemProposta(G.visita); } catch (e) { G.aviso('Não dá para montar a mensagem: ' + e.message + '.'); return; }
    try { await navigator.clipboard.writeText(t); G.aviso('Mensagem copiada. Cole no WhatsApp junto com o PDF.'); }
    catch (e) { await G.dialogo({ titulo: 'Mensagem da proposta', html: '<textarea rows="10" readonly style="width:100%">' + G.esc(t) + '</textarea>', botoes: [{ txt: 'Fechar', v: true }] }); }
  };
  // retorno ao cliente depois de mandar a proposta (aparece com a situação "Orçamento enviado")
  function botaoRetorno() {
    const mostra = !!(G.visitaReal && G.visita.situacao === 'enviado' && G.visita.propostaNum);
    const b = $('edMsgRetorno'); if (b) b.hidden = !mostra;
    const a = $('edAgendaRetorno'); if (a) a.hidden = !(mostra && (G.visita.propostas || []).length);
  }
  if ($('edAgendaRetorno')) $('edAgendaRetorno').onclick = async () => {
    const v = G.visita; if (!G.visitaReal) return;
    const txt = window.Desempenho.icsRetorno(v, O.dadosProposta()); if (!txt) return;
    const nome = 'retorno-' + (v.cliente || 'cliente').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.ics';
    const r = await window.Visitas.compartilharOuBaixar(new Blob([txt], { type: 'text/calendar' }), nome, 'Retorno da proposta');
    if (r === 'baixado') G.aviso('Lembrete de retorno salvo em Downloads (' + window.Desempenho.diaRetorno(v.propostas.slice(-1)[0].em).split('-').reverse().join('/') + '). Abra o arquivo para pôr na agenda.');
  };
  if ($('edMsgRetorno')) {
    $('edMsgRetorno').onclick = async () => {
      const v = G.visita; if (!G.visitaReal) return; const cfg = O.dadosProposta();
      const t = 'Olá! Tudo bem? Passando para saber se ficou alguma dúvida sobre a proposta de energia solar' + (v.propostaNum ? ' (' + v.propostaNum + ')' : '') + ' que mandei. Se quiser, eu atualizo os valores e a gente conversa.\n' + cfg.empresa + ' · ' + cfg.telefone;
      try { await navigator.clipboard.writeText(t); G.aviso('Mensagem copiada. Cole no WhatsApp do cliente.'); }
      catch (e) { await G.dialogo({ titulo: 'Mensagem de retorno', html: '<textarea rows="6" readonly style="width:100%">' + G.esc(t) + '</textarea>', botoes: [{ txt: 'Fechar', v: true }] }); }
    };
    G.aoMudar(() => botaoRetorno());
    if ($('edSituacao')) $('edSituacao').addEventListener('change', () => setTimeout(botaoRetorno, 0));
  }
  if ($('edMostrar')) {
    $('edMostrar').onclick = mostrarCliente;
    G.aoVoltar(() => { const b = $('telaCliente'); if (b && !b.hidden) { b.hidden = true; return true; } return false; }, true);
  }

  /* ---------- Aceite assinado na tela (vale só para a versão assinada) ---------- */
  function aceiteValido(v) {
    const a = v && v.aceite;
    return !!(a && v.propostaNum && a.num === v.propostaNum && a.versao === (v.propostaVersao || 1) && window.Entrega && window.Entrega.assinaturaOk(a.png));
  }
  function botaoAceite() {
    const b = $('edAceitar'); if (!b) return;
    const v = G.visita; b.hidden = !(G.visitaReal && v.propostaNum);
    if (b.hidden) return;
    b.textContent = aceiteValido(v) ? 'Aceite assinado (refazer)' : 'Cliente aceitou: assinar na tela';
  }
  if ($('edAceitar')) {
    $('edAceitar').onclick = async () => {
      const v = G.visita; if (!G.visitaReal || !v.propostaNum || !window.Entrega) return;
      const ver = v.propostaVersao || 1;
      const r = await window.Entrega.pad('Aceite da proposta', 'Proposta ' + v.propostaNum + ', versão ' + ver + '. Peça para o cliente assinar com o dedo. A assinatura sai no aceite desta versão; se os valores mudarem, a versão nova precisa de nova assinatura.', aceiteValido(v));
      if (r === 'apagar') { delete v.aceite; await G.salvarVisita(true); G.aviso('Aceite apagado.'); }
      else if (r === 'vazia') G.aviso('Nada assinado: o aceite não foi salvo.');
      else if (window.Entrega.assinaturaOk(r)) {
        v.aceite = { png: r, em: Date.now(), num: v.propostaNum, versao: ver };
        await G.salvarVisita(true);
        $('edPropInfo').textContent = 'Aceite assinado. Gere a proposta de novo para sair com a assinatura (o número e a versão continuam os mesmos).';
        if (v.situacao !== 'fechado' && v.situacao !== 'instalado') {
          const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'btn sec'; bt.textContent = 'Marcar como fechado';
          bt.onclick = async () => { v.situacao = 'fechado'; await G.salvarVisita(true); if ($('edSituacao')) $('edSituacao').value = 'fechado'; bt.remove(); G.aviso('Situação: fechado'); };
          $('edPropInfo').append(' ', bt);
        }
      }
      botaoAceite();
    };
    G.aoMudar(() => botaoAceite());
  }
  function historico(v) {
    let el = document.getElementById('edPropHist');
    if (!el) { el = document.createElement('p'); el.id = 'edPropHist'; el.className = 'nota'; $('edPropInfo').after(el); }
    const l = (v.propostas || []).slice().reverse().slice(0, 5);
    el.innerHTML = l.length ? 'Propostas geradas:<br>' + l.map(p => G.esc(p.num + ' v' + p.versao) + ' · ' + new Date(p.em).toLocaleDateString('pt-BR') + ' · ' + num(p.kwp, 2) + ' kWp' + (p.investimento ? ' · ' + brl(p.investimento, 0) : '')).join('<br>') : '';
  }

  /* ---------- Resumo da proposta em 1 página (para mandar rápido) ---------- */
  async function gerarResumo(v) {
    const { jsPDF } = await window.Relatorio.carregarJsPDF();
    const R = numeros(v), cfg = R.cfg, f = R.fin;
    if (!R.n) throw new Error(semNumeros(v, R));
    if (!f) throw new Error('falta o consumo médio do cliente');
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
    pdf.setProperties({ title: 'Resumo da proposta – energia solar – ' + (v.cliente || 'cliente'), subject: 'Resumo da proposta de energia solar', author: cfg.empresa, creator: 'Giba Sol' });
    try { pdf.setLanguage('pt-BR'); } catch (e) { /* versão antiga */ }
    const W = 210, H = 297, M = 16, LW = W - 2 * M;
    const fonte = (tam, peso, cor) => { pdf.setFont('helvetica', peso || 'normal'); pdf.setFontSize(tam); pdf.setTextColor(...(cor || TEXTO)); };
    const imagem = async (url, x, yy, w, h) => {
      const d = await new Promise(ok => { const i = new Image(); i.onload = () => ok(i.naturalWidth > 0 ? [i.naturalWidth, i.naturalHeight] : null); i.onerror = () => ok(null); i.src = url; });
      if (!d) return 0; const e = Math.min(w / d[0], h / d[1]);
      try { pdf.addImage(url, url.startsWith('data:image/png') ? 'PNG' : 'JPEG', x + (w - d[0] * e) / 2, yy + (h - d[1] * e) / 2, d[0] * e, d[1] * e, undefined, 'FAST'); } catch (err) { return 0; }
      return d[1] * e;
    };
    // topo com a logo
    pdf.setFillColor(...AZUL); pdf.rect(0, 0, W, 34, 'F');
    let comLogo = false;
    if (cfg.logo) { pdf.setFillColor(255, 255, 255); pdf.roundedRect(W - M - 28, 4, 28, 26, 2, 2, 'F'); comLogo = (await imagem(cfg.logo, W - M - 26, 6, 24, 22)) > 0; }
    if (!comLogo) { pdf.setFillColor(...AMARELO); pdf.circle(W - M - 9, 17, 8, 'F'); }
    fonte(20, 'bold', [255, 255, 255]); pdf.text(cfg.empresa.toUpperCase(), M, 16);
    fonte(10, 'normal', [220, 228, 238]); pdf.text(cfg.telefone + (cfg.email ? ' · ' + cfg.email : ''), M, 24);
    let y = 48;
    fonte(18, 'bold', AZUL); pdf.text('Resumo da proposta de energia solar', M, y); y += 7;
    fonte(11, 'normal', SUAVE); pdf.text((v.cliente ? v.cliente + ' · ' : '') + G.data(Date.now()) + (v.propostaNum ? ' · proposta ' + v.propostaNum : ''), M, y); y += 9;
    // números principais
    const dest = [[num(R.kwp, 2) + ' kWp', R.n + (R.n === 1 ? ' placa' : ' placas')], [num(f.geracaoAno / 12, 0) + ' kWh', 'geração por mês']];
    if (f.economiaAno != null) dest.push([brl(f.economiaAno / 12, 0), 'economia por mês']);
    if (f.retornoAnos != null) dest.push([num(f.retornoAnos, 1) + ' anos', 'retorno']);
    const dw = (LW - (dest.length - 1) * 4) / dest.length;
    dest.forEach(([a, b], i) => {
      const x = M + i * (dw + 4);
      pdf.setFillColor(...AZUL); pdf.rect(x, y, dw, 20, 'F'); pdf.setFillColor(...AMARELO); pdf.rect(x, y + 18.5, dw, 1.5, 'F');
      fonte(14, 'bold', [255, 255, 255]); pdf.text(a, x + dw / 2, y + 9, { align: 'center' });
      fonte(8.5, 'normal', [220, 228, 238]); pdf.text(b, x + dw / 2, y + 15, { align: 'center' });
    });
    y += 28;
    // quadro sem e com o sistema
    if (f.contaSem != null) {
      const bw = (LW - 6) / 2;
      [['SEM O SISTEMA', [201, 42, 42], f.contaSem], ['COM O SISTEMA', [47, 158, 68], f.contaCom]].forEach(([t, cor, val], i) => {
        const x = M + i * (bw + 6);
        pdf.setFillColor(...cor); pdf.rect(x, y, bw, 7, 'F'); fonte(9, 'bold', [255, 255, 255]); pdf.text(t, x + bw / 2, y + 4.8, { align: 'center' });
        pdf.setFillColor(...CINZA); pdf.rect(x, y + 7, bw, 19, 'F');
        fonte(15, 'bold', AZUL); pdf.text(brl(val / 12, 0) + ' por mês', x + bw / 2, y + 16, { align: 'center' });
        fonte(8.5, 'normal', SUAVE); pdf.text('conta de luz, ' + brl(val, 0) + ' por ano', x + bw / 2, y + 22, { align: 'center' });
      });
      y += 32;
    }
    // gráfico consumo x geração
    pdf.setFillColor(255, 255, 255); await imagem(grafico(f, 1400, 520), M, y, LW, 62); y += 66;
    // tabela curta
    const linhas = [];
    if (R.investimento) linhas.push(['Investimento à vista', brl(R.investimento)]);
    (f.parcelas || []).slice(0, 2).forEach(p => linhas.push(['Financiado em ' + p.meses + ' meses', p.meses + ' parcelas de cerca de ' + brl(p.parcela)]));
    if (f.economia25 != null) linhas.push(['Economia em 25 anos', 'cerca de ' + brl(f.economia25, 0)]);
    linhas.push(['Equipamentos', R.n + ' placas de ' + num(R.pl.w, 0) + ' W' + (v.modulo ? ' (' + v.modulo + ')' : '') + (R.dim.micro ? ' e ' + R.dim.micro.qtd + ' microinversores' : v.inversorModelo ? ', inversor ' + v.inversorModelo : '')]);
    linhas.push(['Válida até', G.data(Date.now() + (cfg.validadeDias || 15) * 864e5)]);
    for (const [a, b] of linhas) {
      fonte(9.5); const lv = pdf.splitTextToSize(b, LW - 62), h = Math.max(7.5, lv.length * 4.4 + 3.2);
      pdf.setFillColor(...CINZA); pdf.rect(M, y, 58, h, 'F'); pdf.setDrawColor(205, 212, 220); pdf.setLineWidth(0.2); pdf.rect(M, y, LW, h); pdf.line(M + 58, y, M + 58, y + h);
      fonte(9, 'bold', AZUL); pdf.text(a, M + 2, y + 5); fonte(9.5); pdf.text(lv, M + 60, y + 5); y += h;
    }
    y += 6;
    fonte(8.5, 'normal', SUAVE); pdf.text(pdf.splitTextToSize('Valores estimados com a tarifa de ' + brl(R.tarifa, 2) + ' por kWh e o sol médio do local. A proposta completa traz o estudo do local, as premissas do cálculo, as condições e as garantias.', LW), M, y); y += 10;
    // WhatsApp
    const dig = String(cfg.telefone || '').replace(/\D/g, ''), wa = dig.length === 10 || dig.length === 11 ? '55' + dig : (dig.length >= 12 ? dig : null);
    if (wa && y < H - 40) {
      const url = 'https://wa.me/' + wa + '?text=' + encodeURIComponent('Olá! Vi o resumo da proposta de energia solar' + (v.propostaNum ? ' ' + v.propostaNum : '') + ' e quero conversar.');
      pdf.setFillColor(37, 160, 80); pdf.roundedRect(M, y, 92, 10, 2, 2, 'F'); fonte(10, 'bold', [255, 255, 255]); pdf.text('Falar com a ' + cfg.empresa + ' no WhatsApp', M + 46, y + 6.5, { align: 'center' }); pdf.link(M, y, 92, 10, { url });
      try { const qrf = await carregarQR(); if (qrf) { const q = qrf(0, 'M'); q.addData(url); q.make(); const n = q.getModuleCount(), lado = 24, c = lado / n, qx = W - M - lado; pdf.setFillColor(0, 0, 0); for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) pdf.rect(qx + k * c, y - 6 + r * c, c + 0.02, c + 0.02, 'F'); pdf.link(qx, y - 6, lado, lado, { url }); } } catch (e) { /* sem QR */ }
    }
    pdf.setDrawColor(...AMARELO); pdf.setLineWidth(0.8); pdf.line(M, H - 14, W - M, H - 14);
    fonte(8, 'normal', SUAVE); pdf.text(cfg.empresa + ' · ' + cfg.telefone + ' · Resumo da proposta · ' + G.curto(v.cliente), M, H - 9);
    return pdf;
  }
  $('edResumoProp').onclick = async () => {
    const b = $('edResumoProp'), v = G.visita; if (!G.visitaReal) return;
    b.disabled = true; b.textContent = 'Gerando…'; $('edPropInfo').textContent = '';
    try {
      await G.salvarVisita(true);
      const pdf = await gerarResumo(v);
      const nome = 'Resumo-proposta-' + (v.cliente || 'cliente').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.pdf';
      const r = await window.Visitas.compartilharOuBaixar(pdf.output('blob'), nome, 'Resumo da proposta');
      $('edPropInfo').textContent = r === 'compartilhado' ? 'Resumo enviado.' : r === 'baixado' ? 'Resumo salvo em Downloads: ' + nome : '';
    } catch (e) { console.error(e); $('edPropInfo').textContent = 'Não consegui gerar o resumo: ' + e.message; }
    b.disabled = false; b.textContent = 'Resumo em 1 página (PDF)';
  };

  /* ---------- Dados da proposta (valem para todas) ---------- */
  let logoNova; // undefined = não mexeu; null = tirou; texto = nova logo
  let assNova;  // assinatura da empresa: undefined = não mexeu; null = tirou; texto = nova
  // logo reduzida (até 480 px, PNG com fundo transparente) para caber nos dados do celular
  async function lerLogo(arq) {
    const url = await G.D.blobParaDataURL(arq);
    const img = await new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => erro(new Error('não consegui abrir a imagem')); i.src = url; });
    const k = Math.min(1, 480 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  }
  async function editarDados() {
    const P = O.dadosProposta(), e = G.esc; logoNova = undefined; assNova = undefined;
    const prDados = G.dialogo({
      titulo: 'Dados da proposta comercial',
      html: `<div class="dp-ir" role="navigation" aria-label="Ir para a parte"><button type="button" data-ir="dpS1">Empresa</button><button type="button" data-ir="dpS2">Textos</button><button type="button" data-ir="dpS3">Entrega</button><button type="button" data-ir="dpS4">Cálculo e Fio B</button></div><h4 class="dp-sec" id="dpS1">Empresa</h4><div class="grade2">
        <label>Empresa<input id="dpEmpresa" value="${e(P.empresa)}"></label><label>Telefone<input id="dpTel" value="${e(P.telefone)}"></label>
        <label>CNPJ<input id="dpCnpj" value="${e(P.cnpj)}" placeholder="Opcional"></label><label>E-mail<input id="dpEmail" value="${e(P.email)}" placeholder="Opcional"></label>
        <label class="larga">Cidade<input id="dpCidade" value="${e(P.cidade)}"></label>
        <label>Responsável técnico<input id="dpResp" value="${e(P.responsavel)}" placeholder="Nome de quem assina a ART"></label><label>Registro (CREA ou CFT)<input id="dpReg" value="${e(P.registro)}" placeholder="Opcional"></label></div>
        <label>Logo da empresa (sai na capa da proposta)<input type="file" id="dpLogo" accept="image/*"></label>
        <div id="dpLogoPrev" class="logo-prev">${P.logo ? '<img src="' + e(P.logo) + '" alt="Logo atual"><button type="button" class="btn sec" id="dpLogoTirar">Tirar a logo</button>' : ''}</div>
        <label class="larga">Sua assinatura (opcional): desenhe com o dedo. Sai na proposta e no termo de entrega, sobre a linha da empresa.</label>
        <canvas id="dpAssPad" width="600" height="260" style="width:100%;height:auto;touch-action:none;background:#fff;border:1px solid #b9c3cf;border-radius:8px;display:block"></canvas>
        <p><button type="button" class="link" id="dpAssLimpar">Limpar a assinatura</button></p>
        <h4 class="dp-sec" id="dpS2">Textos da proposta</h4>
        <label>Apresentação da empresa<textarea id="dpApres" rows="4">${e(P.apresentacao)}</textarea></label>
        <label>Formas de pagamento<textarea id="dpPag" rows="3">${e(P.pagamento)}</textarea></label>
        <label>Itens não incluídos (um por linha)<textarea id="dpNao" rows="5">${e(P.naoInclusos)}</textarea></label>
        <label>Etapas até o sistema gerar (uma por linha)<textarea id="dpEtapas" rows="5">${e(P.etapas)}</textarea></label>
        <label>Prazo<textarea id="dpPrazo" rows="2">${e(P.prazo)}</textarea></label>
        <label>Serviços opcionais (um por linha; vazio = não sai na proposta)<textarea id="dpOpc" rows="3" placeholder="Ex.: Limpeza das placas a cada 6 meses">${e(P.opcionais || '')}</textarea></label>
        <h4 class="dp-sec" id="dpS3">Termo de entrega</h4>
        <label>Termo de entrega: conferências (uma por linha)<textarea id="dpConf" rows="5">${e(P.conferencias)}</textarea></label>
        <label>Termo de entrega: orientações ao cliente (uma por linha)<textarea id="dpOrient" rows="6">${e(P.orientacoes)}</textarea></label>
        <label>Garantias (uma por linha, "item: garantia")<textarea id="dpGar" rows="4">${e(P.garantias)}</textarea></label>
        <h4 class="dp-sec" id="dpS4">Cálculo, financiamento e Fio B</h4>
        <div class="grade2">
          <label>Validade (dias)<input type="number" id="dpVal" value="${P.validadeDias}"></label>
          <label>Tarifa padrão (R$/kWh)<input type="number" step="0.01" id="dpTarifa" value="${P.tarifa == null ? '' : P.tarifa}"></label>
          <label>Reajuste da tarifa (% ao ano)<input type="number" step="0.1" id="dpReaj" value="${P.reajuste}"></label>
          <label>Perda das placas (% ao ano)<input type="number" step="0.1" id="dpDeg" value="${P.degradacao}"></label>
          <label>Financiamento: juros (% ao mês)<input type="number" step="0.01" id="dpTaxa" value="${P.taxaFin == null ? '' : P.taxaFin}" placeholder="Vazio = sem simulação"></label>
          <label>Financiamento: prazos em meses<input id="dpMeses" inputmode="numeric" value="${P.mesesFin == null ? '' : e(String(P.mesesFin))}" placeholder="Ex.: 36, 48, 60"></label>
          <label>Microinversor: placas em cada<input type="number" id="dpMicroP" value="${P.microPlacas}"></label>
          <label>Microinversor: potência (W)<input type="number" id="dpMicroW" value="${P.microW}"></label>
          <label>Uso da rede / Fio B deste ano (R$ por kWh compensado)<input type="number" step="0.01" id="dpFioB" value="${P.fioB == null ? '' : P.fioB}" placeholder="Vazio = não entra"></label>
          <label>CO₂ evitado (kg por kWh)<input type="number" step="0.001" id="dpCO2" value="${P.fatorCO2}"></label>
        </div>
        <p class="nota">Fio B: em 2026, quem ligou o sistema depois de jan/2023 paga 60% do Fio B sobre a energia compensada. Em outra distribuidora isso deu cerca de R$ 0,12 por kWh. Na Celesc, a TUSD residencial de 22/08/2026 a 21/08/2027 é R$ 0,41404 por kWh sem impostos (ANEEL, REH 3.602/2026); o Fio B é só uma parte dela, então confira o valor na conta de um cliente que já tem placa. CO₂: 0,03 kg por kWh é a média recente do sistema elétrico brasileiro (MCTI, 2025). Reajuste 0 deixa o retorno pela conta simples.</p>
        <button type="button" class="btn sec" id="dpPadrao">Voltar aos textos padrão</button>`,
      botoes: [{ txt: 'Cancelar', v: false, sec: true }, { txt: 'Salvar', v: true }]
    });
    if ($('dpAssPad') && window.Entrega) {
      const cv = $('dpAssPad');
      if (window.Entrega.assinaturaOk(P.assinatura)) { const im = new Image(); im.onload = () => cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); im.src = P.assinatura; }
      const limpar = window.Entrega.ligarPad(cv, () => { assNova = 'riscou'; });
      $('dpAssLimpar').onclick = () => { limpar(); assNova = null; };
    }
    const ok = await prDados;
    if (ok && assNova === 'riscou' && $('dpAssPad')) assNova = $('dpAssPad').toDataURL('image/png');
    if (!ok) return;
    const t = (id) => ($(id) ? $(id).value.trim() : ''), nn = (id, pad) => { const x = G.lerNum($(id) ? $(id).value : null); return x == null ? pad : x; };
    const novo = { empresa: t('dpEmpresa') || P.empresa, telefone: t('dpTel') || P.telefone, cnpj: t('dpCnpj'), email: t('dpEmail'), cidade: t('dpCidade') || P.cidade, responsavel: $('dpResp') ? t('dpResp') : (P.responsavel || ''), registro: $('dpReg') ? t('dpReg') : (P.registro || ''),
      apresentacao: t('dpApres') || P.apresentacao, pagamento: t('dpPag') || P.pagamento, naoInclusos: t('dpNao'), etapas: $('dpEtapas') ? t('dpEtapas') : P.etapas, conferencias: $('dpConf') ? t('dpConf') : P.conferencias, orientacoes: $('dpOrient') ? t('dpOrient') : P.orientacoes, prazo: t('dpPrazo') || P.prazo, opcionais: $('dpOpc') ? t('dpOpc') : (P.opcionais || ''), garantias: t('dpGar'),
      validadeDias: nn('dpVal', 15), tarifa: nn('dpTarifa', null), reajuste: nn('dpReaj', 0), degradacao: nn('dpDeg', 0.5), taxaFin: nn('dpTaxa', null), mesesFin: (t('dpMeses').match(/\d+/g) || []).join(', ') || null, fioB: nn('dpFioB', null), fatorCO2: nn('dpCO2', 0.03), microPlacas: nn('dpMicroP', 4), microW: nn('dpMicroW', 2250) };
    novo.logo = logoNova === undefined ? (P.logo || null) : logoNova;
    novo.assinatura = assNova === undefined ? (P.assinatura || null) : assNova;
    G.D.gravar('proposta', novo); G.aviso('Dados da proposta salvos.'); resumoFicha();
  }
  $('btnDadosProposta').onclick = editarDados;
  // aviso na ficha quando faltam dados da empresa que saem na proposta e no projeto (CNPJ, responsável técnico, registro)
  function faltaEmpresa() {
    const el = $('edFaltaEmpresa'); if (!el) return;
    const P = O.dadosProposta(), falta = [];
    if (!String(P.cnpj || '').trim()) falta.push('CNPJ');
    if (!String(P.responsavel || '').trim()) falta.push('responsável técnico');
    if (!String(P.registro || '').trim()) falta.push('registro (CREA ou CFT)');
    el.hidden = !(G.visitaReal && falta.length);
    if (!el.hidden) el.querySelector('span').textContent = 'Para a proposta e o projeto saírem completos, falta preencher nos dados da proposta: ' + falta.join(', ') + '.';
  }
  if ($('edFaltaEmpresaBtn')) $('edFaltaEmpresaBtn').onclick = async () => { await editarDados(); faltaEmpresa(); };
  G.aoMudar(() => faltaEmpresa());
  document.addEventListener('change', async (ev) => {
    if (!ev.target || ev.target.id !== 'dpLogo' || !ev.target.files || !ev.target.files[0]) return;
    try { logoNova = await lerLogo(ev.target.files[0]); $('dpLogoPrev').innerHTML = '<img src="' + logoNova + '" alt="Logo nova"><button type="button" class="btn sec" id="dpLogoTirar">Tirar a logo</button>'; }
    catch (e) { G.aviso('Não consegui abrir essa imagem. Tente uma foto ou um PNG.'); }
  });
  document.addEventListener('click', (ev) => {
    if (ev.target && ev.target.dataset && ev.target.dataset.ir && $(ev.target.dataset.ir)) { $(ev.target.dataset.ir).scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (ev.target && ev.target.id === 'dpLogoTirar') { logoNova = null; $('dpLogoPrev').innerHTML = '<p class="nota">Sem logo: a capa usa o círculo amarelo.</p>'; if ($('dpLogo')) $('dpLogo').value = ''; return; }
    if (ev.target && ev.target.id === 'dpPadrao') {
      const P = O.PROPOSTA_PADRAO;
      const set = (id, x) => { if ($(id)) $(id).value = x == null ? '' : x; };
      set('dpApres', P.apresentacao); set('dpPag', P.pagamento); set('dpNao', P.naoInclusos); set('dpEtapas', P.etapas); set('dpConf', P.conferencias); set('dpOrient', P.orientacoes); set('dpPrazo', P.prazo); set('dpGar', P.garantias);
      set('dpVal', P.validadeDias); set('dpReaj', P.reajuste); set('dpDeg', P.degradacao); set('dpCO2', P.fatorCO2);
    }
  });

  window.Proposta = { numeros, previstoMes, semNumeros, mensagemProposta, gerar, resumoFicha, grafico, appMonitor, semMicro, direcao, carregarQR, gerarResumo };
})();
