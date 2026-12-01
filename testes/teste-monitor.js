// Teste automático do apps-script/Monitor.gs fora do Google: roda o código num sandbox do Node
// com uma planilha FALSA (dados inventados, nenhum dado real) e imitações dos serviços do Apps Script.
// Uso (na pasta do projeto):  node testes/teste-monitor.js apps-script/Monitor.gs
// No PowerShell, rode antes:  $env:TZ = 'America/Sao_Paulo'
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const TZ = 'America/Sao_Paulo';
const Real = Date;
const AGORA = new Real('2026-12-02T11:00:00').getTime();
class FD extends Real { constructor(...a) { super(...(a.length ? a : [AGORA])); } static now() { return AGORA; } }
function partes(d) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, weekday: 'short' });
  const o = {}; f.formatToParts(d).forEach(p => o[p.type] = p.value); if (o.hour === '24') o.hour = '00'; return o;
}
const Utilities = {
  formatDate(d, tz, fmt) {
    const p = partes(d); const wd = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }[p.weekday];
    return fmt.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute).replace('ss', p.second)
      .replace(/^u$/, String(wd)).replace(/^H$/, String(Number(p.hour)));
  },
  computeDigest(alg, s) { return [...require('crypto').createHash('sha256').update(s).digest()].map(b => b > 127 ? b - 256 : b); },
  DigestAlgorithm: { SHA_256: 'sha256' }
};

// Datas em horário de Brasília (o processo roda com TZ ajustado abaixo)
const D = (iso, hm = '12:00') => new FD(iso + 'T' + hm + ':00');
function aba(nome, linhas) {
  return { getName: () => nome, getLastRow: () => linhas.length,
    getDataRange: () => ({ getValues: () => linhas, getDisplayValues: () => linhas.map(l => l.map(v => v instanceof Date ? Utilities.formatDate(v, TZ, 'dd/MM/yyyy') : String(v))) }) };
}

// ---------- planilha falsa: outubro/2026 (mês fechado, no histórico) + semana atual (operacional)
const R_CAB = ['ID Reserva', 'Data', 'Tipo Usuario', 'Identificador', 'Nome', 'Turma/Setor', 'Inicio', 'Fim', 'Status', 'Data/Hora Registro', 'Origem', 'Observacao'];
const P_CAB = ['ID Presenca', 'ID Reserva', 'Data', 'Tipo Usuario', 'Identificador', 'Nome', 'Turma/Setor', 'Inicio', 'Fim', 'Presenca', 'Data/Hora Registro', 'Responsavel'];
let seq = 0;
const resOut = [R_CAB], presOut = [P_CAB];
function reserva(data, tipo, ident, grupo, ini, presenca, antecedenciaH, status = 'CONFIRMADA') {
  const id = 'R' + (++seq);
  const inicio = new FD(data + 'T' + ini + ':00');
  resOut.push([id, D(data), tipo, ident, 'NOME FICTICIO', grupo, ini, '', status, new FD(inicio.getTime() - antecedenciaH * 36e5), 'WEB APP', '']);
  if (presenca) presOut.push(['P' + seq, id, D(data), tipo, ident, 'NOME FICTICIO', grupo, ini, '', presenca, new FD(), 'prof']);
}
// Alunos: A1 vai 3x (2ª A), A2 1x (2ª A), A3 1x (1ª B); A1 reserva com 30 min, A2 com 3 h
reserva('2026-10-01', 'ALUNO', '111', '2ª A', '14:00', 'COMPARECEU', 0.5);
reserva('2026-10-08', 'ALUNO', '111', '2ª A', '14:00', 'COMPARECEU', 0.5);
reserva('2026-10-15', 'ALUNO', '111', '2ª A', '17:00', 'COMPARECEU', 0.5);
reserva('2026-10-01', 'ALUNO', '222', '2ª A', '17:00', 'COMPARECEU', 3);
reserva('2026-10-02', 'ALUNO', '333', '1ª B', '14:00', 'COMPARECEU', 0.2);
reserva('2026-10-02', 'ALUNO', '444', '1ª B', '14:00', 'NAO COMPARECEU', 5);
// Colaboradores: C1 4x, C2 1x, setor Educação Infantil e Secretaria, 18:30
['2026-10-01', '2026-10-08', '2026-10-15', '2026-10-22'].forEach(d => reserva(d, 'COLABORADOR', '9001-ANA', 'Educação Infantil', '18:30', 'COMPARECEU', 24));
reserva('2026-10-22', 'COLABORADOR', '9002-BIA', 'Secretaria', '18:30', 'COMPARECEU', 0.5);
reserva('2026-10-23', 'COLABORADOR', '9002-BIA', 'Secretaria', '18:30', null, 2, 'CANCELADA');

