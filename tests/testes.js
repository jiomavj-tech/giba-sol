/* Testes do Giba Sol (rodam com: node tests/testes.js).
   Conferem o cálculo do sol com o Sun Locator Pro em Florianópolis e as contas de sombra e orçamento. */
const path = require('path');
global.window = global; global.Dados = { ler: () => null };
for (const f of ['js/astro.js', 'js/sombra.js', 'js/clima.js', 'js/orcamento.js', 'js/eletrico.js', 'js/desempenho.js']) require(path.join(__dirname, '..', f));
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
{ // sol útil (acima de 15°): dentro do dia e mais curto no inverno
  const dv = A.diaSolar(t, lat, lon, tz), di = A.diaSolar(e.junho, lat, lon, tz);
  perto('Sol útil começa depois do nascer e acaba antes do pôr', dv.util.sobe > dv.nascer && dv.util.desce < dv.por ? 1 : 0, 1, 0);
  perto('Sol útil no inverno é mais curto que no dia de hoje', (di.util.desce - di.util.sobe) < (dv.util.desce - dv.util.sobe) ? 1 : 0, 1, 0);
}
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
// Sol médio do local (formato da NASA POWER). Valores aproximados de Florianópolis, só para conferir as contas.
const amostra = { properties: { parameter: {
  ALLSKY_SFC_SW_DWN: { JAN: 5.9, FEB: 5.6, MAR: 4.9, APR: 4.0, MAY: 3.2, JUN: 2.7, JUL: 2.9, AUG: 3.5, SEP: 3.9, OCT: 4.9, NOV: 5.8, DEC: 6.1, ANN: 4.45 },
  ALLSKY_SFC_SW_DIFF: { JAN: 2.4, FEB: 2.3, MAR: 2.0, APR: 1.6, MAY: 1.3, JUN: 1.1, JUL: 1.2, AUG: 1.5, SEP: 1.8, OCT: 2.1, NOV: 2.4, DEC: 2.5, ANN: 1.85 } } } };
