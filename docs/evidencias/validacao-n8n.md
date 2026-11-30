# Validação técnica dos workflows (16/11/2026)

Teste feito num n8n **2.47.7** local (Node.js 24.22.1), sem acesso aos serviços reais: Supabase, Gemini, Telegram e Monitor da Academia. O objetivo foi confirmar que os 6 workflows importam e abrem sem erro e que a lógica de entrada funciona.

## 1. Importação
`n8n import:workflow --separate --input=n8n/workflows` → **"Successfully imported 6 workflows."**

## 2. Validação dos nós contra as definições do n8n
Script [`ferramentas/validar_workflows.js`](../../ferramentas/validar_workflows.js). Ele carrega as definições reais dos pacotes `n8n-nodes-base` e `@n8n/n8n-nodes-langchain`, incluindo as variantes "Tool" geradas pelo n8n. Para cada nó, confere:
- se o tipo e a `typeVersion` existem;
- se há parâmetros desconhecidos;
- se há parâmetros obrigatórios faltando;
- se os valores de lista são válidos.

Resultado: **109 nós verificados, 0 problemas** (revalidado em 30/11/2026, já com a ferramenta MCP `perfil_de_uso`).

## 3. Editor do n8n
Os 6 workflows foram abertos no editor. Com credenciais de teste (valores falsos) ligadas aos nós, **nenhum nó mostrou aviso** de configuração.

Sem credenciais, o único aviso é o esperado: "Credentials ... are not set". Os ícones restantes nos nós indicam opções configuradas de propósito: *continuar em caso de erro*, *tentar de novo em caso de falha* e *sempre gerar saída*.

## 4. Teste do webhook de coleta (workflow 02 ativo)

| Envio | Resposta | Esperado |
|---|---|---|
| Sem o cabeçalho `X-Monitor-Token` | **403** | bloquear |
| Heartbeat com 4 eventos (2 de `excesso_capacidade`) | **202** `{"recebidos":3}` | agrupar os 2 excessos em 1 incidente |
| Evento crítico `estrutura_invalida` | **202** | aceitar |
| Mesmo evento repetido | **202** | aceitar (a deduplicação ocorre no banco) |
| `turma_lotada` | **202** | aceitar |
| Corpo inválido (`tipo` errado) | **400** com a mensagem do erro | recusar com explicação |

Caminho executado:
1. *Receber ocorrência*
2. *Validar e normalizar*
3. *Corpo válido?*
4. *Responder 202*
5. *Separar eventos*
6. *Um evento por vez*
7. *Incidente aberto igual?*

A execução parou nesse último nó com "Connection refused", porque o Postgres de teste não existe. O fluxo funcionou até o primeiro acesso ao banco.

## O que falta validar (depende das contas reais)
- Gravação no Supabase, busca vetorial e embeddings do Gemini.
- Classificação pela IA e o agente com as ferramentas MCP.
- Mensagens e aprovação no Telegram.
- Chamadas à API do Monitor da Academia.

Essas evidências entram nos prints listados em [LEIA-ME.md](LEIA-ME.md) depois de configurar as credenciais (README, seção 6).
