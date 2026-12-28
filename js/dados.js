/* Giba Sol – dados guardados no celular (localStorage + IndexedDB). */
(function () {
  const PREF = 'gibasol.';
  const ler = (k, padrao) => { try { const v = localStorage.getItem(PREF + k); return v == null ? padrao : JSON.parse(v); } catch (e) { return padrao; } };
  const gravar = (k, v) => { try { localStorage.setItem(PREF + k, JSON.stringify(v)); } catch (e) { } };

  let dbP = null;
  function db() {
    if (dbP) return dbP;
    dbP = new Promise((ok, erro) => {
      const r = indexedDB.open('gibasol', 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('visitas')) d.createObjectStore('visitas', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('fotos')) { const s = d.createObjectStore('fotos', { keyPath: 'id' }); s.createIndex('visita', 'visitaId'); }
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => erro(r.error);
    });
    return dbP;
  }
  function tx(loja, modo, fn) {
    return db().then(d => new Promise((ok, erro) => {
      const t = d.transaction(loja, modo), s = t.objectStore(loja);
      let res; const r = fn(s);
      if (r && 'onsuccess' in r) r.onsuccess = () => { res = r.result; };
      t.oncomplete = () => ok(res); t.onerror = () => erro(t.error); t.onabort = () => erro(t.error);
    }));
  }
  const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  const Visitas = {
    todas: () => tx('visitas', 'readonly', s => s.getAll()).then(l => (l || []).sort((a, b) => (b.atualizadaEm || 0) - (a.atualizadaEm || 0))),
    pegar: (i) => tx('visitas', 'readonly', s => s.get(i)),
    salvar: (v) => { v.atualizadaEm = Date.now(); return tx('visitas', 'readwrite', s => s.put(v)).then(() => v); },
    repor: (v) => tx('visitas', 'readwrite', s => s.put(v)),
    apagar: (i) => Fotos.daVisita(i).then(fs => Promise.all(fs.map(f => Fotos.apagar(f.id)))).then(() => tx('visitas', 'readwrite', s => s.delete(i))),
    nova: (base) => Object.assign({
      id: id(), criadaEm: Date.now(), atualizadaEm: Date.now(), cliente: '', telefone: '', endereco: '',
      lat: null, lon: null, dataVisita: '', tecnico: 'Giba Soluções',
      telhado: { tipo: '', incl: null, az: null, area: null, altura: null },
      obstaculos: [], terreno: null, usarTerreno: true, kwp: null, consumo: null, observacoes: '', fotoIds: [],
      ligacao: 'bi', placa: { w: 610, comp: 2.38, larg: 1.13 }, hsp: 4.3
    }, base || {})
  };
  const Fotos = {
    salvar: (f) => { f.id = f.id || id(); f.criadaEm = f.criadaEm || Date.now(); return tx('fotos', 'readwrite', s => s.put(f)).then(() => f); },
    pegar: (i) => tx('fotos', 'readonly', s => s.get(i)),
    repor: (f) => tx('fotos', 'readwrite', s => s.put(f)),
    apagar: (i) => tx('fotos', 'readwrite', s => s.delete(i)),
    daVisita: (vid) => tx('fotos', 'readonly', s => s.index('visita').getAll(vid)).then(l => (l || []).sort((a, b) => a.criadaEm - b.criadaEm)),
    todas: () => tx('fotos', 'readonly', s => s.getAll())
  };

  // Reduz a foto para no máximo 1600 px e JPEG 0,82
  function reduzirFoto(arquivo, max) {
    max = max || 1600;
    return new Promise((ok, erro) => {
      const url = URL.createObjectURL(arquivo), img = new Image();
      img.onload = () => {
        const esc = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * esc); c.height = Math.round(img.naturalHeight * esc);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(b => b ? ok(b) : erro(new Error('foto')), 'image/jpeg', 0.82);
      };
      img.onerror = () => { URL.revokeObjectURL(url); erro(new Error('Não consegui abrir a foto')); };
      img.src = url;
    });
  }
  const blobParaDataURL = (b) => new Promise((ok, erro) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = erro; r.readAsDataURL(b); });
  const dataURLParaBlob = (d) => fetch(d).then(r => r.blob());

  // Cópia de segurança completa (visitas + fotos + locais)
  async function exportar() {
    const visitas = await Visitas.todas();
    const fotos = await Fotos.todas();
    const fotosOut = [];
    let puladas = 0;
    for (const f of fotos) {
      // uma foto estragada não pode impedir a cópia das outras e dos clientes
      if (!(f.blob instanceof Blob)) { puladas++; continue; }
      try { fotosOut.push({ id: f.id, visitaId: f.visitaId, legenda: f.legenda || '', criadaEm: f.criadaEm, dados: await blobParaDataURL(f.blob) }); }
      catch (e) { puladas++; }
    }
    return { app: 'giba-sol', formato: 1, criadoEm: new Date().toISOString(), visitas, fotos: fotosOut, fotosPuladas: puladas, locais: ler('locais', []), precos: ler('precos', null), proposta: ler('proposta', null), modelos: ler('modelos', null), propostaSeq: ler('propostaSeq', null) };
  }
  async function importar(obj) {
    if (!obj || obj.app !== 'giba-sol') throw new Error('Este arquivo não é uma cópia do Giba Sol.');
    let nv = 0, nf = 0, nm = 0;
    const mantidas = new Set(); // fichas em que o celular é mais novo: as fotos delas também ficam como estão
    // ficha estragada na cópia (sem id ou que não é ficha) fica de fora; as outras entram
    for (const v of Array.isArray(obj.visitas) ? obj.visitas : []) {
      if (!v || typeof v !== 'object' || (typeof v.id !== 'string' && typeof v.id !== 'number') || v.id === '') continue;
      try {
        // uma cópia antiga não pode apagar o que foi feito depois no celular: fica a versão mais nova
        const atual = await tx('visitas', 'readonly', s => s.get(v.id));
        if (atual && (atual.atualizadaEm || 0) > (v.atualizadaEm || 0)) { nm++; mantidas.add(v.id); continue; }
        await tx('visitas', 'readwrite', s => s.put(v)); nv++;
      } catch (e) { /* segue com as outras */ }
    }
    for (const f of Array.isArray(obj.fotos) ? obj.fotos : []) {
      if (!f || (typeof f.id !== 'string' && typeof f.id !== 'number') || typeof f.dados !== 'string') continue;
      if (mantidas.has(f.visitaId)) continue;
      try { const blob = await dataURLParaBlob(f.dados); await tx('fotos', 'readwrite', s => s.put({ id: f.id, visitaId: f.visitaId, legenda: f.legenda, criadaEm: f.criadaEm, blob })); nf++; }
      catch (e) { /* foto estragada na cópia: segue com as outras */ }
    }
    const locais = ler('locais', []);
    for (const l of Array.isArray(obj.locais) ? obj.locais : []) if (l && !locais.some(x => x.nome === l.nome && x.lat === l.lat && x.lon === l.lon)) locais.push(l);
    gravar('locais', locais);
    if (obj.precos && typeof obj.precos === 'object') gravar('precos', obj.precos);
    if (obj.proposta && typeof obj.proposta === 'object') gravar('proposta', obj.proposta);
    // placas e inversores salvos: junta pelo nome (o da cópia vale quando o nome é igual)
    if (obj.modelos && typeof obj.modelos === 'object') {
      const m = ler('modelos', { placas: [], inversores: [] }) || { placas: [], inversores: [] };
      for (const k of ['placas', 'inversores']) for (const x of Array.isArray(obj.modelos[k]) ? obj.modelos[k] : []) {
        if (!x || typeof x.nome !== 'string' || !x.nome) continue;
        m[k] = (m[k] || []).filter(y => y.nome !== x.nome); m[k].push(x);
      }
      gravar('modelos', m);
    }
    if (obj.propostaSeq) { const a = ler('propostaSeq', null); if (!a || a.ano < obj.propostaSeq.ano || (a.ano === obj.propostaSeq.ano && a.n < obj.propostaSeq.n)) gravar('propostaSeq', obj.propostaSeq); }
    return { nv, nf, nm };
  }

  window.Dados = { ler, gravar, Visitas, Fotos, reduzirFoto, blobParaDataURL, exportar, importar, novoId: id };
})();
