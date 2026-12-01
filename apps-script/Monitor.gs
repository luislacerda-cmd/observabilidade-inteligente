/**
 * MONITOR DA ACADEMIA: observabilidade do sistema de agendamento (n8n + IA).
 *
 * Projeto Apps Script SEPARADO dos sistemas em produção (Agendamentos e Painel
 * Administrativo). Ele só LÊ a planilha da Academia; nunca grava nela e não exige
 * nenhuma mudança no código que está em uso.
 *
 * O que ele faz:
 *  1. A cada 15 min (gatilho), mede a DISPONIBILIDADE e a LATÊNCIA do web app
 *     público de agendamento (sonda HTTP, como um usuário abrindo a página).
 *  2. Lê a planilha e verifica a SAÚDE DOS DADOS e das regras de negócio:
 *     excesso de capacidade, reserva duplicada, limite semanal, reserva em feriado,
 *     horário inexistente, turmas lotadas, chamada (presença) não feita, faltas
 *     elevadas, ausência de agendamentos em dia letivo, fechamento mensal pendente
 *     e estrutura da planilha (abas e cabeçalhos).
 *  3. Mede a COTA DE E-MAIL do Google (as confirmações de agendamento dependem dela).
 *  4. Envia tudo ao n8n como HEARTBEAT (métricas) + EVENTOS (problemas).
 *  5. Calcula o PERFIL DE USO de um mês (presenças, pessoas, recorrência, séries,
 *     setores, horários de pico, antecedência das reservas): o mesmo relatório que a
 *     professora da academia montava à mão, agora automático e sem nomes.
 *  6. Expõe uma API (doPost) protegida por token, usada pelo servidor MCP do n8n:
 *     saude, consultar_ocupacao, perfil_uso e enviar_relatorio_coordenacao (esta
 *     última só chega aqui depois de aprovação humana no Telegram).
 *
 * LGPD: nenhum nome, RA, CPF ou e-mail sai deste script. Usuários aparecem só como
 * pseudônimo (hash), e o que vai para o n8n, a IA e o Supabase são contagens.
 *
 * Propriedades do script (Configurações do projeto > Propriedades do script):
 *   PLANILHA_ID          ID da planilha da Academia (o mesmo PLANILHA_ID do Código.gs)
 *   URL_AGENDAMENTO      URL /exec do web app público de agendamento
 *   N8N_WEBHOOK_URL      https://SEU-ENDERECO/webhook/ocorrencia
 *   N8N_TOKEN            segredo enviado no cabeçalho X-Monitor-Token
 *   API_TOKEN            segredo que o n8n envia no corpo do doPost
 *   EMAIL_COORDENACAO    destino do relatório (ação que exige aprovação)
 *   PLANILHAS_HISTORICO  (opcional) JSON com as planilhas de histórico por ano, igual ao
 *                        PLANILHAS_HISTORICO do Código.gs, ex.: {"2026":"1d2MQ..."}.
 *                        Permite calcular o perfil de meses já fechados.
 * Opcionais (limites): LIMITE_DIAS_SEMANA=3, LATENCIA_LIMITE_MS=8000,
 *   FALTAS_LIMITE_PCT=30, HORAS_SEM_AGENDAMENTO=24, COTA_EMAIL_MINIMA=20
 * Nenhum segredo fica no código.
 */

const MON = {
  FUSO: 'America/Sao_Paulo',
  ABAS: ['Reservas', 'Presencas', 'Horarios', 'Alunos', 'Colaboradores', 'Feriados'],
  INTERVALO_MIN: 15,
  REENVIO_HORAS: 2,           // o mesmo problema só é reenviado ao n8n depois de 2 h
  EVENTOS_CRITICOS: ['app_indisponivel', 'planilha_inacessivel', 'estrutura_invalida']
};

/* ================================================================ configuração */

function prop_(chave, padrao) {
  const v = PropertiesService.getScriptProperties().getProperty(chave);
  return (v === null || v === '') ? padrao : v;
}

/** Rode uma vez pelo editor: confere as propriedades, cria o gatilho e faz um envio. */
function instalarMonitor() {
  ['PLANILHA_ID', 'URL_AGENDAMENTO', 'N8N_WEBHOOK_URL', 'N8N_TOKEN', 'API_TOKEN'].forEach(function (k) {
    if (!prop_(k)) throw new Error('Defina a propriedade do script ' + k);
  });
  ScriptApp.getProjectTriggers()
    .filter(function (t) { return t.getHandlerFunction() === 'verificarSaude'; })
    .forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('verificarSaude').timeBased().everyMinutes(MON.INTERVALO_MIN).create();
  Logger.log(JSON.stringify(verificarSaude(), null, 2));
}

/** Diagnóstico sem enviar nada ao n8n (para testar pelo editor). */
function testarMonitor() {
  Logger.log(JSON.stringify(diagnosticar_(), null, 2));
}

/* ================================================================ ciclo de 15 min */

function verificarSaude() {
  const d = diagnosticar_();
  const novos = filtrarReenvio_(d.eventos);
  const http = enviar_({ tipo: 'heartbeat', origem: 'monitor-academia', aplicacao: 'academia', metricas: d.metricas, eventos: novos });
  return { http: http, eventos_detectados: d.eventos.length, eventos_enviados: novos.length, metricas: d.metricas };
}

/** Executa todas as verificações e devolve { metricas, eventos }. Não grava nada. */
function diagnosticar_() {
  const t0 = Date.now();
  const eventos = [];
  const m = { aplicacao: 'Academia Anglo Morumbi', verificado_em: new Date().toISOString() };

  // 1. Disponibilidade e latência do web app público
  const sonda = sondarWebApp_();
  m.disponivel = sonda.disponivel;
  m.http_status = sonda.http_status;
  m.latencia_ms = sonda.latencia_ms;
  if (!sonda.disponivel) {
    eventos.push(ev_('app_indisponivel', 'app_indisponivel',
      'Web app de agendamento indisponível: HTTP ' + sonda.http_status + ' em ' + sonda.latencia_ms + ' ms' + (sonda.erro ? ' (' + sonda.erro + ')' : ''), sonda));
  } else if (sonda.latencia_ms > Number(prop_('LATENCIA_LIMITE_MS', 8000))) {
    eventos.push(ev_('app_lenta', 'app_lenta',
      'Web app de agendamento lento: ' + sonda.latencia_ms + ' ms para abrir a página', sonda));
  }

  // 2. Planilha: estrutura, regras de negócio e operação
  let ctx = null;
  try {
    ctx = carregar_();
  } catch (e) {
    eventos.push(ev_('planilha_inacessivel', 'planilha_inacessivel',
      'Não foi possível abrir a planilha da Academia: ' + e.message, {}));
  }
  if (ctx) analisar_(ctx, eventos, m);

  // 3. Cota de e-mail (as confirmações de agendamento usam a mesma cota da conta)
  try {
    m.cota_email_restante = MailApp.getRemainingDailyQuota();
    if (m.cota_email_restante < Number(prop_('COTA_EMAIL_MINIMA', 20))) {
      eventos.push(ev_('cota_email_baixa', 'cota_email_baixa:' + hoje_(),
        'Cota diária de e-mail baixa: restam ' + m.cota_email_restante + ' envios. Ao zerar, as confirmações de agendamento deixam de ser enviadas.',
        { restante: m.cota_email_restante }));
    }
  } catch (e) { m.cota_email_restante = null; }

  // Campos que o n8n usa no registro do heartbeat
  m.duracao_media_ms = sonda.latencia_ms;            // tempo de resposta percebido pelo usuário
  m.duracao_verificacao_ms = Date.now() - t0;
  m.eventos_detectados = eventos.length;
  m.erros = eventos.filter(function (e) { return MON.EVENTOS_CRITICOS.indexOf(e.tipo_evento) !== -1; }).length;
  return { metricas: m, eventos: eventos };
}

