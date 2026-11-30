# Abre um túnel HTTPS gratuito (Cloudflare Quick Tunnel) para o n8n local.
# O Telegram só entrega mensagens para endereços HTTPS públicos.
# Requisito: cloudflared  ->  winget install --id Cloudflare.cloudflared
#
# 1. Rode este script numa janela do PowerShell e copie o endereço https://....trycloudflare.com
# 2. Cole em WEBHOOK_URL no .env (com / no final) e em N8N_WEBHOOK_URL no Apps Script
# 3. Reinicie o n8n (iniciar-n8n.ps1) e reative o workflow 03.
# Obs.: o endereço muda a cada vez que o túnel é reiniciado (limitação do plano gratuito sem conta).

cloudflared tunnel --url http://localhost:5678
