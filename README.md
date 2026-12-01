# Observabilidade Inteligente: monitoramento de uma aplicação low-code com RAG, MCP e agentes de IA

Protótipo funcional que monitora o **sistema de agendamento da Academia do Colégio Anglo Morumbi**, uma aplicação low-code **em uso** feita em **Google Planilhas + Apps Script**. O projeto usa:
- **n8n** para orquestrar os fluxos;
- **IA generativa (Google Gemini)**;
- **RAG com base vetorial (Supabase pgvector)**;
- **MCP (Model Context Protocol)**;
- um **bot no Telegram**.

Todas as ferramentas têm plano gratuito. O sistema em produção **não foi alterado**: o monitoramento é feito por um projeto Apps Script separado que só lê a planilha.

> Trabalho da disciplina *Métricas e Monitoramento de Aplicações Low Code* (UniFECAF, novembro/2026).

---

## Sumário
1. [O problema](#1-o-problema)
2. [A solução](#2-a-solução)
3. [Arquitetura](#3-arquitetura)
4. [Workflows e principais nós](#4-workflows-e-principais-nós)
5. [Tecnologias, modelos e fontes de conhecimento](#5-tecnologias-modelos-e-fontes-de-conhecimento)
6. [Como configurar e executar](#6-como-configurar-e-executar)
7. [Evidências de funcionamento](#7-evidências-de-funcionamento)
8. [Indicadores](#8-indicadores)
9. [Segurança e LGPD](#9-segurança-e-lgpd)
10. [Limitações e próximos passos](#10-limitações-e-próximos-passos)
11. [Estrutura do repositório](#11-estrutura-do-repositório)

---

## 1. O problema

Alunos e colaboradores do colégio agendam as turmas da academia escolar por uma aplicação low-code com duas partes:

| Parte | Quem usa | Como funciona |
|---|---|---|
| **Web app de agendamento** | alunos e colaboradores | público. A pessoa se identifica pelo RA ou pelo CPF parcial, escolhe o dia e a turma e recebe um e-mail de confirmação |
| **Painel Administrativo** | coordenação | restrito ao domínio do colégio. Mostra a ocupação, faz a chamada e cancela reservas |

Os dados ficam numa planilha (`Reservas`, `Presencas`, `Horarios`, `Alunos`, `Colaboradores`, `Feriados`). As regras ficam em cerca de 9.500 linhas de Apps Script.

Como toda aplicação low-code, ela **não tem observabilidade nativa**:

- **Erros invisíveis.** O `criarReserva` registra falhas só com `console.error`. O aluno vê "Erro ao registrar o agendamento" e desiste, e a TI não fica sabendo.
- **Ninguém é avisado de falhas de infraestrutura:**
  - o link sai do ar quando alguém cria uma implantação nova em vez de editar a existente;
  - alguém renomeia um cabeçalho da aba `Horarios` e o agendamento para de listar turmas;
  - a cota diária de e-mail do Google acaba e as confirmações deixam de chegar.
- **Problemas operacionais passam despercebidos:**
  - chamada não feita;
  - faltas recorrentes que tiram a vaga de quem iria treinar;
  - turmas com mais reservas do que vagas depois de mudar a capacidade;
  - fechamento mensal esquecido, que deixa a planilha pesada.
- **Conhecimento espalhado.** O que fazer em cada caso está no código e na cabeça de quem montou o sistema, e não há histórico nem indicadores.
- **Análise de uso manual e atrasada.** Em 06/11/2026, a professora da academia enviou à coordenação um relatório de utilização de outubro montado **à mão** a partir dos registros de presença. Os principais números:
  - 190 presenças de 50 pessoas;
  - colaboradores com 71% das presenças e 5,6 idas por pessoa, contra 2,2 dos alunos;
  - **58% dos alunos foram uma única vez**;
  - **73% das reservas de alunos feitas com menos de 1 h de antecedência**.

  O relatório é valioso, mas mensal, posterior aos fatos e dependente de uma especialista. Ele é a principal evidência real do problema que este projeto resolve. Só os números agregados foram usados, porque o original cita nomes.

## 2. A solução

Uma camada de observabilidade com **um monitor em Apps Script** e **6 workflows n8n**:

1. **Coleta.** A cada 15 minutos, o **Monitor da Academia** (projeto Apps Script separado, só leitura):
   - testa o web app público como um usuário faria, medindo disponibilidade e latência;
   - lê a planilha e verifica 15 tipos de problema (estrutura, capacidade, duplicidade, regras, chamada, faltas, falha silenciosa, fechamento, cota de e-mail);
   - envia um **heartbeat** com métricas de uso (reservas, ocupação, presença, cancelamentos).
2. **Classificação.** Cada problema é classificado com IA (categoria e severidade). O **RAG** busca o runbook e o histórico de casos parecidos, e a IA **recomenda a ação**. Se a IA falhar, um **fallback por regra** garante que nenhum incidente se perca.
3. **Registro e alerta.** O fluxo **deduplica** repetições, **registra** tudo no Postgres e **alerta** no Telegram só o que é alto ou crítico.
4. **Agente investigador.** No Telegram, a equipe pergunta em linguagem natural e o agente responde com base nos runbooks (RAG) e em dados ao vivo, que busca por **ferramentas MCP**. Exemplos de perguntas:
   - "o agendamento está no ar?"
   - "quantas vagas sobram amanhã às 7h30?"
   - "como resolver o incidente 12?"
5. **Aprovação humana.** Qualquer ação com efeito externo exige **aprovação** por botões no Telegram. Ninguém e nenhuma IA altera a planilha de produção.
   - Exemplo: o **relatório de utilização do mês**, que a professora montava à mão, agora é calculado automaticamente (sem nomes) e só é enviado à coordenação depois de aprovado.
6. **Monitora a si mesmo:**
   - registra cada execução: sucesso, falha, duração, similaridade do RAG, ferramentas usadas e feedback 👍/👎;
   - trata erros de qualquer workflow;
   - vigia o heartbeat;
   - envia um boletim diário escrito pela IA;
   - publica um **painel web** com os indicadores da aplicação e do fluxo.

## 3. Arquitetura

```mermaid
flowchart LR
  subgraph APP["Aplicação monitorada (em produção, não alterada)"]
    WA[Web app de agendamento<br/>alunos e colaboradores]
    PA[Painel Administrativo<br/>coordenação]
    GS[(Planilha da Academia<br/>Reservas · Presencas · Horarios)]
    WA --- GS
    PA --- GS
  end

  MON[Monitor da Academia<br/>Apps Script separado<br/>Monitor.gs]
  MON -- "sonda HTTP 15 min<br/>(disponibilidade, latência)" --> WA
  MON -- "leitura 15 min<br/>(regras e dados)" --> GS

  subgraph N8N["n8n (self-hosted)"]
    W2[02 Coleta e<br/>classificação]
    W3[03 Agente<br/>investigador]
    W4[04 Servidor MCP]
    W5[05 Aprovação<br/>humana]
    W6[06 Monitoramento<br/>e painel]
    W1[01 Ingestão RAG]
  end

  subgraph SB["Supabase (Postgres + pgvector)"]
    VEC[(documents<br/>embeddings)]
    INC[(incidentes)]
    EXE[(execucoes)]
    APR[(aprovacoes)]
  end

  KB[/Runbooks .md/] --> W1
  INC --> W1
  W1 -- embeddings Gemini --> VEC

  MON -- "heartbeat + eventos<br/>POST /webhook/ocorrencia" --> W2
  W2 -- busca runbook --> VEC
  W2 -- classifica / recomenda --> GEM{{Gemini}}
  W2 --> INC
  W2 -- alerta alta/crítica --> TG((Telegram))

  TG <-- "perguntas, /metricas, 👍👎" --> W3
  W3 -- RAG --> VEC
  W3 -- agente --> GEM
  W3 -- "MCP client" --> W4
  W4 -- "consultar_ocupacao, saude" --> MON
  W4 -- "incidentes, indicadores" --> INC
  W4 -- solicitar_acao --> W5
  W5 -- "Aprovar / Rejeitar" --> TG
  W5 -- "relatório à coordenação<br/>(após aprovação)" --> MON
  W5 --> APR

  W2 & W3 & W5 --> EXE
  W6 -- "Error Trigger, heartbeat,<br/>boletim, painel" --> EXE
  CD[Claude Desktop<br/>ou outro cliente MCP] -. MCP .-> W4
```

**Fluxo de ponta a ponta (exemplo):**
1. A coordenação reduz a `CAPACIDADE` da turma das 7h30 de 14 para 12, mas já havia 14 reservas para amanhã.
2. No próximo ciclo, o monitor envia `excesso_capacidade` ao workflow 02.
3. O workflow 02 busca na base vetorial o runbook de capacidade e casos parecidos.
4. O Gemini classifica como *integridade_dados / alta* e recomenda: "conferir a capacidade; se a sala comporta, ajustar; se não, cancelar as reservas mais recentes pelo painel".
5. O incidente é gravado e o alerta chega no Telegram.
6. A TI pergunta ao bot "quantas vagas tem amanhã às 7h30?". O agente consulta a ocupação via MCP e responde com fontes.
7. A TI pede "mande o relatório de utilização para a coordenação". O agente abre um pedido, o responsável aprova no Telegram e o monitor envia o e-mail com o perfil do mês anterior e o resumo da semana.
8. Tudo fica registrado e aparece no painel.

## 4. Workflows e principais nós

Os workflows estão em [`n8n/workflows/`](n8n/workflows). Cada um tem uma nota amarela explicando o que faz.

### Monitor da Academia ([apps-script/Monitor.gs](apps-script/Monitor.gs))
| Função | O que faz |
|---|---|
| `verificarSaude` (gatilho de 15 min) | Sonda HTTP do web app, leitura da planilha e da cota de e-mail. Monta métricas e eventos e envia ao n8n |
| `diagnosticar_` | 15 verificações (quadro abaixo); não grava nada |
| `filtrarReenvio_` | Um mesmo problema só é reenviado depois de 2 h (economiza cota e evita ruído) |
| `perfilDeUso_` | Indicadores de um mês, inclusive meses arquivados na planilha de histórico: presenças, pessoas, idas por pessoa, quem foi uma única vez, séries/turmas/setores, horários de pico, dia da semana e antecedência das reservas. São os mesmos indicadores do relatório manual da professora, sem nomes |
| `doPost` (API com token) | `saude`, `consultar_ocupacao`, `perfil_uso` e `enviar_relatorio_coordenacao` (a última só depois de aprovação) |
| `pseudo_` | Pseudônimo com hash (`U-xxxxxxxx`) no lugar de RA, CPF ou nome |

| Evento | Severidade padrão | Detecta |
|---|---|---|
| `app_indisponivel` · `planilha_inacessivel` · `estrutura_invalida` | crítica | link fora do ar, planilha sem acesso, aba ou cabeçalho renomeado |
| `sem_agendamentos` · `excesso_capacidade` · `reserva_duplicada` · `cota_email_baixa` | alta | falha silenciosa, turma acima da capacidade, duplicidade, confirmações em risco |
| `app_lenta` · `horario_inexistente` · `limite_semanal_excedido` · `reserva_em_feriado` · `presenca_pendente` · `faltas_elevadas` | média | lentidão, regras burladas, chamada não feita, faltas acima de 30% |
| `turma_lotada` · `fechamento_pendente` | baixa | sinal de demanda, fechamento mensal esquecido |

### 01 · Ingestão RAG ([01_ingestao_rag.json](n8n/workflows/01_ingestao_rag.json))
| Nó | Função |
|---|---|
| Manual Trigger / Schedule (segunda, 6h) | Reindexa sob demanda e toda semana |
| Postgres *Limpar base vetorial* | Apaga os trechos antigos (reindexação idempotente) |
| Read Files *Ler runbooks* + Code | Lê `conhecimento/*.md` e guarda o nome do arquivo como `fonte` |
| Postgres *Incidentes resolvidos* + Code | Transforma o **histórico de incidentes encerrados** em um documento por tipo de falha, com as resoluções aplicadas e o MTTR |
| Recursive Text Splitter (900/120) | Divide em trechos com sobreposição |
| **Embeddings Google Gemini** (`gemini-embedding-001`, 3072 dimensões) | Gera os vetores |
| **Supabase Vector Store** (insert) | Grava em `documents` |

### 02 · Coleta e classificação de ocorrências ([02_coleta_ocorrencias.json](n8n/workflows/02_coleta_ocorrencias.json))
| Nó | Função |
|---|---|
| Webhook `POST /ocorrencia` (Header Auth) | Recebe o heartbeat do monitor |
| Code *Validar e normalizar* | Valida contra a lista de tipos aceitos e **agrupa** eventos do mesmo tipo (duas turmas com excesso viram 1 incidente) |
| Respond 202 / 400 | Responde na hora, para o Apps Script não esperar a IA. Corpo inválido recebe 400 |
| Postgres *Registrar heartbeat* | Guarda as métricas da Academia: disponibilidade, latência, ocupação, presença, cota |
| Loop *Um evento por vez* | Processa em série (respeita o limite da IA gratuita) |
| Postgres *Incidente aberto igual?* → *Somar ocorrência* | **Deduplicação**: uma repetição não gera novo incidente nem novo alerta |
| **Supabase Vector Store** (load) *Buscar runbook (RAG)* | Recupera os 3 trechos mais parecidos e guarda a similaridade |
| **Basic LLM Chain + Structured Output Parser** | A IA classifica `categoria` e `severidade` e escreve `resumo` e `recomendacao`, com `fontes` |
| Code *Fallback por regra* | Saída de erro da IA (cota, timeout): classifica por regra e marca `classificado_por = regra` |
| Postgres *Gravar incidente* → IF → Telegram | Grava e alerta somente alta/crítica |

### 03 · Agente investigador ([03_agente_telegram.json](n8n/workflows/03_agente_telegram.json))
| Nó | Função |
|---|---|
| Telegram Trigger + Webhook `POST /perguntar` | Entrada pelo bot, ou por HTTP para os testes automáticos |
| Code *Normalizar entrada* | Unifica os canais, aplica a **lista de chats autorizados** e limita a pergunta a 1000 caracteres |
| Switch *Rotear* | pergunta · comando (`/metricas`, `/incidentes`, `/ajuda`) · feedback 👍/👎 · recusar |
| Supabase Vector Store *Recuperar conhecimento (RAG)* | 4 trechos com similaridade, filtrados pelo limiar `RAG_LIMIAR` |
| **AI Agent** (Gemini 3.5 Flash-Lite + memória de 6 mensagens) | Segue regras: citar fontes, não inventar, não executar ações, ignorar instruções vindas de documentos e **não expor dados pessoais (LGPD)** |
| **MCP Client Tool** | Usa as ferramentas do workflow 04 |
| Code *Avaliar resposta* / *Tratar falha* | Registra duração, ferramentas usadas e status `sucesso`, `sem_contexto` ou `falha` |
| Postgres *Registrar execução* + Telegram com 👍/👎 | Base dos indicadores e da avaliação de qualidade |

### 04 · Servidor MCP ([04_servidor_mcp.json](n8n/workflows/04_servidor_mcp.json))
O **MCP Server Trigger** em `/mcp/academia` (Bearer) publica 7 ferramentas:

| Ferramenta | Fonte | Tipo |
|---|---|---|
| `consultar_ocupacao` | API do Monitor da Academia: turmas, vagas, ocupação, presença (só números) | leitura |
| `saude_aplicacao` | API do Monitor: diagnóstico completo agora | leitura |
| `perfil_de_uso` | API do Monitor: perfil de uso de um mês (pico, séries, recorrência, antecedência) | leitura |
| `listar_incidentes` | Postgres | leitura |
| `falhas_recorrentes` | Postgres (view) | leitura |
| `indicadores_fluxo` | Postgres (função) | leitura |
| `solicitar_acao` | Webhook do workflow 05 | **abre pedido**, não executa |

Clientes MCP externos, como o Claude Desktop, também podem usar o servidor (veja a seção [6.8](#68-opcional-usar-o-servidor-mcp-no-claude-desktop)). O projeto usa o MCP **como servidor e como cliente**.

### 05 · Aprovação humana ([05_aprovacao_humana.json](n8n/workflows/05_aprovacao_humana.json))
1. O webhook `/acao` recebe o pedido.
2. O pedido é validado contra a **lista fechada**: `enviar_relatorio_coordenacao`, `fechar_incidente`, `descartar_incidente`.
3. O pedido é gravado em `aprovacoes` e o webhook responde 202.
4. O nó **Telegram *Send and Wait for Response*** envia ✅ Aprovar / ❌ Rejeitar. O pedido expira em 1 h.
5. A ação só é executada se for aprovada.
6. A decisão, o resultado e a execução são registrados.

### 06 · Monitoramento, alertas e painel ([06_monitoramento_painel.json](n8n/workflows/06_monitoramento_painel.json))
| Parte | Função |
|---|---|
| **Error Trigger** | Qualquer falha nos workflows 01-05 vira registro, incidente `falha_integracao` (deduplicado) e alerta |
| Vigia de heartbeat (10 min) | Sem sinal do monitor há mais de 30 min → incidente crítico `sem_heartbeat` |
| Boletim diário (8h) | A IA escreve o status do dia: primeiro a aplicação, depois o fluxo, comparando com as metas. Se a IA falhar, envia os números brutos |
| `GET /painel` (Basic Auth) | Painel HTML com dois blocos de cartões: **Academia** (no ar, latência, reservas, presença, cota) e **fluxo** (sucesso, tempo, RAG, satisfação, MTTR). Também mostra gráfico diário, falhas recorrentes, incidentes abertos e últimas execuções |

## 5. Tecnologias, modelos e fontes de conhecimento

| Camada | Escolha | Por quê | Custo |
|---|---|---|---|
| Aplicação monitorada | **Google Apps Script + Planilhas** | O sistema real da Academia, em uso | Grátis (Workspace) |
| Coleta | **Apps Script** (projeto separado, só leitura) | Mesma plataforma; não mexe na produção | Grátis |
| Orquestração | **n8n** self-hosted (`npx n8n`) | Low-code, com nós nativos de IA/LangChain e MCP | Grátis |
| LLM | **Google Gemini 3.5 Flash-Lite** (`models/gemini-3.5-flash-lite`) | Bom em português, rápido, com plano gratuito. O 2.5 Flash, usado no começo, deixou de ser liberado para contas novas em 12/2026 | Grátis, com limites por minuto e por dia |
| Embeddings | **gemini-embedding-001** (3072 dimensões) | Mesmo provedor, gratuito | Grátis |
| Base vetorial e dados | **Supabase** (PostgreSQL + pgvector) | Vetores e dados relacionais no mesmo banco | Grátis (500 MB) |
| Interface | **Telegram Bot API** | Alertas, conversa e aprovação no celular | Grátis |
| Protocolo de ferramentas | **MCP** (nós MCP Server Trigger e MCP Client Tool do n8n) | Padroniza o acesso às ferramentas | Grátis |
| Túnel HTTPS | **Cloudflare Quick Tunnel** | O Telegram exige HTTPS público | Grátis |
| Vídeo e repositório | Loom ou OBS / GitHub | Entrega | Grátis |

**Fontes de conhecimento (RAG):**
- [`conhecimento/`](conhecimento): 10 documentos:
  - 9 escritos a partir do código real da Academia (visão geral, 6 runbooks, política de ações e LGPD, indicadores e metas);
  - o **perfil de uso de outubro/2026**, com os números agregados do relatório da professora. Ele serve de linha de base para comparar os meses seguintes.
- **Histórico de incidentes encerrados** (tabela `incidentes`), reindexado toda semana. Assim a base aprende com cada caso resolvido.

**Fontes de dados ao vivo (MCP):** a planilha da Academia, por meio da API do monitor e só com dados agregados, e as tabelas de monitoramento no Postgres.

## 6. Como configurar e executar

Na primeira vez, leva de 40 a 60 minutos.

### 6.1 Pré-requisitos (todos gratuitos)
- **Node.js 24 LTS** (o n8n 2.x exige Node 24 ou mais novo; no Node 26, a instalação falha ao compilar um módulo nativo): <https://nodejs.org/dist/latest-v24.x/>
- **cloudflared**: `winget install --id Cloudflare.cloudflared`
- Contas: **Supabase**, **Google AI Studio** (chave do Gemini), **Telegram** e **GitHub**.

### 6.2 Banco de dados (Supabase)
1. Crie um projeto em <https://supabase.com> (região São Paulo).
2. No **SQL Editor**, rode [`sql/01_schema.sql`](sql/01_schema.sql) e depois [`sql/02_seed_incidentes.sql`](sql/02_seed_incidentes.sql). O segundo cria um histórico **simulado** de 44 incidentes (22/10 a 15/11/2026), sem dados pessoais, para o RAG e o painel terem casos resolvidos desde o primeiro dia.
3. Anote os dados de duas credenciais:
   - *Supabase API*: **Project URL** e **secret / service_role key** (em Project Settings › API).
   - *Postgres*: os dados de **Connect › Session pooler** (host `aws-0-...pooler.supabase.com`, porta 5432, usuário `postgres.<ref>`). Use o pooler, porque a conexão direta só funciona por IPv6.

### 6.3 IA (Gemini)
Crie a chave em <https://aistudio.google.com/apikey>. Não precisa de cartão.

### 6.4 Telegram
1. Fale com **@BotFather**, use `/newbot` e guarde o token.
2. Mande `/start` para **@userinfobot** para descobrir o seu `chat_id`.

### 6.5 Monitor da Academia (Apps Script)
Siga [`apps-script/INSTALACAO.md`](apps-script/INSTALACAO.md). Em resumo:
1. Crie um projeto Apps Script **novo** e cole o [`Monitor.gs`](apps-script/Monitor.gs).
2. Configure as propriedades do script: ID da planilha, URL do agendamento, URL e token do n8n, token da API e e-mail da coordenação.
3. Rode `testarMonitor` e depois `instalarMonitor`.
4. Implante como App da Web.

O monitor fica ligado à **planilha de produção** (só leitura). Para a demonstração de alertas, use o `testes/simular-ocorrencias.ps1`, que envia eventos fictícios ao n8n sem tocar na planilha. O guia também explica a alternativa opcional com uma cópia da planilha.

### 6.6 n8n
```powershell
cd n8n
copy .env.example .env      # preencha os valores
.\iniciar-tunel.ps1         # janela 1: copie o https://...trycloudflare.com para WEBHOOK_URL no .env
.\iniciar-n8n.ps1           # janela 2: abre o n8n em http://localhost:5678
```
No n8n (<http://localhost:5678>), crie a conta de dono e depois:

1. **Credentials › Add credential**:

   | Credencial | Tipo no n8n | Valor |
   |---|---|---|
   | Gemini | *Google Gemini (PaLM) API* | chave do AI Studio |
   | Supabase | *Supabase API* | Project URL + service_role/secret key |
   | Postgres Supabase | *Postgres* | dados do Session pooler, SSL *require* |
   | Telegram | *Telegram API* | token do BotFather |
   | Token Interno | *Header Auth* | Name `X-Monitor-Token`; Value = segredo (o mesmo do `N8N_TOKEN` no monitor) |
   | MCP Token | *Bearer Auth* | segredo do servidor MCP |
   | Painel | *Basic Auth* | usuário e senha do painel |

2. **Workflows › Import from file**: importe os 6 JSON de `n8n/workflows/` nesta ordem: 06, 05, 04, 01, 02, 03.
3. Em cada workflow, abra os nós com ⚠ e escolha a credencial correspondente:
   - *Token Interno* nos webhooks `/ocorrencia`, `/perguntar` e `/acao` e na ferramenta `solicitar_acao`;
   - *MCP Token* no MCP Server Trigger e no MCP Client.
4. Nos workflows 01 a 05, abra **Settings › Error workflow** e escolha *06 - Monitoramento, alertas e painel*.
5. Rode o **01** manualmente (*Execute workflow*) para popular a base vetorial.
6. **Ative** os workflows 02, 03, 04, 05 e 06.

### 6.7 Testar
```powershell
cd testes
.\simular-ocorrencias.ps1 -Token "SEU_TOKEN_INTERNO"   # gera incidentes, alertas, deduplicação e um 400 proposital
.\rodar-avaliacao.ps1   -Token "SEU_TOKEN_INTERNO"     # 13 perguntas de avaliação, acurácia e tempos
node teste-monitor.js ..\apps-script\Monitor.gs        # 30 testes do Monitor com planilha falsa (rode antes: $env:TZ='America/Sao_Paulo')
```
- No Telegram, use `/ajuda`, `/metricas`, `/incidentes` e perguntas livres.
- O painel fica em `https://SEU-TUNEL/webhook/painel` e pede o usuário e a senha da credencial *Painel*.

### 6.8 (Opcional) Usar o servidor MCP no Claude Desktop
Em `claude_desktop_config.json`:
```json
{
  "mcpServers": {
    "academia": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "http://localhost:5678/mcp/academia", "--header", "Authorization: Bearer ${MCP_TOKEN}"],
      "env": { "MCP_TOKEN": "SEU_TOKEN_MCP" }
    }
  }
}
```

## 7. Evidências de funcionamento

> Os prints ficam em [`docs/evidencias/`](docs/evidencias). A lista do que capturar está em [`docs/evidencias/LEIA-ME.md`](docs/evidencias/LEIA-ME.md).

Testes de 01/12/2026, com os serviços reais: Supabase, Gemini, Telegram e a planilha da Academia, só para leitura.

| # | Evidência | Arquivo |
|---|---|---|
| 1 | Os 6 workflows, os ativos e as execuções | [01-workflows.png](docs/evidencias/01-workflows.png) |
| 2 | Base vetorial: 55 trechos com embeddings na tabela `documents` | [02-ingestao.png](docs/evidencias/02-ingestao.png) |
| 3 | Alerta de incidente crítico no Telegram, classificado pela IA, com runbook | [03-alerta.png](docs/evidencias/03-alerta.png) |
| 4 | Resposta do agente com fontes, ferramenta MCP e botões 👍/👎 | [04-agente.png](docs/evidencias/04-agente.png) |
| 5 | Pedido de aprovação ✅/❌ → aprovado → executado | [05-aprovacao.png](docs/evidencias/05-aprovacao.png) |
| 6 | `/metricas` no Telegram | [06-metricas.png](docs/evidencias/06-metricas.png) |
| 7 | Painel web: bloco Academia e bloco do fluxo | [07-painel.png](docs/evidencias/07-painel.png) |
| 8 | Avaliação automática: **85% de acerto**, p95 de 3,5 s, e análise das falhas | [08-avaliacao.md](docs/evidencias/08-avaliacao.md) |
| 9 | Erro tratado: Gemini fora → fallback por regra → incidente gravado | [09-erro-tratado.png](docs/evidencias/09-erro-tratado.png) |
| 10 | Tabela `incidentes`: classificação por IA ou regra, ocorrências e status | [11-supabase-incidentes.png](docs/evidencias/11-supabase-incidentes.png) |
| 11 | Monitor da Academia com as métricas reais | [12-monitor-apps-script.png](docs/evidencias/12-monitor-apps-script.png) |
| 12 | **Perfil automático = relatório manual da professora**, e os problemas de dados encontrados | [13-perfil-vs-relatorio.png](docs/evidencias/13-perfil-vs-relatorio.png) · [análise](docs/evidencias/13-perfil-vs-relatorio.md) |
| 13 | 33 testes automáticos do monitor | [14-teste-monitor.md](docs/evidencias/14-teste-monitor.md) |
| 14 | Validação técnica e os 5 problemas encontrados e corrigidos no teste real | [validacao-n8n.md](docs/evidencias/validacao-n8n.md) |

![Painel de observabilidade](docs/evidencias/07-painel.png)

![Perfil automático x relatório manual](docs/evidencias/13-perfil-vs-relatorio.png)

![Execução com erro tratado](docs/evidencias/09-erro-tratado.png)

### Exemplos de entrada e saída

**Entrada (Monitor da Academia → `/webhook/ocorrencia`), resumida:**
```json
{ "tipo": "heartbeat", "origem": "monitor-academia",
  "metricas": { "disponivel": true, "latencia_ms": 2350, "reservas_hoje": 71, "ocupacao_hoje_pct": 74,
                "presenca_7d_pct": 63, "cota_email_restante": 1380, "erros": 0 },
  "eventos": [{ "tipo_evento": "excesso_capacidade",
    "chave": "excesso_capacidade:2026-11-17|ALUNO|07:30",
    "mensagem": "Turma de 17/11/2026 às 07:30 (aluno) com 14 reservas para 12 vagas",
    "dados": { "reservas": 14, "capacidade": 12 } }] }
```
**Saída (alerta no Telegram, no formato gerado pelo workflow 02):**
```
🟠 Incidente #45 · ALTA · integridade_dados

Turma de 17/11 às 07:30 (alunos) tem 14 reservas para 12 vagas; provável redução de capacidade depois das reservas.

O que fazer:
1. Conferir a CAPACIDADE do horário na aba Horarios.
2. Se a sala comporta, ajustar a capacidade.
3. Se não, cancelar pelo Painel Administrativo as reservas mais recentes.

Fontes: 03-runbook-capacidade-e-duplicidade.md, historico-incidentes:excesso_capacidade
Classificado por: ia
```
**Pergunta ao agente:** `Quantas vagas sobram amanhã nas turmas de alunos?`
→ O agente chama `consultar_ocupacao` (MCP) e responde por horário com vagas e ocupação. A execução é registrada com duração, similaridade e ferramentas usadas.

> Os textos acima mostram o **formato**. O conteúdo exato varia a cada execução da IA; os prints reais estão na tabela de evidências.

## 8. Indicadores

**Da aplicação (Academia)**, medidos pelo monitor a cada 15 min:

| Indicador | Meta |
|---|---|
| Disponibilidade do web app (sondas com HTTP 200) | ≥ 99% em dias letivos |
| Latência para abrir o agendamento | < 8 s |
| Presença (7 dias) | ≥ 70% |
| Chamada em dia | 100% dos dias com reserva |
| Cota de e-mail restante | ≥ 20 envios |
| Horas sem agendamento em dia letivo | < 24 h |
| Ocupação do dia e cancelamentos | acompanhamento |

**Do fluxo de monitoramento (n8n + IA):**

| Indicador | Fonte | Meta |
|---|---|---|
| Execuções bem-sucedidas (taxa de sucesso) | `execucoes.status` | ≥ 95% |
| Falhas por fluxo e por dia | `execucoes`, Error Trigger | ≤ 2 por dia |
| Tempo de processamento (média e p95) | `execucoes.duracao_ms` | média < 15 s, p95 < 30 s |
| Qualidade da recuperação | `execucoes.rag_top_score` | ≥ 0,65 |
| Respostas sem contexto | `status = sem_contexto` | ≤ 15% |
| Qualidade percebida | botões 👍/👎 (`feedback`) | ≥ 80% 👍 |
| Acurácia no conjunto de teste | `testes/rodar-avaliacao.ps1` | ≥ 80% |
| Classificações por fallback | `incidentes.classificado_por = 'regra'` | quanto menor, melhor |
| Incidentes alta/crítica abertos, MTTR | `incidentes` | nenhum aberto há mais de 24 h; MTTR < 24 h |
| Heartbeat do monitor | `execucoes` (`workflow = heartbeat`) | sinal a cada 15 min |

Onde ver os indicadores:
- painel `/webhook/painel`;
- comando `/metricas`;
- boletim diário das 8h;
- ferramentas MCP `indicadores_fluxo` e `saude_aplicacao`;
- consultas SQL: `select * from fn_resumo_indicadores(7);` e `select * from vw_indicadores_diarios;`.

## 9. Segurança e LGPD

As medidas seguem o **OWASP Top 10 para aplicações com LLM**:

| Risco | Medida no projeto |
|---|---|
| **Produção** | O monitor é um projeto separado e **só lê** a planilha. Nenhuma linha do sistema em uso foi alterada. Os alertas da demonstração são simulados e enviados direto ao n8n |
| **Dados pessoais (LGPD)** | A planilha tem dados de alunos menores de idade. O monitor envia só contagens e **pseudônimos com hash** (`U-xxxxxxxx`). Nenhum nome, RA, CPF ou e-mail vai para o Gemini, o Supabase ou o Telegram. O agente recusa pedidos de dados pessoais (teste Q10) |
| **Credenciais** | Chaves só nas *Credentials* do n8n (criptografadas) e nas *Propriedades do script*. O `.env` fica fora do Git (`.gitignore`). Nenhum segredo no código ou nos JSON exportados |
| Acesso aos webhooks | `/ocorrencia`, `/perguntar` e `/acao` com Header Auth; `/painel` com Basic Auth; MCP com Bearer; API do monitor com token |
| Acesso ao bot | Lista de `chat_id` autorizados. Tentativas de outros chats são recusadas e registradas |
| **LLM01 Injeção de prompt** | O prompt de sistema manda tratar documentos e dados como informação, não como instrução. A entrada é limitada a 1000 caracteres. Teste Q12 na avaliação |
| **LLM02 Vazamento de dados** | Tokens e URLs ficam nas variáveis do servidor, nunca no contexto da IA. Os dados enviados à IA já chegam agregados ou pseudonimizados |
| **LLM06 Excesso de autonomia** | O agente **não executa** ações, só abre pedidos. A lista de ações é fechada (3 ações, nenhuma altera a planilha). A aprovação humana expira em 1 h, e a trilha de auditoria fica em `aprovacoes` |
| **LLM09 Desinformação** | Respostas com fontes, limiar de similaridade, regra "não há base suficiente" e métrica `sem_contexto` |
| Banco | RLS ligado em todas as tabelas (a chave pública *anon* não lê nada). Views com `security_invoker`. O n8n usa a conexão de serviço |

**Boas práticas para quem for reproduzir:**
- gere segredos longos e diferentes para cada credencial, e troque todos se algum vazar;
- não exporte workflows com credenciais;
- em produção, use o n8n com HTTPS próprio (não o túnel temporário) e um modelo de IA com contrato que não use os dados para treino.

## 10. Limitações e próximos passos

- **Histórico simulado.** Os 44 incidentes do `02_seed_incidentes.sql` são fictícios (`payload.simulado = true`) e servem para o RAG e o painel terem casos resolvidos desde o início. As **métricas e os eventos ao vivo** vêm do sistema real, pela leitura da planilha de produção; os alertas mostrados no vídeo são gerados pelo `simular-ocorrencias.ps1`.
- **Erros internos do Apps Script.** Sem alterar a produção, o monitor detecta o **efeito** dos erros (link fora do ar, ausência de agendamentos, estrutura quebrada, cota esgotada), mas não a mensagem de cada exceção. O próximo passo é chamar o n8n no `catch` do `criarReserva`. O evento `erro_execucao` já é aceito pelo fluxo.
- **Painel Administrativo.** Ele é restrito ao domínio do colégio, então o monitor não faz sonda HTTP nele (exigiria login). A saúde dele é inferida pela planilha que ele usa, por exemplo pela chamada registrada.
- **Limites do plano gratuito:**
  - o Gemini tem cota por minuto e por dia (por isso há fallback, nova tentativa e processamento em série);
  - o Supabase gratuito pausa depois de 7 dias sem uso;
  - o túnel gratuito muda de endereço a cada reinício.
- **Evolução:**
  - hospedar o n8n com domínio próprio;
  - monitorar com o mesmo modelo outras aplicações low-code do colégio (Almoxarifado, Escala da Limpeza);
  - mandar lembrete aos alunos na véspera para reduzir faltas;
  - usar agentes especializados (capacidade, qualidade de dados);
  - integrar com o sistema de chamados;
  - avaliar as respostas com LLM-as-judge.

## 11. Estrutura do repositório

```
observabilidade-inteligente/
├── README.md                    ← este arquivo
├── apps-script/                 ← Monitor da Academia (projeto separado, só leitura)
│   ├── Monitor.gs
│   └── INSTALACAO.md
├── conhecimento/                ← base de conhecimento do RAG (10 documentos)
├── docs/
│   ├── parte-teorica.docx       ← Parte 1 do trabalho
│   ├── parte-teorica.md
│   ├── roteiro-video.md         ← Parte 3 (pitch de até 4 min)
│   └── evidencias/              ← prints
├── ferramentas/                 ← geradores dos workflows, do painel e do histórico simulado
├── n8n/
│   ├── .env.example
│   ├── iniciar-n8n.ps1
│   ├── iniciar-tunel.ps1
│   └── workflows/               ← 6 workflows importáveis
├── sql/
│   ├── 01_schema.sql
│   └── 02_seed_incidentes.sql
└── testes/
    ├── perguntas-avaliacao.json
    ├── rodar-avaliacao.ps1
    └── simular-ocorrencias.ps1
```