/* ================================================================ sonda HTTP */

function sondarWebApp_() {
  const url = prop_('URL_AGENDAMENTO', '');
  const t = Date.now();
  try {
    const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true });
    const ms = Date.now() - t;
    const code = r.getResponseCode();
    const ok = code === 200 && /Academia/i.test(r.getContentText());
    return { disponivel: ok, http_status: code, latencia_ms: ms };
  } catch (e) {
    return { disponivel: false, http_status: 0, latencia_ms: Date.now() - t, erro: String(e.message).slice(0, 150) };
  }
}

/* ================================================================ leitura da planilha */

function carregar_() {
  const ss = SpreadsheetApp.openById(prop_('PLANILHA_ID'));
  function tabela(nome, exibicao) {
    const sh = ss.getSheetByName(nome);
    if (!sh || sh.getLastRow() < 1) return { cab: [], linhas: [] };
    const rg = sh.getDataRange();
    const v = exibicao ? rg.getDisplayValues() : rg.getValues();
    return { cab: v[0].map(norm_), linhas: v.slice(1) };
  }
  const ctx = {
    faltando: MON.ABAS.filter(function (n) { return !ss.getSheetByName(n); }),
    reservas: tabela('Reservas'),
    presencas: tabela('Presencas'),
    horarios: tabela('Horarios', true),
    feriados: tabela('Feriados'),
    hoje: hoje_()
  };
  ctx.semana = semana_(ctx.hoje);
  ctx.inicio7 = somarDias_(ctx.hoje, -7);
  ctx.feriadosSet = {};
  ctx.feriados.linhas.forEach(function (l) { const d = dataISO_(l[0]); if (d) ctx.feriadosSet[d] = true; });

  // Horários ativos: capacidade por TIPO|INICIO
  const H = ctx.horarios;
  const h = { tipo: H.cab.indexOf('TIPO USUARIO'), ini: H.cab.indexOf('INICIO'), fim: H.cab.indexOf('FIM'), cap: H.cab.indexOf('CAPACIDADE'), ativo: H.cab.indexOf('ATIVO') };
  ctx.horariosOk = h.tipo >= 0 && h.ini >= 0 && h.fim >= 0 && h.cap >= 0 && h.ativo >= 0;
  ctx.cap = {};
  ctx.capDia = 0;
  if (ctx.horariosOk) {
    H.linhas.forEach(function (l) {
      if (norm_(l[h.ativo]) !== 'SIM') return;
      const c = Number(l[h.cap]) || 0;
      ctx.cap[norm_(l[h.tipo]) + '|' + hora_(l[h.ini])] = { capacidade: c, fim: hora_(l[h.fim]) };
      ctx.capDia += c;
    });
  }

  // Reservas
  const R = ctx.reservas;
  const r = { id: R.cab.indexOf('ID RESERVA'), data: R.cab.indexOf('DATA'), tipo: R.cab.indexOf('TIPO USUARIO'), ident: R.cab.indexOf('IDENTIFICADOR'),
              ini: R.cab.indexOf('INICIO'), st: R.cab.indexOf('STATUS'), reg: R.cab.indexOf('DATA/HORA REGISTRO') };
  ctx.reservasOk = ['id', 'data', 'tipo', 'ident', 'ini', 'st', 'reg'].every(function (k) { return r[k] >= 0; });
  ctx.confirmadas = [];
  ctx.canceladas = [];
  ctx.ultimoRegistro = 0;
  ctx.dataMaisAntiga = null;
  if (ctx.reservasOk) {
    R.linhas.forEach(function (l) {
      const x = { id: String(l[r.id]).trim(), data: dataISO_(l[r.data]), tipo: norm_(l[r.tipo]), ident: String(l[r.ident]).trim(),
                  ini: hora_(l[r.ini]), st: norm_(l[r.st]), reg: l[r.reg] instanceof Date ? l[r.reg].getTime() : 0 };
      if (!x.data || !x.id) return;
      if (x.reg > ctx.ultimoRegistro) ctx.ultimoRegistro = x.reg;
      if (!ctx.dataMaisAntiga || x.data < ctx.dataMaisAntiga) ctx.dataMaisAntiga = x.data;
      if (x.st === 'CONFIRMADA') ctx.confirmadas.push(x);
      else if (x.st === 'CANCELADA') ctx.canceladas.push(x);
    });
  }

  // Presenças: ID RESERVA -> COMPARECEU | NAO COMPARECEU | PENDENTE
  const P = ctx.presencas;
  const p = { id: P.cab.indexOf('ID RESERVA'), pres: P.cab.indexOf('PRESENCA') };
  ctx.presenca = {};
  if (p.id >= 0 && p.pres >= 0) {
    P.linhas.forEach(function (l) { ctx.presenca[String(l[p.id]).trim()] = norm_(l[p.pres]); });
  }
  return ctx;
}

/* ================================================================ verificações */

