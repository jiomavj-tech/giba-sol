/* Giba Sol – cálculos do sol (algoritmo do NOAA, domínio público) e fuso horário.
   Ângulos em graus. Azimute medido a partir do Norte, no sentido horário (N=0, L=90, S=180, O=270). */
(function () {
  const RAD = Math.PI / 180, DEG = 180 / Math.PI;
  const sin = x => Math.sin(x * RAD), cos = x => Math.cos(x * RAD), tan = x => Math.tan(x * RAD);
  const asin = x => Math.asin(Math.max(-1, Math.min(1, x))) * DEG;
  const mod = (a, n) => ((a % n) + n) % n;

  // Parâmetros do sol num instante (Date ou ms)
  function solar(t) {
    const ms = +t;
    const jd = ms / 86400000 + 2440587.5;
    const T = (jd - 2451545) / 36525;
    const L0 = mod(280.46646 + T * (36000.76983 + T * 0.0003032), 360);
    const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
    const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
    const C = sin(M) * (1.914602 - T * (0.004817 + 0.000014 * T)) + sin(2 * M) * (0.019993 - 0.000101 * T) + sin(3 * M) * 0.000289;
    const omega = 125.04 - 1934.136 * T;
    const lambda = L0 + C - 0.00569 - 0.00478 * sin(omega); // longitude aparente
    const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
    const eps = eps0 + 0.00256 * cos(omega);
    const decl = asin(sin(eps) * sin(lambda));
    const y = Math.pow(tan(eps / 2), 2);
    const eot = 4 * DEG * (y * Math.sin(2 * L0 * RAD) - 2 * e * Math.sin(M * RAD) + 4 * e * y * Math.sin(M * RAD) * Math.cos(2 * L0 * RAD)
      - 0.5 * y * y * Math.sin(4 * L0 * RAD) - 1.25 * e * e * Math.sin(2 * M * RAD)); // minutos
    return { decl, eot, lambda: mod(lambda, 360) };
  }

  function refracao(el) { // correção de refração atmosférica (NOAA), graus
    if (el > 85) return 0;
    const te = tan(el);
    let r;
    if (el > 5) r = 58.1 / te - 0.07 / Math.pow(te, 3) + 0.000086 / Math.pow(te, 5);
    else if (el > -0.575) r = 1735 + el * (-518.2 + el * (103.4 + el * (-12.79 + el * 0.711)));
    else r = -20.772 / te;
    return r / 3600;
  }

  // Posição do sol: { az, el (com refração), elGeo (sem refração), decl }
  function posicao(t, lat, lon) {
    const ms = +t;
    const s = solar(ms);
    const d = new Date(ms);
    const minUTC = d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60 + d.getUTCMilliseconds() / 60000;
    const tst = mod(minUTC + s.eot + 4 * lon, 1440);
    let H = tst / 4 - 180;
    const cz = sin(lat) * sin(s.decl) + cos(lat) * cos(s.decl) * cos(H);
    const elGeo = asin(cz);
    const az = mod(Math.atan2(sin(H), cos(H) * sin(lat) - tan(s.decl) * cos(lat)) * DEG + 180, 360);
    const el = elGeo + refracao(elGeo);
    return { az, el, elGeo, decl: s.decl, H };
  }

  /* ---------- Fuso horário ---------- */
  const dtfCache = {};
  function dtf(tz) {
    return dtfCache[tz] || (dtfCache[tz] = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric'
    }));
  }
  function partes(t, tz) {
    const o = {};
    for (const p of dtf(tz).formatToParts(new Date(+t))) if (p.type !== 'literal') o[p.type] = +p.value;
    if (o.hour === 24) o.hour = 0;
    return o; // year, month(1-12), day, hour, minute, second
  }
  function offsetMin(t, tz) { // minutos a somar ao UTC para obter a hora local
    const p = partes(t, tz);
    const comoUTC = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    return Math.round((comoUTC - Math.floor(+t / 1000) * 1000) / 60000);
  }
  function localParaUTC(ano, mes, dia, hora, minuto, tz) { // mes 1-12; devolve ms
    const base = Date.UTC(ano, mes - 1, dia, hora, minuto || 0);
    let g = base - offsetMin(base, tz) * 60000;
    g = base - offsetMin(g, tz) * 60000;
    return g;
  }
  function inicioDoDia(t, tz) { const p = partes(t, tz); return localParaUTC(p.year, p.month, p.day, 0, 0, tz); }

  /* ---------- Eventos do dia ---------- */
  // Procura instantes em que a elevação geométrica cruza 'alvo' entre t0 e t1
  function cruzamentos(t0, t1, lat, lon, alvo) {
    const passo = 10 * 60000, out = [];
    let ta = t0, fa = posicao(ta, lat, lon).elGeo - alvo;
    for (let tb = t0 + passo; tb <= t1 + 1; tb += passo) {
      const fb = posicao(tb, lat, lon).elGeo - alvo;
      if ((fa < 0) !== (fb < 0)) {
        let a = ta, b = tb, va = fa;
        for (let i = 0; i < 30; i++) {
          const m = (a + b) / 2, vm = posicao(m, lat, lon).elGeo - alvo;
          if ((va < 0) === (vm < 0)) { a = m; va = vm; } else b = m;
        }
        out.push({ t: (a + b) / 2, sobe: fa < 0 });
      }
      ta = tb; fa = fb;
    }
    return out;
  }

  function meioDia(t0, lat, lon) { // instante do meio-dia solar dentro do dia que começa em t0
    let t = t0 + 12 * 3600000;
    for (let i = 0; i < 3; i++) {
      const s = solar(t);
      const d = new Date(t0 + 12 * 3600000);
      const dia0 = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
      let alvoMin = 720 - 4 * lon - s.eot; // minutos UTC
      t = dia0 + alvoMin * 60000;
      if (t < t0) t += 86400000; if (t > t0 + 86400000) t -= 86400000;
    }
    return t;
  }

  // Todos os horários do dia (dia local que contém t, no fuso tz)
  function diaSolar(t, lat, lon, tz) {
    const t0 = inicioDoDia(t, tz), t1 = t0 + 86400000;
    const um = (alvo) => {
      const c = cruzamentos(t0, t1, lat, lon, alvo);
      const sobe = c.find(x => x.sobe), desce = c.find(x => !x.sobe);
      return { sobe: sobe ? sobe.t : null, desce: desce ? desce.t : null };
    };
    const nascerPor = um(-0.833), civil = um(-6), nautico = um(-12), astro = um(-18), dourada = um(6), util = um(15);
    const tn = meioDia(t0, lat, lon), pn = posicao(tn, lat, lon);
    let duracao = 0;
    if (nascerPor.sobe && nascerPor.desce) duracao = nascerPor.desce - nascerPor.sobe;
    else if (pn.elGeo > -0.833) duracao = 86400000; // sol da meia-noite
    return {
      inicio: t0,
      nascer: nascerPor.sobe, por: nascerPor.desce,
      azNascer: nascerPor.sobe ? posicao(nascerPor.sobe, lat, lon).az : null,
      azPor: nascerPor.desce ? posicao(nascerPor.desce, lat, lon).az : null,
      civil, nautico, astro, dourada, util,
      meioDia: tn, elMeioDia: pn.el, duracao
    };
  }

  /* ---------- Solstícios e equinócios (Meeus, cap. 27; erro ~1 min) ---------- */
  const TERMOS = [[485,324.96,1934.136],[203,337.23,32964.467],[199,342.08,20.186],[182,27.85,445267.112],[156,73.14,45036.886],
    [136,171.52,22518.443],[77,222.54,65928.934],[74,296.72,3034.906],[70,243.58,9037.513],[58,119.81,33718.147],[52,297.17,150.678],
    [50,21.02,2281.226],[45,247.54,29929.562],[44,325.15,31555.956],[29,60.93,4443.417],[18,155.12,67555.328],[17,288.79,4562.452],
    [16,198.04,62894.029],[14,199.76,31436.921],[12,95.39,14577.848],[12,287.11,31931.756],[12,320.81,34777.259],[9,227.73,1222.114],[8,15.45,16859.074]];
  const POLI = [[2451623.80984,365242.37404,0.05169,-0.00411,-0.00057],[2451716.56767,365241.62603,0.00325,0.00888,-0.00030],
    [2451810.21715,365242.01767,-0.11575,0.00337,0.00078],[2451900.05952,365242.74049,-0.06223,-0.00823,0.00032]];
  function estacao(ano, k) {
    const Y = (ano - 2000) / 1000, c = POLI[k];
    const jde0 = c[0] + Y * (c[1] + Y * (c[2] + Y * (c[3] + Y * c[4])));
    const T = (jde0 - 2451545) / 36525, W = 35999.373 * T - 2.47;
    const dl = 1 + 0.0334 * cos(W) + 0.0007 * cos(2 * W);
    let S = 0; for (const [A, B, C] of TERMOS) S += A * cos(B + C * T);
    const jde = jde0 + 0.00001 * S / dl;
    const deltaT = 69.2; // segundos (TT - UT), suficiente para 2020-2035
    return Math.round((jde - 2440587.5) * 86400000 - deltaT * 1000);
  }
  function estacoes(ano) {
    // Hemisfério sul: junho = inverno, dezembro = verão, março = outono, setembro = primavera
    return { marco: estacao(ano, 0), junho: estacao(ano, 1), setembro: estacao(ano, 2), dezembro: estacao(ano, 3) };
  }

  /* ---------- Utilidades ---------- */
  function pontosCardeais(az) {
    const n = ['N', 'NNE', 'NE', 'ENE', 'L', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'];
    return n[Math.round(mod(az, 360) / 22.5) % 16];
  }
  function distancia(lat1, lon1, lat2, lon2) { // metros
    const R = 6371000, dLat = (lat2 - lat1) * RAD, dLon = (lon2 - lon1) * RAD;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }
  function rumo(lat1, lon1, lat2, lon2) { // azimute de 1 para 2
    const y = Math.sin((lon2 - lon1) * RAD) * Math.cos(lat2 * RAD);
    const x = Math.cos(lat1 * RAD) * Math.sin(lat2 * RAD) - Math.sin(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.cos((lon2 - lon1) * RAD);
    return mod(Math.atan2(y, x) * DEG, 360);
  }
  function destino(lat, lon, az, m) { // ponto a m metros na direção az
    const R = 6371000, d = m / R, b = az * RAD, f1 = lat * RAD, l1 = lon * RAD;
    const f2 = Math.asin(Math.sin(f1) * Math.cos(d) + Math.cos(f1) * Math.sin(d) * Math.cos(b));
    const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(f1), Math.cos(d) - Math.sin(f1) * Math.sin(f2));
    return [f2 * DEG, ((l2 * DEG + 540) % 360) - 180];
  }

  window.Astro = { posicao, solar, diaSolar, estacoes, partes, offsetMin, localParaUTC, inicioDoDia, pontosCardeais, distancia, rumo, destino, mod, RAD, DEG };
})();
