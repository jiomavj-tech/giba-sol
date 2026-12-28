/* Giba Sol – termo de entrega da instalação solar (PDF no padrão dos relatórios da Giba).
   Usa os dados da ficha, da proposta e as fotos da visita. */
(function () {
  'use strict';
  const G = window.G, $ = (id) => document.getElementById(id), O = window.Orcamento;
  const AZUL = [14, 42, 71], AMARELO = [255, 194, 26], CINZA = [238, 241, 245], TEXTO = [33, 37, 41], SUAVE = [100, 112, 125];
  const num = (x, c) => G.num(x, c);
  const maiuscula = (t) => t ? t.charAt(0).toUpperCase() + t.slice(1) : t;

  async function gerar(v, sv) {
    const { jsPDF } = await window.Relatorio.carregarJsPDF();
    const R = window.Proposta.numeros(v), cfg = O.dadosProposta(), dim = R.dim;
    if (!R.n && !sv) throw new Error(window.Proposta.semNumeros(v, R));
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
    pdf.setProperties(sv
      ? { title: 'Relatório de serviço – energia solar – ' + (v.cliente || 'cliente'), subject: 'Serviço feito no sistema de energia solar', author: cfg.empresa, creator: 'Giba Sol' }
      : { title: 'Termo de entrega – energia solar – ' + (v.cliente || 'cliente'), subject: 'Entrega da instalação do sistema de energia solar', author: cfg.empresa, creator: 'Giba Sol' });
    try { pdf.setLanguage('pt-BR'); } catch (e) { /* versão antiga do gerador */ }
    const W = 210, H = 297, M = 16, LW = W - 2 * M;
    let y = 0, secao = 0;
    const hoje = G.data(Date.now());
    const fonte = (tam, peso, cor) => { pdf.setFont('helvetica', peso || 'normal'); pdf.setFontSize(tam); pdf.setTextColor(...(cor || TEXTO)); };
    const cabecalho = () => {
      pdf.setFillColor(...AZUL); pdf.rect(0, 0, W, 10, 'F');
      fonte(8.5, 'bold', [255, 255, 255]); pdf.text(cfg.empresa.toUpperCase(), M, 6.6);
      fonte(8.5, 'normal', [255, 255, 255]); pdf.text((sv ? 'Relatório de serviço' : 'Termo de entrega') + ' · Energia solar', W - M, 6.6, { align: 'right' });
      y = 20;
    };
    const novaPagina = () => { pdf.addPage(); cabecalho(); };
    const cabe = (h) => { if (y + h > H - 20) novaPagina(); };
    const titulo = (t, minimo) => {
      cabe(minimo || 24); secao++;
      pdf.setFillColor(...AZUL); pdf.rect(M, y, LW, 9, 'F'); pdf.setFillColor(...AMARELO); pdf.rect(M, y, 2.5, 9, 'F');
      fonte(11.5, 'bold', [255, 255, 255]); pdf.text(secao + '. ' + t, M + 6, y + 6.2); y += 14;
    };
    const paragrafo = (t, tam) => {
      fonte(tam || 10, 'normal'); const ls = pdf.splitTextToSize(t, LW);
      for (const l of ls) { cabe(6); fonte(tam || 10, 'normal'); pdf.text(l, M, y); y += (tam || 10) * 0.45; }
      y += 2;
    };
    const lista = (linhas, marca) => {
      linhas.forEach((t, i) => {
        fonte(9.5, 'normal'); const ls = pdf.splitTextToSize(t, LW - 8);
        cabe(ls.length * 4.6 + 1); fonte(9.5, 'bold', AZUL); pdf.text(marca || ((i + 1) + ')'), M + 1, y);
        fonte(9.5, 'normal'); pdf.text(ls, M + 8, y); y += ls.length * 4.4 + 1.4;
      });
      y += 2;
    };
    const tabelaId = (linhas, larg1) => {
      larg1 = larg1 || 52;
      const alt = linhas.map(([, b]) => { fonte(9.5); return Math.max(7.5, pdf.splitTextToSize(String(b == null || b === '' ? '—' : b), LW - larg1 - 4).length * 4.4 + 3.2); });
      const total = alt.reduce((a, b) => a + b, 0); if (total <= 90) cabe(total);
      linhas.forEach(([a, b], i) => {
        fonte(9.5); const lv = pdf.splitTextToSize(String(b == null || b === '' ? '—' : b), LW - larg1 - 4), h = alt[i]; cabe(h);
        pdf.setFillColor(...CINZA); pdf.rect(M, y, larg1, h, 'F');
        pdf.setDrawColor(205, 212, 220); pdf.setLineWidth(0.2); pdf.rect(M, y, LW, h); pdf.line(M + larg1, y, M + larg1, y + h);
        fonte(9, 'bold', AZUL); pdf.text(pdf.splitTextToSize(a, larg1 - 4), M + 2, y + 5);
        fonte(9.5); pdf.text(lv, M + larg1 + 2, y + 5); y += h;
      });
      y += 5;
    };
    const imagemCaixa = async (url, x, yy, w, h) => {
      const d = await new Promise(ok => { const i = new Image(); i.onload = () => ok(i.naturalWidth > 0 ? [i.naturalWidth, i.naturalHeight] : null); i.onerror = () => ok(null); i.src = url; });
      if (!d) return 0;
      const e = Math.min(w / d[0], h / d[1]), dw = d[0] * e, dh = d[1] * e;
      try { pdf.addImage(url, url.startsWith('data:image/png') ? 'PNG' : 'JPEG', x + (w - dw) / 2, yy + (h - dh) / 2, dw, dh, undefined, 'FAST'); } catch (err) { return 0; }
      return dh;
    };

    // fotos que abrem como imagem; as mais recentes costumam ser as da instalação
    const fotos = [];
    for (const ft of await G.D.Fotos.daVisita(v.id)) {
      try { const u = await G.D.blobParaDataURL(ft.blob); const ok = await new Promise(r => { const i = new Image(); i.onload = () => r(i.naturalWidth > 0); i.onerror = () => r(false); i.src = u; }); if (ok) fotos.push({ url: u, legenda: ft.legenda || '', em: ft.criadaEm }); } catch (e) { /* fica de fora */ }
    }
    const recentes = fotos.slice(-5).reverse();
    if (sv) return relatorioServico();

    // ---------- relatório de um serviço feito depois da instalação (limpeza, revisão…) ----------
    async function relatorioServico() {
      const TIPOS = { limpeza: 'Limpeza das placas', revisao: 'Revisão do sistema', manutencao: 'Manutenção', outro: 'Serviço' };
      const nomeSv = TIPOS[sv.tipo] || 'Serviço', dataBr = String(sv.data || '').split('-').reverse().join('/');
      const doDia = fotos.filter(f => { if (!f.em) return false; const d = new Date(f.em); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') === sv.data; });
      const fs = (doDia.length ? doDia : []).slice(0, 7);
      // capa
      pdf.setFillColor(...AZUL); pdf.rect(0, 0, W, 44, 'F');
      let comLogo = false;
      if (cfg.logo) { pdf.setFillColor(255, 255, 255); pdf.roundedRect(W - M - 34, 6, 34, 32, 2, 2, 'F'); comLogo = (await imagemCaixa(cfg.logo, W - M - 32, 8, 30, 28)) > 0; }
      if (!comLogo) { pdf.setFillColor(...AZUL); pdf.rect(W - M - 36, 4, 38, 36, 'F'); pdf.setFillColor(...AMARELO); pdf.circle(W - M - 10, 22, 9, 'F'); }
      fonte(24, 'bold', [255, 255, 255]); pdf.text(cfg.empresa.toUpperCase(), M, 21);
      fonte(10.5, 'normal', [220, 228, 238]); pdf.text('Energia solar · Elétrica · Segurança eletrônica · Refrigeração', M, 29);
      pdf.text(cfg.telefone + (cfg.email ? ' · ' + cfg.email : ''), M, 35.5);
      y = 60;
      fonte(24, 'bold', AZUL); pdf.text('Relatório de serviço', M, y); y += 9;
      fonte(13, 'normal', SUAVE); pdf.text(nomeSv + (R.n ? ' · sistema de energia solar de ' + num(R.kwp, 2) + ' kWp' : ''), M, y); y += 8;
      pdf.setFillColor(...AMARELO); pdf.rect(M, y, 30, 1.6, 'F'); y += 8;
      pdf.setFillColor(...CINZA); pdf.rect(M, y, LW, 92, 'F');
      if (fs.length) await imagemCaixa(fs[0].url, M, y, LW, 92);
      else { fonte(10, 'normal', SUAVE); pdf.text('Sem foto do dia do serviço na ficha', W / 2, y + 47, { align: 'center' }); }
      y += 98;
      tabelaId([['Cliente', v.cliente], v.endereco ? ['Endereço', v.endereco] : null, v.telefone ? ['Telefone', v.telefone] : null, ['Data do serviço', dataBr]].filter(Boolean), 46);

      novaPagina();
      titulo('Serviço feito');
      tabelaId([
        ['Serviço', nomeSv],
        ['Data', dataBr],
        R.n ? ['Sistema', R.n + (R.n === 1 ? ' placa de ' : ' placas de ') + num(R.pl.w, 0) + ' W (' + num(R.kwp, 2) + ' kWp)' + (v.inversorModelo ? ', inversor ' + v.inversorModelo : '')] : null,
        sv.obs ? ['Observações', sv.obs] : null
      ].filter(Boolean), 46);
      if (sv.tipo === 'limpeza') paragrafo('Sujeira, maresia, folhas e fezes de pássaros tiram geração todos os dias. A limpeza periódica ajuda o sistema a gerar o previsto.', 9.5);

      if (fs.length > 1) {
        titulo('Fotos do serviço', 80);
        const cw = (LW - 6) / 2, ch = 58, gr = fs.slice(1);
        for (let i = 0; i < gr.length; i += 2) {
          cabe(ch + 10);
          for (let k = 0; k < 2 && i + k < gr.length; k++) {
            const x = M + k * (cw + 6); pdf.setFillColor(...CINZA); pdf.rect(x, y, cw, ch, 'F'); await imagemCaixa(gr[i + k].url, x, y, cw, ch);
            if (gr[i + k].legenda) { fonte(8.5, 'normal', SUAVE); pdf.text(pdf.splitTextToSize(gr[i + k].legenda, cw), x, y + ch + 4); }
          }
          y += ch + 9;
        }
      }

      // geração anotada (se houver)
      let c = null; try { c = R.geracaoMes && window.Desempenho ? window.Desempenho.comparar(v.geracaoReal || {}, R.geracaoMes) : null; } catch (e) { c = null; }
      if (c) {
        titulo('Geração do sistema', 40);
        paragrafo('Nos ' + (c.meses.length === 1 ? 'último mês anotado' : c.meses.length + ' meses anotados') + ', o sistema gerou ' + num(c.somaReal, 0) + ' kWh, ' + num(c.pct, 0) + '% do previsto (' + num(c.somaPrevisto, 0) + ' kWh). ' + (c.situacao === 'bom' ? 'Está gerando como esperado.' : 'Está abaixo do previsto; vale acompanhar os próximos meses depois deste serviço.'));
      }

      titulo('Próximos passos', 40);
      const prox = [];
      if (sv.tipo === 'limpeza' && window.Desempenho) prox.push('Próxima limpeza recomendada por volta de ' + window.Desempenho.proximaLimpeza(sv.data).split('-').reverse().join('/') + ' (perto do mar, a cada 6 meses).');
      prox.push('Acompanhe a geração pelo aplicativo do inversor. Se ela cair num dia de sol, chame a ' + cfg.empresa + '.');
      prox.push('Não suba no telhado nem lave as placas com produtos ou água sob pressão.');
      lista(prox);

      titulo('Recebimento', 62);
      paragrafo('Declaro que o serviço acima foi feito.');
      const assE = assinaturaOk(cfg.assinatura) ? cfg.assinatura : null;
      cabe(assE ? 56 : 40); y += assE ? 32 : 18;
      if (assE) { try { pdf.addImage(assE, 'PNG', M + 6, y - 29.6, 66, 28.6); } catch (e) { /* segue sem */ } }
      pdf.setDrawColor(...TEXTO); pdf.setLineWidth(0.3);
      pdf.line(M, y, M + 78, y); pdf.line(W - M - 78, y, W - M, y);
      fonte(9, 'normal'); pdf.text(cfg.empresa + (cfg.cnpj ? ' · CNPJ ' + cfg.cnpj : ''), M, y + 5); pdf.text('Cliente' + (v.cliente ? ' · ' + G.curto(v.cliente, 30) : ''), W - M - 78, y + 5);
      y += 14; pdf.text((cfg.cidade || '') + ', ' + dataBr + '.', M, y);

      const n = pdf.getNumberOfPages();
      for (let i = 1; i <= n; i++) {
        pdf.setPage(i);
        pdf.setDrawColor(...AMARELO); pdf.setLineWidth(0.8); pdf.line(M, H - 14, W - M, H - 14);
        fonte(8, 'normal', SUAVE); pdf.text(cfg.empresa + ' · ' + cfg.telefone + ' · ' + nomeSv + ' · ' + G.curto(v.cliente, 35), M, H - 9);
        if (i > 1) pdf.text(i + ' / ' + n, W - M, H - 9, { align: 'right' });
      }
      return pdf;
    }

    /* Capa */
    pdf.setFillColor(...AZUL); pdf.rect(0, 0, W, 44, 'F');
    let comLogo = false;
    if (cfg.logo) { pdf.setFillColor(255, 255, 255); pdf.roundedRect(W - M - 34, 6, 34, 32, 2, 2, 'F'); comLogo = (await imagemCaixa(cfg.logo, W - M - 32, 8, 30, 28)) > 0; }
    if (!comLogo) { pdf.setFillColor(...AZUL); pdf.rect(W - M - 36, 4, 38, 36, 'F'); pdf.setFillColor(...AMARELO); pdf.circle(W - M - 10, 22, 9, 'F'); }
    fonte(24, 'bold', [255, 255, 255]); pdf.text(cfg.empresa.toUpperCase(), M, 21);
    fonte(10.5, 'normal', [220, 228, 238]); pdf.text('Energia solar · Elétrica · Segurança eletrônica · Refrigeração', M, 29);
    pdf.text(cfg.telefone + (cfg.email ? ' · ' + cfg.email : ''), M, 35.5);
    y = 60;
    fonte(24, 'bold', AZUL); pdf.text('Termo de entrega', M, y); y += 9;
    fonte(13, 'normal', SUAVE); pdf.text('Sistema de energia solar de ' + num(R.kwp, 2) + ' kWp instalado e funcionando', M, y); y += 8;
    pdf.setFillColor(...AMARELO); pdf.rect(M, y, 30, 1.6, 'F'); y += 8;
    pdf.setFillColor(...CINZA); pdf.rect(M, y, LW, 92, 'F');
    if (recentes.length) await imagemCaixa(recentes[0].url, M, y, LW, 92);
    y += 98;
    tabelaId([['Cliente', v.cliente], v.endereco ? ['Endereço', v.endereco] : null, v.telefone ? ['Telefone', v.telefone] : null, ['Data da entrega', hoje], v.propostaNum ? ['Proposta', v.propostaNum + (v.propostaVersao > 1 ? ' · versão ' + v.propostaVersao : '')] : null].filter(Boolean), 46);

    /* 1. Sistema instalado */
    novaPagina();
    titulo('Sistema instalado');
    const tel = v.telhado || {};
    const app = window.Proposta.appMonitor(v.inversorModelo);
    tabelaId([
      ['Potência instalada', num(R.kwp, 2) + ' kWp'],
      ['Placas solares', R.n + (R.n === 1 ? ' placa de ' : ' placas de ') + num(R.pl.w, 0) + ' W' + (v.modulo ? ' (' + v.modulo + ')' : '')],
      ['Inversor', dim.micro ? dim.micro.qtd + ' microinversores' + (window.Proposta.semMicro(v.inversorModelo) ? ' ' + window.Proposta.semMicro(v.inversorModelo) : '') : (v.inversorModelo ? maiuscula(v.inversorModelo) : (dim.inversorKw ? 'cerca de ' + num(dim.inversorKw, Number.isInteger(dim.inversorKw) ? 0 : 1) + ' kW' : '—'))],
      ['Acompanhamento', 'aplicativo ' + (app || 'do fabricante do inversor') + ' no celular do cliente'],
      ['Telhado', [tel.tipo, tel.incl != null ? num(tel.incl, 0) + '° de inclinação' : '', tel.az != null ? 'voltado para o ' + window.Proposta.direcao(tel.az) : ''].filter(Boolean).join(', ') || '—'],
      ['Geração esperada', R.fin ? 'cerca de ' + num(R.fin.geracaoAno, 0) + ' kWh por ano (média de ' + num(R.fin.geracaoAno / 12, 0) + ' kWh por mês, menos no inverno e mais no verão)' : '—']
    ]);

    /* 2. Conferências da entrega */
    titulo('Conferências feitas na entrega', 60);
    lista(String(cfg.conferencias || '').split('\n').map(x => x.trim()).filter(Boolean), '•');

    /* Medição das strings no comissionamento (com a folha da placa preenchida no projeto elétrico) */
    if (window.Eletrico && !dim.micro) {
      let el = null; try { const x = window.Eletrico.entrada(v); el = window.Eletrico.calcular(x); el.x = x; } catch (e) { el = null; }
      const voc = el && el.x.e && el.x.e.voc, coef = el && el.x.e && el.x.e.coefVoc != null ? -Math.abs(el.x.e.coefVoc) : -0.30;
      if (el && el.arranjo && voc > 0) {
        titulo('Ensaios antes de ligar (chave CC aberta, NBR 16274)', 50);
        const vT = (n, t) => n * voc * (1 + coef / 100 * (t - 25));
        const med = Array.isArray(el.x.e.medido) ? el.x.e.medido : [];
        tabelaId(el.arranjo.entradas.map((en, i) => {
          const c = window.Eletrico.conferirMedida(el.x.e, en.placas, med[i]);
          return ['Entrada ' + (i + 1) + ' · ' + en.strings + (en.strings === 1 ? ' string' : ' strings') + ' de ' + en.placas,
            'Esperado ' + num(vT(en.placas, 25), 0) + ' V a 25 °C (de ' + num(vT(en.placas, 60), 0) + ' a ' + num(vT(en.placas, 10), 0) + ' V conforme o calor). ' + (c ? 'Medido: ' + num(med[i], 0) + ' V, ' + (c.ok ? 'dentro do esperado.' : 'fora do esperado.') : 'Medido: ________ V')];
        }), 62);
        const ens = [];
        if (el.x.e.riso > 0) ens.push(['Isolamento do arranjo', num(el.x.e.riso, 1) + ' megaohms (megômetro, 1 minuto): ' + (el.x.e.riso >= 1 ? 'aprovado, acima de 1 megaohm' : 'abaixo de 1 megaohm, a corrigir')]);
        ens.push(['Polaridade das strings', el.x.e.polaridade ? 'conferida' : '________']);
        ens.push(['Continuidade do aterramento', el.x.e.continuidade ? 'conferida' : '________']);
        tabelaId(ens, 62);
        paragrafo('Tensão em circuito aberto (Voc) de cada string, com o multímetro em CC, antes de ligar o inversor. Diferença de mais de 5% entre strings iguais ou polaridade invertida: conferir conectores e placas antes de energizar.', 9);
      }
    }

    /* 3. Orientações */
    titulo('Orientações para o dia a dia', 60);
    lista(String(cfg.orientacoes || '').split('\n').map(x => x.trim()).filter(Boolean));
    if (window.Desempenho) {
      const h = new Date(), hIso = h.getFullYear() + '-' + String(h.getMonth() + 1).padStart(2, '0') + '-' + String(h.getDate()).padStart(2, '0');
      paragrafo('Primeira limpeza das placas recomendada por volta de ' + window.Desempenho.proximaLimpeza(hIso).split('-').reverse().join('/') + ' (perto do mar, a cada 6 meses). A ' + cfg.empresa + ' pode fazer, é só chamar.', 9.5);
    }

    /* Fotos */
    const grade = recentes.slice(1, 5);
    if (grade.length) {
      titulo('Fotos da instalação', 80);
      const cw = (LW - 6) / 2, ch = 58;
      for (let i = 0; i < grade.length; i += 2) {
        cabe(ch + 10);
        for (let k = 0; k < 2 && i + k < grade.length; k++) {
          const x = M + k * (cw + 6); pdf.setFillColor(...CINZA); pdf.rect(x, y, cw, ch, 'F'); await imagemCaixa(grade[i + k].url, x, y, cw, ch);
          if (grade[i + k].legenda) { fonte(8.5, 'normal', SUAVE); pdf.text(pdf.splitTextToSize(grade[i + k].legenda, cw), x, y + ch + 4); }
        }
        y += ch + 9;
      }
    }

    /* Garantias */
    titulo('Garantias', 50);
    const gar = String(cfg.garantias || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => { const i = l.indexOf(':'); return i > 0 ? [l.slice(0, i).trim(), l.slice(i + 1).trim()] : ['', l]; });
    if (gar.length) tabelaId(gar, 46);
    paragrafo('As garantias dos equipamentos são as dos fabricantes e contam conforme a regra de cada um (em geral, a partir da nota fiscal). Guarde este termo e as notas fiscais. A ' + cfg.empresa + ' acompanha o atendimento em caso de defeito.', 9);

    /* Recebimento */
    titulo('Recebimento', 62);
    paragrafo('Declaro que recebi o sistema de energia solar instalado e funcionando, com as orientações acima.');
    const ass = assinaturaOk(v.assinaturaEntrega) ? v.assinaturaEntrega : null;
    cabe(ass ? 56 : 40); y += ass ? 32 : 18;
    const assE = assinaturaOk(cfg.assinatura) ? cfg.assinatura : null;
    if (assE && !ass) { cabe(56); y += 14; }
    if (ass) { try { pdf.addImage(ass, 'PNG', W - M - 72, y - 29.6, 66, 28.6); } catch (e) { /* imagem estragada: segue sem */ } }
    if (assE) { try { pdf.addImage(assE, 'PNG', M + 6, y - 29.6, 66, 28.6); } catch (e) { /* segue sem */ } }
    pdf.setDrawColor(...TEXTO); pdf.setLineWidth(0.3);
    pdf.line(M, y, M + 78, y); pdf.line(W - M - 78, y, W - M, y);
    fonte(9, 'normal'); pdf.text(cfg.empresa + (cfg.cnpj ? ' · CNPJ ' + cfg.cnpj : ''), M, y + 5); pdf.text('Cliente' + (v.cliente ? ' · ' + v.cliente : ''), W - M - 78, y + 5);
    if (ass && v.assinaturaEntregaEm) { fonte(7.5, 'normal', SUAVE); pdf.text('Assinado na tela do celular em ' + G.data(v.assinaturaEntregaEm) + ' ' + G.hora(v.assinaturaEntregaEm), W - M - 78, y + 9); fonte(9, 'normal'); }
    y += 14; pdf.text((cfg.cidade || '') + ', ' + hoje + '.', M, y);

    const n = pdf.getNumberOfPages();
    for (let i = 1; i <= n; i++) {
      pdf.setPage(i);
      pdf.setDrawColor(...AMARELO); pdf.setLineWidth(0.8); pdf.line(M, H - 14, W - M, H - 14);
      fonte(8, 'normal', SUAVE); pdf.text(cfg.empresa + ' · ' + cfg.telefone + ' · Termo de entrega · ' + G.curto(v.cliente), M, H - 9);
      if (i > 1) pdf.text(i + ' / ' + n, W - M, H - 9, { align: 'right' });
    }
    return pdf;
  }

  $('edEntrega').onclick = async () => {
    const b = $('edEntrega'), v = G.visita;
    if (!G.visitaReal) return;
    b.disabled = true; b.textContent = 'Gerando…'; $('edPDFInfo').textContent = '';
    try {
      await G.salvarVisita(true);
      const pdf = await gerar(v);
      const nome = 'Termo-de-entrega-' + (v.cliente || 'cliente').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.pdf';
      const r = await window.Visitas.compartilharOuBaixar(pdf.output('blob'), nome, 'Termo de entrega');
      $('edPDFInfo').textContent = r === 'compartilhado' ? 'Termo de entrega enviado.' : r === 'baixado' ? 'Termo de entrega salvo em Downloads: ' + nome : '';
      if (r !== 'cancelado' && v.situacao === 'fechado') {
        const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'btn sec'; bt.textContent = 'Marcar como instalado';
        bt.onclick = async () => { v.situacao = 'instalado'; if (!v.instaladoEm) { const h = new Date(); v.instaladoEm = h.getFullYear() + '-' + String(h.getMonth() + 1).padStart(2, '0') + '-' + String(h.getDate()).padStart(2, '0'); } await G.salvarVisita(true); if ($('edSituacao')) $('edSituacao').value = 'instalado'; bt.remove(); G.aviso('Situação: instalado'); };
        $('edPDFInfo').append(' ', bt);
      }
    } catch (e) { console.error(e); $('edPDFInfo').textContent = 'Não consegui gerar o termo de entrega: ' + e.message; }
    b.disabled = false; b.textContent = 'Termo de entrega da instalação';
  };

  // ---------- assinatura do cliente na tela (vai no termo de entrega) ----------
  function assinaturaOk(x) { return typeof x === 'string' && x.startsWith('data:image/png;base64,') && x.length < 400000; }
  function botaoAssinar() {
    const b = $('edAssinar'); if (!b) return;
    b.textContent = G.visitaReal && assinaturaOk(G.visita.assinaturaEntrega) ? 'Assinatura do cliente: feita (refazer)' : 'Assinatura do cliente na tela';
  }
  // liga o desenho com o dedo num canvas; aoRiscar() é chamado no primeiro traço
  function ligarPad(cv, aoRiscar) {
    const ctx = cv.getContext('2d');
    ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#10243e'; ctx.fillStyle = '#10243e';
    let desenhando = false, ult = null;
    const ponto = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
    cv.onpointerdown = (e) => { e.preventDefault(); desenhando = true; try { cv.setPointerCapture(e.pointerId); } catch (x) { } ult = ponto(e); ctx.beginPath(); ctx.arc(ult[0], ult[1], 2, 0, 2 * Math.PI); ctx.fill(); if (aoRiscar) aoRiscar(); };
    cv.onpointermove = (e) => { if (!desenhando) return; e.preventDefault(); const p = ponto(e); ctx.beginPath(); ctx.moveTo(ult[0], ult[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); ult = p; };
    cv.onpointerup = cv.onpointercancel = () => { desenhando = false; };
    return () => ctx.clearRect(0, 0, cv.width, cv.height);
  }
  // quadro para assinar com o dedo: devolve PNG (data URL), 'apagar', 'vazia' ou null (cancelou)
  async function pad(titulo, texto, tem) {
    let riscou = false;
    const pr = G.dialogo({
      titulo,
      html: '<p class="nota">' + G.esc(texto) + '</p>' +
        '<canvas id="assPad" width="600" height="260" style="width:100%;height:auto;touch-action:none;background:#fff;border:1px solid #b9c3cf;border-radius:8px;display:block"></canvas>' +
        '<p><button type="button" class="link" id="assLimpar">Limpar e assinar de novo</button></p>',
      botoes: [].concat(tem ? [{ txt: 'Apagar assinatura', v: 'apagar', sec: true, perigo: true }] : [], [{ txt: 'Cancelar', v: null, sec: true }, { txt: 'Salvar assinatura', v: () => (riscou ? $('assPad').toDataURL('image/png') : 'vazia') }])
    });
    const limpar = ligarPad($('assPad'), () => { riscou = true; });
    $('assLimpar').onclick = () => { limpar(); riscou = false; };
    return pr;
  }
  async function assinar() {
    const v = G.visita; if (!G.visitaReal) return;
    const r = await pad('Assinatura do cliente', 'Peça para o cliente assinar com o dedo. A assinatura vai no termo de entrega, sobre a linha do cliente.', assinaturaOk(v.assinaturaEntrega));
    if (r === 'apagar') { delete v.assinaturaEntrega; delete v.assinaturaEntregaEm; await G.salvarVisita(true); G.aviso('Assinatura apagada.'); }
    else if (r === 'vazia') G.aviso('Nada assinado: a assinatura não foi salva.');
    else if (assinaturaOk(r)) { v.assinaturaEntrega = r; v.assinaturaEntregaEm = Date.now(); await G.salvarVisita(true); G.aviso('Assinatura salva. Ela vai no termo de entrega.'); }
    botaoAssinar();
  }
  if ($('edAssinar')) { $('edAssinar').onclick = assinar; G.aoMudar(() => botaoAssinar()); }

  window.Entrega = { gerar, assinaturaOk, botaoAssinar, pad, ligarPad };
})();