// Problemas reais de dados vistos na planilha: chamada de novembro arquivada na aba de outubro e linhas vazias.
presOut.push(['PX', 'RX', D('2026-11-05'), 'ALUNO', '555', 'NOME FICTICIO', '3ª A', '14:00', '', 'COMPARECEU', new FD(), 'prof']);
presOut.push(['', '', '', '', '', '', '', '', '', '', '', '']);
presOut.push(['', '', '', '', '', '', '', '', '', '', '', '']);

// Semana atual (operacional): hoje 2026-12-02 (quarta). Turma de amanhã 07:30 com 13 reservas para 12 vagas.
const hist = { 'Reservas_2026_10': aba('Reservas_2026_10', resOut), 'Presencas_2026_10': aba('Presencas_2026_10', presOut) };
const opRes = [R_CAB], opPres = [P_CAB];
for (let i = 0; i < 13; i++) opRes.push(['N' + i, D('2026-12-03'), 'ALUNO', 'RA' + i, 'NOME FICTICIO', '3ª B', '07:30', '08:15', 'CONFIRMADA', D('2026-12-01', '10:00'), 'WEB APP', '']);
opRes.push(['DUP1', D('2026-12-03'), 'ALUNO', 'RA0', 'NOME FICTICIO', '3ª B', '17:00', '17:45', 'CONFIRMADA', D('2026-12-01', '11:00'), 'MANUAL', '']);
opRes.push(['ONT1', D('2026-12-01'), 'COLABORADOR', '9001-ANA', 'NOME FICTICIO', 'Educação Infantil', '18:30', '19:15', 'CONFIRMADA', D('2026-11-30', '09:00'), 'WEB APP', '']);
const operacional = {
  Reservas: aba('Reservas', opRes), Presencas: aba('Presencas', opPres),
  Horarios: aba('Horarios', [['TIPO USUARIO', 'INICIO', 'FIM', 'CAPACIDADE', 'ATIVO'], ['ALUNO', '07:30', '08:15', 12, 'SIM'], ['ALUNO', '17:00', '17:45', 12, 'SIM'], ['COLABORADOR', '18:30', '19:15', 12, 'SIM']]),
  Alunos: aba('Alunos', [['RA']]), Colaboradores: aba('Colaboradores', [['CPF']]), Feriados: aba('Feriados', [['Data']])
};
const props = { PLANILHA_ID: 'OP', URL_AGENDAMENTO: 'https://exemplo/exec', N8N_WEBHOOK_URL: 'https://n8n/webhook/ocorrencia', N8N_TOKEN: 't', API_TOKEN: 'segredo', EMAIL_COORDENACAO: 'coordenacao@exemplo.com', PLANILHAS_HISTORICO: JSON.stringify({ 2026: 'HIST' }) };
const emails = [], envios = [];
const ctx = {
  Date: FD, console, Logger: { log: s => console.log(s) }, Utilities, JSON, Math, Number, String, Object, Array, RegExp, isNaN,
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => props[k] = v, deleteProperty: k => delete props[k] }) },
  SpreadsheetApp: { openById: id => ({ getSheetByName: n => (id === 'OP' ? operacional : hist)[n] || null,
                                       getSheets: () => Object.values(id === 'OP' ? operacional : hist) }) },
  UrlFetchApp: { fetch: (url, o) => { if (o && o.method === 'post') { envios.push(JSON.parse(o.payload)); return { getResponseCode: () => 202 }; } return { getResponseCode: () => 200, getContentText: () => '<title>Academia Anglo Morumbi</title>' }; } },
  MailApp: { getRemainingDailyQuota: () => 1400, sendEmail: m => emails.push(m) },
  ContentService: { createTextOutput: s => ({ setMimeType: () => s }), MimeType: { JSON: 'json' } },
  ScriptApp: {}
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(process.argv[2], 'utf8'), ctx);


