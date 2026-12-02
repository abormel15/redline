// A small stand-in for the Supabase endpoints Redline's account layer uses (auth OTP/verify/refresh/user/logout, PostgREST on
// the kv table, Storage objects). In-memory; shared by every browser context that talks to it, so two contexts are two devices.
// Test hooks: GET /__state (dump), POST /__expire (invalidate every access token), POST /__reset.
const http = require('http');
const PORT = +process.env.FAKESB_PORT || 8790;
let seq = 0; const users = new Map(), tokens = new Map(), refreshes = new Map(), kv = new Map(), objects = new Map(), log = [];
const pws = new Map(), pendingLinks = [];
let pauseMode = 'off';
const uidFor = email => { if (!users.has(email)) users.set(email, { id: 'u' + (++seq).toString().padStart(3, '0') + '-0000-4000-8000-000000000000', email }); return users.get(email); };
const session = u => { const at = 'at' + (++seq), rt = 'rt' + (++seq); tokens.set(at, u.id); refreshes.set(rt, u); return { access_token: at, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: rt, user: u }; };
const body = req => new Promise(res => { const ch = []; req.on('data', c => ch.push(c)); req.on('end', () => res(Buffer.concat(ch))); });
const send = (res, code, obj, type) => { res.writeHead(code, { 'Content-Type': type || 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS', 'Access-Control-Expose-Headers': '*' }); res.end(obj == null ? '' : Buffer.isBuffer(obj) ? obj : typeof obj === 'string' ? obj : JSON.stringify(obj)); };
const auth = req => { const m = /^Bearer (.+)$/.exec(req.headers.authorization || ''); return m && tokens.get(m[1]) || null; };
const like = (pat, s) => new RegExp('^' + pat.split('*').map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$').test(s);
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'), p = u.pathname; log.push(req.method + ' ' + p + u.search);
  // test hook: what a paused Supabase project looks like. on = HTTP 540 that the page can read; nocors = 540 the browser will not let the page read;
  // junk401 = a gateway page with status 401 (not the sign-in service speaking); dead = no answer at all; off = normal.
  if (p === '/__pause') { pauseMode = u.searchParams.get('mode') || 'off'; return send(res, 200, { mode: pauseMode }); }
  if (pauseMode === 'dead' && !p.startsWith('/__')) { req.socket.destroy(); return; }
  if (pauseMode === 'nocors' && !p.startsWith('/__')) { res.writeHead(540, { 'Content-Type': 'text/plain' }); return res.end('project paused'); }
  if (req.method === 'OPTIONS') return send(res, 204, null);
  if (pauseMode === 'on' && !p.startsWith('/__')) return send(res, 540, { message: 'Project paused', code: 540 });
  if (pauseMode === 'junk401' && !p.startsWith('/__')) return send(res, 401, '<html><body>gateway</body></html>', 'text/html');
  if (p === '/__state') return send(res, 200, { users: [...users.values()], kv: [...kv.entries()].map(([k, v]) => ({ key: k, ...v })), objects: [...objects.keys()], log: log.slice(-200), tokens: tokens.size });
  if (p === '/__links') { const out = pendingLinks.splice(0); for (const l of out) { const us = users.get(l.email); if (us && l.type === 'signup') us.confirmed = true; } return send(res, 200, out); }
  if (p === '/__expire') { tokens.clear(); return send(res, 200, { ok: true }); }
  if (p === '/__reset') { pauseMode = 'off'; pws.clear(); pendingLinks.length = 0; users.clear(); tokens.clear(); refreshes.clear(); kv.clear(); objects.clear(); log.length = 0; return send(res, 200, { ok: true }); }
  if (!req.headers.apikey) return send(res, 401, { message: 'No API key found in request' });
  const raw = await body(req); const json = () => { try { return JSON.parse(raw.toString('utf8') || '{}'); } catch (e) { return {}; } };
  // ----- auth
  if (p === '/auth/v1/otp') { const j = json(); if (!/@/.test(j.email || '')) return send(res, 400, { msg: 'Unable to validate email address: invalid format' }); if (j.email === 'limited@x.test') return send(res, 429, { msg: 'email rate limit exceeded' }); uidFor(j.email); return send(res, 200, {}); }
  if (p === '/auth/v1/signup') { const j = json(); if (!/@/.test(j.email || '') || !(j.password || '').length) return send(res, 422, { msg: 'Signup requires a valid password' }); if (users.has(j.email)) return send(res, 200, { id: 'fake', email: j.email, identities: [] }); const u = uidFor(j.email); pws.set(u.id, j.password); u.confirmed = false; const sess = session(u); pendingLinks.push({ email: j.email, type: 'signup', access_token: sess.access_token, refresh_token: sess.refresh_token, redirect_to: u.searchParams && u.searchParams.get('redirect_to') }); return send(res, 200, { id: u.id, email: u.email, identities: [{ id: u.id }], confirmation_sent_at: new Date().toISOString() }); }
  if (p === '/auth/v1/recover') { const j = json(); if (j.email === 'limited@x.test') return send(res, 429, { msg: 'email rate limit exceeded' }); const us = uidFor(j.email); const sess = session(us); pendingLinks.push({ email: j.email, type: 'recovery', access_token: sess.access_token, refresh_token: sess.refresh_token }); return send(res, 200, {}); }
  if (p === '/auth/v1/user' && req.method === 'PUT') { const id = auth(req); if (!id) return send(res, 401, { msg: 'invalid JWT' }); const j = json(); if (j.password != null) { if (j.password.length < 6) return send(res, 422, { msg: 'Password should be at least 6 characters.' }); pws.set(id, j.password); } return send(res, 200, [...users.values()].find(x => x.id === id)); }
  if (p === '/auth/v1/verify') { const j = json(); if (j.type !== 'email' || j.token !== '123456') return send(res, 403, { msg: 'Token has expired or is invalid' }); return send(res, 200, session(uidFor(j.email))); }
  if (p === '/auth/v1/token') { const j = json(); if (u.searchParams.get('grant_type') === 'refresh_token') { const us = refreshes.get(j.refresh_token); if (!us) return send(res, 400, { msg: 'Invalid Refresh Token' }); refreshes.delete(j.refresh_token); return send(res, 200, session(us)); } if (u.searchParams.get('grant_type') === 'password') { const us = users.get(j.email); if (!us || (pws.get(us.id) || 'pw') !== j.password) return send(res, 400, { msg: 'Invalid login credentials' }); if (us.confirmed === false) return send(res, 400, { msg: 'Email not confirmed' }); return send(res, 200, session(us)); } return send(res, 400, { msg: 'bad grant' }); }
  if (p === '/auth/v1/user') { const id = auth(req); if (!id) return send(res, 401, { msg: 'invalid JWT' }); return send(res, 200, [...users.values()].find(x => x.id === id)); }
  if (p === '/auth/v1/logout') return send(res, 204, null);
  const uid = auth(req); if (!uid) return send(res, 401, { message: 'JWT expired' });
  // ----- PostgREST kv
  if (p === '/rest/v1/kv') { const eq = u.searchParams.get('path'); const rows = [...kv.values()].filter(r => r.user_id === uid);
    const match = r => !eq ? true : eq.startsWith('eq.') ? r.path === eq.slice(3) : eq.startsWith('like.') ? like(eq.slice(5), r.path) : false;
    if (req.method === 'GET') return send(res, 200, rows.filter(match).map(r => ({ path: r.path, data: r.data })));
    if (req.method === 'POST') { const j = json(); if (j.user_id !== uid) return send(res, 403, { message: 'new row violates row-level security policy' }); kv.set(uid + '|' + j.path, { user_id: uid, path: j.path, data: j.data, updated_at: j.updated_at }); return send(res, 201, null); }
    if (req.method === 'DELETE') { for (const r of rows.filter(match)) kv.delete(uid + '|' + r.path); return send(res, 204, null); } }
  // ----- storage
  const so = /^\/storage\/v1\/object\/(sign\/|list\/)?(.+)$/.exec(p);
  if (so) { const kind = so[1] || '', rest = so[2];
    if (kind === 'list/') { const j = json(); const pre = j.prefix || ''; const all = [...objects.entries()].filter(([k]) => k.startsWith(rest + '/' + pre)).map(([k, v]) => ({ name: k.slice(rest.length + 1 + pre.length), id: k, metadata: { size: v.body.length, mimetype: v.type } })); return send(res, 200, all.slice(j.offset || 0, (j.offset || 0) + (j.limit || 100))); }
    if (kind === 'sign/') { if (!objects.has(rest)) return send(res, 404, { message: 'Object not found' }); return send(res, 200, { signedURL: '/object/sign/' + rest + '?token=t' }); }
    if (req.method === 'POST' || req.method === 'PUT') { if (!rest.startsWith('rd-assets/' + uid + '/')) return send(res, 403, { message: 'new row violates row-level security policy' }); if (raw.length > 52428800) return send(res, 413, { message: 'The object exceeded the maximum allowed size' }); objects.set(rest, { body: raw, type: req.headers['content-type'] || 'application/octet-stream' }); return send(res, 200, { Key: rest }); }
    if (req.method === 'GET') { const o = objects.get(rest); if (!o || !rest.startsWith('rd-assets/' + uid + '/')) return send(res, 404, { message: 'Object not found' }); return send(res, 200, o.body, o.type); }
    if (req.method === 'DELETE') { const j = json(); for (const x of j.prefixes || []) objects.delete(rest + '/' + x); return send(res, 200, []); } }
  send(res, 404, { message: 'no route ' + p });
}).listen(PORT, () => console.log('fakesb on', PORT));
