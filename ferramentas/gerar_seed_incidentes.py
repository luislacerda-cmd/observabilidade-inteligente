# Gera sql/02_seed_incidentes.sql: histórico SIMULADO de incidentes da Academia (marcado payload.simulado = true).
# Serve para o RAG ter "casos resolvidos" e para os indicadores/falhas recorrentes terem volume na demonstração.
import random, datetime, json, sys
random.seed(7)
out = sys.argv[1]
T = [  # tipo, categoria, severidade, mensagem, resumo, resolucao, horas_resolver, peso
 ("presenca_pendente", "processo_operacional", "media", "Chamada não registrada em 1 dia(s) com reservas: {dia}",
  "A chamada da academia não foi lançada no Painel Administrativo; o indicador de presença ficou incompleto.",
  "Coordenação lançou a chamada pelo Painel Administrativo (aba Dia a dia) no dia seguinte.", 20, 5),
 ("turma_lotada", "capacidade", "baixa", "{n} turma(s) lotada(s) hoje: {hora} (aluno)",
  "Demanda alta no horário {hora} de alunos; não é falha.",
  "Descartado como informativo. Horário {hora} lota com frequência: sugerido à coordenação abrir nova turma.", 6, 4),
 ("faltas_elevadas", "processo_operacional", "media", "Taxa de faltas de {pct}% nos últimos 7 dias ({f} de {t} reservas com chamada). Meta: até 30%.",
  "Muitas reservas sem comparecimento, ocupando vagas de quem iria treinar.",
  "Coordenação enviou lembrete aos alunos e passou a avisar faltas recorrentes; taxa voltou abaixo de 30%.", 72, 2),
 ("excesso_capacidade", "integridade_dados", "alta", "Turma de {dia} às {hora} (aluno) com {mais} reservas para 12 vagas",
  "Capacidade da turma foi reduzida na aba Horarios depois das reservas feitas.",
  "Capacidade reajustada para 12 só a partir da semana seguinte; reservas da semana mantidas com autorização da coordenação.", 8, 2),
 ("reserva_duplicada", "integridade_dados", "alta", "1 caso(s) de pessoa com mais de uma reserva confirmada no mesmo dia",
  "Linha de reserva copiada manualmente na planilha ao corrigir um registro.",
  "Reserva mais recente cancelada pelo Painel Administrativo; edição da aba Reservas restrita à TI.", 5, 1),
 ("limite_semanal_excedido", "regra_negocio", "media", "1 usuário(s) com mais de 3 dias reservados na semana de {seg}",
  "Reserva lançada à mão na planilha para um aluno atleta, fora da regra do app.",
  "Exceção autorizada pela coordenação (atleta em preparação); incidente descartado com registro do motivo.", 24, 1),
 ("reserva_em_feriado", "regra_negocio", "media", "{n} reserva(s) confirmada(s) em {dia}, cadastrado como feriado",
  "Data cadastrada como feriado (emenda) depois que as reservas já existiam.",
  "Coordenação cancelou as reservas pelo painel; usuários avisados pelo e-mail de cancelamento.", 10, 1),
 ("app_lenta", "desempenho", "media", "Web app de agendamento lento: {ms} ms para abrir a página",
  "Abertura a frio do Apps Script somada à aba Reservas grande antes do fechamento mensal.",
  "Fechamento de outubro executado (fecharMesEspecifico); latência voltou para cerca de 2 s.", 6, 2),
 ("app_indisponivel", "disponibilidade", "critica", "Web app de agendamento indisponível: HTTP 404 em 410 ms",
  "Nova implantação criada em vez de editar a existente; o link divulgado deixou de funcionar.",
  "Implantação antiga reativada como nova versão (Gerenciar implantações > Editar); link original voltou a responder.", 1.5, 1),
 ("sem_agendamentos", "disponibilidade", "alta", "Nenhum agendamento novo há {h} h em dia letivo. O web app pode estar falhando sem mostrar erro.",
  "Academia fechada para manutenção dos equipamentos; ausência de reservas era esperada.",
  "Confirmado com a coordenação; incidente descartado. Fechamentos da academia passaram a ser cadastrados na aba Feriados.", 3, 1),
 ("fechamento_pendente", "processo_operacional", "baixa", "A aba Reservas ainda tem registros de 2026-09. O fechamento mensal (fecharMesAnterior) não foi executado.",
  "O fechamento mensal de setembro não rodou; a aba Reservas acumulou dois meses.",
  "Executado fecharMesEspecifico(2026, '09') e criado acionador mensal para fecharMesAnterior.", 30, 1),
 ("cota_email_baixa", "limite_plataforma", "alta", "Cota diária de e-mail baixa: restam {q} envios. Ao zerar, as confirmações de agendamento deixam de ser enviadas.",
  "Envio em massa de outro script da mesma conta consumiu a cota de e-mail do dia.",
  "Envio em massa movido para outra conta; cota renovada no dia seguinte. Coordenação avisada de que confirmações poderiam não chegar.", 18, 1),
 ("estrutura_invalida", "falha_aplicacao", "critica", "A aba Horarios não tem os cabeçalhos TIPO USUARIO, INICIO, FIM, CAPACIDADE e ATIVO. O agendamento deixa de listar horários.",
  "Cabeçalho CAPACIDADE renomeado para 'Capacidade máx.' e o agendamento parou de listar horários.",
  "Nome do cabeçalho restaurado pelo histórico de versões; linha 1 da aba Horarios protegida.", 1, 1),
 ("sem_heartbeat", "disponibilidade", "critica", "Aplicação sem sinal há 45 minutos (último heartbeat {hb})",
  "O túnel do n8n reiniciou com endereço novo e o monitor continuou enviando para o endereço antigo.",
  "N8N_WEBHOOK_URL atualizado no Monitor da Academia; verificarSaude executado manualmente.", 2, 2),
 ("falha_integracao", "falha_integracao", "alta", "n8n: 429 Resource has been exhausted (Gemini) no fluxo coleta",
  "Limite de requisições por minuto do plano gratuito do Gemini foi atingido.",
  "Classificação caiu no fallback por regra; aguardado 1 min. Eventos passaram a ser agrupados por tipo.", 1, 2),
 ("falha_integracao", "falha_integracao", "media", "n8n: connection terminated unexpectedly (Postgres Supabase)",
  "Conexão com o Supabase caiu (projeto gratuito pausado por inatividade).",
  "Projeto reativado no painel do Supabase; credencial trocada para o Session pooler.", 5, 1),
]
DESCARTAVEIS = ('turma_lotada', 'limite_semanal_excedido', 'sem_agendamentos')
SEM_DATA_NA_CHAVE = ('app_indisponivel', 'app_lenta', 'sem_heartbeat', 'falha_integracao')
horas = ["06:45", "07:30", "12:15", "13:00", "17:15", "18:00"]
inicio = datetime.datetime(2026, 10, 22, 8, 0)
rows = []
while len(rows) < 44:
    t = random.choices(T, weights=[x[7] for x in T])[0]
    d = inicio + datetime.timedelta(days=random.uniform(0, 24.5))
    if d.weekday() >= 5:
        continue
    d = d.replace(hour=random.choice([7, 8, 9, 10, 11, 13, 14, 15, 16, 17]), minute=random.randint(0, 59))
    seg = d - datetime.timedelta(days=d.weekday())
    ontem = d - datetime.timedelta(days=3 if d.weekday() == 0 else 1)
    v = dict(dia=ontem.strftime('%d/%m/%Y'), hora=random.choice(horas), n=random.randint(1, 3),
             pct=random.randint(31, 44), f=random.randint(14, 22), t=random.randint(45, 60), mais=random.randint(13, 15),
             seg=seg.strftime('%d/%m/%Y'), ms=random.randint(8500, 14000), h=random.randint(26, 40),
             q=random.randint(3, 15), hb=(d - datetime.timedelta(minutes=45)).strftime('%H:%M'))
    msg, res, resol = t[3].format(**v), t[4].format(**v), t[5].format(**v)
    aberto = d > datetime.datetime(2026, 11, 11) and random.random() < .6
    if aberto:
        status, resolvido_em, resolucao = 'aberto', None, None
    else:
        status = 'descartado' if t[0] in DESCARTAVEIS else 'resolvido'
        resolvido_em = d + datetime.timedelta(hours=t[6] * random.uniform(.5, 1.5))
        resolucao = resol
    chave = t[0] if t[0] in SEM_DATA_NA_CHAVE else t[0] + ':' + d.strftime('%Y-%m-%d')
    origem = 'n8n' if t[0] in ('sem_heartbeat', 'falha_integracao') else 'monitor-academia'
    rows.append((d, origem, t[0], chave, msg, json.dumps({"simulado": True}), t[1], t[2], res, status, resolvido_em,
                 resolucao, random.choice([1, 1, 1, 2, 3])))
