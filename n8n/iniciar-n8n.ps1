# Inicia o n8n localmente lendo as variáveis do arquivo .env desta pasta.
# Uso (PowerShell):  .\iniciar-n8n.ps1
# Requisito: rode antes .\instalar-runtime.ps1 (Node 24 portátil + n8n, sem administrador),
# ou tenha o Node.js 24 LTS instalado no Windows (aí o npx baixa o n8n na primeira vez).

$ErrorActionPreference = 'Stop'
$envFile = Join-Path $PSScriptRoot '.env'
if (-not (Test-Path $envFile)) {
    Write-Host 'Arquivo .env não encontrado. Copie .env.example para .env e preencha.' -ForegroundColor Yellow
    exit 1
}

Get-Content $envFile -Encoding UTF8 | ForEach-Object {
    $linha = $_.Trim()
    if ($linha -and -not $linha.StartsWith('#') -and $linha.Contains('=')) {
        $i = $linha.IndexOf('=')
        $nome = $linha.Substring(0, $i).Trim()
        $valor = $linha.Substring($i + 1).Trim()
        [Environment]::SetEnvironmentVariable($nome, $valor, 'Process')
    }
}

Write-Host "n8n em http://localhost:$($env:N8N_PORT)  |  webhooks públicos: $($env:WEBHOOK_URL)" -ForegroundColor Cyan
# Se existir o runtime portátil (instalar-runtime.ps1), usa ele: não depende do Node instalado no Windows.
$runtime = Join-Path $PSScriptRoot 'runtime'
$nodeDir = Join-Path $runtime 'node-v24.22.1-win-x64'
$n8nCmd = Join-Path $runtime 'n8n\node_modules\.bin\n8n.cmd'
if (Test-Path $n8nCmd) {
    $env:Path = "$nodeDir;" + $env:Path
    & $n8nCmd start
} else {
    npx --yes n8n@2.47.7 start   # versão validada (docs/evidencias/validacao-n8n.md)
}
