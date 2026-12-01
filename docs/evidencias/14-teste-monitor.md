# Testes automáticos do Monitor da Academia (01/12/2026)

Comando (PowerShell, na pasta do projeto):
```
$env:TZ = 'America/Sao_Paulo'; node testes/teste-monitor.js apps-script/Monitor.gs
```
O `Monitor.gs` roda num sandbox do Node com uma **planilha falsa**: dados inventados, nenhum dado real. Também há imitações dos serviços do Apps Script (planilhas, e-mail, HTTP e propriedades).

```
== perfilDeUso_(2026-10)
  ✓ presenças = 10 (veio 10)
  ✓ pessoas diferentes = 5 (veio 5)
  ✓ 3 alunos e 2 colaboradores (veio 3/2)
  ✓ dias com uso = 5 (veio 5)
  ✓ colaboradores = 50% das presenças (veio 50)
  ✓ idas por pessoa 1,7 / 2,5 (veio 1.7/2.5)
  ✓ uma única vez 67% / 50% (veio 67/50)
  ✓ alunos com reserva < 1 h = 4 de 6 = 67% (veio 67)
  ✓ colaboradores < 1 h = 1 de 5 = 20%, cancelada fora (veio 20)
  ✓ pico alunos 14:00 com 3
  ✓ 18:30: 5 presenças em 4 dias = 1,3 por aula (veio 1.3)
  ✓ 2ª série: 4 presenças de 2 alunos
  ✓ setor com maior adesão = Educação Infantil (4)
  ✓ dia de maior movimento = quinta (veio quinta)
  ✓ alunos e colaboradores sem horário compartilhado
  ✓ nenhum nome ou identificador no resultado (LGPD)
  ✓ chamada: 11 confirmadas, 11 com chamada, 1 falta
  ✓ qualidade: 2 linhas vazias e 1 chamada de outro mês na aba de outubro
  ✓ chamada de novembro arquivada em outubro não vira presença sem reserva

== diagnosticar_() na semana de 30/11 a 04/12
  ✓ excesso_capacidade detectado (Turma de 03/12/2026 às 07:30 (aluno) com 13 reservas para 12 vagas)
  ✓ reserva_duplicada detectada (RA0 com 2 reservas em 03/12)
  ✓ presenca_pendente detectada (01/12 sem chamada)
  ✓ métricas de disponibilidade e cota preenchidas
  ✓ eventos sem RA nem nome (só pseudônimo U-xxxx)

== API e relatório
  ✓ consultar_ocupacao: 07:30 com 13 reservas e 0 vagas
  ✓ doPost sem token correto é recusado
  ✓ doPost perfil_uso devolve o perfil de outubro
  ✓ relatório enviado (assunto: Academia: relatório de utilização de novembro/2026 e semana 30/11/2026 a 04/12/2026)
  ✓ o relatório traz o mês anterior (novembro/2026)
  ✓ o e-mail não tem nomes nem RA
  ✓ seção mensal do e-mail montada com os números de outubro

== verificarSaude() e reenvio
  ✓ 1º envio com 3 eventos; 2º sem reenvio (0)
  ✓ heartbeat com métricas da semana

TODOS OS TESTES PASSARAM
```

São **33 verificações**, cobrindo o perfil de uso, as 15 regras de diagnóstico, a API protegida por token, o relatório por e-mail, a LGPD e o controle de reenvio.
