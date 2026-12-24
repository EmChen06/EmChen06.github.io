// Idea board backend: a Cloudflare Worker with a D1 database.
//   GET  /ideas        what the board shows (6, so the page can skip the visitor's own)
//   POST /ideas        {text, name, visitor}         one per visitor every WAIT_HOURS
//   POST /react        {id, emoji, on, visitor}
//   GET  /admin        Emilee's private list; everything under /admin/ needs ADMIN_KEY
import ADMIN_PAGE from './admin.html';

const EMOJIS = 5;          // length of EMO in the page
const PER_ADDRESS = 5;     // ideas per network in one wait. Above 1 because a campus shares one address
const PER_DAY = 200;       // ideas from everyone together
const VOTERS = 8;          // different visitors on one network who can react to the same idea
const HOUR = 3600e3, DAY = 24 * HOUR;

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });
const clean = (s, max) => String(s ?? '').replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim().slice(0, max);
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');

async function hmac(key, text) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(text)));
}
// The address is never stored, only a keyed scramble of it. IPv6 homes get a whole /64, so only that part counts.
function network(req) {
  const ip = req.headers.get('cf-connecting-ip') || 'local';
  if (!ip.includes(':')) return ip;
  const [a, b = ''] = ip.split('::'), left = a.split(':').filter(Boolean), right = b.split(':').filter(Boolean);
  return [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right].slice(0, 4).join(':');
}
const visitorOf = b => (/^[\w-]{16,64}$/.test(b.visitor) ? b.visitor : null);

async function body(req) {
  const t = await req.text();
  if (t.length > 2000) return null;
  try { const b = JSON.parse(t); return b && typeof b === 'object' ? b : null; } catch { return null; }
}

// votes = how many different people reacted, so one person using all five emojis still counts once
const LIST = `SELECT i.id, i.text, i.name, i.status, i.created, COUNT(DISTINCT r.visitor) AS votes,
  ${Array.from({ length: EMOJIS }, (_, n) => `COUNT(CASE WHEN r.emoji = ${n} THEN 1 END) AS e${n}`).join(', ')}
  FROM ideas i LEFT JOIN reactions r ON r.idea = i.id`;
const shape = r => ({ id: r.id, text: r.text, name: r.name, votes: r.votes, counts: Array.from({ length: EMOJIS }, (_, n) => r['e' + n]) });

async function board(env) {
  const show = await env.DB.prepare("SELECT value FROM settings WHERE key = 'show'").first('value');
  const which = show === 'approved' ? "i.status = 'approved'" : "i.status != 'hidden'";
  const { results } = await env.DB.prepare(`${LIST} WHERE ${which} GROUP BY i.id ORDER BY votes DESC, i.created DESC LIMIT 6`).all();
  return json({ ideas: results.map(shape) });
}

async function addIdea(req, env) {
  const b = await body(req), visitor = b && visitorOf(b), text = b && clean(b.text, 91), name = b && clean(b.name, 24);
  if (!visitor || !text || text.length > 90) return json({ error: 'bad' }, 400);
  if (/https?:|www\.|\.(com|net|org|ru|xyz|io)\b/i.test(text + ' ' + name)) return json({ error: 'link' }, 400);
  const now = Date.now(), wait = Number(env.WAIT_HOURS) * HOUR, since = now - wait, ip = await hmac(env.ADMIN_KEY, 'ip ' + network(req));
  // one statement, so two requests at once can't both get in
  const done = await env.DB.prepare(`INSERT INTO ideas (text, name, created, visitor, ip)
    SELECT ?1, ?2, ?3, ?4, ?5
    WHERE NOT EXISTS (SELECT 1 FROM ideas WHERE visitor = ?4 AND created > ?6)
      AND (SELECT COUNT(*) FROM ideas WHERE ip = ?5 AND created > ?6) < ${PER_ADDRESS}
      AND (SELECT COUNT(*) FROM ideas WHERE created > ?7) < ${PER_DAY}`)
    .bind(text, name, now, visitor, ip, since, now - DAY).run();
  if (!done.meta.changes) {
    const last = await env.DB.prepare('SELECT MAX(created) AS t FROM ideas WHERE visitor = ?1 AND created > ?2').bind(visitor, since).first('t');
    return json({ error: 'wait', wait: last ? last + wait - now : wait }, 429);
  }
  await env.DB.batch([
    env.DB.prepare("UPDATE ideas SET ip = '' WHERE ip != '' AND created < ?1").bind(now - DAY),
    env.DB.prepare("UPDATE reactions SET ip = '' WHERE ip != '' AND created < ?1").bind(now - 30 * DAY),
  ]);
  return json({ id: done.meta.last_row_id, wait });
}

