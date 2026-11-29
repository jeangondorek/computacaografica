# Explorador Estelar

Jogo de exploração espacial para o trabalho final de Computação Gráfica, feito com JavaScript e Three.js. Pilote uma nave, colete amostras de três planetas, entregue contratos ao cargueiro e compre melhorias.

## Executar

Na raiz do repositório, com Python instalado:

```sh
python -m http.server 8000 --directory trabalho
```

Abra [http://localhost:8000](http://localhost:8000). No Linux/macOS, use `python3` se necessário ou execute `bash trabalho/run.sh`. O script aceita uma porta: `bash trabalho/run.sh 8080`.

O navegador precisa suportar WebGL 2 e import maps. Use o servidor HTTP: abrir o HTML diretamente pelo explorador de arquivos pode bloquear módulos e recursos. Three.js e os recursos do jogo estão na pasta; não é necessário executar `npm install`.

## Documentação

- [Projeto](docs/PROJETO.md): regras, controles, arquitetura, recursos, técnicas de Computação Gráfica, manutenção e limitações.
- [Hacks e atalhos de teste](docs/HACKS.md): teclas 5, 8, 9 e 0, efeitos exatos, persistência e roteiros de demonstração.

## Começar a jogar

1. Pressione **M** próximo ao cargueiro para escolher um contrato. Há pelo menos uma oferta de 1 unidade quando existem amostras disponíveis.
2. Voe com **Espaço**, manobre com **WASD** e use **Espaço + Shift** para turbo.
3. Segure **G** próximo de uma amostra para coletá-la.
4. Retorne ao cargueiro e entregue. Contratos maiores aceitam entregas parceladas; também podem ser cancelados.
5. Use os créditos para melhorar a nave. **H** abre a ajuda e pausa a simulação.

O estoque começa com 1 vaga por planeta, 3 no total. Créditos sobrevivem ao recarregamento da página; a morte zera a progressão.

## Verificação e geração do LOD

Com Node.js 22 ou superior, a partir da raiz do repositório:

```sh
npm --prefix trabalho test
node trabalho/scripts/build-asteroid-lod.mjs
```

No PowerShell, se a política de execução bloquear `npm.ps1`, use `npm.cmd --prefix trabalho test`.

O segundo comando recria `itens/asteroid-lod.glb`; ele já está incluído e não precisa ser gerado para jogar. Os testes usam a biblioteca local e não precisam de instalação adicional.
