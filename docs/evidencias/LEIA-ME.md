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
| `08-avaliacao.png` | Saída do `testes/rodar-avaliacao.ps1` com a acurácia |
| `09-erro-tratado.png` | Execução no n8n mostrando o caminho de erro (fallback por regra, *Tratar falha* ou Error Trigger) |
| `10-mcp.png` | (Opcional) Claude Desktop listando as ferramentas do servidor MCP |
| `11-supabase-incidentes.png` | Tabela `incidentes` com colunas `categoria`, `severidade`, `classificado_por`, `ocorrencias` |
| `13-perfil-vs-relatorio.png` | Log do `testarPerfil` (outubro/2026) ao lado da tabela do relatório manual, de `apps-script/INSTALACAO.md`. **Sem o e-mail original**, que tem nomes |
| `14-teste-monitor.png` | Saída do `node testes/teste-monitor.js apps-script/Monitor.gs` com "TODOS OS TESTES PASSARAM" |
| `12-monitor-apps-script.png` | Log do `testarMonitor` no editor do Apps Script com as métricas reais (no ar, latência, reservas, presença, cota) |

Dica: para o print 09, desligue a internet por alguns segundos ou troque temporariamente a chave do Gemini por uma inválida e rode `simular-ocorrencias.ps1`. O incidente deve ser gravado com `classificado_por = regra`. Depois volte a chave correta.

**LGPD:** nos prints da planilha, esconda as colunas Nome e Identificador e não mostre as abas `Alunos` e `Colaboradores`.