const sol = window.Clima.lerResposta(amostra);
perto('leitura da NASA: dezembro', sol.ghi[11], 6.1, 0);
let ok = true; try { window.Clima.lerResposta({ properties: { parameter: { ALLSKY_SFC_SW_DWN: { JAN: -999 } } } }); ok = false; } catch (e) { /* esperado */ }
perto('recusa dado inválido da NASA', ok ? 1 : 0, 1, 0);
H = S.montarHorizonte({ obstaculos: [] });
const eh = S.estimativa(H, lat, lon, 0, 0, 2026);
perto('placa deitada recebe o mesmo que o chão (jun)', S.planoMensal(eh, sol.ghi, sol.dif)[5], 2.7, 0.01);
const e25 = S.estimativa(H, lat, lon, 25, 0, 2026), pl = S.planoMensal(e25, sol.ghi, sol.dif);
total++; if (pl[5] > sol.ghi[5] && pl[11] < sol.ghi[11]) console.log('ok    placa a 25° para o norte ganha no inverno e perde um pouco no verão'); else { falhas++; console.log('FALHA inclinação no inverno/verão', pl[5], pl[11]); }
const dimN = O.dimensionar({ consumo: 620, ligacao: 'bi', kwp: 1, solLocal: sol }, e25);
perto('kWh por kWp no ano em Florianópolis (PVGIS dá perto de 1.350)', dimN.porKwpMes.reduce((a, b) => a + b, 0), 1350, 120);
perto('inversor para 10 placas de 610 W (6,1 kWp)', O.dimensionar({ consumo: 620, ligacao: 'bi' }, { perdaAnual: 0, aproveitamento: 100 }).inversorKw, 5, 0);
// Com temperatura (valores aproximados de Florianópolis): rende menos no verão, total do ano parecido
const solT = Object.assign({}, sol, { t2m: [25.0, 25.3, 24.4, 22.4, 19.8, 17.6, 16.9, 17.6, 18.6, 20.4, 22.2, 24.0] });
const dimT = O.dimensionar({ consumo: 620, ligacao: 'bi', kwp: 1, solLocal: solT }, e25);
total++; if (dimT.rendimentoMes[0] < dimT.rendimentoMes[6]) console.log('ok    placa rende menos em janeiro (calor) que em julho'); else { falhas++; console.log('FALHA rendimento por temperatura'); }
perto('kWh por kWp no ano com temperatura', dimT.porKwpMes.reduce((a, b) => a + b, 0), 1350, 120);
// Casos raros
const baixo = O.dimensionar({ consumo: 40, ligacao: 'bi' }, { perdaAnual: 0, aproveitamento: 100 });
perto('consumo abaixo do mínimo não sugere placas', baixo.placasNecessarias == null && baixo.abaixoDoMinimo ? 1 : 0, 1, 0);
perto('placa com 0 W usa o padrão de 610 W', O.dimensionar({ consumo: 500, ligacao: 'bi', placa: { w: 0, comp: null } }, { perdaAnual: 0, aproveitamento: 100 }).placasNecessarias, 8, 0);
perto('contorno com placa sem medida não quebra', O.arrumar(contorno, { incl: 20, az: 0 }, { comp: null, larg: 0 }).n, 28, 2);
// Outras cidades: posição do sol confere com o SunCalc (BSD-2) em Manaus, Natal, Porto Alegre, Lisboa e Oslo
const SC = require(path.join(__dirname, '..', 'vendor', 'suncalc.js'));
let pior = 0;
for (const [la, lo] of [[-3.119, -60.022], [-5.79, -35.21], [-30.03, -51.23], [38.72, -9.14], [59.91, 10.75]]) for (const d of ['2026-06-21', '2026-12-21', '2026-03-20']) for (const h of [12, 15, 19]) {
  const tt = Date.parse(d + 'T' + String(h).padStart(2, '0') + ':00:00Z'), pp = A.posicao(tt, la, lo), q = SC.getPosition(new Date(tt), la, lo);
  if (pp.el < 5) continue;
  pior = Math.max(pior, Math.abs(pp.el - q.altitude * 180 / Math.PI));
}
perto('maior diferença de elevação para o SunCalc em 5 cidades (°)', pior, 0, 0.3);
// Proposta: conta de luz com créditos (números inventados)
const fin = O.financeiro({ consumoMes: new Array(12).fill(500), minimo: 100, geracaoMes: [500, 450, 470, 410, 390, 330, 350, 410, 350, 400, 460, 490], tarifa: 0.8, investimento: 16000, cfg: { degradacao: 0, reajuste: 0 } });
perto('conta sem o sistema', fin.contaSem, 4800, 0.01);
perto('conta com o sistema fica só no mínimo da ligação', fin.contaCom, 960, 0.01);
perto('crédito no fim de junho', fin.meses[5].credito, 150, 0.01);
perto('retorno simples (anos)', fin.retornoAnos, 16000 / 3840, 0.01);
const fin2 = O.financeiro({ consumoMes: new Array(12).fill(500), minimo: 100, geracaoMes: new Array(12).fill(300), tarifa: 1, investimento: null });
perto('sem crédito, paga o que a geração não cobre', fin2.contaCom, 12 * 200, 0.01);
const fin3 = O.financeiro({ consumoMes: new Array(12).fill(500), minimo: 100, geracaoMes: new Array(12).fill(400), tarifa: 1, investimento: null, cfg: { fioB: 0.1 } });
perto('Fio B entra na conta com o sistema', fin3.contaCom, 1200 + 4800 * 0.1, 0.01);
// Fio B que sobe até 2029: o retorno fica mais longo do que com o Fio B parado
const finA = O.financeiro({ ano: 2026, consumoMes: new Array(12).fill(500), minimo: 100, geracaoMes: new Array(12).fill(400), tarifa: 0.9, investimento: 15000, cfg: { fioB: 0.12, degradacao: 0, reajuste: 0 } });
const finB = O.financeiro({ ano: 2029, consumoMes: new Array(12).fill(500), minimo: 100, geracaoMes: new Array(12).fill(400), tarifa: 0.9, investimento: 15000, cfg: { fioB: 0.12, degradacao: 0, reajuste: 0 } });
total++; if (finA.retornoAnos > finB.retornoAnos) console.log('ok    Fio B subindo (2026→2029) alonga o retorno'); else { falhas++; console.log('FALHA Fio B', finA.retornoAnos, finB.retornoAnos); }
perto('Disjuntor 40 A mono libera 8,8 kW', O.dimensionar({ consumo: 400, ligacao: 'mono', disjuntor: 40 }, { perdaAnual: 0 }).limiteRede, 8.8, 0.01);
perto('Disjuntor 50 A bi libera 22 kW', O.dimensionar({ consumo: 400, ligacao: 'bi', disjuntor: 50 }, { perdaAnual: 0 }).limiteRede, 22, 0.01);
// TIR: investimento 1000 com 25 anos de 100 por ano dá cerca de 8,8% ao ano
perto('TIR de 25 anos', O.financeiro({ consumoMes: new Array(12).fill(500), minimo: 0, geracaoMes: new Array(12).fill(500), tarifa: 100 / 6000, investimento: 1000, cfg: { degradacao: 0, reajuste: 0 } }).tir, 8.78, 0.05);
perto('Aumento previsto entra no consumo a compensar', O.dimensionar({ consumo: 400, consumoExtra: 150, ligacao: 'bi' }, { perdaAnual: 0 }).compensar, 500, 0.01);
// crédito de dezembro usado no ano seguinte: verão sobra, inverno falta
{ const ger = [700,650,600,450,350,300,300,350,450,550,650,700], fin = O.financeiro({ ano: 2026, consumoMes: new Array(12).fill(550), minimo: 50, geracaoMes: ger, tarifa: 1, investimento: 20000, cfg: { degradacao: 0, reajuste: 0 } });
  total++; if (fin.economiaAnoSeguinte > fin.economiaAno) console.log('ok    crédito de dezembro aumenta a economia do 2º ano (' + Math.round(fin.economiaAno) + ' → ' + Math.round(fin.economiaAnoSeguinte) + ')'); else { falhas++; console.log('FALHA crédito ano seguinte', fin.economiaAno, fin.economiaAnoSeguinte); } }
{ const fin = O.financeiro({ ano: 2026, consumoMes: new Array(12).fill(500), minimo: 100, geracaoMes: new Array(12).fill(400), tarifa: 1, investimento: 10000, cfg: { degradacao: 0, reajuste: 0 } });
  perto('Gasto em 25 anos sem o sistema', fin.total25Sem, 6000 * 25, 0.5);
  perto('Gasto em 25 anos com o sistema = investimento + contas', fin.total25Com, 10000 + 1200 * 25, 0.5); }
{ const fin = O.financeiro({ ano: 2026, consumoMes: new Array(12).fill(500), minimo: 100, geracaoMes: new Array(12).fill(400), tarifa: 1, investimento: 10000, cfg: { degradacao: 0, reajuste: 0, taxaFin: 1.5, mesesFin: '36, 60' } });
  perto('Financiamento em vários prazos (2 prazos)', fin.parcelas.length, 2, 0);
  perto('Parcela Price 10 mil, 1,5% a.m., 60 meses', fin.parcelas[1].parcela, 253.93, 0.05);
  perto('Prazo antigo em número continua funcionando', O.financeiro({ consumoMes: new Array(12).fill(500), minimo: 100, geracaoMes: new Array(12).fill(400), tarifa: 1, investimento: 10000, cfg: { taxaFin: 1.5, mesesFin: 60 } }).parcela, 253.93, 0.05); }
