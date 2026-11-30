# Roteiro do vídeo pitch (até 4 minutos)

**Ferramenta sugerida:** Loom (gratuito, até 5 min por vídeo) ou OBS Studio + YouTube "não listado".

**Antes de gravar:**
1. Deixe o n8n e o túnel no ar, com os workflows ativos.
2. Abra o Telegram no computador (Telegram Desktop ou web) e o painel no navegador.
3. O monitor fica ligado à **planilha de produção**, só lendo. Nada é alterado no sistema dos alunos.
4. Deixe um PowerShell aberto na pasta `testes`, pronto para rodar `.\simular-ocorrencias.ps1 -Token "SEU_TOKEN_INTERNO"`.
5. Faça um ensaio antes, para o painel e o histórico já terem dados.

> **LGPD no vídeo:** não mostre as abas `Alunos`, `Colaboradores` nem os nomes da aba `Reservas`. Mostre a tela inicial do agendamento, a aba `Horarios` e a coluna de quantidade. Se precisar mostrar `Reservas`, esconda as colunas Nome e Identificador.

| Tempo | Tela | O que falar (resumo) | Item da rubrica |
|---|---|---|---|
| 0:00-0:30 | Tela inicial do agendamento ("Sou Aluno / Sou Colaborador") | "Este é o agendamento da academia do colégio, em uso todos os dias por alunos e colaboradores. É low-code: Planilhas e Apps Script. Funciona, mas é uma caixa-preta. Se a gravação falha, o aluno vê um erro genérico e desiste. Se o link cai, se alguém renomeia uma coluna ou se a cota de e-mail acaba, ninguém fica sabendo. E chamada não feita e faltas passam batido. Até a análise de uso é manual: em novembro, a professora da academia montou à mão o relatório de outubro e descobriu que 58% dos alunos foram uma única vez." Mostre o relatório **só com os números**, sem o e-mail original (ele tem nomes). | Problema |
| 0:30-1:10 | Diagrama do README, depois o `Monitor.gs` e o editor do n8n | "Construí uma camada de observabilidade sem mexer em uma linha do sistema em produção. Um monitor separado, também em Apps Script, testa o site e lê a planilha a cada 15 minutos. Ele envia métricas e problemas ao n8n, que classifica com IA, registra no Supabase e alerta no Telegram. Um agente responde perguntas, e um servidor MCP expõe as ferramentas. Nenhum dado pessoal sai da planilha: só contagens e pseudônimos." Mostre rapidamente os workflows 02 e 03. | Solução e sistemas integrados |
| 1:10-1:50 | Workflow 01, tabela `documents` no Supabase, workflow 04 | "O RAG: escrevi runbooks a partir do código real, e eles viram embeddings do Gemini guardados no pgvector junto com o histórico de incidentes. Para cada ocorrência, o fluxo busca os trechos mais parecidos e grava a similaridade, que vira um indicador. O MCP: este workflow é um servidor MCP com 7 ferramentas, como ocupação das turmas, saúde do app e perfil de uso do mês, e o agente é um cliente MCP. O mesmo servidor funciona no Claude Desktop." | RAG, embeddings, base vetorial, MCP, IA |
| 1:50-2:50 | Monitor → PowerShell → Telegram → n8n | **Demonstração ao vivo:**<br>1. No editor do monitor, rode `testarMonitor` e mostre no log os números **reais** do agendamento (no ar, latência, reservas de hoje, presença).<br>2. Rode `simular-ocorrencias.ps1` ("simulando o que o monitor envia quando encontra um problema") e mostre o alerta chegando com severidade, recomendação e fontes.<br>3. Pergunte ao bot: "quantas vagas tem hoje?" (dado real, via MCP) e depois "como resolver o incidente N?". Mostre as respostas com fontes e ferramentas.<br>4. Pergunte: "qual o horário de pico de outubro e quais séries participam menos?". O agente usa `perfil_de_uso` (MCP) e a linha de base do RAG.<br>5. Peça: "mande o relatório de utilização para a coordenação". Mostre o pedido de aprovação, clique em Aprovar e mostre o e-mail com os mesmos indicadores que a professora montava à mão. | Demonstração de ponta a ponta + supervisão humana |
| 2:50-3:30 | Painel, `/metricas`, execução com erro | "Tudo é medido. Da aplicação: se está no ar, a latência, reservas, presença e cota de e-mail. Do fluxo: taxa de sucesso, tempo, similaridade do RAG e 👍/👎. Se a IA cai, um fallback por regra classifica. Se qualquer workflow falha, o Error Trigger registra e alerta. Se o monitor para, o vigia abre um incidente crítico. Rodei 13 perguntas de avaliação, incluindo tentativa de injeção de prompt e pedido de dados de aluno, e tive X% de acurácia. E o relatório automático de outubro bate com o da professora." Mostre o painel e o resultado do `rodar-avaliacao.ps1`. | Monitoramento e confiabilidade |
| 3:30-4:00 | README (seção 10) ou o próprio rosto | "Os ganhos: o problema é detectado em minutos, e não quando um aluno reclama; o relatório que levava horas de trabalho manual sai pronto; a resposta vem com o procedimento e o histórico; as ações são sempre aprovadas por uma pessoa; os dados dos alunos ficam protegidos; e tudo com custo zero, sem tocar no sistema em uso. Próximos passos: lembrete automático para reduzir faltas, monitorar outras aplicações do colégio e capturar cada exceção do agendamento." | Benefícios e expansão |

## Dicas
- Grave em 1080p, com a fonte do editor aumentada (Ctrl + no navegador).
- Ensaie a demonstração ao vivo duas vezes antes de gravar. A IA às vezes demora de 5 a 10 s.
- Antes de cada ensaio, rode `limparEnviados` no monitor, senão o mesmo problema só é reenviado depois de 2 h.
- Se o Gemini estiver no limite, mostre o fallback: também é uma evidência de confiabilidade.
- No vídeo, diga claramente que os alertas da demonstração são simulados e que os números do agendamento são reais. Essa transparência conta a favor.
- No fim, cole o link do vídeo no README e na entrega (público ou não listado).