let falhas = 0;
const ok = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) falhas++; };

console.log('\n== perfilDeUso_(2026-10)');
const p = vm.runInContext("perfilDeUso_('2026-10')", ctx);
ok(p.presencas === 10, `presenças = 10 (veio ${p.presencas})`);
ok(p.pessoas === 5, `pessoas diferentes = 5 (veio ${p.pessoas})`);
ok(p.alunos.pessoas === 3 && p.colaboradores.pessoas === 2, `3 alunos e 2 colaboradores (veio ${p.alunos.pessoas}/${p.colaboradores.pessoas})`);
ok(p.dias_com_uso === 5, `dias com uso = 5 (veio ${p.dias_com_uso})`);
ok(p.participacao_colaboradores_pct === 50, `colaboradores = 50% das presenças (veio ${p.participacao_colaboradores_pct})`);
ok(p.alunos.idas_por_pessoa === 1.7 && p.colaboradores.idas_por_pessoa === 2.5, `idas por pessoa 1,7 / 2,5 (veio ${p.alunos.idas_por_pessoa}/${p.colaboradores.idas_por_pessoa})`);
ok(p.alunos.uma_unica_vez_pct === 67 && p.colaboradores.uma_unica_vez_pct === 50, `uma única vez 67% / 50% (veio ${p.alunos.uma_unica_vez_pct}/${p.colaboradores.uma_unica_vez_pct})`);
ok(p.alunos.reservas_menos_1h_pct === 67, `alunos com reserva < 1 h = 4 de 6 = 67% (veio ${p.alunos.reservas_menos_1h_pct})`);
ok(p.colaboradores.reservas_menos_1h_pct === 20, `colaboradores < 1 h = 1 de 5 = 20%, cancelada fora (veio ${p.colaboradores.reservas_menos_1h_pct})`);
ok(p.alunos.horarios_pico[0].inicio === '14:00' && p.alunos.horarios_pico[0].presencas === 3, `pico alunos 14:00 com 3 (veio ${JSON.stringify(p.alunos.horarios_pico[0])})`);
ok(p.colaboradores.horarios_pico[0].media_por_aula === 1.3, `18:30: 5 presenças em 4 dias = 1,3 por aula (veio ${p.colaboradores.horarios_pico[0].media_por_aula})`);
ok(p.alunos_por_serie[0].serie === '2ª série' && p.alunos_por_serie[0].presencas === 4 && p.alunos_por_serie[0].pessoas === 2, `2ª série: 4 presenças de 2 alunos (veio ${JSON.stringify(p.alunos_por_serie[0])})`);
ok(p.colaboradores_por_setor[0].setor === 'EDUCAÇÃO INFANTIL' && p.colaboradores_por_setor[0].presencas === 4, 'setor com maior adesão = Educação Infantil (4)');
ok(p.dia_da_semana[0].dia === 'quinta', `dia de maior movimento = quinta (veio ${p.dia_da_semana[0].dia})`);
ok(p.horarios_compartilhados.length === 0, 'alunos e colaboradores sem horário compartilhado');
ok(!JSON.stringify(p).includes('NOME FICTICIO') && !JSON.stringify(p).includes('111') && !JSON.stringify(p).includes('9001'), 'nenhum nome ou identificador no resultado (LGPD)');
ok(p.chamada.reservas_confirmadas === 11 && p.chamada.com_chamada_registrada === 11 && p.chamada.nao_compareceu === 1,
   `chamada: 11 confirmadas, 11 com chamada, 1 falta (veio ${JSON.stringify(p.chamada)})`);
ok(p.qualidade_dados.linhas_vazias === 2 && p.qualidade_dados.registros_de_outro_mes === 1,
   `qualidade: 2 linhas vazias e 1 chamada de outro mês na aba de outubro (veio ${JSON.stringify(p.qualidade_dados)})`);
