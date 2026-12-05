# Documentação do projeto — Explorador Estelar

## Proposta e funcionamento

Explorador Estelar é um jogo de exploração espacial com coleta, contratos comerciais e melhorias da nave. A implementação organiza a experiência em viagens entre planetas e uma nave cargueira. Não há vitória final por coletar todas as amostras: os recursos se regeneram e a exploração pode continuar.

Este documento descreve o código da pasta `trabalho`. As técnicas abaixo são evidências da implementação, não uma declaração de atendimento integral a todas as aulas ou de equivalência ao enunciado original.

## Execução e estrutura

As instruções para iniciar o servidor estão no [README](../README.md). O projeto é uma aplicação estática, sem backend, bundler ou etapa obrigatória de compilação. O navegador importa módulos ES e resolve `three` pelo import map de [index.html](../index.html).

| Caminho | Responsabilidade |
| --- | --- |
| `index.html` | Canvas, HUD, modais, import map e entrada da aplicação |
| `css/style.css` | Aparência da interface e estados visuais |
| `src/main.js` | Classe Game: inicialização, eventos, laço, colisões, mercado e reinício |
| `src/config.js` | Parâmetros de mundo, planetas, nave, estoque e regeneração |
| `src/controls/ShipControls.js` | Teclado, voo, turbo, câmeras e melhorias do motor/tanque |
| `src/entities/Ship.js` | Modelo da nave, alternativa procedural, vida, escudo e propulsores |
| `src/entities/CelestialSystem.js` | Planetas, luas, órbitas, materiais e animações |
| `src/entities/Sun.js` | Sol, coroa, iluminação central e sombras |
| `src/entities/AsteroidField.js` | Distribuição, movimento, colisões, instâncias e LOD das rochas |
| `src/entities/Collectible.js` | Amostras, limites por planeta, coleta, entrega e regeneração |
| `src/entities/MarketManager.js` | Ofertas, contrato ativo, créditos e compras |
| `src/entities/MerchantShip.js` | Geometria e animação do cargueiro |
| `src/environment/Starfield.js` | Céu, iluminação de ambiente por imagem, estrelas e rastros de velocidade |
| `src/ui/HUD.js` | Indicadores, radar, notificações e tela de morte |
| `src/utils/TextureGenerator.js` | Texturas de Sol, nuvens, fuselagem alternativa e halos por Canvas |
| `src/audio.js` | Síntese dos sons com Web Audio |
| `assets/` | Imagens utilizadas pela cena |
| `itens/` | Modelos GLB e arquivo-fonte Blender |
| `libs/three/` | Cópia local do Three.js 0.185.1 e seus complementos |
| `scripts/` | Geração reproduzível do modelo simplificado do asteroide |
| `tests/` | Testes de regressão com o executor nativo do Node.js |
| `docs/` | Documentação do projeto e dos hacks |

A pasta `libs` foi preservada como dependência de terceiros. `itens/planet.blend` é material-fonte editável e não é carregado pelo navegador.

## Mundo

As medidas são unidades do jogo, sem correspondência física obrigatória com metros ou quilômetros.

| Corpo | Raio | Distância orbital ao Sol | Características |
| --- | ---: | ---: | --- |
| Sol Prime | 2.600 | 0 | Fonte central de luz, textura procedural e coroa |
| Ignis | 420 | 7.500 | Crosta vermelha emissiva e lua Piro |
| Oceanus | 850 | 18.000 | Oceanos, nuvens e lua Tritão |
| Kronos | 1.600 | 34.000 | Anel de 520 asteroides e luas Titanis/Fobos-X |

Dois cinturões contêm 850 e 1.150 asteroides, além de 450 rochas móveis fora desses cinturões. Somando o anel de Kronos, são 2.970 asteroides.

A nave começa em `(0, 50, 6200)`; o cargueiro fica em torno de `(0, 500, 5200)`. O mercado pode ser aberto a até 1.400 unidades do centro do cargueiro.

## Controles e navegação

