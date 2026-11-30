# Runbook: chamada (presença) e faltas

Eventos: `presenca_pendente`, `faltas_elevadas`

## presenca_pendente
**Categoria:** processo_operacional · **Severidade padrão:** média

**Sintoma:** num dia dos últimos 7, sem contar hoje e feriados, houve reservas confirmadas, mas **nenhuma** delas tem presença registrada. Na aba `Presencas`, essas reservas não têm linha ou estão como `PENDENTE`. A chamada não foi feita.

**Por que importa**
- Sem chamada, não dá para medir faltas nem identificar quem reserva e não vai.
- O indicador de presença do painel fica errado.

**Causas**
1. O responsável pela turma não fez a chamada no Painel Administrativo (ausência, troca de professor).
2. A chamada foi feita em papel e não foi lançada.
3. Erro ao salvar a lista. Ver **Execuções** do Apps Script, função `salvarListaPresenca` ou `atualizarPresencaAdmin`.

**Ação**
- Avisar a coordenação para lançar a chamada pelo painel (na aba Dia a dia, uma chamada por dia).
- Fechar o incidente quando a chamada for lançada.

## faltas_elevadas
**Categoria:** processo_operacional · **Severidade padrão:** média

**Sintoma:** nos últimos 7 dias, mais de **30%** das reservas com chamada ficaram como `NAO COMPARECEU`. O cálculo só vale com pelo menos 10 reservas com chamada.

**Por que importa:** cada falta é uma vaga que outra pessoa poderia ter usado. O objetivo do sistema é "fazer a vaga chegar a quem vai treinar".

**Ação**
1. Conferir no painel se as faltas se concentram em algum horário ou turma (por exemplo, a primeira aula da manhã).
2. Sugerir à coordenação:
   - lembrete por e-mail na véspera;
   - política de faltas, como bloquear novas reservas por 1 semana depois de 2 faltas;
   - cancelamento pelo próprio usuário (proposta do AgendaFit).
3. É um alerta de gestão, não um defeito técnico. Fechar o incidente com a decisão tomada.
