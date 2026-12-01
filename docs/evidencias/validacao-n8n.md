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

## 5. Teste com os serviços reais (01/12/2026)
Supabase, Gemini e Telegram de verdade; credenciais ligadas aos nós pela CLI do n8n.

| Teste | Resultado |
|---|---|
| Workflow 01 (ingestão) | 10 runbooks + 11 grupos do histórico → **55 trechos** com embeddings no pgvector |
| Webhook 02 sem token / painel sem senha / MCP sem token | **403 / 401 / 403** |
| Ocorrência nova (`app_indisponivel`, simulada) | IA classificou **crítica · disponibilidade**, gravou o incidente e alertou no Telegram |
| Mesma ocorrência repetida | Deduplicada: soma `ocorrencias`, sem novo alerta |
| Servidor MCP (`/mcp/academia`) | `initialize` e `tools/list` com as **7 ferramentas** |
| Pergunta ao agente (Telegram) | Usou `listar_incidentes` (MCP) + runbooks; resposta com diagnóstico, causa, passos e fontes em ~10 s |
| "Descarte o incidente 51" | Agente chamou `solicitar_acao` → pedido #1 com ✅/❌ → aprovado → incidente descartado e confirmação no Telegram |

### Problemas encontrados e corrigidos neste teste
1. **Modelo descontinuado:** `gemini-2.5-flash` deixou de ser liberado para contas novas (HTTP 404). O fallback por regra manteve o fluxo funcionando; o modelo passou a ser `gemini-3.5-flash-lite`.
2. **Mensagens do Telegram recusadas** ("can't parse entities"): o nó usa Markdown por padrão e nomes como `estrutura_invalida` quebram a formatação. Passou a usar HTML com escape automático (e escape de Markdown no pedido de aprovação, que o n8n sempre envia em Markdown).
3. **Agente sem ferramentas:** o MCP Server Trigger v1 só aceita SSE; o cliente usa HTTP Streamable. O servidor foi atualizado para a v2.
4. **Resposta vazia marcada como sucesso:** o erro do sub-nó chegou pela saída normal do agente. *Avaliar resposta* agora trata resposta vazia ou com erro como **falha** e avisa o usuário.
5. **Falha de rede momentânea com o Telegram:** os envios agora tentam de novo até 3 vezes.

## O que falta validar
- Chamadas à API do Monitor da Academia (depende da instalação do `Monitor.gs` no Apps Script).

Os prints estão listados em [LEIA-ME.md](LEIA-ME.md).
