# Observabilidade Inteligente: monitoramento de uma aplicação low-code com RAG, MCP e agentes de IA

**Aluno:** Luis Henrique Lacerda · **RA:** 115120 · **Curso:** Graduação Tecnológica em Inteligência Artificial e Automação Digital
**Disciplina:** Métricas e Monitoramento de Aplicações Low Code · **Instituição:** UniFECAF · **Data:** dezembro de 2026
**Repositório:** https://github.com/luislacerda-cmd/observabilidade-inteligente · **Vídeo:** https://youtu.be/D2q44EeQQBk

## 1. Contextualização do desafio

O cenário proposto descreve uma organização que depende de aplicações low-code e automações, mas não enxerga o que acontece dentro delas. As informações técnicas estão espalhadas, as falhas se repetem sem que ninguém perceba o padrão e a investigação depende de quem construiu o sistema. Escolhi um caso real com essas características, e que está em uso: o **sistema de agendamento da academia escolar do Colégio Anglo Morumbi**, construído em Google Planilhas com Google Apps Script.

A aplicação tem duas partes. Um web app público permite que alunos e colaboradores se identifiquem, escolham um dia da semana e uma turma e recebam a confirmação por e-mail. Um Painel Administrativo, restrito ao domínio do colégio, permite que a coordenação acompanhe a ocupação, faça a chamada e cancele reservas. As regras de negócio somam cerca de nove mil linhas de Apps Script, como o limite de três dias por semana, a capacidade por turma e o bloqueio de feriados.

Como toda aplicação low-code, porém, ela não oferece observabilidade. Quando a gravação de uma reserva falha, o erro é registrado só no log interno do Apps Script, que ninguém acompanha. O aluno vê uma mensagem genérica e desiste. Ninguém é avisado se o link sai do ar por causa de uma implantação nova, se um cabeçalho da planilha é renomeado e o agendamento para de listar horários, ou se a cota diária de e-mail do Google acaba e as confirmações deixam de chegar. Também passam despercebidos problemas operacionais com impacto direto no objetivo do sistema, que é fazer a vaga chegar a quem vai treinar: a chamada que não foi feita, faltas recorrentes, turmas com mais reservas do que vagas depois de uma mudança de capacidade e o fechamento mensal esquecido.

A análise de uso também depende de especialistas. Em 6 de novembro de 2026, a professora responsável pela academia enviou à coordenação um relatório de utilização de outubro, elaborado à mão a partir dos registros do aplicativo. Os números mostram que o sistema é usado de verdade e apontam um problema de negócio relevante:
- 190 presenças de 50 pessoas no mês;
- colaboradores com 71% das presenças e 5,6 idas por pessoa, contra 2,2 dos alunos;
- 58% dos alunos foram uma única vez;
- 73% das reservas dos alunos feitas com menos de uma hora de antecedência.

O relatório é valioso, mas mensal, posterior aos fatos e dependente de uma especialista para ser montado. É exatamente o tipo de análise que este projeto torna contínua e automática.

Integrar **dados, IA e automação** resolve três lacunas ao mesmo tempo:
- A **automação** (n8n) transforma sinais dispersos em um fluxo contínuo de coleta, registro e alerta.
- A **recuperação de conhecimento** (RAG) faz cada ocorrência chegar acompanhada do procedimento de correção e do histórico de casos parecidos.
- A **IA generativa** classifica a ocorrência, resume o impacto e conversa com a equipe em linguagem natural.

Com isso, a operação deixa de depender de um especialista disponível e ganha um histórico mensurável.

## 2. Arquitetura da solução

A solução tem cinco componentes:
- um monitor em Apps Script;
- seis workflows no n8n;
- um banco Supabase (PostgreSQL com a extensão pgvector);
- o modelo Google Gemini;
- um bot no Telegram.

Uma decisão central foi **não alterar o sistema em produção**. O monitor é um projeto Apps Script separado que apenas lê a planilha. Se o monitoramento falhar, o agendamento continua funcionando.

