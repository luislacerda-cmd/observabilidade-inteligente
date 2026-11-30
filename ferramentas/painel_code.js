// Monta o painel de indicadores em HTML (sem bibliotecas externas, sem chaves no navegador).
const d = $json;
const r = d.resumo || {};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v, suf = '') => (v === null || v === undefined) ? '–' : `${v}${suf}`;
const seg = ms => (ms === null || ms === undefined) ? '–' : (ms / 1000).toFixed(1) + ' s';

// Cartões com meta: ok = atingiu a meta
const cards = [
  ['Taxa de sucesso', num(r.taxa_sucesso_pct, '%'), 'meta ≥ 95%', r.taxa_sucesso_pct == null ? null : r.taxa_sucesso_pct >= 95],
  ['Falhas (7 dias)', num(r.falhas), `${num(r.execucoes)} execuções`, r.falhas == null ? null : r.falhas <= 14],
  ['Tempo médio', seg(r.duracao_media_ms), `p95 ${seg(r.duracao_p95_ms)} · meta < 15 s`, r.duracao_media_ms == null ? null : r.duracao_media_ms < 15000],
  ['Similaridade RAG', num(r.rag_score_medio), 'meta ≥ 0,65', r.rag_score_medio == null ? null : r.rag_score_medio >= 0.65],
  ['Satisfação', num(r.satisfacao_pct, '%'), `${num(r.avaliacoes)} avaliações · meta ≥ 80%`, r.satisfacao_pct == null ? null : r.satisfacao_pct >= 80],
  ['Sem contexto', num(r.sem_contexto), 'respostas sem base suficiente', null],
  ['Incidentes abertos', num(r.incidentes_abertos), `${num(r.incidentes_criticos_abertos)} alta/crítica`, r.incidentes_criticos_abertos == null ? null : r.incidentes_criticos_abertos == 0],
  ['MTTR', num(r.mttr_horas, ' h'), 'meta < 24 h', r.mttr_horas == null ? null : r.mttr_horas < 24],
];
const hbMin = r.ultimo_heartbeat ? Math.round((Date.now() - new Date(r.ultimo_heartbeat).getTime()) / 60000) : null;
cards.push(['Heartbeat do monitor', hbMin == null ? 'nunca' : `há ${hbMin} min`, 'meta: a cada 15 min', hbMin == null ? false : hbMin <= 30]);

const desenhar = lista => lista.map(([t, v, s, ok]) =>
  `<div class="card ${ok === true ? 'ok' : ok === false ? 'bad' : ''}"><div class="t">${esc(t)}</div><div class="v">${esc(v)}</div><div class="s">${esc(s)}</div></div>`).join('');
const cardHtml = desenhar(cards);

// Cartões da aplicação monitorada (último heartbeat do Monitor da Academia)
const a = d.app || {};
const appCards = [
  ['Agendamento no ar?', a.disponivel === undefined ? '–' : (a.disponivel ? 'Sim' : 'NÃO'), `HTTP ${num(a.http_status)}`, a.disponivel === undefined ? null : a.disponivel === true],
  ['Latência do app', seg(a.latencia_ms), 'meta < 8 s', a.latencia_ms == null ? null : a.latencia_ms < 8000],
  ['Reservas hoje', num(a.reservas_hoje), `ocupação ${num(a.ocupacao_hoje_pct, '%')} de ${num(a.capacidade_dia)} vagas`, null],
  ['Presença (7 dias)', num(a.presenca_7d_pct, '%'), `${num(a.faltas_7d)} faltas · meta ≥ 70%`, a.presenca_7d_pct == null ? null : a.presenca_7d_pct >= 70],
  ['Cancelamentos (7 dias)', num(a.cancelamentos_7d), `${num(a.reservas_semana)} reservas na semana`, null],
  ['Cota de e-mail', num(a.cota_email_restante), 'envios restantes hoje · mín. 20', a.cota_email_restante == null ? null : a.cota_email_restante >= 20],
  ['Problemas detectados', num(a.eventos_detectados), `${num(a.erros)} críticos na última verificação`, a.eventos_detectados == null ? null : a.erros == 0],
];
const appHtml = desenhar(appCards);

// Gráfico de barras empilhadas (sucesso / sem contexto / falha) por dia
const dias = d.diario || [];
const W = 640, H = 170, pad = 24, bw = dias.length ? Math.min(34, (W - pad * 2) / dias.length - 6) : 0;
const max = Math.max(1, ...dias.map(x => x.execucoes));
const barras = dias.map((x, i) => {
  const xPos = pad + i * ((W - pad * 2) / dias.length) + 3;
  const h = v => (v / max) * (H - 40);
  const outros = x.execucoes - x.sucessos - x.falhas - x.sem_contexto;
  let y = H - 20, out = '';
  for (const [v, cls] of [[x.sucessos, 'b-ok'], [Math.max(0, outros), 'b-out'], [x.sem_contexto, 'b-ctx'], [x.falhas, 'b-bad']]) {
    if (!v) continue;
    y -= h(v);
    out += `<rect class="${cls}" x="${xPos}" y="${y}" width="${bw}" height="${h(v)}" rx="2"><title>${esc(x.dia)}: ${v}</title></rect>`;
  }
  return out + `<text x="${xPos + bw / 2}" y="${H - 5}" text-anchor="middle">${esc(String(x.dia).slice(8, 10))}/${esc(String(x.dia).slice(5, 7))}</text>`;
}).join('');
const grafico = dias.length
  ? `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Execuções por dia">${barras}</svg>
     <div class="leg"><span class="k b-ok"></span>sucesso <span class="k b-ctx"></span>sem contexto <span class="k b-bad"></span>falha <span class="k b-out"></span>recusado</div>`
  : '<p class="vazio">Sem execuções nos últimos 14 dias.</p>';

