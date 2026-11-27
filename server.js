const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const DATA = process.env.DATA_FILE || path.join(__dirname, 'data.json');
const MAX_MSGS = 500;

let rooms = {};
try { rooms = JSON.parse(fs.readFileSync(DATA, 'utf8')); } catch {}
let saveTimer = null;
const save = () => {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => fs.writeFile(DATA, JSON.stringify(rooms), () => {}), 500);
};

const hashPw = (pw, salt) => crypto.scryptSync(pw, salt, 32);
const checkPw = (pw, r) =>
  crypto.timingSafeEqual(hashPw(pw, r.salt), Buffer.from(r.hash, 'hex'));

const server = http.createServer((req, res) => {
  if (req.url === '/' || req.url.startsWith('/?')) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    fs.createReadStream(path.join(__dirname, 'public', 'index.html')).pipe(res);
  } else { res.writeHead(404); res.end('Not found'); }
});

const wss = new WebSocketServer({ server, maxPayload: 16 * 1024 });
const send = (ws, o) => ws.readyState === 1 && ws.send(JSON.stringify(o));
const roomList = () => Object.entries(rooms).map(([id, r]) => ({ id, name: r.name }));
const broadcastRooms = () => wss.clients.forEach(c => send(c, { t: 'rooms', rooms: roomList() }));
const clean = (s, n) => String(s || '').trim().slice(0, n);

wss.on('connection', ws => {
  ws.joined = new Map();   // roomId -> nickname
  ws.fails = 0;
  ws.cid = '';
  send(ws, { t: 'rooms', rooms: roomList() });

  ws.on('message', async raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    const reply = (o) => send(ws, { rid: m.rid, ...o });

    if (m.t === 'hello') { ws.cid = clean(m.cid, 40); return; }

    if (m.t === 'create') {
      const name = clean(m.name, 30), nick = clean(m.nick, 20), pw = String(m.pw || '');
      if (!name || !nick) return reply({ t: 'err', msg: '請填寫聊天室名稱與暱稱' });
      if (pw.length < 4 || pw.length > 64) return reply({ t: 'err', msg: '密碼需為 4 到 64 個字元' });
      const id = crypto.randomBytes(6).toString('hex');
      const salt = crypto.randomBytes(16).toString('hex');
      rooms[id] = { name, salt, hash: hashPw(pw, salt).toString('hex'), msgs: [] };
      ws.joined.set(id, nick);
      save(); broadcastRooms();
      return reply({ t: 'ok', id, name, msgs: [] });
    }

    if (m.t === 'join') {
      const r = rooms[m.id], nick = clean(m.nick, 20);
      if (!r || !nick) return reply({ t: 'err', msg: '聊天室不存在或暱稱為空' });
      if (ws.fails >= 5) return reply({ t: 'err', msg: '嘗試次數過多，請稍後重新整理再試' });
      if (!checkPw(String(m.pw || ''), r)) {
        ws.fails++;
        await new Promise(s => setTimeout(s, 800));   // slow down guessing
        return reply({ t: 'err', msg: '密碼錯誤' });
      }
      ws.joined.set(m.id, nick);
      return reply({ t: 'ok', id: m.id, name: r.name, msgs: r.msgs });
    }

    if (m.t === 'leave') { ws.joined.delete(m.id); return; }

    if (m.t === 'msg') {
      const r = rooms[m.id], nick = ws.joined.get(m.id);
      const text = clean(m.text, 2000);
      if (!r || !nick || !text) return;
      const msg = { n: nick, t: text, ts: Date.now(), cid: ws.cid };
      r.msgs.push(msg);
      if (r.msgs.length > MAX_MSGS) r.msgs.shift();
      save();
      wss.clients.forEach(c => c.joined.has(m.id) && send(c, { t: 'msg', id: m.id, m: msg }));
    }
  });
});

server.listen(PORT, () => console.log('Chat server running on http://localhost:' + PORT));