**Fontes de dados**
- **O próprio web app**, testado a cada 15 minutos por uma requisição HTTP, como um usuário abrindo a página. Isso mede disponibilidade e latência.
- **A planilha da aplicação.** O monitor verifica 15 tipos de problema: estrutura de abas e cabeçalhos, excesso de capacidade, reservas duplicadas, limite semanal, reservas em feriado, chamada pendente, taxa de faltas, ausência de agendamentos em dia letivo, fechamento mensal e cota de e-mail. Ele também calcula indicadores de uso, como reservas e ocupação do dia, presença dos últimos sete dias e cancelamentos. Para qualquer mês, inclusive os já arquivados na planilha de histórico, calcula o **perfil de uso**: presenças, pessoas diferentes, recorrência, séries e setores, horários de pico e antecedência das reservas. É o mesmo conteúdo do relatório manual da professora, sem nomes.
- **A base de conhecimento**: dez documentos. Nove foram escritos a partir do código real (visão geral, seis runbooks, política de ações e LGPD, indicadores e metas). O décimo registra os números agregados do relatório de outubro, que servem de linha de base para comparar os meses seguintes.
- **O histórico de incidentes** registrado no banco.

**Fluxo**
- *01 Ingestão RAG:* lê os runbooks e o histórico de incidentes encerrados, divide em trechos, gera embeddings e grava na base vetorial. Roda sob demanda e toda semana, para incorporar os casos novos.
- *02 Coleta e classificação:*
  - recebe o heartbeat por webhook autenticado, valida o conteúdo, responde na hora e registra as métricas;
  - agrupa eventos repetidos e deduplica contra incidentes abertos;
  - recupera o runbook relevante e pede à IA a classificação e a recomendação;
  - grava o incidente e alerta no Telegram quando a severidade é alta ou crítica.
- *03 Agente investigador:* recebe perguntas pelo Telegram e recupera trechos da base vetorial. Aciona um agente de IA que consulta dados ao vivo por ferramentas MCP, registra a execução e devolve a resposta com fontes e botões de avaliação.
- *04 Servidor MCP:* publica sete ferramentas: ocupação das turmas, saúde da aplicação, perfil de uso do mês, incidentes, falhas recorrentes, indicadores e solicitação de ação.
- *05 Aprovação humana:* recebe pedidos de ação e os valida contra uma lista fechada. Envia ao responsável com botões Aprovar e Rejeitar e só executa depois da aprovação.
- *06 Monitoramento:* captura falhas de qualquer workflow, vigia o heartbeat, envia um boletim diário e publica um painel web com os indicadores da aplicação e do fluxo.

**Integração.** Os componentes se comunicam por HTTP:
- o monitor chama o webhook do n8n, e o n8n chama a API do monitor, protegida por token;
- o agente fala com o servidor MCP pelo transporte *Streamable HTTP*;
- o servidor MCP chama o workflow de aprovação por um webhook interno.

Todo o estado (vetores, incidentes, execuções e aprovações) fica no mesmo PostgreSQL, o que simplifica as consultas de indicadores.

## 3. Aplicação de RAG e MCP

**RAG.** Um modelo de linguagem não conhece os detalhes de uma aplicação interna. Perguntado por que uma turma ficou com mais reservas do que vagas, ele inventa uma explicação plausível, mas genérica. O RAG resolve isso em três etapas:
1. **Indexação:** cada documento é dividido em trechos de cerca de 900 caracteres, com sobreposição de 120. Cada trecho vira um vetor de 3072 dimensões pelo modelo `gemini-embedding-001`.
2. **Recuperação:** a pergunta ou a ocorrência é convertida em vetor da mesma forma, e o banco devolve os trechos mais próximos pela distância de cosseno (função `match_documents`).
3. **Geração:** esses trechos entram no prompt, e o modelo é instruído a responder somente com base neles, citando a fonte.

