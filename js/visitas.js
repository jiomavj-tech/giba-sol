/* Giba Sol – visitas técnicas: lista, ficha, fotos e cópia de segurança. */
(function () {
  const G = window.G, A = G.A, D = G.D, $ = G.$;
  let lista = [], editando = null, solEstado = null, solFicha = null;
  const urls = [];

  function hojeISO() { const p = A.partes(Date.now(), G.est.tz); return p.year + '-' + String(p.month).padStart(2, '0') + '-' + String(p.day).padStart(2, '0'); }
  // visita marcada: hoje, amanhã ou já passou (só para quem ainda está como Visitar)
  function quandoTxt(v) {
    if ((v.situacao || 'orcar') !== 'visitar' || !v.dataVisita) return '';
    const h = hojeISO(), am = new Date(Date.parse(h + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10);
    if (v.dataVisita === h) return '<span class="quando hoje">Hoje</span> ';
    if (v.dataVisita === am) return '<span class="quando">Amanhã</span> ';
    if (v.dataVisita < h) return '<span class="quando passou">Data passou</span> ';
    return '';
  }
  // telefone só com números; para o WhatsApp, com o 55 do Brasil na frente quando faltar
  function telLimpo(v) { const d = String(v.telefone || '').replace(/\D/g, ''); return d.length >= 8 ? d : ''; }
  // visita marcada para hoje ou que já passou: um toque muda para Fazer orçamento
  function jaPassou(v) { return (v.situacao || 'orcar') === 'visitar' && !!v.dataVisita && v.dataVisita <= hojeISO(); }
  function telLigar(v) { const d = telLimpo(v); return d.length >= 12 && d.startsWith('55') ? '+' + d : d; }
  function telWA(v) { const d = telLimpo(v).replace(/^0+/, ''); return d.length === 10 || d.length === 11 ? '55' + d : d; }
  function fmtISO(s) { if (!s) return ''; const [y, m, d] = s.split('-'); return d + '/' + m + '/' + y; }

  let ordem = 'recentes', filtroSit = '';
  const SIT = { visitar: 'Visitar', orcar: 'Fazer orçamento', enviado: 'Orçamento enviado', fechado: 'Fechado', instalado: 'Instalado', perdido: 'Não fechou' };
  const rotaURL = (v) => 'https://www.google.com/maps/dir/?api=1&destination=' + v.lat + ',' + v.lon;
  // rota do dia: visitas marcadas para hoje, na ordem da mais perto para a seguinte (a partir do GPS, se houver)
  function rotaDoDia(vs, origem) {
    // o Google Maps no celular aceita no máximo 3 paradas no meio do caminho: a rota leva as 4 mais perto
    const resto = vs.filter(v => v.lat != null && v.lon != null), ordem = [];
    let at = origem && origem.lat != null ? origem : null;
    while (resto.length) {
      let k = 0;
      if (at) { let mel = Infinity; resto.forEach((v, i) => { const d = A.distancia(at.lat, at.lon, v.lat, v.lon); if (d < mel) { mel = d; k = i; } }); }
      const v = resto.splice(k, 1)[0]; ordem.push(v); at = v;
      if (ordem.length === 4) break;
    }
    if (ordem.length < 2) return null;
    const p = (v) => v.lat + ',' + v.lon, ult = ordem[ordem.length - 1];
    return { ordem, sobra: resto.length, url: 'https://www.google.com/maps/dir/?api=1&destination=' + p(ult) + '&waypoints=' + encodeURIComponent(ordem.slice(0, -1).map(p).join('|')) + '&travelmode=driving' };
  }
  const mapaURL = (v) => 'https://maps.google.com/?q=' + v.lat + ',' + v.lon;
  function distTxt(v) {
    const ref = G.ultimoGPS || null; if (!ref || v.lat == null) return '';
    const d = A.distancia(ref.lat, ref.lon, v.lat, v.lon);
    return d < 1000 ? G.num(d, 0) + ' m' : G.num(d / 1000, d < 10000 ? 1 : 0) + ' km';
  }
  async function contar() {
    try {
      const todas = await D.Visitas.todas(), n = todas.length; $('nLocais').textContent = n ? '(' + n + ')' : '';
      // selo na aba Clientes: visitas marcadas para hoje
      const h = hojeISO(), hoje = todas.filter(v => (v.situacao || 'orcar') === 'visitar' && v.dataVisita === h).length;
      const aba = document.querySelector('#abas button[data-t="visitas"]');
      if (aba) {
        let selo = aba.querySelector('.selo'); if (!selo) { selo = document.createElement('span'); selo.className = 'selo'; aba.appendChild(selo); }
        selo.textContent = hoje ? String(hoje) : ''; selo.hidden = !hoje;
        aba.setAttribute('aria-label', 'Clientes' + (hoje ? ', ' + hoje + ' visita(s) marcada(s) para hoje' : ''));
      }
    } catch (e) { }
  }
  G.contarLocais = contar;
  // geração real x prevista na lista (só para quem já tem meses anotados)
  // geração prevista de cada cliente, guardada no celular até a ficha mudar (a conta leva uns 30 ms por cliente;
  // com dezenas de clientes instalados a lista travava). O que falta é calculado aos poucos, depois que a lista aparece.
  const PREV_CHAVE = 'prevMes';
  let prevCache = null, prevPend = false;
  const cachePrev = () => prevCache || (prevCache = D.ler(PREV_CHAVE, {}) || {});
  function previsto(v, calcular) {
    const c = cachePrev(), m = c[v.id];
    if (m && m[0] === (v.atualizadaEm || 0)) return m[1];
    if (!calcular) return undefined;
    let p = null; try { p = window.Proposta.previstoMes(v); } catch (e) { p = null; }
    c[v.id] = [v.atualizadaEm || 0, p ? p.map(x => Math.round(x * 10) / 10) : null]; return c[v.id][1];
  }
  async function completarPrevistos() {
    if (prevPend) return; prevPend = true;
    try {
      const falta = lista.filter(v => v.geracaoReal && Object.keys(v.geracaoReal).length && previsto(v) === undefined);
      if (!falta.length) return;
      for (let i = 0; i < falta.length; i++) {
        previsto(falta[i], true);
        await new Promise(r => setTimeout(r, 16)); // um cliente por vez, para a tela continuar respondendo
      }
      const vivos = new Set(lista.map(v => v.id)), c = cachePrev();
      Object.keys(c).forEach(k => { if (!vivos.has(k)) delete c[k]; });
      D.gravar(PREV_CHAVE, c);
      if (!$('visitasLista').hidden) listar();
    } finally { prevPend = false; }
  }
  function gerComp(v, calcular) {
    if (!v.geracaoReal || !Object.keys(v.geracaoReal).length || !window.Desempenho || !window.Proposta) return null;
    const p = previsto(v, calcular); if (!p) return null;
    try { return window.Desempenho.comparar(v.geracaoReal, p) || null; } catch (e) { return null; }
  }
  // proposta enviada e já vencida: bom momento para dar um retorno ao cliente
  function retornoTxt(v) {
    if ((v.situacao || 'orcar') !== 'enviado') return '';
    const ult = (v.propostas || []).slice(-1)[0]; if (!ult || !ult.em) return '';
    const dias = (window.Orcamento.dadosProposta().validadeDias || 15), vence = ult.em + dias * 864e5;
    if (Date.now() < vence) return '<small>Proposta vale até ' + G.esc(G.data(vence)) + '</small>';
    return '<small class="ger-baixa">Proposta venceu em ' + G.esc(G.data(vence)) + ' · vale um retorno</small>';
  }
  const limpVencida = (v) => !!(window.Desempenho && window.Desempenho.limpezaVencida && window.Desempenho.limpezaVencida(v));
  const gerAbaixo = (v) => { const c = gerComp(v); return (!!c && c.situacao !== 'bom') || limpVencida(v); };
  function gerTxt(v) {
    const c = gerComp(v), lv = limpVencida(v);
    const limp = !lv ? '' : v.ultimaLimpeza ? '<small class="ger-baixa">Última limpeza há ' + Math.floor(window.Desempenho.mesesDesde(v.ultimaLimpeza)) + ' meses · oferecer limpeza</small>' : '<small class="ger-baixa">Instalado há ' + Math.floor(window.Desempenho.mesesDesde(v.instaladoEm)) + ' meses, sem limpeza anotada · oferecer limpeza</small>';
    if (!c) return limp;
    if (lv && c.situacao === 'bom') return '<small class="ger-ok">Geração: ' + G.num(c.pct, 0) + '% do previsto</small>' + limp;
    return '<small class="' + (c.situacao === 'bom' ? 'ger-ok' : 'ger-baixa') + '">Geração: ' + G.num(c.pct, 0) + '% do previsto' + (c.situacao === 'bom' ? '' : ' · oferecer limpeza') + '</small>';
  }
  async function listar() {
    lista = await D.Visitas.todas();
    contar();
    // quantos clientes em cada situação, no próprio botão do filtro
    document.querySelectorAll('#filtroSit button').forEach(b => {
      b.dataset.nome = b.dataset.nome || b.textContent;
      const n = b.dataset.s === 'abaixo' ? lista.filter(gerAbaixo).length : b.dataset.s ? lista.filter(v => (v.situacao || 'orcar') === b.dataset.s).length : lista.length;
      if (b.dataset.s === 'abaixo') b.hidden = !n && filtroSit !== 'abaixo';
      b.textContent = b.dataset.nome + (n ? ' ' + n : '');
    });
    const q = ($('buscaVisita').value || '').toLowerCase().trim();
    // busca sem acento e, para números, só pelos dígitos (telefone ou UC digitados de qualquer jeito)
    const semAc = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const qa = semAc(q), qd = q.replace(/\D/g, '');
    const acha = (v) => semAc([v.cliente, v.endereco, v.telefone, v.observacoes, v.uc].join(' ')).includes(qa) || (qd.length >= 4 && (String(v.telefone || '').replace(/\D/g, '').includes(qd) || String(v.uc || '').replace(/\D/g, '').includes(qd)));
    let f = lista.filter(v => (!q || acha(v)) && (!filtroSit || (filtroSit === 'abaixo' ? gerAbaixo(v) : (v.situacao || 'orcar') === filtroSit)));
    if (filtroSit === 'abaixo' && ordem === 'recentes') {
      // quem mais precisa primeiro: geração mais baixa, depois a limpeza mais antiga
      const pct = (v) => { const c = gerComp(v); return c ? c.pct : 100; }, meses = (v) => (window.Desempenho && window.Desempenho.mesesDesde(v.ultimaLimpeza || v.instaladoEm)) || 0;
      f.sort((a, b) => (pct(a) - pct(b)) || (meses(b) - meses(a)));
    }
    if (filtroSit === 'visitar' && ordem === 'recentes') {
      // visitas marcadas: a mais próxima primeiro; sem data vão para o fim
      f.sort((a, b) => (a.dataVisita || '9999') < (b.dataVisita || '9999') ? -1 : (a.dataVisita || '9999') > (b.dataVisita || '9999') ? 1 : 0);
    }
    if (ordem === 'nome') f.sort((a, b) => (a.cliente || '').localeCompare(b.cliente || '', 'pt-BR'));
    if (ordem === 'perto' && G.ultimoGPS) f.sort((a, b) => (a.lat == null ? 1e12 : A.distancia(G.ultimoGPS.lat, G.ultimoGPS.lon, a.lat, a.lon)) - (b.lat == null ? 1e12 : A.distancia(G.ultimoGPS.lat, G.ultimoGPS.lon, b.lat, b.lon)));
    {
      const h = hojeISO(), r = rotaDoDia(lista.filter(v => (v.situacao || 'orcar') === 'visitar' && v.dataVisita === h), G.ultimoGPS);
      $('rotaDiaBox').hidden = !r;
      if (r) { $('rotaDia').href = r.url; $('rotaDia').textContent = r.sobra ? 'Rota com ' + r.ordem.length + ' das ' + (r.ordem.length + r.sobra) + ' visitas de hoje' : 'Rota com as ' + r.ordem.length + ' visitas de hoje'; $('rotaDiaOrdem').textContent = 'Ordem: ' + r.ordem.map(v => v.cliente || 'Sem nome').join(' → ') + (G.ultimoGPS ? ' (a partir de onde você está)' : '') + (r.sobra ? '. Mais ' + r.sobra + ' visita(s) depois: marque "Já visitei" e a rota se refaz.' : ''); }
    }
    {
      // soma das propostas do filtro (valor da última proposta gerada de cada cliente)
      const nomes = { enviado: ['proposta enviada', 'propostas enviadas'], fechado: ['venda fechada', 'vendas fechadas'], instalado: ['sistema instalado', 'sistemas instalados'] };
      const el = $('resumoFiltro'), nm = nomes[filtroSit];
      if (nm && f.length) {
        const val = (v) => { const u = (v.propostas || []).slice(-1)[0]; return u && u.investimento > 0 ? u.investimento : 0; };
        const soma = f.reduce((a, v) => a + val(v), 0), semValor = f.filter(v => !val(v)).length;
        const kwp = f.reduce((a, v) => { const u = (v.propostas || []).slice(-1)[0]; return a + (u && u.kwp > 0 ? u.kwp : 0); }, 0);
        const dias = (window.Orcamento.dadosProposta().validadeDias || 15);
        const vencidas = filtroSit === 'enviado' ? f.filter(v => { const u = (v.propostas || []).slice(-1)[0]; return u && u.em && Date.now() > u.em + dias * 864e5; }).length : 0;
        el.textContent = f.length + ' ' + nm[f.length === 1 ? 0 : 1] + (soma ? ': R$ ' + G.num(soma, 0) + (kwp ? ' · ' + G.num(kwp, 1) + ' kWp' : '') : '') + (semValor ? ' (' + semValor + ' sem proposta gerada)' : '') + (vencidas ? ' · ' + vencidas + ' vencida(s), vale um retorno' : '') + '.';
        el.hidden = false;
      } else el.hidden = true;
    }
    $('visitasVazio').hidden = lista.length > 0;
    // lembrete de cópia: os clientes só existem neste celular
    const ub = D.ler('ultimoBackup', null), dias = ub ? (Date.now() - ub) / 864e5 : null;
    const mudouDepois = ub ? lista.filter(v => (v.atualizadaEm || 0) > ub).length : lista.length;
    const lembrar = lista.length >= 3 && mudouDepois > 0 && (dias == null || dias > 14);
    $('lembreteCopia').hidden = !lembrar;
    if (lembrar) $('lembreteCopia').querySelector('span').textContent = dias == null ? 'Você tem ' + lista.length + ' clientes e ainda nenhuma cópia. Se o celular quebrar ou for trocado, eles se perdem.' : 'Última cópia há ' + Math.floor(dias) + ' dias, e ' + mudouDepois + ' cliente(s) mudaram depois dela.';
    $('listaVisitas').innerHTML = f.map(v => {
      const dist = distTxt(v), tel = v.telhado || {};
      const extra = [(v.obstaculos || []).length ? (v.obstaculos.length + ' obstáculo(s)') : '', (v.fotoIds || []).length ? v.fotoIds.length + ' foto(s)' : '', v.consumo ? G.num(v.consumo, 0) + ' kWh/mês' : '', tel.area ? G.num(tel.area, 0) + ' m²' : '', (() => { const u = (v.propostas || []).slice(-1)[0]; return u ? 'proposta ' + u.num + (u.versao > 1 ? ' v' + u.versao : '') + ' de ' + new Date(u.em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : ''; })()].filter(Boolean).join(' · ');
      return `<li><button type="button" data-id="${G.esc(v.id)}">
      <b>${G.esc(v.cliente || 'Sem nome')}${G.visitaReal && G.visita.id === v.id ? ' <em>· aberta</em>' : ''} <span class="sit sit-${G.esc(v.situacao || 'orcar')}">${G.esc(SIT[v.situacao || 'orcar'])}</span></b>
      <small>${quandoTxt(v)}${G.esc(fmtISO(v.dataVisita) || G.data(v.criadaEm))}${dist ? ' · <span class="dist">a ' + dist + '</span>' : ''}${v.telefone ? ' · ' + G.esc(v.telefone) : ''}</small>
      ${v.endereco ? '<small>' + G.esc(v.endereco) + '</small>' : ''}
      ${v.observacoes ? '<small>' + G.esc(v.observacoes.slice(0, 120)) + (v.observacoes.length > 120 ? '…' : '') + '</small>' : ''}
      ${extra ? '<small>' + G.esc(extra) + '</small>' : ''}${gerTxt(v)}${retornoTxt(v)}</button>
      ${v.lat != null || telLimpo(v) || jaPassou(v) ? `<div class="acoes">${v.lat != null ? `<a href="${rotaURL(v)}" target="_blank" rel="noopener">Rota</a><button type="button" data-mapa="${G.esc(v.id)}">Mapa</button><button type="button" data-env="${G.esc(v.id)}">Enviar</button>` : ''}${jaPassou(v) ? `<button type="button" data-visitei="${G.esc(v.id)}">Já visitei</button>` : ''}${telLimpo(v) ? `<a href="tel:${telLigar(v)}">Ligar</a><a href="https://wa.me/${telWA(v)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}</div>` : ''}</li>`;
    }).join('') || (lista.length ? '<li class="nota">Nenhum cliente ' + (q ? 'com essa busca' : 'neste filtro') + '.</li>' : '');
    completarPrevistos();
  }
  $('buscaVisita').oninput = listar;
  $('filtroSit').onclick = (ev) => { const b = ev.target.closest('button'); if (!b) return; filtroSit = b.dataset.s; document.querySelectorAll('#filtroSit button').forEach(x => x.classList.toggle('sel', x === b)); listar(); };
  $('ordemVisitas').onclick = (ev) => {
    const b = ev.target.closest('button'); if (!b) return; ordem = b.dataset.o;
    document.querySelectorAll('#ordemVisitas button').forEach(x => x.classList.toggle('sel', x === b));
    if (ordem === 'perto' && !G.ultimoGPS) G.pegarGPS().then(c => { G.ultimoGPS = { lat: c.latitude, lon: c.longitude }; listar(); }).catch(e => G.aviso(e.message, 5000));
    listar();
  };
  $('listaVisitas').onclick = (ev) => {
    const vi = ev.target.closest('button[data-visitei]');
    if (vi) {
      const v = lista.find(x => x.id === vi.dataset.visitei); if (!v) return;
      // se esta ficha estiver aberta no app, muda lá também (senão ela voltaria a Visitar ao salvar)
      const mudar = (sit) => { if (G.visitaReal && G.visita && G.visita.id === v.id) G.visita.situacao = sit; };
      v.situacao = 'orcar'; mudar('orcar');
      D.Visitas.salvar(v).then(() => { listar(); contar(); });
      G.aviso((v.cliente || 'Cliente') + ' passou para Fazer orçamento.', 8000, { rotulo: 'Desfazer', fn: async () => { const a = await D.Visitas.pegar(v.id); if (a) { a.situacao = 'visitar'; mudar('visitar'); await D.Visitas.salvar(a); } listar(); contar(); } });
      return;
    }
    const m = ev.target.closest('button[data-mapa]'); if (m) { const v = lista.find(x => x.id === m.dataset.mapa); verNoMapa(v); return; }
    const e = ev.target.closest('button[data-env]'); if (e) { enviarLocal(lista.find(x => x.id === e.dataset.env)); return; }
    const b = ev.target.closest('button[data-id]'); if (b) editar(b.dataset.id);
  };
  function verNoMapa(v) { if (!v || v.lat == null) return; G.setLocal(v.lat, v.lon, v.cliente || 'Cliente'); G.irPara('mapa'); }
  async function enviarLocal(v) {
    if (!v || v.lat == null) return;
    const txt = (v.cliente || 'Cliente') + (v.endereco ? '\n' + v.endereco : '') + '\n' + mapaURL(v);
    if (navigator.share) { try { await navigator.share({ text: txt }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(txt); G.aviso('Localização copiada. Cole no WhatsApp.'); }
    catch (e) { G.dialogo({ titulo: 'Localização', html: '<textarea rows="4" readonly>' + G.esc(txt) + '</textarea>' }); }
  }

  /* ---------- Salvar local com um toque ---------- */
  async function salvarLocalRapido() {
    const r = await G.dialogo({
      titulo: 'Salvar local do cliente',
      html: `<label>Nome do cliente<input id="qNome" autocomplete="off" placeholder="Ex.: Maria da Silva"></label>
      <label>Telefone<input id="qTel" inputmode="tel" autocomplete="off"></label>
      <label>O que o cliente quer<textarea id="qObs" rows="3" placeholder="Ex.: 6 placas no telhado da garagem, conta de 450 kWh"></textarea></label>
      <label>Consumo médio (kWh/mês, se souber)<input id="qCons" inputmode="decimal"></label>
      <label>Marcar a visita para (opcional)<input type="date" id="qData"></label>
      <label class="check"><input type="checkbox" id="qGPS" checked> Pegar o GPS agora (estou no cliente)</label>
      <p class="nota">Sem GPS, salva o local que está no app: ${G.esc(G.est.nome || '')} (${G.num(G.est.lat, 4)}, ${G.num(G.est.lon, 4)}).</p>`,
      botoes: [{ txt: 'Cancelar', v: null, sec: true }, { txt: 'Salvar', v: () => ({ nome: $('qNome').value.trim(), tel: $('qTel').value.trim(), obs: $('qObs').value.trim(), cons: G.lerNum($('qCons').value), data: $('qData').value || '', gps: $('qGPS').checked }) }]
    });
    if (!r) return null;
    let lat = G.est.lat, lon = G.est.lon, prec = null;
    if (r.gps) {
      try { const c = await G.pegarGPS(); lat = +c.latitude.toFixed(6); lon = +c.longitude.toFixed(6); prec = Math.round(c.accuracy); G.ultimoGPS = { lat, lon }; }
      catch (e) { G.aviso(e.message + ' Salvei o local que estava no app.', 6000); }
    }
    // com data marcada, o cliente entra como Visitar naquele dia (aparece em Hoje/Amanhã e no número da aba)
    const v = await criar(Object.assign({ cliente: r.nome, telefone: r.tel, observacoes: r.obs, consumo: r.cons, lat, lon, precisaoGPS: prec }, r.data ? { dataVisita: r.data, situacao: 'visitar' } : {}));
    G.setLocal(lat, lon, r.nome || 'Cliente');
    G.aviso('Local de ' + (r.nome || 'cliente') + ' salvo' + (prec ? ' (GPS ±' + prec + ' m)' : '') + '.');
    // endereço pelo GPS, sem travar
    G.enderecoDe && G.enderecoDe(lat, lon).then(e => { if (e && !v.endereco) { v.endereco = e; G.salvarVisita(true).then(() => { if (editando && editando.id === v.id) preencher(); listar(); }); } }).catch(() => { });
    contar();
    return v;
  }
  G.salvarLocalRapido = salvarLocalRapido;
  $('btnSalvarLocal').onclick = async () => { const v = await salvarLocalRapido(); if (v) editar(v.id); };
  $('btnVerLocais').onclick = () => { G.irPara('visitas'); fechar(); };

  /* ---------- Planilha ---------- */
  /* ---------- Resumo do negócio (mês e ano) ---------- */
  // conta pelo que tem data na ficha: proposta gerada (propostas[].em), aceite assinado (aceite.em), instalação (instaladoEm) e serviços (servicos[].data)
  function resumoNegocio(todas, agora) {
    const hoje = agora || new Date(), ano = hoje.getFullYear(), mes = hoje.getMonth();
    const noMes = (t) => { const d = new Date(t); return d.getFullYear() === ano && d.getMonth() === mes; };
    const noAno = (t) => new Date(t).getFullYear() === ano;
    const isoT = (s) => s ? Date.parse(s + 'T12:00:00') : NaN;
    const r = { mes: {}, ano: {} };
    for (const [k, f] of [['mes', noMes], ['ano', noAno]]) {
      const o = r[k];
      // a mesma visita com duas fichas (opções duplicadas) conta uma vez: mesmo nome no mesmo dia
      o.visitas = new Set(todas.filter(v => v.dataVisita && f(isoT(v.dataVisita)) && (v.situacao || 'orcar') !== 'visitar').map(v => baseNome(v.cliente).toLowerCase().trim() + '|' + v.dataVisita)).size;
      const props = todas.flatMap(v => (v.propostas || []).filter(p => p.em && f(p.em)));
      o.propostas = props.length; o.clientesProposta = todas.filter(v => (v.propostas || []).some(p => p.em && f(p.em))).length;
      // valor: só a última proposta de cada cliente no período (gerar de novo não soma duas vezes)
      o.valorPropostas = todas.reduce((a, v) => { const u = (v.propostas || []).filter(p => p.em && f(p.em)).slice(-1)[0]; return a + (u && u.investimento > 0 ? u.investimento : 0); }, 0);
      const fechados = todas.filter(v => v.aceite && v.aceite.em && f(v.aceite.em));
      o.aceites = fechados.length;
      const inst = todas.filter(v => v.instaladoEm && f(isoT(v.instaladoEm)));
      o.instalados = inst.length;
      o.kwpInstalado = inst.reduce((a, v) => { const u = (v.propostas || []).slice(-1)[0]; return a + (u && u.kwp > 0 ? u.kwp : 0); }, 0);
      o.valorInstalado = inst.reduce((a, v) => { const u = (v.propostas || []).slice(-1)[0]; return a + (u && u.investimento > 0 ? u.investimento : 0); }, 0);
      const sv = todas.flatMap(v => (v.servicos || []).filter(x => x.data && f(isoT(x.data))));
      o.servicos = sv.length; o.valorServicos = sv.reduce((a, x) => a + (+x.valor > 0 ? +x.valor : 0), 0);
    }
    return r;
  }
  if ($('btnResumo')) $('btnResumo').onclick = async () => {
    const todas = await D.Visitas.todas(), r = resumoNegocio(todas), n = G.num;
    const nomeMes = new Date().toLocaleDateString('pt-BR', { month: 'long' }), ano = new Date().getFullYear();
    const linhas = (o) => [
      ['Visitas feitas', String(o.visitas)],
      ['Propostas geradas', o.propostas + (o.propostas ? ' (' + o.clientesProposta + ' cliente' + (o.clientesProposta === 1 ? '' : 's') + (o.valorPropostas ? ', R$ ' + n(o.valorPropostas, 0) : '') + ')' : '')],
      ['Aceites assinados na tela', String(o.aceites)],
      ['Sistemas instalados', o.instalados + (o.kwpInstalado ? ' · ' + n(o.kwpInstalado, 1) + ' kWp' : '') + (o.valorInstalado ? ' · R$ ' + n(o.valorInstalado, 0) : '')],
      ['Serviços depois da instalação', o.servicos + (o.valorServicos ? ' · R$ ' + n(o.valorServicos, 0) : '')]
    ].map(([a, b]) => '<dt>' + G.esc(a) + '</dt><dd>' + G.esc(b) + '</dd>').join('');
    await G.dialogo({ titulo: 'Resumo do negócio', html: '<h4>' + G.esc(nomeMes.charAt(0).toUpperCase() + nomeMes.slice(1)) + ' de ' + ano + '</h4><dl class="tabela">' + linhas(r.mes) + '</dl><h4>Ano de ' + ano + '</h4><dl class="tabela">' + linhas(r.ano) + '</dl>' +
      '<p class="nota">Conta pelas datas guardadas nas fichas deste celular: data da visita, propostas geradas, aceite assinado, data da instalação e serviços anotados. Valores são os da última proposta de cada cliente.</p>', botoes: [{ txt: 'Fechar', v: true }] });
  };
  $('btnCSV').onclick = async () => {
    const l = await D.Visitas.todas();
    const cab = ['Cliente', 'Telefone', 'Endereço', 'Latitude', 'Longitude', 'Data', 'Situação', 'Tipo de telhado', 'Inclinação (°)', 'Azimute (°)', 'Área (m²)', 'Consumo (kWh/mês)', 'Potência (kWp)', 'Placas sugeridas', 'kWp sugerido', 'Geração estimada (kWh/mês)', 'Mão de obra (R$)', 'Última proposta', 'Investimento (R$)', 'Economia por ano (R$)', 'Obstáculos', 'Observações', 'Mapa', 'UC', 'Placa', 'Inversor', 'Ligação das placas', 'Instalado em', 'Última limpeza', 'Geração real (% do previsto)', 'Serviços depois da instalação', 'Valor dos serviços (R$)', 'Última proposta em', 'Aceite assinado em'];
    // orçamento rápido de cada cliente, para a planilha (mesma conta da ficha)
    // uma conta só por cliente (proposta, orçamento, projeto e geração usam o mesmo resultado)
    const contas = new Map();
    const conta = (v) => { if (!contas.has(v.id)) { let P = null; try { P = window.Proposta.numeros(v); } catch (e) { P = null; } contas.set(v.id, P); } return contas.get(v.id); };
    const orc = (v) => {
      try {
        const P = conta(v); if (!P) throw new Error('sem conta');
        const r = P.dim, n = v.placasOrc || r.placasNecessarias || null;
        const mo = n ? window.Orcamento.maoDeObra(v, n) : null;
        const ult = (v.propostas || []).slice(-1)[0];
        return [r.placasNecessarias, r.kwpProposto != null ? Math.round(r.kwpProposto * 100) / 100 : null, r.geracaoMes != null ? Math.round(r.geracaoMes) : null, mo ? mo.total : null,
          ult ? ult.num + ' v' + ult.versao : (v.propostaNum || null), P && P.investimento ? Math.round(P.investimento) : null, P && P.fin && P.fin.economiaAno != null ? Math.round(P.fin.economiaAno) : null];
      } catch (e) { return [null, null, null, null, null, null, null]; }
    };
    const bCSV = $('btnCSV'), txtCSV = bCSV.textContent; bCSV.disabled = true;
    const linhas = [];
    for (let i = 0; i < l.length; i++) {
      if (i % 3 === 0) { bCSV.textContent = 'Montando a planilha… ' + i + ' de ' + l.length; await new Promise(r => setTimeout(r, 0)); }
      linhas.push(linhaCSV(l[i]));
    }
    bCSV.textContent = txtCSV; bCSV.disabled = false;
    function linhaCSV(v) { return [v.cliente, v.telefone, v.endereco, v.lat, v.lon, fmtISO(v.dataVisita), SIT[v.situacao || 'orcar'] || v.situacao || '', (v.telhado || {}).tipo, (v.telhado || {}).incl, (v.telhado || {}).az, (v.telhado || {}).area, v.consumo, v.kwp, ...orc(v), (v.obstaculos || []).map(o => o.nome).join(', '), v.observacoes, v.lat != null ? mapaURL(v) : '', v.uc || '', v.modulo || '', v.inversorModelo || '', (() => { try { const r = window.Eletrico ? window.Eletrico.calcular(window.Eletrico.entrada(v, conta(v) || undefined)) : null; return r && r.arranjo ? r.arranjo.entradas.map((e, i) => 'MPPT ' + (i + 1) + ': ' + (e.strings > 1 ? e.strings + 'x' : '') + e.placas).join(' / ') : ''; } catch (e) { return ''; } })(), fmtISO(v.instaladoEm) || '', fmtISO(v.ultimaLimpeza) || '', (() => { if (!v.geracaoReal || !Object.keys(v.geracaoReal).length) return ''; const P = conta(v), c = P && P.n ? window.Desempenho.comparar(v.geracaoReal, P.geracaoMes) : null; return c ? Math.round(c.pct) : ''; })(), (v.servicos || []).length || '', (v.servicos || []).reduce((a, x) => a + (x.valor > 0 ? x.valor : 0), 0) || '', (() => { const u = (v.propostas || []).slice(-1)[0]; return u && u.em ? G.data(u.em) : ''; })(), v.aceite && v.aceite.em ? G.data(v.aceite.em) : '']; }
    const csv = '\ufeff' + [cab, ...linhas].map(r => r.map(x => { const s = x == null ? '' : String(x).replace('.', /^-?\d+\.\d+$/.test(String(x)) ? ',' : '.'); return '"' + s.replace(/"/g, '""') + '"'; }).join(';')).join('\r\n');
    const p = A.partes(Date.now(), G.est.tz);
    await compartilharOuBaixar(new Blob([csv], { type: 'text/csv' }), `giba-sol-clientes-${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}.csv`, 'Clientes do Giba Sol');
  };

  async function criar(base) {
    const r = G.visitaReal ? null : D.ler('rascunho', null);
    const v = D.Visitas.nova(Object.assign({ dataVisita: hojeISO(), lat: G.est.lat, lon: G.est.lon }, base || {}));
    // aproveita o que foi feito no estudo rápido
    if (r && ((r.obstaculos && r.obstaculos.length) || r.terreno || (r.telhado && (r.telhado.incl != null || r.telhado.az != null)))) {
      if (await G.confirmar('Nova visita', 'Levar para a visita os obstáculos e o telhado do estudo rápido?', 'Levar')) {
        v.obstaculos = r.obstaculos || []; v.terreno = r.terreno || null; v.telhado = Object.assign(v.telhado, r.telhado || {});
        D.gravar('rascunho', null);
      }
    }
    await D.Visitas.salvar(v);
    G.abrirVisita(v);
    return v;
  }
  $('btnNovaVisita').onclick = async () => { const v = await salvarLocalRapido(); if (v) editar(v.id); };

  async function editar(id) {
    const v = (G.visitaReal && G.visita.id === id) ? G.visita : await D.Visitas.pegar(id);
    if (!v) return;
    if (!(G.visitaReal && G.visita.id === id)) G.abrirVisita(v);
    editando = v;
    // deixa o gerador de PDF já carregado: o relatório e a proposta saem mais rápido e funcionam se a internet cair na visita
    if (window.Relatorio && !window.jspdf) setTimeout(() => { window.Relatorio.carregarJsPDF().catch(() => {}); if (window.Proposta && window.Proposta.carregarQR) window.Proposta.carregarQR(); }, 1500);
    $('visitasLista').hidden = true; $('visitaEditor').hidden = false;
    if (G.tela !== 'visitas') G.irPara('visitas');
    preencher(); fotos();
    window.scrollTo(0, 0);
    G.armarVoltar();
  }
  G.aoVoltar(() => { if (editando && G.tela === 'visitas') { fechar(); return true; } return false; });
  // passo a passo do app inteiro (o app cresceu: um mapa do caminho de cada cliente)
  const PASSOS = [
    ['Na rua', 'Toque em "Salvar local do cliente" na tela do Sol: guarda o GPS, o nome, o telefone e o consumo.'],
    ['Agenda', 'Deixe o cliente como Visitar com a data: a lista mostra Hoje, Amanhã ou Data passou, a aba Clientes conta as visitas de hoje, "Rota com as visitas de hoje" monta o caminho no Google Maps, "Já visitei" passa o cliente para Fazer orçamento e o botão "Pôr a visita na agenda" cria o lembrete no celular.'],
    ['Na visita', 'Na ficha: telhado (tipo, inclinação e direção), sombras pela câmera ("Marcar obstáculo"), fotos, o roteiro da visita e a conferência antes de subir no telhado.'],
    ['Orçamento', 'Item 4: placas e mão de obra pelos seus preços; digite o valor do kit e a tarifa da conta.'],
    ['Proposta', 'Gere a proposta em PDF, mostre os números na tela para o cliente e copie a mensagem para mandar no WhatsApp. Para dar opções, use "Duplicar ficha" e "Comparar as opções".'],
    ['Fechou', '"Cliente aceitou: assinar na tela" e depois gere a proposta de novo, que sai assinada. Marque como fechado.'],
    ['Projeto', 'Item 6: folhas da placa e do inversor (salve como modelo), diagrama unifilar, memória de cálculo, lista de material e o que mandar para a Celesc.'],
    ['Instalação', 'Antes de ligar, anote a tensão de cada string, o isolamento, a polaridade e o aterramento. Gere o termo de entrega com a assinatura do cliente e marque como instalado: a data da instalação fica guardada.'],
    ['Depois', 'Item 8: geração de cada mês, data da última limpeza e serviços feitos, com relatório em PDF. O filtro "Oferecer limpeza" mostra quem precisa.'],
    ['Resumo', 'Na lista de clientes, "Resumo do mês e do ano" mostra visitas, propostas, aceites, instalações e serviços. Os filtros Enviado, Fechado e Instalado somam os valores.'],
    ['Cópia de segurança', 'Os clientes ficam só neste celular. Faça a cópia de vez em quando e guarde no Drive ou mande para você mesmo.']
  ];
  if ($('btnComoUsar')) $('btnComoUsar').onclick = () => G.dialogo({ titulo: 'Como usar o Giba Sol', html: '<ol class="passos">' + PASSOS.map(([t, d]) => '<li><b>' + G.esc(t) + ':</b> ' + G.esc(d) + '</li>').join('') + '</ol>', botoes: [{ txt: 'Entendi', v: true }] });
  async function fechar() { if (editando && G.visitaReal && G.visita === editando) { try { await G.salvarVisita(true); } catch (e) { /* segue */ } } editando = null; $('visitasLista').hidden = false; $('visitaEditor').hidden = true; listar(); }
  $('edVoltar').onclick = fechar;

  const campos = { edSituacao: 'situacao', edCliente: 'cliente', edTelefone: 'telefone', edEndereco: 'endereco', edData: 'dataVisita', edObs: 'observacoes', edModulo: 'modulo', edInversor: 'inversorModelo', edObsProp: 'obsProposta', edConsExtraMotivo: 'consumoExtraMotivo', edUC: 'uc' };
  const camposTel = { edTipo: 'tipo', edIncl: 'incl', edAz: 'az', edArea: 'area', edAltura: 'altura' };
  const camposNum = { edKwp: 'kwp', edConsumo: 'consumo', edHsp: 'hsp', edDistQuadro: 'distQuadro', edPlacasOrc: 'placasOrc', edPvgisAno: 'pvgisAno', edTarifa: 'tarifa', edKit: 'kit', edOutros: 'outros', edMaoObra: 'maoObraManual', edDisjuntor: 'disjuntor', edConsExtra: 'consumoExtra' };
  const camposPlaca = { edPlacaW: 'w', edPlacaComp: 'comp', edPlacaLarg: 'larg' };
  // botão de agenda só quando há data e o cliente ainda está para visitar
  function agendaVisivel() {
    const v = editando; $('edAgendaBox').hidden = !(v && v.dataVisita && (v.situacao || 'orcar') === 'visitar');
    // Ligar e WhatsApp na ficha, quando há telefone
    const t = v ? telLimpo(v) : '';
    $('edLigar').hidden = $('edWhats').hidden = !t;
    if (t) { $('edLigar').href = 'tel:' + telLigar(v); $('edWhats').href = 'https://wa.me/' + telWA(v); }
  }
  ['edData', 'edSituacao', 'edTelefone'].forEach(id => { $(id).addEventListener('change', () => setTimeout(agendaVisivel, 0)); $(id).addEventListener('input', () => setTimeout(agendaVisivel, 0)); });
  $('edAgendaVisita').onclick = async () => {
    const v = editando; if (!v || !v.dataVisita) return;
    const nome = 'visita-' + (v.cliente || 'cliente').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.ics';
    const r = await compartilharOuBaixar(new Blob([window.Desempenho.icsVisita(v, window.Orcamento.dadosProposta())], { type: 'text/calendar' }), nome, 'Visita marcada');
    if (r === 'baixado') G.aviso('Visita salva em Downloads. Abra o arquivo para pôr na agenda.');
  };
  // cartão de contato (.vcf) para guardar o cliente na agenda de contatos do celular
  function vcard(v) {
    const esc = (t) => String(t || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
    const nome = (v.cliente || 'Cliente').trim();
    return ['BEGIN:VCARD', 'VERSION:3.0', 'FN:' + esc(nome), 'N:' + esc(nome) + ';;;;',
      telLimpo(v) ? 'TEL;TYPE=CELL:' + (/^55\d{10,11}$/.test(telWA(v)) ? '+' + telWA(v) : telLigar(v)) : null, v.endereco ? 'ADR;TYPE=HOME:;;' + esc(v.endereco) + ';;;;' : null,
      v.lat != null && v.lon != null ? 'GEO:' + v.lat + ';' + v.lon : null,
      'NOTE:' + esc('Cliente de energia solar (Giba Sol)' + (v.uc ? '. UC ' + v.uc : '')), 'END:VCARD'].filter(Boolean).join('\r\n') + '\r\n';
  }
  $('edContato').onclick = async () => {
    const v = editando; if (!v) return;
    if (!v.cliente && !telLimpo(v)) { G.aviso('Preencha o nome ou o telefone do cliente primeiro.'); return; }
    const nome = 'contato-' + (v.cliente || 'cliente').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.vcf';
    const r = await compartilharOuBaixar(new Blob([vcard(v)], { type: 'text/vcard' }), nome, 'Contato do cliente');
    if (r === 'baixado') G.aviso('Contato salvo em Downloads. Abra o arquivo para pôr nos contatos.');
  };
  function preencher() {
    const v = editando; if (!v) return;
    setTimeout(agendaVisivel, 0);
    for (const [i, k] of Object.entries(campos)) if (document.activeElement !== $(i)) $(i).value = v[k] || (k === 'situacao' ? 'orcar' : '');
    for (const [i, k] of Object.entries(camposTel)) if (document.activeElement !== $(i)) $(i).value = v.telhado[k] == null ? '' : v.telhado[k];
    for (const [i, k] of Object.entries(camposNum)) if (document.activeElement !== $(i)) $(i).value = v[k] == null ? '' : v[k];
    for (let m = 0; m < 12; m++) { const e = $('edCm' + m); if (e && document.activeElement !== e) e.value = v.consumoMes && v.consumoMes[m] != null ? v.consumoMes[m] : ''; }
    if (window.Orcamento) { const P = window.Orcamento.dadosProposta(); $('edTarifa').placeholder = P.tarifa ? 'Última: ' + String(P.tarifa).replace('.', ',') : 'Ex.: 0,85'; }
    for (const [i, k] of Object.entries(camposPlaca)) if (document.activeElement !== $(i)) $(i).value = (v.placa || {})[k] != null ? v.placa[k] : window.Orcamento.PADRAO[k === 'w' ? 'placaW' : k];
    if (document.activeElement !== $('edHsp') && v.hsp == null) $('edHsp').value = window.Orcamento.PADRAO.hsp;
    $('edLigacao').value = v.ligacao || 'bi'; $('edTipoInv').value = v.tipoInversor || (/micro/i.test(v.inversorModelo || '') ? 'micro' : 'central');
    if (v.lat != null) $('edRota').href = rotaURL(v);
    orcamento();
    $('edCoord').textContent = v.lat != null ? 'Coordenadas da visita: ' + G.num(v.lat, 5) + ', ' + G.num(v.lon, 5) : 'Sem coordenadas ainda.';
    const t = v.telhado, info = [];
    if (t.az != null) info.push('Voltado para ' + A.pontosCardeais(t.az) + '.');
    if (t.tipo && /Metálico/.test(t.tipo)) info.push('Telha metálica: meça a direção pelo mapa, não pela bússola.');
    $('edTelhadoInfo').textContent = info.join(' ');
    const n = (v.obstaculos || []).length;
    const r = G.ultimaEstimativa;
    $('edResumoSombra').textContent = (n ? n + ' obstáculo(s) marcado(s)' : 'Nenhum obstáculo marcado') + (v.terreno ? ', relevo calculado' : '') + '.' + (r && n ? ' Perda estimada por sombra: ' + G.num(r.perdaAnual, 1) + '% no ano.' : '');
    const a2 = v.agua2 || {};
    for (const [i, k] of [['edA2Incl', 'incl'], ['edA2Az', 'az'], ['edA2Placas', 'placas']]) if (document.activeElement !== $(i)) $(i).value = a2[k] == null ? '' : a2[k];
    if (fichaAgua2 !== v.id) { fichaAgua2 = v.id; $('edAgua2Box').open = !!(a2.placas > 0); }
    mostrarComparar();
    $('edRoteiro').querySelectorAll('input[data-r]').forEach(i => { i.checked = !!(v.roteiro && v.roteiro[i.dataset.r]); }); contarRoteiro();
    $('edSeg').querySelectorAll('input[data-s]').forEach(i => { i.checked = !!(v.seguranca && v.seguranca[i.dataset.s]); }); contarSeg();
    if (window.Eletrico) window.Eletrico.preencher();
  }
  // Roteiro da visita: marca o que já conferiu no local (sai no relatório)
  $('edRoteiro').innerHTML = window.Orcamento.ROTEIRO.map(([k, t]) => `<label class="check"><input type="checkbox" data-r="${k}"> ${G.esc(t)}</label>`).join('');
  $('edRoteiro').addEventListener('change', (ev) => {
    const k = ev.target && ev.target.dataset && ev.target.dataset.r; if (!k || !editando) return;
    editando.roteiro = Object.assign({}, editando.roteiro || {}, { [k]: ev.target.checked });
    G.salvarVisita(); contarRoteiro();
  });
  $('edSeg').innerHTML = window.Orcamento.SEGURANCA.map(([k, t]) => `<label class="check"><input type="checkbox" data-s="${k}"> ${G.esc(t)}</label>`).join('');
  $('edSeg').addEventListener('change', (ev) => {
    const k = ev.target && ev.target.dataset && ev.target.dataset.s; if (!k || !editando) return;
    editando.seguranca = Object.assign({}, editando.seguranca || {}, { [k]: ev.target.checked });
    G.salvarVisita(); contarSeg();
  });
  function contarSeg() {
    const v = editando; if (!v) return; const feito = window.Orcamento.SEGURANCA.filter(([k]) => v.seguranca && v.seguranca[k]).length;
    $('edSegConta').textContent = '(' + feito + ' de ' + window.Orcamento.SEGURANCA.length + ')';
  }
  function contarRoteiro() {
    const v = editando; if (!v) return; const feito = window.Orcamento.ROTEIRO.filter(([k]) => v.roteiro && v.roteiro[k]).length;
    $('edRoteiroConta').textContent = '(' + feito + ' de ' + window.Orcamento.ROTEIRO.length + ')';
  }
  // Índice da ficha: pula para cada parte e marca a parte que está na tela
  let indiceFixo = 0;
  $('edIndice').addEventListener('click', (ev) => {
    const b = ev.target.closest('button[data-alvo]'); if (!b) return;
    const alvo = $(b.dataset.alvo); if (!alvo) return;
    alvo.scrollIntoView({ behavior: 'smooth', block: 'start' });
    indiceFixo = Date.now(); $('edIndice').querySelectorAll('button').forEach(x => x.classList.toggle('sel', x === b));
    const det = alvo.querySelector('details:not([open])'); if (b.dataset.alvo === 'edBlObs' && det) det.open = true;
  });
  if ('IntersectionObserver' in window) {
    const vistos = new Map();
    const obs = new IntersectionObserver((ents) => {
      for (const e of ents) vistos.set(e.target.id, e.isIntersecting ? e.intersectionRatio : 0);
      let melhor = null, r = 0; for (const [id, x] of vistos) if (x > r) { r = x; melhor = id; }
      if (!melhor || Date.now() - indiceFixo < 1500) return;
      $('edIndice').querySelectorAll('button').forEach(b => { const s = b.dataset.alvo === melhor; b.classList.toggle('sel', s); if (s && b.scrollIntoView && document.activeElement !== b) { const nav = $('edIndice'); nav.scrollLeft = Math.max(0, b.offsetLeft - nav.clientWidth / 2 + b.offsetWidth / 2); } });
    }, { threshold: [0, 0.25, 0.5, 0.75, 1], rootMargin: '-120px 0px -40% 0px' });
    $('edIndice').querySelectorAll('button').forEach(b => { const a = $(b.dataset.alvo); if (a) obs.observe(a); });
  }
  let fichaAgua2 = null;
  for (const [i, k] of [['edA2Incl', 'incl'], ['edA2Az', 'az'], ['edA2Placas', 'placas']]) $(i).addEventListener('change', () => {
    if (!editando) return;
    const a2 = Object.assign({}, editando.agua2 || {}); let val = G.lerNum($(i).value);
    if (k === 'az' && val != null) val = A.mod(val, 360);
    if (k === 'placas' && val != null) val = Math.max(0, Math.round(val));
    a2[k] = val;
    editando.agua2 = (a2.placas > 0 || a2.incl != null || a2.az != null) ? a2 : null;
    if (editando.agua2 && editando.agua2.placas > 0 && editando.agua2.incl == null) { editando.agua2.incl = editando.telhado.incl != null ? editando.telhado.incl : null; if (editando.agua2.incl != null) $('edA2Incl').value = editando.agua2.incl; }
    G.salvarVisita(); orcamento();
  });
  let tResumo = null; // o resumo da proposta acompanha o que é digitado (com um pequeno atraso)
  const resumoDepois = () => { clearTimeout(tResumo); tResumo = setTimeout(() => { if (editando) orcamento(); }, 600); };
  const hojeIso = () => { const h = new Date(); return h.getFullYear() + '-' + String(h.getMonth() + 1).padStart(2, '0') + '-' + String(h.getDate()).padStart(2, '0'); };
  for (const [i, k] of Object.entries(campos)) $(i).addEventListener('input', () => { if (!editando) return; editando[k] = $(i).value; if (k === 'situacao' && editando.situacao === 'instalado' && !editando.instaladoEm) { editando.instaladoEm = hojeIso(); if (window.Desempenho) window.Desempenho.mostrar(); } G.salvarVisita(); if (['cliente', 'endereco', 'modulo', 'inversorModelo'].includes(k)) resumoDepois(); if (k === 'cliente') { $('faixaNome').textContent = editando.cliente || 'sem nome'; G.est.nome = editando.cliente || 'Visita'; $('chipNome').textContent = G.est.nome; } });
  for (const [i, k] of Object.entries(camposTel)) $(i).addEventListener('change', () => {
    if (!editando) return; let val = k === 'tipo' ? $(i).value : G.lerNum($(i).value);
    if (k === 'az' && val != null) val = A.mod(val, 360);
    editando.telhado[k] = val; G.salvarVisita(); G.mudou('telhado'); preencher();
  });
  for (const [i, k] of Object.entries(camposNum)) $(i).addEventListener('change', () => {
    if (!editando) return; editando[k] = G.lerNum($(i).value);
    if (k === 'tarifa' && editando.tarifa > 0) { const P = D.ler('proposta', {}) || {}; P.tarifa = editando.tarifa; D.gravar('proposta', P); } // lembra a última tarifa usada
    G.salvarVisita(); orcamento();
  });
  // Consumo mês a mês (opcional)
  const NOMES_MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  $('edConsMes').innerHTML = NOMES_MES.map((m, i) => `<label>${m}<input type="number" inputmode="decimal" step="1" id="edCm${i}"></label>`).join('');
  NOMES_MES.forEach((m, i) => $('edCm' + i).addEventListener('change', () => {
    if (!editando) return;
    const l = NOMES_MES.map((x, k) => G.lerNum($('edCm' + k).value));
    editando.consumoMes = l.some(x => x > 0) ? l : null;
    // com os 12 meses preenchidos, o consumo médio passa a ser a média deles (é ele que define as placas)
    if (l.every(x => x > 0)) {
      const media = Math.round(l.reduce((a, b) => a + b, 0) / 12);
      if (media !== editando.consumo) { editando.consumo = media; $('edConsumo').value = media; G.aviso('Consumo médio atualizado para ' + media + ' kWh (média dos 12 meses).'); }
    }
    G.salvarVisita(); orcamento();
  }));
  $('edConsMedia').onclick = () => {
    if (!editando || !(editando.consumo > 0)) { G.aviso('Preencha o consumo médio no item 1.'); return; }
    editando.consumoMes = new Array(12).fill(editando.consumo); preencher(); G.salvarVisita(); orcamento();
  };
  for (const [i, k] of Object.entries(camposPlaca)) $(i).addEventListener('change', () => { if (!editando) return; editando.placa = editando.placa || {}; editando.placa[k] = G.lerNum($(i).value); G.salvarVisita(); orcamento(); G.mudou('telhado'); });
  $('edLigacao').onchange = () => { editando.ligacao = $('edLigacao').value; G.salvarVisita(); orcamento(); };
  // tarifa com impostos a partir da conta: (total − iluminação pública − outros serviços) ÷ kWh
  $('edTarifaConta').onclick = async (e) => {
    e.preventDefault();
    const r = await G.dialogo({ titulo: 'Tarifa pela conta de luz', html: '<p class="nota">Use uma conta recente do cliente, sem crédito de placa solar.</p><label>Valor total da conta (R$)<input type="number" id="tcTotal" inputmode="decimal" step="0.01"></label><label>Iluminação pública (R$)<input type="number" id="tcIp" inputmode="decimal" step="0.01" placeholder="0"></label><label>Outros itens que não são energia, como seguro ou doação (R$)<input type="number" id="tcOutros" inputmode="decimal" step="0.01" placeholder="0"></label><label>Consumo da conta (kWh)<input type="number" id="tcKwh" inputmode="numeric"></label>',
      botoes: [{ txt: 'Cancelar', v: null, sec: true }, { txt: 'Usar', v: () => { const n = id => parseFloat(String($(id).value).replace(',', '.')) || 0; const t = (n('tcTotal') - n('tcIp') - n('tcOutros')) / n('tcKwh'); return isFinite(t) && t > 0.2 && t < 3 ? Math.round(t * 1000) / 1000 : 0; } }] });
    if (r === null || r === undefined) return;
    if (!r) { G.aviso('Confira os valores: a tarifa deu fora do normal (entre R$ 0,20 e R$ 3,00 por kWh)'); return; }
    $('edTarifa').value = r; $('edTarifa').dispatchEvent(new Event('change')); G.aviso('Tarifa: R$ ' + G.num(r, 3) + ' por kWh');
  };
  $('edTipoInv').onchange = () => { editando.tipoInversor = $('edTipoInv').value; G.salvarVisita(); orcamento(); };

  /* ---------- Orçamento rápido ---------- */
  let ultimoResumo = '', resumoCliente = '';
  function orcamento() {
    const v = editando; if (!v) return;
    if (solFicha !== v.id) { solFicha = v.id; solEstado = null; }
    const lat = v.lat != null ? v.lat : G.est.lat, lon = v.lon != null ? v.lon : G.est.lon, tel = v.telhado || {};
    const H = G.S.montarHorizonte(v);
    const est = G.S.estimativa(H, lat, lon, tel.incl != null ? tel.incl : Math.round(Math.abs(lat) * 0.8), tel.az != null ? tel.az : (lat < 0 ? 0 : 180));
    const r = window.Orcamento.dimensionar(v, est);
    const n = (x, c) => G.num(x, c);
    const L = [];
    if (r.kwpNecessario != null) {
      L.push(`<p class="grande">${r.placasNecessarias} ${r.placasNecessarias === 1 ? 'placa' : 'placas'} de ${n(r.placaW, 0)} W = ${n(r.kwpProposto, 2)} kWp</p>`);
      L.push(`<p>Para compensar ${n(r.compensar, 0)} kWh/mês (consumo de ${n(v.consumo, 0)}${r.consumoExtra ? ' mais ' + n(r.consumoExtra, 0) + ' de aumento previsto' : ''} menos o mínimo de ${r.minimo} kWh da ligação ${{ mono: 'monofásica', bi: 'bifásica', tri: 'trifásica' }[r.lig]}).</p>`);
      L.push(`<p>Precisa de cerca de ${n(r.areaNecessaria, 0)} m² de telhado.</p>`);
    } else if (r.abaixoDoMinimo) L.push(`<p class="aviso">O consumo de ${n(v.consumo, 0)} kWh não passa do mínimo da ligação (${r.minimo} kWh): a conta não cai com placas. Confira o consumo na conta de luz.</p>`);
    else L.push('<p>Preencha o consumo médio no item 1 para calcular quantas placas.</p>');
    if (r.agua2) {
      const nTot = (v.placasOrc > 0 ? Math.round(v.placasOrc) : r.placasNecessarias) || 0, n2 = Math.min(r.agua2.placas, nTot);
      L.push(`<p>Duas águas: ${nTot - n2} ${nTot - n2 === 1 ? 'placa' : 'placas'} voltadas para o ${window.Proposta ? window.Proposta.direcao(tel.az != null ? tel.az : 0) : A.pontosCardeais(tel.az || 0)} e ${n2} para o ${window.Proposta ? window.Proposta.direcao(r.agua2.az) : A.pontosCardeais(r.agua2.az)} (a segunda água rende ${n(r.agua2.porKwp / r.agua1.porKwp * 100, 0)}% da primeira).</p>`);
    }
    if (r.cabem != null) L.push(`<p><b>Cabem cerca de ${r.cabem} placas</b> (${n(r.kwpMaximo, 2)} kWp)${r.posicao ? ', ' + r.posicao : ''}${r.areaReal ? ', em ' + n(r.areaReal, 0) + ' m² de telhado' : ''}.</p>`);
    if (r.cabeTudo === false) L.push('<p class="aviso">O telhado desenhado não comporta todas as placas necessárias.</p>');
    if (r.micro) L.push(`<p>Microinversores: <b>${r.micro.qtd} de ${n(r.micro.w, 0)} W</b> (até ${r.micro.porMicro} placas em cada; placas ${r.micro.sobrecarga >= 0 ? n(r.micro.sobrecarga, 0) + '% acima' : n(-r.micro.sobrecarga, 0) + '% abaixo'} da potência deles). Confira a potência máxima de placa na folha do micro.</p>`);
    else if (r.inversorKw) L.push(`<p>Inversor sugerido: cerca de <b>${n(r.inversorKw, Number.isInteger(r.inversorKw) ? 0 : 1)} kW</b> (placas ${r.sobrecarga >= 0 ? n(r.sobrecarga, 0) + '% acima' : n(-r.sobrecarga, 0) + '% abaixo'} da potência dele). Confira tensão e número de entradas na folha do inversor.</p>`);
    if (r.limiteRede) {
      const pInst = r.micro ? r.micro.qtd * r.micro.w / 1000 : (r.inversorKw || 0);
      if (pInst > r.limiteRede) L.push(`<p class="aviso">O inversor (${n(pInst, 1)} kW) passa do que o disjuntor de ${n(v.disjuntor, 0)} A da ligação ${{ mono: 'monofásica', bi: 'bifásica', tri: 'trifásica' }[r.lig]} libera (cerca de ${n(r.limiteRede, 1)} kW). A distribuidora só aprova a geração até a potência da entrada: será preciso pedir aumento de carga ou usar um inversor menor.</p>`);
      else L.push(`<p>Entrada de ${n(v.disjuntor, 0)} A libera cerca de ${n(r.limiteRede, 1)} kW: o inversor cabe.</p>`);
    }
    const nOrc = v.placasOrc || r.placasNecessarias || null;
    let mo = null;
    if (nOrc) {
      mo = window.Orcamento.maoDeObra(v, nOrc);
      const brl = x => x.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
      L.push(`<p class="grande">Mão de obra: ${brl(mo.total)}</p>`);
      L.push(`<p>${mo.placas} ${mo.placas === 1 ? 'placa' : 'placas'} × ${brl(mo.porPlaca)} (${G.esc(mo.tipo.toLowerCase())}${mo.add ? ' ' + brl(mo.base) + ' + ' + brl(mo.add) + ' pela altura' : ''}, ${G.esc(mo.faixaAlt)}) = ${brl(mo.totalPlacas)}${mo.invTxt ? '<br>' + G.esc(mo.invTxt.charAt(0).toUpperCase() + mo.invTxt.slice(1)) + ': ' + (mo.inversor ? brl(mo.inversor) : 'incluso') : '<br>Sem a distância do inversor até o quadro.'}</p>`);
      if (!(v.telhado || {}).tipo) L.push('<p class="aviso">Escolha o tipo de telhado no item 1: o valor por placa depende dele.</p>');
    }
    if (r.geracaoMes && r.geracaoMeses) {
      L.push(`<p>Geração estimada: <b>${n(r.geracaoMes, 0)} kWh/mês</b> na média do ano com ${n(r.kwpUsado, 2)} kWp (${n(r.hspPlano, 2)} h de sol pleno por dia no plano do telhado, rendimento ${r.rendimentoMes ? 'de ' + n(Math.min(...r.rendimentoMes) * 100, 0) + '% no verão a ' + n(Math.max(...r.rendimentoMes) * 100, 0) + '% no inverno, pelo calor' : '78%'}${est.perdaAnual > 0.05 ? ', sombra −' + n(est.perdaAnual, 1) + '%' : ''}).</p>`);
      L.push(graficoMeses(r.geracaoMeses, v.consumo ? Math.max(0, v.consumo + (r.consumoExtra || 0) - r.minimo) : null));
      L.push(`<p class="nota">Sol médio do local: ${G.esc(r.fonteSol)} (média de mais de 20 anos, ${n(r.hspChao, 2)} kWh/m² por dia no chão)${v.solLocal && v.solLocal.data ? ', buscado em ' + G.esc(v.solLocal.data.split('-').reverse().join('/')) : ''}. O campo de horas de sol pleno só vale quando não há esse dado.</p>`);
    } else if (r.geracaoMes) {
      L.push(`<p>Geração estimada: <b>${n(r.geracaoMes, 0)} kWh/mês</b> com ${n(r.kwpUsado, 2)} kWp (${n(r.hsp, 1)} h de sol pleno, rendimento 78%${est.perdaAnual > 0.05 ? ', sombra −' + n(est.perdaAnual, 1) + '%' : ''}, orientação ${n(est.aproveitamento, 0)}% do ideal).</p>`);
      if (solEstado === 'buscando') L.push('<p class="nota">Buscando o sol médio do local na NASA…</p>');
      else if (navigator.onLine === false && (!v.situacao || v.situacao === 'visitar' || v.situacao === 'orcar')) L.push('<p class="nota">Sem internet agora: usei as horas de sol pleno do campo acima. Quando abrir a ficha com internet, o app busca o sol médio do local.</p>');
      else if (solEstado === 'falhou' && (!v.situacao || v.situacao === 'visitar' || v.situacao === 'orcar')) L.push('<p class="nota">Não consegui buscar o sol médio do local agora. Usei as horas de sol pleno do campo acima. Tente de novo com internet.</p>');
    }
    if (v.pvgisAno && r.geracaoMes) {
      const app = r.geracaoMes * 12, dif = (app - v.pvgisAno) / v.pvgisAno * 100;
      L.push(`<p>Conferência com o PVGIS: <b>${n(v.pvgisAno, 0)} kWh por ano</b> (${n(v.pvgisAno / 12, 0)} por mês). O app estima ${n(app, 0)} kWh por ano, ${Math.abs(dif) < 1 ? 'praticamente igual' : n(Math.abs(dif), 0) + '% ' + (dif > 0 ? 'a mais' : 'a menos')}.${Math.abs(dif) > 12 ? ' Diferença grande: confira se a potência e a inclinação no PVGIS são as mesmas da ficha.' : ''}</p>`);
    }
    L.push('<p class="nota">Estimativa para o orçamento. Confira a geração no PVGIS antes de fechar.</p>');
    // Busca sozinho só enquanto o orçamento não foi enviado, para não mudar números já passados ao cliente
    const aberto = !v.situacao || v.situacao === 'visitar' || v.situacao === 'orcar';
    if (!v.solLocal && aberto && lat != null && lon != null && solEstado !== 'buscando' && solEstado !== 'falhou' && navigator.onLine !== false) buscarSol(false);
    else if (!v.solLocal && !aberto && solEstado !== 'buscando') L.splice(L.length - 1, 0, '<p class="nota">Este orçamento já foi enviado, então o app não troca as horas de sol sozinho. Para usar o sol médio do local, toque em Atualizar sol do local.</p>');
    $('edOrc').innerHTML = L.join('');
    if (mo && $('edMaoObra')) $('edMaoObra').placeholder = 'Do item 4: ' + Math.round(mo.total);
    if (window.Proposta) { try { window.Proposta.resumoFicha(); } catch (e) { console.error(e); } }
    ultimoResumo = [
      (v.cliente || 'Cliente') + (v.endereco ? ' - ' + v.endereco : ''),
      v.consumo ? 'Consumo médio: ' + n(v.consumo, 0) + ' kWh/mês' : '',
      tel.tipo ? 'Telhado: ' + tel.tipo + (tel.incl != null ? ', ' + n(tel.incl, 0) + '°' : '') + (tel.az != null ? ', voltado para ' + A.pontosCardeais(tel.az) : '') : '',
      r.kwpNecessario != null ? 'Sistema: ' + r.placasNecessarias + (r.placasNecessarias === 1 ? ' placa de ' : ' placas de ') + n(r.placaW, 0) + ' W (' + n(r.kwpProposto, 2) + ' kWp)' : '',
      r.cabem != null ? 'Cabem no telhado: cerca de ' + r.cabem + ' placas' : '',
      r.inversorKw ? 'Inversor sugerido: cerca de ' + n(r.inversorKw, Number.isInteger(r.inversorKw) ? 0 : 1) + ' kW' : '',
      r.geracaoMes ? 'Geração estimada: ' + n(r.geracaoMes, 0) + ' kWh/mês' + (r.geracaoMeses ? ' (de ' + n(Math.min(...r.geracaoMeses), 0) + ' no inverno a ' + n(Math.max(...r.geracaoMeses), 0) + ' no verão)' : '') : '',
      mo ? 'Mão de obra da instalação: ' + mo.total.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }) + ' (' + mo.placas + ' placas' + (mo.inversor ? ' + inversor' : '') + ')' : '',
      est.perdaAnual > 0.05 ? 'Perda estimada por sombra: ' + n(est.perdaAnual, 1) + '% no ano' : '',
      v.lat != null ? mapaURL(v) : ''
    ].filter(Boolean).join('\n');
    // Versão para o cliente: sem o valor da mão de obra (que vai embutido no orçamento) e sem o nome dele no topo
    // mesmos números da proposta em PDF (sol da NASA mês a mês, quando houver), para o cliente não ver dois valores
    const P = window.Proposta ? window.Proposta.numeros(v) : null, nCli = (P && P.n) || nOrc || r.placasNecessarias;
    const kwpCli = P && P.kwp ? P.kwp : (nOrc ? nOrc * r.placaW / 1000 : r.kwpProposto);
    const gerCli = P && P.geracaoMes ? P.geracaoMes.reduce((a, b) => a + b, 0) / 12 : (kwpCli ? kwpCli * r.porKwp : null);
    const fin = P && P.fin;
    resumoCliente = [
      'Estudo solar' + (v.endereco ? ' - ' + v.endereco.split(',').slice(0, 2).join(',') : ''),
      '#',
      v.consumo ? 'Seu consumo médio: ' + n(v.consumo, 0) + ' kWh por mês' + (v.consumoExtra > 0 ? ', mais ' + n(v.consumoExtra, 0) + ' kWh de aumento previsto' + (v.consumoExtraMotivo ? ' (' + v.consumoExtraMotivo + ')' : '') : '') : '',
      kwpCli ? 'Sistema sugerido: ' + nCli + (nCli === 1 ? ' placa de ' : ' placas de ') + n(r.placaW, 0) + ' W (' + n(kwpCli, 2) + ' kWp)' : '',
      r.micro ? 'Inversor: ' + r.micro.qtd + ' microinversores' : r.inversorKw ? 'Inversor: cerca de ' + n(r.inversorKw, Number.isInteger(r.inversorKw) ? 0 : 1) + ' kW' : '',
      gerCli ? 'Geração estimada: cerca de ' + n(gerCli, 0) + ' kWh por mês na média do ano' + (r.geracaoMeses || (P && P.comNASA) ? ' (menos no inverno, mais no verão)' : '') : '',
      gerCli && v.consumo ? 'A conta continua com o valor mínimo da ligação (' + r.minimo + ' kWh por mês).' : '',
      fin && fin.economiaAno > 0 ? 'Economia estimada: cerca de ' + fin.economiaAno.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }) + ' por ano (' + (fin.economiaAno / 12).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }) + ' por mês), com a tarifa de hoje' : '',
      r.areaNecessaria != null ? 'Espaço no telhado: cerca de ' + n((P && P.area) || r.areaNecessaria, 0) + ' m²' : '',
      est.perdaAnual >= 1 ? 'Sombra no local: cerca de ' + n(est.perdaAnual, 0) + '% de perda no ano' : '',
      '#',
      'Valores estimados na visita. A proposta final sai depois do projeto.',
      'Giba Soluções · (48) 98476-2698'
    ].filter(Boolean).map(x => x === '#' ? '' : x).join('\n').replace(/\n{3,}/g, '\n\n');
    if (window.Eletrico) window.Eletrico.mostrar();
    if (window.Desempenho) window.Desempenho.mostrar();
    return r;
  }
  // Sol médio do local (NASA POWER), guardado na ficha para funcionar sem internet

  async function buscarSol(forcar) {
    const v = editando; if (!v || !window.Clima) return;
    const lat = v.lat != null ? v.lat : G.est.lat, lon = v.lon != null ? v.lon : G.est.lon;
    if (lat == null || lon == null) return;
    if (solFicha !== v.id) { solFicha = v.id; solEstado = null; }
    solEstado = 'buscando';
    try {
      const x = await window.Clima.buscar(lat, lon, forcar);
      if (editando !== v) return;
      v.solLocal = x; solEstado = 'ok'; G.salvarVisita();
      if (forcar) G.aviso('Sol do local atualizado.');
    } catch (e) {
      if (editando === v) { solEstado = 'falhou'; if (forcar) G.aviso('Não consegui buscar agora. Confira a internet.'); }
    }
    if (editando === v) orcamento();
  }
  function graficoMeses(kwh, alvo) {
    const nomes = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
    const max = Math.max(...kwh, alvo || 0) || 1;
    const barras = kwh.map((k, i) => `<div class="mes${alvo != null && k < alvo ? ' abaixo' : ''}" title="${G.num(k, 0)} kWh"><b>${G.num(k, 0)}</b><span style="height:${Math.round(k / max * 100)}px"></span><i>${nomes[i]}</i></div>`).join('');
    const linha = alvo != null ? `<div class="alvo" style="bottom:${(16 + alvo / max * 100).toFixed(1)}px"></div>` : '';
    const desc = 'Geração estimada por mês: ' + kwh.map((k, i) => ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][i] + ' ' + G.num(k, 0)).join(', ') + ' kWh';
    return `<div class="meses" role="img" aria-label="${G.esc(desc)}">${barras}${linha}</div><p class="nota">Geração por mês (kWh).${alvo != null ? ' A linha é o que o cliente precisa compensar (' + G.num(alvo, 0) + ' kWh). Barras em laranja ficam abaixo dela.' : ''}</p>`;
  }
  $('edSol').onclick = () => buscarSol(true);
  window.addEventListener('online', () => { if (editando && !editando.solLocal) { solEstado = null; orcamento(); } });
  $('edEnviarCli').onclick = async () => {
    orcamento();
    if (navigator.share) { try { await navigator.share({ text: resumoCliente }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(resumoCliente); G.aviso('Resumo para o cliente copiado. Cole no WhatsApp.'); }
    catch (e) { G.dialogo({ titulo: 'Resumo para o cliente', html: '<textarea rows="11" readonly>' + G.esc(resumoCliente) + '</textarea>' }); }
  };
  $('edCopiar').onclick = async () => {
    orcamento();
    try { await navigator.clipboard.writeText(ultimoResumo); G.aviso('Resumo copiado.'); }
    catch (e) { G.dialogo({ titulo: 'Resumo', html: '<textarea rows="9" readonly>' + G.esc(ultimoResumo) + '</textarea>' }); }
  };
  /* ---------- Preços ---------- */
  async function editarPrecos() {
    const P = window.Orcamento.precos(), tipos = Object.keys(P.porTipo);
    const ok = await G.dialogo({
      titulo: 'Preços da mão de obra',
      html: `<h3>Por placa, conforme o telhado (R$)</h3><div class="grade2">${tipos.map((t, i) => `<label>${G.esc(t)}<input type="number" inputmode="decimal" id="pT${i}" value="${P.porTipo[t]}"></label>`).join('')}</div>
      <h3>A mais por placa, conforme a altura (R$)</h3>
      <div class="grade2">
        <label>Até (m)<input type="number" inputmode="decimal" id="pA0" value="${P.altura[0].ate}"></label><label>A mais (R$)<input type="number" inputmode="decimal" id="pV0" value="${P.altura[0].add}"></label>
        <label>Até (m)<input type="number" inputmode="decimal" id="pA1" value="${P.altura[1].ate}"></label><label>A mais (R$)<input type="number" inputmode="decimal" id="pV1" value="${P.altura[1].add}"></label>
        <label class="larga">Mais alto que isso, a mais (R$)<input type="number" inputmode="decimal" id="pV2" value="${P.altura[2].add}"></label>
      </div>
      <h3>Inversor, conforme a distância até o quadro</h3>
      <div class="grade2">
        <label>Incluso até (m)<input type="number" inputmode="decimal" id="pI0" value="${P.inversor.incluso}"></label>
        <label>Acima disso (R$)<input type="number" inputmode="decimal" id="pI1" value="${P.inversor.valor}"></label>
        <label>A partir de (m)<input type="number" inputmode="decimal" id="pI2" value="${P.inversor.alem}"></label>
        <label>Mais por metro (R$)<input type="number" inputmode="decimal" id="pI3" value="${P.inversor.porMetro}"></label>
      </div>
      <p class="nota">Por metro: deixe 0 para cobrar só o valor fixo. Use, por exemplo, R$ 20 por metro a partir de 30 m se a passagem de cabo for muito longa.</p>
      <button type="button" class="btn sec" id="pPadrao">Voltar aos valores padrão</button>`,
      botoes: [{ txt: 'Cancelar', v: false, sec: true }, { txt: 'Salvar', v: true }]
    });
    if (!ok) return;
    const nv = (id, pad) => { const x = G.lerNum($(id) ? $(id).value : null); return x == null ? pad : x; };
    const novo = { porTipo: {}, altura: [{ ate: nv('pA0', 4), add: nv('pV0', 0) }, { ate: nv('pA1', 7), add: nv('pV1', 0) }, { ate: null, add: nv('pV2', 0) }],
      inversor: { incluso: nv('pI0', 10), valor: nv('pI1', 800), alem: nv('pI2', 30), porMetro: nv('pI3', 0) } };
    tipos.forEach((t, i) => { novo.porTipo[t] = nv('pT' + i, P.porTipo[t]); });
    D.gravar('precos', novo); G.aviso('Preços salvos.'); orcamento();
  }
  document.addEventListener('click', (ev) => { if (ev.target.id === 'pPadrao') { D.gravar('precos', null); $('dialogo').hidden = true; G.aviso('Preços voltaram ao padrão.'); orcamento(); } });
  $('edPrecos').onclick = editarPrecos;
  $('btnPrecos').onclick = editarPrecos;
  $('edContorno').onclick = () => { G.irPara('mapa'); if (editando.lat != null) G.setLocal(editando.lat, editando.lon, editando.cliente || 'Cliente'); window.MapaGiba.ferramenta('contorno'); };
  $('edMapa').onclick = () => verNoMapa(editando);
  $('edCompartilhar').onclick = () => enviarLocal(editando);

  $('edLocalAtual').onclick = () => { editando.lat = G.est.lat; editando.lon = G.est.lon; G.salvarVisita(); preencher(); G.aviso('Local da visita atualizado.'); };
  $('edGPS').onclick = () => G.pegarGPS().then(c => { editando.lat = +c.latitude.toFixed(6); editando.lon = +c.longitude.toFixed(6); G.setLocal(editando.lat, editando.lon, editando.cliente || 'Visita'); G.salvarVisita(); preencher(); }).catch(e => G.aviso(e.message, 5000));
  $('edEndAuto').onclick = async () => {
    if (editando.lat == null) { G.aviso('Primeiro pegue o GPS ou use o local do app.'); return; }
    try { const e = await G.enderecoDe(editando.lat, editando.lon); editando.endereco = e; G.salvarVisita(); preencher(); } catch (e) { G.aviso('Sem internet para achar o endereço agora.'); }
  };
  $('edMedirCam').onclick = () => G.medirTelhado();
  $('edMedirMapa').onclick = () => { G.irPara('mapa'); window.MapaGiba.ferramenta('telhado'); };
  $('edVerSombras').onclick = () => G.irPara('carta');
  // Comparar as opções (fichas duplicadas) do mesmo cliente
  const baseNome = (n) => String(n || '').replace(/\s*\(opção [A-Z]\)$/, '').trim();
  async function opcoesDoCliente(v) {
    const b = baseNome(v.cliente); if (!b) return [];
    return (await D.Visitas.todas()).filter(x => baseNome(x.cliente) === b).sort((a, c) => String(a.cliente).localeCompare(String(c.cliente), 'pt-BR'));
  }
  async function mostrarComparar() { const v = editando; if (!v) return; $('edComparar').hidden = (await opcoesDoCliente(v)).length < 2; }
  function linhaOpcao(x) {
    const R = window.Proposta.numeros(x), f = R.fin || {}, brl = (n) => n == null ? '—' : n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
    const inv = R.dim && R.dim.micro ? R.dim.micro.qtd + ' micro' : (x.inversorModelo || (R.dim && R.dim.inversorKw ? G.num(R.dim.inversorKw, 1) + ' kW' : '—'));
    const nome = (x.cliente.match(/\(opção ([A-Z])\)$/) || [, 'A'])[1];
    return { nome: 'Opção ' + nome, placas: R.n ? R.n + ' × ' + G.num(R.pl.w, 0) + ' W (' + G.num(R.kwp, 2) + ' kWp)' : '—', inv, investimento: brl(R.investimento), economia: brl(f.economiaAno), retorno: f.retornoAnos != null ? G.num(f.retornoAnos, 1).replace(',0', '') + ' anos' : '—', geracao: f.geracaoAno ? G.num(f.geracaoAno / 12, 0) + ' kWh/mês' : '—', e25: brl(f.economia25) };
  }
  $('edComparar').onclick = async () => {
    const v = editando; if (!v) return;
    const ops = (await opcoesDoCliente(v)).map(linhaOpcao);
    const lin = [['Placas', 'placas'], ['Inversor', 'inv'], ['Geração média', 'geracao'], ['Investimento', 'investimento'], ['Economia no 1º ano', 'economia'], ['Retorno', 'retorno'], ['Economia em 25 anos', 'e25']];
    const tab = '<table class="tab-ele"><tr><th></th>' + ops.map(o => '<th>' + G.esc(o.nome) + '</th>').join('') + '</tr>' + lin.map(([t, k]) => '<tr><td><b>' + t + '</b></td>' + ops.map(o => '<td>' + G.esc(o[k]) + '</td>').join('') + '</tr>').join('') + '</table>';
    const r = await G.dialogo({ titulo: 'Opções de ' + baseNome(v.cliente), html: '<div style="overflow-x:auto">' + tab + '</div><p class="nota">Sem investimento ou tarifa preenchidos, a economia e o retorno ficam em branco.</p>', botoes: [{ txt: 'Fechar', v: false, sec: true }, { txt: 'PDF para o cliente', v: true }] });
    if (!r) return;
    try {
      const { jsPDF } = await window.Relatorio.carregarJsPDF(), cfg = window.Orcamento.dadosProposta();
      const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: ops.length > 3 ? 'landscape' : 'portrait' });
      pdf.setProperties({ title: 'Comparação de opções – ' + baseNome(v.cliente), author: cfg.empresa, creator: 'Giba Sol' });
      const W = pdf.internal.pageSize.getWidth(), M = 16, LW = W - 2 * M;
      pdf.setFillColor(14, 42, 71); pdf.rect(0, 0, W, 10, 'F'); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(8.5); pdf.setTextColor(255, 255, 255); pdf.text(cfg.empresa.toUpperCase(), M, 6.6);
      pdf.setTextColor(14, 42, 71); pdf.setFontSize(15); pdf.text('Opções de sistema de energia solar', M, 22);
      pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor(100, 112, 125); pdf.text(baseNome(v.cliente) + ' · ' + G.data(Date.now()), M, 28);
      const c1 = 44, cw = (LW - c1) / ops.length; let y = 38;
      pdf.setFillColor(14, 42, 71); pdf.rect(M, y, LW, 9, 'F'); pdf.setFont('helvetica', 'bold'); pdf.setTextColor(255, 255, 255); pdf.setFontSize(10);
      ops.forEach((o, i) => pdf.text(o.nome, M + c1 + i * cw + 2, y + 6)); y += 9;
      lin.forEach(([t, k], j) => {
        const alt = Math.max(...ops.map(o => pdf.splitTextToSize(String(o[k]), cw - 4).length)) * 4.6 + 3.4;
        pdf.setFillColor(...(j % 2 ? [255, 255, 255] : [238, 241, 245])); pdf.rect(M, y, LW, alt, 'F');
        pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9.5); pdf.setTextColor(33, 37, 41); pdf.text(t, M + 2, y + 5.4);
        pdf.setFont('helvetica', 'normal'); ops.forEach((o, i) => pdf.text(pdf.splitTextToSize(String(o[k]), cw - 4), M + c1 + i * cw + 2, y + 5.4)); y += alt;
      });
      y += 8; pdf.setFontSize(9); pdf.setTextColor(100, 112, 125);
      pdf.text(pdf.splitTextToSize('Valores estimados com o sol médio do local, a tarifa informada e o mesmo consumo para todas as opções. Cada opção tem a sua proposta completa, com as condições e garantias. ' + cfg.empresa + ' · ' + cfg.telefone, LW), M, y);
      const nome = 'Opcoes-' + baseNome(v.cliente).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.pdf';
      const res = await compartilharOuBaixar(pdf.output('blob'), nome, 'Comparação de opções');
      $('edPDFInfo').textContent = res === 'compartilhado' ? 'Comparação enviada.' : res === 'baixado' ? 'Comparação salva em Downloads: ' + nome : '';
    } catch (e) { console.error(e); $('edPDFInfo').textContent = 'Não consegui gerar a comparação: ' + e.message; }
  };
  // Duplicar a ficha para montar outra opção (outro inversor, mais placas, micro x central) sem mexer na original
  $('edDuplicar').onclick = async () => {
    if (!editando) return;
    const base = (editando.cliente || 'Cliente').replace(/\s*\(opção [A-Z]\)$/, '');
    const usadas = new Set((await D.Visitas.todas()).map(x => x.cliente));
    let letra = 'B'; while (usadas.has(base + ' (opção ' + letra + ')') && letra < 'Z') letra = String.fromCharCode(letra.charCodeAt(0) + 1);
    const nome = base + ' (opção ' + letra + ')';
    if (!(await G.confirmar('Duplicar ficha', 'Criar "' + nome + '" com o mesmo telhado, sombras, fotos, consumo e projeto? A original fica como está, e a proposta da cópia ganha número próprio.', 'Duplicar'))) return;
    await G.salvarVisita(true);
    const c = JSON.parse(JSON.stringify(editando));
    c.id = D.novoId(); c.criadaEm = c.atualizadaEm = Date.now(); c.cliente = nome; c.fotoIds = [];
    delete c.propostaNum; delete c.propostaVersao; delete c.propostas; delete c.aceite; delete c.assinaturaEntrega; delete c.assinaturaEntregaEm; delete c.geracaoReal; delete c.ultimaLimpeza; delete c.servicos; delete c.seguranca; delete c.instaladoEm;
    for (const f of await D.Fotos.daVisita(editando.id)) {
      try { const nf = await D.Fotos.salvar({ visitaId: c.id, legenda: f.legenda || '', blob: f.blob, criadaEm: f.criadaEm }); c.fotoIds.push(nf.id); } catch (e) { /* foto estragada fica de fora */ }
    }
    await D.Visitas.salvar(c);
    await editar(c.id); G.aviso('Cópia criada: ' + nome);
  };
  $('edApagar').onclick = async () => {
    if (!(await G.confirmar('Apagar ficha', 'Apagar a ficha de ' + (editando.cliente || 'sem nome') + ' e todas as fotos dela? Logo depois aparece o botão Desfazer, por alguns segundos.', 'Apagar'))) return;
    // guarda a ficha e as fotos na memória para o Desfazer
    const guardada = JSON.parse(JSON.stringify(editando)), fotosGuardadas = await D.Fotos.daVisita(editando.id).catch(() => []);
    await D.Visitas.apagar(editando.id); G.fecharVisita(); fechar();
    G.aviso('Ficha de ' + (guardada.cliente || 'sem nome') + ' apagada.', 9000, { rotulo: 'Desfazer', fn: async () => {
      await D.Visitas.repor(guardada); for (const f of fotosGuardadas) await D.Fotos.repor(f).catch(() => {});
      listar(); G.aviso('Ficha de ' + (guardada.cliente || 'sem nome') + ' de volta.');
    } });
  };

  /* ---------- Fotos ---------- */
  async function fotos() {
    urls.splice(0).forEach(u => URL.revokeObjectURL(u));
    const fs = await D.Fotos.daVisita(editando.id);
    $('edFotos').innerHTML = fs.map(f => { const u = URL.createObjectURL(f.blob); urls.push(u); return `<figure><img src="${u}" alt=""><figcaption><input data-leg="${G.esc(f.id)}" value="${G.esc(f.legenda || '')}" placeholder="Legenda"></figcaption><button type="button" data-tirar="${G.esc(f.id)}" aria-label="Apagar foto">×</button></figure>`; }).join('') || '<p class="nota">Nenhuma foto. A primeira foto vai na capa do relatório.</p>';
  }
  $('edFotos').addEventListener('change', async (ev) => {
    const id = ev.target.dataset.leg; if (!id) return;
    const f = await D.Fotos.pegar(id); f.legenda = ev.target.value; await D.Fotos.salvar(f);
  });
  $('edFotos').addEventListener('click', async (ev) => {
    const id = ev.target.dataset.tirar; if (!id) return;
    if (!(await G.confirmar('Apagar foto', 'Apagar esta foto?', 'Apagar'))) return;
    const guardada = await D.Fotos.pegar(id).catch(() => null), pos = (editando.fotoIds || []).indexOf(id), dono = editando;
    await D.Fotos.apagar(id); editando.fotoIds = (editando.fotoIds || []).filter(x => x !== id); G.salvarVisita(); fotos();
    if (guardada) G.aviso('Foto apagada.', 8000, { rotulo: 'Desfazer', fn: async () => {
      await D.Fotos.repor(guardada);
      const volta = (v) => { v.fotoIds = Array.isArray(v.fotoIds) ? v.fotoIds : []; if (!v.fotoIds.includes(id)) v.fotoIds.splice(pos < 0 ? v.fotoIds.length : Math.min(pos, v.fotoIds.length), 0, id); };
      if (editando === dono) { volta(dono); G.salvarVisita(); fotos(); }
      else { const atual = await D.Visitas.pegar(dono.id); if (atual) { volta(atual); await D.Visitas.salvar(atual); } if (editando && editando.id === dono.id) { volta(editando); fotos(); } }
      G.aviso('Foto de volta.');
    } });
  });
  $('edFotoArq').onchange = async (ev) => {
    const arqs = [...ev.target.files]; ev.target.value = '';
    for (const a of arqs) {
      try { const b = await D.reduzirFoto(a); await guardarNaVisita(editando, b, ''); } catch (e) { G.aviso(msgFotoErro(e), 9000); }
    }
    fotos();
  };
  function msgFotoErro(e) {
    const t = String((e && (e.name + ' ' + e.message)) || '');
    return /quota|espa|storage/i.test(t) ? 'Não deu para guardar a foto: o celular está sem espaço. Faça a cópia de segurança e apague fotos antigas.' : 'Não deu para guardar a foto (' + ((e && e.message) || 'erro do celular') + ').';
  }
  async function guardarNaVisita(v, blob, legenda) {
    const f = await D.Fotos.salvar({ visitaId: v.id, blob, legenda });
    v.fotoIds = v.fotoIds || []; v.fotoIds.push(f.id);
    if (G.visita.id === v.id) G.salvarVisita(true); else await D.Visitas.salvar(v);
    return f;
  }
  // foto vinda da câmera do app
  async function guardarFoto(blob, legenda) {
    if (!G.visitaReal) {
      const r = await G.dialogo({ titulo: 'Guardar foto', html: '<p>Para guardar a foto no relatório, ela precisa estar numa visita.</p>', botoes: [{ txt: 'Só baixar', v: 'baixar', sec: true }, { txt: 'Criar visita', v: 'criar' }] });
      if (r === 'baixar') { baixar(blob, 'giba-sol-' + Date.now() + '.jpg'); return; }
      if (r !== 'criar') return;
      await criar();
    }
    try { await guardarNaVisita(G.visita, blob, legenda); }
    catch (e) {
      // sem espaço ou outro erro do celular: a foto não se perde, vai para Downloads
      baixar(blob, 'giba-sol-' + Date.now() + '.jpg');
      G.aviso(msgFotoErro(e) + ' A foto foi salva em Downloads.', 9000); return;
    }
    G.aviso('Foto guardada na visita de ' + (G.visita.cliente || 'sem nome') + '.');
  }

  function baixar(blob, nome) {
    const u = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = u; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 20000);
  }
  async function compartilharOuBaixar(blob, nome, titulo) {
    const arq = new File([blob], nome, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [arq] })) {
      try { await navigator.share({ files: [arq], title: titulo }); return 'compartilhado'; } catch (e) { if (e.name === 'AbortError') return 'cancelado'; }
    }
    baixar(blob, nome); return 'baixado';
  }

  /* ---------- Cópia de segurança ---------- */
  $('btnBackup').onclick = async () => {
    try {
      const obj = await D.exportar();
      const blob = new Blob([JSON.stringify(obj)], { type: 'application/json' });
      const p = A.partes(Date.now(), G.est.tz);
      const nome = `giba-sol-copia-${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}.json`;
      const r = await compartilharOuBaixar(blob, nome, 'Cópia do Giba Sol');
      if (r !== 'cancelado') { D.gravar('ultimoBackup', Date.now()); infoBackup(); G.aviso('Cópia pronta: ' + obj.visitas.length + ' cliente(s), ' + obj.fotos.length + ' foto(s)' + (obj.fotosPuladas ? ' (' + obj.fotosPuladas + ' foto(s) estragada(s) ficaram de fora)' : '') + '.'); }
    } catch (e) { G.aviso('Não consegui fazer a cópia: ' + e.message); }
  };
  $('arqRestaurar').onchange = async (ev) => {
    const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
    try {
      const obj = JSON.parse(await f.text());
      if (!(await G.confirmar('Restaurar cópia', 'Trazer ' + (Array.isArray(obj.visitas) ? obj.visitas.filter(v => v && typeof v === 'object' && v.id != null && v.id !== '').length : 0) + ' cliente(s) desta cópia? Quem já estiver no celular fica com a versão mais nova (a da cópia ou a do celular); ninguém é apagado.', 'Restaurar'))) return;
      const r = await D.importar(obj); G.aviso('Restaurado: ' + r.nv + ' cliente(s) e ' + r.nf + ' foto(s).' + (r.nm ? ' ' + r.nm + ' ficaram como estavam, porque a ficha no celular é mais nova.' : '')); listar();
    } catch (e) { G.aviso(e.message || 'Arquivo inválido.'); }
  };
  $('btnCopiaAgora').onclick = () => $('btnBackup').click();
  function infoBackup() {
    const u = D.ler('ultimoBackup', null);
    $('infoBackup').textContent = u ? 'Última cópia: ' + G.data(u) + ' ' + G.hora(u) + '.' : 'Nenhuma cópia feita ainda.';
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });

  contar();
  // ao voltar para o app (por exemplo no dia seguinte), refaz o número de visitas de hoje
  document.addEventListener('visibilitychange', () => { if (!document.hidden) contar(); });
  G.aoMudar(m => {
    if (m === 'visita' || m === 'tela') contar();
    if (G.tela !== 'visitas') return;
    if (m === 'tela') { if (editando && G.visitaReal && G.visita.id === editando.id) { preencher(); fotos(); } else fechar(); infoBackup(); }
    else if (editando) preencher();
  });
  window.Visitas = { fichaAberta: () => !!editando && G.tela === 'visitas', preencher: () => preencher(), editar, criar, guardarFoto, compartilharOuBaixar, baixar, listar };
})();