function analisar_(ctx, eventos, m) {
  const hoje = ctx.hoje, sem = ctx.semana;

  // Estrutura: sem estas abas e cabeçalhos o agendamento quebra (o Código.gs lança erro)
  if (ctx.faltando.length) {
    eventos.push(ev_('estrutura_invalida', 'estrutura_invalida:abas', 'Abas ausentes na planilha da Academia: ' + ctx.faltando.join(', '), { abas: ctx.faltando }));
  }
  if (!ctx.horariosOk) {
    eventos.push(ev_('estrutura_invalida', 'estrutura_invalida:horarios',
      'A aba Horarios não tem os cabeçalhos TIPO USUARIO, INICIO, FIM, CAPACIDADE e ATIVO. O agendamento deixa de listar horários.', { cabecalhos: ctx.horarios.cab }));
  }
  if (!ctx.reservasOk) {
    eventos.push(ev_('estrutura_invalida', 'estrutura_invalida:reservas', 'A aba Reservas não tem os cabeçalhos esperados.', { cabecalhos: ctx.reservas.cab }));
    return;
  }
  m.horarios_ativos = Object.keys(ctx.cap).length;
  m.capacidade_dia = ctx.capDia;

  // a) Ocupação por turma (hoje em diante): excesso de capacidade, horário inexistente, lotação
  const porTurma = {};
  ctx.confirmadas.filter(function (x) { return x.data >= hoje; }).forEach(function (x) {
    const k = x.data + '|' + x.tipo + '|' + x.ini;
    porTurma[k] = (porTurma[k] || 0) + 1;
  });
  const lotadasHoje = [];
  Object.keys(porTurma).forEach(function (k) {
    const partes = k.split('|'), data = partes[0], tipo = partes[1], ini = partes[2], n = porTurma[k];
    const h = ctx.cap[tipo + '|' + ini];
    const rotulo = br_(data) + ' às ' + ini + ' (' + tipo.toLowerCase() + ')';
    if (!h) {
      eventos.push(ev_('horario_inexistente', 'horario_inexistente:' + k,
        n + ' reserva(s) em ' + rotulo + ' num horário que não está ativo na aba Horarios', { data: data, tipo: tipo, inicio: ini, reservas: n }));
    } else if (n > h.capacidade) {
      eventos.push(ev_('excesso_capacidade', 'excesso_capacidade:' + k,
        'Turma de ' + rotulo + ' com ' + n + ' reservas para ' + h.capacidade + ' vagas', { data: data, tipo: tipo, inicio: ini, reservas: n, capacidade: h.capacidade }));
    } else if (data === hoje && h.capacidade > 0 && n >= h.capacidade) {
      lotadasHoje.push(ini + ' (' + tipo.toLowerCase() + ')');
    }
  });
  if (lotadasHoje.length) {
    eventos.push(ev_('turma_lotada', 'turma_lotada:' + hoje, lotadasHoje.length + ' turma(s) lotada(s) hoje: ' + lotadasHoje.join(', '), { data: hoje, turmas: lotadasHoje }));
  }

  // b) Reserva duplicada: mesma pessoa, mesmo dia, duas reservas confirmadas (últimos 7 dias em diante)
  const porPessoaDia = {};
  ctx.confirmadas.filter(function (x) { return x.data >= ctx.inicio7; }).forEach(function (x) {
    const k = x.tipo + '|' + x.ident + '|' + x.data;
    porPessoaDia[k] = (porPessoaDia[k] || 0) + 1;
  });
  const duplicadas = Object.keys(porPessoaDia).filter(function (k) { return porPessoaDia[k] > 1; });
  if (duplicadas.length) {
    eventos.push(ev_('reserva_duplicada', 'reserva_duplicada:' + sem.inicio,
      duplicadas.length + ' caso(s) de pessoa com mais de uma reserva confirmada no mesmo dia',
      { casos: duplicadas.slice(0, 20).map(function (k) { const p = k.split('|'); return { usuario: pseudo_(p[0] + '|' + p[1]), tipo: p[0], data: p[2], reservas: porPessoaDia[k] }; }) }));
  }

  // c) Limite semanal de dias (regra do Código.gs: LIMITE_DIAS_SEMANA)
  const limite = Number(prop_('LIMITE_DIAS_SEMANA', 3));
  const diasPorPessoa = {};
  ctx.confirmadas.filter(function (x) { return x.data >= sem.inicio && x.data <= sem.fim; }).forEach(function (x) {
    const k = x.tipo + '|' + x.ident;
    diasPorPessoa[k] = diasPorPessoa[k] || {};
    diasPorPessoa[k][x.data] = true;
  });
  const acima = Object.keys(diasPorPessoa).filter(function (k) { return Object.keys(diasPorPessoa[k]).length > limite; });
  if (acima.length) {
    eventos.push(ev_('limite_semanal_excedido', 'limite_semanal_excedido:' + sem.inicio,
      acima.length + ' usuário(s) com mais de ' + limite + ' dias reservados na semana de ' + br_(sem.inicio),
      { semana: sem.inicio, limite: limite, usuarios: acima.slice(0, 20).map(function (k) { return { usuario: pseudo_(k), tipo: k.split('|')[0], dias: Object.keys(diasPorPessoa[k]).length }; }) }));
  }

  // d) Reserva confirmada em feriado (hoje em diante)
  const emFeriado = {};
  ctx.confirmadas.filter(function (x) { return x.data >= hoje && ctx.feriadosSet[x.data]; }).forEach(function (x) { emFeriado[x.data] = (emFeriado[x.data] || 0) + 1; });
  Object.keys(emFeriado).forEach(function (data) {
    eventos.push(ev_('reserva_em_feriado', 'reserva_em_feriado:' + data,
      emFeriado[data] + ' reserva(s) confirmada(s) em ' + br_(data) + ', cadastrado como feriado', { data: data, reservas: emFeriado[data] }));
  });

  // e) Chamada não feita e faltas (últimos 7 dias, sem hoje)
  const passadas = ctx.confirmadas.filter(function (x) { return x.data < hoje && x.data >= ctx.inicio7 && !ctx.feriadosSet[x.data]; });
  const porDia = {};
  passadas.forEach(function (x) { (porDia[x.data] = porDia[x.data] || []).push(x); });
  const semChamada = Object.keys(porDia).filter(function (data) {
    return porDia[data].every(function (x) { const s = ctx.presenca[x.id]; return !s || s === 'PENDENTE'; });
  }).sort();
  if (semChamada.length) {
    eventos.push(ev_('presenca_pendente', 'presenca_pendente:' + semChamada[0],
      'Chamada não registrada em ' + semChamada.length + ' dia(s) com reservas: ' + semChamada.map(br_).join(', '),
      { dias: semChamada.map(function (d) { return { data: d, reservas: porDia[d].length }; }) }));
  }
  const compareceu = passadas.filter(function (x) { return ctx.presenca[x.id] === 'COMPARECEU'; }).length;
  const faltou = passadas.filter(function (x) { return ctx.presenca[x.id] === 'NAO COMPARECEU'; }).length;
  m.presenca_7d_pct = (compareceu + faltou) ? Math.round(compareceu * 100 / (compareceu + faltou)) : null;
  m.faltas_7d = faltou;
  const limFaltas = Number(prop_('FALTAS_LIMITE_PCT', 30));
  if (compareceu + faltou >= 10 && faltou * 100 / (compareceu + faltou) > limFaltas) {
    eventos.push(ev_('faltas_elevadas', 'faltas_elevadas:' + sem.inicio,
      'Taxa de faltas de ' + Math.round(faltou * 100 / (compareceu + faltou)) + '% nos últimos 7 dias (' + faltou + ' de ' + (compareceu + faltou) + ' reservas com chamada). Meta: até ' + limFaltas + '%.',
      { faltas: faltou, compareceu: compareceu, limite_pct: limFaltas }));
  }

  // f) Indicadores do dia e da semana
  const hojeConf = ctx.confirmadas.filter(function (x) { return x.data === hoje; });
  m.reservas_hoje = hojeConf.length;
  m.ocupacao_hoje_pct = ctx.capDia ? Math.round(hojeConf.length * 100 / ctx.capDia) : null;
  m.reservas_semana = ctx.confirmadas.filter(function (x) { return x.data >= sem.inicio && x.data <= sem.fim; }).length;
  m.cancelamentos_7d = ctx.canceladas.filter(function (x) { return x.data >= ctx.inicio7 && x.data <= hoje; }).length;
  m.ultima_reserva_em = ctx.ultimoRegistro ? new Date(ctx.ultimoRegistro).toISOString() : null;

  // g) Falha silenciosa: dia letivo, horário comercial e nenhum agendamento novo há muito tempo
  const agora = new Date();
  const diaSemana = Number(Utilities.formatDate(agora, MON.FUSO, 'u')); // 1 = segunda ... 7 = domingo
  const hora = Number(Utilities.formatDate(agora, MON.FUSO, 'H'));
  const diaLetivo = diaSemana <= 5 && !ctx.feriadosSet[hoje];
  const limiteHoras = Number(prop_('HORAS_SEM_AGENDAMENTO', 24)) + (diaSemana === 1 ? 48 : 0); // segunda: desconta o fim de semana
  const horasSem = ctx.ultimoRegistro ? (agora.getTime() - ctx.ultimoRegistro) / 36e5 : null;
  m.horas_sem_agendamento = horasSem === null ? null : Math.round(horasSem);
  if (diaLetivo && hora >= 10 && hora < 19 && horasSem !== null && horasSem > limiteHoras) {
    eventos.push(ev_('sem_agendamentos', 'sem_agendamentos:' + hoje,
      'Nenhum agendamento novo há ' + Math.round(horasSem) + ' h em dia letivo. O web app pode estar falhando sem mostrar erro.',
      { horas: Math.round(horasSem), ultima_reserva_em: m.ultima_reserva_em }));
  }

  // h) Fechamento mensal: registros de antes do mês anterior ainda na aba Reservas
  const inicioMesAnterior = somarMeses_(hoje.slice(0, 8) + '01', -1);
  if (ctx.dataMaisAntiga && ctx.dataMaisAntiga < inicioMesAnterior) {
    eventos.push(ev_('fechamento_pendente', 'fechamento_pendente:' + ctx.dataMaisAntiga.slice(0, 7),
      'A aba Reservas ainda tem registros de ' + ctx.dataMaisAntiga.slice(0, 7) + '. O fechamento mensal (fecharMesAnterior) não foi executado.',
      { mes_mais_antigo: ctx.dataMaisAntiga.slice(0, 7), linhas: ctx.reservas.linhas.length }));
  }
  m.linhas_reservas = ctx.reservas.linhas.length;
}

