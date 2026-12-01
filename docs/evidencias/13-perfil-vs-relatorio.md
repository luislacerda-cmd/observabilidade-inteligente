# Perfil de uso automático × relatório manual (outubro/2026)

Em 06/11/2026 a professora da academia enviou à coordenação um relatório de utilização de outubro, montado à mão a partir da planilha. Em 01/12/2026 o Monitor da Academia (`perfilDeUso_('2026-10')`, função `testarPerfil`) calculou o mesmo perfil automaticamente, lendo a planilha de histórico **só para leitura** e sem nomes (só contagens).

| Indicador | Relatório manual | Monitor automático |
|---|---|---|
| Presenças no mês | 190 | **190** |
| Pessoas diferentes | 50 (26 alunos, 24 colaboradores) | **50 (26 + 24)** |
| Dias com uso | 19 | **19** |
| Idas por pessoa | 2,2 alunos / 5,6 colaboradores | **2,2 / 5,6** |
| Foram uma única vez | 58% / 29% | **58% / 29%** |
| Reservas com menos de 1 h de antecedência | 73% / 31% | **73% / 32%** |
| Horários de pico | 14h e 17h (alunos), 18h30 (colaboradores) | **14h e 17h (19 cada); 18h30 (83, média de 4,6 por aula)** |
| Dia de maior movimento | — | quinta-feira (59) |

A única diferença (31% × 32%) é de arredondamento ou de algum ajuste manual na planilha.

## Critério
O relatório manual conta como presença cada **reserva confirmada**. O monitor usa o mesmo critério e só desconta as reservas que a chamada marcou como "não compareceu". Ele também informa em quantas reservas a chamada foi registrada.

## Problemas de dados que o monitor revelou
O primeiro cálculo deu 0 presenças, porque lia apenas a chamada. A investigação, com a função `diagnosticarFontes`, que mostra só cabeçalhos e contagens, encontrou:

| Achado | Valor | Impacto |
|---|---|---|
| Reservas confirmadas de outubro com chamada registrada | **0 de 190 (0%)** | Não dá para medir faltas reais de outubro |
| Chamadas de **novembro** gravadas na aba `Presencas_2026_10` | **45** | O fechamento mensal arquivou registros na aba do mês errado |
| Linhas vazias na aba `Presencas_2026_10` | **138** | Aba inflada; contagens por linha ficam erradas |
| Cabeçalho duplicado | `ID RESERVA` aparece 2 vezes em `Presencas_2026_10` | Leituras por nome de coluna podem pegar a coluna errada |

O monitor só aponta esses problemas: a planilha de produção **não foi alterada**, e a correção fica com a equipe responsável pelo fechamento mensal. Desde então, o perfil passou a trazer os blocos `chamada` (cobertura) e `qualidade_dados`. Além disso, o monitor procura a chamada em todas as abas `Presencas_*` do ano, pela data, e agrupa setores e turmas escritos de formas diferentes, como "Coordenação" e "COORDENAÇÃO".
