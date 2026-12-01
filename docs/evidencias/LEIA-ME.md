# Evidências: o que capturar

Salve os prints nesta pasta com os nomes abaixo (PNG). O README já aponta para eles.

| Arquivo | O que deve aparecer |
|---|---|
| `01-workflows.png` | Lista dos 6 workflows ativos no n8n |
| `02-ingestao.png` | Execução verde do workflow 01 + tabela `documents` no Supabase (Table Editor) com `content` e `metadata.fonte` |
| `03-alerta.png` | Alerta de incidente no Telegram (severidade, recomendação, fontes) |
| `04-agente.png` | Pergunta e resposta do agente com 📚 Fontes, 🔧 Ferramentas e botões 👍/👎 |
| `05-aprovacao.png` | Mensagem "Pedido de ação #N" com ✅/❌ e depois a mensagem de resultado |
| `06-metricas.png` | Resposta do comando `/metricas` |
| `07-painel.png` | Painel `/webhook/painel` (blocos Academia e fluxo) |
| [`08-avaliacao.md`](08-avaliacao.md) | Saída real do `testes/rodar-avaliacao.ps1`: acurácia de 85%, tempos e análise das falhas |
| `09-erro-tratado.png` | Execução no n8n mostrando o caminho de erro (fallback por regra, *Tratar falha* ou Error Trigger) |
| `10-mcp.png` | (Opcional) Claude Desktop listando as ferramentas do servidor MCP |
| `11-supabase-incidentes.png` | Tabela `incidentes` com colunas `categoria`, `severidade`, `classificado_por`, `ocorrencias` |
| `13-perfil-vs-relatorio.png` + [`13-perfil-vs-relatorio.md`](13-perfil-vs-relatorio.md) | Log do `testarPerfil` (outubro/2026) e a comparação com o relatório manual, incluindo os problemas de dados encontrados. **Sem o e-mail original**, que tem nomes |
| [`14-teste-monitor.md`](14-teste-monitor.md) | Saída real do `node testes/teste-monitor.js apps-script/Monitor.gs`: 33 verificações, "TODOS OS TESTES PASSARAM" |
| [`validacao-n8n.md`](validacao-n8n.md) | Validação técnica dos workflows e teste com os serviços reais (problemas encontrados e corrigidos) |
| `12-monitor-apps-script.png` | Log do `testarMonitor` no editor do Apps Script com as métricas reais (no ar, latência, reservas, presença, cota) |

**Como foram geradas (01/12/2026):**
- As imagens 01, 02, 09 e 11 foram geradas com **dados reais**, a partir de consultas somente leitura ao banco local do n8n e ao Supabase. Cada uma indica a fonte no cabeçalho.
- A imagem 07 é o próprio HTML do painel (`/webhook/painel`), capturado com o Edge em modo sem janela.
- As imagens 04, 05 e 12 são prints de tela do Telegram e do Apps Script.

Dica: para o print 09, desligue a internet por alguns segundos ou troque temporariamente a chave do Gemini por uma inválida e rode `simular-ocorrencias.ps1`. O incidente deve ser gravado com `classificado_por = regra`. Depois volte a chave correta.

**LGPD:** nos prints da planilha, esconda as colunas Nome e Identificador e não mostre as abas `Alunos` e `Colaboradores`.
