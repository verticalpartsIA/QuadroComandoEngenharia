# Tela De→Para com foto clicável — desenho curto

- **Aprovado pelo Gelson em 2026-11-30** ("Sim, construa"), sobre o desenho mostrado antes: aviso, resposta grande com
  a situação, diagrama em linha, foto real com toque no borne e "Resumo para bancada".
- **Complementa** `2026-11-30-telas-producao-quadro-design.md`, que deixou de fora a foto clicável e o diagrama em linha.
- **Primeira prova:** o conector CN2 da placa MCB.

## O que entra
- Foto da peça por componente, com um ponto por borne marcado pelo administrador. Tocar no ponto abre o borne.
- A foto só chega ao técnico depois de publicada. Mudar um ponto ou trocar a foto despublica; trocar a foto apaga os pontos.
- Armazenamento privado próprio para as fotos de peças, separado das fotos de conferência.
- Rótulo gravado na peça por borne (a busca acha pela posição ou pelo rótulo).
- Resposta em cartão (verde quando confirmada) e diagrama em linha, um por ramo: linha cheia confirmada, tracejada não.
- Resumo para bancada **gerado das ligações cadastradas**: destinos agrupados, dados do fio e a continuação de cada
  destino, trecho por trecho, dizendo de onde cada um sai. Nada é redigido livremente.
- A ferramenta de carga aceita acrescentar bornes a componente que já está no banco.

## Regras que continuam
Técnico só recebe ligação confirmada; ramo oculto avisa "Caminho incompleto", inclusive no resumo.

## Abordagens
- **Pontos sobre a foto (escolhida):** vale para qualquer peça, com a foto real. Exige marcar cada borne uma vez.
- Desenhar cada peça à mão: não é a peça real e não escala.

## Ordem de ativação
A migração vai ao banco **antes** do merge: sem as tabelas novas, todas as telas de Produção falham ao carregar.