Três decisões tornam o RAG mensurável e confiável:
1. A **similaridade do melhor trecho** é gravada em cada execução, o que cria um indicador da qualidade da recuperação.
2. Existe um **limiar** de 0,55. Trechos abaixo dele são descartados. Se nada sobrar, o agente responde que não há base suficiente, em vez de inventar.
3. O **histórico de incidentes encerrados** também é indexado, então a base aprende. Quando um problema se repete, a resposta já traz como ele foi resolvido da última vez e quanto tempo levou.

**MCP.** O Model Context Protocol padroniza como um agente descobre e usa ferramentas. O projeto usa o protocolo nos dois papéis:
- como **servidor**, o workflow 04 publica as ferramentas da academia, com descrições e parâmetros tipados;
- como **cliente**, o agente do workflow 03 se conecta a esse servidor e decide quais ferramentas chamar.

A vantagem é o desacoplamento: as ferramentas são definidas uma única vez e podem ser usadas por outros clientes MCP, como o Claude Desktop, sem nenhuma alteração. O MCP também é o ponto de **controle do uso de ferramentas**. O servidor expõe apenas leituras, e só de dados agregados, além de uma ferramenta que abre pedidos. Nenhuma ferramenta altera a planilha.

## 4. Uso da inteligência artificial

A IA executa quatro atividades distintas:

1. **Classificação de ocorrências** (workflow 02). Para cada incidente novo, o modelo considera o runbook recuperado e escolhe:
   - a categoria, entre nove possíveis: disponibilidade, desempenho, integridade de dados, regra de negócio, processo operacional, capacidade, limite da plataforma, falha da aplicação e falha de integração;
   - a severidade, de baixa a crítica.

   A saída é estruturada em JSON por um *output parser*, o que permite validar os campos antes de gravar.
2. **Síntese e recomendação** (workflow 02). O modelo escreve um resumo de uma frase e até três passos de correção baseados no runbook, citando as fontes. O valor aparece ao diferenciar situações parecidas na forma e diferentes no impacto. Uma turma lotada é um sinal de demanda, de severidade baixa. Uma turma com mais reservas do que vagas é um problema de integridade, de severidade alta, porque alguém vai chegar e não ter lugar.
3. **Investigação conversacional** (workflow 03). Um agente com memória curta responde perguntas da equipe combinando conhecimento recuperado e dados ao vivo das ferramentas MCP. Ele decide sozinho quais ferramentas chamar, em até seis iterações. Exemplos: "o agendamento está no ar?", "quantas vagas sobram amanhã às 7h30?", "como resolver o incidente 12?", "quais séries participam menos e como isso mudou em relação a outubro?". Na última, o agente combina o perfil de uso do mês, obtido pela ferramenta MCP, com a linha de base de outubro, recuperada pelo RAG.
4. **Boletim diário** (workflow 06). O modelo transforma os dados das últimas 24 horas em um texto curto, com o status geral da aplicação e do fluxo, a comparação com as metas e as prioridades do dia.

## 5. Confiabilidade e segurança

**Desafios encontrados**
- **Volume.** A verificação roda a cada 15 minutos e um problema costuma persistir por horas. Repetir o mesmo alerta esgotaria a cota gratuita da IA e lotaria o Telegram. A solução tem três camadas:
  - o monitor só reenvia um mesmo problema depois de duas horas;
  - o n8n agrupa eventos do mesmo tipo;
  - o n8n deduplica contra incidentes abertos, somando ocorrências em vez de abrir incidentes novos.
- **Latência.** A IA leva segundos, e o monitor não pode esperar. Por isso o webhook responde 202 imediatamente e processa em seguida.
- **Falhas silenciosas.** Sem alterar o código em produção, não é possível capturar cada exceção. O monitor detecta o efeito dessas falhas: página fora do ar, estrutura quebrada, cota esgotada e ausência de agendamentos em dia letivo.

**Qualidade das informações.** Os dados de entrada são validados (tipo de evento, campos obrigatórios, tamanho). A saída da IA é validada contra listas de categorias e severidades permitidas, e as respostas citam fontes. A qualidade é medida de três formas:
- similaridade da recuperação;
- avaliação 👍/👎 dos usuários;
- um conjunto de 13 perguntas de teste com resultados esperados.

