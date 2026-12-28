/* Testes do Giba Sol (rodam com: node tests/testes.js).
   Conferem o cálculo do sol com o Sun Locator Pro em Florianópolis e as contas de sombra e orçamento. */
const path = require('path');
global.window = global; global.Dados = { ler: () => null };
for (const f of ['js/astro.js', 'js/sombra.js', 'js/orcamento.js']) require(path.join(__dirname, '..', f));
const A = window.Astro, S = window.Sombra, O = window.Orcamento;
let falhas = 0, total = 0;
function perto(nome, valor, esperado, tol) {
  total++; const ok = Math.abs(valor - esperado) <= tol;
  if (!ok) falhas++;
  console.log((ok ? 'ok   ' : 'FALHA') + ' ' + nome + ': ' + (+valor).toFixed(3) + ' (esperado ' + esperado + ' ± ' + tol + ')');
}
const lat = -27.5822, lon = -48.5402, tz = 'America/Sao_Paulo';
const min = (t) => { const p = A.partes(t, tz); return p.hour * 60 + p.minute + p.second / 60; };
// Sun Locator Pro, 27/12/2026 11:51 BRT
const t = A.localParaUTC(2026, 12, 27, 11, 51, tz);
const p = A.posicao(t, lat, lon);
perto('azimute 11:51', p.az, 53.2, 0.6);
perto('elevação 11:51', p.el, 83.1, 0.2);
const d = A.diaSolar(t, lat, lon, tz);
perto('nascer (min)', min(d.nascer), 5 * 60 + 18.5, 1);
perto('pôr (min)', min(d.por), 19 * 60 + 11.5, 1);
perto('meio-dia (min)', min(d.meioDia), 12 * 60 + 15.5, 1);
perto('azimute do nascer', d.azNascer, 117.0, 0.3);
perto('azimute do pôr', d.azPor, 243.0, 0.3);
perto('elevação ao meio-dia', d.elMeioDia, 85.7, 0.2);
perto('civil manhã (min)', min(d.civil.sobe), 4 * 60 + 52.5, 1.5);
perto('astronômico noite (min)', min(d.astro.desce), 20 * 60 + 44.5, 1.5);
const e = A.estacoes(2026);
perto('solstício de junho (min)', min(e.junho), 5 * 60 + 24.5, 2);
perto('solstício de dezembro (min)', min(e.dezembro), 17 * 60 + 50.5, 2);
perto('equinócio de março (min)', min(e.marco), 11 * 60 + 46.5, 2);
perto('equinócio de setembro (min)', min(e.setembro), 21 * 60 + 5.5, 2);
perto('dia de inverno (h)', A.diaSolar(e.junho, lat, lon, tz).duracao / 3.6e6, 10 + 23.5 / 60, 0.02);
// Sombra: sem obstáculo não há perda; árvore a nordeste faz sombra no inverno de manhã
let H = S.montarHorizonte({ obstaculos: [] });
let r = S.estimativa(H, lat, lon, 20, 0, 2026);
perto('perda sem obstáculo (%)', r.perdaAnual, 0, 0.001);
perto('inclinação ideal (°)', r.inclIdeal, 22, 4);
H = S.montarHorizonte({ obstaculos: [{ nome: 'Árvore', pontos: [[30, 20], [45, 35], [70, 25]] }] });
const j = S.janelasDeSombra(H, e.junho, lat, lon, tz);
total++; if (!(j.janelas.length && min(j.janelas[0].ini) < 8 * 60)) { falhas++; console.log('FALHA sombra da árvore no inverno de manhã'); } else console.log('ok    sombra da árvore no inverno de manhã');
perto('sol direto não passa a duração do dia', Math.min(0, j.dia.duracao - j.solDireto), 0, 0);
perto('aspecto PVGIS do norte', Math.abs(S.aspectoPVGIS(0)), 180, 0);
perto('aspecto PVGIS do leste', S.aspectoPVGIS(90), -90, 0);
// Orçamento: telhado 12 x 9 m voltado ao norte, 20° de inclinação
const o = [-27.7712, -48.5701], m2 = (dx, dy) => [o[0] + dy / 110540, o[1] + dx / (111320 * Math.cos(o[0] * Math.PI / 180))];
const contorno = [m2(-6, -4.5), m2(6, -4.5), m2(6, 4.5), m2(-6, 4.5)];
const arr = O.arrumar(contorno, { incl: 20, az: 0 }, { comp: 2.38, larg: 1.13 });
perto('área real do telhado (m²)', arr.areaReal, 108 / Math.cos(20 * Math.PI / 180), 2);
perto('placas que cabem', arr.n, 28, 2);
const v = { consumo: 620, ligacao: 'bi', telhado: { tipo: 'Cerâmica', altura: 3 }, distQuadro: 18 };
const dim = O.dimensionar(v, { perdaAnual: 0, aproveitamento: 100 });
perto('placas necessárias para 620 kWh (bifásico)', dim.placasNecessarias, 10, 0);
const mo = O.maoDeObra(v, 10);
perto('mão de obra cerâmica por placa (padrão do Jio)', mo.porPlaca, 400, 0);
perto('inversor longe do quadro (padrão do Jio)', mo.inversor, 800, 0);
perto('fibrocimento por placa (padrão do Jio)', O.maoDeObra({ telhado: { tipo: 'Fibrocimento' } }, 1).porPlaca, 300, 0);
perto('inversor perto do quadro', O.maoDeObra({ telhado: {}, distQuadro: 5 }, 1).inversor, 0, 0);
console.log('\n' + (total - falhas) + ' de ' + total + ' testes passaram.');
process.exit(falhas ? 1 : 0);
