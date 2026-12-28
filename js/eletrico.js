/* Giba Sol – projeto elétrico do sistema: placas por string, cabos, proteções
   e o diagrama unifilar simplificado para o pedido de ligação na Celesc.
   Regras usadas:
   - ABNT NBR 16690:2019 (arranjos fotovoltaicos): fusível de string só quando a corrente reversa
     das outras strings passa do que a placa aguenta; fusível entre 1,5 e 2,4 × Isc e no máximo
     a corrente reversa da placa; queda de tensão no CC recomendada até 3%.
   - ABNT NBR 5410:2004: cabo do lado CA pela tabela 36 (método B1, cobre, PVC 70 °C),
     disjuntor entre a corrente do circuito e a capacidade do cabo, seção mínima 2,5 mm².
   - Celesc I-432.0004 (item 5.2.3): diagrama unifilar simplificado com potências e proteções,
     corrente do disjuntor só na entrada, sem seção de cabos. Placa de advertência (item 7.2).
   O cálculo é uma conferência de projeto: o responsável técnico confere com as folhas dos
   equipamentos antes de assinar a ART. */
(function () {
  'use strict';
  const FUSIVEIS = [6, 8, 10, 12, 15, 16, 20, 25, 30, 32];
  const DISJUNTORES = [10, 16, 20, 25, 32, 40, 50, 63, 70, 80, 100, 125];
  // NBR 5410, tabela 36, método B1 (eletroduto em parede), cobre, PVC 70 °C: [mm², 2 carregados, 3 carregados]
  const CABO_CA = [[2.5, 24, 21], [4, 32, 28], [6, 41, 36], [10, 57, 50], [16, 76, 68], [25, 101, 89], [35, 125, 110], [50, 151, 134]];
  // Cabo solar: resistência a 20 °C em ohm por km (valores usuais de catálogo, classe 5 estanhado)
  const CABO_CC = [[4, 5.09], [6, 3.39], [10, 1.95], [16, 1.24]];
  const QUENTE = 1 + 0.00393 * (70 - 20); // resistência do cobre a 70 °C
  const RHO_CA = 0.0172 * QUENTE;         // ohm·mm²/m do cobre a 70 °C
  const DPS_CC = [600, 1000, 1100, 1500];
  const PADRAO = { coefVoc: -0.30, coefP: -0.35, tmin: 0, tmax: 35 };
  const CAMPOS_FOLHA = ['voc', 'vmp', 'isc', 'imp', 'coefVoc', 'coefP', 'irev', 'invP', 'invVmax', 'mpptMin', 'mpptMax', 'nMppt', 'imax', 'iscMax', 'invIca', 'invFases'];

  const pos = (x) => (typeof x === 'number' && isFinite(x) && x > 0 ? x : null);
  const numero = (x) => (typeof x === 'number' && isFinite(x) ? x : null);
  const proximo = (lista, x) => lista.find(v => v >= x - 1e-9) || null;

  // Divide N placas em strings que cabem na faixa de tensão e nas entradas (MPPT) do inversor.
  // Strings na mesma entrada têm o mesmo número de placas. Usa o menor número de strings possível
  // (tensão mais alta, menos cabo) e espalha pelas entradas livres.
  function arranjar(N, nMin, nMax, nMppt, porMppt, sMin) {
    if (!(N > 0) || !(nMax >= 1) || nMin > nMax) return null;
    for (let s = Math.max(1, Math.ceil(N / nMax), sMin || 1); s <= Math.min(N, nMppt * porMppt); s++) {
      const base = Math.floor(N / s), resto = N % s;
      if (base < nMin || base + (resto ? 1 : 0) > nMax) continue;
      const grupos = [];
      if (resto) grupos.push({ placas: base + 1, qtd: resto });
      grupos.push({ placas: base, qtd: s - resto });
      const precisa = grupos.reduce((a, g) => a + Math.ceil(g.qtd / porMppt), 0);
      if (precisa > nMppt) continue;
      const entradas = [];
      for (const g of grupos) { let q = g.qtd; while (q > 0) { const k = Math.min(porMppt, q); entradas.push({ placas: g.placas, strings: k }); q -= k; } }
      while (entradas.length < nMppt) {
        const i = entradas.findIndex(x => x.strings > 1); if (i < 0) break;
        entradas[i].strings--; entradas.push({ placas: entradas[i].placas, strings: 1 });
      }
      return { strings: s, entradas };
    }
    return null;
  }

  /* Cálculo.
     x: { n: placas, placaW, micro: {qtd, w} | null, inversorKw, lig: 'mono'|'bi'|'tri', distQuadro, e: dados da folha e do local } */
  function calcular(x) {
    const e = x.e || {}, r = { avisos: [], faltam: [], notas: [] };
    r.n = x.n || 0; r.kwp = r.n * (x.placaW || 0) / 1000; r.micro = !!x.micro;
    const tmin = numero(e.tmin) != null ? e.tmin : PADRAO.tmin, tmax = numero(e.tmax) != null ? e.tmax : PADRAO.tmax;
    r.tmin = tmin; r.tmax = tmax; r.tCelMax = tmax + 35; // placa sobre telhado chega a ~35 °C acima do ar
    // ---------- lado CA ----------
    const pCA = pos(e.invP) || (x.micro ? x.micro.qtd * x.micro.w / 1000 : pos(x.inversorKw));
    r.pCA = pCA;
    let fases = e.invFases || (x.lig === 'tri' && pCA > 10 ? 'tri' : 'mono');
    if (fases === 'tri' && x.lig !== 'tri') { r.avisos.push('Inversor trifásico pede ligação trifásica; a ficha está como ' + (x.lig === 'bi' ? 'bifásica' : 'monofásica') + '.'); }
    r.fases = fases; r.vCA = fases === 'tri' ? 380 : 220;
    if (pCA) {
      r.iCA = pos(e.invIca) || (fases === 'tri' ? pCA * 1000 / (Math.sqrt(3) * 380) : pCA * 1000 / 220);
      r.iCAestimada = !pos(e.invIca);
      r.disjuntor = proximo(DISJUNTORES, r.iCA * 1.25);
      const col = fases === 'tri' ? 2 : 1, L = pos(e.distCA) || pos(x.distQuadro);
      r.distCA = L;
      for (const c of CABO_CA) {
        if (c[col] < r.disjuntor) continue;
        const queda = L ? (fases === 'tri' ? Math.sqrt(3) : 2) * L * RHO_CA * r.iCA / c[0] / r.vCA * 100 : null;
        r.caboCA = c[0]; r.capCA = c[col]; r.quedaCA = queda;
        if (queda == null || queda <= 2) break;
      }
      if (!L) r.faltam.push('distância do inversor até o quadro');
      else if (r.quedaCA > 2) r.avisos.push('Queda no cabo CA acima de 2%: com a rede alta, o inversor pode desligar por sobretensão.');
      r.dpsCA = fases === 'tri' ? 'DPS classe II, 275 V, 20 kA, um por fase e neutro' : 'DPS classe II, 275 V, 20 kA, na fase e no neutro';
    } else r.faltam.push('potência do inversor');
    if (pCA >= 5 && fases === 'mono' && x.lig !== 'mono' && !x.micro) r.notas.push('A Celesc pede equilibrar a geração entre as fases (I-432.0004, item 5.7.4). Com um inversor monofásico de ' + String(Math.round(pCA * 10) / 10).replace('.', ',') + ' kW numa ligação ' + (x.lig === 'tri' ? 'trifásica' : 'bifásica') + ', confira se ela aceita, ou ' + (x.lig === 'tri' ? 'use inversor trifásico' : 'divida em dois inversores, um em cada fase') + '.');
    r.aterramento = 'Estrutura e molduras ligadas ao terra com cabo de cobre de no mínimo 6 mm² (16 mm² se a casa tiver para-raios)';
    if (x.micro) {
      r.notas.push('Microinversores: cada um recebe até ' + (x.micro.porMicro || 4) + ' placas. Confira na folha quantos podem ficar no mesmo circuito.');
      if (x.micro.qtd > 1 && x.lig !== 'mono') r.notas.push('Ligação ' + (x.lig === 'tri' ? 'trifásica' : 'bifásica') + ': distribua os microinversores entre as fases, para não sobrecarregar uma só.');
      if (r.iCA > 40) r.avisos.push('Corrente total de ' + Math.round(r.iCA) + ' A: divida os microinversores em mais de um circuito, cada um com o seu disjuntor, pelo limite do fabricante.');
      return r;
    }
    // ---------- lado CC (inversor central) ----------
    const voc = pos(e.voc), vmp = pos(e.vmp), isc = pos(e.isc), imp = pos(e.imp);
    const vmax = pos(e.invVmax), mMin = pos(e.mpptMin), mMax = pos(e.mpptMax);
    const nMppt = Math.max(1, Math.round(pos(e.nMppt) || 1)), imax = pos(e.imax), iscMax = pos(e.iscMax);
    const coefVoc = numero(e.coefVoc) != null ? -Math.abs(e.coefVoc) : PADRAO.coefVoc;
    const coefP = numero(e.coefP) != null ? -Math.abs(e.coefP) : PADRAO.coefP;
    if (numero(e.coefVoc) == null && pos(e.voc)) r.notas.push('Coeficiente da tensão (Voc) não preenchido: usei -0,30 %/°C.');
    if (!voc) r.faltam.push('Voc da placa'); if (!vmp) r.faltam.push('Vmp da placa'); if (!isc) r.faltam.push('Isc da placa');
    if (!vmax) r.faltam.push('tensão máxima CC do inversor'); if (!mMin || !mMax) r.faltam.push('faixa do MPPT do inversor');
    if (!voc || !vmp || !vmax || !mMin || !mMax) return r;
    r.vocFrio = voc * (1 + coefVoc / 100 * (tmin - 25));
    r.vmpFrio = vmp * (1 + coefP / 100 * (tmin - 25));
    r.vmpQuente = vmp * (1 + coefP / 100 * (r.tCelMax - 25));
    r.nMax = Math.floor(vmax / r.vocFrio);
    r.nMin = Math.ceil(mMin / r.vmpQuente);
    r.nMaxMppt = Math.floor(mMax / r.vmpFrio);
    if (r.nMin > r.nMax) { r.avisos.push('Esta placa não combina com este inversor: a faixa de tensão não fecha.'); return r; }
    // strings em paralelo por entrada: limitado pela corrente
    let porMppt = 1;
    if (isc && (iscMax || imax)) porMppt = Math.max(1, Math.floor((iscMax ? iscMax / isc : imax / (imp || isc)) + 1e-9));
    else r.notas.push('Sem a corrente máxima por entrada do inversor: considerei 1 string por entrada.');
    r.porMppt = porMppt; r.nMppt = nMppt;
    const nTopo = Math.min(r.nMax, Math.max(r.nMin, r.nMaxMppt));
    const n2 = x.n2 > 0 ? Math.min(Math.round(x.n2), r.n) : 0;
    if (n2 > 0 && n2 < r.n) {
      // duas águas: cada água em entradas próprias (direções diferentes não podem dividir a mesma entrada)
      r.duasAguas = true;
      if (nMppt < 2) r.avisos.push('Placas em duas águas num inversor de 1 entrada: a água mais fraca puxa a outra para baixo. Use inversor com 2 entradas (MPPT) ou microinversores.');
      else {
        for (let m1 = nMppt - 1; m1 >= 1 && !r.arranjo; m1--) {
          const a1 = arranjar(r.n - n2, r.nMin, nTopo, m1, porMppt) || arranjar(r.n - n2, r.nMin, r.nMax, m1, porMppt);
          const b2 = arranjar(n2, r.nMin, nTopo, nMppt - m1, porMppt) || arranjar(n2, r.nMin, r.nMax, nMppt - m1, porMppt);
          if (a1 && b2) r.arranjo = { strings: a1.strings + b2.strings, entradas: a1.entradas.map(e => Object.assign(e, { agua: 1 })).concat(b2.entradas.map(e => Object.assign(e, { agua: 2 }))) };
        }
        if (!r.arranjo) r.avisos.push('Não deu para separar as duas águas nas entradas do inversor (cada água precisa de pelo menos ' + r.nMin + ' placas na string): ajuste as placas de cada lado ou use microinversores.');
      }
    }
    if (!r.arranjo && !(r.duasAguas && nMppt >= 2)) r.arranjo = r.n ? arranjar(r.n, r.nMin, nTopo, nMppt, porMppt) || arranjar(r.n, r.nMin, r.nMax, nMppt, porMppt) : null;
    if (r.n && !r.arranjo && r.duasAguas) return r;
    if (r.n && !r.arranjo) {
      if (r.n < r.nMin) r.avisos.push('Com ' + r.n + (r.n === 1 ? ' placa' : ' placas') + ', a tensão fica abaixo do mínimo do inversor: são precisas pelo menos ' + r.nMin + ' placas na string. Use microinversor ou mais placas.');
      else r.avisos.push('Não consegui dividir ' + r.n + ' placas neste inversor (máximo de ' + nMppt * porMppt + (nMppt * porMppt === 1 ? ' string' : ' strings') + ' de ' + r.nMax + '): mude o número de placas ou o inversor.');
      return r;
    }
    if (!r.arranjo) return r;
    // outra forma: uma string em cada entrada (bom quando as placas ficam em águas diferentes do telhado)
    if (!r.duasAguas && r.arranjo.entradas.length < nMppt) {
      const alt = arranjar(r.n, r.nMin, Math.min(r.nMax, Math.max(r.nMin, r.nMaxMppt)), nMppt, porMppt, nMppt);
      if (alt && alt.entradas.length === nMppt) r.alternativa = alt;
    }
    let maiorParalelo = 1, maiorString = 0;
    for (const en of r.arranjo.entradas) {
      en.voc = en.placas * r.vocFrio; en.vmp = en.placas * vmp;
      en.vmpQuente = en.placas * r.vmpQuente;
      if (isc) en.isc = en.strings * isc;
      if (imp) en.imp = en.strings * imp;
      maiorParalelo = Math.max(maiorParalelo, en.strings); maiorString = Math.max(maiorString, en.placas);
      if (en.placas * r.vmpFrio > mMax) en.aviso = 'acima do MPPT no frio (perde um pouco de energia, sem risco)';
      if (imax && imp && en.strings * imp > imax) en.aviso = 'corrente acima da entrada: o inversor limita (perde energia no pico)';
    }
    r.vocMaxString = maiorString * r.vocFrio;
    r.folgaV = (1 - r.vocMaxString / vmax) * 100;
    // fusível de string (NBR 16690)
    if (isc) {
      const reversa = (maiorParalelo - 1) * 1.25 * isc, irev = pos(e.irev);
      r.correnteReversa = reversa;
      if (maiorParalelo >= 3 || (irev && reversa > irev)) {
        const lo = 1.5 * isc, hi = Math.min(2.4 * isc, irev || Infinity);
        r.fusivel = proximo(FUSIVEIS, lo);
        if (!r.fusivel || r.fusivel > hi) r.avisos.push('Fusível de string fora da faixa: confira a corrente reversa máxima na folha da placa.');
        r.fusivelTxt = 'Fusível gPV ' + (r.fusivel || '?') + ' A, ' + (r.vocMaxString > 1000 ? 1500 : r.vocMaxString > 600 ? 1000 : 600) + ' Vcc, no positivo e no negativo de cada string';
      } else if (maiorParalelo === 2 && !irev) r.notas.push('Com 2 strings na mesma entrada, confira a corrente reversa da placa para dispensar o fusível.');
      else r.fusivelTxt = 'Sem fusível de string (no máximo ' + maiorParalelo + (maiorParalelo === 1 ? ' string' : ' strings') + ' por entrada)';
    }
    // cabo CC por queda de tensão (meta 1%, norma recomenda até 3%)
    const Lcc = pos(e.distCC);
    if (Lcc && imp) {
      const menorV = Math.min(...r.arranjo.entradas.map(en => en.placas)) * vmp;
      for (const c of CABO_CC) {
        const q = 2 * Lcc * (c[1] / 1000) * QUENTE * imp / menorV * 100;
        r.caboCC = c[0]; r.quedaCC = q;
        if (q <= 1) break;
      }
      if (r.quedaCC > 3) r.avisos.push('Queda no cabo CC acima de 3% (limite recomendado pela NBR 16690).');
    } else if (!Lcc) r.faltam.push('distância das placas até o inversor');
    const uDps = Math.max(r.vocMaxString, 1.2 * maiorString * voc);
    r.dpsCC = 'DPS CC classe II, ' + (proximo(DPS_CC, uDps) || 1500) + ' Vcc ou mais (acima de ' + Math.round(r.vocMaxString) + ' V, a tensão da string no frio)';
    r.chaveCC = 'Chave seccionadora CC de ' + (proximo([600, 1000, 1200, 1500], uDps) || 1500) + ' Vcc, ' + Math.max(16, proximo([16, 25, 32, 40, 63], (isc || 13) * maiorParalelo * 1.25) || 63) + ' A (se o inversor não tiver chave)';
    if (r.folgaV < 3) r.avisos.push('A string fica muito perto do limite de tensão do inversor no frio.');
    return r;
  }

  // ---------- medição no dia da instalação (Voc de cada string) ----------
  // faixa esperada da string em aberto: placa de 10 °C (manhã fria) a 60 °C (sol forte)
  function faixaVoc(e, placas) {
    const voc = pos(e.voc); if (!voc) return null;
    const coef = numero(e.coefVoc) != null ? -Math.abs(e.coefVoc) : PADRAO.coefVoc;
    const v = (t) => placas * voc * (1 + coef / 100 * (t - 25));
    return { a25: v(25), min: v(60), max: v(10) };
  }
  function conferirMedida(e, placas, medido) {
    const f = faixaVoc(e, placas); if (!f || !(medido > 0)) return null;
    const ok = medido >= f.min * 0.97 && medido <= f.max * 1.03;
    return { ok, dif: (medido / f.a25 - 1) * 100, faixa: f };
  }

  // ---------- lista de material para pedir ao fornecedor ----------
  // Quantidades de cabo com 10% de sobra; estrutura pedida como kit pelo número de placas e tipo de telhado.
  function material(x, r) {
    const L = [], e = x.e || {}, add = (q, u, t) => { if (q > 0) L.push([q, u, t]); };
    const sobra = (m) => Math.ceil(m * 1.1);
    const nomeP = x.modulo || (x.placaW ? x.placaW + ' W' : ''), nomeI = x.inversor || (r.pCA ? String(r.pCA).replace('.', ',') + ' kW' : '');
    add(r.n, 'un', /^(placa|m[oó]dulo)/i.test(nomeP) ? nomeP : 'Módulo fotovoltaico ' + nomeP);
    if (r.micro) add(x.micro.qtd, 'un', (/^micro/i.test(x.inversor) ? x.inversor : 'Microinversor ' + (x.inversor || (x.micro.w + ' W'))) + ' com cabos de ligação');
    else add(1, 'un', (/^inversor/i.test(nomeI) ? nomeI : 'Inversor ' + nomeI) + (/trif|monof/i.test(nomeI) ? '' : (r.fases === 'tri' ? ', trifásico 380 V' : ', monofásico 220 V')));
    const tel = { 'Cerâmica': 'telhado cerâmico (ganchos)', 'Fibrocimento': 'telhado de fibrocimento (parafuso estrutural)', 'Metálico (zinco)': 'telhado metálico (mini trilho)', 'Metálico (sanduíche)': 'telha sanduíche (mini trilho)', 'Laje': 'laje (triângulo)', 'Solo': 'solo (estrutura de chão)' }[x.telhado];
    add(r.n, 'placas', 'Kit de estrutura de fixação ' + (tel ? 'para ' + tel : '(falta o tipo de telhado na ficha)') + ', com trilhos, emendas, grampos e terminais');
    if (!r.micro && r.arranjo) {
      const s = r.arranjo.strings, Lcc = pos(e.distCC);
      if (Lcc) { add(sobra(Lcc * s), 'm', 'Cabo solar ' + (r.caboCC || 6) + ' mm² vermelho (positivo)'); add(sobra(Lcc * s), 'm', 'Cabo solar ' + (r.caboCC || 6) + ' mm² preto (negativo)'); }
      add(s * 2, 'pares', 'Conector MC4 (macho e fêmea)');
      if (r.fusivel) add(s * 2, 'un', 'Fusível gPV ' + r.fusivel + ' A com porta-fusível');
      add(1, 'un', 'String box com chave seccionadora CC e DPS CC (' + (proximo(DPS_CC, Math.max(r.vocMaxString || 0, 1.2 * Math.max(...r.arranjo.entradas.map(en => en.placas)) * (pos(e.voc) || 0))) || 1000) + ' Vcc), ' + s + (s === 1 ? ' entrada' : ' entradas'));
    } else if (r.micro) add(1, 'un', 'Cabo tronco e tampas finais dos microinversores (conforme o fabricante)');
    if (r.disjuntor) add(1, 'un', 'Disjuntor ' + (r.fases === 'tri' ? 'tripolar ' : 'bipolar ') + r.disjuntor + ' A curva C');
    add(1, 'un', 'DPS CA classe II 275 V 20 kA (' + (r.fases === 'tri' ? '4 polos' : '2 polos') + ')');
    if (r.caboCA && r.distCA) add(sobra(r.distCA * (r.fases === 'tri' ? 4 : 2)), 'm', 'Cabo flexível ' + String(r.caboCA).replace('.', ',') + ' mm² 750 V (fases e neutro)');
    const Lt = (pos(e.distCC) || 0) + (r.distCA || 0);
    if (Lt) { add(sobra(Lt), 'm', 'Cabo de terra 6 mm² verde'); add(sobra(Lt), 'm', 'Eletroduto e conexões (ou eletrocalha) para os cabos'); }
    add(1, 'un', 'Placa de advertência em PVC "Cuidado – risco de choque elétrico – geração própria"');
    add(1, 'pct', 'Abraçadeiras com proteção UV, terminais e fita isolante');
    return L;
  }

  // ---------- pedido de ligação na Celesc (I-432.0004) ----------
  function celesc(r) {
    const abaixo10 = r.pCA && r.pCA < 10;
    return [
      ['Onde pedir', 'No sistema PEP da Celesc, menu GD. O responsável técnico preenche o formulário de solicitação de acesso; depois de enviado, os dados não podem ser alterados (item 5.2.1).'],
      ['ART, TRT ou RRT', 'Do projeto, com geração solar, instalação elétrica em baixa tensão e aterramento. Arquivo com o nome ART.pdf (ou TRT.pdf, RRT.pdf), em PDF de 300 dpi ou mais (item 5.2.2).'],
      ['Diagrama unifilar', 'O diagrama simplificado deste app, sem seção de cabos (item 5.2.3).'],
      ['Memorial descritivo', 'Dispensado para inversor que só funciona ligado à rede e sem transformador (item 5.2.4.1).'],
      ['Certificado do inversor', abaixo10 ? 'Dispensado: inversor abaixo de 10 kW com registro no INMETRO (item 5.2.5.1). Confira o registro antes de comprar.' : 'Inversor de 10 kW ou mais: anexar certificados de anti-ilhamento (IEC 62116), interface com a rede (IEC 61727), harmônicos e cintilação, de laboratório acreditado (item 5.2.5.2), se não tiver registro no INMETRO.'],
      ['Outras unidades', 'Se o crédito for dividido com outras unidades, informar quais e o percentual de cada uma no pedido (item 5.2.1.2).'],
      ['Placa de advertência', 'Fixar junto ao padrão de entrada antes da vistoria: "CUIDADO – RISCO DE CHOQUE ELÉTRICO – GERAÇÃO PRÓPRIA", em PVC de 1 mm, sem adesivo (item 7.2).'],
      ['Vistoria', 'A ART precisa cobrir também a verificação final da instalação (NBR 5410, seção 7). Depois da vistoria a Celesc troca o medidor pelo bidirecional (item 5.3.1).']
    ];
  }

  // ---------- dados para digitar no formulário de solicitação de acesso (PEP) ----------
  function dadosFormulario(v, x, r) {
    const R = x.R || {}, d = R.dim || {}, pl = R.pl || {}, nf2 = (n, c) => (n == null ? '—' : nf(n, c));
    const lig = { mono: 'Monofásica', bi: 'Bifásica', tri: 'Trifásica' }[x.lig] || '';
    const area = r.n && pl.comp ? r.n * pl.comp * pl.larg : null;
    const pGer = r.pCA ? Math.min(r.kwp, r.pCA) : r.kwp;
    return [
      ['Titular', v.cliente || '—'], ['Unidade consumidora (UC)', v.uc || '—'], ['Endereço', v.endereco || '—'],
      ['Coordenadas', v.lat != null ? v.lat.toFixed(6) + ', ' + v.lon.toFixed(6) : '—'],
      ['Ligação', lig + ' 380/220 V' + (v.disjuntor > 0 ? ', disjuntor geral ' + v.disjuntor + ' A' : '')],
      ['Fonte', 'Solar fotovoltaica, conectada por inversor'],
      ['Potência instalada de geração', nf2(pGer, 2) + ' kW (módulos ' + nf2(r.kwp, 2) + ' kWp; inversores ' + nf2(r.pCA, 2) + ' kW)'],
      ['Módulos', r.n + ' × ' + nf2(x.placaW, 0) + ' Wp' + (x.modulo ? ' · ' + x.modulo : '') + (area ? ' · área de cerca de ' + nf2(area, 1) + ' m²' : '')],
      ['Inversores', r.micro ? x.micro.qtd + ' microinversores de ' + nf2(x.micro.w, 0) + ' W' + (x.inversor ? ' · ' + x.inversor : '') : '1 × ' + nf2(r.pCA, 2) + ' kW' + (x.inversor ? ' · ' + x.inversor : '') + ' · ' + (r.fases === 'tri' ? 'trifásico' : 'monofásico')],
      ['Geração média prevista', R.fin ? nf2(R.fin.geracaoAno / 12, 0) + ' kWh por mês (' + nf2(R.fin.geracaoAno, 0) + ' kWh por ano)' : (d.geracaoMes ? nf2(d.geracaoMes, 0) + ' kWh por mês' : '—')],
      ['Compensação', 'Na própria unidade (sem rateio)']
    ];
  }

  // ---------- dados da ficha ----------
  function entrada(v, Rpronto) {
    const R = Rpronto || window.Proposta.numeros(v), d = R.dim;
    return { n: R.n || 0, placaW: R.pl.w, micro: d.micro || null, inversorKw: d.inversorKw, lig: v.ligacao || 'bi', distQuadro: v.distQuadro, e: v.eletrico || {}, telhado: (v.telhado || {}).tipo || '', modulo: v.modulo || '', inversor: v.inversorModelo || '', n2: d.agua2 ? d.agua2.placas : 0, R };
  }


  // ---------- PDFs ----------
  const AZUL = [14, 42, 71], AMARELO = [255, 194, 26], TEXTO = [33, 37, 41], SUAVE = [100, 112, 125], CINZA = [238, 241, 245];
  async function novoPDF(v, titulo, assunto, landscape) {
    const { jsPDF } = await window.Relatorio.carregarJsPDF();
    const cfg = window.Orcamento.dadosProposta();
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: landscape ? 'landscape' : 'portrait' });
    pdf.setProperties({ title: titulo + ' – ' + (v.cliente || 'cliente'), subject: assunto, author: cfg.empresa, creator: 'Giba Sol' });
    try { pdf.setLanguage('pt-BR'); } catch (e) { /* versão antiga */ }
    return { pdf, cfg };
  }
  const fonteDe = (pdf) => (tam, peso, cor) => { pdf.setFont('helvetica', peso || 'normal'); pdf.setFontSize(tam); pdf.setTextColor(...(cor || TEXTO)); };
  const nf = (x, c) => (window.G ? window.G.num(x, c) : String(Math.round(x * 10 ** (c || 0)) / 10 ** (c || 0)));

  function terra(pdf, x, y) { pdf.line(x, y, x, y + 3); pdf.line(x - 3, y + 3, x + 3, y + 3); pdf.line(x - 2, y + 4.2, x + 2, y + 4.2); pdf.line(x - 1, y + 5.4, x + 1, y + 5.4); }
  function disjuntor(pdf, x, y) { // contato aberto com o "x" do disjuntor (IEC 60617)
    pdf.line(x, y, x, y + 3); pdf.line(x, y + 3, x + 3.2, y + 9); pdf.line(x, y + 10, x, y + 13);
    pdf.line(x - 1.2, y + 1.8, x + 1.2, y + 4.2); pdf.line(x + 1.2, y + 1.8, x - 1.2, y + 4.2);
    return y + 13;
  }
  function seccionadora(pdf, x, y) { pdf.line(x, y, x, y + 3); pdf.line(x, y + 3, x + 3.2, y + 9); pdf.line(x - 1.5, y + 3, x + 1.5, y + 3); pdf.line(x, y + 10, x, y + 13); return y + 13; }
  function dps(pdf, x, y, f) { // derivação até o DPS e o terra
    pdf.line(x, y, x + 12, y); pdf.rect(x + 9.5, y + 2, 5, 7); pdf.line(x + 12, y, x + 12, y + 2);
    pdf.line(x + 12, y + 3.5, x + 12, y + 7.5); pdf.line(x + 10.8, y + 6.3, x + 12, y + 7.5); pdf.line(x + 13.2, y + 6.3, x + 12, y + 7.5);
    pdf.line(x + 12, y + 9, x + 12, y + 10); terra(pdf, x + 12, y + 10); f(7.5, 'normal'); pdf.text('DPS', x + 16, y + 6.5);
  }

  async function unifilar(v, x, r) {
    const { pdf, cfg } = await novoPDF(v, 'Diagrama unifilar', 'Diagrama unifilar simplificado de microgeração fotovoltaica (Celesc I-432.0004, item 5.2.3)');
    const f = fonteDe(pdf), W = 210, M = 14;
    pdf.setFillColor(...AZUL); pdf.rect(0, 0, W, 10, 'F');
    f(8.5, 'bold', [255, 255, 255]); pdf.text(cfg.empresa.toUpperCase(), M, 6.6);
    f(8.5, 'normal', [255, 255, 255]); pdf.text('Diagrama unifilar · Microgeração fotovoltaica', W - M, 6.6, { align: 'right' });
    f(14, 'bold', AZUL); pdf.text('Diagrama unifilar simplificado', M, 20);
    f(9, 'normal', SUAVE); pdf.text('Microgeração distribuída por fonte solar fotovoltaica conectada à rede de baixa tensão da Celesc', M, 25.5);
    pdf.setDrawColor(...TEXTO); pdf.setLineWidth(0.35);
    const X = 62; let y = 34;
    // rede
    pdf.setFillColor(...CINZA); pdf.rect(X - 26, y, 52, 10, 'FD'); f(9, 'bold'); pdf.text('REDE CELESC – BT 380/220 V', X, y + 6.3, { align: 'center' });
    y += 10; pdf.line(X, y, X, y + 6); y += 6;
    f(7.5, 'normal', SUAVE); pdf.text('Ponto de conexão (ponto de entrega)', X + 4, y - 1.5);
    pdf.setDrawColor(...TEXTO); pdf.circle(X, y + 6, 6); f(8, 'bold'); pdf.text('kWh', X, y + 7.2, { align: 'center' });
    f(8, 'normal'); pdf.text('Medidor bidirecional (da Celesc)', X + 9, y + 7);
    y += 12; pdf.line(X, y, X, y + 4); y += 4;
    const lig = { mono: 'monopolar', bi: 'bipolar', tri: 'tripolar' }[x.lig] || '';
    y = disjuntor(pdf, X, y); f(8, 'normal');
    pdf.text('Disjuntor geral ' + lig + ' ' + (v.disjuntor > 0 ? nf(v.disjuntor, 0) + ' A' : '____ A'), X + 6, y - 6);
    pdf.text('(entrada de energia, ligação ' + ({ mono: 'monofásica', bi: 'bifásica', tri: 'trifásica' }[x.lig] || '') + ')', X + 6, y - 2.5);
    pdf.line(X, y, X, y + 4); y += 4;
    dps(pdf, X, y, f); pdf.line(X, y, X, y + 19); y += 19;
    // quadro
    const xCarga = X - 20, xFV = X + 48;
    pdf.setLineWidth(1.1); pdf.line(xCarga, y, xFV, y); pdf.setLineWidth(0.35);
    f(8, 'bold'); pdf.text('QUADRO DE DISTRIBUIÇÃO', (xCarga + xFV) / 2, y + 5, { align: 'center' });
    // cargas
    pdf.line(xCarga, y, xCarga, y + 6); disjuntor(pdf, xCarga, y + 6); pdf.line(xCarga, y + 19, xCarga, y + 24);
    pdf.rect(xCarga - 14, y + 24, 28, 9); f(8, 'normal'); pdf.text('Cargas da casa', xCarga, y + 29.6, { align: 'center' });
    // ramal da geração
    let yf = y; pdf.line(xFV, yf, xFV, yf + 6); yf = disjuntor(pdf, xFV, yf + 6);
    f(8, 'normal'); pdf.text('Disjuntor do sistema solar' + (r.disjuntor ? ' ' + (r.fases === 'tri' ? 'tripolar' : 'bipolar') + ' ' + r.disjuntor + ' A' : ''), xFV + 6, yf - 6);
    pdf.line(xFV, yf, xFV, yf + 4); yf += 4; dps(pdf, xFV, yf, f); pdf.line(xFV, yf, xFV, yf + 14); yf += 14;
    // inversor
    const bx = xFV - 34, bw = 86, bh = 29;
    pdf.setFillColor(...CINZA); pdf.rect(bx, yf, bw, bh, 'FD');
    f(9, 'bold', AZUL); pdf.text(r.micro ? 'MICROINVERSORES' : 'INVERSOR FOTOVOLTAICO', bx + 4, yf + 6);
    const pinst = r.micro ? x.micro.qtd + ' × ' + nf(x.micro.w, 0) + ' W = ' + nf(r.pCA, 2) + ' kW' : nf(r.pCA || 0, 2) + ' kW';
    const linhas = [
      (v.inversorModelo ? v.inversorModelo + ' · ' : '') + pinst,
      'Saída ' + (r.fases === 'tri' ? 'trifásica 380 V' : 'monofásica 220 V') + ', 60 Hz, sem transformador',
      r.pCA >= 10 ? 'Certificados de anti-ilhamento e interface com a rede (IEC 62116 e 61727)' : 'Com registro no INMETRO (NBR 16149 e 16150)',
      'Proteções internas: 27, 59, 81U, 81O, 25 e 78 (anti-ilhamento)'
    ];
    f(7.6, 'normal'); linhas.forEach((t, i) => pdf.text(pdf.splitTextToSize(t, bw - 8)[0], bx + 4, yf + 10.5 + i * 4.3));
    yf += bh;
    if (!r.micro) {
      pdf.line(xFV, yf, xFV, yf + 4); yf += 4;
      yf = seccionadora(pdf, xFV, yf); f(8, 'normal'); pdf.text('Chave seccionadora CC', xFV + 6, yf - 6);
      pdf.line(xFV, yf, xFV, yf + 3); yf += 3; dps(pdf, xFV, yf, f); f(7.5, 'normal'); pdf.text('CC', xFV + 23, yf + 6.5);
      if (r.fusivel) { pdf.rect(xFV - 1.5, yf + 12, 3, 6); pdf.line(xFV, yf + 12, xFV, yf + 18); f(8, 'normal'); pdf.text('Fusíveis de string ' + r.fusivel + ' A', xFV - 4, yf + 16, { align: 'right' }); pdf.line(xFV, yf, xFV, yf + 12); pdf.line(xFV, yf + 18, xFV, yf + 22); yf += 22; }
      else { pdf.line(xFV, yf, xFV, yf + 16); yf += 16; }
    } else { pdf.line(xFV, yf, xFV, yf + 8); yf += 8; }
    // arranjo (a caixa cresce com o texto)
    f(7.6, 'normal');
    const tMod = pdf.splitTextToSize(r.n + ' módulos de ' + nf(x.placaW, 0) + ' Wp = ' + nf(r.kwp, 2) + ' kWp' + (v.modulo ? ' (' + v.modulo + ')' : ''), bw - 8);
    const arr = r.arranjo ? r.arranjo.entradas.map((en, i) => 'MPPT ' + (i + 1) + ': ' + (en.strings > 1 ? en.strings + ' × ' : '') + en.placas + ' módulos' + (en.agua ? ' (água ' + en.agua + ')' : '')).join(' · ') : (r.micro ? 'Até ' + (x.micro.porMicro || 4) + ' módulos por microinversor' : '');
    const tArr = arr ? pdf.splitTextToSize(arr, bw - 8) : [];
    const ah = 15 + (tMod.length + tArr.length) * 3.9;
    pdf.setFillColor(255, 255, 255); pdf.rect(bx, yf, bw, ah);
    f(9, 'bold', AZUL); pdf.text('ARRANJO FOTOVOLTAICO', bx + 4, yf + 6);
    f(7, 'normal', SUAVE); pdf.text('Estrutura aterrada', bx + bw - 4, yf + 6, { align: 'right' });
    f(7.6, 'normal'); let yt = yf + 10.8;
    for (const l of tMod.concat(tArr)) { pdf.text(l, bx + 4, yt); yt += 3.9; }
    for (let i = 0; i < Math.min(8, r.n); i++) { pdf.setFillColor(...AZUL); pdf.rect(bx + 4 + i * 9.6, yt - 1.2, 8.4, 4.2, 'F'); }
    pdf.setDrawColor(...TEXTO);
    yf += ah;
    // potências e notas, na coluna da direita (ao lado da rede e do medidor)
    const cx = 120, cw = W - M - cx; let yn = 34;
    const pot = [['Módulos', nf(r.kwp, 2) + ' kWp'], ['Inversores', r.pCA ? nf(r.pCA, 2) + ' kW' : '—'], ['Geração (a menor)', r.pCA ? nf(Math.min(r.kwp, r.pCA), 2) + ' kW' : '—'], ['Outra geração', 'não há (confirmar)']];
    f(8.5, 'bold', AZUL); pdf.text('Potências na unidade (item 5.2.3.1)', cx, yn + 3); yn += 5;
    pot.forEach((p, i) => { pdf.setFillColor(...(i % 2 ? [255, 255, 255] : CINZA)); pdf.rect(cx, yn, cw, 5.6, 'F'); f(7.8, 'normal'); pdf.text(p[0], cx + 1.5, yn + 3.9); f(7.8, 'bold'); pdf.text(p[1], cx + cw - 1.5, yn + 3.9, { align: 'right' }); yn += 5.6; });
    yn += 5; f(7.2, 'normal', SUAVE);
    const notas = ['Placa de advertência junto ao padrão de entrada: "CUIDADO – RISCO DE CHOQUE ELÉTRICO – GERAÇÃO PRÓPRIA", em PVC de 1 mm, sem adesivo (Celesc I-432.0004, item 7.2).',
      'Inversor só em paralelo com a rede e sem transformador: memorial descritivo dispensado (item 5.2.4.1). Abaixo de 10 kW, com registro no INMETRO, dispensa certificados (item 5.2.5.1).',
      'Sem seção de condutores (item 5.2.3.4). Sem escala.'];
    for (const t of notas) { const ls = pdf.splitTextToSize('• ' + t, cw); pdf.text(ls, cx, yn); yn += ls.length * 3.2 + 1.5; }
    // carimbo
    const yc = 297 - 36; pdf.setDrawColor(...AZUL); pdf.setLineWidth(0.5); pdf.rect(M, yc, W - 2 * M, 28);
    pdf.line(M, yc + 9.5, W - M, yc + 9.5); pdf.line(M, yc + 19, W - M, yc + 19); pdf.line(W / 2 + 10, yc, W / 2 + 10, yc + 28);
    const campo = (rot, val, cx, cy) => {
      f(6.5, 'normal', SUAVE); pdf.text(rot, cx, cy + 3);
      const t = String(val || '—'), larg = W / 2 - 18; let tam = 8.5;
      f(tam, 'bold'); while (pdf.getTextWidth(t) > larg && tam > 6.5) { tam -= 0.5; f(tam, 'bold'); }
      const l = pdf.splitTextToSize(t, larg);
      pdf.text(l.length > 1 ? l[0].replace(/\s+\S*$/, '') + '…' : l[0], cx, cy + 7.5);
    };
    campo('Cliente', v.cliente, M + 2, yc); campo('Unidade consumidora (UC)', v.uc || '____________', W / 2 + 12, yc);
    campo('Endereço', v.endereco, M + 2, yc + 9.5); campo('Data', window.G.data(Date.now()) + ' · sem escala', W / 2 + 12, yc + 9.5);
    campo('Responsável técnico', (cfg.responsavel || '____________') + (cfg.registro ? ' · ' + cfg.registro : ''), M + 2, yc + 19); campo('Empresa', cfg.empresa + ' · ' + cfg.telefone, W / 2 + 12, yc + 19);
    return pdf;
  }

  async function memoria(v, x, r) {
    const { pdf, cfg } = await novoPDF(v, 'Memória de cálculo elétrico', 'Strings, cabos e proteções do sistema fotovoltaico');
    const f = fonteDe(pdf), W = 210, H = 297, M = 16, LW = W - 2 * M, e = x.e || {};
    let y = 0, secao = 0;
    const cab = () => { pdf.setFillColor(...AZUL); pdf.rect(0, 0, W, 10, 'F'); f(8.5, 'bold', [255, 255, 255]); pdf.text(cfg.empresa.toUpperCase(), M, 6.6); f(8.5, 'normal', [255, 255, 255]); pdf.text('Memória de cálculo elétrico · ' + (v.cliente || ''), W - M, 6.6, { align: 'right' }); y = 20; };
    const cabe = (h) => { if (y + h > H - 20) { pdf.addPage(); cab(); } };
    const titulo = (t) => { cabe(26); secao++; pdf.setFillColor(...AZUL); pdf.rect(M, y, LW, 8.5, 'F'); pdf.setFillColor(...AMARELO); pdf.rect(M, y, 2.5, 8.5, 'F'); f(11, 'bold', [255, 255, 255]); pdf.text(secao + '. ' + t, M + 6, y + 5.9); y += 13; };
    const tabela = (linhas) => { linhas.forEach((l, i) => { const ls = pdf.splitTextToSize(String(l[1]), LW * 0.58); const h = Math.max(6.4, ls.length * 4.2 + 2.2); cabe(h); pdf.setFillColor(...(i % 2 ? [255, 255, 255] : CINZA)); pdf.rect(M, y, LW, h, 'F'); f(9, 'normal', SUAVE); pdf.text(l[0], M + 2, y + 4.4); f(9, 'bold'); pdf.text(ls, M + LW * 0.4, y + 4.4); y += h; }); y += 4; };
    const par = (t, tam, cor) => { f(tam || 9, 'normal', cor); const ls = pdf.splitTextToSize(t, LW); for (const l of ls) { cabe(5); f(tam || 9, 'normal', cor); pdf.text(l, M, y); y += (tam || 9) * 0.45; } y += 2; };
    cab();
    f(15, 'bold', AZUL); pdf.text('Memória de cálculo elétrico', M, y + 2); y += 9;
    par((v.cliente || 'Cliente') + (v.endereco ? ' · ' + v.endereco : '') + ' · ' + window.G.data(Date.now()), 9.5, SUAVE);
    titulo('Sistema');
    tabela([['Módulos', r.n + ' × ' + nf(x.placaW, 0) + ' Wp = ' + nf(r.kwp, 2) + ' kWp' + (v.modulo ? ' (' + v.modulo + ')' : '')],
      ['Inversor', (r.micro ? x.micro.qtd + ' microinversores de ' + nf(x.micro.w, 0) + ' W' : (v.inversorModelo || 'Inversor central')) + (r.pCA ? ' · ' + nf(r.pCA, 2) + ' kW' : '')],
      ['Ligação da unidade', ({ mono: 'Monofásica', bi: 'Bifásica', tri: 'Trifásica' }[x.lig] || '') + ' 380/220 V' + (v.disjuntor > 0 ? ', disjuntor geral ' + nf(v.disjuntor, 0) + ' A' : '')],
      ['Temperaturas usadas', 'Ar de ' + nf(r.tmin, 0) + ' a ' + nf(r.tmax, 0) + ' °C; placa até ' + nf(r.tCelMax, 0) + ' °C']]);
    if (!r.micro && r.vocFrio) {
      titulo('Placas por string');
      tabela([['Folha da placa', 'Voc ' + nf(e.voc, 2) + ' V · Vmp ' + nf(e.vmp, 2) + ' V · Isc ' + nf(e.isc || 0, 2) + ' A · Imp ' + nf(e.imp || 0, 2) + ' A'],
        ['Folha do inversor', 'Máx. ' + nf(e.invVmax, 0) + ' Vcc · MPPT ' + nf(e.mpptMin, 0) + ' a ' + nf(e.mpptMax, 0) + ' V · ' + (r.nMppt || 1) + ' entrada(s)' + (e.imax ? ' · ' + nf(e.imax, 1) + ' A por entrada' : '')],
        ['Voc da placa no frio', nf(r.vocFrio, 2) + ' V = Voc × (1 + coef. × (' + nf(r.tmin, 0) + ' - 25))'],
        ['Vmp da placa no calor', nf(r.vmpQuente, 2) + ' V (placa a ' + nf(r.tCelMax, 0) + ' °C)'],
        ['Máximo por string', r.nMax + ' placas (tensão máxima do inversor ÷ Voc no frio)'],
        ['Mínimo por string', r.nMin + ' placas (MPPT mínimo ÷ Vmp no calor)'],
        ['Folga no frio', nf(r.folgaV || 0, 1) + '% abaixo da tensão máxima']]);
      if (r.arranjo) tabela(r.arranjo.entradas.map((en, i) => ['Entrada ' + (i + 1) + (en.agua ? ' · água ' + en.agua : ''), en.strings + ' × ' + en.placas + ' placas · Voc ' + nf(en.voc, 0) + ' V no frio · Vmp ' + nf(en.vmp, 0) + ' V' + (en.isc ? ' · Isc ' + nf(en.isc, 1) + ' A' : '') + (en.aviso ? ' · ' + en.aviso : '')]));
      titulo('Lado CC');
      const l = [];
      if (r.fusivelTxt) l.push(['Fusível de string', r.fusivelTxt + (r.correnteReversa > 0 ? ' (corrente reversa possível ' + nf(r.correnteReversa, 1) + ' A)' : '')]);
      if (r.chaveCC) l.push(['Chave seccionadora', r.chaveCC]);
      if (r.dpsCC) l.push(['DPS CC', r.dpsCC]);
      if (r.caboCC) l.push(['Cabo solar', nf(r.caboCC, 0) + ' mm², ' + nf(e.distCC, 0) + ' m, queda de ' + nf(r.quedaCC, 2) + '% (meta 1%; NBR 16690 recomenda até 3%)']);
      tabela(l);
    }
    if (r.pCA) {
      titulo('Lado CA');
      tabela([['Corrente de saída', nf(r.iCA, 1) + ' A' + (r.iCAestimada ? ' (potência ÷ tensão)' : ' (folha do inversor)')],
        ['Disjuntor', r.disjuntor ? (r.fases === 'tri' ? 'Tripolar ' : 'Bipolar ') + r.disjuntor + ' A, curva C (1,25 × corrente de saída)' : 'Acima de 125 A: projeto especial'],
        ['Cabo', r.caboCA ? nf(r.caboCA, 1) + ' mm² cobre, isolação 750 V; capacidade ' + r.capCA + ' A (NBR 5410, tabela 36, método B1)' : '—'],
        ['Queda de tensão', r.quedaCA != null ? nf(r.quedaCA, 2) + '% em ' + nf(r.distCA, 0) + ' m (meta até 2% para o inversor não desligar por sobretensão)' : 'Falta a distância até o quadro'],
        ['DPS CA', r.dpsCA], ['Aterramento', r.aterramento]]);
    }
    if (r.avisos.length || r.faltam.length || r.notas.length) {
      titulo('Pontos de atenção');
      for (const a of r.avisos) par('• ' + a, 9, [176, 0, 32]);
      if (r.faltam.length) par('• Faltou preencher: ' + r.faltam.join(', ') + '.');
      for (const t of r.notas) par('• ' + t);
    }
    const lista = material(x, r);
    if (lista.length) { titulo('Lista de material'); tabela(lista.map(l => [l[0] + ' ' + l[1], l[2]])); par('Quantidades de cabo com 10% de sobra. A estrutura vai como kit pelo número de placas: confira com o fornecedor o tamanho dos trilhos para o desenho do telhado.', 8.5, SUAVE); }
    titulo('Dados para o formulário da Celesc'); tabela(dadosFormulario(v, x, r));
    titulo('Pedido de ligação na Celesc'); tabela(celesc(r)); par('Conforme a Celesc I-432.0004 na versão de outubro de 2020 publicada no site da Celesc; confira se saiu revisão mais nova.', 8.5, SUAVE);
    titulo('Referências');
    par('ABNT NBR 16690:2019 (instalações elétricas de arranjos fotovoltaicos); ABNT NBR 5410:2004 (instalações elétricas de baixa tensão); Celesc I-432.0004 (conexão de micro e minigeração). Os valores são uma conferência de projeto feita a partir das folhas dos equipamentos: o responsável técnico confere antes de assinar a ART.', 8.5, SUAVE);
    const n = pdf.getNumberOfPages();
    for (let i = 1; i <= n; i++) { pdf.setPage(i); pdf.setDrawColor(...AMARELO); pdf.setLineWidth(0.8); pdf.line(M, H - 14, W - M, H - 14); f(8, 'normal', SUAVE); pdf.text(cfg.empresa + ' · ' + cfg.telefone + (cfg.responsavel ? ' · Resp. técnico: ' + cfg.responsavel + (cfg.registro ? ' (' + cfg.registro + ')' : '') : ''), M, H - 9); pdf.text(i + ' / ' + n, W - M, H - 9, { align: 'right' }); }
    return pdf;
  }

  // ---------- tela da ficha ----------
  const IDS = { elVoc: 'voc', elVmp: 'vmp', elIsc: 'isc', elImp: 'imp', elCoefVoc: 'coefVoc', elCoefP: 'coefP', elIrev: 'irev', elInvP: 'invP', elInvVmax: 'invVmax', elNMppt: 'nMppt', elMpptMin: 'mpptMin', elMpptMax: 'mpptMax', elImax: 'imax', elIscMax: 'iscMax', elInvIca: 'invIca', elTmin: 'tmin', elTmax: 'tmax', elDistCC: 'distCC', elDistCA: 'distCA' };
  function iniciarTela() {
    const G = window.G, $ = (id) => document.getElementById(id);
    if (!G || !$('edEle')) return;
    const atual = () => (G.visitaReal && window.Visitas && window.Visitas.fichaAberta() ? G.visita : null);
    const n = (x, c) => G.num(x, c);
    const guardarFolhas = (e) => { const u = {}; for (const k of CAMPOS_FOLHA) if (e[k] != null && e[k] !== '') u[k] = e[k]; if (Object.keys(u).length) G.D.gravar('eletricoUltimo', u); };
    for (const [id, k] of Object.entries(IDS)) $(id).addEventListener('change', () => {
      const v = atual(); if (!v) return;
      v.eletrico = v.eletrico || {};
      v.eletrico[k] = G.lerNum($(id).value);
      if (k === 'coefVoc' || k === 'coefP') { if (v.eletrico[k] > 0) { v.eletrico[k] = -v.eletrico[k]; $(id).value = v.eletrico[k]; } }
      guardarFolhas(v.eletrico); G.salvarVisita(); mostrar();
    });
    $('edEle').addEventListener('change', (ev) => {
      const inp = ev.target; if (!inp.classList) return;
      const v = atual(); if (!v) return;
      v.eletrico = v.eletrico || {};
      if (inp.classList.contains('el-chk')) { v.eletrico[inp.dataset.k] = inp.checked; G.salvarVisita(); mostrar(); return; }
      if (!inp.classList.contains('el-med')) return;
      if (inp.dataset.k === 'riso') { v.eletrico.riso = G.lerNum(inp.value); G.salvarVisita(); mostrar(); return; }
      const l = Array.isArray(v.eletrico.medido) ? v.eletrico.medido.slice() : [];
      l[+inp.dataset.i] = G.lerNum(inp.value); v.eletrico.medido = l; G.salvarVisita(); mostrar();
    });
    $('elInvFases').addEventListener('change', () => { const v = atual(); if (!v) return; v.eletrico = v.eletrico || {}; v.eletrico.invFases = $('elInvFases').value || null; guardarFolhas(v.eletrico); G.salvarVisita(); mostrar(); });
    // placas e inversores salvos com nome (para escolher na próxima ficha)
    const CP = ['voc', 'vmp', 'isc', 'imp', 'coefVoc', 'coefP', 'irev'], CI = ['invP', 'invVmax', 'mpptMin', 'mpptMax', 'nMppt', 'imax', 'iscMax', 'invIca', 'invFases'];
    const modelos = () => { const m = G.D.ler('modelos', null) || {}; return { placas: Array.isArray(m.placas) ? m.placas : [], inversores: Array.isArray(m.inversores) ? m.inversores : [] }; };
    function listarModelos() {
      const m = modelos();
      for (const [sel, lista, rot, apagar] of [['elModPlaca', m.placas, 'Escolher placa salva', 'elApagarPlaca'], ['elModInv', m.inversores, 'Escolher inversor salvo', 'elApagarInv']]) {
        $(sel).innerHTML = '<option value="">' + (lista.length ? rot + ' (' + lista.length + ')' : 'Nenhum salvo ainda') + '</option>' + lista.map((x, i) => '<option value="' + i + '">' + G.esc(x.nome) + '</option>').join('');
        $(sel).disabled = !lista.length;
        const v = atual(), usado = v ? (sel === 'elModPlaca' ? v.modulo : v.inversorModelo) : null, i = usado ? lista.findIndex(x => x.nome === usado) : -1;
        $(sel).value = i >= 0 ? String(i) : ''; $(apagar).hidden = i < 0;
      }
    }
    async function salvarModelo(tipo) {
      const v = atual(); if (!v) return; const e = v.eletrico || {};
      const placa = tipo === 'placas', chaves = placa ? CP : CI;
      if (placa ? !(e.voc && e.vmp && e.isc) : !(e.invVmax && e.mpptMin && e.mpptMax)) { G.aviso(placa ? 'Preencha pelo menos Voc, Vmp e Isc da placa.' : 'Preencha pelo menos a tensão máxima e a faixa do MPPT do inversor.'); return; }
      const sugestao = (placa ? v.modulo : v.inversorModelo) || '';
      const nome = await G.dialogo({ titulo: placa ? 'Salvar placa' : 'Salvar inversor', html: '<label>Nome (marca e modelo)<input id="mdNome" value="' + G.esc(sugestao) + '" placeholder="' + (placa ? 'Ex.: Canadian 610 W' : 'Ex.: Growatt 5 kW') + '"></label><p class="nota">Fica guardado no celular para escolher nas próximas fichas. Com o mesmo nome, troca o salvo.</p>', botoes: [{ txt: 'Cancelar', v: null, sec: true }, { txt: 'Salvar', v: () => $('mdNome').value.trim() }] });
      if (!nome) return;
      const m = modelos(), x = { nome };
      for (const k of chaves) if (e[k] != null && e[k] !== '') x[k] = e[k];
      if (placa) { const pl = window.Orcamento.placaOk(v.placa); x.w = pl.w; x.comp = pl.comp; x.larg = pl.larg; }
      m[tipo] = m[tipo].filter(y => y.nome !== nome).concat([x]).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      G.D.gravar('modelos', m); listarModelos(); G.aviso((placa ? 'Placa' : 'Inversor') + ' salvo: ' + nome);
    }
    function usarModelo(tipo) {
      const v = atual(), sel = $(tipo === 'placas' ? 'elModPlaca' : 'elModInv'); if (!v || sel.value === '') return;
      const x = modelos()[tipo][+sel.value]; if (!x) return;
      v.eletrico = Object.assign({}, v.eletrico || {});
      if (tipo === 'placas') {
        for (const k of CP) v.eletrico[k] = x[k] != null ? x[k] : null;
        if (x.w) v.placa = Object.assign({}, v.placa || {}, { w: x.w }, x.comp ? { comp: x.comp } : {}, x.larg ? { larg: x.larg } : {});
        v.modulo = x.nome; G.mudou('telhado');
      } else {
        for (const k of CI) v.eletrico[k] = x[k] != null ? x[k] : null;
        v.inversorModelo = x.nome; if (!/micro/i.test(x.nome)) v.tipoInversor = 'central';
      }
      guardarFolhas(v.eletrico); G.salvarVisita(); window.Visitas.preencher();
      listarModelos();
      G.aviso((tipo === 'placas' ? 'Placa: ' : 'Inversor: ') + x.nome);
    }
    async function apagarModelo(tipo) {
      const sel = $(tipo === 'placas' ? 'elModPlaca' : 'elModInv'); if (sel.value === '') return;
      const m = modelos(), x = m[tipo][+sel.value]; if (!x) return;
      if (!(await G.confirmar('Apagar da lista', 'Tirar "' + x.nome + '" da lista de salvos? As fichas que já usam continuam iguais.', 'Apagar'))) return;
      m[tipo].splice(+sel.value, 1); G.D.gravar('modelos', m); listarModelos();
    }
    $('elModPlaca').onchange = () => usarModelo('placas'); $('elModInv').onchange = () => usarModelo('inversores');
    $('elSalvarPlaca').onclick = () => salvarModelo('placas'); $('elSalvarInv').onclick = () => salvarModelo('inversores');
    $('elApagarPlaca').onclick = (ev) => { ev.preventDefault(); apagarModelo('placas'); }; $('elApagarInv').onclick = (ev) => { ev.preventDefault(); apagarModelo('inversores'); };
    $('elUltima').onclick = (ev) => {
      ev.preventDefault(); const v = atual(); if (!v) return;
      const u = G.D.ler('eletricoUltimo', null);
      if (!u) { G.aviso('Ainda não há folha de placa ou inversor preenchida em outra ficha.'); return; }
      v.eletrico = Object.assign({}, v.eletrico || {}, u); G.salvarVisita(); preencher(); G.aviso('Folhas da placa e do inversor copiadas.');
    };
    let fichaVista = null; // abre as folhas só ao entrar numa ficha, não a cada mudança
    let ultimoHtml = '';
    function preencher() {
      const v = atual(); if (!v) return; const e = v.eletrico || {};
      for (const [id, k] of Object.entries(IDS)) if (document.activeElement !== $(id)) $(id).value = e[k] == null ? '' : e[k];
      $('elInvFases').value = e.invFases || '';
      listarModelos();
      const tem = (ks) => ks.some(k => e[k] != null);
      if (fichaVista !== v.id) { fichaVista = v.id; $('elFolhaPlaca').open = !tem(['voc', 'vmp', 'isc']); $('elFolhaInv').open = !tem(['invVmax', 'mpptMin']) && !$('elFolhaPlaca').open; $('elLocal').open = false; }
      $('elUltima').hidden = !G.D.ler('eletricoUltimo', null) || tem(['voc', 'invVmax']);
      $('edEleInfo').textContent = '';
      mostrar();
    }
    function mostrar() {
      const v = atual(); if (!v || !window.Proposta) return;
      let x, r;
      try { x = entrada(v); r = calcular(x); } catch (err) { ultimoHtml = ''; $('edEle').innerHTML = '<p class="nota">Preencha o orçamento rápido para ver o projeto elétrico.</p>'; return; }
      const micro = r.micro, L = [];
      $('elInvP').placeholder = x.inversorKw && !micro ? 'Sugerida: ' + n(x.inversorKw, Number.isInteger(x.inversorKw) ? 0 : 1) : 'Sugerida';
      $('elFolhaPlaca').hidden = micro; $('elFolhaInv').querySelectorAll('#elInvVmax,#elNMppt,#elMpptMin,#elMpptMax,#elImax,#elIscMax').forEach(i => { i.closest('label').hidden = micro; });
      $('elDistCC').closest('label').hidden = micro;
      if (!r.n) { ultimoHtml = ''; $('edEle').innerHTML = '<p class="nota">Preencha o consumo ou as placas no orçamento para montar o projeto elétrico.</p>'; return; }
      if (!micro && r.arranjo) {
        L.push('<p class="grande">' + (r.arranjo.strings === 1 ? '1 string' : r.arranjo.strings + ' strings') + ' com ' + r.n + ' placas</p>');
        L.push('<table class="tab-ele"><tr><th>Entrada</th><th>Placas</th><th>Strings</th><th>Voc no frio</th><th>Vmp</th></tr>' + r.arranjo.entradas.map((en, i) => '<tr><td>' + (i + 1) + (en.agua ? ' (água ' + en.agua + ')' : '') + '</td><td>' + en.placas + '</td><td>' + en.strings + '</td><td>' + n(en.voc, 0) + ' V</td><td>' + n(en.vmp, 0) + ' V</td></tr>' + (en.aviso ? '<tr><td colspan="5" class="nota">Entrada ' + (i + 1) + ': ' + G.esc(en.aviso) + '</td></tr>' : '')).join('') + '</table>');
        L.push('<p>Cada string pode ter de <b>' + r.nMin + ' a ' + r.nMax + ' placas</b> (' + n(r.vocFrio, 1) + ' V por placa a ' + n(r.tmin, 0) + ' °C; ' + n(r.vmpQuente, 1) + ' V no calor). Folga até o limite do inversor: ' + n(r.folgaV, 0) + '%.</p>');
        L.push('<details class="ele-grupo" id="elMedBox"' + ((x.e.medido && x.e.medido.some(m => m > 0)) || x.e.riso > 0 ? ' open' : '') + '><summary>Ensaios no dia da instalação</summary><p class="nota">Com a chave CC aberta, antes de ligar o inversor: tensão em aberto de cada string, isolamento, polaridade e aterramento (NBR 16274).</p>' + r.arranjo.entradas.map((en, i) => {
          const m = x.e.medido && x.e.medido[i], c = conferirMedida(x.e, en.placas, m), f = faixaVoc(x.e, en.placas);
          return '<label>Entrada ' + (i + 1) + ' (esperado ' + n(f.min, 0) + ' a ' + n(f.max, 0) + ' V)<input type="number" inputmode="decimal" step="1" class="el-med" data-i="' + i + '" value="' + (m > 0 ? m : '') + '"></label>' + (c ? '<p class="' + (c.ok ? 'nota' : 'aviso') + '">' + (c.ok ? 'Dentro do esperado (' + (c.dif >= 0 ? '+' : '') + n(c.dif, 1) + '% do valor a 25 °C).' : 'Fora do esperado: confira conectores, polaridade e o número de placas desta string antes de ligar.') + '</p>' : '');
        }).join('') + '<label>Resistência de isolamento do arranjo (MΩ, megômetro por 1 minuto)<input type="number" inputmode="decimal" step="0.1" class="el-med" data-k="riso" value="' + (x.e.riso > 0 ? x.e.riso : '') + '"></label>' + (x.e.riso > 0 ? '<p class="' + (x.e.riso >= 1 ? 'nota' : 'aviso') + '">' + (x.e.riso >= 1 ? 'Acima de 1 MΩ: aprovado (NBR 16274).' : 'Abaixo de 1 MΩ: procure cabo danificado, conector úmido ou placa com defeito antes de ligar.') + '</p>' : '') + '<label class="check"><input type="checkbox" class="el-chk" data-k="polaridade"' + (x.e.polaridade ? ' checked' : '') + '> Polaridade de todas as strings conferida</label><label class="check"><input type="checkbox" class="el-chk" data-k="continuidade"' + (x.e.continuidade ? ' checked' : '') + '> Continuidade do aterramento das estruturas conferida</label></details>');
        if (r.alternativa) L.push('<p class="nota">Se as placas ficarem em duas águas do telhado: ' + r.alternativa.entradas.map((en, i) => 'entrada ' + (i + 1) + ' com ' + en.strings + ' × ' + en.placas + ' placas').join(', ') + '.</p>');
      } else if (!micro && r.nMax) L.push('<p>Cada string pode ter de <b>' + r.nMin + ' a ' + r.nMax + ' placas</b>.</p>');
      const itens = [];
      if (!micro) {
        if (r.fusivelTxt) itens.push(['Fusível', r.fusivelTxt]);
        if (r.chaveCC) itens.push(['Chave CC', r.chaveCC]);
        if (r.dpsCC) itens.push(['DPS CC', r.dpsCC]);
        if (r.caboCC) itens.push(['Cabo CC', 'Cabo solar ' + n(r.caboCC, 0) + ' mm² (queda de ' + n(r.quedaCC, 1) + '% em ' + n(x.e.distCC, 0) + ' m)']);
      }
      if (r.pCA) {
        itens.push(['Saída CA', n(r.pCA, 1) + ' kW, ' + (r.fases === 'tri' ? 'trifásico 380 V' : 'monofásico 220 V') + ', ' + n(r.iCA, 1) + ' A' + (r.iCAestimada ? ' (pela potência)' : '')]);
        itens.push(['Disjuntor', r.disjuntor ? (r.fases === 'tri' ? 'Tripolar ' : 'Bipolar ') + r.disjuntor + ' A, curva C' : 'acima de 125 A: projeto especial']);
        if (r.caboCA) itens.push(['Cabo CA', n(r.caboCA, 1) + ' mm² (aguenta ' + r.capCA + ' A no eletroduto' + (r.quedaCA != null ? ', queda de ' + n(r.quedaCA, 1) + '% em ' + n(r.distCA, 0) + ' m' : '') + ')']);
        itens.push(['DPS CA', r.dpsCA]);
      }
      itens.push(['Aterramento', r.aterramento]);
      L.push('<ul class="lista-ele">' + itens.map(i => '<li><b>' + G.esc(i[0]) + ':</b> ' + G.esc(i[1]) + '</li>').join('') + '</ul>');
      for (const a of r.avisos) L.push('<p class="aviso">' + G.esc(a) + '</p>');
      if (r.faltam.length) L.push('<p class="nota">Para completar, preencha: ' + G.esc(r.faltam.join(', ')) + '.</p>');
      for (const t of r.notas) L.push('<p class="nota">' + G.esc(t) + '</p>');
      const html = L.join(''); if (html !== ultimoHtml) { const ae = document.activeElement, foco = ae && ae.classList && ae.classList.contains('el-med') ? (ae.dataset.k ? '[data-k="' + ae.dataset.k + '"]' : '[data-i="' + ae.dataset.i + '"]') : null; ultimoHtml = html; const aberto = $('elMedBox') ? $('elMedBox').open : null; $('edEle').innerHTML = html; if (aberto && $('elMedBox')) $('elMedBox').open = true; if (foco != null) { const f = $('edEle').querySelector('.el-med' + foco); if (f) f.focus(); } }
    }
    $('edMaterial').onclick = async () => {
      const v = atual(); if (!v) return;
      const x = entrada(v), r = calcular(x);
      if (!r.n) { G.aviso('Preencha o consumo ou as placas no orçamento primeiro.'); return; }
      const lista = material(x, r);
      const txt = ['Lista de material – sistema de ' + nf(r.kwp, 2).replace('.', ',') + ' kWp', ''].concat(lista.map(l => '- ' + l[0] + ' ' + l[1] + ' – ' + l[2])).concat(['', 'Quantidades de cabo com 10% de sobra. Favor confirmar disponibilidade e prazo.']).join('\n');
      try { await navigator.clipboard.writeText(txt); G.aviso('Lista de material copiada. Cole no WhatsApp do fornecedor.'); }
      catch (err) { await G.dialogo({ titulo: 'Lista de material', html: '<textarea rows="12" readonly style="width:100%">' + G.esc(txt) + '</textarea>', botoes: [{ txt: 'Fechar', v: true }] }); }
    };
    $('edFormCelesc').onclick = async () => {
      const v = atual(); if (!v) return;
      const x = entrada(v), r = calcular(x);
      if (!r.n) { G.aviso('Preencha o consumo ou as placas no orçamento primeiro.'); return; }
      const txt = dadosFormulario(v, x, r).map(l => l[0] + ': ' + l[1]).join('\n');
      try { await navigator.clipboard.writeText(txt); G.aviso('Dados copiados para preencher o pedido na Celesc.'); }
      catch (err) { await G.dialogo({ titulo: 'Dados para o pedido na Celesc', html: '<textarea rows="12" readonly style="width:100%">' + G.esc(txt) + '</textarea>', botoes: [{ txt: 'Fechar', v: true }] }); }
    };
    $('elCelesc').onclick = async (ev) => {
      ev.preventDefault(); const v = atual(); if (!v) return;
      let r = {}; try { r = calcular(entrada(v)); } catch (err) { r = {}; }
      await G.dialogo({ titulo: 'O que mandar para a Celesc', html: '<ul class="lista-ele">' + celesc(r).map(l => '<li><b>' + G.esc(l[0]) + ':</b> ' + G.esc(l[1]) + '</li>').join('') + '</ul><p class="nota">Conforme a instrução I-432.0004 da Celesc (conexão de micro e minigeração), na versão de outubro de 2020 publicada no site da Celesc. Confira se saiu revisão mais nova. A lista também sai na memória de cálculo.</p>', botoes: [{ txt: 'Fechar', v: true }] });
    };
    $('edUnifilar').onclick = () => gerarPDF('unifilar');
    $('edMemoria').onclick = () => gerarPDF('memoria');
    async function gerarPDF(tipo) {
      const v = atual(); if (!v) return;
      const b = $(tipo === 'unifilar' ? 'edUnifilar' : 'edMemoria'), txt = b.textContent;
      b.disabled = true; b.textContent = 'Gerando…'; $('edEleInfo').textContent = '';
      try {
        await G.salvarVisita(true);
        const x = entrada(v), r = calcular(x);
        if (!r.n) throw new Error('falta o número de placas (consumo ou placas no orçamento)');
        const pdf = tipo === 'unifilar' ? await unifilar(v, x, r) : await memoria(v, x, r);
        const base = (v.cliente || 'cliente').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
        const nome = (tipo === 'unifilar' ? 'Diagrama-unifilar-' : 'Memoria-de-calculo-eletrico-') + base + '.pdf';
        const res = await window.Visitas.compartilharOuBaixar(pdf.output('blob'), nome, tipo === 'unifilar' ? 'Diagrama unifilar' : 'Memória de cálculo elétrico');
        $('edEleInfo').textContent = res === 'compartilhado' ? 'PDF enviado.' : res === 'baixado' ? 'PDF salvo em Downloads: ' + nome : '';
      } catch (err) { console.error(err); $('edEleInfo').textContent = 'Não consegui gerar o PDF: ' + err.message; }
      b.disabled = false; b.textContent = txt;
    }
    window.Eletrico.preencher = preencher; window.Eletrico.mostrar = mostrar;
  }

  window.Eletrico = { calcular, arranjar, material, celesc, dadosFormulario, faixaVoc, conferirMedida, entrada, CAMPOS_FOLHA, PADRAO, CABO_CA, CABO_CC, DISJUNTORES, preencher: () => {}, mostrar: () => {} };
  if (typeof document !== 'undefined') iniciarTela();
})();
