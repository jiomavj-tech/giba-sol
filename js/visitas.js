/* Giba Sol – visitas técnicas: lista, ficha, fotos e cópia de segurança. */
(function () {
  const G = window.G, A = G.A, D = G.D, $ = G.$;
  let lista = [], editando = null;
  const urls = [];

  function hojeISO() { const p = A.partes(Date.now(), G.est.tz); return p.year + '-' + String(p.month).padStart(2, '0') + '-' + String(p.day).padStart(2, '0'); }
  function fmtISO(s) { if (!s) return ''; const [y, m, d] = s.split('-'); return d + '/' + m + '/' + y; }

  async function listar() {
    lista = await D.Visitas.todas();
    const q = ($('buscaVisita').value || '').toLowerCase();
    const f = lista.filter(v => !q || (v.cliente + ' ' + v.endereco).toLowerCase().includes(q));
    $('visitasVazio').hidden = lista.length > 0;
    $('listaVisitas').innerHTML = f.map(v => `<li><button type="button" data-id="${G.esc(v.id)}">
      <b>${G.esc(v.cliente || 'Sem nome')}</b><small>${G.esc(fmtISO(v.dataVisita) || G.data(v.criadaEm))}${v.endereco ? ' · ' + G.esc(v.endereco) : ''}</small>
      <small>${(v.obstaculos || []).length} obstáculo(s) · ${(v.fotoIds || []).length} foto(s)${G.visitaReal && G.visita.id === v.id ? ' · <em>aberta</em>' : ''}</small></button></li>`).join('');
  }
  $('buscaVisita').oninput = listar;
  $('listaVisitas').onclick = (ev) => { const b = ev.target.closest('button[data-id]'); if (b) editar(b.dataset.id); };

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
  $('btnNovaVisita').onclick = async () => { const v = await criar(); editar(v.id); };

  async function editar(id) {
    const v = (G.visitaReal && G.visita.id === id) ? G.visita : await D.Visitas.pegar(id);
    if (!v) return;
    if (!(G.visitaReal && G.visita.id === id)) G.abrirVisita(v);
    editando = v;
    $('visitasLista').hidden = true; $('visitaEditor').hidden = false;
    if (G.tela !== 'visitas') G.irPara('visitas');
    preencher(); fotos();
    window.scrollTo(0, 0);
  }
  function fechar() { editando = null; $('visitasLista').hidden = false; $('visitaEditor').hidden = true; listar(); }
  $('edVoltar').onclick = fechar;

  const campos = { edCliente: 'cliente', edTelefone: 'telefone', edEndereco: 'endereco', edData: 'dataVisita', edObs: 'observacoes' };
  const camposTel = { edTipo: 'tipo', edIncl: 'incl', edAz: 'az', edArea: 'area', edAltura: 'altura' };
  const camposNum = { edKwp: 'kwp', edConsumo: 'consumo' };
  function preencher() {
    const v = editando; if (!v) return;
    for (const [i, k] of Object.entries(campos)) if (document.activeElement !== $(i)) $(i).value = v[k] || '';
    for (const [i, k] of Object.entries(camposTel)) if (document.activeElement !== $(i)) $(i).value = v.telhado[k] == null ? '' : v.telhado[k];
    for (const [i, k] of Object.entries(camposNum)) if (document.activeElement !== $(i)) $(i).value = v[k] == null ? '' : v[k];
    $('edCoord').textContent = v.lat != null ? 'Coordenadas da visita: ' + G.num(v.lat, 5) + ', ' + G.num(v.lon, 5) : 'Sem coordenadas ainda.';
    const t = v.telhado, info = [];
    if (t.az != null) info.push('Voltado para ' + A.pontosCardeais(t.az) + '.');
    if (t.tipo && /Metálico/.test(t.tipo)) info.push('Telha metálica: meça a direção pelo mapa, não pela bússola.');
    $('edTelhadoInfo').textContent = info.join(' ');
    const n = (v.obstaculos || []).length;
    const r = G.ultimaEstimativa;
    $('edResumoSombra').textContent = (n ? n + ' obstáculo(s) marcado(s)' : 'Nenhum obstáculo marcado') + (v.terreno ? ', relevo calculado' : '') + '.' + (r && n ? ' Perda estimada por sombra: ' + G.num(r.perdaAnual, 1) + '% no ano.' : '');
  }
  for (const [i, k] of Object.entries(campos)) $(i).addEventListener('input', () => { if (!editando) return; editando[k] = $(i).value; G.salvarVisita(); if (k === 'cliente') { $('faixaNome').textContent = editando.cliente || 'sem nome'; G.est.nome = editando.cliente || 'Visita'; $('chipNome').textContent = G.est.nome; } });
  for (const [i, k] of Object.entries(camposTel)) $(i).addEventListener('change', () => {
    if (!editando) return; let val = k === 'tipo' ? $(i).value : G.lerNum($(i).value);
    if (k === 'az' && val != null) val = A.mod(val, 360);
    editando.telhado[k] = val; G.salvarVisita(); G.mudou('telhado'); preencher();
  });
  for (const [i, k] of Object.entries(camposNum)) $(i).addEventListener('change', () => { if (!editando) return; editando[k] = G.lerNum($(i).value); G.salvarVisita(); });

  $('edLocalAtual').onclick = () => { editando.lat = G.est.lat; editando.lon = G.est.lon; G.salvarVisita(); preencher(); G.aviso('Local da visita atualizado.'); };
  $('edGPS').onclick = () => G.pegarGPS().then(c => { editando.lat = +c.latitude.toFixed(6); editando.lon = +c.longitude.toFixed(6); G.setLocal(editando.lat, editando.lon, editando.cliente || 'Visita'); G.salvarVisita(); preencher(); }).catch(e => G.aviso(e.message, 5000));
  $('edEndAuto').onclick = async () => {
    if (editando.lat == null) { G.aviso('Primeiro pegue o GPS ou use o local do app.'); return; }
    try { const e = await G.enderecoDe(editando.lat, editando.lon); editando.endereco = e; G.salvarVisita(); preencher(); } catch (e) { G.aviso('Sem internet para achar o endereço agora.'); }
  };
  $('edMedirCam').onclick = () => G.medirTelhado();
  $('edMedirMapa').onclick = () => { G.irPara('mapa'); window.MapaGiba.ferramenta('telhado'); };
  $('edVerSombras').onclick = () => G.irPara('carta');
  $('edApagar').onclick = async () => {
    if (!(await G.confirmar('Apagar visita', 'Apagar a visita de ' + (editando.cliente || 'sem nome') + ' e todas as fotos dela? Não dá para desfazer.', 'Apagar'))) return;
    await D.Visitas.apagar(editando.id); G.fecharVisita(); fechar(); G.aviso('Visita apagada.');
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
    await D.Fotos.apagar(id); editando.fotoIds = (editando.fotoIds || []).filter(x => x !== id); G.salvarVisita(); fotos();
  });
  $('edFotoArq').onchange = async (ev) => {
    const arqs = [...ev.target.files]; ev.target.value = '';
    for (const a of arqs) {
      try { const b = await D.reduzirFoto(a); await guardarNaVisita(editando, b, ''); } catch (e) { G.aviso(e.message); }
    }
    fotos();
  };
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
    await guardarNaVisita(G.visita, blob, legenda);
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
      if (r !== 'cancelado') { D.gravar('ultimoBackup', Date.now()); infoBackup(); G.aviso('Cópia pronta: ' + obj.visitas.length + ' visita(s), ' + obj.fotos.length + ' foto(s).'); }
    } catch (e) { G.aviso('Não consegui fazer a cópia: ' + e.message); }
  };
  $('arqRestaurar').onchange = async (ev) => {
    const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
    try {
      const obj = JSON.parse(await f.text());
      if (!(await G.confirmar('Restaurar cópia', 'Trazer ' + (obj.visitas || []).length + ' visita(s) desta cópia? Visitas com o mesmo nome interno serão substituídas pela versão da cópia.', 'Restaurar'))) return;
      const r = await D.importar(obj); G.aviso('Restaurado: ' + r.nv + ' visita(s) e ' + r.nf + ' foto(s).'); listar();
    } catch (e) { G.aviso(e.message || 'Arquivo inválido.'); }
  };
  function infoBackup() {
    const u = D.ler('ultimoBackup', null);
    $('infoBackup').textContent = u ? 'Última cópia: ' + G.data(u) + ' ' + G.hora(u) + '.' : 'Nenhuma cópia feita ainda.';
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });

  G.aoMudar(m => {
    if (G.tela !== 'visitas') return;
    if (m === 'tela') { if (editando && G.visitaReal && G.visita.id === editando.id) { preencher(); fotos(); } else fechar(); infoBackup(); }
    else if (editando) preencher();
  });
  window.Visitas = { editar, criar, guardarFoto, compartilharOuBaixar, baixar, listar };
})();