/* ================================================================ API (doPost) */

function doPost(e) {
  let b = {};
  try { b = JSON.parse(e.postData.contents); } catch (x) { return json_({ ok: false, erro: 'JSON inválido' }); }
  if (!b.token || b.token !== prop_('API_TOKEN')) return json_({ ok: false, erro: 'não autorizado' });
  try {
    if (b.acao === 'saude') return json_({ ok: true, dados: apiSaude_() });
    if (b.acao === 'consultar_ocupacao') return json_({ ok: true, dados: apiOcupacao_(b.params || {}) });
    if (b.acao === 'perfil_uso') return json_({ ok: true, dados: perfilDeUso_((b.params || {}).mes) });
    if (b.acao === 'enviar_relatorio_coordenacao') return json_({ ok: true, dados: enviarRelatorio_() });
    return json_({ ok: false, erro: 'ação desconhecida: ' + b.acao });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, erro: String(err.message).slice(0, 300) });
  }
}

function apiSaude_() {
  const d = diagnosticar_();
  return { metricas: d.metricas, problemas: d.eventos.map(function (e) { return { tipo: e.tipo_evento, mensagem: e.mensagem }; }) };
}

/** Ocupação por turma em uma data (hoje, amanha, AAAA-MM-DD ou DD/MM/AAAA) ou resumo da semana. */
function apiOcupacao_(params) {
  const ctx = carregar_();
  const tipoFiltro = norm_(params.tipo || '');
  if (String(params.periodo || '').toLowerCase() === 'semana') {
    const dias = [];
    for (let d = ctx.semana.inicio; d <= ctx.semana.fim; d = somarDias_(d, 1)) {
      const n = ctx.confirmadas.filter(function (x) { return x.data === d && (!tipoFiltro || x.tipo === tipoFiltro); }).length;
      dias.push({ data: br_(d), feriado: !!ctx.feriadosSet[d], reservas: n, ocupacao_pct: ctx.capDia ? Math.round(n * 100 / ctx.capDia) : null });
    }
    return { semana: br_(ctx.semana.inicio) + ' a ' + br_(ctx.semana.fim), capacidade_dia: ctx.capDia, dias: dias,
             cancelamentos_semana: ctx.canceladas.filter(function (x) { return x.data >= ctx.semana.inicio && x.data <= ctx.semana.fim; }).length };
  }
  let data = String(params.data || 'hoje').trim().toLowerCase();
  if (data === 'hoje') data = ctx.hoje;
  else if (data === 'amanha' || data === 'amanhã') data = somarDias_(ctx.hoje, 1);
  else data = dataISO_(data) || ctx.hoje;
  const turmas = Object.keys(ctx.cap)
    .filter(function (k) { return !tipoFiltro || k.split('|')[0] === tipoFiltro; })
    .sort(function (a, b) { return a.split('|')[1] < b.split('|')[1] ? -1 : 1; })
    .map(function (k) {
      const tipo = k.split('|')[0], ini = k.split('|')[1], h = ctx.cap[k];
      const lista = ctx.confirmadas.filter(function (x) { return x.data === data && x.tipo === tipo && x.ini === ini; });
      const t = { tipo: tipo.toLowerCase(), inicio: ini, fim: h.fim, capacidade: h.capacidade, reservas: lista.length,
                  vagas: Math.max(0, h.capacidade - lista.length), ocupacao_pct: h.capacidade ? Math.round(lista.length * 100 / h.capacidade) : null };
      if (data < ctx.hoje) {
        t.compareceu = lista.filter(function (x) { return ctx.presenca[x.id] === 'COMPARECEU'; }).length;
        t.faltou = lista.filter(function (x) { return ctx.presenca[x.id] === 'NAO COMPARECEU'; }).length;
      }
      return t;
    });
  const total = turmas.reduce(function (s, t) { return s + t.reservas; }, 0);
  return { data: br_(data), feriado: !!ctx.feriadosSet[data], reservas: total, capacidade: ctx.capDia,
           ocupacao_pct: ctx.capDia ? Math.round(total * 100 / ctx.capDia) : null, turmas: turmas,
           cancelamentos: ctx.canceladas.filter(function (x) { return x.data === data; }).length };
}

