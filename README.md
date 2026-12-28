# Giba Sol

App de celular (PWA) da **Giba Soluções** para visitas técnicas de energia solar. Substitui o Sun Locator Pro e guarda tudo da visita.

**Abrir no celular:** https://jiomavj-tech.github.io/giba-sol/ No Chrome do Android, menu ⋮ → **Instalar app**.

## O que faz
- **Sol:** posição do sol (azimute, elevação, proporção da sombra) em qualquer data e hora; nascer e pôr com direção; meio-dia solar; crepúsculos; hora dourada; solstícios e equinócios com duração do dia; gráficos do dia e do ano; mapa-múndi de dia e noite.
- **Câmera:** trajetória do sol de hoje, do verão e do inverno desenhada por cima da câmera, com as horas. A bússola é corrigida pela declinação magnética (modelo WMM 2025, cerca de −20° em Florianópolis) e pode ser **acertada no próprio sol**, o que elimina o erro perto de telha metálica. Marca obstáculos apontando a mira, mede a inclinação do telhado com o celular deitado e tira foto com o desenho.
- **Mapa:** satélite ou ruas, direção do nascer e do pôr (hoje, verão e inverno), direção do sol e tamanho real da sombra de um objeto, busca de endereço, obstáculo marcado no mapa pela altura e distância, e direção do telhado desenhada da cumeeira ao beiral.
- **Proposta comercial:** PDF com a identidade da Giba Soluções: capa com os números principais, carta, sumário, estudo do local com fotos, sistema (geração e crédito mês a mês, gráfico consumo x geração), equipamentos e serviço (app de acompanhamento pela marca do inversor, fixação pelo tipo de telhado), conta sem e com o sistema, economia, retorno, rendimento, gráfico de 25 anos, premissas do cálculo, Fio B da Lei 14.300, financiamento, condições, garantias, aceite e botão de WhatsApp. A mão de obra entra no investimento e não aparece separada. Na ficha: tarifa calculada pela conta de luz, central ou microinversores, aviso do disjuntor de entrada, aumento de consumo previsto, −1/+1 placa e histórico das propostas geradas.
- **Resumo da proposta:** PDF de 1 página com os números principais, conta sem e com o sistema, gráfico, investimento e WhatsApp, para mandar rápido.
- **Telhado de duas águas:** placas em duas direções (ex.: leste e oeste), cada água com o seu sol e a sua sombra, somadas na geração e na proposta.
- **Projeto elétrico:** placas por string pela tensão no frio e no calor, divisão nas entradas (MPPT) do inversor, fusível de string, chave e DPS do lado CC, cabo solar, disjuntor e cabo do lado CA com queda de tensão (NBR 16690 e NBR 5410). Gera o **diagrama unifilar simplificado para a Celesc** (I-432.0004, item 5.2.3), a memória de cálculo em PDF e a lista de material para pedir ao fornecedor. Placas e inversores podem ser salvos com nome para as próximas fichas.
- **Termo de entrega:** PDF da entrega da instalação com o sistema instalado, conferências, orientações ao cliente, fotos, garantias e assinatura de recebimento.
- **Sombras:** carta solar (diagrama polar) com os obstáculos e o relevo em volta, horários de sombra no inverno, equinócio e verão, perda estimada por sombra no ano e mês a mês, quanto a orientação do telhado aproveita do ideal, e os dados prontos para o **PVGIS** (inclusive o horizonte em 36 valores).
- **Clientes:** salvar o local do cliente com um toque (GPS, nome, telefone, pedido e consumo; endereço automático), lista com busca, distância, rota e envio da localização, clientes no mapa e planilha.
- **Orçamento rápido:** contorno do telhado no satélite, placas que cabem, placas e kWp para o consumo (descontando o mínimo da ligação) e geração estimada.
- **Na visita:** roteiro com 11 pontos para conferir no local (sai no relatório), índice no topo da ficha para pular entre as partes, e duplicar a ficha para montar outra opção para o mesmo cliente.
- **Instalação:** tensão em aberto esperada de cada string, com a medida anotada no dia e conferida, no termo de entrega.
- **Depois de instalado:** geração real de cada mês comparada com a prevista, com aviso para oferecer limpeza das placas ou revisão.
- **Assinaturas na tela:** o cliente assina com o dedo no celular o aceite da proposta (vale só para a versão assinada) e o termo de entrega; a sua assinatura fica salva em Dados da proposta e sai nos dois PDFs.
- **Mostrar ao cliente:** os números grandes da proposta em tela cheia (sistema, geração, conta hoje e com o sistema, economia, investimento, retorno e parcelas), com o gráfico mês a mês.
- **Venda:** mensagem curta da proposta para o WhatsApp, validade de cada proposta na lista, aviso de proposta vencida e mensagem de retorno pronta.
- **Segurança no telhado:** conferência rápida antes de subir (NR-35 e NR-10), só para controle interno.
- **Como usar:** passo a passo do caminho de cada cliente, na tela Clientes.
- **Pós-venda:** serviços feitos depois da instalação (limpeza, revisão, manutenção) com data, valor e observação, e relatório de serviço em PDF no padrão da Giba, com as fotos do dia.
- **Limpeza das placas:** data da última limpeza na ficha, filtro "Oferecer limpeza" na lista (geração abaixo do previsto ou limpeza há 6 meses ou mais), mensagem pronta para o cliente e lembrete da próxima limpeza na agenda do celular.
- **Visitas:** ficha do cliente com endereço e GPS, telhado, obstáculos, fotos e observações, guardada só no celular; cópia de segurança em arquivo; **relatório em PDF** no padrão do Relatório 01 (capa com foto, seções numeradas, tabelas, fotos em grade e assinatura). Lista com busca sem acento (nome, telefone ou UC), botões Ligar e WhatsApp, visitas marcadas (Hoje, Amanhã, Data passou, número na aba, rota do dia, Já visitei e lembrete .ics), soma das propostas nos filtros, resumo do mês e do ano e Desfazer ao apagar ficha ou foto. Restaurar cópia mantém a versão mais nova de cada ficha.

