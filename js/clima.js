/* Giba Sol — sol médio do local, mês a mês, da NASA POWER (climatologia).
   Dados: NASA Langley Research Center, POWER Project (domínio público).
   ALLSKY_SFC_SW_DWN = irradiação no chão com nuvens; ALLSKY_SFC_SW_DIFF = parte difusa; T2M = temperatura média do ar a 2 m.
   Unidade: kWh/m² por dia (comunidade RE). Guarda no aparelho para usar sem internet. */
(function () {
  'use strict';
  const MESES = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const DIAS = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const PREFIXO = 'gibasol.sol.';

  // A NASA trabalha em quadrados de meio grau; guardamos com essa precisão
  const chave = (lat, lon) => PREFIXO + (Math.round(lat * 2) / 2).toFixed(1) + ',' + (Math.round(lon * 2) / 2).toFixed(1);

  function doAparelho(lat, lon) {
    try { const x = JSON.parse(localStorage.getItem(chave(lat, lon)) || 'null'); return valido(x) ? x : null; } catch (e) { return null; }
  }

  function valido(x) {
    return x && Array.isArray(x.ghi) && x.ghi.length === 12 && x.ghi.every(n => typeof n === 'number' && n > 0 && n < 12);
  }

  function lerResposta(j) {
    const par = j && j.properties && j.properties.parameter;
    if (!par || !par.ALLSKY_SFC_SW_DWN) throw new Error('resposta sem dados de sol');
    const g = par.ALLSKY_SFC_SW_DWN, d = par.ALLSKY_SFC_SW_DIFF || {}, tt = par.T2M || {};
    const ghi = MESES.map(m => Number(g[m]));
    const dif = MESES.map(m => { const n = Number(d[m]); return isFinite(n) && n >= 0 && n < 12 ? n : null; });
    const t2m = MESES.map(m => { const n = Number(tt[m]); return isFinite(n) && n > -60 && n < 60 ? n : null; });
    const x = { ghi, dif: dif.every(n => n != null) ? dif : null, t2m: t2m.every(n => n != null) ? t2m : null, ano: Number(g.ANN) > 0 ? Number(g.ANN) : null };
    if (!valido(x)) throw new Error('dados de sol fora do esperado');
    return x;
  }

  async function buscar(lat, lon, forcar) {
    const guardado = doAparelho(lat, lon);
    if (!forcar && guardado && guardado.t2m) return guardado; // os guardados antes da 1.8 não têm temperatura: busca de novo
    const url = 'https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=ALLSKY_SFC_SW_DWN,ALLSKY_SFC_SW_DIFF,T2M&community=RE'
      + '&longitude=' + lon.toFixed(4) + '&latitude=' + lat.toFixed(4) + '&format=JSON';
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 25000);
    try {
      const r = await fetch(url, { signal: ctl.signal });
      if (!r.ok) throw new Error('NASA respondeu ' + r.status);
      const x = lerResposta(await r.json());
      x.fonte = 'NASA POWER'; x.data = new Date().toISOString().slice(0, 10);
      x.lat = Math.round(lat * 2) / 2; x.lon = Math.round(lon * 2) / 2;
      try { localStorage.setItem(chave(lat, lon), JSON.stringify(x)); } catch (e) { /* sem espaço: segue sem guardar */ }
      return x;
    } catch (e) {
      if (guardado && !forcar) return guardado; // sem internet: usa o que já estava no aparelho
      throw e;
    } finally { clearTimeout(t); }
  }

  window.Clima = { buscar, doAparelho, lerResposta, valido, DIAS };
})();
