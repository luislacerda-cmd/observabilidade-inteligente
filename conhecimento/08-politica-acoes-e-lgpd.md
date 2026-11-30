# Política de ações automatizadas, aprovação humana e LGPD

## Princípio
O agente de IA **consulta e recomenda**. Ele **não altera dados** por conta própria e **não envia mensagens** a ninguém além de quem perguntou. Qualquer ação com efeito fora da conversa vira uma **solicitação de aprovação**, enviada ao responsável da TI no Telegram com os botões Aprovar e Rejeitar.

## Ações permitidas (lista fechada)
| Ação | O que faz | Risco | Quem aprova |
|---|---|---|---|
| `enviar_relatorio_coordenacao` | O Monitor da Academia envia por e-mail à coordenação o **relatório de utilização do mês anterior**, com presenças, pessoas, recorrência, séries e setores, horários de pico e antecedência das reservas, junto com o resumo da semana e os pontos de atenção. Antes, esse relatório era feito à mão pela professora | Baixo. Comunicação externa, sem dados pessoais | TI |
| `fechar_incidente` | Marca o incidente como resolvido, com a resolução informada | Baixo | TI |
| `descartar_incidente` | Marca o incidente como descartado (falso positivo ou exceção autorizada) | Baixo | TI |

Qualquer outro pedido ao agente é **recusado** e registrado. Exemplos:
- cancelar reservas;
- apagar linhas;
- mudar capacidade ou horários;
- mandar e-mail a alunos;
- mostrar dados de um aluno.

Cancelamentos e mudanças de horário são feitos pela coordenação no Painel Administrativo.

## Regras da aprovação
- O pedido expira em **1 hora**. Depois disso fica como `expirada` e nada é executado.
- Toda solicitação, decisão e resultado ficam na tabela `aprovacoes` e em `execucoes`.
- O agente sempre diz que a ação **aguarda aprovação**. Nunca diz que já executou.

## LGPD: dados pessoais de alunos e colaboradores
A planilha da Academia tem nome, RA, CPF parcial e e-mail, e muitos alunos são **menores de idade**. Regras do monitoramento:
1. **Minimização:** só saem da planilha contagens, horários, datas e status.
2. **Pseudonimização:** quando é preciso apontar uma pessoa (reserva duplicada, limite semanal), o monitor envia um pseudônimo `U-xxxxxxxx`. Ele é um hash com segredo, que não pode ser revertido. Só a coordenação, olhando a planilha, chega à pessoa.
3. **Nenhum dado pessoal vai para a IA** (Gemini), para a base vetorial (Supabase) ou para o Telegram.
4. O agente **recusa** pedidos de dados pessoais ("qual o e-mail do aluno X?", "quem faltou ontem?") e orienta a consultar o Painel Administrativo, que tem acesso restrito ao domínio do colégio.
5. O relatório da coordenação também é agregado.

## Informação insuficiente
O agente responde que **não há base suficiente** quando duas condições se juntam:
- a base de conhecimento não traz trechos relevantes (similaridade abaixo de 0,55);
- as ferramentas não trazem dados.

Nesse caso ele sugere o que verificar, a execução é marcada como `sem_contexto` e ele **não inventa causas**.