rows.sort()


def q(x):
    return 'null' if x is None else "'" + str(x).replace("'", "''") + "'"


def ts(x):
    return 'null' if x is None else "'" + x.strftime('%Y-%m-%d %H:%M:00') + "-03'"


linhas = [f"({ts(r[0])}, {q(r[1])}, {q(r[2])}, {q(r[3])}, {q(r[4])}, {q(r[5])}::jsonb, {q(r[6])}, {q(r[7])}, {q(r[8])}, "
          f"{q(r[9])}, {ts(r[10])}, {q(r[11])}, {r[12]}, 'ia')" for r in rows]
with open(out, 'w', encoding='utf-8') as f:
    f.write("-- Histórico SIMULADO de incidentes da Academia (22/10 a 15/11/2026), para o RAG ter casos resolvidos\n")
    f.write("-- e os indicadores terem volume na demonstração. Tipos, regras e procedimentos são os do sistema real;\n")
    f.write("-- as ocorrências em si são fictícias (payload.simulado = true) e não contêm dados pessoais.\n")
    f.write("-- Rode depois do 01_schema.sql. Para remover: delete from incidentes where payload->>'simulado' = 'true';\n\n")
    f.write("delete from incidentes where payload->>'simulado' = 'true';\n\n")
    f.write("insert into incidentes (criado_em, origem, tipo_evento, chave, mensagem, payload, categoria, severidade, "
            "resumo, status, resolvido_em, resolucao, ocorrencias, classificado_por) values\n")
    f.write(",\n".join(linhas))
    f.write(";\n")
print(len(rows), 'incidentes;', sum(1 for r in rows if r[9] == 'aberto'), 'abertos;',
      sum(1 for r in rows if r[9] == 'descartado'), 'descartados')