| Tecla | Ação |
| --- | --- |
| W / S ou setas verticais | Arfagem: inclinar a nave |
| A / D ou setas horizontais | Guinada: virar lateralmente |
| Q / E | Rolagem |
| Espaço | Acelerar |
| Espaço + Shift, esquerdo ou direito | Turbo |
| X / B | Frear e dar ré |
| O | Ativar/desativar sincronização com o planeta próximo |
| G, segurado | Coletar amostras a até 32 unidades |
| C | Alternar câmera próxima, afastada e cockpit |
| H | Abrir/fechar ajuda |
| M | Abrir/fechar o mercado, quando próximo do cargueiro |

No cockpit, a câmera acompanha a direção e a rolagem da nave. O casco e os efeitos externos ficam ocultos para liberar a visão, pois o modelo não tem interior de cabine. Ao voltar à terceira pessoa, a câmera sai diretamente para fora do casco e a nave reaparece.

Sem aceleração manual, o voo tende a uma velocidade de cruzeiro de 16,5 unidades/s. A sincronização orbital zera esse movimento relativo e acompanha a translação do planeta; ainda é possível girar a nave. Ela exige proximidade de até 4,5 vezes o raio do planeta. A propulsão manual desativa a sincronização.

O radar usa os eixos da câmera para indicar esquerda/direita e informa a elevação do alvo em graus. Seleciona a amostra livre mais próxima; quando o estoque total está cheio, aponta para o cargueiro. Ele não filtra o alvo pelo contrato ativo nem pela cota de cada planeta.

Ajuda e mercado pausam a simulação. O laço também suspende a simulação enquanto a página está oculta ou a nave está morta. Perder o foco limpa as teclas pressionadas. Os atalhos de teste são descritos em [HACKS.md](HACKS.md).

## Coleta, estoque e regeneração

Cada planeta começa com 10 amostras, totalizando 30. O estoque inicial comporta **1 de cada planeta**, ou 3 no total. As cotas são independentes: vagas de Oceanus não permitem levar uma segunda amostra de Ignis.

Cada melhoria de estoque custa 250 créditos, acrescenta 1 vaga por planeta e aumenta o total em 3. O limite é 5 por planeta, 15 no total.

Uma amostra pode estar em três estados:

| Estado | Campos em CollectibleManager | Visibilidade e uso |
| --- | --- | --- |
| Livre | `collected=false, exhausted=false` | Visível e coletável |
| Guardada | `collected=true, exhausted=false` | Invisível; ocupa estoque e pode ser entregue |
| Entregue/esgotada | `collected=false, exhausted=true` | Invisível; aguarda regeneração |

Quando todas as amostras estão guardadas ou esgotadas, e existe pelo menos uma esgotada, começa uma contagem de 300 segundos de simulação. Ao terminar, somente as esgotadas reaparecem em novas posições. O estoque e as entregas já registradas em contratos são preservados. O tempo não avança com a simulação pausada.

## Contratos e compras

O mercado sorteia três ofertas. Havendo amostras disponíveis, ao menos uma oferta pede exatamente 1 unidade, em posição aleatória. As outras pedem de 1 a 3, sem ultrapassar as amostras não esgotadas daquele planeta. Amostras guardadas contam como disponíveis. Ofertas podem repetir planeta e quantidade.

Só é permitido um contrato ativo. O contrato separa:

- `quantity`: quantidade exigida;
- `delivered`: quantidade já entregue;
- `collected`: quantidade no estoque que ainda pode contribuir para a conclusão.

A entrega consome apenas as amostras necessárias daquele planeta e libera as vagas correspondentes. Um contrato de 3 unidades pode ser cumprido em três viagens com a capacidade inicial de 1 por planeta. **Não há pagamento parcial**: a recompensa é creditada uma única vez, na conclusão.

Cancelar libera a escolha de outra oferta e sorteia novos contratos. O estoque guardado é preservado; entregas anteriores não são devolvidas e o contrato cancelado não paga recompensa.

A recompensa segue `100 + quantidade × 100 + dificuldade × 150`, com dificuldade 0 para Ignis, 1 para Oceanus e 2 para Kronos.

