# Roteiro do vídeo pitch (até 4 minutos)

**Gravação:** OBS Studio (grátis) ou Loom (grátis, até 5 min). Publicar no YouTube como **não listado**.
**Ritmo:** cerca de 130 palavras por minuto. O texto abaixo tem cerca de 500 palavras e cabe em 4 min com as pausas da demonstração.

## Antes de gravar (checklist)
1. n8n e túnel no ar. Se o PC reiniciou, a URL do túnel mudou: atualize `.env` e `N8N_WEBHOOK_URL` no monitor.
2. Abra em abas: o agendamento público, o painel (`/webhook/painel`), o Telegram Desktop ou Web com o bot, o README no GitHub e as imagens `docs/evidencias/13-perfil-vs-relatorio.png` e `09-erro-tratado.png`.
3. Deixe um PowerShell aberto na pasta do projeto com o comando da demonstração já digitado. Ele lê o token do `.env` **sem mostrar na tela**:
   ```powershell
   $t=((Get-Content n8n\.env) | ? { $_ -like 'TOKEN_INTERNO=*' }).Substring(14); .\testes\simular-ocorrencias.ps1 -Token $t
   ```
4. Ensaie uma vez inteira. Antes de gravar, rode `limparEnviados` no monitor.

> **Nunca aparecer no vídeo:** o arquivo `.env`, as credenciais do n8n, as Propriedades do script no Apps Script, o login do painel, a chave do Gemini, o token do bot e as abas `Alunos`/`Colaboradores` ou nomes da aba `Reservas` (LGPD).

## Roteiro

| Tempo | Tela | Fala | Rubrica |
|---|---|---|---|
| **0:00-0:30** | Tela inicial do agendamento ("Sou Aluno / Sou Colaborador") | "Este é o agendamento da academia do Colégio Anglo Morumbi, usado todos os dias por alunos e colaboradores. É low-code: Google Planilhas e Apps Script. Funciona, mas é uma caixa-preta. Se o link cai, se alguém renomeia uma coluna ou se a cota de e-mail acaba, ninguém fica sabendo. E a análise de uso era manual: a professora montou à mão o relatório de outubro." | Problema |
| **0:30-1:05** | Diagrama do README e lista de workflows (`01-workflows.png`) | "Construí uma camada de observabilidade **sem alterar uma linha do sistema em produção**. Um monitor separado, só de leitura, testa o site e confere a planilha a cada 15 minutos. Ele manda métricas e problemas para o n8n, que classifica com IA, grava no Supabase e alerta no Telegram. Nenhum dado pessoal sai da planilha: só contagens e pseudônimos. Tudo com ferramentas gratuitas." | Solução e integração |
| **1:05-1:35** | `02-ingestao.png`, depois o workflow 04 no n8n | "O conhecimento vem de runbooks que escrevi a partir do código real, além do histórico de incidentes resolvidos. São 55 trechos transformados em embeddings do Gemini e guardados no pgvector. Este workflow é um **servidor MCP** com 7 ferramentas, como ocupação, saúde do app e perfil de uso, e o agente consome essas ferramentas como cliente MCP." | RAG, embeddings, MCP |
| **1:35-2:45** | **Demonstração ao vivo**: PowerShell → Telegram | 1. Rode o comando: "Vou simular o que o monitor envia quando encontra um problema." Mostre o alerta 🔴 chegando com severidade, o que fazer e a fonte.<br>2. Pergunte ao bot: **"Como está a ocupação da academia nesta semana?"** "Aqui a resposta vem de dados reais, pela ferramenta MCP `consultar_ocupacao`."<br>3. Pergunte: **"Quais incidentes críticos estão abertos e o que devo fazer primeiro?"** Mostre as fontes e a ferramenta.<br>4. Peça: **"Descarte o incidente 52, foi um teste."** Use um incidente marcado com [TESTE]: o 52 ou o 53, se o 52 já tiver sido descartado no ensaio. "O agente **não executa**: ele abre um pedido." Toque em ✅ Aprovar e mostre "executada". | Demonstração ponta a ponta + supervisão humana |
| **2:45-3:30** | `13-perfil-vs-relatorio.png`, depois o painel | "O resultado que mais me orgulha: o monitor calculou sozinho o perfil de outubro, e ele **bate com o relatório da professora**: 190 presenças, 50 pessoas, 19 dias, mesmos horários de pico. E ele achou o que ninguém tinha visto: nenhuma chamada registrada em outubro, 45 chamadas de novembro arquivadas no mês errado e 138 linhas vazias. Tudo é medido no painel: disponibilidade, latência, reservas, taxa de sucesso, tempo de resposta e similaridade do RAG." | Monitoramento e valor gerado |
| **3:30-3:45** | `09-erro-tratado.png` e `08-avaliacao.md` | "E quando algo falha? Quando o modelo do Gemini saiu do ar, o fallback por regra classificou a ocorrência e nada parou. Na avaliação automática com 13 perguntas, incluindo tentativa de injeção de prompt, o agente acertou 85%." | Confiabilidade e avaliação |
| **3:45-4:00** | README ou a câmera | "Resultado: problemas detectados em minutos, e não quando o aluno reclama; o relatório que levava horas sai pronto; toda ação passa por uma pessoa; e os dados dos alunos ficam protegidos. Custo zero, sem tocar no sistema em uso. Próximos passos: lembrete para reduzir faltas e monitorar outros sistemas do colégio. Obrigado!" | Benefícios e expansão |

## Se algo der errado na hora
- **A IA demorou:** espere de 10 a 15 s. Se passar disso, diga "a IA está no limite do plano gratuito; o fallback garante a classificação" e mostre `09-erro-tratado.png`.
- **O alerta não chegou:** o mesmo problema é deduplicado. Ele só soma ocorrência e não gera alerta novo. Explique isso, porque também é uma funcionalidade, e mostre o alerta anterior no histórico do Telegram.
- **O agente respondeu "não há base suficiente":** é o comportamento correto quando faltam dados. Ele não inventa.

## Transparência (diga no vídeo)
- Os **números do agendamento e do perfil são reais**, lidos da planilha só para leitura.
- Os **alertas da demonstração são simulados**, porque não se provoca falha em produção.
- O histórico antigo de incidentes (ids 1 a 44) é simulado, para dar base ao RAG.

## Depois de gravar
1. Envie ao YouTube como **não listado** e teste o link numa janela anônima.
2. Coloque o link no README e na `MENSAGEM DE ENTREGA.md`.
