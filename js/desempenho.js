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

  function iniciar() {
    const G = window.G, $ = (id) => document.getElementById(id);
    if (!G || !$('edGeracao')) return;
    const atual = () => (G.visitaReal && window.Visitas && window.Visitas.fichaAberta() ? G.visita : null);
    const nomeMes = (k) => MESES[+k.slice(5) - 1] + '/' + k.slice(2, 4);
    let ultimoHtml = '';
    function mostrar() {
      const v = atual(); if (!v) return;
      let prev = null; try { const R = window.Proposta.numeros(v); prev = R.n ? R.geracaoMes : null; } catch (e) { prev = null; }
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
      const html = campos + txt;
      if (html === ultimoHtml) return;
      const ae = document.activeElement, foco = ae && ae.classList && ae.classList.contains('ger-real') ? ae.dataset.m : null;
      ultimoHtml = html; $('edGeracao').innerHTML = html;
      if (foco) { const f = $('edGeracao').querySelector('.ger-real[data-m="' + foco + '"]'); if (f) f.focus(); }
    }
    $('edGeracao').addEventListener('click', async (ev) => {
      if (!ev.target || ev.target.id !== 'gerMsg') return;
      const v = atual(); if (!v) return;
      let prev = null; try { prev = window.Proposta.numeros(v).geracaoMes; } catch (e) { prev = null; }
      const c = prev ? comparar(v.geracaoReal || {}, prev) : null; if (!c) return;
      const cfg = window.Orcamento.dadosProposta(), n = (x, k) => G.num(x, k), periodo = c.meses.length === 1 ? 'no último mês' : 'nos últimos ' + c.meses.length + ' meses';
      const txt = c.situacao === 'bom'
        ? 'Olá! Conferi a geração do seu sistema de energia solar: ' + periodo + ' ele gerou ' + n(c.somaReal, 0) + ' kWh, ' + n(c.pct, 0) + '% do previsto. Está tudo funcionando como esperado. Qualquer dúvida, é só chamar.\n' + cfg.empresa + ' · ' + cfg.telefone
        : 'Olá! Conferi a geração do seu sistema de energia solar: ' + periodo + ' ele gerou ' + n(c.somaReal, 0) + ' kWh, ' + n(c.pct, 0) + '% do previsto. Além de meses mais nublados, uma causa comum é sujeira nas placas (poeira, maresia, folhas e fezes de pássaros), que tira geração todo dia. A ' + cfg.empresa + ' faz a limpeza e uma revisão rápida do sistema. Posso agendar uma visita?\n' + cfg.empresa + ' · ' + cfg.telefone;
      try { await navigator.clipboard.writeText(txt); G.aviso('Mensagem copiada. Cole no WhatsApp do cliente.'); }
      catch (e) { await G.dialogo({ titulo: 'Mensagem para o cliente', html: '<textarea rows="8" readonly style="width:100%">' + G.esc(txt) + '</textarea>', botoes: [{ txt: 'Fechar', v: true }] }); }
    });
    $('edGeracao').addEventListener('change', (ev) => {
      const i = ev.target; if (!i.classList || !i.classList.contains('ger-real')) return;
      const v = atual(); if (!v) return;
      const g = Object.assign({}, v.geracaoReal || {}), x = G.lerNum(i.value);
      if (x > 0) g[i.dataset.m] = x; else delete g[i.dataset.m];
      v.geracaoReal = g; G.salvarVisita(); mostrar();
    });
    window.Desempenho.mostrar = mostrar;
  }

  window.Desempenho = { comparar, ultimosMeses, mostrar: () => {} };
  if (typeof document !== 'undefined') iniciar();
})();
