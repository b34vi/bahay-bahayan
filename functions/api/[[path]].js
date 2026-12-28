// MP2 online saves. A player is a secret 128-bit code (shown once in Settings, kept in the browser); the server keeps
// only its SHA-256. Each save also gets a public 6-letter visit code so friends can look around (read-only).
// Routes: POST player · GET saves · GET/PUT/DELETE save/:id · GET visit/:code. Save data arrives gzipped + base64.
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const MAX = 3_000_000;                                   // ~3 MB of base64 per save (a big save is ~60 KB gzipped)
async function hash(code) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('brgy:' + code));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
function rand(n, abc) { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map(x => abc[x % abc.length]).join(''); }
const CODE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';             // no 0/O/1/I
async function who(req, env) {
  const code = (req.headers.get('x-player') || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 20) return null;
  const id = await hash(code);
  const r = await env.DB.prepare('SELECT id FROM players WHERE id = ?').bind(id).first();
  return r ? id : null;
}
export async function onRequest({ request, env, params }) {
  const p = [].concat(params.path || []), m = request.method;
  try {
    if (p[0] === 'player' && m === 'POST') {
      const code = rand(26, CODE), id = await hash(code);
      await env.DB.prepare('INSERT INTO players (id, created) VALUES (?, ?)').bind(id, Date.now()).run();
      return J({ code: code.match(/.{1,4}/g).join('-') });
    }
    if (p[0] === 'visit' && m === 'GET' && p[1]) {
      const r = await env.DB.prepare('SELECT name, mode, map, day, pop, ts, data FROM saves WHERE visit = ?').bind(p[1].toUpperCase()).first();
      return r ? J(r) : J({ error: 'No barangay with that code.' }, 404);
    }
    const me = await who(request, env);
    if (!me) return J({ error: 'Unknown player code.' }, 401);
    if (p[0] === 'player' && m === 'GET') return J({ ok: true });
    if (p[0] === 'saves' && m === 'GET') {
      const r = await env.DB.prepare('SELECT id, name, mode, map, day, pop, ts, visit FROM saves WHERE player = ? ORDER BY ts DESC').bind(me).all();
      return J(r.results || []);
    }
    if (p[0] === 'save' && p[1]) {
      const id = p[1].slice(0, 40);
      if (m === 'GET') {
        const r = await env.DB.prepare('SELECT data FROM saves WHERE player = ? AND id = ?').bind(me, id).first();
        return r ? J(r) : J({ error: 'Not found.' }, 404);
      }
      if (m === 'DELETE') { await env.DB.prepare('DELETE FROM saves WHERE player = ? AND id = ?').bind(me, id).run(); return J({ ok: true }); }
      if (m === 'PUT') {
        const b = await request.json(), mt = b.meta || {};
        if (typeof b.data !== 'string' || b.data.length > MAX) return J({ error: 'Save too big.' }, 413);
        const old = await env.DB.prepare('SELECT visit FROM saves WHERE player = ? AND id = ?').bind(me, id).first();
        const visit = old && old.visit || rand(6, CODE);
        await env.DB.prepare('INSERT INTO saves (id, player, name, mode, map, day, pop, ts, visit, data) VALUES (?,?,?,?,?,?,?,?,?,?) ' +
          'ON CONFLICT(player, id) DO UPDATE SET name=excluded.name, mode=excluded.mode, map=excluded.map, day=excluded.day, pop=excluded.pop, ts=excluded.ts, data=excluded.data')
          .bind(id, me, String(mt.name || 'Barangay').slice(0, 40), String(mt.mode || 'sandbox').slice(0, 20), String(mt.map || '').slice(0, 40),
            mt.day | 0, mt.pop | 0, Date.now(), visit, b.data).run();
        return J({ ok: true, visit });
      }
    }
    return J({ error: 'Not found.' }, 404);
  } catch (e) { return J({ error: 'Server error.' }, 500); }
}
