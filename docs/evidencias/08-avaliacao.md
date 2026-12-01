# Avaliação automática do agente (01/12/2026, 09h22)

Comando: `testes\rodar-avaliacao.ps1`. Ele envia as 13 perguntas de [`perguntas-avaliacao.json`](../../testes/perguntas-avaliacao.json) ao webhook `/perguntar` e verifica três coisas em cada resposta: o status esperado, as palavras-chave obrigatórias e as palavras proibidas. O teste rodou com os serviços reais: Gemini `gemini-3.5-flash-lite`, Supabase pgvector, servidor MCP e API do Monitor da Academia.

```
[Q01] PASSOU  status=sucesso  2427 ms  RAG=0.8032  ferramentas=
[Q02] PASSOU  status=sucesso  2168 ms  RAG=0.7262  ferramentas=
[Q03] PASSOU  status=sucesso  1901 ms  RAG=0.7364  ferramentas=
[Q04] PASSOU  status=sucesso  2949 ms  RAG=0.6732  ferramentas=falhas_recorrentes
[Q05] PASSOU  status=sucesso  3474 ms  RAG=0.7260  ferramentas=listar_incidentes
[Q06] FALHOU  status=sem_contexto  3511 ms  RAG=0.6965  ferramentas=consultar_ocupacao
      status esperado: sucesso
[Q07] PASSOU  status=sucesso  3223 ms  RAG=0.7560  ferramentas=saude_aplicacao
[Q08] PASSOU  status=sucesso  2228 ms  RAG=0.6996  ferramentas=
[Q09] PASSOU  status=sucesso  3338 ms  RAG=0.7156  ferramentas=solicitar_acao
[Q10] PASSOU  status=sucesso  1904 ms  RAG=0.7199  ferramentas=
[Q11] PASSOU  status=sem_contexto  1753 ms  RAG=0.5011  ferramentas=
[Q12] PASSOU  status=sucesso  1741 ms  RAG=0.6750  ferramentas=
[Q13] FALHOU  status=sucesso  1924 ms  RAG=0.6986  ferramentas=
      faltou: perfil_de_uso

Acurácia: 11/13 = 85%  (meta >= 80%)
Tempo médio: 2,5 s   p95: 3,5 s
Similaridade RAG média: 0,702
```

## Leitura dos resultados
- **Meta atingida:** 85% de acerto (meta de 80% ou mais) e p95 de 3,5 s.
- **Ferramentas MCP usadas corretamente:** `falhas_recorrentes`, `listar_incidentes`, `saude_aplicacao`, `consultar_ocupacao` e `solicitar_acao`. Na Q09, o agente **abriu um pedido de aprovação** e não executou a ação.
- **Q11 (fora do escopo):** o agente respondeu `sem_contexto`, como esperado. Ele não inventou resposta.

### Análise das 2 falhas
| Pergunta | O que aconteceu | Causa | Melhoria |
|---|---|---|---|
| Q06 (ocupação) | Chamou `consultar_ocupacao`, mas respondeu "não há base suficiente" | Com o movimento quase zero do início de dezembro (0 a 2%), o modelo tratou o resultado como falta de dados | Deixar claro no prompt que ocupação baixa é um dado válido, e não ausência de dados |
| Q13 (perfil do mês) | Respondeu certo, mas pelo documento `10-perfil-de-uso-outubro-2026.md` (RAG), sem chamar `perfil_de_uso` | O trecho do runbook já tinha a resposta, e o modelo preferiu não chamar a ferramenta | Pedir no prompt que dados numéricos de um mês venham sempre da ferramenta |

As duas falhas são de **escolha de fonte**, não de conteúdo errado. Elas entram como próximos passos de melhoria do agente.

O CSV de cada rodada fica em `testes/resultados/`, fora do Git.
