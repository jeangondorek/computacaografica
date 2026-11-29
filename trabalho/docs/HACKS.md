# Hacks e atalhos de teste

Estes atalhos são recursos intencionais de demonstração do Explorador Estelar. Estão habilitados no código do jogo, sem console, senha ou opção de ativação. Funcionam com os números da fileira superior e do teclado numérico, quando a página recebe o teclado.

## Referência rápida

| Tecla | Efeito | Como desfazer |
| --- | --- | --- |
| **5** | Adiciona 1.000 créditos e salva o saldo | Gastar os créditos ou reiniciar a progressão pela morte; F5 não apaga o saldo |
| **8** | Alterna turbo infinito | Pressionar 8 novamente, recarregar ou morrer |
| **9** | Amplia o estoque para 5 por planeta e guarda até 5 amostras disponíveis de cada tipo | 0 esvazia, mas mantém a capacidade; recarregar ou morrer restaura a capacidade inicial |
| **0** | Esvazia o estoque e reativa todas as amostras, inclusive as já entregues | Não há desfazer; use 9 para preencher novamente com a capacidade máxima |

## 5 — Créditos

Cada evento de teclado acrescenta 1.000 ao saldo. Pode ser usado repetidamente; manter a tecla pressionada pode adicionar vários milhares pela repetição automática do teclado.

O saldo é persistido imediatamente na chave `explorador-estelar-creditos` do `localStorage`. Se o mercado estiver aberto, ele é atualizado. O hack não compra melhorias, não conclui contratos e não muda a vida por si só.

**Recarregar a página preserva esses créditos**, assim como preserva os obtidos em contratos. A morte zera ambos.

Implementação: evento em [main.js](../src/main.js) e método `MarketManager.addTestCredits()` em [MarketManager.js](../src/entities/MarketManager.js).

## 8 — Turbo infinito

Alterna `ShipControls.infiniteBoost`. Para usar o turbo, continue segurando **Espaço + Shift**. Enquanto ativado, o turbo não consome combustível e pode funcionar mesmo com o tanque vazio.

Não aumenta a velocidade máxima, não compra motor, não reabastece instantaneamente e não dá invulnerabilidade. A velocidade permanece limitada pelo motor atual. Ao soltar o turbo, a recarga normal continua funcionando.

O HUD mostra **TURBO INFINITO ATIVO** enquanto a nave está efetivamente usando turbo. Fora dessa condição, o aviso não fica visível, mesmo com o hack habilitado. Segurar 8 não alterna repetidamente, porque o código ignora eventos de repetição.

Implementação: `onKeyDown()` e `update()` em [ShipControls.js](../src/controls/ShipControls.js).

## 9 — Preencher e ampliar estoque

Aumenta gratuitamente a capacidade para **5 de cada planeta, 15 no total** e coleta amostras livres até completar a cota de cada tipo.

O limite considera as amostras que já estavam guardadas. Pressionar novamente não ultrapassa 5 de cada planeta. Amostras esgotadas por entregas **não são recriadas** por esse hack; se não houver unidades livres suficientes, o estoque fica abaixo de 15. A notificação informa quantas foram adicionadas nessa utilização.

A coleta sincroniza o progresso do contrato ativo, mas não realiza a entrega nem paga recompensa. Ainda é necessário abrir o mercado e entregar. A capacidade máxima permanece até recarregar ou morrer, inclusive se o estoque for esvaziado com 0.

Implementação: `Game.activateCollectionHack()` em [main.js](../src/main.js) e `CollectibleManager.fillHackStock()` em [Collectible.js](../src/entities/Collectible.js).

## 0 — Limpar estoque e reativar amostras

Executa as seguintes mudanças:

- retira todas as amostras do estoque e zera as contagens por planeta;
- marca todos os cristais como livres e visíveis, inclusive os esgotados;
- cancela o temporizador de regeneração;
- mantém a capacidade atual, créditos e melhorias;
- mantém o contrato ativo e suas entregas parciais já registradas;
- atualiza a quantidade guardada que pode ser entregue ao contrato.

Não sorteia novas posições para as amostras. Este é um reset de recursos para demonstração, diferente da regeneração normal de cinco minutos.

Como preserva entregas parciais e reativa cristais entregues, permite reutilizar recursos artificialmente. Isso é um efeito do atalho de teste, não uma regra da progressão normal. Segurar a tecla não repete a ação automaticamente.

Implementação: evento em [main.js](../src/main.js) e `CollectibleManager.clearCollectedSamples()` em [Collectible.js](../src/entities/Collectible.js).

## Roteiros de demonstração

### Mostrar mercado e melhorias rapidamente

1. Inicie a cena e pressione M: a nave começa perto o suficiente do cargueiro.
2. Pressione 5 para obter 1.000 créditos.
3. Compre uma melhoria e confira o saldo e o novo limite.
4. Pressione 9 para preencher o estoque.
5. Aceite uma oferta e entregue as amostras para mostrar a recompensa.

Os hacks 5, 9 e 0 também atualizam o mercado se ele estiver aberto. A pausa do menu não impede esses eventos de teclado.

### Mostrar entrega parcelada com a capacidade inicial

1. Recarregue a página para voltar à capacidade de 1 por planeta. Não use 9.
2. Abra o mercado e procure uma oferta de 2 ou 3 unidades. Se todas pedirem 1, aceitar e cancelar uma oferta sorteia novas opções.
3. Aceite o contrato, colete uma amostra do planeta solicitado e volte para entregar.
4. Confira que a entrega parcial libera a vaga e ainda não paga créditos.
5. Repita até concluir; o pagamento deve ocorrer apenas na última entrega.

O hack 9 é inadequado para demonstrar a limitação inicial porque amplia o estoque.

### Mostrar cancelamento

1. Aceite um contrato de mais de uma unidade e faça uma entrega parcial.
2. Guarde outra amostra, sem entregá-la.
3. Clique em **Cancelar contrato** no mercado.
4. Confira que o estoque guardado continua disponível, a parcela anterior não retorna e nenhum pagamento é creditado.
5. Escolha uma nova oferta.

### Demonstrar voo prolongado e recuperar recursos

1. Feche os menus e pressione 8.
2. Segure Espaço + Shift para voar sem gastar combustível.
3. Pressione 8 novamente para voltar ao consumo normal.
4. Use 0 seguido de 9 quando precisar reativar todos os recursos e preencher o estoque novamente.

## Limites e cuidados ao apresentar

Os hacks não teleportam a nave, não concedem invulnerabilidade e não dispensam a proximidade do cargueiro para negociar. O atalho **O** é uma mecânica normal de sincronização orbital, não um hack; **C**, **H** e **M** também são controles normais.

Não há um interruptor global de modo de teste. Para uma demonstração de progressão normal, evite os atalhos numéricos. Recarregar restaura a capacidade, contratos, melhorias e turbo infinito, mas preserva créditos: não equivale a zerar toda a partida.

A simulação pausada não bloqueia todos os atalhos. Evite usá-los na tela de morte, pois os eventos continuam registrados e o hack 5 pode voltar a alterar o saldo após o reset. Os efeitos descritos aqui se referem ao uso durante uma partida.