const tabela = (cols, linhas) => linhas.length
  ? `<div class="tw"><table><thead><tr>${cols.map(c => `<th>${esc(c[0])}</th>`).join('')}</tr></thead><tbody>${
      linhas.map(l => `<tr>${cols.map(c => `<td>${c[1](l)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
  : '<p class="vazio">Nada por aqui.</p>';
const pill = s => `<span class="pill p-${esc(s)}">${esc(s)}</span>`;

const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="refresh" content="60">
<title>Observabilidade Academia</title>
<style>
:root{--bg:#f6f7f9;--fg:#18202b;--mut:#5d6878;--card:#fff;--line:#e3e7ec;--ok:#1a7f4b;--bad:#c2372d;--warn:#b7791f;--acc:#2d5bd7;--ctx:#8a94a6}
@media (prefers-color-scheme:dark){:root{--bg:#11151b;--fg:#e8ecf2;--mut:#9aa5b5;--card:#1a2029;--line:#2b3340;--ok:#3fbf7f;--bad:#f0625a;--warn:#e3a33b;--acc:#7a9cff;--ctx:#6b7587}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
main{max-width:1100px;margin:0 auto;padding:20px 16px 40px}h1{font-size:20px;margin:0}h2{font-size:15px;margin:28px 0 10px}
.top{display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:8px}.mut{color:var(--mut);font-size:12px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px;margin-top:16px}
.card{background:var(--card);border:1px solid var(--line);border-left:4px solid var(--line);border-radius:8px;padding:10px 12px}
.card.ok{border-left-color:var(--ok)}.card.bad{border-left-color:var(--bad)}.t{color:var(--mut);font-size:12px}.v{font-size:22px;font-weight:650;margin:2px 0}.s{color:var(--mut);font-size:11px}
.box{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:12px}svg{width:100%;height:auto}svg text{fill:var(--mut);font-size:10px}
.b-ok{fill:var(--ok)}.b-bad{fill:var(--bad)}.b-ctx{fill:var(--warn)}.b-out{fill:var(--ctx)}
.leg{font-size:12px;color:var(--mut);margin-top:6px}.k{display:inline-block;width:10px;height:10px;border-radius:2px;margin:0 4px 0 10px;vertical-align:-1px}.k.b-ok{background:var(--ok)}.k.b-bad{background:var(--bad)}.k.b-ctx{background:var(--warn)}.k.b-out{background:var(--ctx)}
.tw{overflow-x:auto}table{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line);border-radius:8px;font-size:13px}
th,td{text-align:left;padding:7px 9px;border-bottom:1px solid var(--line);vertical-align:top}th{color:var(--mut);font-weight:600;font-size:12px}
.pill{display:inline-block;padding:1px 7px;border-radius:10px;font-size:11px;font-weight:600;border:1px solid currentColor}
.p-critica,.p-falha{color:var(--bad)}.p-alta,.p-sem_contexto{color:var(--warn)}.p-media{color:var(--acc)}.p-baixa,.p-sucesso{color:var(--ok)}.p-recusado{color:var(--ctx)}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:14px}@media (max-width:760px){.cols{grid-template-columns:1fr}}.vazio{color:var(--mut)}
</style></head><body><main>
<div class="top"><h1>Observabilidade · Academia Anglo Morumbi</h1><span class="mut">últimos 7 dias · atualizado ${esc(new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }))} · recarrega a cada 60 s</span></div>
<h2>Aplicação: agendamento da Academia</h2><div class="grid">${appHtml}</div>
<h2>Fluxo de monitoramento (n8n + IA)</h2><div class="grid">${cardHtml}</div>
<h2>Execuções por dia (14 dias)</h2><div class="box">${grafico}</div>
<div class="cols"><div><h2>Por fluxo (7 dias)</h2>${tabela([
  ['Fluxo', x => esc(x.workflow)], ['Execuções', x => esc(x.execucoes)], ['Falhas', x => esc(x.falhas)], ['Tempo médio', x => esc(seg(x.duracao_media_ms))]], d.por_fluxo || [])}</div>
<div><h2>Falhas recorrentes (60 dias)</h2>${tabela([
  ['Tipo', x => esc(x.tipo_evento)], ['Categoria', x => esc(x.categoria)], ['Ocorrências', x => esc(x.ocorrencias)], ['Abertos', x => esc(x.abertos)]], d.recorrentes || [])}</div></div>
<h2>Incidentes abertos</h2>${tabela([
  ['#', x => esc(x.id)], ['Quando', x => esc(x.quando)], ['Severidade', x => pill(x.severidade)], ['Categoria', x => esc(x.categoria)],
  ['Resumo', x => esc(x.texto)], ['Rep.', x => esc(x.ocorrencias)], ['Por', x => esc(x.classificado_por)]], d.abertos || [])}
<h2>Últimas execuções</h2>${tabela([
  ['#', x => esc(x.id)], ['Quando', x => esc(x.quando)], ['Fluxo', x => esc(x.workflow)], ['Status', x => pill(x.status)],
  ['Tempo', x => esc(seg(x.duracao_ms))], ['RAG', x => esc(x.rag_top_score ?? '–')], ['Ferramentas', x => esc(x.ferramentas || '–')],
  ['👍/👎', x => x.feedback == 1 ? '👍' : x.feedback == -1 ? '👎' : '–'], ['Entrada / erro', x => esc(x.texto)]], d.ultimas || [])}
</main></body></html>`;
return [{ json: { html } }];
