# Indicadores e metas (SLOs)

## 1. Indicadores da aplicação monitorada (Academia)
Medidos pelo Monitor da Academia a cada 15 min e enviados no heartbeat.

| Indicador | Como é medido | Meta |
|---|---|---|
| Disponibilidade do agendamento | sondas com HTTP 200 / total de sondas | ≥ 99% em dias letivos |
| Latência do agendamento | tempo para abrir a página `/exec` (`latencia_ms`) | < 8 s; alerta acima disso |
| Ocupação do dia | reservas confirmadas / capacidade ativa do dia | acompanhar (sem meta fixa) |
| Presença (7 dias) | COMPARECEU / (COMPARECEU + NAO COMPARECEU) | ≥ 70% (faltas até 30%) |
| Chamada em dia | dias com reserva e chamada registrada | 100% |
| Cancelamentos (7 dias) | reservas com Status CANCELADA | acompanhar |
| Cota de e-mail | `MailApp.getRemainingDailyQuota()` | ≥ 20 envios restantes |
| Falha silenciosa | horas sem agendamento novo em dia letivo | < 24 h |

## 2. Indicadores do próprio fluxo de monitoramento (n8n + IA)
| Indicador | Como é medido | Meta |
|---|---|---|
| Taxa de sucesso das execuções | execuções com status `sucesso` / total (tabela `execucoes`) | ≥ 95% |
| Falhas | execuções com status `falha`, por fluxo e por dia | ≤ 2 por dia |
| Tempo de resposta do agente | `duracao_ms` médio e percentil 95 | média < 15 s, p95 < 30 s |
| Qualidade da recuperação (RAG) | similaridade média do melhor trecho (`rag_top_score`) | ≥ 0,65 |
| Respostas sem contexto | status `sem_contexto` / total do agente | ≤ 15% |
| Satisfação | 👍 / (👍 + 👎) nos botões do Telegram | ≥ 80% |
| Acurácia no conjunto de avaliação | perguntas de teste com as palavras-chave esperadas na resposta | ≥ 80% |
| Incidentes alta/crítica abertos | tabela `incidentes` | nenhum aberto há mais de 24 h |
| MTTR (tempo médio para resolver) | média de (resolvido_em − criado_em) | < 24 h |
| Heartbeat do monitor | último heartbeat recebido | há menos de 30 min |

## Onde ver
- Comando `/metricas` no bot do Telegram.
- Painel web servido pelo n8n em `/webhook/painel`.
- Boletim diário automático às 8h no Telegram, escrito pela IA.
- Ferramentas MCP:
  - `indicadores_fluxo` (saúde do monitoramento);
  - `saude_aplicacao` (saúde da Academia agora);
  - `consultar_ocupacao` (turmas, vagas e presença).
