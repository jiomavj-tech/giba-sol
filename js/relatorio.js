/* Giba Sol – relatório da visita em PDF, no padrão do "Relatório 01" da Giba Soluções:
   capa com foto, seções numeradas, tabelas de identificação, fotos em grade e assinatura no fim. */
(function () {
  const G = window.G, A = G.A, S = G.S, $ = G.$;
  const AZUL = [14, 42, 71], AMARELO = [255, 194, 26], CINZA = [238, 241, 245], TEXTO = [33, 37, 41], SUAVE = [100, 112, 125];
  const TEL = '(48) 98476-2698';

  let carregando = null; // um só carregamento, mesmo com vários pedidos ao mesmo tempo
  function carregarJsPDF() {
    if (window.jspdf) return Promise.resolve(window.jspdf);
    return carregando || (carregando = new Promise((ok, erro) => {
      const s = document.createElement('script'); s.src = 'vendor/jspdf.umd.min.js';
      s.onload = () => ok(window.jspdf);
      s.onerror = () => { carregando = null; s.remove(); erro(new Error(navigator.onLine === false ? 'sem internet, e o gerador de PDF ainda não está guardado no celular. Abra o app uma vez com internet e tente de novo' : 'não consegui carregar o gerador de PDF')); };
      document.head.appendChild(s);
    }));
  }
  const dimensoes = (url) => new Promise(ok => { const i = new Image(); i.onload = () => ok(i.naturalWidth > 0 ? [i.naturalWidth, i.naturalHeight] : null); i.onerror = () => ok(null); i.src = url; });

  async function gerar(v) {
    const { jsPDF } = await carregarJsPDF();
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
    pdf.setProperties({ title: 'Relatório de visita técnica – ' + (v.cliente || 'cliente'), subject: 'Estudo do local para energia solar', author: 'Giba Soluções', creator: 'Giba Sol' });
    try { pdf.setLanguage('pt-BR'); } catch (e) { /* versão antiga do gerador */ }
    const W = 210, H = 297, M = 16, LW = W - 2 * M;
    let y = 0;
    const lat = v.lat != null ? v.lat : G.est.lat, lon = v.lon != null ? v.lon : G.est.lon, tz = G.est.tz;
    const Hz = S.montarHorizonte(v);
    const fotos = await G.D.Fotos.daVisita(v.id);
    const fotosURL = []; for (const f of fotos) { try { fotosURL.push({ url: await G.D.blobParaDataURL(f.blob), legenda: f.legenda || '' }); } catch (e) { /* foto que não abre fica de fora */ } }
    { const boas = []; for (const f of fotosURL) if (await dimensoes(f.url)) boas.push(f); fotosURL.length = 0; fotosURL.push(...boas); }
    const tVis = v.dataVisita ? A.localParaUTC(+v.dataVisita.slice(0, 4), +v.dataVisita.slice(5, 7), +v.dataVisita.slice(8, 10), 12, 0, tz) : Date.now();
    const ano = A.partes(tVis, tz).year, est = A.estacoes(ano), sul = lat < 0;
    const tel = v.telhado || {};
    const incl = tel.incl != null ? tel.incl : Math.round(Math.abs(lat) * 0.8), azP = tel.az != null ? tel.az : (sul ? 0 : 180);
    const r = S.estimativa(Hz, lat, lon, incl, azP, ano);
    const dataTxt = v.dataVisita ? v.dataVisita.split('-').reverse().join('/') : G.data(Date.now());

    const fonte = (tam, peso, cor) => { pdf.setFont('helvetica', peso || 'normal'); pdf.setFontSize(tam); pdf.setTextColor(...(cor || TEXTO)); };
    const rodape = () => {
      pdf.setDrawColor(...AMARELO); pdf.setLineWidth(0.8); pdf.line(M, H - 14, W - M, H - 14);
      fonte(8, 'normal', SUAVE); pdf.text('Giba Soluções · ' + TEL + ' · Relatório de visita técnica · ' + G.curto(v.cliente), M, H - 9);
    };
    const novaPagina = () => { pdf.addPage(); y = 20; cabecalhoInterno(); };
    const cabecalhoInterno = () => {
      pdf.setFillColor(...AZUL); pdf.rect(0, 0, W, 10, 'F');
      fonte(8.5, 'bold', [255, 255, 255]); pdf.text('GIBA SOLUÇÕES', M, 6.6);
      fonte(8.5, 'normal', [255, 255, 255]); pdf.text('Estudo solar e de sombreamento', W - M, 6.6, { align: 'right' });
      y = 20;
    };
    const cabe = (h) => { if (y + h > H - 20) novaPagina(); };
    let secao = 0;
    const titulo = (t, minimo) => {
      cabe(minimo || 22); secao++;
      pdf.setFillColor(...AZUL); pdf.rect(M, y, LW, 9, 'F');
      pdf.setFillColor(...AMARELO); pdf.rect(M, y, 2.5, 9, 'F');
      fonte(11.5, 'bold', [255, 255, 255]); pdf.text(secao + '. ' + t, M + 6, y + 6.2);
      y += 14;
    };
    const paragrafo = (t, tam) => {
      fonte(tam || 10, 'normal'); const linhas = pdf.splitTextToSize(t, LW);
      for (const l of linhas) { cabe(6); fonte(tam || 10, 'normal'); pdf.text(l, M, y); y += (tam || 10) * 0.45; }
      y += 2;
    };
    // tabela de duas colunas (rótulo | valor)
    const tabelaId = (linhas, larg1) => {
      larg1 = larg1 || 52;
      // tabela curta não se divide entre duas páginas
      const alturas = linhas.map(([, b, d]) => { fonte(9.5, d ? 'bold' : 'normal'); return Math.max(7.5, pdf.splitTextToSize(String(b == null || b === '' ? '—' : b), LW - larg1 - 4).length * 4.4 + 3.2); });
      const total = alturas.reduce((a, b) => a + b, 0); if (total <= 90) cabe(total);
      for (const [a, b] of linhas) {
        fonte(9.5, 'normal'); const lv = pdf.splitTextToSize(String(b == null || b === '' ? '—' : b), LW - larg1 - 4);
        const h = Math.max(7.5, lv.length * 4.4 + 3.2);
        cabe(h);
        pdf.setFillColor(...CINZA); pdf.rect(M, y, larg1, h, 'F');
        pdf.setDrawColor(205, 212, 220); pdf.setLineWidth(0.2); pdf.rect(M, y, LW, h); pdf.line(M + larg1, y, M + larg1, y + h);
        fonte(9, 'bold', AZUL); pdf.text(pdf.splitTextToSize(a, larg1 - 4), M + 2, y + 5);
        fonte(9.5, 'normal'); pdf.text(lv, M + larg1 + 2, y + 5);
        y += h;
      }
      y += 5;
    };
    // tabela com cabeçalho
    const tabela = (cab, linhas, largs) => {
      const total = largs.reduce((a, b) => a + b, 0), k = LW / total, ws = largs.map(x => x * k);
      const linha = (cel, negrito, fundo) => {
        fonte(9, negrito ? 'bold' : 'normal', negrito ? [255, 255, 255] : TEXTO);
        const ls = cel.map((c, i) => pdf.splitTextToSize(String(c == null ? '—' : c), ws[i] - 3));
        const h = Math.max(7, Math.max(...ls.map(l => l.length)) * 4.2 + 3);
        // cabeçalho não fica sozinho no pé da página e se repete quando a tabela continua na outra
        if (negrito) cabe(h + 8); else if (y + h > H - 20) { novaPagina(); linha(cab, true, AZUL); }
        fonte(9, negrito ? 'bold' : 'normal', negrito ? [255, 255, 255] : TEXTO);
        let x = M;
        if (fundo) { pdf.setFillColor(...fundo); pdf.rect(M, y, LW, h, 'F'); }
        pdf.setDrawColor(205, 212, 220); pdf.setLineWidth(0.2);
        ls.forEach((l, i) => { pdf.rect(x, y, ws[i], h); pdf.text(l, x + 1.5, y + 4.8); x += ws[i]; });
        y += h;
      };
      linha(cab, true, AZUL);
      linhas.forEach((l, i) => linha(l, false, i % 2 ? CINZA : null));
      y += 5;
    };
    const imagemCaixa = async (url, x, yy, w, h) => {
      const dim = await dimensoes(url);
      if (!dim) return 0; // foto estragada fica de fora e o relatório sai normal
      const [iw, ih] = dim, e = Math.min(w / iw, h / ih), dw = iw * e, dh = ih * e;
      try { pdf.addImage(url, url.startsWith('data:image/png') ? 'PNG' : 'JPEG', x + (w - dw) / 2, yy + (h - dh) / 2, dw, dh, undefined, 'FAST'); } catch (err) { return 0; }
      return dh;
    };

    /* ---------- Capa ---------- */
    pdf.setFillColor(...AZUL); pdf.rect(0, 0, W, 44, 'F');
    // mesma logo da proposta (Dados da proposta); sem logo, o círculo amarelo
    const logo = window.Orcamento && window.Orcamento.dadosProposta ? window.Orcamento.dadosProposta().logo : null;
    let comLogo = false;
    if (logo) { pdf.setFillColor(255, 255, 255); pdf.roundedRect(W - M - 34, 6, 34, 32, 2, 2, 'F'); comLogo = (await imagemCaixa(logo, W - M - 32, 8, 30, 28)) > 0; }
    if (!comLogo) { pdf.setFillColor(...AZUL); pdf.rect(W - M - 36, 4, 38, 36, 'F'); pdf.setFillColor(...AMARELO); pdf.circle(W - M - 10, 22, 9, 'F'); }
    fonte(24, 'bold', [255, 255, 255]); pdf.text('GIBA SOLUÇÕES', M, 21);
    fonte(10.5, 'normal', [220, 228, 238]); pdf.text('Energia solar · Elétrica · Segurança eletrônica · Refrigeração', M, 29);
    pdf.text(TEL, M, 35.5);
    y = 60;
    fonte(22, 'bold', AZUL); pdf.text('Relatório de visita técnica', M, y); y += 9;
    fonte(13, 'normal', SUAVE); pdf.text('Estudo solar, orientação do telhado e sombreamento', M, y); y += 8;
    pdf.setFillColor(...AMARELO); pdf.rect(M, y, 30, 1.6, 'F'); y += 8;
    const capa = fotosURL.length ? fotosURL[0].url : await window.Carta.paraPNG({ lat, lon, tz, ano, H: Hz, telhadoAz: tel.az }, 1000);
    pdf.setFillColor(...CINZA); pdf.rect(M, y, LW, 112, 'F');
    await imagemCaixa(capa, M, y, LW, 112); y += 120;
    tabelaId([['Cliente', v.cliente], ['Endereço', v.endereco], ['Data da visita', dataTxt], ['Responsável', v.tecnico || 'Giba Soluções']], 42);
    rodape();

    /* ---------- 1. Identificação ---------- */
    novaPagina();
    titulo('Identificação');
    tabelaId([
      ['Cliente', v.cliente], ['Telefone do cliente', v.telefone], ['Endereço', v.endereco],
      ['Coordenadas', lat.toFixed(5) + ', ' + lon.toFixed(5)], ['Data da visita', dataTxt],
      ['Responsável técnico', v.tecnico || 'Giba Soluções'], ['Contato', 'Giba Soluções · ' + TEL]
    ]);

    /* ---------- 2. Telhado ---------- */
    titulo('Telhado e orientação');
    tabelaId([
      ['Tipo de telhado', tel.tipo], ['Inclinação', tel.incl != null ? G.graus(tel.incl, 1) : 'não medida'],
      ['Voltado para', tel.az != null ? A.pontosCardeais(tel.az) + ' (azimute ' + G.graus(tel.az, 0) + ', a partir do norte)' : 'não medida'],
      ...(v.agua2 && v.agua2.placas > 0 && v.agua2.az != null ? [['Segunda água', v.agua2.placas + ' placas voltadas para ' + A.pontosCardeais(v.agua2.az) + ' (azimute ' + G.graus(v.agua2.az, 0) + (v.agua2.incl != null ? ', ' + G.graus(v.agua2.incl, 1) + ' de inclinação' : '') + ')']] : []),
      ['Área livre', tel.area != null ? G.num(tel.area, 1) + ' m²' : ''], ['Altura do telhado', tel.altura != null ? G.num(tel.altura, 1) + ' m' : ''],
      ['Potência pensada', v.kwp != null ? G.num(v.kwp, 2) + ' kWp' : ''], ['Consumo médio', v.consumo != null ? G.num(v.consumo, 0) + ' kWh/mês' : '']
    ]);
    paragrafo('Neste local, a posição que mais recebe sol no ano é voltada para o ' + (sul ? 'norte' : 'sul') + ', com cerca de ' + r.inclIdeal + '° de inclinação. ' +
      (tel.incl != null && tel.az != null ? 'Com a inclinação e a direção medidas, o telhado recebe cerca de ' + G.num(r.aproveitamento, 0) + '% do sol da posição ideal (estimativa).' : 'Sem a inclinação e a direção medidas, a comparação com a posição ideal não foi feita.'));

    /* ---------- 3. Trajetória do sol ---------- */
    titulo('Trajetória do sol no local', 132);
    cabe(118);
    const carta = await window.Carta.paraPNG({ lat, lon, tz, ano, H: Hz, telhadoAz: tel.az }, 1000);
    const lado = 108;
    pdf.addImage(carta, 'PNG', M, y, lado, lado, undefined, 'FAST');
    const lx = M + lado + 6; let ly = y + 4;
    fonte(9, 'bold', AZUL); pdf.text('Como ler a carta solar', lx, ly); ly += 5;
    fonte(8.5, 'normal');
    const leg = [[[232, 89, 12], 'Verão (21/12): caminho mais alto do sol'], [[43, 138, 62], 'Equinócio (março e setembro)'], [[28, 109, 208], 'Inverno (21/06): sol mais baixo'],
      [[138, 151, 168], 'Outros meses (dia 21)'], [[107, 125, 90], 'Área verde: obstáculos e relevo'], [[201, 42, 42], 'Tracejado vermelho: sol atrás de obstáculo'], [AZUL, 'Pontilhado azul: direção do telhado']];
    for (const [c, t] of leg) { pdf.setFillColor(...c); pdf.rect(lx, ly - 2.6, 4, 2.6, 'F'); const ls = pdf.splitTextToSize(t, W - M - lx - 6); pdf.text(ls, lx + 6, ly); ly += 4.6 * ls.length + 0.6; }
    ly += 2; fonte(8.5, 'normal', SUAVE);
    pdf.text(pdf.splitTextToSize('O centro é o sol a pino (90°) e a borda é o horizonte. Norte em cima. As linhas finas mostram as horas do relógio.', W - M - lx), lx, ly);
    y += lado + 6;
    const linhaDia = (nome, te) => { const d = A.diaSolar(te, lat, lon, tz); return [nome + ' · ' + G.data(te, tz, true), d.nascer ? G.hora(d.nascer) + ' (' + G.graus(d.azNascer, 0) + ')' : '—', G.hora(d.meioDia) + ' (' + G.graus(d.elMeioDia, 0) + ')', d.por ? G.hora(d.por) + ' (' + G.graus(d.azPor, 0) + ')' : '—', G.duracao(d.duracao), d.util && d.util.sobe && d.util.desce ? G.hora(d.util.sobe) + ' às ' + G.hora(d.util.desce) : '—']; };
    tabela(['Dia', 'Nascer (direção)', 'Meio-dia (altura)', 'Pôr (direção)', 'Duração', 'Sol útil (acima de 15°)'],
      [linhaDia(sul ? 'Inverno' : 'Verão', est.junho), linhaDia('Equinócio', est.marco), linhaDia(sul ? 'Verão' : 'Inverno', est.dezembro), linhaDia('Dia da visita', tVis)], [32, 26, 26, 26, 22, 26]);

    /* ---------- 4. Sombreamento ---------- */
    titulo('Sombreamento');
    const obs = (v.obstaculos || []).filter(o => !o.oculto);
    const origem = { camera: 'câmera do celular', mapa: 'mapa', manual: 'informado' };
    if (obs.length || v.terreno) {
      const ls = obs.map(o => { const az = o.pontos.map(p => p[0]), el = o.pontos.map(p => p[1]); return [o.nome, A.pontosCardeais(az[0]) + (az.length > 1 ? ' a ' + A.pontosCardeais(az[az.length - 1]) : '') + ' (' + G.graus(az[0], 0) + (az.length > 1 ? '–' + G.graus(az[az.length - 1], 0) : '') + ')', G.graus(Math.max(...el), 0), (origem[o.tipo] || '') + (o.info ? '; ' + o.info : '')]; });
      if (v.terreno && v.usarTerreno !== false) ls.push(['Relevo (morros)', 'em volta', 'até ' + G.graus(Math.max(...v.terreno.valores), 1), 'modelo de terreno Copernicus 90 m']);
      tabela(['Obstáculo', 'Direção', 'Altura vista do telhado', 'Como foi medido'], ls, [34, 40, 26, 46]);
      const jan = (nome, te) => { const j = S.janelasDeSombra(Hz, te, lat, lon, tz); return [nome + ' · ' + G.data(te, tz, true), G.duracao(j.solDireto) + ' de ' + G.duracao(j.dia.duracao), j.janelas.length ? j.janelas.map(w => G.hora(w.ini) + ' às ' + G.hora(w.fim) + (w.fonte >= 0 && v.obstaculos[w.fonte] ? ' (' + v.obstaculos[w.fonte].nome + ')' : w.fonte === -2 ? ' (relevo)' : '')).join('; ') : 'sem sombra']; };
      tabela(['Dia', 'Sol direto', 'Horários com sombra'], [jan(sul ? 'Inverno' : 'Verão', est.junho), jan('Equinócio', est.marco), jan(sul ? 'Verão' : 'Inverno', est.dezembro)], [32, 34, 80]);
      cabe(20); fonte(9.5, 'bold', AZUL); pdf.text('Perda estimada por sombra em cada mês', M, y); y += 3;
      tabela(G.MESES.map(m => m), [r.perdaMes.map(x => G.num(x, 0) + '%')], new Array(12).fill(1));
      paragrafo('Perda estimada por sombra no ano: ' + G.num(r.perdaAnual, 1) + '% da luz que chegaria às placas. O pior mês é ' + G.MESES[r.perdaMes.indexOf(Math.max(...r.perdaMes))] + '.');
    } else paragrafo('Nenhum obstáculo foi marcado na visita.');
    paragrafo('Como foi feito: posição do sol calculada pelo método do NOAA; obstáculos medidos pelo celular (câmera com bússola corrigida pela declinação magnética do modelo WMM 2025, ou pelo mapa); perda por sombra estimada com céu limpo e parte difusa fixa. É uma estimativa para orientar o projeto. A geração em kWh deve ser conferida no PVGIS (Comissão Europeia) com os mesmos dados.', 8.5);

    /* ---------- Dimensionamento ---------- */
    const dim = window.Orcamento.dimensionar(v, r);
    const desenho = window.Orcamento.desenharTelhado(v, 1000);
    if (dim.kwpNecessario != null || dim.cabem != null || desenho) {
      titulo('Dimensionamento preliminar', 60);
      const lig = { mono: 'monofásica', bi: 'bifásica', tri: 'trifásica' }[dim.lig];
      const ls = [];
      if (v.consumo) ls.push(['Consumo médio', G.num(v.consumo, 0) + ' kWh/mês (ligação ' + lig + ', mínimo de ' + dim.minimo + ' kWh)']);
      if (dim.compensar != null) ls.push(['Energia a compensar', G.num(dim.compensar, 0) + ' kWh/mês']);
      if (dim.kwpNecessario != null) ls.push(['Sistema sugerido', dim.placasNecessarias + (dim.placasNecessarias === 1 ? ' placa de ' : ' placas de ') + G.num(dim.placaW, 0) + ' W = ' + G.num(dim.kwpProposto, 2) + ' kWp']);
      if (v.pvgisAno) ls.push(['Conferência PVGIS', G.num(v.pvgisAno, 0) + ' kWh por ano (' + G.num(v.pvgisAno / 12, 0) + ' kWh/mês na média), calculado no PVGIS da Comissão Europeia']);
      if (dim.micro) ls.push(['Inversor sugerido', dim.micro.qtd + ' microinversores de ' + G.num(dim.micro.w, 0) + ' W, até ' + dim.micro.porMicro + ' placas em cada (a confirmar no projeto)']);
      else if (dim.inversorKw) ls.push(['Inversor sugerido', 'cerca de ' + G.num(dim.inversorKw, Number.isInteger(dim.inversorKw) ? 0 : 1) + ' kW (a confirmar no projeto)']);
      if (dim.limiteRede) { const pInst = dim.micro ? dim.micro.qtd * dim.micro.w / 1000 : (dim.inversorKw || 0); ls.push(['Entrada de energia', 'disjuntor de ' + G.num(v.disjuntor, 0) + ' A, libera cerca de ' + G.num(dim.limiteRede, 1) + ' kW' + (pInst > dim.limiteRede ? ': o inversor passa disso, precisa de aumento de carga ou inversor menor' : ': o inversor cabe')]); }
      if (dim.areaNecessaria != null) ls.push(['Área necessária', 'cerca de ' + G.num(dim.areaNecessaria, 0) + ' m²']);
      if (dim.cabem != null) ls.push(['Placas que cabem', 'cerca de ' + dim.cabem + ' (' + G.num(dim.kwpMaximo, 2) + ' kWp)' + (dim.areaReal ? ' em ' + G.num(dim.areaReal, 0) + ' m² de telhado' : '')]);
      if (dim.geracaoMes) ls.push(['Geração estimada', G.num(dim.geracaoMes, 0) + ' kWh/mês com ' + G.num(dim.kwpUsado, 2) + ' kWp']);
      if (dim.geracaoMeses) ls.push(['Base do cálculo', 'sol médio do local da ' + dim.fonteSol + ' (' + G.num(dim.hspChao, 2) + ' kWh/m² por dia no chão, ' + G.num(dim.hspPlano, 2) + ' no plano do telhado), rendimento de ' + (dim.rendimentoMes ? G.num(Math.min(...dim.rendimentoMes) * 100, 0) + '% a ' + G.num(Math.max(...dim.rendimentoMes) * 100, 0) + '% conforme a temperatura do mês' : '78%') + ', sombra estimada acima']);
      else ls.push(['Base do cálculo', G.num(dim.hsp, 1) + ' h de sol pleno por dia, rendimento de 78%, sombra e orientação estimadas acima']);
      tabelaId(ls);
      if (dim.geracaoMeses) {
        cabe(30);
        fonte(9.5, 'bold', AZUL); pdf.text('Geração estimada por mês (kWh)', M, y); y += 3;
        tabela(G.MESES.map(m => m), [dim.geracaoMeses.map(x => G.num(x, 0))], new Array(12).fill(1));
        const alvoG = dim.compensar != null ? dim.compensar : null;
        cabe(52);
        await imagemCaixa(window.Orcamento.graficoGeracao(dim.geracaoMeses, alvoG, 1000, 340), M, y, LW, 50); y += 55;
        if (alvoG != null) { fonte(8.5, 'normal', SUAVE); pdf.text('A linha tracejada é o que precisa ser compensado por mês (' + G.num(alvoG, 0) + ' kWh). Meses em laranja ficam abaixo dela.', M, y, { maxWidth: LW }); y += 6; }
        const menor = Math.min(...dim.geracaoMeses), maior = Math.max(...dim.geracaoMeses);
        paragrafo('Total no ano: cerca de ' + G.num(dim.geracaoMeses.reduce((a, b) => a + b, 0), 0) + ' kWh. A geração varia de ' + G.num(menor, 0) + ' kWh em ' + G.MESES[dim.geracaoMeses.indexOf(menor)] + ' a ' + G.num(maior, 0) + ' kWh em ' + G.MESES[dim.geracaoMeses.indexOf(maior)] + '. Os créditos dos meses de sobra compensam os meses de falta.', 8.5);
      }
      if (dim.cabeTudo === false) paragrafo('O telhado desenhado não comporta todas as placas sugeridas. Vale avaliar outra água do telhado ou placas de maior potência.');
      if (desenho) {
        // usa o espaço que sobrou na página se der um desenho legível; senão vai para a próxima
        const sobra = H - 20 - y - 22;
        const altD = sobra >= 62 ? Math.min(92, sobra) : 92;
        if (sobra < 62) cabe(100);
        fonte(9.5, 'bold', AZUL); pdf.text('Telhado visto de cima, com as placas que cabem (' + desenho.n + ', ' + desenho.posicao + ')', M, y); y += 3;
        const h = await imagemCaixa(desenho.url, M, y, LW, altD); y += Math.max(h, Math.min(60, altD)) + 4;
        fonte(8.5, 'normal', SUAVE); pdf.text('Desenho a partir do contorno marcado no mapa de satélite, com 30 cm de recuo da borda. A seta amarela mostra para onde o telhado está voltado.', M, y, { maxWidth: LW }); y += 9;
      }
    }

    /* ---------- 5. Fotos ---------- */
    if (fotosURL.length) {
      titulo('Registro fotográfico', 90);
      const cw = (LW - 6) / 2, ch = 64;
      for (let i = 0; i < fotosURL.length; i += 2) {
        cabe(ch + 12);
        for (let k = 0; k < 2 && i + k < fotosURL.length; k++) {
          const x = M + k * (cw + 6);
          pdf.setFillColor(...CINZA); pdf.rect(x, y, cw, ch, 'F');
          await imagemCaixa(fotosURL[i + k].url, x, y, cw, ch);
          fonte(8.5, 'normal', SUAVE); pdf.text(pdf.splitTextToSize('Foto ' + (i + k + 1) + (fotosURL[i + k].legenda ? ': ' + fotosURL[i + k].legenda : ''), cw), x, y + ch + 4.5);
        }
        y += ch + 12;
      }
    }

    /* ---------- 6. Observações ---------- */
    titulo('Observações e recomendações');
    if (v.observacoes && v.observacoes.trim()) paragrafo(v.observacoes.trim());
    const rec = [];
    if (tel.tipo && /Metálico/.test(tel.tipo)) rec.push('Telhado metálico: direção conferida pelo mapa ou pelo acerto no sol, porque a bússola do celular erra perto de metal.');
    if (obs.length && r.perdaAnual >= 5) rec.push('A sombra pesa no resultado. Vale considerar otimizadores ou microinversores nas placas mais afetadas, ou mudar a posição das placas.');
    if (obs.length && r.perdaAnual < 5) rec.push('A sombra estimada é pequena. A posição das placas pode seguir o telhado medido.');
    if (rec.length) paragrafo(rec.join(' '));
    if (!(v.observacoes && v.observacoes.trim()) && !rec.length) paragrafo('Sem observações.');
    if (v.roteiro && Object.values(v.roteiro).some(Boolean)) {
      const R0 = window.Orcamento.ROTEIRO;
      paragrafo('Itens conferidos no local durante a visita:');
      tabelaId(R0.filter(([k]) => v.roteiro[k]).map(([, t], i) => [String(i + 1), t.replace(/\s*\([^)]*\)$/, '')]), 14);
    }

    /* ---------- 7. Ciência ---------- */
    titulo('Ciência', 62);
    paragrafo('Declaro que acompanhei a visita técnica e recebi este relatório.');
    cabe(40); y += 18;
    pdf.setDrawColor(...TEXTO); pdf.setLineWidth(0.3);
    pdf.line(M, y, M + 78, y); pdf.line(W - M - 78, y, W - M, y);
    fonte(9, 'normal'); pdf.text('Responsável técnico · Giba Soluções', M, y + 5); pdf.text('Cliente' + (v.cliente ? ' · ' + v.cliente : ''), W - M - 78, y + 5);
    y += 14; pdf.text('Data: ' + dataTxt + '.', M, y);

    // rodapés e números de página
    const n = pdf.getNumberOfPages();
    for (let i = 2; i <= n; i++) { pdf.setPage(i); rodape(); fonte(8, 'normal', SUAVE); pdf.text(i + ' / ' + n, W - M, H - 9, { align: 'right' }); }
    return pdf;
  }

  $('edPDF').onclick = async () => {
    const b = $('edPDF'), v = G.visita;
    if (!G.visitaReal) return;
    b.disabled = true; b.textContent = 'Gerando…'; $('edPDFInfo').textContent = '';
    try {
      await G.salvarVisita(true);
      const pdf = await gerar(v);
      const blob = pdf.output('blob');
      const nome = 'Relatorio-visita-' + (v.cliente || 'cliente').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + (v.dataVisita || '') + '.pdf';
      const r = await window.Visitas.compartilharOuBaixar(blob, nome, 'Relatório de visita técnica');
      $('edPDFInfo').textContent = r === 'compartilhado' ? 'Relatório enviado.' : r === 'baixado' ? 'Relatório salvo em Downloads: ' + nome : '';
    } catch (e) { console.error(e); $('edPDFInfo').textContent = 'Não consegui gerar o PDF: ' + e.message; }
    b.disabled = false; b.textContent = 'Gerar relatório em PDF';
  };
  window.Relatorio = { gerar, carregarJsPDF };
})();
