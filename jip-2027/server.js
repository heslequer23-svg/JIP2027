/**
 * ============================================================================
 * SISTEMA JIP 2027 — SERVIDOR LOCAL HTTP + WEBSOCKET (ZERO DEPENDÊNCIAS)
 * ============================================================================
 * Serve o PWA estático, persiste estado em data/jip2027-cloud-state.json,
 * expõe endpoints REST /api/state e /api/sync, e mantém WebSocket RFC 6455
 * para espelhamento em tempo real entre Painel do Árbitro e Modo Telão.
 *
 * Uso: node server.js [porta]   (padrão: 8086)
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

const PORT = Number(process.env.PORT || process.argv[2] || 8086);
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const STATE_FILE = path.join(DATA_DIR, 'jip2027-cloud-state.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8'
};

let cloudState = loadState();
const wsClients = new Set();
const sseClients = new Set();

function loadState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    }
  } catch (err) {
    console.warn('[JIP-SERVER] Erro ao carregar estado salvo:', err.message);
  }
  return { version: 0, updatedAt: null, snapshot: null, liveState: null };
}

function saveState() {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(cloudState, null, 2), 'utf8');
  } catch (err) {
    console.error('[JIP-SERVER] Erro ao persistir estado:', err.message);
  }
}

// --- RFC 6455 Minimal WebSocket Implementation ---
function encodeWsFrame(payloadText) {
  const payload = Buffer.from(payloadText, 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x81; // FIN + text frame
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function decodeWsFrames(buffer) {
  const messages = [];
  let offset = 0;

  while (offset + 2 <= buffer.length) {
    const firstByte = buffer[offset];
    const secondByte = buffer[offset + 1];
    const opcode = firstByte & 0x0f;
    const isMasked = (secondByte & 0x80) !== 0;
    let payloadLen = secondByte & 0x7f;
    let headerLen = 2;

    if (payloadLen === 126) {
      if (offset + 4 > buffer.length) break;
      payloadLen = buffer.readUInt16BE(offset + 2);
      headerLen = 4;
    } else if (payloadLen === 127) {
      if (offset + 10 > buffer.length) break;
      payloadLen = Number(buffer.readBigUInt64BE(offset + 2));
      headerLen = 10;
    }

    const maskLen = isMasked ? 4 : 0;
    const frameTotal = headerLen + maskLen + payloadLen;
    if (offset + frameTotal > buffer.length) break;

    if (opcode === 0x08) {
      messages.push({ opcode: 0x08, text: '' });
    } else if (opcode === 0x09) {
      messages.push({ opcode: 0x09, text: '' });
    } else if (opcode === 0x01) {
      const payloadStart = offset + headerLen + maskLen;
      const out = Buffer.alloc(payloadLen);
      if (isMasked) {
        const mask = buffer.subarray(offset + headerLen, offset + headerLen + 4);
        for (let i = 0; i < payloadLen; i++) {
          out[i] = buffer[payloadStart + i] ^ mask[i % 4];
        }
      } else {
        buffer.copy(out, 0, payloadStart, payloadStart + payloadLen);
      }
      messages.push({ opcode: 0x01, text: out.toString('utf8') });
    }
    offset += frameTotal;
  }

  return { messages, remaining: buffer.subarray(offset) };
}

function broadcastRealtime(messageObj, excludeSocket = null) {
  const text = JSON.stringify(messageObj);
  const frame = encodeWsFrame(text);
  for (const sock of wsClients) {
    if (sock !== excludeSocket && !sock.destroyed) {
      try {
        sock.write(frame);
      } catch (_) {
        wsClients.delete(sock);
      }
    }
  }
  const sseChunk = `data: ${text}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(sseChunk);
    } catch (_) {
      sseClients.delete(res);
    }
  }
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 15 * 1024 * 1024) {
        reject(new Error('Payload muito grande'));
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(urlObj.pathname);

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    res.end();
    return;
  }

  // API: Health
  if (pathname === '/api/health') {
    return sendJson(res, 200, {
      ok: true,
      app: 'Sistema JIP 2027',
      mode: 'node-ws',
      wsClients: wsClients.size,
      sseClients: sseClients.size,
      version: cloudState.version,
      updatedAt: cloudState.updatedAt
    });
  }

  // API: Fetch current cloud state
  if (pathname === '/api/state' && req.method === 'GET') {
    return sendJson(res, 200, cloudState);
  }

  // API: Push full snapshot or live match state
  if (pathname === '/api/sync' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      cloudState.version = (cloudState.version || 0) + 1;
      cloudState.updatedAt = new Date().toISOString();
      if (body.snapshot) cloudState.snapshot = body.snapshot;
      if (body.liveState !== undefined) cloudState.liveState = body.liveState;
      saveState();

      broadcastRealtime({
        type: body.type || 'SYNC_UPDATE',
        payload: body.payload || null,
        liveState: cloudState.liveState,
        version: cloudState.version,
        timestamp: Date.now()
      });

      return sendJson(res, 200, { ok: true, version: cloudState.version, updatedAt: cloudState.updatedAt });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err.message });
    }
  }

  // API: SSE Stream fallback
  if (pathname === '/api/stream' && req.method === 'GET') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*'
    });
    res.write(`data: ${JSON.stringify({ type: 'CONNECTED', liveState: cloudState.liveState, version: cloudState.version })}\n\n`);
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
    return;
  }

  // Static File Serving
  let relPath = pathname === '/' ? '/index.html' : pathname;
  const fullPath = path.normalize(path.join(ROOT, relPath));
  if (!fullPath.startsWith(ROOT)) {
    res.writeHead(403);
    res.end('Acesso negado');
    return;
  }

  fs.stat(fullPath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Arquivo não encontrado: ' + relPath);
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300'
    });
    fs.createReadStream(fullPath).pipe(res);
  });
});

// WebSocket Upgrade Handler
server.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }
  const acceptKey = crypto
    .createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
    .digest('base64');

  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${acceptKey}\r\n\r\n`
  );

  wsClients.add(socket);

  // Send current live state immediately on connect
  try {
    socket.write(encodeWsFrame(JSON.stringify({
      type: 'CONNECTED',
      liveState: cloudState.liveState,
      version: cloudState.version,
      timestamp: Date.now()
    })));
  } catch (_) {}

  let buffer = Buffer.alloc(0);
  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    const { messages, remaining } = decodeWsFrames(buffer);
    buffer = remaining;
    for (const msg of messages) {
      if (msg.opcode === 0x08) {
        socket.end();
        wsClients.delete(socket);
        return;
      }
      if (msg.opcode === 0x09) {
        // Pong
        socket.write(Buffer.from([0x8a, 0x00]));
        continue;
      }
      if (msg.opcode === 0x01 && msg.text) {
        try {
          const parsed = JSON.parse(msg.text);
          if (parsed.type === 'LIVE_STATE' || parsed.type === 'LIVE_EVENT') {
            if (parsed.liveState) cloudState.liveState = parsed.liveState;
            cloudState.version = (cloudState.version || 0) + 1;
            cloudState.updatedAt = new Date().toISOString();
            saveState();
          }
          broadcastRealtime(parsed, socket);
        } catch (_) {}
      }
    }
  });

  socket.on('close', () => wsClients.delete(socket));
  socket.on('error', () => wsClients.delete(socket));
});

function getLocalIPs() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) ips.push(net.address);
    }
  }
  return ips;
}

server.listen(PORT, '0.0.0.0', () => {
  const ips = getLocalIPs();
  console.log('==============================================================');
  console.log('  SISTEMA JIP 2027 — COLÉGIO POLIEDRO (HTTP + WEBSOCKET)');
  console.log('==============================================================');
  console.log(`  Local:   http://localhost:${PORT}/index.html`);
  console.log(`  Telão:   http://localhost:${PORT}/telao.html`);
  console.log(`  Árbitro: http://localhost:${PORT}/painel.html`);
  if (ips.length) {
    console.log('  Rede Wi-Fi (tablets/celulares das quadras):');
    ips.forEach((ip) => console.log(`    -> http://${ip}:${PORT}/index.html`));
  }
  console.log('==============================================================');
});
