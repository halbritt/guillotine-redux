import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  createGame,
  viewFor,
  playAction,
  endActionPhase,
  doCollect,
  resolveChoice,
} from '../shared/engine.js';
import { botStep } from '../shared/ai.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');
const SHARED_DIR = path.resolve(__dirname, '..', 'shared');

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const BOT_NAMES = [
  'Citoyen Bot',
  'Madame Defarge-Bot',
  'Sans-Culotte-Bot',
  'Robespierre-Bot',
];
const MAX_HUMANS = 5;
const MAX_BODY_BYTES = 64 * 1024;
const BOT_DELAY_MS = 800;
const BOT_CHAIN_CAP = 200;
const HEARTBEAT_MS = 15_000;

const CONTENT_TYPES = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function sendText(res, status, text, contentType = 'text/plain; charset=utf-8') {
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'Content-Type': contentType,
    'Content-Length': Buffer.byteLength(text),
  });
  res.end(text);
}

function sanitizeName(raw) {
  if (typeof raw !== 'string') return null;
  // Strip control characters, then trim.
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (cleaned.length < 1 || cleaned.length > 24) return null;
  return cleaned;
}

function generateRoomCode(rooms) {
  for (;;) {
    let code = '';
    for (let i = 0; i < 4; i += 1) {
      code += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
    }
    if (!rooms.has(code)) return code;
  }
}

async function readJsonBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_BODY_BYTES) {
      const err = new Error('Request body too large');
      err.status = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  if (total === 0) return {};
  const text = Buffer.concat(chunks).toString('utf8');
  try {
    const parsed = JSON.parse(text);
    if (parsed === null || typeof parsed !== 'object') return {};
    return parsed;
  } catch {
    const err = new Error('Malformed JSON');
    err.status = 400;
    throw err;
  }
}

// Parse a JSON body, responding and returning null on failure.
async function parseBodyOrReply(req, res) {
  try {
    return await readJsonBody(req);
  } catch (err) {
    sendJson(res, err.status || 400, { error: err.message || 'Bad request' });
    return null;
  }
}

