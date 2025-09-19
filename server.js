/**
 * Simple WhatsApp sender using Baileys (WhatsApp Web) + Express
 * - Prints a QR code in the terminal on first run
 * - Persists session under ./auth
 * - Exposes:
 *   POST /send-message { to: "55DDDNÚMERO", text: "mensagem" }
 *   GET  /status -> { connection: "open|connecting|close", me: "55...@s.whatsapp.net" | null }
 *
 * Uso local: node server.js
 * Produção: considere PM2 / Docker
 */
import express from 'express';
import bodyParser from 'body-parser';
import pino from 'pino';
import qrcode from 'qrcode-terminal';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Boom } from '@hapi/boom';
import makeWASocket, {
  DisconnectReason,
  useMultiFileAuthState,
  makeCacheableSignalKeyStore,
  Browsers
} from '@whiskeysockets/baileys';

// >>>>>>>>>>>>>>>>>>>> Corrige __dirname / __filename para ES modules:
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// <<<<<<<<<<<<<<<<<<<<

const PORT = process.env.PORT || 3000;
const app = express();
app.use(bodyParser.json());

const logger = pino({ level: process.env.LOG_LEVEL || "info" });

const AUTH_DIR = path.join(__dirname, "auth");
if (!fs.existsSync(AUTH_DIR)) fs.mkdirSync(AUTH_DIR, { recursive: true });

let sock = null;
let connStatus = "connecting";
let meJid = null;

async function start() {
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  sock = makeWASocket({
    printQRInTerminal: false, // we'll render QR ourselves
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, logger)
    },
    logger,
    browser: Browsers.ubuntu("Chrome") // fingerprint estável
  });

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", (update) => {
    const { connection, lastDisconnect, qr } = update;
    if (qr) {
      logger.info("Escaneie o QR code abaixo com o WhatsApp do seu celular (Aparelhos Conectados):");
      qrcode.generate(qr, { small: true });
    }
    if (connection) {
      connStatus = connection;
      logger.info({ connection }, "Estado da conexão");
    }
    if (connection === "close") {
      const shouldReconnect =
        (lastDisconnect?.error instanceof Boom &&
          lastDisconnect.error.output.statusCode !== DisconnectReason.loggedOut);
      logger.warn({ shouldReconnect }, "Conexão fechada");
      if (shouldReconnect) {
        setTimeout(start, 2000);
      } else {
        logger.error("Sessão deslogada. Apague a pasta ./auth para refazer o pareamento.");
      }
    } else if (connection === "open") {
      meJid = sock.user?.id || null;
      logger.info({ meJid }, "Conectado");
    }
  });
}

app.get("/status", async (_req, res) => {
  res.json({ connection: connStatus, me: meJid });
});

app.post("/send-message", async (req, res) => {
  try {
    if (!sock) return res.status(503).json({ error: "Socket não pronto" });
    if (connStatus !== "open") return res.status(503).json({ error: `Conexão ${connStatus}` });

    let { to, text } = req.body || {};
    if (!to || !text) {
      return res.status(400).json({ error: "Body deve conter { to, text }" });
    }

    // Normaliza "to" para JID. Ex.: "55DDDNUMERO" -> "55DDDNUMERO@s.whatsapp.net"
    to = String(to).replace(/\D/g, ""); // apenas dígitos
    const jid = `${to}@s.whatsapp.net`;

    await sock.sendMessage(jid, { text });
    return res.json({ ok: true, to: jid, length: text.length });
  } catch (err) {
    logger.error({ err }, "Falha ao enviar mensagem");
    return res.status(500).json({ error: String(err) });
  }
});

app.listen(PORT, () => {
  logger.info(`Baileys WhatsApp Service ouvindo em http://0.0.0.0:${PORT}`);
  start().catch((e) => logger.error(e, "Falha ao iniciar"));
});