/* ================================================================ perfil de uso do mês */

/** Pelo editor: mostra o perfil de outubro/2026 para comparar com o relatório manual da professora. */
function testarPerfil() {
  Logger.log(JSON.stringify(perfilDeUso_('2026-10'), null, 2));
}

/**
 * Diagnóstico das fontes de um mês (padrão: 2026-10) SEM dados pessoais:
 * só nomes de abas, cabeçalhos, quantidade de linhas, tipos de valor e contagens por categoria.
 */
function diagnosticarFontes(mes) {
  mes = /^\d{4}-\d{2}$/.test(String(mes || '')) ? String(mes) : '2026-10';
  const suf = mes.replace('-', '_');
  const saida = { mes: mes };
  function resumo(sh) {
    if (!sh) return 'ABA NÃO ENCONTRADA';
    const v = sh.getDataRange().getValues();
    const cab = v[0].map(norm_);
    const col = function (n) { return cab.indexOf(n); };
    const r = { linhas: v.length - 1, cabecalhos: cab };
    const iData = col('DATA');
    if (iData >= 0 && v.length > 1) {
      const meses = {};
      v.slice(1).forEach(function (l) { const d = dataISO_(l[iData]).slice(0, 7) || '(data inválida)'; meses[d] = (meses[d] || 0) + 1; });
      r.tipo_da_data = Object.prototype.toString.call(v[1][iData]);
      r.linhas_por_mes = meses;
    }
    ['PRESENCA', 'STATUS', 'TIPO USUARIO'].forEach(function (n) {
      const i = col(n);
      if (i < 0) return;
      const c = {};
      v.slice(1).forEach(function (l) { const k = norm_(l[i]) || '(vazio)'; c[k] = (c[k] || 0) + 1; });
      r['valores_' + n.replace(' ', '_').toLowerCase()] = c;
    });
    return r;
  }
  const ss = SpreadsheetApp.openById(prop_('PLANILHA_ID'));
  saida.operacional = { abas: ss.getSheets().map(function (s) { return s.getName(); }),
                        Reservas: resumo(ss.getSheetByName('Reservas')), Presencas: resumo(ss.getSheetByName('Presencas')) };
  try {
    const ids = JSON.parse(prop_('PLANILHAS_HISTORICO', '{}'));
    const idAno = ids[mes.slice(0, 4)];
    if (!idAno) saida.historico = 'sem planilha de histórico para ' + mes.slice(0, 4);
    else {
      const h = SpreadsheetApp.openById(idAno);
      saida.historico = { abas: h.getSheets().map(function (s) { return s.getName(); }) };
      saida.historico['Reservas_' + suf] = resumo(h.getSheetByName('Reservas_' + suf));
      saida.historico['Presencas_' + suf] = resumo(h.getSheetByName('Presencas_' + suf));
    }
  } catch (e) { saida.historico = 'erro ao abrir o histórico: ' + e.message; }
  Logger.log(JSON.stringify(saida, null, 2));
  return saida;
}

/** Lê as linhas de uma aba como objetos {CABECALHO NORMALIZADO: valor}. */
function linhasObj_(sh) {
  if (!sh || sh.getLastRow() < 2) return [];
  const v = sh.getDataRange().getValues();
  const cab = v[0].map(norm_);
  return v.slice(1).map(function (l) { const o = {}; cab.forEach(function (c, i) { o[c] = l[i]; }); return o; });
}

/**
 * Reservas e presenças de um mês (AAAA-MM): planilha operacional + planilha de histórico do ano, sem duplicar.
 * As presenças são procuradas em TODAS as abas Presencas_* do ano (filtradas pela data), porque o fechamento
 * mensal às vezes arquiva chamadas na aba do mês errado. Também mede a qualidade das abas do mês.
 */
function lerMes_(mes) {
  const reservas = {}, presencas = {};
  const suf = mes.replace('-', '_');
  const qualidade = { linhas_vazias: 0, registros_de_outro_mes: 0, cabecalhos_duplicados: [] };
  function juntar(lista, destino, chaveId, abaDoMes) {
    lista.forEach(function (o) {
      const data = dataISO_(o['DATA']);
      if (abaDoMes) {
        if (!data && !String(o['IDENTIFICADOR'] || '').trim()) qualidade.linhas_vazias++;
        else if (data.slice(0, 7) !== mes) qualidade.registros_de_outro_mes++;
      }
      if (data.slice(0, 7) !== mes) return;
      const id = String(o[chaveId] || (o['ID RESERVA'] || '') + '|' + data + '|' + (o['IDENTIFICADOR'] || '')).trim();
      destino[id] = o;
    });
  }
  function conferirCabecalho(sh) {
    if (!sh || sh.getLastRow() < 1) return;
    const vistos = {};
    sh.getDataRange().getValues()[0].map(norm_).forEach(function (c) {
      if (c && vistos[c] && qualidade.cabecalhos_duplicados.indexOf(sh.getName() + ': ' + c) === -1) qualidade.cabecalhos_duplicados.push(sh.getName() + ': ' + c);
      vistos[c] = true;
    });
  }
  const ss = SpreadsheetApp.openById(prop_('PLANILHA_ID'));
  juntar(linhasObj_(ss.getSheetByName('Reservas')), reservas, 'ID RESERVA', false);
  juntar(linhasObj_(ss.getSheetByName('Presencas')), presencas, 'ID PRESENCA', false);
  let historico = false;
  try {
    const ids = JSON.parse(prop_('PLANILHAS_HISTORICO', '{}'));
    const idAno = ids[mes.slice(0, 4)];
    if (idAno) {
      const h = SpreadsheetApp.openById(idAno);
      const hr = h.getSheetByName('Reservas_' + suf);
      historico = !!hr;
      conferirCabecalho(hr);
      juntar(linhasObj_(hr), reservas, 'ID RESERVA', true);
      const abasPres = h.getSheets ? h.getSheets().filter(function (s) { return /^Presencas_\d{4}_\d{2}$/.test(s.getName()); })
                                   : [h.getSheetByName('Presencas_' + suf)].filter(Boolean);
      abasPres.forEach(function (sh) {
        const doMes = sh.getName() === 'Presencas_' + suf;
        if (doMes) { historico = true; conferirCabecalho(sh); }
        juntar(linhasObj_(sh), presencas, 'ID PRESENCA', doMes);
      });
    }
  } catch (e) { console.error('Histórico indisponível: ' + e.message); }
  return { reservas: Object.keys(reservas).map(function (k) { return reservas[k]; }),
           presencas: Object.keys(presencas).map(function (k) { return presencas[k]; }), historico: historico, qualidade: qualidade };
}

