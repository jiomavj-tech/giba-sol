/* Giba Sol – horizonte, sombreamento e estimativa de perda.
   Estimativa simples, para triagem na visita: céu claro (Haurwitz), fração difusa fixa e céu isotrópico.
   Para o número final de geração, use o PVGIS com os mesmos dados. */
(function () {
  const A = window.Astro, RAD = Math.PI / 180;
  const FRACAO_DIFUSA = 0.42; // típica do litoral de SC no ano (estimativa)
  const ALBEDO = 0.2;

  function vazio() { return { h: new Float32Array(360), fonte: new Int16Array(360).fill(-1) }; }

  // Junta terreno + obstáculos num perfil de 360 posições (1 grau cada)
  function montarHorizonte(visita) {
    const H = vazio();
    const usar = (az, el, idx) => {
      const i = Math.round(A.mod(az, 360)) % 360;
      if (el > H.h[i]) { H.h[i] = el; H.fonte[i] = idx; }
    };
    const terr = visita && visita.terreno && visita.usarTerreno !== false ? visita.terreno.valores : null;
    if (terr && terr.length) {
      const passo = 360 / terr.length;
      for (let i = 0; i < 360; i++) {
        const x = i / passo, a = Math.floor(x) % terr.length, b = (a + 1) % terr.length, f = x - Math.floor(x);
        const el = terr[a] * (1 - f) + terr[b] * f;
        if (el > H.h[i]) { H.h[i] = el; H.fonte[i] = -2; }
      }
    }
    const obs = (visita && visita.obstaculos) || [];
    obs.forEach((o, idx) => {
      if (o.oculto) return;
      const p = o.pontos || [];
      if (p.length === 1) { for (let d = -1.5; d <= 1.5; d += 0.5) usar(p[0][0] + d, p[0][1], idx); return; }
      for (let k = 0; k < p.length - 1; k++) {
        const [a1, e1] = p[k], [a2, e2] = p[k + 1];
        let d = A.mod(a2 - a1 + 180, 360) - 180;
        if (Math.abs(d) > 90) continue;
        const n = Math.max(1, Math.ceil(Math.abs(d) * 2));
        for (let j = 0; j <= n; j++) usar(a1 + d * j / n, e1 + (e2 - e1) * j / n, idx);
      }
    });
    return H;
  }

  function alturaEm(H, az) {
    const x = A.mod(az, 360), a = Math.floor(x) % 360, b = (a + 1) % 360, f = x - Math.floor(x);
    return H.h[a] * (1 - f) + H.h[b] * f;
  }
  function fonteEm(H, az) {
    const x = A.mod(az, 360), r = Math.round(x) % 360, a = Math.floor(x) % 360, b = (a + 1) % 360;
    if (H.fonte[r] !== -1) return H.fonte[r];
    return H.h[a] >= H.h[b] ? H.fonte[a] : H.fonte[b];
  }
  function temSombra(H, p) { return p.el > 0 && p.el < alturaEm(H, p.az); }
  function temHorizonte(H) { for (let i = 0; i < 360; i++) if (H.h[i] > 0.05) return true; return false; }

  // Intervalos de sombra num dia: [{ini, fim, fonte}]
  function janelasDeSombra(H, t, lat, lon, tz) {
    const d = A.diaSolar(t, lat, lon, tz);
    if (!d.nascer || !d.por) return { dia: d, janelas: [], solDireto: 0 };
    const passo = 2 * 60000, jan = [];
    let atual = null, sol = 0;
    for (let x = d.nascer; x <= d.por; x += passo) {
      const p = A.posicao(x, lat, lon);
      const s = temSombra(H, p);
      if (!s) sol += Math.min(passo, d.por - x);
      if (s && !atual) atual = { ini: x, fim: x, fonte: fonteEm(H, p.az) };
      else if (s && atual) atual.fim = x;
      else if (!s && atual) { jan.push(atual); atual = null; }
    }
    if (atual) jan.push(atual);
    return { dia: d, janelas: jan, solDireto: Math.min(sol, d.duracao) };
  }

  // Irradiância no plano (W/m², céu claro), devolvendo partes direta e difusa
  function irradiancia(p, incl, azPlaca) {
    if (p.el <= 0) return null;
    const se = Math.sin(p.el * RAD);
    const ghi = 1098 * se * Math.exp(-0.057 / Math.max(se, 0.02));
    const bh = ghi * (1 - FRACAO_DIFUSA), dh = ghi * FRACAO_DIFUSA;
    const dni = bh / Math.max(se, 0.05);
    const cosT = se * Math.cos(incl * RAD) + Math.cos(p.el * RAD) * Math.sin(incl * RAD) * Math.cos((p.az - azPlaca) * RAD);
    return {
      dni,
      direta: Math.max(0, dni * cosT),
      difusa: dh * (1 + Math.cos(incl * RAD)) / 2 + ghi * ALBEDO * (1 - Math.cos(incl * RAD)) / 2
    };
  }

  function ceuBloqueado(H) { // fração do céu difuso tapada pelo horizonte (céu isotrópico)
    let s = 0; for (let i = 0; i < 360; i++) s += Math.pow(Math.sin(Math.max(0, H.h[i]) * RAD), 2);
    return s / 360;
  }

  // Estimativa anual. Devolve perda por sombra (anual e por mês) e aproveitamento da orientação
  const memoria = new Map(); // guarda as últimas contas (cada uma leva um tempinho no celular)
  function estimativa(H, lat, lon, incl, azPlaca, ano) {
    ano = ano || new Date().getFullYear();
    const chave = [lat.toFixed(5), lon.toFixed(5), incl, azPlaca, ano, Array.from(H.h, x => x.toFixed(1)).join(',')].join('|');
    if (memoria.has(chave)) return memoria.get(chave);
    const res = calcularEstimativa(H, lat, lon, incl, azPlaca, ano);
    memoria.set(chave, res); if (memoria.size > 8) memoria.delete(memoria.keys().next().value);
    return res;
  }
  function calcularEstimativa(H, lat, lon, incl, azPlaca, ano) {
    const bloq = ceuBloqueado(H);
    const meses = Array.from({ length: 12 }, () => ({ livre: 0, sombra: 0, bHor: 0, bPlano: 0, bSol: 0 }));
    const sul = lat < 0, azIdeal = sul ? 0 : 180;
    const inclTeste = []; for (let i = 0; i <= 50; i += 2) inclTeste.push(i);
    const somaTeste = inclTeste.map(() => 0);
    let somaAtual3 = 0;
    const passo = 10 * 60000;
    for (let dia = 0; dia < 365; dia += 1) {
      const t0 = Date.UTC(ano, 0, 1 + dia) - lon / 15 * 3600000; // meia-noite solar aproximada
      const mes = new Date(Date.UTC(ano, 0, 1 + dia)).getUTCMonth();
      for (let x = t0; x < t0 + 86400000; x += passo) {
        const p = A.posicao(x, lat, lon);
        if (p.el <= 0) continue;
        const r = irradiancia(p, incl, azPlaca);
        const total = r.direta + r.difusa;
        const sombra = temSombra(H, p);
        const recebido = (sombra ? 0 : r.direta) + r.difusa * (1 - bloq);
        meses[mes].livre += total; meses[mes].sombra += total - recebido;
        const mm = meses[mes], seEl = Math.sin(p.el * RAD);
        mm.bHor += r.dni * seEl; mm.bPlano += r.direta; if (!sombra) mm.bSol += r.direta;
        if (dia % 3 === 0) somaAtual3 += total;
        if (dia % 3 === 0) inclTeste.forEach((ii, k) => { const q = irradiancia(p, ii, azIdeal); somaTeste[k] += q.direta + q.difusa; });
      }
    }
    let melhor = 0; somaTeste.forEach((v, k) => { if (v > somaTeste[melhor]) melhor = k; });
    const livre = meses.reduce((a, m) => a + m.livre, 0), perdido = meses.reduce((a, m) => a + m.sombra, 0);
    return {
      perdaAnual: livre ? perdido / livre * 100 : 0,
      perdaMes: meses.map(m => m.livre ? m.sombra / m.livre * 100 : 0),
      inclIdeal: inclTeste[melhor],
      azIdeal,
      aproveitamento: somaTeste[melhor] ? Math.min(100, somaAtual3 / somaTeste[melhor] * 100) : 0,
      // Para o cálculo mensal com dados reais de sol (método de Liu e Jordan / Klein):
      rb: meses.map(m => m.bHor ? m.bPlano / m.bHor : 1),          // quanto a luz direta rende no plano em relação ao chão
      sombraDireta: meses.map(m => m.bPlano ? 1 - m.bSol / m.bPlano : 0), // parte da luz direta perdida por sombra
      bloq, incl
    };
  }

  // Irradiação média diária no plano da placa, mês a mês (kWh/m² por dia),
  // a partir da irradiação no chão (ghi) e da difusa (dif) de cada mês.
  function planoMensal(est, ghi, dif) {
    const c = Math.cos((est.incl || 0) * RAD);
    return ghi.map((H, m) => {
      const Hd = dif && dif[m] != null && dif[m] >= 0 ? Math.min(dif[m], H) : H * FRACAO_DIFUSA;
      const Hb = Math.max(0, H - Hd);
      return Hb * est.rb[m] * (1 - est.sombraDireta[m]) + Hd * (1 + c) / 2 * (1 - est.bloq) + H * ALBEDO * (1 - c) / 2;
    });
  }

  // Horizonte em 36 valores (10 em 10 graus, a partir do Norte, sentido horário) para o PVGIS
  function horizontePVGIS(H) {
    const v = []; for (let i = 0; i < 36; i++) v.push(Math.max(0, Math.round(alturaEm(H, i * 10))));
    return v;
  }
  function aspectoPVGIS(az) { let a = A.mod(az - 180 + 180, 360) - 180; if (a === -180) a = 180; return Math.round(a); }

  window.Sombra = { montarHorizonte, alturaEm, fonteEm, temSombra, temHorizonte, janelasDeSombra, estimativa, planoMensal, horizontePVGIS, aspectoPVGIS, irradiancia, ceuBloqueado };
})();
