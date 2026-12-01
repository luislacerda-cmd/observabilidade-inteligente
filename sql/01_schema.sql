-- =====================================================================
-- Observabilidade Inteligente — esquema do banco (Supabase / PostgreSQL)
-- Rode inteiro no Supabase: SQL Editor > New query > colar > Run.
-- Pode rodar de novo sem perder dados (usa IF NOT EXISTS / OR REPLACE).
-- =====================================================================

-- 1) pgvector: tipo "vector" e operadores de similaridade
create extension if not exists vector;

-- ---------------------------------------------------------------------
-- 2) BASE VETORIAL (RAG)
-- Formato padrão esperado pelo nó "Supabase Vector Store" do n8n
-- (LangChain): id, content, metadata, embedding + função match_documents.
-- gemini-embedding-001 gera 3072 dimensões. Acima de 2000 dimensões o
-- pgvector não cria índice HNSW/IVFFlat, mas com poucas centenas de
-- trechos a busca exata é instantânea, então não há índice.
-- ---------------------------------------------------------------------
create table if not exists documents (
  id         bigserial primary key,
  content    text,
  metadata   jsonb,
  embedding  vector(3072)
);

create or replace function match_documents (
  query_embedding vector(3072),
  match_count     int   default null,
  filter          jsonb default '{}'
) returns table (id bigint, content text, metadata jsonb, similarity float)
language plpgsql as $$
begin
  return query
  select d.id, d.content, d.metadata,
         1 - (d.embedding <=> query_embedding) as similarity
  from documents d
  where d.metadata @> filter
  order by d.embedding <=> query_embedding
  limit match_count;
end;
$$;

-- ---------------------------------------------------------------------
-- 3) OCORRÊNCIAS (incidentes) vindas da aplicação monitorada
-- ---------------------------------------------------------------------
create table if not exists incidentes (
  id             bigserial primary key,
  criado_em      timestamptz not null default now(),
  origem         text not null,                 -- 'apps-script', 'n8n', 'manual'
  tipo_evento    text not null,                 -- 'app_indisponivel', 'excesso_capacidade', 'presenca_pendente', ...
  chave          text,                          -- deduplicação (ex.: tipo + data + turma)
  mensagem       text not null,
  payload        jsonb default '{}',
  categoria      text,                          -- classificada pela IA
  severidade     text check (severidade in ('baixa','media','alta','critica')),
  resumo         text,                          -- gerado pela IA
  recomendacao   text,                          -- gerada pela IA a partir do runbook (RAG)
  fontes         text,                          -- runbooks usados na recomendação
  classificado_por text default 'ia',           -- 'ia' ou 'regra' (fallback)
  status         text not null default 'aberto' check (status in ('aberto','em_analise','resolvido','descartado')),
  resolvido_em   timestamptz,
  resolucao      text,
  ocorrencias    int not null default 1         -- quantas vezes o mesmo evento repetiu
);
create index if not exists ix_incidentes_status on incidentes (status, criado_em desc);
create index if not exists ix_incidentes_chave  on incidentes (chave, criado_em desc);

-- ---------------------------------------------------------------------
-- 4) EXECUÇÕES: log de cada execução dos fluxos (base dos indicadores)
-- ---------------------------------------------------------------------
create table if not exists execucoes (
  id                 bigserial primary key,
  criado_em          timestamptz not null default now(),
  workflow           text not null,       -- 'agente', 'coleta', 'aprovacao', 'heartbeat', 'erro'...
  execution_id       text,                -- id da execução no n8n
  canal              text,                -- 'telegram', 'webhook', 'apps-script', 'agendado'
  chat_id            text,
  entrada            text,
  saida              text,
  status             text not null check (status in ('sucesso','falha','sem_contexto','recusado')),
  duracao_ms         int,
  rag_top_score      numeric(5,4),        -- similaridade do melhor trecho recuperado
  rag_docs           int,                 -- quantos trechos acima do limiar
  fontes             text,                -- arquivos usados na resposta
  ferramentas        text,                -- ferramentas MCP chamadas pelo agente
  feedback           smallint check (feedback in (-1, 1)),  -- 👍 = 1, 👎 = -1
  erro               text,
  detalhes           jsonb default '{}'
);
create index if not exists ix_execucoes_data on execucoes (criado_em desc);
create index if not exists ix_execucoes_wf   on execucoes (workflow, criado_em desc);

-- ---------------------------------------------------------------------
-- 5) APROVAÇÕES: toda ação relevante passa por validação humana
-- ---------------------------------------------------------------------
create table if not exists aprovacoes (
  id             bigserial primary key,
  criado_em      timestamptz not null default now(),
  acao           text not null check (acao in ('enviar_relatorio_coordenacao','fechar_incidente','descartar_incidente')),
  parametros     jsonb default '{}',
  justificativa  text,
  solicitado_por text,
  status         text not null default 'pendente' check (status in ('pendente','aprovada','rejeitada','expirada','executada','falhou')),
  decidido_em    timestamptz,
  resultado      text
);

