# Regras para quem mexer neste app

- App estático (HTML, CSS e JS puros), sem etapa de build. Publica pelo GitHub Pages a partir da branch `main`, pasta raiz.
- Toda mudança: subir a versão em `js/app.js` (`VERSAO`) e em `sw.js` (`VERSAO`), e anotar no `CHANGELOG.md`. Sem trocar a versão do `sw.js`, o celular não pega a versão nova.
- Dados do usuário ficam no celular: `localStorage` (prefixo `gibasol.`) e IndexedDB `gibasol` (lojas `visitas` e `fotos`). Nunca renomear chaves nem campos sem converter os dados antigos.
- Azimute sempre a partir do norte, sentido horário (N 0, L 90, S 180, O 270). O PVGIS usa outra convenção (0 = sul): converter só em `Sombra.aspectoPVGIS`.
- Bússola: `alpha` corrigido por `declinação + acerto no sol` em `camera.js`. Testar sempre com o caso de Florianópolis (-27,5822, -48,5402).
- Relatório: layout do "Relatório 01" da Giba (capa com foto, seções numeradas, tabelas, fotos em grade, assinatura). Telefone (48) 98476-2698.
- Código de terceiros só com licença MIT, BSD ou Apache, com o crédito no README e a licença em `vendor/licencas`.
- Preços padrão da mão de obra são do Jio (cerâmica R$ 400, fibrocimento R$ 300 por placa; inversor R$ 800 acima de 10 m do quadro): não mudar `PRECOS_PADRAO` sem ele pedir. O que ele muda no app fica em `localStorage` (`gibasol.precos`).
- Antes de publicar: `node tests/testes.js` (o GitHub roda sozinho a cada envio). Os testes conferem o sol com o Sun Locator Pro e os preços padrão.
- Sol médio do local: `js/clima.js` (NASA POWER, guardado em `visita.solLocal` e em `gibasol.sol.*`). Sem ele, o orçamento usa `visita.hsp`.
- Mapa sem internet: o `sw.js` guarda os quadros já vistos em `gibasol-mapas` (até 1500). Não baixar mapa em lote (regras do OpenStreetMap e da Esri). O nome não começa com `giba-sol` para não ser apagado a cada versão.
- Nunca apagar visitas, clientes ou fotos guardados no celular em uma atualização.
- Proposta comercial: `js/proposta.js` (PDF) e `Orcamento.financeiro` (conta com créditos mês a mês, retorno, financiamento). Textos padrão em `PROPOSTA_PADRAO`; o que o Jio muda fica em `gibasol.proposta`. Nunca colocar dados de clientes reais (nem de propostas de outras empresas) no repositório ou nos testes.
- Proposta: a mão de obra entra no investimento e nunca aparece separada no PDF nem no resumo do cliente. Conta com sistema = consumo menos o mínimo da ligação (conservador); Fio B pela tabela da Lei 14.300 em `pctFioB` (2029+ ainda sem regra da ANEEL: cálculo usa 100%). Do 2º ano em diante o crédito de dezembro entra no ano seguinte (`economiaAnoSeguinte`).
- Fotos podem estar estragadas: tudo que vai para PDF passa por `imagemCaixa`, que pula imagem que não abre.
- Testes de navegador ficam fora do repositório (Playwright + Chromium). Para testar o service worker de verdade é preciso https (o app só registra o `sw.js` em https).
