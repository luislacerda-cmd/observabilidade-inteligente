# Instalação do Monitor da Academia (Apps Script)

O monitor é um **projeto Apps Script separado**. Ele não altera nem precisa de acesso de edição aos dois sistemas em uso:

| Sistema em produção | Acesso | O que o monitor faz com ele |
|---|---|---|
| Agendamento (alunos e colaboradores) | público, `.../macros/s/AKfycbwIrk.../exec` | sonda HTTP a cada 15 min (disponibilidade e latência) |
| Painel Administrativo | restrito ao domínio `colegioanglomorumbi.com.br` | nenhum acesso direto; o monitor lê a mesma planilha que o painel usa |
| Planilha da Academia (`Reservas`, `Presencas`, `Horarios`, `Alunos`, `Colaboradores`, `Feriados`) | leitura | verificações de dados e regras, a cada 15 min |

## 1. Criar o projeto
1. Acesse <https://script.google.com> com a conta da TI, que já tem acesso à planilha. Clique em **Novo projeto** e dê o nome "Monitor da Academia".
2. Apague o conteúdo do `Código.gs` e cole o conteúdo de [`Monitor.gs`](Monitor.gs).
3. Em **Configurações do projeto** (engrenagem), marque o fuso `America/Sao_Paulo` e cadastre as **Propriedades do script**:

| Propriedade | Valor |
|---|---|
| `PLANILHA_ID` | ID da planilha de produção da Academia (o mesmo `PLANILHA_ID` do `Código.gs`) |
| `URL_AGENDAMENTO` | `https://script.google.com/macros/s/AKfycbwIrkBeyKD3h6hFsCtpN0A5RKo3MlMOdbnV4Ged2imGdobgXY5DdxMouVNr4vOKtguZ/exec` (agendamento público) |
| `N8N_WEBHOOK_URL` | `https://SEU-TUNEL.trycloudflare.com/webhook/ocorrencia` |
| `N8N_TOKEN` | o mesmo valor da credencial *Header Auth "Token Interno"* do n8n |
| `API_TOKEN` | um segredo longo; repita em `APPS_SCRIPT_TOKEN` no `.env` do n8n |
| `EMAIL_COORDENACAO` | e-mail que recebe o relatório (ação que exige aprovação) |
| `PLANILHAS_HISTORICO` | JSON com as planilhas de histórico por ano, por exemplo `{"2026":"ID_DA_PLANILHA_2026"}`. É o mesmo `PLANILHAS_HISTORICO` do `Código.gs` e permite calcular o perfil de meses já fechados |

> Os IDs reais ficam em `apps-script/valores-locais.md`, que está fora do Git (`.gitignore`). Não publique IDs de planilhas com dados de alunos.

Limites opcionais: `LIMITE_DIAS_SEMANA` (padrão 3, igual ao `Código.gs`), `LATENCIA_LIMITE_MS` (8000), `FALTAS_LIMITE_PCT` (30), `HORAS_SEM_AGENDAMENTO` (24), `COTA_EMAIL_MINIMA` (20).

## 2. Testar sem enviar nada
No editor, selecione **`testarMonitor`** e clique em **Executar**. Autorize os escopos pedidos: leitura de planilhas, acesso externo e envio de e-mail. O log mostra as métricas (disponibilidade, latência, reservas de hoje, ocupação, presença) e os problemas encontrados.

### Conferir com o relatório da professora (ótima evidência)
Execute **`testarPerfil`**. O log mostra o perfil de **outubro/2026**, calculado automaticamente a partir da planilha de histórico. Compare com o relatório manual enviado em 06/11 (`conhecimento/10-perfil-de-uso-outubro-2026.md`):

| Indicador | Relatório manual |
|---|---|
| presenças | 190 |
| pessoas diferentes | 50 (26 alunos, 24 colaboradores) |
| dias com uso | 19 |
| idas por pessoa | 2,2 alunos / 5,6 colaboradores |
| foram uma única vez | 58% alunos / 29% colaboradores |
| reservas com menos de 1 h | 73% alunos / 31% colaboradores |
| pico | 14h e 17h (alunos), 18h30 (colaboradores) |

