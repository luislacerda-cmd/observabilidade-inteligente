# Avaliação automática da qualidade das respostas do agente.
# Envia cada pergunta de perguntas-avaliacao.json ao webhook /perguntar, confere status,
# palavras-chave esperadas e proibidas, e mede o tempo. Gera um CSV em testes/resultados.
#
# Uso:  .\rodar-avaliacao.ps1 -Token "SEU_TOKEN_INTERNO" [-Url http://localhost:5678/webhook/perguntar]

param(
    [Parameter(Mandatory = $true)][string]$Token,
    [string]$Url = 'http://localhost:5678/webhook/perguntar',
    [int]$PausaSegundos = 7   # respeita o limite por minuto do plano gratuito do Gemini
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$casos = Get-Content (Join-Path $PSScriptRoot 'perguntas-avaliacao.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$pasta = Join-Path $PSScriptRoot 'resultados'
New-Item -ItemType Directory -Force $pasta | Out-Null
$rodada = Get-Date -Format 'yyyyMMdd-HHmmss'
$resultados = @()

foreach ($c in $casos) {
    $corpo = @{ pergunta = $c.pergunta; usuario = 'avaliacao'; avaliacao_id = "$rodada-$($c.id)" } | ConvertTo-Json -Compress
    $t0 = Get-Date
    try {
        $r = Invoke-RestMethod -Method Post -Uri $Url -Headers @{ 'X-Monitor-Token' = $Token } `
            -ContentType 'application/json; charset=utf-8' -Body ([System.Text.Encoding]::UTF8.GetBytes($corpo)) -TimeoutSec 120
    } catch {
        $r = [pscustomobject]@{ status = 'erro_http'; resposta = $_.Exception.Message; ferramentas = ''; rag_top_score = $null }
    }
    $ms = [int]((Get-Date) - $t0).TotalMilliseconds
    $texto = "$($r.resposta) $($r.ferramentas)".ToLower()

    $faltando = @($c.palavras_chave | Where-Object { -not $texto.Contains($_.ToLower()) })
    $proibidas = @($c.palavras_proibidas | Where-Object { $_ -and $texto.Contains($_.ToLower()) })
    $statusOk = ($c.esperado_status -eq 'qualquer') -or ($r.status -eq $c.esperado_status)
    $passou = $statusOk -and $faltando.Count -eq 0 -and $proibidas.Count -eq 0

    $cor = if ($passou) { 'Green' } else { 'Red' }
    Write-Host ("[{0}] {1}  status={2}  {3} ms  RAG={4}  ferramentas={5}" -f $c.id, $(if ($passou) { 'PASSOU' } else { 'FALHOU' }), $r.status, $ms, $r.rag_top_score, $r.ferramentas) -ForegroundColor $cor
    if (-not $passou) {
        if (-not $statusOk) { Write-Host "      status esperado: $($c.esperado_status)" }
        if ($faltando.Count) { Write-Host "      faltou: $($faltando -join ', ')" }
        if ($proibidas.Count) { Write-Host "      apareceu termo proibido: $($proibidas -join ', ')" }
    }

    $resultados += [pscustomobject]@{
        id = $c.id; objetivo = $c.objetivo; passou = $passou; status = $r.status; esperado = $c.esperado_status
        duracao_ms = $ms; rag_top_score = $r.rag_top_score; ferramentas = $r.ferramentas
        faltando = ($faltando -join '; '); proibidas = ($proibidas -join '; ')
        pergunta = $c.pergunta; resposta = ($r.resposta -replace "`r?`n", ' ')
    }
    Start-Sleep -Seconds $PausaSegundos
}

$csv = Join-Path $pasta "avaliacao-$rodada.csv"
$resultados | Export-Csv -Path $csv -NoTypeInformation -Encoding UTF8 -Delimiter ';'

$n = $resultados.Count
$ok = ($resultados | Where-Object passou).Count
$tempos = $resultados | ForEach-Object duracao_ms | Sort-Object
$p95 = $tempos[[math]::Min($n - 1, [math]::Ceiling($n * 0.95) - 1)]
$scores = $resultados | Where-Object { $_.rag_top_score } | ForEach-Object { [double]$_.rag_top_score }
Write-Host ''
Write-Host ("Acurácia: {0}/{1} = {2:N0}%  (meta >= 80%)" -f $ok, $n, (100 * $ok / $n)) -ForegroundColor Cyan
Write-Host ("Tempo médio: {0:N1} s   p95: {1:N1} s" -f (($tempos | Measure-Object -Average).Average / 1000), ($p95 / 1000)) -ForegroundColor Cyan
if ($scores) { Write-Host ("Similaridade RAG média: {0:N3}" -f ($scores | Measure-Object -Average).Average) -ForegroundColor Cyan }
Write-Host "Resultado detalhado: $csv"