async function react(req, env) {
  const b = await body(req), visitor = b && visitorOf(b);
  if (!visitor || !Number.isInteger(b.id) || !Number.isInteger(b.emoji) || b.emoji < 0 || b.emoji >= EMOJIS) return json({ error: 'bad' }, 400);
  if (!b.on) {
    await env.DB.prepare('DELETE FROM reactions WHERE idea = ?1 AND emoji = ?2 AND visitor = ?3').bind(b.id, b.emoji, visitor).run();
    return json({ ok: true });
  }
  const ip = await hmac(env.ADMIN_KEY, 'ip ' + network(req));
  const done = await env.DB.prepare(`INSERT OR IGNORE INTO reactions (idea, emoji, visitor, ip, created)
    SELECT ?1, ?2, ?3, ?4, ?5
    WHERE EXISTS (SELECT 1 FROM ideas WHERE id = ?1 AND status != 'hidden')
      AND (SELECT COUNT(DISTINCT visitor) FROM reactions WHERE idea = ?1 AND ip = ?4 AND visitor != ?3) < ${VOTERS}`)
    .bind(b.id, b.emoji, visitor, ip, Date.now()).run();
  return done.meta.changes ? json({ ok: true }) : json({ error: 'no' }, 409);
}

async function isEmilee(req, env) {
  const given = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  // compare scrambles, so timing says nothing about the key
  const [a, b] = await Promise.all([hmac(env.ADMIN_KEY, 'k' + given), hmac(env.ADMIN_KEY, 'k' + env.ADMIN_KEY)]);
  return a === b;
}

async function admin(req, env, path) {
  if (path === '/admin') return new Response(ADMIN_PAGE, { headers: {
    'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer',
    'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" } });
  if (!await isEmilee(req, env)) return json({ error: 'key' }, 401);
  if (path === '/admin/ideas' && req.method === 'GET') {
    const order = new URL(req.url).searchParams.get('sort') === 'recent' ? 'i.created DESC' : 'votes DESC, i.created DESC';
    const [list, show] = await env.DB.batch([
      env.DB.prepare(`${LIST} GROUP BY i.id ORDER BY ${order} LIMIT 500`),
      env.DB.prepare("SELECT value FROM settings WHERE key = 'show'")]);
    return json({ show: show.results[0]?.value || 'votes', ideas: list.results.map(r => ({ ...shape(r), status: r.status, created: r.created })) });
  }
  if (req.method === 'POST') {
    const b = await body(req);
    if (path === '/admin/status' && b && Number.isInteger(b.id) && ['new', 'approved', 'hidden'].includes(b.status)) {
      await env.DB.prepare('UPDATE ideas SET status = ?1 WHERE id = ?2').bind(b.status, b.id).run();
      return json({ ok: true });
    }
    if (path === '/admin/show' && b && ['votes', 'approved'].includes(b.show)) {
      await env.DB.prepare("INSERT OR REPLACE INTO settings VALUES ('show', ?1)").bind(b.show).run();
      return json({ ok: true });
    }
  }
  return json({ error: 'bad' }, 400);
}

export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname.replace(/\/$/, '');
    if (!env.ADMIN_KEY || env.ADMIN_KEY.length < 20) return json({ error: 'ADMIN_KEY is missing or shorter than 20 characters' }, 500);
    try {
      if (path === '/admin' || path.startsWith('/admin/')) return await admin(req, env, path);

      const site = req.headers.get('origin'), ok = env.SITES.split(' ').includes(site);
      const cors = ok ? { 'access-control-allow-origin': site, 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400', vary: 'origin' } : { vary: 'origin' };
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
      let res;
      if (path === '/ideas' && req.method === 'GET') res = await board(env);
      else if (req.method === 'POST' && !ok) res = json({ error: 'site' }, 403);
      else if (path === '/ideas' && req.method === 'POST') res = await addIdea(req, env);
      else if (path === '/react' && req.method === 'POST') res = await react(req, env);
      else res = json({ error: 'not found' }, 404);
      for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
      return res;
    } catch (e) {
      console.error(e);
      return json({ error: 'server' }, 500);
    }
  },
};
