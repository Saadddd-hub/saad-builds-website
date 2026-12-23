const KINDS = ["AI voice agent", "Automation", "Web app", "Something else"];
// What the visitor picks for "When do you want to start?" decides the label.
const STARTS = { "As soon as possible": "HOT", "Within a month": "HOT", "Just exploring": "BROWSING" };
const WEEK = 7 * 24 * 60 * 60;
const enc = new TextEncoder();

const json = (data, status = 200, headers = {}) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });

async function same(a, b) {
  const [x, y] = await Promise.all([a, b].map((v) => crypto.subtle.digest("SHA-256", enc.encode(v))));
  return crypto.subtle.timingSafeEqual(x, y);
}

async function sign(text, secret) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(text)));
  return [...mac].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const cookie = (value, age) => `session=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Strict`;

async function loggedIn(request, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const token = /(?:^|;\s*)session=(\d+)\.([0-9a-f]+)/.exec(request.headers.get("Cookie") || "");
  if (!token || Number(token[1]) < Date.now() / 1000) return false;
  return same(token[2], await sign(token[1], env.ADMIN_PASSWORD));
}

async function readBody(request) {
  const text = await request.text();
  if (text.length > 5000) return null;
  try {
    const body = JSON.parse(text);
    return body && typeof body === "object" ? body : null;
  } catch {
    return null;
  }
}

const clean = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");

async function saveLead(request, env) {
  const body = await readBody(request);
  if (!body) return json({ error: "Bad request" }, 400);
  if (body.website) return json({ ok: true }); // hidden field: only bots fill it in
  const name = clean(body.name, 80), contact = clean(body.contact, 120), message = clean(body.message, 700);
  if (!name || !contact || !message || !KINDS.includes(body.kind) || !Object.hasOwn(STARTS, body.start))
    return json({ error: "Please fill in every field" }, 400);
  await env.DB.prepare("INSERT INTO leads (created_at, name, contact, kind, start, message, label) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(new Date().toISOString(), name, contact, body.kind, body.start, message, STARTS[body.start]).run();
  return json({ ok: true }, 201);
}

async function login(request, env) {
  if (!env.ADMIN_PASSWORD) return json({ error: "Admin password is not set yet" }, 503);
  const body = await readBody(request);
  if (!body || typeof body.password !== "string" || !(await same(body.password, env.ADMIN_PASSWORD)))
    return json({ error: "Wrong password" }, 401);
  const until = String(Math.floor(Date.now() / 1000) + WEEK);
  return json({ ok: true }, 200, { "Set-Cookie": cookie(`${until}.${await sign(until, env.ADMIN_PASSWORD)}`, WEEK) });
}

async function api(request, env, path) {
  const route = `${request.method} ${path}`;
  if (request.method === "POST") {
    if (request.headers.get("Origin") !== new URL(request.url).origin) return json({ error: "Not allowed" }, 403);
    if (route !== "POST /api/logout") {
      const ip = request.headers.get("CF-Connecting-IP") || "local";
      const { success } = await env.LIMIT.limit({ key: `${path}:${ip}` });
      if (!success) return json({ error: "Too many tries. Wait a minute." }, 429);
    }
  }
  if (route === "POST /api/leads") return saveLead(request, env);
  if (route === "POST /api/login") return login(request, env);
  if (route === "POST /api/logout") return json({ ok: true }, 200, { "Set-Cookie": cookie("", 0) });
  if (route === "GET /api/leads") {
    if (!(await loggedIn(request, env))) return json({ error: "Log in first" }, 401);
    const { results } = await env.DB.prepare("SELECT * FROM leads ORDER BY id DESC LIMIT 500").all();
    return json({ leads: results });
  }
  return json({ error: "Not found" }, 404);
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (!pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    try {
      return await api(request, env, pathname);
    } catch (error) {
      console.error(error);
      return json({ error: "Something went wrong" }, 500);
    }
  },
};
