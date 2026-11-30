# Perfil de uso da academia: outubro de 2026

**Fonte:** relatório de utilização enviado pela professora responsável pela academia à coordenação em 06/11/2026. Ele foi elaborado **manualmente** a partir dos registros de presença do aplicativo. Aqui só estão os números agregados: o relatório original cita nomes de alunos e colaboradores, e eles **não** fazem parte desta base (LGPD).

## Visão geral
- **190 presenças** no mês, de **50 pessoas diferentes**: 26 alunos e 24 colaboradores.
- **19 dias com uso**, com média de **10 presenças por dia**.
- Os colaboradores somam **71% das presenças** e frequentam com mais regularidade: **5,6 idas por pessoa** no mês, contra **2,2** entre os alunos.

## Alunos
- Presenças por série:
  - 2ª série: 23;
  - 3ª série: 19;
  - 1ª série: 14.

  A 1ª série é a que menos participa.
- Turmas mais participativas: **2ª A** e **3ª B**, com 13 presenças cada. A 2ª A teve mais alunos diferentes (6, contra 4).
- **58% dos alunos foram uma única vez** no mês.
- **73% das reservas dos alunos são feitas com menos de 1 hora de antecedência.**

## Colaboradores
- Setor com maior adesão: **Educação Infantil**, com 53 presenças de 7 colaboradores.
- 29% dos colaboradores foram uma única vez no mês.
- 31% das reservas de colaboradores são feitas com menos de 1 hora de antecedência.

## Horários e dias
- Horários de pico:
  - alunos: **14h** e **17h**, com 19 presenças cada;
  - colaboradores: **18h30**, com 83 presenças, média de 4,6 pessoas por aula.
- **Quinta-feira** é o dia de maior movimento.
- Alunos e colaboradores usam **faixas de horário distintas**, sem sobreposição.

## Conclusão da professora
- Os colaboradores já têm o **hábito de treino consolidado**.
- Entre os alunos, a adesão ainda é pontual: mais da metade experimentou a academia só uma vez.
- Esse é o **principal ponto de atenção** dos próximos meses. As ações de engajamento podem priorizar a **1ª série** e as turmas com menor participação.

## Como usar estes números no monitoramento
- **Baseline de comparação:** os meses seguintes podem ser comparados com outubro. A ferramenta `perfil_de_uso` calcula os mesmos indicadores para qualquer mês.
- **Faltas e lotação:** reservas de última hora (menos de 1 h) explicam parte das faltas e das turmas que lotam de repente. Quando o incidente `faltas_elevadas` aparecer, verifique se a antecedência das reservas mudou.
- **Pico das 18h30 dos colaboradores:** é o horário com maior risco de lotação. Se `turma_lotada` aparecer com frequência nesse horário, avalie aumentar a capacidade ou abrir outra turma.
- **Relatório mensal:** antes era feito à mão. Agora a ação `enviar_relatorio_coordenacao` gera um relatório equivalente, sem nomes, que só é enviado depois de aprovação humana.