// Inject a repeatable deal for local integration tests only. Room clients
// never supply a seed or learn the order of either deck.
export function createServer({
  gameSeed = () => crypto.randomBytes(4).readUInt32BE(0),
  botDelayMs = BOT_DELAY_MS,
} = {}) {
  const rooms = new Map();
  // Reap abandoned rooms so state cannot grow without bound: lobbies and
  // finished games after 2h idle, anything after 12h.
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms) {
      const idle = now - (room.touchedAt || room.createdAt || now);
      const finished = room.state?.phase === 'gameover';
      if (idle > 12 * 3600e3 || (idle > 2 * 3600e3 && (!room.started || finished))) {
        for (const c of room.clients || []) { try { c.res.end(); } catch { /* already gone */ } }
        clearTimeout(room.botTimer);
        rooms.delete(code);
      }
    }
  }, 10 * 60e3);
  sweep.unref?.();

  function snapshotFor(room, member) {
    if (!room.started || !room.state) {
      return {
        started: false,
        members: room.members.map((m) => ({
          name: m.name,
          isHost: m.token === room.hostToken,
        })),
        you: member.playerIdx,
      };
    }
    return { started: true, view: viewFor(room.state, member.playerIdx) };
  }

  function writeSseState(client, room) {
    const data = JSON.stringify(snapshotFor(room, client.member));
    client.res.write(`event: state\ndata: ${data}\n\n`);
  }

  function removeClient(room, client) {
    if (client.heartbeat) {
      clearInterval(client.heartbeat);
      client.heartbeat = null;
    }
    room.clients.delete(client);
  }

  function broadcast(room) {
    room.touchedAt = Date.now();
    for (const client of [...room.clients]) {
      try {
        writeSseState(client, room);
      } catch (err) {
        console.error(`[guillotine] broadcast to ${room.code} failed:`, err);
        removeClient(room, client);
        try { client.res.end(); } catch { /* already closed */ }
      }
    }
  }

  function decisionPlayer(state) {
    if (!state || state.phase === 'gameover') return null;
    if (state.pendingChoice
        && typeof state.pendingChoice.player === 'number') {
      return state.pendingChoice.player;
    }
    if (state.phase === 'action' || state.phase === 'collect') {
      return typeof state.current === 'number' ? state.current : null;
    }
    return null;
  }

  function scheduleBots(room, chain = 0) {
    if (!room.started || !room.state) return;
    if (room.botTimer) return; // one bot timer per room, never two
    if (room.state.phase === 'gameover') return;
    if (chain >= BOT_CHAIN_CAP) {
      console.error(`[guillotine] bot chain cap reached in room ${room.code}`);
      return;
    }
    const idx = decisionPlayer(room.state);
    if (idx === null) return;
    const player = room.state.players?.[idx];
    if (!player || player.type !== 'bot') return;

    room.botTimer = setTimeout(() => {
      room.botTimer = null;
      if (!room.state || room.state.phase === 'gameover') return;
      const currentIdx = decisionPlayer(room.state);
      if (currentIdx === null) return;
      const currentPlayer = room.state.players?.[currentIdx];
      if (!currentPlayer || currentPlayer.type !== 'bot') return;
      let acted = false;
      try {
        acted = botStep(room.state, currentIdx);
      } catch (err) {
        // Log and stop this chain rather than retrying in a tight loop.
        console.error(`[guillotine] bot step failed in room ${room.code}:`, err);
        return;
      }
      broadcast(room);
      if (acted) scheduleBots(room, chain + 1);
    }, botDelayMs);
    if (typeof room.botTimer.unref === 'function') room.botTimer.unref();
  }

  function findMember(room, token) {
    if (typeof token !== 'string' || !token) return null;
    return room.members.find((m) => m.token === token) || null;
  }

  // ---- Room handlers -----------------------------------------------------

  async function handleCreateRoom(req, res) {
    const body = await parseBodyOrReply(req, res);
    if (body === null) return;
    const name = sanitizeName(body.name);
    if (name === null) {
      sendJson(res, 400, { error: 'Name must be 1-24 characters' });
      return;
    }
    const code = generateRoomCode(rooms);
    const token = crypto.randomUUID();
    const room = {
      code,
      state: null,
      members: [{ token, name, playerIdx: 0 }],
      hostToken: token,
      started: false,
      clients: new Set(),
      botTimer: null,
      createdAt: Date.now(),
      touchedAt: Date.now(),
    };
    rooms.set(code, room);
    sendJson(res, 201, { code, token, playerIdx: 0, isHost: true });
  }

  async function handleJoinRoom(req, res, room) {
    const body = await parseBodyOrReply(req, res);
    if (body === null) return;
    const name = sanitizeName(body.name);
    if (name === null) {
      sendJson(res, 400, { error: 'Name must be 1-24 characters' });
      return;
    }
    if (room.started) {
      sendJson(res, 409, { error: 'Game already started' });
      return;
    }
    if (room.members.length >= MAX_HUMANS) {
      sendJson(res, 409, { error: 'Room is full' });
      return;
    }
    const token = crypto.randomUUID();
    const playerIdx = room.members.length;
    room.members.push({ token, name, playerIdx });
    broadcast(room);
    sendJson(res, 200, { code: room.code, token, playerIdx, isHost: false });
  }

  function handleGetRoom(req, res, room, url) {
    const member = findMember(room, url.searchParams.get('token'));
    if (!member) {
      sendJson(res, 403, { error: 'Invalid token' });
      return;
    }
    sendJson(res, 200, snapshotFor(room, member));
  }

  async function handleStartRoom(req, res, room) {
    const body = await parseBodyOrReply(req, res);
    if (body === null) return;
    const member = findMember(room, body.token);
    if (!member) {
      sendJson(res, 403, { error: 'Invalid token' });
      return;
    }
    if (body.token !== room.hostToken) {
      sendJson(res, 403, { error: 'Only the host can start the game' });
      return;
    }
    if (room.started) {
      sendJson(res, 409, { error: 'Game already started' });
      return;
    }
    const bots = body.bots === undefined ? 0 : body.bots;
    if (!Number.isInteger(bots) || bots < 0 || bots > 4) {
      sendJson(res, 400, { error: 'bots must be an integer between 0 and 4' });
      return;
    }
    const total = room.members.length + bots;
    if (total < 2 || total > 5) {
      sendJson(res, 400, {
        error: `Total players must be between 2 and 5 (got ${total})`,
      });
      return;
    }
    const players = room.members.map((m) => ({
      id: `seat-${m.playerIdx}`,
      name: m.name,
      type: 'human',
    }));
    for (let i = 0; i < bots; i += 1) {
      players.push({ id: `bot-${i}`, name: BOT_NAMES[i], type: 'bot' });
    }
    let state;
    try {
      state = createGame({ players, seed: gameSeed() });
    } catch (err) {
      sendJson(res, 400, { error: err.message || 'Could not start game' });
      return;
    }
    room.state = state;
    room.started = true;
    broadcast(room);
    scheduleBots(room);
    sendJson(res, 200, { ok: true, version: state.version });
  }

  function handleEvents(req, res, room, url) {
    const token = url.searchParams.get('token');
    const member = findMember(room, token);
    if (!member) {
      sendJson(res, 403, { error: 'Invalid token' });
      return;
    }
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    if (typeof res.flushHeaders === 'function') res.flushHeaders();

    const client = { res, token, member, heartbeat: null };
    room.clients.add(client);
    try {
      writeSseState(client, room);
    } catch (err) {
      console.error(`[guillotine] initial SSE write failed (${room.code}):`, err);
      removeClient(room, client);
      try { res.end(); } catch { /* already closed */ }
      return;
    }
    client.heartbeat = setInterval(() => {
      try {
        res.write(': heartbeat\n\n');
      } catch {
        removeClient(room, client);
      }
    }, HEARTBEAT_MS);
    if (typeof client.heartbeat.unref === 'function') client.heartbeat.unref();

    const cleanup = () => removeClient(room, client);
    req.on('close', cleanup);
    res.on('close', cleanup);
    res.on('error', cleanup);
  }

  async function handleMove(req, res, room) {
    const body = await parseBodyOrReply(req, res);
    if (body === null) return;
    const member = findMember(room, body.token);
    if (!member) {
      sendJson(res, 403, { error: 'Invalid token' });
      return;
    }
    if (!room.started || !room.state) {
      sendJson(res, 400, { error: 'Game not started' });
      return;
    }
    const move = body.move;
    if (!move || typeof move !== 'object' || typeof move.type !== 'string') {
      sendJson(res, 400, { error: 'Missing move' });
      return;
    }
    const idx = member.playerIdx;
    const state = room.state;
    if (move.version !== undefined && move.version !== state.version) {
      sendJson(res, 409, { error: 'The table changed. Review the latest turn before confirming.' });
      return;
    }
    try {
      switch (move.type) {
        case 'play':
          playAction(state, idx, move.cardUid, move.payload || {});
          break;
        case 'pass':
          endActionPhase(state, idx);
          break;
        case 'collect':
          doCollect(state, idx);
          break;
        case 'choice':
          resolveChoice(state, idx, move.payload || {});
          break;
        default:
          sendJson(res, 400, { error: `Unknown move type: ${move.type}` });
          return;
      }
    } catch (err) {
      sendJson(res, 400, { error: err.message || 'Illegal move' });
      return;
    }
    broadcast(room);
    scheduleBots(room);
    sendJson(res, 200, { ok: true, version: state.version });
  }

  // Host rescue for a vanished seat: hand it to a bot so the game can finish.
  async function handleReplaceWithBot(req, res, room) {
    const body = await parseBodyOrReply(req, res);
    if (body === null) return;
    if (body.token !== room.hostToken) { sendJson(res, 403, { error: 'Only the host can replace a seat' }); return; }
    if (!room.started || !room.state) { sendJson(res, 400, { error: 'Game not started' }); return; }
    const idx = body.playerIdx;
    const p = room.state.players[idx];
    if (!Number.isInteger(idx) || idx <= 0 || p?.type !== 'human' || room.state.phase === 'gameover') {
      sendJson(res, 400, { error: 'Choose a human guest in a running game.' });
      return;
    }
    // Once the seat becomes a bot, no refreshed tab or queued move from
    // the former player can read or act on the bot's hand.
    room.members = room.members.filter(m => m.playerIdx !== idx);
    for (const client of room.clients) {
      if (client.member.playerIdx !== idx) continue;
      removeClient(room, client);
      client.res.end('event: replaced\ndata: {}\n\n');
    }
    p.type = 'bot';
    room.state.version += 1;
    broadcast(room);
    scheduleBots(room);
    sendJson(res, 200, { ok: true });
  }

  // ---- Routing -----------------------------------------------------------

  function methodNotAllowed(res, allow) {
    res.setHeader('Allow', allow);
    sendJson(res, 405, { error: 'Method not allowed' });
  }

  async function handleApi(req, res, url) {
    const parts = url.pathname.split('/').filter((p) => p !== '');
    // parts[0] === 'api'
    if (parts[1] !== 'rooms' || parts.length < 2 || parts.length > 4) {
      sendJson(res, 404, { error: 'Not found' });
      return;
    }
    if (parts.length === 2) {
      if (req.method !== 'POST') { methodNotAllowed(res, 'POST'); return; }
      await handleCreateRoom(req, res);
      return;
    }
    let code;
    try {
      code = decodeURIComponent(parts[2]).toUpperCase();
    } catch {
      sendJson(res, 400, { error: 'Bad room code' });
      return;
    }
    const action = parts[3]; // undefined | join | start | events | move
    const known = action === undefined
      || ['join', 'start', 'events', 'move', 'replace'].includes(action);
    if (!known) {
      sendJson(res, 404, { error: 'Not found' });
      return;
    }
    const allowed = {
      room: 'GET', join: 'POST', start: 'POST', events: 'GET', move: 'POST', replace: 'POST',
    }[action || 'room'];
    if (req.method !== allowed) { methodNotAllowed(res, allowed); return; }

    const room = rooms.get(code);
    if (!room) {
      sendJson(res, 404, { error: 'Room not found' });
      return;
    }
    if (action === undefined) handleGetRoom(req, res, room, url);
    else if (action === 'join') await handleJoinRoom(req, res, room);
    else if (action === 'start') await handleStartRoom(req, res, room);
    else if (action === 'events') handleEvents(req, res, room, url);
    else if (action === 'move') await handleMove(req, res, room);
    else if (action === 'replace') await handleReplaceWithBot(req, res, room);
  }

  // ---- Static files ------------------------------------------------------

  async function serveStatic(req, res, url) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.setHeader('Allow', 'GET, HEAD');
      sendText(res, 405, 'Method not allowed');
      return;
    }
    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      sendText(res, 400, 'Bad request');
      return;
    }
    let baseDir = PUBLIC_DIR;
    let rel;
    if (pathname === '/shared' || pathname.startsWith('/shared/')) {
      baseDir = SHARED_DIR;
      rel = pathname.slice('/shared'.length).replace(/^\/+/, '');
    } else if (pathname === '/' || pathname === '') {
      rel = 'index.html';
    } else {
      rel = pathname.replace(/^\/+/, '');
    }
    if (!rel) {
      sendText(res, 404, 'Not found');
      return;
    }
    const ext = path.extname(rel).toLowerCase();
    const contentType = CONTENT_TYPES[ext];
    if (!contentType) {
      sendText(res, 404, 'Not found');
      return;
    }
    const resolved = path.resolve(baseDir, rel);
    if (resolved !== baseDir && !resolved.startsWith(baseDir + path.sep)) {
      sendText(res, 404, 'Not found');
      return;
    }
    let stat;
    try {
      stat = await fs.promises.stat(resolved);
    } catch {
      sendText(res, 404, 'Not found');
      return;
    }
    if (!stat.isFile()) {
      sendText(res, 404, 'Not found');
      return;
    }
    const headers = {
      ...SECURITY_HEADERS,
      'Content-Type': contentType,
      'Content-Length': stat.size,
    };
    if (['.html', '.css', '.js'].includes(ext)) headers['Cache-Control'] = 'private, no-store';
    else if (['.webp', '.svg'].includes(ext)) headers['Cache-Control'] = 'no-cache';
    res.writeHead(200, headers);
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = fs.createReadStream(resolved);
    stream.on('error', (err) => {
      console.error('[guillotine] static read failed:', err);
      if (!res.headersSent) sendText(res, 500, 'Internal server error');
      else res.destroy(err);
    });
    stream.pipe(res);
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      if (url.pathname === '/healthz') {
        if (req.method !== 'GET') {
          res.setHeader('Allow', 'GET');
          sendText(res, 405, 'Method not allowed');
          return;
        }
        sendText(res, 200, 'ok');
        return;
      }
      if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
        await handleApi(req, res, url);
        return;
      }
      await serveStatic(req, res, url);
    } catch (err) {
      console.error('[guillotine] request failed:', err);
      if (!res.headersSent) {
        const isApi = (req.url || '').startsWith('/api');
        if (isApi) sendJson(res, 500, { error: 'Internal server error' });
        else sendText(res, 500, 'Internal server error');
      } else if (!res.writableEnded) {
        res.end();
      }
    }
  });

  server.on('close', () => {
    clearInterval(sweep);
    for (const room of rooms.values()) clearTimeout(room.botTimer);
    rooms.clear();
  });
  return server;
}

const isMain = process.argv[1]
  && import.meta.url === pathToFileURL(fs.realpathSync(path.resolve(process.argv[1]))).href;

if (isMain) {
  const port = Number.parseInt(process.env.PORT || '8884', 10);
  const host = process.env.HOST || '127.0.0.1';
  const server = createServer();
  server.listen(port, host, () => {
    const addr = server.address();
    const shownPort = addr && typeof addr === 'object' ? addr.port : port;
    console.log(`Guillotine server listening at http://${host}:${shownPort}/`);
  });
}