## Precisão
- Posição do sol: algoritmo do NOAA (erro bem abaixo de 0,1° no ano todo). Conferido com o Sun Locator em Florianópolis em 27/12/2026: nascer 05:18 (117°), meio-dia 12:15 (85,7°), pôr 19:11 (243°).
- Solstícios e equinócios: Meeus, cap. 27 (erro de cerca de 1 minuto).
- Perda por sombra: estimativa de triagem com céu limpo e 42% de luz difusa. Com o sol médio da NASA, a geração mês a mês usa a luz direta e difusa reais do local; mesmo assim, confira no PVGIS antes de fechar.
- Geração conferida com a produtividade medida em 1.250 sistemas reais de Santa Catarina (UFSC/Celesc: média de 1.265 kWh por kWp no ano, de 1.222 a 1.423 conforme a região).
- Fio B: 60% em 2026, 75% em 2027 e 90% em 2028 (Lei 14.300/2022). De 2029 em diante a ANEEL ainda vai definir; o cálculo usa 100%, o caso mais cauteloso.
- Projeto elétrico: Voc no frio e Vmp no calor pelos coeficientes da folha da placa (placa no telhado até 35 °C acima do ar); fusível de string quando a corrente reversa das outras strings passa do que a placa aguenta, entre 1,5 e 2,4 × Isc (NBR 16690); cabo CA pela tabela 36 da NBR 5410 (método B1) e disjuntor de 1,25 × a corrente de saída do inversor. É uma conferência de projeto: o responsável técnico confere com as folhas antes da ART.
- Relevo: modelo de terreno Copernicus de 90 m pela API gratuita da Open-Meteo.

## Créditos e licenças (pasta `vendor/licencas`)
- [Leaflet](https://github.com/Leaflet/Leaflet) 1.9.4 — BSD-2-Clause
- [jsPDF](https://github.com/parallax/jsPDF) 2.5.2 — MIT
- [geomagnetism](https://github.com/naturalatlas/geomagnetism) 0.2.0 (WMM 2025) — Apache-2.0
- [world-atlas](https://github.com/topojson/world-atlas) 2.0.2 (Natural Earth, domínio público) — ISC
- [SuryaCheck](https://github.com/SwastikKaushal1/SuryaCheck) — MIT, ideia da arrumação das placas no telhado (fileiras alinhadas ao telhado, várias posições de partida)
- [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 1.4.4 — MIT, QR code do WhatsApp na proposta ("QR Code" é marca registrada da DENSO WAVE)
- [SunCalc](https://github.com/mourner/suncalc) — BSD-2-Clause, usado para a Lua (fase, nascer e pôr) e como conferência nos testes
- Mapas: © OpenStreetMap e Esri World Imagery. Endereços: Nominatim (OpenStreetMap). Contorno das casas: Overpass API, dados © colaboradores do OpenStreetMap (ODbL).
- Sol médio do local: NASA POWER (NASA Langley Research Center), climatologia mensal de ALLSKY_SFC_SW_DWN, ALLSKY_SFC_SW_DIFF e T2M (temperatura; rendimento cai 0,35% por grau da célula acima de 25 °C). Geração no plano do telhado pelo método de Liu e Jordan (céu isotrópico), com a sombra medida na visita.