**Tratamento de erros.** Há três camadas:
1. Tentativas automáticas nos nós de IA: três tentativas, com cinco segundos de intervalo.
2. Saídas de erro com alternativa. Se a classificação falha, uma regra determinística classifica o incidente. Se o agente falha, o usuário recebe uma mensagem clara e a falha é registrada.
3. Um workflow de erro global, que registra qualquer falha não prevista, abre um incidente de integração (deduplicado) e alerta a equipe.

Além disso, um vigia abre um incidente crítico se o monitor ficar 30 minutos sem enviar sinal.

**Proteção de credenciais e de dados pessoais**
- As chaves de API ficam nas credenciais criptografadas do n8n e nas propriedades do script.
- O arquivo de configuração local fica fora do controle de versão.
- Todos os webhooks exigem autenticação.
- O banco tem segurança por linha ativada.
- Os tokens nunca entram no contexto do modelo.

A planilha tem dados de alunos, muitos menores de idade. Por isso o projeto segue a LGPD com minimização e pseudonimização: só contagens saem da planilha. Quando é preciso apontar uma pessoa, o monitor usa um pseudônimo gerado por hash, que não pode ser revertido. Nenhum nome, RA ou e-mail chega à IA, ao banco ou ao Telegram, e o agente recusa pedidos de dados pessoais.

**Supervisão humana.** O agente não altera dados. As ações possíveis formam uma lista fechada:
- enviar à coordenação o relatório de utilização do mês anterior, com o resumo da semana. É o relatório que antes era montado à mão, agora gerado automaticamente e sem nomes;
- fechar um incidente;
- descartar um incidente.

Cada pedido é registrado e só é executado depois que um responsável aprova no Telegram. O pedido expira em uma hora. Cancelar reservas ou mudar horários continua sendo tarefa da coordenação, no Painel Administrativo. Isso segue a recomendação do OWASP sobre excesso de autonomia em aplicações com LLM: a IA amplia a capacidade de análise, mas a decisão continua humana e auditável.

## 6. Resultados no funcionamento real

Em 1º de dezembro de 2026, a solução foi posta para funcionar com todos os serviços reais: Supabase, Gemini, Telegram e a planilha da academia, esta só para leitura. As evidências estão na pasta `docs/evidencias` do repositório.

**O perfil automático reproduziu o relatório manual.** Calculado pelo monitor a partir da planilha de histórico, o perfil de outubro bateu com o relatório da professora:
- 190 presenças de 50 pessoas (26 alunos e 24 colaboradores), em 19 dias;
- 2,2 e 5,6 idas por pessoa; 58% e 29% foram uma única vez;
- 73% e 32% das reservas feitas com menos de uma hora de antecedência (o relatório trazia 31%);
- picos às 14h e 17h para alunos e às 18h30 para colaboradores.

O que levava horas de trabalho manual passou a sair em segundos.

**O monitor encontrou problemas que ninguém tinha visto.** Na primeira tentativa, o perfil mostrou zero presenças. A investigação, feita com uma função que lê apenas cabeçalhos e contagens, revelou:
- nenhuma das 190 reservas de outubro teve a chamada registrada (o relatório manual, na prática, contou reservas);
- 45 chamadas de novembro tinham sido arquivadas na aba de outubro;
- 138 linhas vazias e um cabeçalho duplicado na mesma aba.

Isso é observabilidade aplicada aos dados, e não só à infraestrutura. O monitor passou a calcular a cobertura da chamada e a qualidade das abas, e a correção foi deixada com a equipe responsável, sem alterar a produção.

