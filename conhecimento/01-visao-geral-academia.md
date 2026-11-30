# Visão geral: sistema de agendamento da Academia Anglo Morumbi

## O que é
Aplicação **low-code** em uso no Colégio Anglo Morumbi para agendar as turmas da academia escolar. Ela é feita em **Google Planilhas + Google Apps Script** e publicada como dois web apps:

| Web app | Quem usa | Acesso |
|---|---|---|
| **Agendamento** | alunos e colaboradores | público (link `/macros/s/.../exec`) |
| **Painel Administrativo** | coordenação da academia | restrito às contas `@colegioanglomorumbi.com.br` |

## Como funciona o agendamento
1. A pessoa escolhe **Sou Aluno** ou **Sou Colaborador** e se identifica:
   - aluno: pelo **RA**, conferido na aba `Alunos`;
   - colaborador: pelos 4 primeiros dígitos do CPF e o primeiro nome, conferidos na aba `Colaboradores`.
2. Escolhe um **dia da semana atual** (segunda a sexta). Dias da aba `Feriados` e dias que já passaram ficam bloqueados.
3. Escolhe um **horário (turma)** da aba `Horarios`, que é separada por tipo de usuário e tem `CAPACIDADE` e `ATIVO = SIM`.
4. A função `criarReserva` grava uma linha na aba `Reservas` com Status `CONFIRMADA` e envia um **e-mail de confirmação** pelo MailApp.

## Regras de negócio (no `Código.gs`)
- Uma reserva por pessoa por dia.
- Limite de **3 dias por semana** por pessoa (`LIMITE_DIAS_SEMANA`).
- Não aceita turma lotada (reservas confirmadas ≥ capacidade).
- Não aceita horário de hoje que já começou.
- A gravação usa `LockService` (trava de 15 s) para evitar duas reservas na mesma vaga ao mesmo tempo.

## Painel Administrativo
- Mostra a ocupação por dia e por turma.
- A coordenação faz a **chamada**: a aba `Presencas` recebe `COMPARECEU`, `NAO COMPARECEU` ou `PENDENTE`.
- A coordenação pode **cancelar reservas** (Status `CANCELADA`), e o usuário recebe um e-mail de cancelamento.

## Fechamento mensal
A função `fecharMesAnterior` (ou `fecharMesEspecifico`) arquiva as reservas e presenças do mês anterior na **planilha de histórico do ano**. Depois disso, a aba `Reservas` fica só com o mês corrente.

## Abas da planilha
| Aba | Conteúdo | Cabeçalhos principais |
|---|---|---|
| `Reservas` | uma linha por reserva | ID Reserva, Data, Tipo Usuario, Identificador, Nome, Turma/Setor, Inicio, Fim, Status, Data/Hora Registro, Origem, Observacao |
| `Presencas` | chamada | ID Presenca, ID Reserva, Data, ..., Presenca, Data/Hora Registro, Responsavel |
| `Horarios` | turmas | TIPO USUARIO, INICIO, FIM, CAPACIDADE, ATIVO |
| `Alunos` / `Colaboradores` | cadastro para identificação | RA, nome, turma, e-mail / CPF, nome, setor, e-mail |
| `Feriados` | datas bloqueadas | data na coluna A |

## Pontos fracos conhecidos (por que existe o monitoramento)
- **Erros invisíveis:** o `criarReserva` registra erros só com `console.error`, e ninguém vê esse log. O usuário recebe "Erro ao registrar o agendamento" e desiste.
- **Ninguém é avisado** se o web app sai do ar, se um cabeçalho da planilha é renomeado ou se a cota diária de e-mail do Google acaba.
- **Problemas operacionais passam despercebidos:**
  - chamada não feita;
  - faltas recorrentes, que ocupam vagas de quem iria treinar;
  - fechamento mensal esquecido.

## Dados pessoais
As abas guardam nome, RA, CPF parcial e e-mail de **alunos, muitos deles menores de idade**. O monitoramento segue a LGPD (veja a política de ações e LGPD): só **contagens e pseudônimos** saem da planilha.