const pNov = vm.runInContext("perfilDeUso_('2026-11')", ctx);
ok(pNov.chamada.com_chamada_registrada === 0 && pNov.presencas === 0, 'chamada de novembro arquivada em outubro não vira presença sem reserva');

console.log('\n== diagnosticar_() na semana de 30/11 a 04/12');
const d = vm.runInContext('diagnosticar_()', ctx);
const tipos = d.eventos.map(e => e.tipo_evento);
ok(tipos.includes('excesso_capacidade'), `excesso_capacidade detectado (${(d.eventos.find(e => e.tipo_evento === 'excesso_capacidade') || {}).mensagem})`);
ok(tipos.includes('reserva_duplicada'), 'reserva_duplicada detectada (RA0 com 2 reservas em 03/12)');
ok(tipos.includes('presenca_pendente'), 'presenca_pendente detectada (01/12 sem chamada)');
ok(d.metricas.disponivel === true && d.metricas.cota_email_restante === 1400, 'métricas de disponibilidade e cota preenchidas');
ok(!JSON.stringify(d).includes('RA0') && !JSON.stringify(d).includes('NOME FICTICIO'), 'eventos sem RA nem nome (só pseudônimo U-xxxx)');

console.log('\n== API e relatório');
const sem = vm.runInContext("apiOcupacao_({ data: '2026-12-03', tipo: 'aluno' })", ctx);
ok(sem.turmas.find(t => t.inicio === '07:30').reservas === 13 && sem.turmas.find(t => t.inicio === '07:30').vagas === 0, 'consultar_ocupacao: 07:30 com 13 reservas e 0 vagas');
const negado = vm.runInContext(`doPost({ postData: { contents: JSON.stringify({ token: 'errado', acao: 'saude' }) } })`, ctx);
ok(negado.includes('não autorizado'), 'doPost sem token correto é recusado');
const perfilApi = JSON.parse(vm.runInContext(`doPost({ postData: { contents: JSON.stringify({ token: 'segredo', acao: 'perfil_uso', params: { mes: '2026-10' } }) } })`, ctx));
ok(perfilApi.ok && perfilApi.dados.presencas === 10, 'doPost perfil_uso devolve o perfil de outubro');
const rel = JSON.parse(vm.runInContext(`doPost({ postData: { contents: JSON.stringify({ token: 'segredo', acao: 'enviar_relatorio_coordenacao' }) } })`, ctx));
ok(rel.ok && emails.length === 1, `relatório enviado (assunto: ${emails[0] && emails[0].subject})`);
ok(emails[0].htmlBody.includes('Utilização de novembro/2026'), 'o relatório traz o mês anterior (novembro/2026)');
ok(!emails[0].htmlBody.includes('NOME FICTICIO') && !emails[0].htmlBody.includes('RA0'), 'o e-mail não tem nomes nem RA');
const secaoOutubro = vm.runInContext("relatorioMesHtml_(perfilDeUso_('2026-10'))", ctx);
ok(secaoOutubro.includes('10 presenças de 5 pessoas') && secaoOutubro.includes('quinta-feira'), 'seção mensal do e-mail montada com os números de outubro');
if (process.env.SALVAR_EXEMPLO) fs.writeFileSync(process.env.SALVAR_EXEMPLO, '<meta charset="utf-8">' + secaoOutubro);

console.log('\n== verificarSaude() e reenvio');
vm.runInContext('verificarSaude()', ctx);
vm.runInContext('verificarSaude()', ctx);
ok(envios.length === 2 && envios[0].eventos.length > 0 && envios[1].eventos.length === 0, `1º envio com ${envios[0].eventos.length} eventos; 2º sem reenvio (${envios[1].eventos.length})`);
ok(envios[0].tipo === 'heartbeat' && envios[0].metricas.reservas_semana >= 14, 'heartbeat com métricas da semana');

console.log(`\n${falhas ? falhas + ' FALHA(S)' : 'TODOS OS TESTES PASSARAM'}`);
process.exit(falhas ? 1 : 0);
