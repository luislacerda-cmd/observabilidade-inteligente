# Janela da demonstração do vídeo: espera um Enter e envia ao n8n as ocorrências simuladas.
# O token é lido do n8n\.env sem aparecer na tela. Uso: botão direito > Executar com o PowerShell.
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$Host.UI.RawUI.WindowTitle = 'Demonstração: Monitor da Academia'
# Desliga a "Edição Rápida": sem isso, um clique dentro da janela entra no modo de seleção
# e o ENTER seguinte só encerra a seleção, sem enviar nada.
Add-Type -Namespace Demo -Name Console -MemberDefinition @'
[DllImport("kernel32.dll")] public static extern IntPtr GetStdHandle(int h);
[DllImport("kernel32.dll")] public static extern bool GetConsoleMode(IntPtr h, out uint m);
[DllImport("kernel32.dll")] public static extern bool SetConsoleMode(IntPtr h, uint m);
'@
$hIn = [Demo.Console]::GetStdHandle(-10); $modo = 0
if ([Demo.Console]::GetConsoleMode($hIn, [ref]$modo)) { [void][Demo.Console]::SetConsoleMode($hIn, (($modo -band (-bnot 0x40)) -bor 0x80)) }
$raiz = Split-Path -Parent $PSScriptRoot
$linha = Get-Content (Join-Path $raiz 'n8n\.env') -Encoding UTF8 | Where-Object { $_ -like 'TOKEN_INTERNO=*' }
$token = $linha.Substring($linha.IndexOf('=') + 1).Trim()

while ($true) {
    Clear-Host
    Write-Host ''
    Write-Host '  Monitor da Academia: simulação de ocorrências' -ForegroundColor Cyan
    Write-Host '  -----------------------------------------------'
    Write-Host '  Envia ao n8n o que o monitor manda quando encontra problemas:'
    Write-Host '   1. excesso de capacidade (2 turmas viram 1 incidente agrupado)'
    Write-Host '   2. estrutura inválida na planilha (CRÍTICO: alerta no Telegram)'
    Write-Host '   3. o mesmo problema de novo (deduplicação: sem alerta repetido)'
    Write-Host '   4. turma lotada (informativo, sem alerta)'
    Write-Host '   5. envio inválido (o n8n recusa com HTTP 400)'
    Write-Host ''
    Read-Host '  Pressione ENTER para enviar' | Out-Null
    Write-Host ''
    & (Join-Path $PSScriptRoot 'simular-ocorrencias.ps1') -Token $token
    Write-Host ''
    Read-Host '  Pronto. ENTER para voltar ao início (ou feche a janela)' | Out-Null
}