| Compra | Custo | Efeito e limite |
| --- | ---: | --- |
| Motor | 350 | +9 à velocidade normal e +100 ao turbo por nível; até 8 níveis, com limites de 150 e 1.000 unidades/s |
| Tanque | 250 | +25 de combustível e abastecimento completo; até 4 níveis, de 40 a 140 |
| Casco | 300 | +20 à vida máxima e reparação de até 20; até 9 níveis, com limite de 200 de vida |
| Estoque | 250 | +1 vaga por planeta; até 5 de cada tipo |
| Conserto | 100 | Recupera até 10 de vida, sem ultrapassar a vida máxima |

A nave começa com 30 de vida, velocidade normal máxima de 80 e turbo de 200. Turbo consome 20 unidades de combustível por segundo; fora dele, o tanque recupera 18 por segundo.

## Persistência e morte

Somente os créditos são salvos em `localStorage`, na chave `explorador-estelar-creditos`. O armazenamento pertence à origem do site; trocar endereço ou porta pode produzir outro saldo.

| Situação | Resultado |
| --- | --- |
| Recarregar a página | Preserva créditos; recria mundo, estoque, contrato, melhorias e estado dos hacks |
| Concluir contrato ou comprar melhoria | Atualiza e salva os créditos |
| Morrer | Zera créditos, contrato, estoque e melhorias; desliga turbo infinito |
| Clicar em reiniciar após morrer | Recarrega a cena já com o saldo zerado |

Não existe salvamento completo de partida. Não há checkpoints de renascimento nos planetas.

## Renderização e técnicas de Computação Gráfica

| Conceito | Aplicação no código |
| --- | --- |
| Transformações geométricas | Translação, escala e rotação de naves, planetas, luas e cristais |
| Hierarquia de cena | Grupos orbitais carregam planetas; luas e amostras herdam transformações |
| Vetores e quaternions | Direção de voo, distância, orientação da câmera e sincronização orbital |
| Produto escalar | Projeção da direção do alvo nos eixos da câmera para o radar |
| Projeção e rasterização | PerspectiveCamera e WebGLRenderer |
| Visibilidade | Buffer de profundidade logarítmico, orientação de faces e descarte das instâncias fora do campo da câmera |
| Iluminação | Luz pontual no Sol, ambiente e iluminação por imagem do céu |
| Materiais | MeshStandardMaterial, rugosidade, metalicidade, emissão e materiais básicos para efeitos |
| Texturização | Mapas UV, mapas PBR embutidos nos GLBs e texturas por Canvas |
| Transparência | Nuvens, atmosfera, halos, escudo e partículas |
| Sombras | Mapas de sombra da luz pontual; planetas, luas e naves projetam sombras |
| Animação | Tempo decorrido para voo e rotações; taxas orbitais históricas usam 60 FPS como referência |
| Colisão | Aproximação por esferas; não há colisão por triângulo da malha |

A iluminação solar usa `lightDecay: 0` para permanecer legível na escala do cenário. Órbitas, dimensões, materiais e voo são escolhas de jogo, sem simulação astronômica ou gravitacional física. Picking por clique e ray tracing completo não estão implementados.

O efeito de velocidade usa 240 segmentos finos com brilho decrescente na cauda. Seu volume acompanha a câmera e se adapta ao campo de visão e à proporção da tela, inclusive no turbo de 1.000 unidades/s. Os rastros seguem o fluxo oposto ao voo, ficam quase invisíveis em cruzeiro e aumentam gradualmente com a velocidade. O centro da tela recebe menos brilho; o teste de profundidade permite que objetos próximos ocultem os rastros atrás deles. É um auxílio visual de movimento, sem simulação física de poeira.

### Asteroides e desempenho

As rochas usam dois lotes `InstancedMesh`. Até 64 asteroides a menos de 1.200 unidades da nave usam a geometria original de 10.976 triângulos; os demais usam 822 triângulos. Antes de preencher os lotes, o jogo verifica cada esfera contra o volume visível da câmera.

O LOD mantém materiais e UVs. Como preserva os buffers originais e adiciona índices simplificados, seu arquivo pode ser maior que o original: a redução é de triângulos desenhados, não de tamanho em disco.

As rochas recebem sombras, mas não projetam sombras nos seis lados do mapa da luz pontual. Colisões usam as posições das entidades, independentemente do LOD escolhido. O limite de pixel ratio do renderizador é 2.

