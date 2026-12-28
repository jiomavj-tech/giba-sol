/* Giba Sol – geração real depois de instalado, comparada com a prevista mês a mês.
   O cliente (ou o app do inversor) informa quanto gerou em cada mês; o app compara com a previsão
   da proposta e aponta quando vale oferecer limpeza das placas ou uma revisão. */
(function () {
  'use strict';
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

  // últimos 12 meses terminando no mês de 'hoje' (lista de 'AAAA-MM')
  function ultimosMeses(hoje) {
    const d = hoje || new Date(), l = [];
    for (let i = 11; i >= 0; i--) { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); l.push(x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0')); }
    return l;
  }
  // compara: real {'AAAA-MM': kWh}, previsto [12 valores jan..dez]
  function comparar(real, previsto) {
    const meses = Object.keys(real || {}).filter(k => /^\d{4}-\d{2}$/.test(k) && real[k] > 0).sort();
    if (!meses.length || !Array.isArray(previsto) || previsto.length !== 12) return null;
    let somaR = 0, somaP = 0; const det = [];
    for (const k of meses) { const m = +k.slice(5) - 1, p = previsto[m]; somaR += real[k]; somaP += p; det.push({ mes: k, real: real[k], previsto: p, pct: p > 0 ? real[k] / p * 100 : null }); }
    const pct = somaP > 0 ? somaR / somaP * 100 : null;
    const situacao = pct == null ? null : pct >= 95 ? 'bom' : pct >= 85 ? 'atencao' : 'baixo';
    return { meses: det, somaReal: somaR, somaPrevisto: somaP, pct, situacao };
  }

  // meses desde a última limpeza das placas ('AAAA-MM-DD'); null se não anotada
  function mesesDesde(iso, hoje) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
    const d = new Date(iso + 'T12:00:00'), h = hoje || new Date();
    if (isNaN(d)) return null;
    return Math.max(0, (h - d) / (30.44 * 864e5));
  }
  const LIMPEZA_MESES = 6;
  // data da próxima limpeza: 6 meses depois da última ('AAAA-MM-DD'), no último dia do mês se ele não tiver o dia
  function proximaLimpeza(iso) {
    const [a, m, d] = iso.split('-').map(Number), alvo = new Date(a, m - 1 + LIMPEZA_MESES, 1);
    const ult = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
    return alvo.getFullYear() + '-' + String(alvo.getMonth() + 1).padStart(2, '0') + '-' + String(Math.min(d, ult)).padStart(2, '0');
  }
  // dia do lembrete: a próxima limpeza, ou amanhã se ela já passou
  function diaLembrete(iso, hoje) {
    const p = proximaLimpeza(iso), h = hoje || new Date(), am = new Date(h.getFullYear(), h.getMonth(), h.getDate() + 1);
    const amIso = am.getFullYear() + '-' + String(am.getMonth() + 1).padStart(2, '0') + '-' + String(am.getDate()).padStart(2, '0');
    return p < amIso ? amIso : p;
  }
  // lembrete .ics (dia inteiro) que o celular abre na agenda
  function icsLimpeza(v, cfg) {
    const base = v.ultimaLimpeza || v.instaladoEm, dia = diaLembrete(base).replace(/-/g, ''), d2 = new Date(+dia.slice(0, 4), +dia.slice(4, 6) - 1, +dia.slice(6) + 1);
    const fim = d2.getFullYear() + String(d2.getMonth() + 1).padStart(2, '0') + String(d2.getDate()).padStart(2, '0');
    const esc = (t) => String(t || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
    const desc = ['Oferecer a limpeza das placas (' + (v.ultimaLimpeza ? 'última em ' : 'instalado em ') + base.split('-').reverse().join('/') + ').', v.telefone ? 'Telefone: ' + v.telefone : '', v.endereco ? 'Endereço: ' + v.endereco : ''].filter(Boolean).join('\n');
    const agora = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//' + esc(cfg.empresa) + '//Giba Sol//PT', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
      'UID:limpeza-' + (v.id || 'x') + '-' + dia + '@giba-sol', 'DTSTAMP:' + agora, 'DTSTART;VALUE=DATE:' + dia, 'DTEND;VALUE=DATE:' + fim,
      'SUMMARY:' + esc('Limpeza das placas: ' + (v.cliente || 'cliente')), 'DESCRIPTION:' + esc(desc), v.endereco ? 'LOCATION:' + esc(v.endereco) : null,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc('Oferecer limpeza das placas'), 'TRIGGER:PT9H', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n') + '\r\n';
  }
  // visita marcada (dia inteiro, aviso às 7h do dia)
  function icsVisita(v, cfg) {
    const dia = String(v.dataVisita || '').replace(/-/g, ''); if (!/^\d{8}$/.test(dia)) return '';
    const d2 = new Date(+dia.slice(0, 4), +dia.slice(4, 6) - 1, +dia.slice(6) + 1);
    const fim = d2.getFullYear() + String(d2.getMonth() + 1).padStart(2, '0') + String(d2.getDate()).padStart(2, '0');
    const esc = (t) => String(t || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
    const desc = ['Visita técnica de energia solar.', v.telefone ? 'Telefone: ' + v.telefone : '', v.lat != null && v.lon != null ? 'Mapa: https://www.google.com/maps?q=' + v.lat + ',' + v.lon : ''].filter(Boolean).join('\n');
    const agora = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//' + esc(cfg && cfg.empresa) + '//Giba Sol//PT', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
      'UID:visita-' + (v.id || 'x') + '-' + dia + '@giba-sol', 'DTSTAMP:' + agora, 'DTSTART;VALUE=DATE:' + dia, 'DTEND;VALUE=DATE:' + fim,
      'SUMMARY:' + esc('Visita solar: ' + (v.cliente || 'cliente')), 'DESCRIPTION:' + esc(desc), v.endereco ? 'LOCATION:' + esc(v.endereco) : null,
      v.lat != null && v.lon != null ? 'GEO:' + v.lat + ';' + v.lon : null,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc('Visita: ' + (v.cliente || 'cliente')), 'TRIGGER:PT7H', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n') + '\r\n';
  }
  // retorno da proposta: 3 dias depois de mandar (ou amanhã, se já passou); lembra até quando a proposta vale
  function diaRetorno(em, hoje) {
    const h = hoje || new Date(), base = new Date(em); base.setHours(12, 0, 0, 0); base.setDate(base.getDate() + 3);
    const am = new Date(h); am.setHours(12, 0, 0, 0); am.setDate(am.getDate() + 1);
    const d = base < am ? am : base;
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function icsRetorno(v, cfg, hoje) {
    const u = (v.propostas || []).slice(-1)[0]; if (!u || !u.em) return '';
    const iso = diaRetorno(u.em, hoje), dia = iso.replace(/-/g, ''), d2 = new Date(+dia.slice(0, 4), +dia.slice(4, 6) - 1, +dia.slice(6) + 1);
    const fim = d2.getFullYear() + String(d2.getMonth() + 1).padStart(2, '0') + String(d2.getDate()).padStart(2, '0');
    const vale = new Date(u.em + ((cfg && cfg.validadeDias) || 15) * 864e5);
    const esc = (t) => String(t || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
    const desc = ['Retorno da proposta de energia solar' + (v.propostaNum ? ' ' + v.propostaNum : '') + '.', 'A proposta vale até ' + String(vale.getDate()).padStart(2, '0') + '/' + String(vale.getMonth() + 1).padStart(2, '0') + '/' + vale.getFullYear() + '.', v.telefone ? 'Telefone: ' + v.telefone : ''].filter(Boolean).join('\n');
    const agora = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//' + esc(cfg && cfg.empresa) + '//Giba Sol//PT', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
      'UID:retorno-' + (v.id || 'x') + '-' + dia + '@giba-sol', 'DTSTAMP:' + agora, 'DTSTART;VALUE=DATE:' + dia, 'DTEND;VALUE=DATE:' + fim,
      'SUMMARY:' + esc('Retorno da proposta: ' + (v.cliente || 'cliente')), 'DESCRIPTION:' + esc(desc), v.endereco ? 'LOCATION:' + esc(v.endereco) : null,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc('Retorno: ' + (v.cliente || 'cliente')), 'TRIGGER:PT9H', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n') + '\r\n';
  } // intervalo usual de limpeza perto do mar (maresia)
  // sem limpeza anotada, conta da instalação
  const limpezaVencida = (v, hoje) => { const m = mesesDesde(v && (v.ultimaLimpeza || v.instaladoEm), hoje); return m != null && m >= LIMPEZA_MESES; };

  function iniciar() {
    const G = window.G, $ = (id) => document.getElementById(id);
    if (!G || !$('edGeracao')) return;
    const atual = () => (G.visitaReal && window.Visitas && window.Visitas.fichaAberta() ? G.visita : null);
    const nomeMes = (k) => MESES[+k.slice(5) - 1] + '/' + k.slice(2, 4);
    let ultimoHtml = '';
    function mostrar() {
      const v = atual(); if (!v) return;
      let prev = null; try { prev = window.Proposta.previstoMes(v); } catch (e) { prev = null; }
      const real = v.geracaoReal || {}, lista = ultimosMeses();
      const c = prev ? comparar(real, prev) : null, n = (x, k) => G.num(x, k);
      const campos = '<div class="grade-meses">' + lista.map(k => '<label>' + nomeMes(k) + '<input type="number" inputmode="decimal" step="1" class="ger-real" data-m="' + k + '" value="' + (real[k] > 0 ? real[k] : '') + '"' + (prev ? ' placeholder="' + n(prev[+k.slice(5) - 1], 0) + '"' : '') + '></label>').join('') + '</div>';
      let txt = '';
      if (!prev) txt = '<p class="nota">Preencha o consumo ou as placas para ter a geração prevista.</p>';
      else if (!c) txt = '<p class="nota">Digite os kWh gerados em cada mês (no app do inversor). O número claro em cada campo é o previsto para o mês.</p>';
      else {
        const msg = (c.situacao === 'bom' ? 'Gerando como previsto.' : c.situacao === 'atencao' ? 'Um pouco abaixo do previsto: vale conferir sujeira nas placas e sombra nova.' : 'Bem abaixo do previsto: ofereça a limpeza das placas e confira strings, sombra e o inversor.') + (c.meses.length < 3 && c.situacao !== 'bom' ? ' Com menos de 3 meses, um mês nublado pesa muito: confirme com mais meses.' : '');
        txt = '<p class="' + (c.situacao === 'baixo' ? 'aviso' : c.situacao === 'atencao' ? 'aviso-leve' : 'grande') + '">' + n(c.pct, 0) + '% do previsto em ' + c.meses.length + (c.meses.length === 1 ? ' mês' : ' meses') + '</p><p>' + n(c.somaReal, 0) + ' kWh gerados contra ' + n(c.somaPrevisto, 0) + ' kWh previstos. ' + msg + '</p><div class="botoes"><button type="button" class="btn sec" id="gerMsg">' + (c.situacao === 'bom' ? 'Copiar mensagem de acompanhamento para o cliente' : 'Copiar mensagem oferecendo a limpeza') + '</button></div>';
      }
      const base = v.ultimaLimpeza || v.instaladoEm, ml = mesesDesde(base), semLimpeza = !v.ultimaLimpeza;
      const inst = '<label class="ger-limp">Instalado em<input type="date" id="gerInstalado" value="' + G.esc(v.instaladoEm || '') + '"></label>';
      const limp = inst + '<label class="ger-limp">Última limpeza das placas<input type="date" id="gerLimpeza" value="' + G.esc(v.ultimaLimpeza || '') + '"></label>' +
        (ml == null ? '' : '<p class="' + (ml >= LIMPEZA_MESES ? 'aviso-leve' : 'nota') + '">' + (semLimpeza ? (ml < 1 ? 'Instalado há menos de um mês, sem limpeza anotada.' : 'Instalado há ' + Math.floor(ml) + (Math.floor(ml) === 1 ? ' mês' : ' meses') + ', sem limpeza anotada.') : ml < 1 ? 'Limpas há menos de um mês.' : 'Limpas há ' + Math.floor(ml) + (Math.floor(ml) === 1 ? ' mês' : ' meses') + '.') + (ml >= LIMPEZA_MESES ? (semLimpeza ? ' Já dá para oferecer a primeira limpeza.' : ' Já dá para oferecer uma nova limpeza.') : '') + '</p>');
      if (!c && ml != null && ml >= LIMPEZA_MESES) txt += '<div class="botoes"><button type="button" class="btn sec" id="gerMsg">Copiar mensagem para o cliente</button></div>';
      const limpAgenda = ml != null ? '<div class="botoes"><button type="button" class="btn sec" id="gerAgenda">Pôr a próxima limpeza na agenda (' + G.esc(diaLembrete(base).split('-').reverse().join('/')) + ')</button></div>' : '';
      const TIPOS = { limpeza: 'Limpeza das placas', revisao: 'Revisão', manutencao: 'Manutenção', outro: 'Outro serviço' };
      const sv = (v.servicos || []).slice().sort((a, b) => String(b.data).localeCompare(String(a.data)));
      const servicos = '<h4 class="ger-sub">Serviços feitos depois da instalação</h4>' +
        (sv.length ? '<ul class="ger-serv">' + sv.map(x => '<li><span><b>' + G.esc(String(x.data || '').split('-').reverse().join('/')) + '</b> · ' + G.esc(TIPOS[x.tipo] || x.tipo || '') + (x.valor > 0 ? ' · ' + G.esc(x.valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })) : '') + (x.obs ? '<small>' + G.esc(x.obs) + '</small>' : '') + '</span><span class="ger-serv-acoes"><button type="button" class="link" data-pdf-serv="' + G.esc(x.id) + '">Relatório</button><button type="button" class="link" data-tirar-serv="' + G.esc(x.id) + '" aria-label="Tirar este serviço">Tirar</button></span></li>').join('') + '</ul>' : '<p class="nota">Nenhum serviço anotado ainda.</p>') +
        '<div class="ger-novo"><label>Data (vazio = hoje)<input type="date" id="svData"></label><label>Serviço<select id="svTipo">' + Object.keys(TIPOS).map(k => '<option value="' + k + '">' + TIPOS[k] + '</option>').join('') + '</select></label>' +
        '<label>Valor cobrado (R$)<input type="number" inputmode="decimal" step="0.01" id="svValor" placeholder="Opcional"></label><label class="larga">Observação<input id="svObs" placeholder="Opcional"></label>' +
        '<button type="button" class="btn sec" id="svAnotar">Anotar serviço</button></div>' +
        '<p class="nota">Tire as fotos do antes e do depois no bloco Fotos da ficha no mesmo dia: elas entram no relatório do serviço (e servem para o Instagram).</p>';
      const html = limp + limpAgenda + campos + txt + servicos;
      if (html === ultimoHtml) return;
      const ae = document.activeElement, foco = ae && ae.classList && ae.classList.contains('ger-real') ? ae.dataset.m : null;
      const guardado = ['svData', 'svTipo', 'svValor', 'svObs'].map(id => [id, $(id) ? $(id).value : null]); // o que já foi digitado no serviço novo
      ultimoHtml = html; $('edGeracao').innerHTML = html;
      guardado.forEach(([id, val]) => { if (val && $(id) && !(id === 'svTipo' && val === 'limpeza')) $(id).value = val; });
      if (foco) { const f = $('edGeracao').querySelector('.ger-real[data-m="' + foco + '"]'); if (f) f.focus(); }
    }
    $('edGeracao').addEventListener('click', async (ev) => {
      if (ev.target && ev.target.id === 'svAnotar') {
        const v = atual(); if (!v) return;
        const hoje = new Date(), hIso = hoje.getFullYear() + '-' + String(hoje.getMonth() + 1).padStart(2, '0') + '-' + String(hoje.getDate()).padStart(2, '0');
        const data = /^\d{4}-\d{2}-\d{2}$/.test($('svData').value) ? $('svData').value : hIso;
        const valor = G.lerNum($('svValor').value), tipo = $('svTipo').value || 'outro', obs = $('svObs').value.trim().slice(0, 200);
        v.servicos = (v.servicos || []).concat([{ id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), data, tipo, valor: valor > 0 ? valor : null, obs }]);
        if (tipo === 'limpeza' && (!v.ultimaLimpeza || data > v.ultimaLimpeza)) v.ultimaLimpeza = data;
        ['svData', 'svValor', 'svObs'].forEach(id => { if ($(id)) $(id).value = ''; }); if ($('svTipo')) $('svTipo').value = 'limpeza';
        await G.salvarVisita(true); mostrar(); G.aviso('Serviço anotado.'); return;
      }
      if (ev.target && ev.target.dataset && ev.target.dataset.pdfServ) {
        const v = atual(); if (!v || !window.Entrega) return;
        const sv = (v.servicos || []).find(x => x.id === ev.target.dataset.pdfServ); if (!sv) return;
        const b = ev.target; b.disabled = true; b.textContent = 'Gerando…';
        try {
          const pdf = await window.Entrega.gerar(v, sv);
          const nome = 'Relatorio-servico-' + (v.cliente || 'cliente').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + sv.data + '.pdf';
          const r = await window.Visitas.compartilharOuBaixar(pdf.output('blob'), nome, 'Relatório de serviço');
          if (r === 'baixado') G.aviso('Relatório salvo em Downloads: ' + nome);
        } catch (e) { console.error(e); G.aviso('Não consegui gerar o relatório: ' + e.message); }
        b.disabled = false; b.textContent = 'Relatório'; return;
      }
      if (ev.target && ev.target.dataset && ev.target.dataset.tirarServ) {
        const v = atual(); if (!v) return;
        if (!(await G.confirmar('Tirar serviço', 'Tirar este serviço da lista?', 'Tirar'))) return;
        const tirado = (v.servicos || []).find(x => x.id === ev.target.dataset.tirarServ);
        v.servicos = (v.servicos || []).filter(x => x.id !== ev.target.dataset.tirarServ);
        if (tirado && tirado.tipo === 'limpeza' && v.ultimaLimpeza === tirado.data) {
          const outra = v.servicos.filter(x => x.tipo === 'limpeza').map(x => x.data).sort().pop();
          if (outra) v.ultimaLimpeza = outra; else delete v.ultimaLimpeza;
        }
        await G.salvarVisita(true); mostrar(); return;
      }
      if (ev.target && ev.target.id === 'gerAgenda') {
        const v = atual(); if (!v || !(v.ultimaLimpeza || v.instaladoEm)) return;
        const nome = 'limpeza-' + (v.cliente || 'cliente').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.ics';
        const r = await window.Visitas.compartilharOuBaixar(new Blob([icsLimpeza(v, window.Orcamento.dadosProposta())], { type: 'text/calendar' }), nome, 'Lembrete de limpeza');
        if (r === 'baixado') G.aviso('Lembrete salvo em Downloads. Abra o arquivo para pôr na agenda.');
        return;
      }
      if (!ev.target || ev.target.id !== 'gerMsg') return;
      const v = atual(); if (!v) return;
      let prev = null; try { prev = window.Proposta.previstoMes(v); } catch (e) { prev = null; }
      const c = prev ? comparar(v.geracaoReal || {}, prev) : null;
      const cfg = window.Orcamento.dadosProposta(), ml = mesesDesde(v.ultimaLimpeza || v.instaladoEm);
      if (!c || (c.situacao === 'bom' && ml != null && ml >= LIMPEZA_MESES)) {
        if (ml == null || ml < LIMPEZA_MESES) return;
        const t = (v.ultimaLimpeza ? 'Olá! Já faz ' + Math.floor(ml) + ' meses da última limpeza das placas do seu sistema de energia solar.' : 'Olá! Já faz ' + Math.floor(ml) + ' meses que o seu sistema de energia solar foi instalado, e as placas ainda não foram limpas.') + ' Com o tempo, poeira, maresia e fezes de pássaros vão tirando geração todo dia. A ' + cfg.empresa + ' faz a limpeza das placas. Quer que eu agende uma visita?\n' + cfg.empresa + ' · ' + cfg.telefone;
        try { await navigator.clipboard.writeText(t); G.aviso('Mensagem copiada. Cole no WhatsApp do cliente.'); }
        catch (e) { await G.dialogo({ titulo: 'Mensagem para o cliente', html: '<textarea rows="8" readonly style="width:100%">' + G.esc(t) + '</textarea>', botoes: [{ txt: 'Fechar', v: true }] }); }
        return;
      }
      const n = (x, k) => G.num(x, k), periodo = c.meses.length === 1 ? 'no último mês' : 'nos últimos ' + c.meses.length + ' meses';
      const txt = c.situacao === 'bom'
        ? 'Olá! Conferi a geração do seu sistema de energia solar: ' + periodo + ' ele gerou ' + n(c.somaReal, 0) + ' kWh, ' + n(c.pct, 0) + '% do previsto. Está tudo funcionando como esperado. Qualquer dúvida, é só chamar.\n' + cfg.empresa + ' · ' + cfg.telefone
        : 'Olá! Conferi a geração do seu sistema de energia solar: ' + periodo + ' ele gerou ' + n(c.somaReal, 0) + ' kWh, ' + n(c.pct, 0) + '% do previsto. Além de meses mais nublados, uma causa comum é sujeira nas placas (poeira, maresia, folhas e fezes de pássaros), que tira geração todo dia. A ' + cfg.empresa + ' faz a limpeza e uma revisão rápida do sistema. Posso agendar uma visita?\n' + cfg.empresa + ' · ' + cfg.telefone;
      try { await navigator.clipboard.writeText(txt); G.aviso('Mensagem copiada. Cole no WhatsApp do cliente.'); }
      catch (e) { await G.dialogo({ titulo: 'Mensagem para o cliente', html: '<textarea rows="8" readonly style="width:100%">' + G.esc(txt) + '</textarea>', botoes: [{ txt: 'Fechar', v: true }] }); }
    });
    $('edGeracao').addEventListener('change', (ev) => {
      if (ev.target && ev.target.id === 'gerInstalado') {
        const v = atual(); if (!v) return;
        const val = ev.target.value; if (val && /^\d{4}-\d{2}-\d{2}$/.test(val)) v.instaladoEm = val; else delete v.instaladoEm;
        G.salvarVisita(); mostrar(); return;
      }
      if (ev.target && ev.target.id === 'gerLimpeza') {
        const v = atual(); if (!v) return;
        const val = ev.target.value; if (val && /^\d{4}-\d{2}-\d{2}$/.test(val)) v.ultimaLimpeza = val; else delete v.ultimaLimpeza;
        G.salvarVisita(); mostrar(); return;
      }
      const i = ev.target; if (!i.classList || !i.classList.contains('ger-real')) return;
      const v = atual(); if (!v) return;
      const g = Object.assign({}, v.geracaoReal || {}), x = G.lerNum(i.value);
      if (x > 0) g[i.dataset.m] = x; else delete g[i.dataset.m];
      v.geracaoReal = g; G.salvarVisita(); mostrar();
    });
    window.Desempenho.mostrar = mostrar;
  }

  window.Desempenho = { comparar, ultimosMeses, mesesDesde, limpezaVencida, LIMPEZA_MESES, proximaLimpeza, diaLembrete, icsLimpeza, icsVisita, diaRetorno, icsRetorno, mostrar: () => {} };
  if (typeof document !== 'undefined') iniciar();
})();