/**
 * Indicadores de uso de um mês, no formato do relatório da coordenação.
 * Só contagens e percentuais: nenhum nome, RA, CPF ou e-mail.
 */
function perfilDeUso_(mes) {
  mes = /^\d{4}-\d{2}$/.test(String(mes || '')) ? String(mes) : hoje_().slice(0, 7);
  const fonte = lerMes_(mes);
  const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const pct = function (a, b) { return b ? Math.round(a * 100 / b) : null; };
  const um = function (n) { return Math.round(n * 10) / 10; };
  const ordenar = function (obj) { return Object.keys(obj).map(function (k) { return obj[k]; }).sort(function (a, b) { return b.presencas - a.presencas; }); };

  // Uso = reservas CONFIRMADAS do mês, menos as que a chamada marcou como "não compareceu".
  // É o mesmo critério do relatório manual da academia (a chamada nem sempre é registrada).
  const chaveUso = function (o) { return [dataISO_(o['DATA']), norm_(o['TIPO USUARIO']), String(o['IDENTIFICADOR']).trim(), hora_(o['INICIO'])].join('|'); };
  const chamada = {};
  fonte.presencas.forEach(function (o) {
    const s = norm_(o['PRESENCA']);
    if (s === 'COMPARECEU' || s === 'NAO COMPARECEU') chamada[chaveUso(o)] = s;
  });
  const confirmadas = fonte.reservas.filter(function (o) { return norm_(o['STATUS']) === 'CONFIRMADA'; });
  const pres = confirmadas.filter(function (o) { return chamada[chaveUso(o)] !== 'NAO COMPARECEU'; }).map(function (o) {
    const tipo = norm_(o['TIPO USUARIO']) === 'COLABORADOR' ? 'colaborador' : 'aluno';
    return { tipo: tipo, pessoa: tipo + '|' + String(o['IDENTIFICADOR']).trim(), data: dataISO_(o['DATA']),
             ini: hora_(o['INICIO']), grupo: String(o['TURMA/SETOR'] || '').trim() || 'não informado' };
  });
  const comChamada = confirmadas.filter(function (o) { return chamada[chaveUso(o)]; }).length;
  const resumoChamada = {
    reservas_confirmadas: confirmadas.length,
    com_chamada_registrada: comChamada,
    cobertura_pct: pct(comChamada, confirmadas.length),
    compareceu: confirmadas.filter(function (o) { return chamada[chaveUso(o)] === 'COMPARECEU'; }).length,
    nao_compareceu: confirmadas.length - pres.length
  };

  const porPessoa = {}, dias = {}, porHora = { aluno: {}, colaborador: {} }, porDia = {}, porSerie = {}, porTurma = {}, porSetor = {};
  pres.forEach(function (p) {
    porPessoa[p.pessoa] = (porPessoa[p.pessoa] || 0) + 1;
    dias[p.data] = true;
    const h = porHora[p.tipo][p.ini] = porHora[p.tipo][p.ini] || { inicio: p.ini, presencas: 0, dias: {} };
    h.presencas++; h.dias[p.data] = true;
    const dia = DIAS[new Date(p.data + 'T12:00:00').getDay()];
    porDia[dia] = porDia[dia] || { dia: dia, presencas: 0 }; porDia[dia].presencas++;
    if (p.tipo === 'aluno') {
      const n = (p.grupo.match(/\d/) || [''])[0];
      const serie = n ? n + 'ª série' : 'não informada';
      porSerie[serie] = porSerie[serie] || { serie: serie, presencas: 0, pessoas: {} };
      porSerie[serie].presencas++; porSerie[serie].pessoas[p.pessoa] = true;
      // Agrupa grafias diferentes do mesmo nome (maiúsculas, acentos, espaços): "Coordenação" = "COORDENAÇÃO"
      const kt = norm_(p.grupo);
      porTurma[kt] = porTurma[kt] || { turma: p.grupo.toUpperCase(), presencas: 0, pessoas: {} };
      porTurma[kt].presencas++; porTurma[kt].pessoas[p.pessoa] = true;
    } else {
      const ks = norm_(p.grupo);
      porSetor[ks] = porSetor[ks] || { setor: p.grupo.toUpperCase(), presencas: 0, pessoas: {} };
      porSetor[ks].presencas++; porSetor[ks].pessoas[p.pessoa] = true;
    }
  });
  const contarPessoas = function (lista) { return lista.map(function (x) { const c = Object.assign({}, x); c.pessoas = Object.keys(x.pessoas).length; return c; }); };

  const tipos = {};
  ['aluno', 'colaborador'].forEach(function (t) {
    const pessoas = Object.keys(porPessoa).filter(function (k) { return k.indexOf(t + '|') === 0; });
    const total = pres.filter(function (p) { return p.tipo === t; }).length;
    tipos[t] = {
      presencas: total,
      pessoas: pessoas.length,
      idas_por_pessoa: pessoas.length ? um(total / pessoas.length) : null,
      uma_unica_vez_pct: pct(pessoas.filter(function (k) { return porPessoa[k] === 1; }).length, pessoas.length),
      horarios_pico: Object.keys(porHora[t]).map(function (k) {
        const h = porHora[t][k], n = Object.keys(h.dias).length;
        return { inicio: h.inicio, presencas: h.presencas, media_por_aula: n ? um(h.presencas / n) : null };
      }).sort(function (a, b) { return b.presencas - a.presencas; }).slice(0, 3)
    };
  });

  // Antecedência das reservas (Data/Hora Registro até o início da turma)
  const antecedencia = { aluno: [], colaborador: [] };
  fonte.reservas.forEach(function (o) {
    if (norm_(o['STATUS']) === 'CANCELADA' || !(o['DATA/HORA REGISTRO'] instanceof Date)) return;
    const data = dataISO_(o['DATA']), ini = hora_(o['INICIO']);
    if (!data || !/^\d{2}:\d{2}$/.test(ini)) return;
    const inicio = new Date(data + 'T' + ini + ':00').getTime();
    const horas = (inicio - o['DATA/HORA REGISTRO'].getTime()) / 36e5;
    const t = norm_(o['TIPO USUARIO']) === 'COLABORADOR' ? 'colaborador' : 'aluno';
    if (horas > -1) antecedencia[t].push(horas);
  });
  ['aluno', 'colaborador'].forEach(function (t) {
    const l = antecedencia[t];
    tipos[t].reservas_analisadas = l.length;
    tipos[t].reservas_menos_1h_pct = pct(l.filter(function (h) { return h < 1; }).length, l.length);
  });

  const horasAluno = Object.keys(porHora.aluno), horasColab = Object.keys(porHora.colaborador);
  const diasUso = Object.keys(dias).length;
  return {
    mes: mes,
    fonte: fonte.historico ? 'planilha operacional + histórico do ano' : 'planilha operacional',
    criterio: 'presenças = reservas confirmadas, menos as marcadas como não compareceu na chamada',
    presencas: pres.length,
    chamada: resumoChamada,
    qualidade_dados: fonte.qualidade,
    pessoas: Object.keys(porPessoa).length,
    dias_com_uso: diasUso,
    media_presencas_por_dia: diasUso ? um(pres.length / diasUso) : null,
    participacao_colaboradores_pct: pct(tipos.colaborador.presencas, pres.length),
    alunos: tipos.aluno,
    colaboradores: tipos.colaborador,
    alunos_por_serie: contarPessoas(ordenar(porSerie)),
    alunos_por_turma: contarPessoas(ordenar(porTurma)),
    colaboradores_por_setor: contarPessoas(ordenar(porSetor)).slice(0, 8),
    dia_da_semana: ordenar(porDia),
    horarios_compartilhados: horasAluno.filter(function (h) { return horasColab.indexOf(h) !== -1; })
  };
}

