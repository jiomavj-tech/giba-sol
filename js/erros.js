/* Giba Sol — guarda os últimos erros do app no celular, para ajudar a achar defeitos.
   Fica só no aparelho (localStorage 'gibasol.erros'); só sai se você copiar e mandar. */
(function () {
  'use strict';
  const CHAVE = 'gibasol.erros';
  function guardar(msg, onde) {
    try {
      const l = JSON.parse(localStorage.getItem(CHAVE) || '[]');
      l.push({ t: new Date().toISOString().slice(0, 19), msg: String(msg).slice(0, 300), onde: String(onde || '').slice(0, 120) });
      localStorage.setItem(CHAVE, JSON.stringify(l.slice(-20)));
    } catch (e) { /* sem espaço: ignora */ }
  }
  window.addEventListener('error', e => guardar(e.message, (e.filename || '').split('/').pop() + ':' + e.lineno + ':' + e.colno));
  window.addEventListener('unhandledrejection', e => guardar(e.reason && (e.reason.message || e.reason), 'promessa'));
  window.Erros = {
    lista: () => { try { return JSON.parse(localStorage.getItem(CHAVE) || '[]'); } catch (e) { return []; } },
    limpar: () => localStorage.removeItem(CHAVE)
  };
})();
