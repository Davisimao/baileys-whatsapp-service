
# Baileys WhatsApp Service (para n8n)

> **Aviso**: isto usa *WhatsApp Web* (não é oficial). Existe **risco de bloqueio** do número. Use apenas se você aceitar esse risco e para casos simples/pessoais.

## Requisitos
- Node.js 18+
- Um número com WhatsApp no celular (com internet)
- n8n (opcional, para automação)

## Como rodar
```bash
cd baileys-whatsapp-service
npm i
npm start
```
- No primeiro start, aparecerá um **QR Code** no terminal. No WhatsApp do celular: **Aparelhos conectados** → **Conectar um aparelho** → escaneie.
- Sessão fica salva em `./auth`. Se precisar refazer, apague a pasta.

## Endpoints
- `GET /status` → `{ connection, me }`
- `POST /send-message` → Body JSON:
```json
{ "to": "55DDDNUMERO", "text": "mensagem" }
```
Exemplo:
```bash
curl -X POST http://localhost:3000/send-message \
 -H "content-type: application/json" \
 -d '{"to":"5511999999999","text":"Olá, mundo!"}'
```

## Integração com n8n (exemplo)
Fluxo: Cron (09:00) → [Seu nó IA] → HTTP Request (POST /send-message)

No HTTP Request:
- URL: `http://localhost:3000/send-message`
- Body (JSON):
```json
{
  "to": "55DDDNUMERODOSEUVO",
  "text": "🌞 Bom dia, vô! Piada do dia:\n{{$json.piada}}"
}
```
> Assumindo que o nó anterior entrega `piada` no JSON.

Dica: crie um *IF* para checar `status >= 200 && status < 300`. Se falhar, notifique você em outro canal.

## Produção
- Mantenha a máquina sempre online (VPS/NAS/mini PC). Se a sessão cair, rode novamente e reescaneie o QR.
- Considere usar **PM2** para manter o processo de pé:
```bash
npm i -g pm2
pm2 start server.js --name baileys-wa
pm2 save
pm2 startup
```