/** Ação aprovada por um humano: envia à coordenação o relatório de utilização (sem dados pessoais). */
function enviarRelatorio_() {
  const destino = prop_('EMAIL_COORDENACAO', '');
  if (!destino) throw new Error('Propriedade EMAIL_COORDENACAO não definida');
  const d = diagnosticar_(), s = apiOcupacao_({ periodo: 'semana' }), m = d.metricas;
  const mesAnterior = somarMeses_(hoje_().slice(0, 8) + '01', -1).slice(0, 7);
  const p = perfilDeUso_(mesAnterior);
  const linhas = s.dias.map(function (x) {
    return '<tr><td>' + x.data + (x.feriado ? ' (feriado)' : '') + '</td><td align="right">' + x.reservas + '</td><td align="right">' +
      (x.ocupacao_pct === null ? '-' : x.ocupacao_pct + '%') + '</td></tr>';
  }).join('');
  const problemas = d.eventos.length
    ? d.eventos.map(function (e) { return '<li>' + escapar_(e.mensagem) + '</li>'; }).join('')
    : '<li>Nenhum problema detectado.</li>';
  const html = '<p>Resumo automático do monitoramento da Academia, gerado em ' + Utilities.formatDate(new Date(), MON.FUSO, 'dd/MM/yyyy HH:mm') + '.</p>' +
    '<p><b>Web app:</b> ' + (m.disponivel ? 'no ar' : 'FORA DO AR') + ' (' + m.latencia_ms + ' ms) · <b>Reservas hoje:</b> ' + (m.reservas_hoje || 0) +
    ' · <b>Presença 7 dias:</b> ' + (m.presenca_7d_pct == null ? '-' : m.presenca_7d_pct + '%') +
    ' · <b>Cancelamentos 7 dias:</b> ' + (m.cancelamentos_7d || 0) + '</p>' +
    '<h3>Semana ' + s.semana + '</h3><table border="1" cellpadding="4" cellspacing="0"><tr><th>Dia</th><th>Reservas</th><th>Ocupação</th></tr>' + linhas + '</table>' +
    relatorioMesHtml_(p) +
    '<h3>Pontos de atenção</h3><ul>' + problemas + '</ul><p style="color:#666">Relatório gerado automaticamente a partir dos registros do aplicativo, sem dados pessoais. Envio aprovado no Telegram pela equipe de TI.</p>';
  const assunto = 'Academia: relatório de utilização de ' + nomeMes_(p.mes) + ' e semana ' + s.semana;
  MailApp.sendEmail({ to: destino, subject: assunto, htmlBody: html, name: 'Monitor da Academia' });
  return { mensagem: 'Relatório enviado para ' + destino.replace(/^(.{2}).*(@.*)$/, '$1***$2') + '.', assunto: assunto };
}

function nomeDia_(dia) {
  return /^(segunda|terça|quarta|quinta|sexta)$/.test(dia) ? dia + '-feira' : dia;
}

function nomeMes_(mes) {
  const nomes = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  return nomes[Number(mes.slice(5, 7)) - 1] + '/' + mes.slice(0, 4);
}

