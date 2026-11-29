# Explorador Estelar

Jogo de exploração espacial em Three.js, desenvolvido para o trabalho final de Computação Gráfica. Pilote uma nave, colete amostras, entregue contratos ao cargueiro e compre melhorias.

## Executar

Na raiz do repositório, com Python instalado:

```sh
python -m http.server 8000 --directory trabalho
```

Abra http://localhost:8000. A biblioteca e os recursos são locais; não é necessário instalar pacotes para jogar. O navegador precisa suportar WebGL 2 e import maps. Em Linux/macOS, pode ser necessário usar `python3`.

## Mundo e progressão

- Sol Prime: raio 2.600; luz pontual, textura procedural e coroa.
- Ignis: raio 420, distância orbital 7.500, lua Piro.
- Oceanus: raio 850, distância orbital 18.000, nuvens e lua Tritão.
- Kronos: raio 1.600, distância orbital 34.000, anel de 520 asteroides e luas Titanis/Fobos-X.
- Dois cinturões somam 2.000 asteroides; outros 450 percorrem o espaço.
- São 10 amostras por planeta, 30 no total. O estoque começa com 3 espaços (1 amostra de cada planeta). Cada melhoria de estoque custa 250 créditos e adiciona 1 espaço por planeta, até 5 de cada tipo e 15 no total.
- As amostras entregues ficam esgotadas. Quando não há mais amostras livres, a regeneração começa e dura 5 minutos de simulação. Ela repõe as esgotadas em novas posições e preserva as que estão guardadas.
- O jogo continua após a coleta, sem uma tela de vitória final.
- Colisões com Sol, planetas, luas e asteroides causam dano. A morte zera estoque, créditos, contrato e melhorias; o botão de reinício recarrega a cena.
- Mercado e ajuda pausam a simulação. Perder o foco limpa as teclas pressionadas.

## Mercado

Aproxime-se a até 1.400 unidades do centro do cargueiro e pressione M.

São sorteadas três ofertas, com pelo menos uma de **1 unidade** em posição aleatória. Só participam planetas que ainda têm amostras disponíveis, incluindo as guardadas; a quantidade solicitada não excede esse total.

É possível fazer **entregas parceladas**. Exemplo: em um contrato de 3 unidades com estoque de 1, faça três viagens e entregue uma por vez. A interface separa amostras entregues e amostras no estoque. O pagamento integral ocorre apenas ao concluir, uma única vez.

O botão **Cancelar contrato** libera a escolha de outro contrato. Amostras já entregues não são devolvidas e não há pagamento pelo contrato cancelado; amostras ainda no estoque são preservadas.

Melhorias disponíveis: motor, tanque de turbo, casco, capacidade do estoque (mais 1 amostra por planeta por melhoria, até 5 de cada tipo) e conserto de 10 pontos de vida. Créditos são armazenados localmente e zerados na morte; recarregar a página manualmente preserva somente os créditos, não o restante da partida.

## Controles

| Tecla | Ação |
| --- | --- |
| W / S ou setas verticais | Inclinar a nave |
| A / D ou setas horizontais | Girar para os lados |
| Q / E | Rolagem |
| Espaço | Acelerar |
| Espaço + Shift | Turbo |
| X / B | Frear e dar ré |
| O | Sincronizar com o deslocamento do planeta próximo, zerando o movimento relativo |
| G, segurado | Coletar amostra a até 32 unidades |
| C | Alternar câmera próxima, afastada e cockpit |
| H | Abrir/fechar ajuda |
| M | Abrir/fechar mercado próximo ao cargueiro |

A propulsão manual desativa a sincronização orbital. O radar indica direção horizontal e elevação em relação à visão da câmera. Com o estoque cheio, orienta o retorno ao cargueiro.

Atalhos de teste: **9** amplia o estoque e preenche até 5 amostras disponíveis por planeta; **0** limpa o estoque e reativa amostras; **5** adiciona 1.000 créditos; **8** alterna turbo infinito.

## Recursos e autoria

O projeto combina conteúdo procedural, composição própria e modelos/imagens externos. Não se atribui autoria integral aos recursos importados.

- `Spaceship-HY-21.glb`: modelo externo com UVs, cor, normal, emissão e metalicidade/rugosidade embutidos. Os metadados identificam **JJ_gameasset / Jungle Jim**. Os arquivos `hull_diffuse.png` e `hull_normal.png` correspondem aos mapas embutidos.
- `asteroid.glb`: modelo externo exportado do Blender, com mapas PBR embutidos. A distribuição, as cores das instâncias e as colisões são definidas pelo jogo.
- `planet-textured.glb`: geometria importada usada em Ignis, com a textura local `planet_vermelho.png`. Oceanus e Kronos usam esferas e os mapas `planet_agua.png` e `planet_anel.png`.
- `moon_hd.png` e `space_bg.jpg`: imagens externas utilizadas nas luas e no fundo.
- `TextureGenerator.js`: geração por Canvas de Sol, nuvens, halos e materiais procedurais alternativos. Existem outros geradores no arquivo que não são usados na cena atual.
- Cargueiro, cristais, órbitas, estrelas, efeitos de propulsão/escudo, interface e integração das mecânicas são construídos pelo código do projeto. O áudio é sintetizado com Web Audio.

Fontes registradas no material de desenvolvimento fornecido pelo autor: [BlenderSwap](https://blendswap.com/blend/32435) e [Grab3D — Asteroid](https://grab3d.com/models/sci-fi/asteroid/). Para demonstrar edições próprias de imagens na apresentação, acrescente exemplos de antes/depois e a origem específica de cada imagem.

## Técnicas de Computação Gráfica

- Translação, escala, rotação local e hierarquia de planetas/luas/amostras.
- Vetores, distâncias, quaternions, produto escalar e colisões aproximadas por esferas.
- Câmera em perspectiva, projeção, rasterização WebGL, antialiasing e profundidade logarítmica.
- Materiais PBR, texturas UV, normal maps importados, transparência e emissão.
- Luz pontual central, ambiente, reflexão do céu e sombras dos planetas, luas e naves. A atenuação solar é estilizada (`lightDecay: 0`) para a escala do jogo; não é uma simulação física de luminosidade astronômica.
- Animações usam tempo decorrido; parâmetros orbitais antigos são convertidos tomando 60 FPS como referência.
- Picking 3D e ray tracing completo não fazem parte da implementação.

## Desempenho e testes

Os asteroides são desenhados em dois lotes com `InstancedMesh`, com descarte individual fora da câmera. Até 64 rochas a menos de 1.200 unidades usam o modelo original de 10.976 triângulos; as demais usam `asteroid-lod.glb`, com 822 triângulos. As rochas recebem sombras, mas não geram os seis mapas de sombra da luz pontual. A geometria original é preservada.

Para reproduzir a versão simplificada:

```sh
node trabalho/scripts/build-asteroid-lod.mjs
```

Para os testes de regressão (Node.js 22 ou superior):

```sh
npm --prefix trabalho test
```

Os testes usam a mesma cópia local de Three.js do navegador, sem dependências adicionais. Cobrem contratos, entregas, cancelamento, regeneração, reinício, radar, animações, efeitos, recursos e instanciamento. Não substituem a avaliação visual ou a medição de FPS no navegador.