**Qualidade do agente.** Na avaliação automática com 13 perguntas, incluindo uma tentativa de injeção de prompt e uma pergunta fora do escopo, o agente acertou 11 (85%, meta de 80%). O tempo médio foi de 2,5 s, com p95 de 3,5 s, e a similaridade média da recuperação ficou em 0,70. As duas falhas foram de escolha de fonte, e não de conteúdo errado. Em uma, com a ocupação quase zerada do início de dezembro, o agente tratou o número baixo como falta de dados. Na outra, respondeu certo pelo documento do RAG sem chamar a ferramenta de perfil. As duas viraram ajustes de prompt.

**O teste real também expôs falhas, e o desenho as absorveu.** O modelo de IA inicialmente escolhido havia sido descontinuado para contas novas. A classificação por regra manteve o fluxo funcionando até a troca do modelo. Também apareceram:
- incompatibilidade de transporte entre o cliente e o servidor MCP;
- formatação de mensagens recusada pelo Telegram;
- um indicador de tempo distorcido pela espera das aprovações humanas, que passou a ficar fora da média (5,2 s, com p95 de 13,4 s).

Cada problema foi registrado, corrigido e revalidado. O ciclo completo também funcionou: o agente pediu o descarte de um incidente de teste, o pedido foi aprovado no Telegram e só então executado.

## 7. Reflexão final

O protótipo mostra que é possível dar a uma aplicação low-code em uso real um nível de observabilidade comparável ao de sistemas maiores, usando apenas ferramentas gratuitas e sem mudar uma linha do sistema em produção. A evolução para um ambiente real passaria por seis frentes:
- **Infraestrutura:** hospedar o n8n com domínio e HTTPS próprios e usar um modelo de IA com contrato que garanta que os dados não sejam usados para treino.
- **Novas fontes de dados:** enviar ao n8n as exceções do próprio agendamento, com uma linha no tratamento de erro, e monitorar com o mesmo modelo outras aplicações low-code do colégio, como o almoxarifado.
- **Agentes especializados:** um agente de capacidade que sugira abrir turmas nos horários que lotam com frequência e um que acompanhe faltas recorrentes, ambos sujeitos à mesma aprovação humana.
- **Integrações:** lembrete automático aos alunos na véspera do treino, para reduzir faltas e as reservas de última hora, e abertura de chamados no sistema de suporte.
- **Engajamento e qualidade dos dados:** o relatório de outubro mostrou que a principal dificuldade é a adesão dos alunos, sobretudo da 1ª série. O perfil de uso mensal permite medir o efeito das ações de engajamento mês a mês. Para medir a presença real, e não só as reservas, o primeiro passo é garantir o registro da chamada, que o monitor agora acompanha.
- **Monitoramento avançado:** detecção de anomalias na demanda, avaliação automática das respostas por outro modelo (*LLM-as-judge*) e metas de nível de serviço com orçamento de erro.

O principal aprendizado é que o valor não está no chatbot isolado. Ele está no ciclo completo: coletar, recuperar contexto, classificar, recomendar, pedir aprovação, agir e medir. É esse ciclo que transforma dados dispersos em inteligência operacional.

## Referências

- N8N. *Documentação oficial* e *Advanced AI / LangChain*. Disponível em: https://docs.n8n.io.
- MODEL CONTEXT PROTOCOL. *Specification and documentation*. Disponível em: https://modelcontextprotocol.io.
- SUPABASE. *AI & Vectors* e *Row Level Security*. Disponível em: https://supabase.com/docs.
- GOOGLE. *Apps Script: quotas and limitations*. Disponível em: https://developers.google.com/apps-script/guides/services/quotas.
- GOOGLE. *Gemini API documentation*. Disponível em: https://ai.google.dev.
- OWASP. *Top 10 for Large Language Model Applications*. Disponível em: https://genai.owasp.org.
- COLÉGIO ANGLO MORUMBI. *Relatório de utilização da academia: outubro de 2026*. Documento interno enviado pela professora responsável à coordenação em 6 nov. 2026 (não publicado; foram usados apenas os dados agregados).
- BRASIL. *Lei nº 13.709, de 14 de agosto de 2018* (Lei Geral de Proteção de Dados Pessoais). Disponível em: https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm.