/** Seção do e-mail com o perfil de uso do mês (mesma estrutura do relatório manual da academia). */
function relatorioMesHtml_(p) {
  if (!p.presencas) return '<h3>Utilização de ' + nomeMes_(p.mes) + '</h3><p>Sem presenças registradas neste mês.</p>';
  const v = function (x, suf) { return x === null || x === undefined ? '-' : String(x).replace('.', ',') + (suf || ''); };
  const lista = function (arr, rot) { return arr.map(function (x) { return rot(x); }).join(', '); };
  const a = p.alunos, c = p.colaboradores;
  return '<h3>Utilização de ' + nomeMes_(p.mes) + '</h3>' +
    '<p><b>Visão geral:</b> ' + p.presencas + ' presenças de ' + p.pessoas + ' pessoas diferentes (' + a.pessoas + ' alunos e ' + c.pessoas + ' colaboradores), em ' +
    p.dias_com_uso + ' dias com uso (média de ' + v(p.media_presencas_por_dia) + ' por dia). Colaboradores: ' + v(p.participacao_colaboradores_pct, '%') + ' das presenças.</p>' +
    (p.chamada ? '<p><b>Chamada:</b> registrada em ' + v(p.chamada.cobertura_pct, '%') + ' das ' + p.chamada.reservas_confirmadas +
      ' reservas confirmadas (' + p.chamada.nao_compareceu + ' falta(s) marcada(s)). Presenças contadas como reservas confirmadas sem falta.</p>' : '') +
    '<table border="1" cellpadding="4" cellspacing="0"><tr><th></th><th>Alunos</th><th>Colaboradores</th></tr>' +
    '<tr><td>Idas por pessoa no mês</td><td align="right">' + v(a.idas_por_pessoa) + '</td><td align="right">' + v(c.idas_por_pessoa) + '</td></tr>' +
    '<tr><td>Foram uma única vez</td><td align="right">' + v(a.uma_unica_vez_pct, '%') + '</td><td align="right">' + v(c.uma_unica_vez_pct, '%') + '</td></tr>' +
    '<tr><td>Reservas com menos de 1 h de antecedência</td><td align="right">' + v(a.reservas_menos_1h_pct, '%') + '</td><td align="right">' + v(c.reservas_menos_1h_pct, '%') + '</td></tr>' +
    '<tr><td>Horários de pico</td><td>' + lista(a.horarios_pico, function (h) { return h.inicio + ' (' + h.presencas + ')'; }) + '</td><td>' +
      lista(c.horarios_pico, function (h) { return h.inicio + ' (' + h.presencas + ', média de ' + v(h.media_por_aula) + ' por aula)'; }) + '</td></tr></table>' +
    '<p><b>Alunos por série:</b> ' + lista(p.alunos_por_serie, function (s) { return s.serie + ': ' + s.presencas + ' presenças de ' + s.pessoas + ' alunos'; }) + '</p>' +
    '<p><b>Turmas com mais presenças:</b> ' + lista(p.alunos_por_turma.slice(0, 3), function (t) { return escapar_(t.turma) + ' (' + t.presencas + ')'; }) +
    (p.alunos_por_turma.length > 3 ? ' · <b>com menos:</b> ' + lista(p.alunos_por_turma.slice(-3).reverse(), function (t) { return escapar_(t.turma) + ' (' + t.presencas + ')'; }) : '') + '</p>' +
    '<p><b>Setores com maior adesão:</b> ' + lista(p.colaboradores_por_setor.slice(0, 3), function (t) { return escapar_(t.setor) + ' (' + t.presencas + ' presenças de ' + t.pessoas + ')'; }) + '</p>' +
    '<p><b>Dia de maior movimento:</b> ' + (p.dia_da_semana[0] ? nomeDia_(p.dia_da_semana[0].dia) : '-') +
    ' · <b>Horários compartilhados por alunos e colaboradores:</b> ' + (p.horarios_compartilhados.length ? p.horarios_compartilhados.join(', ') : 'nenhum') + '</p>';
}

/* ================================================================ envio ao n8n */

function enviar_(corpo) {
  try {
    const r = UrlFetchApp.fetch(prop_('N8N_WEBHOOK_URL'), {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { 'X-Monitor-Token': prop_('N8N_TOKEN') }, payload: JSON.stringify(corpo)
    });
    return r.getResponseCode();
  } catch (e) {
    console.error('Falha ao enviar ao n8n: ' + e.message); // o vigia de heartbeat do n8n percebe a ausência
    return 0;
  }
}

/** Evita reenviar o mesmo problema a cada 15 min: só reenvia depois de MON.REENVIO_HORAS. */
function filtrarReenvio_(eventos) {
  const p = PropertiesService.getScriptProperties();
  const enviados = JSON.parse(p.getProperty('MON_ENVIADOS') || '{}');
  const agora = Date.now(), janela = MON.REENVIO_HORAS * 36e5;
  const novos = eventos.filter(function (e) { return !enviados[e.chave] || agora - enviados[e.chave] > janela; });
  novos.forEach(function (e) { enviados[e.chave] = agora; });
  Object.keys(enviados).forEach(function (k) { if (agora - enviados[k] > 7 * 864e5) delete enviados[k]; });
  p.setProperty('MON_ENVIADOS', JSON.stringify(enviados));
  return novos;
}

/** Use para repetir a demonstração: esquece o que já foi enviado. */
function limparEnviados() {
  PropertiesService.getScriptProperties().deleteProperty('MON_ENVIADOS');
}

/* ================================================================ utilitários */

function ev_(tipo, chave, mensagem, dados) {
  return { tipo_evento: tipo, chave: String(chave).slice(0, 200), mensagem: String(mensagem).slice(0, 1000), dados: dados || {} };
}

function norm_(v) {
  return String(v === null || v === undefined ? '' : v).normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toUpperCase().replace(/[_\s]+/g, ' ');
}

/** Pseudônimo estável e irreversível (LGPD): nunca envia RA, CPF ou nome. */
function pseudo_(texto) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, prop_('API_TOKEN', '') + '|' + texto);
  return 'U-' + bytes.slice(0, 4).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

function hoje_() { return Utilities.formatDate(new Date(), MON.FUSO, 'yyyy-MM-dd'); }

function dataISO_(v) {
  if (v instanceof Date) return isNaN(v.getTime()) ? '' : Utilities.formatDate(v, MON.FUSO, 'yyyy-MM-dd');
  const s = String(v || '').trim();
  let x = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (x) return x[1] + '-' + x[2] + '-' + x[3];
  x = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (x) return x[3] + '-' + ('0' + x[2]).slice(-2) + '-' + ('0' + x[1]).slice(-2);
  return '';
}

function hora_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, MON.FUSO, 'HH:mm');
  const x = String(v || '').trim().match(/^(\d{1,2}):(\d{2})/);
  return x ? ('0' + x[1]).slice(-2) + ':' + x[2] : String(v || '').trim();
}

function br_(iso) { return iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : ''; }

function somarDias_(iso, n) {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return Utilities.formatDate(d, MON.FUSO, 'yyyy-MM-dd');
}

function somarMeses_(iso, n) {
  const d = new Date(iso + 'T12:00:00');
  d.setMonth(d.getMonth() + n);
  return Utilities.formatDate(d, MON.FUSO, 'yyyy-MM-dd');
}

/** Segunda a sexta da semana da data informada. */
function semana_(iso) {
  const d = new Date(iso + 'T12:00:00');
  const dia = d.getDay();
  const inicio = somarDias_(iso, dia === 0 ? -6 : 1 - dia);
  return { inicio: inicio, fim: somarDias_(inicio, 4) };
}

function escapar_(s) {
  return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
