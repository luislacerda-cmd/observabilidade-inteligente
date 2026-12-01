# Simula o que o Monitor da Academia (Monitor.gs) envia ao n8n, para testar o workflow 02
# sem depender da planilha. Útil para ensaiar a demonstração e gerar dados no painel.
# Os eventos são fictícios e não têm dados pessoais (usuários aparecem como pseudônimo U-xxxx).
#
# Uso:  .\simular-ocorrencias.ps1 -Token "SEU_TOKEN_INTERNO" [-Url http://localhost:5678/webhook/ocorrencia]

param(
    [Parameter(Mandatory = $true)][string]$Token,
    [string]$Url = 'http://localhost:5678/webhook/ocorrencia',
    [switch]$ComMetricas   # envia heartbeat com métricas fictícias (só para testar o registro de heartbeat)
)
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

function Enviar($nome, $corpo) {
    $json = $corpo | ConvertTo-Json -Depth 8 -Compress
    try {
        $r = Invoke-WebRequest -Method Post -Uri $Url -Headers @{ 'X-Monitor-Token' = $Token } -UseBasicParsing `
            -ContentType 'application/json; charset=utf-8' -Body ([System.Text.Encoding]::UTF8.GetBytes($json))
        Write-Host ("{0,-40} HTTP {1}  {2}" -f $nome, $r.StatusCode, $r.Content) -ForegroundColor Green
    } catch {
        $code = $_.Exception.Response.StatusCode.value__
        Write-Host ("{0,-40} HTTP {1}  {2}" -f $nome, $code, $_.ErrorDetails.Message) -ForegroundColor Yellow
    }
}

$hoje = Get-Date
$amanha = $hoje.AddDays(1)
$ontem = $hoje.AddDays(-1)
$iso = { param($d) $d.ToString('yyyy-MM-dd') }
$br = { param($d) $d.ToString('dd/MM/yyyy') }

$metricas = @{
    aplicacao = 'Academia Anglo Morumbi'; disponivel = $true; http_status = 200; latencia_ms = 2350; duracao_media_ms = 2350
    horarios_ativos = 8; capacidade_dia = 96; reservas_hoje = 71; ocupacao_hoje_pct = 74; reservas_semana = 268
    presenca_7d_pct = 63; faltas_7d = 41; cancelamentos_7d = 9; cota_email_restante = 1380; horas_sem_agendamento = 1
    eventos_detectados = 3; erros = 0
}

# Os envios abaixo são do tipo "evento" (sem métricas), para não sobrescrever no painel as métricas
# REAIS que o monitor manda a cada 15 min. Use -ComMetricas para testar também o heartbeat (ambiente de teste).
# O evento crítico ganha uma chave nova a cada rodada, então o alerta chega mesmo que o incidente anterior siga aberto.
$rodada = Get-Date -Format 'yyyyMMdd-HHmm'
$tipoEnvio = if ($ComMetricas) { 'heartbeat' } else { 'evento' }

# 1) Problemas de dados e de operação
#    (as duas turmas com excesso viram UM incidente agrupado)
$corpo1 = @{
    tipo = $tipoEnvio; origem = 'monitor-academia'; aplicacao = 'academia'
    eventos = @(
        @{ tipo_evento = 'excesso_capacidade'; chave = "excesso_capacidade:$(& $iso $amanha)|ALUNO|07:30"
           mensagem = "Turma de $(& $br $amanha) às 07:30 (aluno) com 14 reservas para 12 vagas"
           dados = @{ data = (& $iso $amanha); tipo = 'ALUNO'; inicio = '07:30'; reservas = 14; capacidade = 12 } },
        @{ tipo_evento = 'excesso_capacidade'; chave = "excesso_capacidade:$(& $iso $amanha)|ALUNO|12:15"
           mensagem = "Turma de $(& $br $amanha) às 12:15 (aluno) com 13 reservas para 12 vagas"
           dados = @{ data = (& $iso $amanha); tipo = 'ALUNO'; inicio = '12:15'; reservas = 13; capacidade = 12 } },
        @{ tipo_evento = 'presenca_pendente'; chave = "presenca_pendente:$(& $iso $ontem)"
           mensagem = "Chamada não registrada em 1 dia(s) com reservas: $(& $br $ontem)"
           dados = @{ dias = @(@{ data = (& $iso $ontem); reservas = 58 }) } },
        @{ tipo_evento = 'faltas_elevadas'; chave = 'faltas_elevadas:semana'
           mensagem = 'Taxa de faltas de 37% nos últimos 7 dias (41 de 111 reservas com chamada). Meta: até 30%.'
           dados = @{ faltas = 41; compareceu = 70; limite_pct = 30 } }
    )
}
if ($ComMetricas) { $corpo1.metricas = $metricas }
Enviar '1. problemas detectados (agrupamento)' $corpo1
Start-Sleep -Seconds 20

# 2) Problema crítico: cabeçalho da aba Horarios renomeado (o agendamento para de listar horários)
Enviar '2. estrutura inválida (crítico)' @{
    tipo = 'evento'; origem = 'monitor-academia'
    eventos = @(@{ tipo_evento = 'estrutura_invalida'; chave = "estrutura_invalida:horarios:$rodada"
        mensagem = '[SIMULAÇÃO] A aba Horarios não tem os cabeçalhos TIPO USUARIO, INICIO, FIM, CAPACIDADE e ATIVO. O agendamento deixa de listar horários.'
        dados = @{ cabecalhos = @('TIPO USUARIO', 'INICIO', 'FIM', 'CAPACIDADE MAX.', 'ATIVO') } })
}
Start-Sleep -Seconds 10

# 3) O mesmo problema de novo: deve SOMAR ocorrência, sem novo incidente nem novo alerta
Enviar '3. mesmo problema (deduplicação)' @{
    tipo = 'evento'; origem = 'monitor-academia'
    eventos = @(@{ tipo_evento = 'estrutura_invalida'; chave = "estrutura_invalida:horarios:$rodada"
        mensagem = '[SIMULAÇÃO] A aba Horarios não tem os cabeçalhos TIPO USUARIO, INICIO, FIM, CAPACIDADE e ATIVO. O agendamento deixa de listar horários.'; dados = @{} })
}

# 4) Informativo: turma lotada hoje (deve ser baixa, sem alerta no Telegram)
Enviar '4. turma lotada (informativo)' @{
    tipo = 'evento'; origem = 'monitor-academia'
    eventos = @(@{ tipo_evento = 'turma_lotada'; chave = "turma_lotada:$(& $iso $hoje)"
        mensagem = '1 turma(s) lotada(s) hoje: 17:15 (aluno)'; dados = @{ turmas = @('17:15 (aluno)') } })
}

# 5) Corpo inválido: deve responder 400 (tratamento de erro de entrada)
Enviar '5. corpo inválido (espera 400)' @{ tipo = 'qualquer-coisa' }

Write-Host ''
Write-Host 'Confira: execuções do workflow 02 no n8n, alertas no Telegram, tabela incidentes no Supabase e o painel /webhook/painel.'