## Recursos, alternativas de carregamento e autoria

| Arquivo/recurso | Uso |
| --- | --- |
| `itens/Spaceship-HY-21.glb` | Nave importada com mapas PBR embutidos; metadados identificam JJ_gameasset / Jungle Jim |
| `itens/asteroid.glb` | Rocha original com materiais e texturas embutidos |
| `itens/asteroid-lod.glb` | Derivação simplificada gerada pelo script do projeto |
| `itens/planet-textured.glb` | Geometria importada de Ignis |
| `itens/planet.blend` | Fonte Blender preservada para edição |
| `assets/planets/planet_vermelho.png` | Cor de Ignis |
| `assets/planets/planet_vermelho_emissive.png` | Emissão de Ignis |
| `assets/planets/planet_agua.png` | Superfície de Oceanus |
| `assets/planets/planet_anel.png` | Superfície de Kronos |
| `assets/planets/moon_hd.png` | Superfície das luas |
| `assets/background/space_bg.jpg` | Fundo esférico e mapa de ambiente |
| Texturas procedurais | Sol, nuvens, halos e fuselagem da nave alternativa |

A nave mantém uma alternativa procedural enquanto o GLB carrega ou se falhar. Ignis mantém uma esfera texturizada até seu modelo carregar. Oceanus e Kronos usam esferas; o anel de Kronos é construído pelo AsteroidField. Se o LOD não carregar, as rochas podem usar a geometria original; se o modelo original falhar, há uma geometria simples alternativa.

Modelos e imagens externos não são apresentados como integralmente autorais. Cargueiro, distribuição dos corpos e das rochas, cristais, interface, integração das mecânicas, efeitos e áudio sintetizado são construídos pelo código.

Fontes registradas no material de desenvolvimento fornecido pelo autor: [BlenderSwap](https://blendswap.com/blend/32435) e [Grab3D — Asteroid](https://grab3d.com/models/sci-fi/asteroid/). Esses registros não identificam individualmente a origem e a licença de todas as imagens. Para a apresentação acadêmica, associe as edições de textura aos respectivos arquivos de origem e exemplos de antes/depois.

## Manutenção e validação

Execute os comandos do [README](../README.md) a partir da raiz do repositório. A suíte atual contém 24 testes de regressão, incluindo:

- ofertas aleatórias, estoque por planeta, entregas parceladas e cancelamento;
- regeneração, saldo persistido e reinício;
- sincronização orbital, radar e câmera;
- cobertura dos rastros nas bordas, direção do fluxo e transição de brilho no turbo;
- rotações equivalentes a 30, 60 e 144 FPS;
- manutenção dos efeitos da nave com o GLB;
- iluminação, LOD, instanciamento e colisões;
- caminhos dos recursos, botões do mercado e pausa do laço principal.

Os testes usam a cópia local de Three.js e simulam DOM/carregadores quando necessário. Não comprovam aparência, áudio real, compatibilidade de GPU ou taxa de quadros no navegador.

Para uma conferência manual, abra a cena, verifique os três planetas, alterne as câmeras, teste coleta normal e entregas parceladas, abra/feche os menus e acompanhe erros de carregamento no console. Use os [roteiros de hacks](HACKS.md#roteiros-de-demonstração) para acelerar a demonstração; teste a coleta normal antes do hack 9, pois ele amplia a capacidade.

### Limpeza realizada

Foram removidos 33 arquivos sem uso, somando aproximadamente 89,73 MiB: extrações antigas em `assets/extracted`, mapas externos duplicados da nave, imagens planetárias substituídas, cubemap/HDRI não carregados e um antigo apontador de `node_modules/three` para um caminho Linux.

Também saíram os geradores procedurais de planetas/rochas substituídos por recursos atuais, a antiga implementação de anel de gelo, campos e estilos de checkpoints/vitória e variáveis de câmera sem uso. As notificações continuam ativas com nomes genéricos; o som de sincronização orbital também foi preservado.

O arquivo Blender, as dependências locais, os testes, o gerador de LOD e os modelos usados foram mantidos. A limpeza está restrita à pasta `trabalho`.
