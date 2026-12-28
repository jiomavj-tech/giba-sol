/* Giba Sol – carta solar (diagrama polar da trajetória do sol) em SVG.
   Centro = sol a pino (90°), borda = horizonte (0°). Norte em cima. */
(function () {
  const A = window.Astro;
  const CORES = {
    fundo: '#ffffff', grade: '#c9d3df', texto: '#33475b', horizonte: '#6b7d5a', horizonteBorda: '#3f4f33',
    verao: '#e8590c', inverno: '#1c6dd0', equinocio: '#2b8a3e', mes: '#8a97a8', hora: '#b0bac6', hoje: '#f5b700', sol: '#ffb000', sombra: '#c92a2a'
  };
  const NOMES_MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

  function svgEl(nome, at) {
    const e = document.createElementNS('http://www.w3.org/2000/svg', nome);
    for (const k in at) e.setAttribute(k, at[k]);
    return e;
  }

  /* op: { lat, lon, tz, ano, H (horizonte), t (instante atual), largura, telhadoAz, mostrarHoras } */
  function desenhar(svg, op) {
    const L = op.largura || svg.clientWidth || 360;
    const m = 30, R = L / 2 - m, cx = L / 2, cy = L / 2;
    svg.setAttribute('viewBox', `0 0 ${L} ${L}`);
    svg.setAttribute('width', L); svg.setAttribute('height', L);
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const xy = (az, el) => { const r = R * (90 - Math.max(-2, el)) / 90; return [cx + r * Math.sin(az * A.RAD), cy - r * Math.cos(az * A.RAD)]; };
    const fonte = 'font-family:system-ui,Segoe UI,Roboto,sans-serif';
    svg.appendChild(svgEl('rect', { x: 0, y: 0, width: L, height: L, fill: CORES.fundo }));

    // Horizonte (obstáculos e relevo)
    if (op.H && window.Sombra.temHorizonte(op.H)) {
      let d = '';
      for (let i = 0; i <= 360; i++) { const [x, y] = xy(i, op.H.h[i % 360]); d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1); }
      for (let i = 360; i >= 0; i--) { const [x, y] = xy(i, 0); d += 'L' + x.toFixed(1) + ' ' + y.toFixed(1); }
      svg.appendChild(svgEl('path', { d: d + 'Z', fill: CORES.horizonte, 'fill-opacity': 0.45, stroke: CORES.horizonteBorda, 'stroke-width': 1.2 }));
    }

    // Grade de elevação
    for (const el of [0, 15, 30, 45, 60, 75]) {
      svg.appendChild(svgEl('circle', { cx, cy, r: R * (90 - el) / 90, fill: 'none', stroke: CORES.grade, 'stroke-width': el ? 0.8 : 1.6 }));
      if (el) { const t = svgEl('text', { x: cx + 3, y: cy - R * (90 - el) / 90 + 11, style: fonte + ';font-size:10px', fill: CORES.mes }); t.textContent = el + '°'; svg.appendChild(t); }
    }
    for (let az = 0; az < 360; az += 30) {
      const [x, y] = xy(az, 0);
      svg.appendChild(svgEl('line', { x1: cx, y1: cy, x2: x, y2: y, stroke: CORES.grade, 'stroke-width': 0.6 }));
      const [tx, ty] = (() => { const r = R + 15; return [cx + r * Math.sin(az * A.RAD), cy - r * Math.cos(az * A.RAD)]; })();
      const nome = { 0: 'N', 90: 'L', 180: 'S', 270: 'O' }[az];
      const t = svgEl('text', { x: tx, y: ty + 4, 'text-anchor': 'middle', style: fonte + ';font-size:' + (nome ? 14 : 10) + 'px;font-weight:' + (nome ? 700 : 400), fill: nome ? CORES.texto : CORES.mes });
      t.textContent = nome || az + '°'; svg.appendChild(t);
    }

    // Orientação do telhado (seta)
    if (op.telhadoAz != null && isFinite(op.telhadoAz)) {
      const [x, y] = xy(op.telhadoAz, 0), [x0, y0] = xy(op.telhadoAz, 60);
      svg.appendChild(svgEl('line', { x1: x0, y1: y0, x2: x, y2: y, stroke: '#0e2a47', 'stroke-width': 3, 'stroke-dasharray': '2 4', 'stroke-linecap': 'round' }));
    }

    const ano = op.ano || new Date().getFullYear();
    const H = op.H;
    const caminho = (t0, cor, larg, rotulo, comHoras) => {
      const d = A.diaSolar(t0, op.lat, op.lon, op.tz);
      if (!d.nascer || !d.por) return;
      let dl = '', ds = '', ant = null;
      const passo = 5 * 60000;
      for (let x = d.nascer; x <= d.por + 1; x += passo) {
        const p = A.posicao(Math.min(x, d.por), op.lat, op.lon);
        const [px, py] = xy(p.az, Math.max(0, p.el));
        const sombra = H && window.Sombra.temSombra(H, p);
        dl += (dl ? 'L' : 'M') + px.toFixed(1) + ' ' + py.toFixed(1);
        if (sombra) ds += (ant && ant.s ? 'L' : 'M') + px.toFixed(1) + ' ' + py.toFixed(1);
        ant = { s: sombra };
      }
      svg.appendChild(svgEl('path', { d: dl, fill: 'none', stroke: cor, 'stroke-width': larg, 'stroke-linecap': 'round' }));
      if (ds) svg.appendChild(svgEl('path', { d: ds, fill: 'none', stroke: CORES.sombra, 'stroke-width': larg + 1.5, 'stroke-dasharray': '3 3' }));
      if (rotulo) {
        const p = A.posicao(d.meioDia, op.lat, op.lon); const [px, py] = xy(p.az, p.el);
        // no caminho que leva os rótulos das horas, o nome vai do outro lado da linha para não encavalar
        const pos = comHoras ? { x: px, y: py + (op.lat < 0 ? 15 : -7), 'text-anchor': 'middle' } : { x: px + 4, y: py - 4 };
        const t = svgEl('text', Object.assign(pos, { style: fonte + ';font-size:11px;font-weight:600', fill: cor, stroke: '#fff', 'stroke-width': 3, 'paint-order': 'stroke' }));
        t.textContent = rotulo; svg.appendChild(t);
      }
    };
    const dataLocal = (mes, dia, h) => A.localParaUTC(ano, mes, dia, h, 0, op.tz);

    // Linhas das horas (hora do relógio), ligando os dias 21 de dezembro a junho
    if (op.mostrarHoras !== false) {
      for (let h = 5; h <= 20; h++) {
        let d = '', ultimo = null;
        for (const mes of [12, 1, 2, 3, 4, 5, 6]) {
          const p = A.posicao(dataLocal(mes, 21, h), op.lat, op.lon);
          if (p.el < 0) { ultimo = null; continue; }
          const [x, y] = xy(p.az, p.el);
          d += (ultimo ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
          ultimo = [x, y];
        }
        if (d) svg.appendChild(svgEl('path', { d, fill: 'none', stroke: CORES.hora, 'stroke-width': 0.9 }));
        // rótulo da hora no ponto de dezembro (ou o primeiro visível)
        for (const mes of (op.lat < 0 ? [6, 3, 12] : [12, 3, 6])) {
          const p = A.posicao(dataLocal(mes, 21, h), op.lat, op.lon);
          if (p.el > 3) {
            const [x, y] = xy(p.az, p.el);
            const t = svgEl('text', { x, y: y + (op.lat < 0 ? -6 : 14), 'text-anchor': 'middle', style: fonte + ';font-size:10px', fill: CORES.texto, stroke: '#fff', 'stroke-width': 2.5, 'paint-order': 'stroke' });
            t.textContent = h + 'h'; svg.appendChild(t); break;
          }
        }
      }
    }

    // Caminhos dos meses (dia 21)
    for (const mes of [1, 2, 4, 5]) caminho(dataLocal(mes, 21, 12), CORES.mes, 1.1);
    const est = A.estacoes(ano);
    caminho(est.dezembro, CORES.verao, 2.6, 'Verão 21/12', op.lat >= 0);
    caminho(est.marco, CORES.equinocio, 2.2, 'Equinócio');
    caminho(est.junho, CORES.inverno, 2.6, 'Inverno 21/06', op.lat < 0);

    // Dia escolhido e sol agora
    if (op.t) {
      caminho(op.t, CORES.hoje, 2, null);
      const p = A.posicao(op.t, op.lat, op.lon);
      if (p.el > -1) {
        const [x, y] = xy(p.az, Math.max(0, p.el));
        svg.appendChild(svgEl('circle', { cx: x, cy: y, r: 9, fill: CORES.sol, stroke: '#7a4b00', 'stroke-width': 1.5 }));
      }
    }
    return svg;
  }

  // Converte a carta em imagem PNG (para o PDF)
  function paraPNG(op, tamanho) {
    return new Promise((ok, erro) => {
      const svg = svgEl('svg', { xmlns: 'http://www.w3.org/2000/svg' });
      desenhar(svg, Object.assign({}, op, { largura: tamanho || 900 }));
      const xml = new XMLSerializer().serializeToString(svg);
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = c.height = tamanho || 900;
        c.getContext('2d').drawImage(img, 0, 0);
        ok(c.toDataURL('image/png'));
      };
      img.onerror = erro;
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
    });
  }

  window.Carta = { desenhar, paraPNG, CORES, NOMES_MES };
})();
