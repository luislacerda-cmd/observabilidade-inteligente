# Runbook: regras de agendamento e fechamento mensal

Eventos: `limite_semanal_excedido`, `reserva_em_feriado`, `fechamento_pendente`

## limite_semanal_excedido
**Categoria:** regra_negocio · **Severidade padrão:** média

**Sintoma:** uma ou mais pessoas têm reservas confirmadas em mais de **3 dias** na mesma semana (segunda a sexta). O limite vem de `LIMITE_DIAS_SEMANA` no `Código.gs`.

**Causas**
1. Reservas lançadas **à mão** na planilha, sem passar pela regra do app.
2. O limite foi aumentado no código e não foi atualizado no monitor. A propriedade `LIMITE_DIAS_SEMANA` do monitor deve ter o mesmo valor do código.
3. Exceção autorizada pela coordenação (por exemplo, um atleta em preparação).

**Ação**
- Confirmar com a coordenação se é exceção autorizada. Se for, **descartar** o incidente e registrar o motivo.
- Se não for, cancelar pelo painel as reservas excedentes, mantendo as mais antigas.

## reserva_em_feriado
**Categoria:** regra_negocio · **Severidade padrão:** média

**Sintoma:** existem reservas confirmadas numa data que está na aba `Feriados`. O app bloqueia novos agendamentos em feriado. Então a data foi **cadastrada como feriado depois** que as pessoas já tinham reservado (recesso, emenda, evento).

**Ação**
1. A coordenação cancela essas reservas pelo Painel Administrativo. O e-mail de cancelamento avisa cada usuário.
2. Se o cadastro do feriado foi um engano, remover a data da aba `Feriados`.

## fechamento_pendente
**Categoria:** processo_operacional · **Severidade padrão:** baixa (média se passar de 2 meses)

**Sintoma:** a aba `Reservas` ainda tem registros de **antes do mês anterior**. O fechamento mensal (`fecharMesAnterior`) não rodou.

**Impacto:** a planilha fica mais pesada, o web app mais lento (veja `app_lenta`) e o painel mais demorado. Os relatórios do histórico anual ficam incompletos.

**Correção**
1. No Apps Script de Agendamentos, executar `fecharMesEspecifico(ANO, 'MM')` para cada mês pendente, do mais antigo para o mais novo.
2. Conferir a aba do mês na planilha de histórico do ano (`PLANILHAS_HISTORICO`). Se o ano ainda não tiver planilha cadastrada, criar e incluir o ID no código.
3. Criar um acionador mensal (dia 1, de madrugada) para `fecharMesAnterior` e evitar a repetição.