perto('Fio B em 2026 é 60%', O.pctFioB(2026), 60, 0);
// Projeto elétrico: placa genérica de 610 W e inversor de 5 kW com 2 entradas (valores de exemplo, não de um modelo real)
{
  const E = window.Eletrico;
  const folha = { voc: 49.5, vmp: 41.5, isc: 15.6, imp: 14.7, coefVoc: -0.25, coefP: -0.35, irev: 30, invVmax: 550, mpptMin: 80, mpptMax: 550, nMppt: 2, imax: 16, iscMax: 20, tmin: 0, tmax: 35, distCC: 15 };
  let r = E.calcular({ n: 10, placaW: 610, inversorKw: 5, lig: 'mono', distQuadro: 12, e: folha });
  perto('Voc da placa no frio (0 °C)', r.vocFrio, 52.59, 0.01);
  perto('Máximo de placas por string', r.nMax, 10, 0);
  perto('Mínimo de placas por string', r.nMin, 3, 0);
  perto('10 placas: 1 string', r.arranjo.strings, 1, 0);
  perto('Sem fusível com 1 string por entrada', r.fusivel ? 1 : 0, 0, 0);
  perto('Corrente CA do inversor de 5 kW em 220 V', r.iCA, 22.73, 0.01);
  perto('Disjuntor CA (1,25 × corrente)', r.disjuntor, 32, 0);
  perto('Cabo CA aguenta o disjuntor', r.capCA >= r.disjuntor ? 1 : 0, 1, 0);
  perto('Queda no cabo CA até 2%', r.quedaCA <= 2 ? 1 : 0, 1, 0);
  perto('Queda no cabo CC até 1%', r.quedaCC <= 1 ? 1 : 0, 1, 0);
  r = E.calcular({ n: 14, placaW: 610, inversorKw: 8, lig: 'bi', distQuadro: 12, e: folha });
  perto('14 placas: 2 strings de 7', r.arranjo.entradas.map(x => x.placas).join() === '7,7' ? 1 : 0, 1, 0);
  r = E.calcular({ n: 30, placaW: 610, inversorKw: 15, lig: 'tri', distQuadro: 20, e: Object.assign({}, folha, { nMppt: 2, iscMax: 40, imax: 32 }) });
  perto('30 placas em 2 entradas: 3 strings de 10', r.arranjo.strings === 3 && r.arranjo.entradas.every(x => x.placas === 10) ? 1 : 0, 1, 0);
  perto('Inversor trifásico de 15 kW em 380 V', r.iCA, 22.79, 0.01);
  r = E.calcular({ n: 12, placaW: 610, inversorKw: 5, lig: 'mono', e: Object.assign({}, folha, { invVmax: 100 }) });
  { const xm = { n: 13, placaW: 610, inversorKw: 6, lig: 'bi', distQuadro: 12, e: folha, telhado: 'Cerâmica', modulo: 'Placa X 610 W', inversor: 'Inversor Y 6 kW' };
    const lm = E.material(xm, E.calcular(xm));
    perto('Lista de material: 13 módulos', lm[0][0], 13, 0);
    perto('Lista de material: 2 pares de MC4 por string', lm.find(l => /MC4/.test(l[2]))[0], 4, 0);
    perto('Lista de material sem repetir "Inversor"', /Inversor Inversor/.test(lm.map(l => l[2]).join()) ? 1 : 0, 0, 0); }
  { const r2 = E.calcular({ n: 12, placaW: 610, inversorKw: 6, lig: 'bi', distQuadro: 10, e: folha, n2: 6 });
    perto('Duas águas: cada água na sua entrada', r2.arranjo.entradas.map(q => q.agua + ':' + q.placas).join() === '1:6,2:6' ? 1 : 0, 1, 0);
    const r3 = E.calcular({ n: 12, placaW: 610, inversorKw: 6, lig: 'bi', distQuadro: 10, e: Object.assign({}, folha, { nMppt: 1 }), n2: 6 });
    perto('Duas águas em inversor de 1 entrada avisa', r3.avisos.some(a => /duas águas/.test(a)) ? 1 : 0, 1, 0); }
  { // Growatt MIN 6000TL-X pela folha pública: 550 V, MPPT 80–550 V, 2 entradas, 13,5 A e curto de 16,9 A por entrada
    const g6 = E.calcular({ n: 12, placaW: 610, inversorKw: 6, lig: 'bi', distQuadro: 10, e: Object.assign({}, folha, { invVmax: 550, mpptMin: 80, mpptMax: 550, nMppt: 2, imax: 13.5, iscMax: 16.9, invIca: 27.2 }) });
    perto('MIN 6000TL-X: 1 string por entrada (curto de 15,6 A cabe em 16,9 A)', g6.porMppt, 1, 0);
    perto('MIN 6000TL-X: 12 placas em 2 strings de 6', g6.arranjo.entradas.map(q => q.placas).join() === '6,6' ? 1 : 0, 1, 0);
    perto('MIN 6000TL-X: avisa que a corrente da placa passa de 13,5 A', g6.arranjo.entradas.some(q => /corrente acima/.test(q.aviso || '')) ? 1 : 0, 1, 0);
    perto('MIN 6000TL-X: disjuntor de 40 A para 27,2 A de saída', g6.disjuntor, 40, 0); }
  perto('Medida de 498 V em 10 placas está dentro do esperado', E.conferirMedida(folha, 10, 498).ok ? 1 : 0, 1, 0);
  perto('Medida de 300 V em 10 placas está fora (string com placa a menos ou invertida)', E.conferirMedida(folha, 10, 300).ok ? 1 : 0, 0, 0);
  perto('Placa que não combina com o inversor avisa', r.avisos.length > 0 ? 1 : 0, 1, 0);
}
// Duas águas: metade das placas para o leste e metade para o oeste gera menos que tudo para o norte
{
  const H0 = S.montarHorizonte({ obstaculos: [] });
  const eN = S.estimativa(H0, lat, lon, 20, 0, 2026), eL = S.estimativa(H0, lat, lon, 20, 90, 2026);
  const base = { lat, lon, consumo: 600, ligacao: 'bi', telhado: { incl: 20, az: 90 } };
  const so = O.dimensionar(base, eL);
  const duas = O.dimensionar(Object.assign({}, base, { agua2: { incl: 20, az: 270, placas: 6 } }), eL);
  perto('Duas águas leste/oeste: geração por kWp parecida com só leste', duas.porKwp / so.porKwp, 1, 0.05);
  const nort = O.dimensionar(Object.assign({}, base, { telhado: { incl: 20, az: 0 }, agua2: { incl: 20, az: 0, placas: 6 } }), eN);
  perto('Segunda água igual à primeira não muda a conta', nort.porKwp / O.dimensionar(Object.assign({}, base, { telhado: { incl: 20, az: 0 } }), eN).porKwp, 1, 1e-9);
  { const soN = O.dimensionar(Object.assign({}, base, { telhado: { incl: 20, az: 0 } }), eN);
    const mix = O.dimensionar(Object.assign({}, base, { telhado: { incl: 20, az: 0 }, agua2: { incl: 20, az: 270, placas: 5 } }), eN);
    perto('Norte + oeste fica entre só norte e só oeste', mix.porKwp < soN.porKwp && mix.porKwp > so.porKwp ? 1 : 0, 1, 0);
    perto('Com parte para o oeste precisa de mais placas', mix.placasNecessarias >= soN.placasNecessarias ? 1 : 0, 1, 0); }
  perto('Parte da segunda água entre 0 e 1', duas.fracaoAgua2 > 0 && duas.fracaoAgua2 <= 1 ? 1 : 0, 1, 0);
}
// Geração real x prevista
{
  const D2 = window.Desempenho, prev = new Array(12).fill(500);
  const c = D2.comparar({ '2026-10': 400, '2026-11': 420 }, prev);
  perto('Real 820 de 1000 previstos = 82%', c.pct, 82, 0.01);
  perto('82% fica como baixo (oferecer limpeza)', c.situacao === 'baixo' ? 1 : 0, 1, 0);
  perto('Sem meses preenchidos não compara', D2.comparar({}, prev) === null ? 1 : 0, 1, 0);
  const h = new Date(2026, 11, 28, 12);
  perto('Limpeza em 28/06 está vencida em 28/12 (6 meses)', D2.limpezaVencida({ ultimaLimpeza: '2026-06-27' }, h) ? 1 : 0, 1, 0);
  perto('Limpeza em 01/09 ainda não venceu', D2.limpezaVencida({ ultimaLimpeza: '2026-09-01' }, h) ? 1 : 0, 0, 0);
  perto('Instalado há 7 meses e sem limpeza: vencida', D2.limpezaVencida({ instaladoEm: '2026-05-20' }, h) ? 1 : 0, 1, 0);
  perto('Limpeza recente vale mais que instalação antiga', D2.limpezaVencida({ instaladoEm: '2025-01-10', ultimaLimpeza: '2026-12-01' }, h) ? 1 : 0, 0, 0);
  perto('Sem data de limpeza não vence', D2.limpezaVencida({}, h) ? 1 : 0, 0, 0);
  perto('Data estragada não vence', D2.limpezaVencida({ ultimaLimpeza: 'ontem' }, h) ? 1 : 0, 0, 0);
  perto('Próxima limpeza de 31/08 cai em 28/02', D2.proximaLimpeza('2026-08-31') === '2027-02-28' ? 1 : 0, 1, 0);
  perto('Lembrete de limpeza vencida vai para amanhã', D2.diaLembrete('2026-01-10', h) === '2026-12-29' ? 1 : 0, 1, 0);
  perto('Lembrete de limpeza recente fica em 6 meses', D2.diaLembrete('2026-12-01', h) === '2027-06-01' ? 1 : 0, 1, 0);
  const ics = D2.icsLimpeza({ id: 'x1', cliente: 'Cliente; Teste, A', ultimaLimpeza: '2026-08-31', telefone: '48 9', endereco: 'Rua A, 1' }, { empresa: 'Empresa' });
  perto('Lembrete .ics: começa e termina o calendário', /^BEGIN:VCALENDAR\r\n[\s\S]*END:VCALENDAR\r\n$/.test(ics) ? 1 : 0, 1, 0);
  perto('Lembrete .ics: vírgula e ponto e vírgula escapados no nome', /SUMMARY:Limpeza das placas: Cliente\\; Teste\\, A/.test(ics) ? 1 : 0, 1, 0);
  perto('Lembrete .ics: dia inteiro de 1 dia', (() => { const a = ics.match(/DTSTART;VALUE=DATE:(\d{8})/), b = ics.match(/DTEND;VALUE=DATE:(\d{8})/); if (!a || !b) return 0; const d = (x) => new Date(+x.slice(0, 4), +x.slice(4, 6) - 1, +x.slice(6)); return Math.round((d(b[1]) - d(a[1])) / 864e5); })(), 1, 0);
  const iv = D2.icsVisita({ id: 'v1', cliente: 'Ana, B', dataVisita: '2026-12-31', endereco: 'Rua B; 2', lat: -27.6, lon: -48.5 }, { empresa: 'E' });
  perto('Visita .ics: dia certo, até o dia seguinte', /DTSTART;VALUE=DATE:20261231/.test(iv) && /DTEND;VALUE=DATE:20270101/.test(iv) ? 1 : 0, 1, 0);
  perto('Visita .ics: nome e endereço escapados, com GEO', /SUMMARY:Visita solar: Ana\\, B/.test(iv) && /LOCATION:Rua B\\; 2/.test(iv) && /GEO:-27.6;-48.5/.test(iv) ? 1 : 0, 1, 0);
  perto('Visita .ics: sem data não gera arquivo', D2.icsVisita({ id: 'v2', dataVisita: '' }, {}) === '' ? 1 : 0, 1, 0);
  perto('Retorno: 3 dias depois de mandar', D2.diaRetorno(new Date(2026, 11, 20, 10).getTime(), new Date(2026, 11, 21)) === '2026-12-23' ? 1 : 0, 1, 0);
  perto('Retorno: amanhã quando os 3 dias já passaram', D2.diaRetorno(new Date(2026, 11, 1, 10).getTime(), new Date(2026, 11, 28)) === '2026-12-29' ? 1 : 0, 1, 0);
  const ir = D2.icsRetorno({ id: 'r1', cliente: 'Ana', propostaNum: '2026-007', propostas: [{ em: new Date(2026, 11, 20, 10).getTime() }] }, { empresa: 'E', validadeDias: 15 }, new Date(2026, 11, 21));
  perto('Retorno .ics: dia e validade', /DTSTART;VALUE=DATE:20261223/.test(ir) && /vale até 04\/01\/2027/.test(ir) ? 1 : 0, 1, 0);
  perto('Retorno .ics: sem proposta gerada não gera arquivo', D2.icsRetorno({ id: 'r2' }, {}) === '' ? 1 : 0, 1, 0);
  perto('Últimos 12 meses terminam no mês atual', D2.ultimosMeses(new Date(2026, 11, 28)).slice(-1)[0] === '2026-12' && D2.ultimosMeses(new Date(2026, 11, 28))[0] === '2026-01' ? 1 : 0, 1, 0);
}
// Listas de conferência: chaves únicas (cada caixinha guarda numa chave própria da ficha)
{
  const O2 = window.Orcamento;
  for (const [nome, l] of [['roteiro', O2.ROTEIRO], ['segurança', O2.SEGURANCA]]) {
    perto('Chaves do ' + nome + ' sem repetir', new Set(l.map(x => x[0])).size, l.length, 0);
  }
  // preços que o Jio definiu: não mudar sem ele pedir
  perto('Preço padrão: cerâmica 400 por placa', O2.PRECOS_PADRAO.porTipo['Cerâmica'], 400, 0);
  perto('Preço padrão: fibrocimento 300 por placa', O2.PRECOS_PADRAO.porTipo['Fibrocimento'], 300, 0);
  perto('Preço padrão: inversor 800', O2.PRECOS_PADRAO.inversor.valor, 800, 0);
  perto('Preço padrão: inversor incluso até 10 m', O2.PRECOS_PADRAO.inversor.incluso, 10, 0);
}
console.log('\n' + (total - falhas) + ' de ' + total + ' testes passaram.');
process.exit(falhas ? 1 : 0);
