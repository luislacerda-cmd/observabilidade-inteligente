# Runbook: disponibilidade e desempenho do web app

Eventos: `app_indisponivel`, `app_lenta`, `sem_agendamentos`, `planilha_inacessivel`

## app_indisponivel
**Categoria:** disponibilidade · **Severidade padrão:** crítica

**Sintoma:** a sonda do monitor abre a URL `/exec` do agendamento a cada 15 min. Ela recebeu HTTP diferente de 200, timeout, ou uma página sem o texto "Academia".

**Causas mais comuns**
1. A implantação foi **arquivada** ou o link mudou depois de uma nova implantação (o ID `AKfy...` muda quando se cria uma implantação nova, em vez de editar a existente).
2. O acesso do web app mudou de "Qualquer pessoa" para "Somente eu" ou "Domínio".
3. A conta que publicou o app (*Executar como: eu*) perdeu acesso à planilha ou foi desativada.
4. Instabilidade do Google (rara; costuma voltar sozinha em poucos minutos).

**Diagnóstico**
1. Abrir a URL do agendamento numa aba anônima.
2. No editor do Apps Script de Agendamentos, ver **Implantar > Gerenciar implantações**: confirmar que a implantação ativa é a mesma do link divulgado e que o acesso é "Qualquer pessoa".
3. Ver **Execuções**: há erros no `doGet`? Um erro "Exception: ... não encontrado" indica `LOGO_ID` ou `PLANILHA_ID` inválido.
4. Consultar <https://www.google.com/appsstatus>.

**Correção**
- Para publicar uma correção, **edite a implantação existente** e escolha "Nova versão". Assim a URL não muda.
- Se a URL mudou, atualize o link divulgado aos alunos e a propriedade `URL_AGENDAMENTO` do monitor.

## app_lenta
**Categoria:** desempenho · **Severidade padrão:** média (alta se ficar acima de 15 s ou se repetir por mais de 1 hora)

**Causas**
- Abertura a frio do Apps Script (a primeira chamada depois de um tempo parado é mais lenta).
- O `doGet` monta o logo em base64 a cada abertura (`obterLogoDataUri`).
- A aba `Reservas` cresceu porque o fechamento mensal não foi feito.

**Ação**
- Ver se existe um incidente `fechamento_pendente` aberto.
- Se a lentidão persistir, guardar o logo em cache com `CacheService`.

## sem_agendamentos
**Categoria:** disponibilidade · **Severidade padrão:** alta

**Sintoma:** dia letivo, entre 10h e 19h, e nenhuma reserva nova (coluna Data/Hora Registro) há mais de 24 h. Na segunda-feira, o fim de semana é descontado.

**Por que importa:** é a **falha silenciosa**. A página abre, mas a gravação falha (erro no `criarReserva`, trava `LockService` ocupada, aba com problema). Quem tenta agendar vê "Erro ao registrar o agendamento" e ninguém da TI fica sabendo.

**Diagnóstico**
1. Fazer uma reserva de teste com um RA de teste.
2. No Apps Script de Agendamentos, abrir **Execuções**, filtrar por `criarReserva` e procurar status "Falha" ou mensagens de `console.error`.
3. Ver se há outro incidente aberto (`estrutura_invalida`, `cota_email_baixa`).
4. Confirmar com a coordenação se a academia está fechada (provas, evento, manutenção). Nesse caso, **descarte** o incidente.

## planilha_inacessivel
**Categoria:** disponibilidade · **Severidade padrão:** crítica

A conta do monitor não conseguiu abrir a planilha. As causas são:
- a planilha foi movida para a lixeira;
- o compartilhamento mudou;
- o `PLANILHA_ID` está errado.

Como os dois web apps usam a mesma planilha, o agendamento provavelmente também está quebrado. Restaure a planilha pela lixeira do Drive ou ajuste o compartilhamento.
