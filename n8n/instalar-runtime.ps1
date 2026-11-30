# Instala, só nesta pasta, um Node.js 24 portátil e o n8n 2.47.7 (versão validada).
# Não precisa de administrador e não mexe no Node instalado no Windows.
# Uso: .\instalar-runtime.ps1   (uma vez; leva alguns minutos)
$ErrorActionPreference = 'Stop'
$base = Join-Path $PSScriptRoot 'runtime'
$ver = 'v24.22.1'
$sha = 'd2046d28c2c3dcd211ac5145c0bf30e2047ef9dfb306693c8c6e2eccd8b95fa5'
New-Item -ItemType Directory -Force $base | Out-Null
$nodeDir = Join-Path $base "node-$ver-win-x64"
if (-not (Test-Path "$nodeDir\node.exe")) {
    $zip = Join-Path $base 'node.zip'
    Write-Host "Baixando Node.js $ver portátil (nodejs.org)..."
    Invoke-WebRequest -UseBasicParsing "https://nodejs.org/dist/$ver/node-$ver-win-x64.zip" -OutFile $zip
    if ((Get-FileHash $zip -Algorithm SHA256).Hash.ToLower() -ne $sha) { throw 'Hash do Node.js não confere. Download abortado.' }
    Expand-Archive $zip -DestinationPath $base -Force
    Remove-Item $zip
}
$env:Path = "$nodeDir;" + $env:Path
$app = Join-Path $base 'n8n'
New-Item -ItemType Directory -Force $app | Out-Null
Set-Location $app
if (-not (Test-Path 'package.json')) { npm init -y | Out-Null }
Write-Host 'Instalando n8n 2.47.7 (alguns minutos)...'
npm install n8n@2.47.7 --no-audit --no-fund --loglevel=error
if (Test-Path "$app\node_modules\.bin\n8n.cmd") { Write-Host 'Pronto. Agora rode .\iniciar-n8n.ps1' -ForegroundColor Green }
else { throw 'A instalação do n8n falhou.' }