-- ---------------------------------------------------------------------
-- 6) INDICADORES (views lidas pelo painel, pelo /metricas e pelo MCP)
-- ---------------------------------------------------------------------

-- Visão diária por fluxo
create or replace view vw_indicadores_diarios with (security_invoker = true) as
select
  date_trunc('day', criado_em at time zone 'America/Sao_Paulo')::date as dia,
  workflow,
  count(*)                                                    as execucoes,
  count(*) filter (where status = 'sucesso')                  as sucessos,
  count(*) filter (where status = 'falha')                    as falhas,
  count(*) filter (where status = 'sem_contexto')             as sem_contexto,
  round(100.0 * count(*) filter (where status = 'sucesso') / nullif(count(*),0), 1) as taxa_sucesso_pct,
  round(avg(duracao_ms))                                      as duracao_media_ms,
  percentile_disc(0.95) within group (order by duracao_ms)    as duracao_p95_ms,
  round(avg(rag_top_score), 3)                                as rag_score_medio,
  count(feedback)                                             as avaliacoes,
  round(100.0 * count(*) filter (where feedback = 1) / nullif(count(feedback),0), 1) as satisfacao_pct
from execucoes
group by 1, 2;

-- Resumo dos últimos N dias (usado pelo painel e pela ferramenta MCP)
create or replace function fn_resumo_indicadores(dias int default 7)
returns table (
  execucoes bigint, sucessos bigint, falhas bigint, sem_contexto bigint,
  taxa_sucesso_pct numeric, duracao_media_ms numeric, duracao_p95_ms int,
  rag_score_medio numeric, satisfacao_pct numeric, avaliacoes bigint,
  incidentes_abertos bigint, incidentes_criticos_abertos bigint,
  mttr_horas numeric, aprovacoes_pendentes bigint, ultimo_heartbeat timestamptz
) language sql stable as $$
  select
    count(*),
    count(*) filter (where e.status = 'sucesso'),
    count(*) filter (where e.status = 'falha'),
    count(*) filter (where e.status = 'sem_contexto'),
    round(100.0 * count(*) filter (where e.status = 'sucesso') / nullif(count(*),0), 1),
    -- tempo de resposta do sistema: a aprovação fica fora porque a maior parte dela é espera humana (até 1 h)
    round(avg(e.duracao_ms) filter (where e.workflow <> 'aprovacao')),
    percentile_disc(0.95) within group (order by e.duracao_ms) filter (where e.workflow <> 'aprovacao'),
    round(avg(e.rag_top_score), 3),
    round(100.0 * count(*) filter (where e.feedback = 1) / nullif(count(e.feedback),0), 1),
    count(e.feedback),
    (select count(*) from incidentes where status in ('aberto','em_analise')),
    (select count(*) from incidentes where status in ('aberto','em_analise') and severidade in ('alta','critica')),
    (select round(avg(extract(epoch from (resolvido_em - criado_em)) / 3600)::numeric, 1)
       from incidentes where status = 'resolvido' and resolvido_em > now() - make_interval(days => dias)),
    (select count(*) from aprovacoes where status = 'pendente'),
    (select max(criado_em) from execucoes where workflow = 'heartbeat')
  from execucoes e
  where e.criado_em > now() - make_interval(days => dias)
    and e.workflow <> 'heartbeat';
$$;

-- Falhas recorrentes: agrupa incidentes parecidos (mesmo tipo/categoria)
create or replace view vw_falhas_recorrentes with (security_invoker = true) as
select tipo_evento, coalesce(categoria, '-') as categoria,
       count(*) as incidentes, sum(ocorrencias) as ocorrencias,
       max(criado_em) as ultima_vez,
       count(*) filter (where status in ('aberto','em_analise')) as abertos
from incidentes
where criado_em > now() - interval '60 days'
group by 1, 2
order by ocorrencias desc;

-- ---------------------------------------------------------------------
-- 7) SEGURANÇA: ligar RLS. O n8n acessa com a conexão Postgres/service_role
-- (ignora RLS); a chave "anon" pública fica sem acesso nenhum às tabelas.
-- ---------------------------------------------------------------------
alter table documents  enable row level security;
alter table incidentes enable row level security;
alter table execucoes  enable row level security;
alter table aprovacoes enable row level security;

-- Funções e views só para o papel usado pelo n8n (postgres / service_role)
revoke all on function match_documents(vector, int, jsonb) from anon, authenticated;
revoke all on function fn_resumo_indicadores(int) from anon, authenticated;
revoke all on vw_indicadores_diarios, vw_falhas_recorrentes from anon, authenticated;

-- Acesso explícito para o service_role (usado pelo nó Supabase Vector Store do n8n via Data API).
-- Necessário quando o projeto é criado sem "Grant API access to new tables automatically".
grant usage on schema public to service_role;
grant select, insert, update, delete on documents, incidentes, execucoes, aprovacoes to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on function match_documents(vector, int, jsonb) to service_role;
grant execute on function fn_resumo_indicadores(int) to service_role;
grant select on vw_indicadores_diarios, vw_falhas_recorrentes to service_role;
