# Runbook: estrutura da planilha, cota de e-mail e erros do Apps Script

Eventos: `estrutura_invalida`, `cota_email_baixa`, `erro_execucao`

## estrutura_invalida
**Categoria:** falha_aplicacao · **Severidade padrão:** crítica

**Sintoma:** está faltando uma aba (`Reservas`, `Presencas`, `Horarios`, `Alunos`, `Colaboradores`, `Feriados`) ou um cabeçalho obrigatório.

**Impacto:** o `Código.gs` procura as colunas **pelo nome do cabeçalho**. Sem `TIPO USUARIO`, `INICIO`, `FIM`, `CAPACIDADE` ou `ATIVO`, a função `getHorarios` lança "A aba Horarios não possui todos os cabeçalhos necessários" e **ninguém consegue agendar**.

**Causas**
- Alguém renomeou uma coluna (por exemplo "Capacidade máx.") ou uma aba (por exemplo "Horários" com acento).
- Alguém inseriu uma linha acima do cabeçalho.

**Correção**
1. Abrir a aba indicada no alerta e restaurar o nome exato do cabeçalho ou da aba.
2. Se não souber o nome original, usar **Arquivo > Histórico de versões** da planilha.
3. Proteger a linha de cabeçalho: **Dados > Proteger páginas e intervalos**, permitindo edição só para a TI.

## cota_email_baixa
**Categoria:** limite_plataforma · **Severidade padrão:** alta

**Sintoma:** a cota diária de e-mail do Google (`MailApp.getRemainingDailyQuota`) está abaixo de 20.

**Impacto:**
- Ao zerar a cota, o `enviarEmailConfirmacaoAgendamento` falha. A reserva é gravada, mas o usuário **não recebe confirmação**.
- Os e-mails de cancelamento do painel também deixam de sair.

A cota é **por conta**: Google Workspace tem cerca de 1.500 destinatários por dia e contas gratuitas têm 100. Ela é compartilhada entre os scripts da mesma conta.

**Ação**
1. Ver se algum script da mesma conta está enviando e-mails em excesso, por exemplo um gatilho em loop.
2. A cota é renovada 24 h depois dos envios. Avisar a coordenação de que as confirmações podem não chegar hoje.
3. Se acontecer com frequência, publicar o app com uma conta Workspace dedicada (por exemplo a de agendamento da academia).

## erro_execucao
**Categoria:** falha_aplicacao · **Severidade:** alta. Use baixa quando for erro de uso: "RA não encontrado", "horário lotado", "limite semanal".

**Sintoma:** erro registrado na execução de uma função do Apps Script. Por padrão o monitor não recebe esse evento, porque o código em produção não foi alterado. Ele é aceito pelo n8n para a evolução opcional descrita no `INSTALACAO.md`.

**Erros conhecidos e o que significam**

| Mensagem | Causa | Ação |
|---|---|---|
| "Erro ao registrar o agendamento: Lock timeout" | Muitas pessoas ao mesmo tempo; a trava de 15 s esgotou | Pedir para tentar de novo. Se for frequente, reduzir o trabalho dentro da trava (por exemplo, enviar o e-mail depois de liberar a trava). |
| "A aba Horarios não foi encontrada" | Aba renomeada ou apagada | Ver `estrutura_invalida` |
| "Service invoked too many times for one day: email" | Cota de e-mail esgotada | Ver `cota_email_baixa` |
| "Exceeded maximum execution time" | Execução acima de 6 min (comum no fechamento mensal com muitas linhas) | Fechar mês a mês; não acumular meses |
| "You do not have permission to call SpreadsheetApp.openById" | A conta que publica perdeu acesso à planilha ou à planilha de histórico | Reaplicar o compartilhamento |
