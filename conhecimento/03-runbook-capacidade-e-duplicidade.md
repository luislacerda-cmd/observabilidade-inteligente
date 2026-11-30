# Runbook: capacidade das turmas e reservas duplicadas

Eventos: `excesso_capacidade`, `reserva_duplicada`, `horario_inexistente`, `turma_lotada`

## excesso_capacidade
**Categoria:** integridade_dados · **Severidade padrão:** alta

**Sintoma:** uma turma (data + tipo + horário) tem mais reservas `CONFIRMADA` do que a `CAPACIDADE` da aba `Horarios`.

**Causas mais comuns**
1. A **capacidade foi reduzida** na aba `Horarios` depois que as reservas já estavam feitas.
2. **Linhas copiadas ou coladas à mão** na aba `Reservas`, por exemplo ao reorganizar dados ou corrigir o fechamento.
3. Duas gravações simultâneas que passaram pela trava, quando o `waitLock` estoura o tempo em horário de pico. É raro, porque o `criarReserva` usa `LockService`.

**Diagnóstico**
1. Filtrar `Reservas` por Data e Inicio da turma e contar as linhas `CONFIRMADA`.
2. Comparar com a `CAPACIDADE` atual em `Horarios`, e perguntar à coordenação se ela mudou.
3. Olhar a coluna `Origem`. Linhas criadas pelo app têm `WEB APP`; outra origem indica lançamento manual.

**Correção**
- Se a sala comporta, aumentar a `CAPACIDADE` daquele horário.
- Se não comporta, a coordenação cancela pelo Painel Administrativo as reservas mais recentes (pela Data/Hora Registro). O usuário recebe e-mail de cancelamento.
- Nunca apagar linhas da aba `Reservas`. Use o cancelamento, que mantém o histórico.

## reserva_duplicada
**Categoria:** integridade_dados · **Severidade padrão:** alta

**Sintoma:** a mesma pessoa (tipo + identificador) tem duas reservas `CONFIRMADA` no mesmo dia. O `criarReserva` bloqueia isso, então quase sempre a origem é **edição manual** ou **cópia de linhas**.

**Diagnóstico e correção**
1. O alerta mostra só o **pseudônimo** (`U-xxxxxxxx`). Para localizar a pessoa, a coordenação filtra `Reservas` pela data e procura identificadores repetidos.
2. Manter a reserva mais antiga e cancelar a outra pelo Painel Administrativo.
3. Se acontecer de novo, revisar quem tem permissão de edição na planilha.

## horario_inexistente
**Categoria:** integridade_dados · **Severidade padrão:** média

Há reservas confirmadas num horário que não existe ou está com `ATIVO = NÃO` na aba `Horarios`. A causa é um horário desativado ou alterado (por exemplo de 07:00 para 07:15) depois de já ter reservas.

**Ação**
- Reativar o horário até o dia da turma.
- Ou avisar os usuários e cancelar pelo painel.

## turma_lotada
**Categoria:** capacidade · **Severidade padrão:** baixa (informativo)

Uma turma de hoje atingiu 100% da capacidade. **Não é erro**: é um sinal de demanda.

**Ação**
- Se a mesma turma lota várias vezes na semana (veja `falhas_recorrentes`), avaliar abrir outro horário ou aumentar a capacidade.
- Pode ser descartado sem ação quando for isolado.
