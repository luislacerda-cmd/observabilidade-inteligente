# Runbook: falhas nas integrações do fluxo de monitoramento (n8n)

**Categoria:** falha_integracao / disponibilidade

## Gemini (IA): "429 Resource has been exhausted" ou "quota exceeded"
- **Causa:** limite por minuto ou por dia do plano gratuito.
- **Comportamento esperado:**
  - no fluxo de coleta, a classificação cai no **fallback por regra** (`classificado_por = regra`);
  - no agente, o usuário recebe uma mensagem de indisponibilidade e a execução é registrada como `falha`.
- **Ação:** aguardar 1 minuto. Se for o limite diário, a IA só volta no dia seguinte. Avaliar trocar por um modelo mais leve.

## Supabase / Postgres: "connection terminated", "timeout", "ENOTFOUND"
- **Causa 1:** o projeto do plano gratuito foi **pausado** depois de 7 dias sem uso. Ação: reativar no painel do Supabase.
- **Causa 2:** a conexão direta (porta 5432) só funciona por IPv6. Ação: usar o **Session pooler** (IPv4) na credencial Postgres do n8n.

## Telegram: bot não responde
- **Causa:** o webhook do Telegram aponta para um endereço que mudou. O túnel gratuito gera um endereço novo a cada reinício.
- **Ação:**
  1. Atualizar `WEBHOOK_URL` no `.env` e reiniciar o n8n.
  2. **Desativar e ativar** o workflow do agente, para registrar o webhook de novo.
  3. Atualizar também `N8N_WEBHOOK_URL` no Monitor da Academia.

## Sem heartbeat (evento `sem_heartbeat`)
- **Causa:**
  - o gatilho de 15 min do Monitor da Academia parou (autorização revogada, cota de execução);
  - o endereço do túnel mudou;
  - o n8n ficou fora do ar.
- **Ação:**
  1. No projeto "Monitor da Academia", ver **Execuções** e **Acionadores**.
  2. Rodar `instalarMonitor` para recriar o gatilho.
  3. Conferir se o n8n está no ar e se `N8N_WEBHOOK_URL` está atualizado.
- **Severidade: crítica**, porque sem heartbeat nenhum outro alerta da Academia chega.
- **Importante:** `sem_heartbeat` indica falha **do monitoramento**, não necessariamente do agendamento. Para saber se o agendamento está no ar, abra o link público.

## MCP: "Could not connect to MCP server"
- **Causa:** o workflow do servidor MCP (04) está desativado, ou o token Bearer é diferente no servidor e no cliente.
- **Ação:** ativar o workflow 04 e conferir a credencial Bearer nos dois lados.

## API do monitor: "não autorizado" ou HTML em vez de JSON
- **Causa:**
  - `APPS_SCRIPT_TOKEN` (n8n) diferente de `API_TOKEN` (Apps Script);
  - ou a implantação do monitor não está como "Qualquer pessoa" (nesse caso o Google devolve a página de login em HTML).
- **Ação:** igualar os tokens e revisar **Implantar > Gerenciar implantações** no projeto do monitor.
