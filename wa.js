const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const pino = require('pino');
const fs = require('fs');

let sock = null;
let status = 'DISCONNECTED';
const sessionPath = './auth_info_baileys';

function getStatus() {
    return status;
}

function getSock() {
    return sock;
}

async function initWhatsApp(bot, primaryAdmin) {
    if (!fs.existsSync(sessionPath)) {
        return;
    }
    
    const { state, saveCreds } = await useMultiFileAuthState(sessionPath);

    sock = makeWASocket({
        logger: pino({ level: 'silent' }),
        auth: state,
        printQRInTerminal: false,
        browser: ['Ubuntu', 'Chrome', '20.0.04']
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect } = update;
        
        if (connection === 'close') {
            const reason = lastDisconnect?.error?.output?.statusCode;
            status = 'DISCONNECTED';
            const shouldReconnect = reason !== DisconnectReason.loggedOut;
            
            if (shouldReconnect) {
                initWhatsApp(bot, primaryAdmin);
            }
        } 
        else if (connection === 'connecting') {
            status = 'CONNECTING';
        } 
        else if (connection === 'open') {
            status = 'CONNECTED';
            if (bot && primaryAdmin) {
                bot.sendMessage(primaryAdmin, '🟢 *Sistem WhatsApp Berhasil Terhubung!*', { parse_mode: 'Markdown' }).catch(() => {});
            }
        }
    });
}

async function requestPairing(bot, chatId, phoneNumber) {
    if (sock) {
        try { sock.end(); } catch (e) {}
        sock = null;
    }

    if (fs.existsSync(sessionPath)) {
        fs.rmSync(sessionPath, { recursive: true, force: true });
    }

    const { state, saveCreds } = await useMultiFileAuthState(sessionPath);
    status = 'CONNECTING';

    sock = makeWASocket({
        logger: pino({ level: 'silent' }),
        auth: state,
        printQRInTerminal: false,
        browser: ['Ubuntu', 'Chrome', '20.0.04']
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect } = update;
        
        if (connection === 'close') {
            const reason = lastDisconnect?.error?.output?.statusCode;
            status = 'DISCONNECTED';
            const shouldReconnect = reason !== DisconnectReason.loggedOut;
            
            if (shouldReconnect) {
                initWhatsApp(bot, chatId);
            }
        } 
        else if (connection === 'connecting') {
            status = 'CONNECTING';
        } 
        else if (connection === 'open') {
            status = 'CONNECTED';
            bot.sendMessage(chatId, '🟢 *Sistem WhatsApp Berhasil Terhubung!*', { parse_mode: 'Markdown' }).catch(() => {});
        }
    });

    await new Promise(resolve => setTimeout(resolve, 3000));

    try {
        let code = await sock.requestPairingCode(phoneNumber);
        code = code?.match(/.{1,4}/g)?.join('-') || code;

        let msgText = `*🔐 WHATSAPP PAIRING CODE*\n\n` +
                      `📱 *Nomor:* \`${phoneNumber}\`\n` +
                      `🔑 *Kode:* \`${code}\`\n\n` +
                      `_Buka WhatsApp Anda -> Perangkat Tertaut -> Tautkan dengan nomor telepon, lalu masukkan kode di atas._`;

        bot.sendMessage(chatId, msgText, { parse_mode: 'Markdown' });
    } catch (err) {
        bot.sendMessage(chatId, `❌ *Gagal:* \`${err.message}\``, { parse_mode: 'Markdown' });
    }
}

async function logoutWhatsApp() {
    status = 'DISCONNECTED';
    if (sock) {
        try { await sock.logout(); } catch (e) {}
        try { sock.end(); } catch (e) {}
        sock = null;
    }
    if (fs.existsSync(sessionPath)) {
        fs.rmSync(sessionPath, { recursive: true, force: true });
    }
}

module.exports = {
    initWhatsApp,
    getStatus,
    getSock,
    requestPairing,
    logoutWhatsApp
};