Tire um print lado a lado (`docs/evidencias/13-perfil-vs-relatorio.png`). Pequenas diferenças são esperadas se a professora excluiu ou corrigiu algum registro à mão, e vale comentar isso no vídeo.

## 3. Ligar o monitor
1. Execute **`instalarMonitor`**. Ele confere as propriedades, cria o gatilho de 15 min e faz o primeiro envio ao n8n.
2. Faça a implantação como **App da Web**: **Implantar > Nova implantação > App da Web**, com *Executar como: eu* e *Quem pode acessar: qualquer pessoa*.
   - A API é protegida pelo `API_TOKEN`. Sem o token, ela responde "não autorizado".
   - A API só devolve números agregados, nunca dados pessoais.
3. Copie a URL `/exec` para `APPS_SCRIPT_URL` no `.env` do n8n.

## 4. Demonstração ao vivo (sem tocar na produção)
O monitor fica sempre ligado à **planilha de produção**. Os números reais (no ar, latência, reservas, ocupação, presença, cota) e qualquer problema real aparecem no Telegram e no painel.

**Para mostrar alertas no vídeo (recomendado):** rode `testes/simular-ocorrencias.ps1`. Ele envia ao n8n eventos fictícios no mesmo formato do monitor, como excesso de capacidade, estrutura inválida, deduplicação e corpo inválido. O fluxo inteiro roda (RAG, IA, banco, Telegram) e a planilha não é tocada.

**Opcional:** se quiser que o próprio monitor detecte um problema provocado, use uma cópia da planilha. Nunca provoque problemas na planilha de produção.

1. Na planilha da Academia, use **Arquivo > Fazer uma cópia** e chame a cópia de "Academia DEMO".
2. Troque `PLANILHA_ID` para o ID da cópia. A propriedade `URL_AGENDAMENTO` continua apontando para o app real.
3. Na cópia, provoque o que quiser mostrar:

| Para gerar | Faça na cópia |
|---|---|
| `excesso_capacidade` (alta) | Duplique linhas de uma turma de amanhã na aba `Reservas`, com Status `CONFIRMADA` e IDs diferentes, até passar a capacidade |
| `reserva_duplicada` (alta) | Copie uma reserva de amanhã e troque só o `ID Reserva` |
| `presenca_pendente` (média) | Apague da aba `Presencas` as linhas de um dia da semana passada |
| `reserva_em_feriado` (média) | Cadastre a data de amanhã na aba `Feriados` |
| `estrutura_invalida` (crítica) | Renomeie o cabeçalho `CAPACIDADE` da aba `Horarios` |
| `app_indisponivel` (crítica) | Troque `URL_AGENDAMENTO` por uma URL inválida, por exemplo apagando 3 letras do ID |

4. Execute **`limparEnviados`** e depois **`verificarSaude`**. O alerta chega no Telegram em segundos.
5. Ao terminar, volte `PLANILHA_ID` e `URL_AGENDAMENTO` para os valores reais.

## 5. Por que o monitor não muda o código em produção
- **Risco zero para quem usa o sistema.** Se o monitor ou o n8n cair, o agendamento continua funcionando normalmente.
- **Falhas silenciosas também aparecem.** O `criarReserva` só registra erros com `console.error`, e ninguém olha esse log. O monitor detecta o efeito do erro mesmo sem mudar o código:
  - nenhum agendamento novo em dia letivo (`sem_agendamentos`);
  - página fora do ar (`app_indisponivel`);
  - cabeçalho quebrado (`estrutura_invalida`);
  - cota de e-mail esgotada (`cota_email_baixa`).
- **Evolução opcional:** acrescentar no `catch` do `criarReserva` uma chamada que envie o erro na hora (evento `erro_execucao`, já aceito pelo n8n). Fica como próximo passo, para não alterar a produção durante o trabalho.
