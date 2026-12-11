/* Orilab API — Cloudflare Worker + D1.
   Tek laboratuvar, laboratuvarın açtığı klinik hesapları, ortak iş kayıtları ve bildirimler.
   Tarayıcıdaki platform.js bu API'yi çağırır; kurallar burada uygulanır. */

const STAGES = new Set(["talep", "kabul", "tasarim", "gecici", "gecici_basildi", "gecici_prova", "gecici_goruldu", "gecici_duzeltme",
  "hekim_onay", "kazima", "sinter", "uretim", "prova", "hazir", "teslim", "red"]);
const STAGE_LABELS = {
  talep: "Laboratuvar onayı bekliyor", kabul: "İş kabul edildi", tasarim: "Dijital tasarım yapılıyor", gecici: "Geçici hazırlanıyor",
  gecici_basildi: "Geçici basıldı", gecici_prova: "Geçici provaya gönderildi", gecici_goruldu: "Geçici prova görüldü",
  gecici_duzeltme: "Geçici düzeltiliyor", hekim_onay: "Hekim onayladı", kazima: "İş kazımada", sinter: "Sinter fırınında",
  uretim: "Üretime alındı", prova: "Provaya gönderildi", hazir: "Teslime hazır", teslim: "Teslim edildi", red: "Laboratuvar talebi reddetti"
};
const SESSION_DAYS = 365; // kullanıldıkça uzar; kişi çıkış yapana kadar oturum açık kalır
const MAX_BODY = 600000;

const now = () => new Date().toISOString();
const uid = () => crypto.randomUUID();
const norm = (s) => String(s ?? "").trim().replace(/\s+/g, " ");
const lower = (s) => norm(s).toLocaleLowerCase("tr-TR");
// E-posta: Türkçe büyük I/İ sorunu olmadan küçük harf (telefon klavyesi ilk harfi büyük yazabilir)
const emailKey = (s) => norm(s).replace(/\s/g, "").replace(/İ/g, "i").toLowerCase().replace(/ı/g, "i");
const text = (v, max) => { const t = typeof v === "string" ? v.trim() : v == null ? "" : String(v); return t.slice(0, max); };

class ApiError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

/* ---------- Şifre ---------- */
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: 100000 }, key, 256);
  return hex(bits);
}
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
function token() {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return hex(b);
}

/* ---------- Veri erişimi ---------- */
const parse = (row) => (row ? { ...JSON.parse(row.data), id: row.id } : null);

class Store {
  constructor(db) { this.db = db; this.pending = []; this.pushQueue = []; this.pushReady = []; }
  async orgs() { return (await this.db.prepare("SELECT id, data FROM orgs").all()).results.map(parse); }
  async org(id) { return parse(await this.db.prepare("SELECT id, data FROM orgs WHERE id = ?").bind(id).first()); }
  async labOrg() { return parse(await this.db.prepare("SELECT id, data FROM orgs WHERE type = 'lab' LIMIT 1").first()); }
  async users() { return (await this.db.prepare("SELECT id, data FROM users").all()).results.map(parse); }
  async user(id) { return parse(await this.db.prepare("SELECT id, data FROM users WHERE id = ?").bind(id).first()); }
  async userByEmail(email) { return parse(await this.db.prepare("SELECT id, data FROM users WHERE replace(email, 'ı', 'i') = ?").bind(emailKey(email)).first()); }
  async job(id) {
    const row = await this.db.prepare("SELECT id, data FROM jobs WHERE id = ?").bind(Number(id)).first();
    return row ? { ...JSON.parse(row.data), id: row.id } : null;
  }
  async jobsWhere(col, value) {
    return (await this.db.prepare("SELECT id, data FROM jobs WHERE " + col + " = ? ORDER BY id DESC").bind(value).all()).results.map(parse);
  }
  async notifications(orgId) {
    return (await this.db.prepare("SELECT id, orgId, jobId, text, at, read FROM notifications WHERE orgId = ? ORDER BY at DESC LIMIT 200").bind(orgId).all())
      .results.map((n) => ({ ...n, read: !!n.read }));
  }
  putOrg(o) {
    const { id, ...data } = o;
    this.pending.push(this.db.prepare("INSERT INTO orgs (id, type, data) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET type = excluded.type, data = excluded.data").bind(id, o.type, JSON.stringify(data)));
  }
  putUser(u) {
    const { id, ...data } = u;
    this.pending.push(this.db.prepare("INSERT INTO users (id, email, orgId, data) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET email = excluded.email, orgId = excluded.orgId, data = excluded.data")
      .bind(id, emailKey(u.email), u.orgId, JSON.stringify(data)));
  }
  deleteUser(id) {
    this.pending.push(this.db.prepare("DELETE FROM users WHERE id = ?").bind(id));
    this.pending.push(this.db.prepare("DELETE FROM sessions WHERE userId = ?").bind(id));
    this.pending.push(this.db.prepare("DELETE FROM push_subs WHERE userId = ?").bind(id));
  }
  /** Yeni işi hemen ekler (kimlik numarası gerekir). */
  async insertJob(j) {
    const { id, ...data } = j;
    const row = await this.db.prepare("INSERT INTO jobs (labId, clinicOrgId, legacyKey, version, data) VALUES (?, ?, ?, ?, ?) ON CONFLICT(legacyKey) DO NOTHING RETURNING id")
      .bind(j.labId, j.clinicOrgId || null, j.legacyKey || null, j.version || 1, JSON.stringify(data)).first();
    if (row) j.id = row.id;
    return row ? j : null;
  }
  /** Sürüm kontrollü güncelleme; başka biri değiştirdiyse false döner. */
  async updateJob(j, expectedVersion) {
    const { id, ...data } = j;
    const res = await this.db.prepare("UPDATE jobs SET labId = ?, clinicOrgId = ?, version = ?, data = ? WHERE id = ? AND version = ?")
      .bind(j.labId, j.clinicOrgId || null, j.version, JSON.stringify(data), id, expectedVersion).run();
    return res.meta.changes > 0;
  }
  /** Klinik adı eşleşen sahipsiz işleri kliniğe bağlar (Türkçe harf duyarlı eşleştirme JS tarafında). */
  async linkJobs(clinicOrgId, clinicName, labId) {
    const rows = (await this.db.prepare("SELECT id, json_extract(data, '$.clinic') AS clinic FROM jobs WHERE labId = ? AND clinicOrgId IS NULL").bind(labId).all()).results;
    for (const r of rows) {
      if (lower(r.clinic) !== lower(clinicName)) continue;
      this.pending.push(this.db.prepare("UPDATE jobs SET clinicOrgId = ?, data = json_set(data, '$.clinicOrgId', ?) WHERE id = ? AND clinicOrgId IS NULL").bind(clinicOrgId, clinicOrgId, r.id));
    }
  }
  deleteJob(id) {
    this.pending.push(this.db.prepare("DELETE FROM jobs WHERE id = ?").bind(id));
    this.pending.push(this.db.prepare("DELETE FROM notifications WHERE jobId = ?").bind(id));
  }
  notify(orgId, jobId, message) {
    this.pushQueue.push({ orgId, jobId: jobId ?? null, text: message });
    this.pending.push(this.db.prepare("INSERT INTO notifications (id, orgId, jobId, text, at, read) VALUES (?, ?, ?, ?, ?, 0)").bind(uid(), orgId, jobId ?? null, message, now()));
    this.pending.push(this.db.prepare("DELETE FROM notifications WHERE orgId = ? AND id NOT IN (SELECT id FROM notifications WHERE orgId = ? ORDER BY at DESC LIMIT 400)").bind(orgId, orgId));
  }
  markRead(orgId, id) {
    if (id) this.pending.push(this.db.prepare("UPDATE notifications SET read = 1 WHERE orgId = ? AND (id = ? OR jobId = ?)").bind(orgId, String(id), Number(id) || -1));
    else this.pending.push(this.db.prepare("UPDATE notifications SET read = 1 WHERE orgId = ?").bind(orgId));
  }
  async revision() { return (await this.db.prepare("SELECT value FROM meta WHERE key = 'revision'").first()).value; }
  async commit() {
    this.pending.push(this.db.prepare("UPDATE meta SET value = value + 1 WHERE key = 'revision'"));
    await this.db.batch(this.pending);
    this.pending = [];
    // Yalnızca kaydedilen bildirimler telefona gider
    this.pushReady.push(...this.pushQueue);
    this.pushQueue = [];
  }
}

/* ---------- Yardımcılar ---------- */
const publicUser = (u) => ({ id: u.id, role: u.role, admin: !!u.admin, finance: !!u.finance, active: u.active !== false, name: u.name, email: u.email, phone: u.phone || "", orgId: u.orgId, createdAt: u.createdAt });
const publicOrg = (o) => ({ id: o.id, type: o.type, name: o.name, city: o.city || "", phone: o.phone || "", labIds: o.labIds || [], doctors: o.doctors || [], createdAt: o.createdAt,
  ...(o.type === "lab" ? { plan: planOf(o).id, clinicPortal: planOf(o).clinics, active: o.active !== false } : {}) });
/** Hekim adlarını temizler: boşları atar, tekrarları birleştirir, en fazla 60 hekim. */
function cleanDoctors(list) {
  const out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const name = text(norm(raw), 80);
    if (name && !out.some((d) => lower(d) === lower(name))) out.push(name);
  }
  return out.slice(0, 60);
}

function stageMessage(j) {
  const extra = j.status === "hazir" ? ". Teslimat planlanıyor." : "";
  return (j.patientCode || "İş") + " · " + (j.type || "") + ": " + (STAGE_LABELS[j.status] || j.status) + extra;
}

/* ---------- Dosyalar (tarama, fotoğraf) — ücretsiz D1 deposu (orilab-files) ----------
   Dosyalar 1,8 MB'lık parçalara bölünür; tarama dosyaları gzip ile sıkıştırılır. */
const FILE_MAX = 25 * 1024 * 1024;
const STORE_LIMIT = 480 * 1024 * 1024; // ücretsiz D1 veritabanı sınırı 500 MB
const R2_LIMIT = 9.5 * 1024 * 1024 * 1024; // ücretsiz R2: 10 GB
const R2_MARK = -1; // file_meta.chunks = -1 → dosya R2'de
const storeLimit = (env) => (env.FILES ? R2_LIMIT : STORE_LIMIT);
const CHUNK = 1800 * 1024;
const NO_GZIP = /\.(jpe?g|png|webp|heic|heif|gif|zip|rar|7z|mp4|mov|3mf|pdf)$/i;
async function storePut(env, key, buf, name) {
  if (env.FILES) { // R2: sıkıştırma yok (işlemci sınırına takılmaz), tek parça
    const used = await env.FILESDB.prepare("SELECT COALESCE(SUM(stored), 0) AS n FROM file_meta").first();
    if ((used?.n || 0) + buf.byteLength > R2_LIMIT) throw new ApiError("Dosya alanı doldu. Eski işlerin dosyalarını silerek yer açın.", 507);
    await env.FILES.put(key, buf);
    try {
      await env.FILESDB.prepare("INSERT INTO file_meta (key, size, stored, gzip, chunks, createdAt) VALUES (?, ?, ?, 0, ?, ?)").bind(key, buf.byteLength, buf.byteLength, R2_MARK, now()).run();
    } catch (e) { await env.FILES.delete(key); throw e; }
    return;
  }
  let data = new Uint8Array(buf);
  let gz = 0;
  if (!NO_GZIP.test(name)) {
    const c = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
    if (c.length < data.length * 0.95) { data = c; gz = 1; }
  }
  const used = await env.FILESDB.prepare("SELECT COALESCE(SUM(stored), 0) AS n FROM file_meta").first();
  if ((used?.n || 0) + data.length > STORE_LIMIT) throw new ApiError("Dosya alanı doldu. Eski işlerin dosyalarını silerek yer açın.", 507);
  const parts = Math.max(1, Math.ceil(data.length / CHUNK));
  const stmts = [];
  for (let i = 0; i < parts; i++) stmts.push(env.FILESDB.prepare("INSERT INTO file_chunks (key, idx, data) VALUES (?, ?, ?)").bind(key, i, data.subarray(i * CHUNK, (i + 1) * CHUNK)));
  stmts.push(env.FILESDB.prepare("INSERT INTO file_meta (key, size, stored, gzip, chunks, createdAt) VALUES (?, ?, ?, ?, ?, ?)").bind(key, buf.byteLength, data.length, gz, parts, now()));
  await env.FILESDB.batch(stmts);
}
async function storeGet(env, key) {
  const meta = await env.FILESDB.prepare("SELECT gzip, chunks, size FROM file_meta WHERE key = ?").bind(key).first();
  if (!meta) return null;
  if (meta.chunks === R2_MARK) {
    const obj = env.FILES && await env.FILES.get(key);
    return obj ? { body: obj.body, size: meta.size } : null;
  }
  // Parçalar tek tek okunur; büyük dosyada bellek sınırı aşılmaz
  let idx = 0;
  let body = new ReadableStream({
    async pull(ctrl) {
      if (idx >= meta.chunks) return ctrl.close();
      const row = await env.FILESDB.prepare("SELECT data FROM file_chunks WHERE key = ? AND idx = ?").bind(key, idx++).first();
      if (!row) return ctrl.close();
      ctrl.enqueue(new Uint8Array(row.data));
    }
  });
  if (meta.gzip) body = body.pipeThrough(new DecompressionStream("gzip"));
  return { body, size: meta.size };
}
async function purgeFiles(env, j) {
  if (!env?.FILESDB) return;
  for (const f of j.files || []) { if (!ownKey(j, f.key)) continue; try { await storeDelete(env, f.key); } catch (e) { console.error("file purge", e?.message); } }
}
async function storeDelete(env, key) {
  if (env.FILES) await env.FILES.delete(key);
  await env.FILESDB.batch([env.FILESDB.prepare("DELETE FROM file_chunks WHERE key = ?").bind(key), env.FILESDB.prepare("DELETE FROM file_meta WHERE key = ?").bind(key)]);
}
const ownKey = (j, key) => typeof key === "string" && key.startsWith("j" + j.id + "/");
const decodeSafe = (v) => { try { return decodeURIComponent(v); } catch { throw new ApiError("Geçersiz dosya adı."); } };
const FILES_PER_JOB = 40;
const FILE_EXT = /\.(stl|ply|obj|3mf|dcm|zip|rar|7z|jpg|jpeg|png|webp|heic|heif|gif|pdf|mp4|mov)$/i;
const canAccessJob = (me, j) => !!j && (me.user.role === "lab" ? j.labId === me.org.id : j.clinicOrgId === me.org.id);

/* ---------- Laboratuvar kapsamı: her laboratuvar yalnızca kendisini ve bağlı kliniklerini görür ---------- */
const orgInLab = (o, labId) => !!o && !!labId && (o.type === "lab" ? o.id === labId : o.type === "clinic" && (o.labIds || []).includes(labId));
function scopeToLab(orgs, users, labId) {
  const own = orgs.filter((o) => orgInLab(o, labId));
  const ids = new Set(own.map((o) => o.id));
  return { orgs: own, users: users.filter((u) => ids.has(u.orgId)) };
}
const findLabClinic = (orgs, labId, name) => orgs.find((o) => o.type === "clinic" && (o.labIds || []).includes(labId) && lower(o.name) === lower(name));
/** Hedef hesap bu laboratuvarın (veya bağlı kliniğinin) değilse yokmuş gibi davranır. */
async function requireSameLab(store, me, target) {
  const org = target ? await store.org(target.orgId) : null;
  if (!org || !orgInLab(org, me.org.id)) throw new ApiError("Hesap bulunamadı.", 404);
}
/* ---------- Sistem yöneticisi (İş Nerde yönetimi), planlar ---------- */
/** Sistemdeki ilk laboratuvar (Orilab): eski sistemden kayıt aktarımı ve sistem yöneticisi kurulumu yalnızca ona açık. */
const firstLabId = (orgs) => orgs.filter((o) => o.type === "lab").sort((x, y) => String(x.createdAt || "").localeCompare(String(y.createdAt || "")))[0]?.id || null;
const PLATFORM_ID = "platform";
const platformEmail = (env) => emailKey(env?.PLATFORM_EMAIL || "yönetici@isnerde.com");
const DEFAULT_PLANS = Object.freeze([
  Object.freeze({ id: "lab", name: "Laboratuvar", clinics: false, monthly: 1200, yearly: 12000 }),
  Object.freeze({ id: "lab_klinik", name: "Laboratuvar + Klinik", clinics: true, monthly: 2500, yearly: 25000 })
]);
const PLAN_IDS = new Set(DEFAULT_PLANS.map((p) => p.id));
/** Planı olmayan eski laboratuvarlar klinik portalı açık plandadır. */
const planOf = (lab, plans = DEFAULT_PLANS) => plans.find((p) => p.id === (PLAN_IDS.has(lab?.plan) ? lab.plan : "lab_klinik")) || DEFAULT_PLANS[1];
function cleanPlans(list) {
  if (!Array.isArray(list) || !list.length) throw new ApiError("Plan listesi okunamadı.");
  return DEFAULT_PLANS.map((d) => {
    const p = list.find((x) => x && x.id === d.id) || d;
    if (list.some((x) => !x || !PLAN_IDS.has(x.id))) throw new ApiError("Bilinmeyen plan.");
    const money = (v) => { const n = Math.round(Number(v)); if (!Number.isFinite(n) || n < 0 || n > 10000000) throw new ApiError("Fiyat geçersiz."); return n; };
    return { id: d.id, name: text(norm(p.name), 40) || d.name, clinics: d.clinics, monthly: money(p.monthly), yearly: money(p.yearly) };
  });
}
/** Girişi engelleyen durum: durdurulmuş laboratuvar veya klinik portalı olmayan plan. Boş metin = serbest. */
function accessBlock(user, org, labs) {
  if (!user || user.role === "platform") return "";
  if (user.role === "lab") return org?.active === false ? "Laboratuvar hesabı durduruldu. Bizimle iletişime geçin." : "";
  const open = (labs || []).filter((l) => l && l.active !== false && planOf(l).clinics);
  return open.length ? "" : "Bu laboratuvarın planında klinik girişi yok. Laboratuvarınızla görüşün.";
}
async function blockFor(store, user, org) {
  const labs = user?.role === "clinic" ? await Promise.all((org?.labIds || []).map((id) => store.org(id))) : [];
  return accessBlock(user, org, labs);
}
function requirePlatform(me) {
  if (me?.user?.role !== "platform") throw new ApiError("Bu işlem yalnızca sistem yöneticisine açık.", 403);
}
async function platformPlans(store) { return (await store.org(PLATFORM_ID))?.plans || DEFAULT_PLANS; }
function cleanContact(a) {
  if (a?.website) return null; // robot
  const c = { name: text(norm(a?.name), 80), email: text(emailKey(a?.email), 120), phone: text(norm(a?.phone), 30), lab: text(norm(a?.lab), 100), message: text(a?.message, 2000) };
  if (!c.name || !c.message.trim()) throw new ApiError("Adınızı ve mesajınızı yazın.");
  if (!c.email && !c.phone) throw new ApiError("E-posta veya telefon yazın.");
  if (c.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c.email)) throw new ApiError("Geçerli bir e-posta girin.");
  return c;
}
async function platformOverview(store, env) {
  const [orgs, users, plans, counts, messages] = await Promise.all([store.orgs(), store.users(), platformPlans(store),
    store.db.prepare("SELECT labId, COUNT(*) AS n, SUM(CASE WHEN json_extract(data, '$.status') NOT IN ('teslim','red') THEN 1 ELSE 0 END) AS open FROM jobs GROUP BY labId").all(),
    store.db.prepare("SELECT id, at, done, data FROM contact_messages ORDER BY at DESC LIMIT 200").all().catch(() => ({ results: [] }))]);
  const jobCount = Object.fromEntries((counts?.results || []).map((r) => [r.labId, { jobs: r.n, open: r.open || 0 }]));
  const labs = orgs.filter((o) => o.type === "lab");
  const orgName = Object.fromEntries(orgs.map((o) => [o.id, o.name]));
  return {
    plans,
    labs: labs.map((l) => ({ ...publicOrg(l), plan: planOf(l, plans).id, active: l.active !== false,
      clinics: orgs.filter((o) => o.type === "clinic" && orgInLab(o, l.id)).length,
      users: users.filter((u) => u.orgId === l.id || orgInLab(orgs.find((o) => o.id === u.orgId), l.id)).length, ...(jobCount[l.id] || { jobs: 0, open: 0 }) })),
    clinics: orgs.filter((o) => o.type === "clinic").map((c) => ({ ...publicOrg(c), labNames: (c.labIds || []).map((id) => orgName[id] || "") })),
    users: users.filter((u) => u.role !== "platform").map((u) => {
      const org = orgs.find((o) => o.id === u.orgId);
      return { ...publicUser(u), orgName: org?.name || "", labId: org?.type === "lab" ? org.id : (org?.labIds || [])[0] || "" };
    }),
    messages: (messages?.results || []).map((m) => ({ id: m.id, at: m.at, done: !!m.done, ...JSON.parse(m.data) }))
  };
}
const platformActions = {
  /** İlk laboratuvarın yöneticisi sistem yöneticisi hesabını bir kez kurar; e-posta sunucu ayarından gelir. */
  async setupPlatform(store, me, a, env) {
    requireAdmin(me);
    if (firstLabId(await store.orgs()) !== me.org.id) throw new ApiError("Bu işlem yalnızca ilk laboratuvarın yöneticisine açık.", 403);
    if ((await store.users()).some((u) => u.role === "platform")) throw new ApiError("Sistem yöneticisi zaten kurulmuş.", 409);
    if (String(a.password || "").length < 10) throw new ApiError("Şifre en az 10 karakter olmalı.", 400);
    const email = platformEmail(env);
    if (await store.userByEmail(email)) throw new ApiError("Bu e-posta başka bir hesapta kullanılıyor.", 409);
    if (!(await store.org(PLATFORM_ID))) store.putOrg({ id: PLATFORM_ID, type: "platform", name: "İş Nerde", plans: DEFAULT_PLANS.map((p) => ({ ...p })), createdAt: now() });
    const salt = uid();
    store.putUser({ id: uid(), role: "platform", admin: true, active: true, name: "Sistem yöneticisi", email, phone: "", salt,
      passHash: await hashPassword(String(a.password), salt), orgId: PLATFORM_ID, createdAt: now(), createdBy: me.user.id });
    await store.commit();
    return { email };
  },
  async platformInfo(store, me, a, env) {
    requireAdmin(me);
    return { ready: (await store.users()).some((u) => u.role === "platform"), canSetup: firstLabId(await store.orgs()) === me.org.id, email: platformEmail(env) };
  },
  async platformOverview(store, me, a, env) { requirePlatform(me); return platformOverview(store, env); },
  async createLab(store, me, a) {
    requirePlatform(me);
    const name = text(norm(a.name), 100), adminName = text(norm(a.adminName), 80), email = emailKey(a.adminEmail);
    if (!name || !adminName) throw new ApiError("Laboratuvar ve yönetici adını girin.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 120) throw new ApiError("Geçerli bir e-posta girin.");
    if (String(a.adminPassword || "").length < 8) throw new ApiError("Şifre en az 8 karakter olmalı.");
    if (await store.userByEmail(email)) throw new ApiError("Bu e-posta ile bir hesap zaten var.");
    const lab = { id: uid(), type: "lab", name, city: text(norm(a.city), 60), phone: text(a.phone, 30), plan: PLAN_IDS.has(a.plan) ? a.plan : "lab_klinik", active: true, createdAt: now(), createdBy: me.user.id };
    const salt = uid();
    store.putOrg(lab);
    store.putUser({ id: uid(), role: "lab", admin: true, active: true, name: adminName, email, phone: text(a.phone, 30), salt,
      passHash: await hashPassword(String(a.adminPassword), salt), orgId: lab.id, createdAt: now(), createdBy: me.user.id });
    await store.commit();
    return publicOrg(lab);
  },
  async updateLab(store, me, a) {
    requirePlatform(me);
    const lab = await store.org(a.labId);
    if (!lab || lab.type !== "lab") throw new ApiError("Laboratuvar bulunamadı.", 404);
    const next = { ...lab };
    if (a.name !== undefined) next.name = text(norm(a.name), 100) || lab.name;
    if (a.city !== undefined) next.city = text(norm(a.city), 60);
    if (a.phone !== undefined) next.phone = text(a.phone, 30);
    if (a.plan !== undefined) { if (!PLAN_IDS.has(a.plan)) throw new ApiError("Bilinmeyen plan."); next.plan = a.plan; }
    if (a.active !== undefined) next.active = !!a.active;
    if (a.note !== undefined) next.note = text(a.note, 500);
    store.putOrg(next);
    await store.commit();
    return publicOrg(next);
  },
  async savePlans(store, me, a) {
    requirePlatform(me);
    const plans = cleanPlans(a.plans);
    const org = (await store.org(PLATFORM_ID)) || { id: PLATFORM_ID, type: "platform", name: "İş Nerde", createdAt: now() };
    store.putOrg({ ...org, plans });
    await store.commit();
    return plans;
  },
  /** Herhangi bir hesabı açar/kapatır veya şifresini değiştirir (sistem yöneticisinin kendisi hariç kapatma). */
  async platformUser(store, me, a) {
    requirePlatform(me);
    const target = await store.user(a.userId);
    if (!target) throw new ApiError("Hesap bulunamadı.", 404);
    if (a.active !== undefined) {
      if (target.id === me.user.id && !a.active) throw new ApiError("Kendi hesabınızı kapatamazsınız.");
      target.active = !!a.active;
      if (!target.active) store.pending.push(store.db.prepare("DELETE FROM sessions WHERE userId = ?").bind(target.id));
    }
    if (a.password !== undefined) {
      if (String(a.password).length < 8) throw new ApiError("Şifre en az 8 karakter olmalı.");
      target.salt = uid();
      target.passHash = await hashPassword(String(a.password), target.salt);
      if (target.id !== me.user.id) store.pending.push(store.db.prepare("DELETE FROM sessions WHERE userId = ?").bind(target.id));
    }
    if (a.admin !== undefined && target.role === "lab") target.admin = !!a.admin;
    store.putUser(target);
    await store.commit();
    return publicUser(target);
  },
  async contactDone(store, me, a) {
    requirePlatform(me);
    await store.db.prepare("UPDATE contact_messages SET done = ? WHERE id = ?").bind(a.done ? 1 : 0, text(a.id, 60)).run();
    return true;
  }
};

/** Tüm veritabanını içeren yedekler yalnızca sistemde tek laboratuvar varken laboratuvar yöneticisine açıktır. */
async function requireBackup(db, me) {
  if (me?.user?.role === "platform") return;
  requireAdmin(me);
  return requireSoleLab(db);
}
async function requireSoleLab(db) {
  const r = await db.prepare("SELECT COUNT(*) AS n FROM orgs WHERE type = 'lab'").first();
  if (Number(r?.n || 0) > 1) throw new ApiError("Yedekler sistem yönetiminden alınır.", 403);
}
const safeName = (n) => String(n || "dosya").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").trim().slice(0, 120) || "dosya";
async function uploadFile(request, env, store, me, url) {
  if (!env.FILESDB) throw new ApiError("Dosya deposu henüz açılmadı.", 503);
  const j = await store.job(Number(url.searchParams.get("job")));
  if (!canAccessJob(me, j)) throw new ApiError("İş bulunamadı.", 404);
  const name = safeName(decodeSafe(request.headers.get("X-File-Name") || ""));
  if (!FILE_EXT.test(name)) throw new ApiError("Bu dosya türü desteklenmiyor. Tarama (STL, PLY, OBJ), fotoğraf, PDF veya ZIP yükleyin.");
  const size = Number(request.headers.get("Content-Length") || 0);
  if (size > FILE_MAX) throw new ApiError("Dosya en fazla 25 MB olabilir.", 413);
  const files = Array.isArray(j.files) ? j.files : [];
  if (files.length >= FILES_PER_JOB) throw new ApiError("Bu işe en fazla " + FILES_PER_JOB + " dosya eklenebilir.");
  const key = "j" + j.id + "/" + uid();
  const type = (request.headers.get("Content-Type") || "application/octet-stream").slice(0, 100);
  const buf = await request.arrayBuffer();
  if (buf.byteLength > FILE_MAX) throw new ApiError("Dosya en fazla 25 MB olabilir.", 413);
  if (!buf.byteLength) throw new ApiError("Dosya boş.");
  await storePut(env, key, buf, name);
  const file = { key, name, size: buf.byteLength, type, at: now(), by: me.user.role, byName: me.user.name || me.org.name };
  const expected = j.version;
  j.files = [...files, file];
  j.updatedAt = now(); j.version++;
  audit(j, me, "Dosya eklendi: " + name);
  if (!(await store.updateJob(j, expected))) { await storeDelete(env, key); throw new ApiError("İş az önce güncellendi; yeniden deneyin.", 409); }
  if (me.user.role === "lab") { if (j.clinicOrgId) store.notify(j.clinicOrgId, j.id, "Laboratuvar dosya ekledi: " + name + " · " + (j.patientCode || "")); }
  else store.notify(j.labId, j.id, j.clinic + " dosya ekledi: " + name + " · " + (j.patientCode || ""));
  await store.commit();
  return { file, state: await stateFor(store, me) };
}
async function downloadFile(env, store, me, key) {
  if (!env.FILESDB) throw new ApiError("Dosya deposu henüz açılmadı.", 503);
  const m = /^j(\d+)\/[0-9a-f-]+$/i.exec(key);
  const j = m && await store.job(Number(m[1]));
  const meta = canAccessJob(me, j) && (j.files || []).find((f) => f.key === key);
  if (!meta) throw new ApiError("Dosya bulunamadı.", 404);
  const obj = await storeGet(env, key);
  if (!obj) throw new ApiError("Dosya bulunamadı.", 404);
  return new Response(obj.body, { headers: { "Content-Type": meta.type || "application/octet-stream",
    "Content-Disposition": "attachment; filename*=UTF-8''" + encodeURIComponent(meta.name), "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" } });
}

/* ---------- Günlük otomatik yedek ----------
   Her gece işler, hesaplar, klinikler ve laboratuvar verisi (fiyat, cari, tahsilat) sıkıştırılıp
   ayrı veritabanına (orilab-files) yazılır. Son 30 gün saklanır. */
const BACKUP_DAYS = 30;
/* ---------- Sabah özeti: her sabah 09.00 (İstanbul) laboratuvar hesaplarına haftanın iş listesi ---------- */
const MORNING_CRON = "0 6 * * *";
const istanbulDay = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
const TEMP_STAGES = new Set(["gecici", "gecici_basildi", "gecici_prova", "gecici_goruldu", "gecici_duzeltme", "hekim_onay"]);
const TEMP_TYPES = new Set(["Diş üstü geçici", "İmplant üstü geçici"]);
const TEMP_PENDING = new Set(["kabul", "tasarim", "gecici", "gecici_basildi", "gecici_prova", "gecici_goruldu", "gecici_duzeltme"]);
const isTemporaryJob = (j) => !!j.temporary || TEMP_STAGES.has(j.status) || TEMP_TYPES.has(j.type);
const DAY_SHORT = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];
const MONTH_SHORT = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
const shortDay = (d) => { const x = new Date(d + "T00:00:00Z"); return DAY_SHORT[x.getUTCDay()] + " " + x.getUTCDate() + " " + MONTH_SHORT[x.getUTCMonth()]; };
const jobLine = (j) => [j.patientCode || "#" + j.id, j.type, j.clinic].filter(Boolean).join(" · ");
/** Bugünden pazara kadar: bitimler, gönderilecek geçici provalar, provalar ve gecikenler */
async function morningSummary(env, labId) {
  const day = istanbulDay();
  const dow = new Date(day + "T00:00:00Z").getUTCDay();
  const end = new Date(Date.parse(day + "T00:00:00Z") + ((7 - dow) % 7) * 864e5).toISOString().slice(0, 10); // bu haftanın pazarı
  const items = [], late = [];
  const rows = (await env.DB.prepare("SELECT id, data FROM jobs WHERE labId = ?").bind(labId).all()).results;
  for (const r of rows) {
    let j; try { j = { ...JSON.parse(r.data), id: r.id }; } catch { continue; }
    // "Teslime hazır" iş bitmiş sayılır: klinik geç teslim alsa da geciken/bitim listesine girmez
    if (["hazir", "teslim", "red"].includes(j.status)) continue;
    if (j.due && j.due < day) late.push(j);
    else if (j.due && j.due <= end) items.push({ date: j.due, kind: "Bitim", order: 0, j });
    if (j.trial && j.trial >= day && j.trial <= end) {
      if (isTemporaryJob(j)) { if (TEMP_PENDING.has(j.status)) items.push({ date: j.trial, kind: "Geçici prova", order: 1, j }); }
      else items.push({ date: j.trial, kind: "Prova", order: 2, j });
    }
  }
  items.sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order || (b.j.priority === "acil") - (a.j.priority === "acil") || a.j.id - b.j.id);
  late.sort((a, b) => a.due.localeCompare(b.due));
  const count = (list, kind) => list.filter((x) => x.kind === kind).length;
  const todays = items.filter((x) => x.date === day);
  const sumText = (list) => [["Bitim", "bitim"], ["Geçici prova", "geçici prova"], ["Prova", "prova"]].map(([k, t]) => count(list, k) ? count(list, k) + " " + t : "").filter(Boolean).join(" · ");
  const lines = [];
  lines.push("Bugün: " + (sumText(todays) || "planlı iş yok"));
  lines.push("Bu hafta: " + (sumText(items) || "planlı iş yok") + (late.length ? " · " + late.length + " geciken" : ""));
  if (late.length) {
    lines.push("", "⚠ Geciken");
    for (const j of late.slice(0, 5)) lines.push("• " + jobLine(j) + " (bitim " + shortDay(j.due) + ")");
    if (late.length > 5) lines.push("• … " + (late.length - 5) + " geciken iş daha");
  }
  let lastDay = "", shown = 0;
  for (const it of items) {
    if (lines.join("\n").length > 1500) break;
    if (it.date !== lastDay) { lines.push("", (it.date === day ? "Bugün · " : "") + shortDay(it.date)); lastDay = it.date; }
    lines.push("• " + it.kind + (it.j.priority === "acil" ? " (ACİL)" : "") + " · " + jobLine(it.j));
    shown++;
  }
  if (shown < items.length) lines.push("", "… ve " + (items.length - shown) + " iş daha — takvimde.");
  return { day, end, due: count(items, "Bitim"), temporary: count(items, "Geçici prova"), trial: count(items, "Prova"), late: late.length, total: items.length,
    title: "Günaydın · Bu hafta " + items.length + " iş" + (late.length ? ", " + late.length + " geciken" : ""), text: lines.join("\n") };
}
async function morningDigest(env) {
  const day = istanbulDay();
  if (new Date(day + "T00:00:00Z").getUTCDay() === 0) return []; // Pazar gönderilmez
  const labs = (await env.DB.prepare("SELECT id FROM orgs WHERE type = 'lab'").all()).results;
  const sent = [];
  for (const lab of labs) {
    const sum = await morningSummary(env, lab.id);
    if (!sum.total && !sum.late) continue; // yapılacak bir şey yoksa rahatsız etme
    await sendPushes(env, [{ orgId: lab.id, jobId: null, title: sum.title, text: sum.text, long: true, url: "./index.html#takvim", tag: "sabah-" + day }]);
    sent.push({ labId: lab.id, ...sum });
  }
  return sent;
}

async function dailyBackup(env) {
  if (!env.FILESDB) throw new ApiError("Yedek deposu açık değil.", 503);
  const tables = {};
  for (const t of ["orgs", "users", "jobs", "lab_data", "meta"]) tables[t] = (await env.DB.prepare("SELECT * FROM " + t).all()).results;
  const json = JSON.stringify({ app: "orilab", version: 1, createdAt: now(), tables });
  const gz = new Uint8Array(await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
  const day = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10); // İstanbul günü
  const parts = Math.max(1, Math.ceil(gz.length / CHUNK));
  const oldest = new Date(Date.now() - BACKUP_DAYS * 864e5).toISOString().slice(0, 10);
  const f = env.FILESDB;
  const stmts = [f.prepare("DELETE FROM backup_chunks WHERE day = ?").bind(day)];
  for (let i = 0; i < parts; i++) stmts.push(f.prepare("INSERT INTO backup_chunks (day, idx, data) VALUES (?, ?, ?)").bind(day, i, gz.subarray(i * CHUNK, (i + 1) * CHUNK)));
  stmts.push(f.prepare("INSERT OR REPLACE INTO backups (day, createdAt, size, jobs, chunks) VALUES (?, ?, ?, ?, ?)").bind(day, now(), gz.length, tables.jobs.length, parts));
  stmts.push(f.prepare("DELETE FROM backup_chunks WHERE day < ?").bind(oldest));
  stmts.push(f.prepare("DELETE FROM backups WHERE day < ?").bind(oldest));
  await f.batch(stmts);
  return { day, size: gz.length, jobs: tables.jobs.length };
}
async function downloadBackup(env, me, day) {
  await requireBackup(env.DB, me);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !env.FILESDB) throw new ApiError("Yedek bulunamadı.", 404);
  const meta = await env.FILESDB.prepare("SELECT chunks FROM backups WHERE day = ?").bind(day).first();
  if (!meta) throw new ApiError("Yedek bulunamadı.", 404);
  let idx = 0;
  const body = new ReadableStream({
    async pull(ctrl) {
      if (idx >= meta.chunks) return ctrl.close();
      const row = await env.FILESDB.prepare("SELECT data FROM backup_chunks WHERE day = ? AND idx = ?").bind(day, idx++).first();
      if (!row) return ctrl.close();
      ctrl.enqueue(new Uint8Array(row.data));
    }
  }).pipeThrough(new DecompressionStream("gzip"));
  return new Response(body, { headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": "attachment; filename=orilab-sunucu-yedek-" + day + ".json", "Cache-Control": "no-store" } });
}

/** Yeniden yapım (RPT) nedenleri: raporda gruplanır */
const RPT_CAUSES = ["Renk", "Uyum / oturma", "Kırık / çatlak", "Ölçü hatası", "Diğer"];
const JOB_FIELDS = { clinic: 100, doctor: 80, patientCode: 60, type: 80, received: 10, due: 10, trial: 10, owner: 80, assistant: 80, teeth: 120, shade: 30, notes: 2000, doctorNotes: 6000,
  material: 80, implant: 120, priority: 20, price: 20, priceNote: 200, impression: 40, files: 400, deliveryNote: 400, invoiceNo: 40, paid: 20 };

/** İmplant ayrıntısı: yalnızca bilinen alanlar, kısa metin */
function cleanImplant(v) {
  if (typeof v === "string") return text(v, 120) || null;
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = {};
  for (const k of ["bar", "barMaterial", "retention", "connection", "brand"]) if (v[k]) o[k] = text(String(v[k]), 60);
  const n = Number(v.count);
  if (Number.isInteger(n) && n > 0 && n <= 12) o.count = n;
  return Object.keys(o).length ? o : null;
}
/** Laboratuvar formundan gelen alanları temizler; bilinmeyen kısa alanları da korur. */
function cleanJobInput(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new ApiError("İş kaydını kontrol edin.");
  const out = {};
  for (const [k, v] of Object.entries(data)) {
    if (["id", "labId", "clinicOrgId", "history", "audit", "version", "legacyKey", "source", "createdAt", "updatedAt", "submissionKey"].includes(k)) continue;
    if (!/^[a-zA-Z][a-zA-Z0-9_]{0,40}$/.test(k)) continue;
    if (v === null || typeof v === "boolean") out[k] = v;
    else if (typeof v === "number") out[k] = Number.isFinite(v) ? v : null;
    else if (typeof v === "string") out[k] = text(v, JOB_FIELDS[k] || 500);
    else if (Array.isArray(v) || typeof v === "object") { const s = JSON.stringify(v); if (s.length < 4000) out[k] = v; }
  }
  if (out.status != null && !STAGES.has(out.status)) throw new ApiError("Geçerli bir aşama seçin.");
  if (out.implant != null) out.implant = cleanImplant(out.implant);
  if (out.remakeCause != null && !RPT_CAUSES.includes(out.remakeCause)) out.remakeCause = "";
  for (const k of ["received", "due", "trial"]) if (out[k] && !/^\d{4}-\d{2}-\d{2}$/.test(out[k])) out[k] = "";
  if (out.units != null && out.units !== "") { const n = Number(out.units); out.units = Number.isSafeInteger(n) && n > 0 ? n : null; }
  return out;
}


/* ---------- Anlık bildirim (Web Push, RFC 8291 + VAPID) ---------- */
const b64u = {
  enc: (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
  dec: (str) => { const s = String(str).replace(/-/g, "+").replace(/_/g, "/"); const bin = atob(s + "===".slice((s.length + 3) % 4)); return Uint8Array.from(bin, (c) => c.charCodeAt(0)); }
};
const concat = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
const utf8 = (s) => new TextEncoder().encode(s);
async function hkdf(salt, ikm, info, len) {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, len * 8));
}
async function encryptPush(sub, payload) {
  const uaPublic = b64u.dec(sub.p256dh), authSecret = b64u.dec(sub.auth);
  const local = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", local.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, local.privateKey, 256));
  const ikm = await hkdf(authSecret, shared, concat(utf8("WebPush: info\0"), uaPublic, asPublic), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, utf8("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, utf8("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, concat(utf8(payload), new Uint8Array([2]))));
  const header = new Uint8Array(21); header.set(salt, 0); new DataView(header.buffer).setUint32(16, 4096); header[20] = 65;
  return concat(header, asPublic, cipher);
}
let vapidKeyCache = null;
async function vapidAuth(env, endpoint) {
  const pub = b64u.dec(env.VAPID_PUBLIC);
  if (!vapidKeyCache) vapidKeyCache = await crypto.subtle.importKey("jwk",
    { kty: "EC", crv: "P-256", d: env.VAPID_PRIVATE, x: b64u.enc(pub.slice(1, 33)), y: b64u.enc(pub.slice(33, 65)), ext: true },
    { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const head = b64u.enc(utf8(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u.enc(utf8(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: "https://orilabtr.github.io" })));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, vapidKeyCache, utf8(head + "." + body));
  return "vapid t=" + head + "." + body + "." + b64u.enc(sig) + ", k=" + env.VAPID_PUBLIC;
}
const pushEnabled = (env) => !!(env.VAPID_PUBLIC && env.VAPID_PRIVATE);
async function sendPushes(env, items) {
  if (!pushEnabled(env) || !items.length) return;
  const byOrg = new Map();
  for (const it of items) { if (!byOrg.has(it.orgId)) byOrg.set(it.orgId, []); byOrg.get(it.orgId).push(it); }
  const jobs = [];
  for (const [orgId, list] of byOrg) {
    const org = parse(await env.DB.prepare("SELECT id, data FROM orgs WHERE id = ?").bind(orgId).first());
    if (!org) continue;
    const subs = (await env.DB.prepare("SELECT p.endpoint, p.p256dh, p.auth FROM push_subs p JOIN users u ON u.id = p.userId WHERE p.orgId = ? AND coalesce(json_extract(u.data, '$.active'), 1) != 0")
      .bind(orgId).all()).results;
    if (!subs.length) continue;
    const page = org.type === "lab" ? "index.html" : "klinik.html";
    const last = list[list.length - 1];
    const msg = list.length > 1
      ? { title: "İş Nerde · " + list.length + " yeni bildirim", body: list.map((x) => x.text).join("\n").slice(0, 600), url: "./" + page }
      : { title: last.title || "İş Nerde", body: last.text.slice(0, last.long ? 2000 : 600), url: last.url || "./" + page + (last.jobId ? "#is-" + last.jobId : ""), tag: last.tag || (last.jobId ? "is-" + last.jobId : undefined) };
    const payload = JSON.stringify(msg);
    for (const sub of subs) jobs.push((async () => {
      try {
        const res = await fetch(sub.endpoint, { method: "POST", headers: {
          Authorization: await vapidAuth(env, sub.endpoint), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "86400", Urgency: "high"
        }, body: await encryptPush(sub, payload) });
        if (res.status === 404 || res.status === 410) await env.DB.prepare("DELETE FROM push_subs WHERE endpoint = ?").bind(sub.endpoint).run();
        else if (!res.ok) console.error("push failed", res.status, (await res.text()).slice(0, 200));
      } catch (e) { console.error("push error", e?.message); }
    })());
  }
  await Promise.all(jobs);
}

/* ---------- Oturum ---------- */
async function authenticate(request, env, store) {
  const header = request.headers.get("Authorization") || "";
  const t = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!/^[0-9a-f]{64}$/.test(t)) throw new ApiError("Oturum süresi doldu. Yeniden giriş yapın.", 401);
  const s = await env.DB.prepare("SELECT userId, expiresAt, lastSeen, device FROM sessions WHERE token = ?").bind(t).first();
  if (!s || s.expiresAt < now()) throw new ApiError("Oturum süresi doldu. Yeniden giriş yapın.", 401);
  const user = await store.user(s.userId);
  if (!user || user.active === false) throw new ApiError("Bu hesap kapatılmış. Laboratuvarla iletişime geçin.", 401);
  const org = await store.org(user.orgId);
  if (!org) throw new ApiError("Hesabın kuruluşu bulunamadı.", 401);
  const blocked = await blockFor(store, user, org);
  if (blocked) throw new ApiError(blocked, 401);
  // Kayan süre: her gün en fazla bir kez uzat
  const renew = new Date(Date.now() + (SESSION_DAYS - 1) * 864e5).toISOString();
  if (s.expiresAt < renew) await env.DB.prepare("UPDATE sessions SET expiresAt = ? WHERE token = ?").bind(new Date(Date.now() + SESSION_DAYS * 864e5).toISOString(), t).run();
  // Son görülme (en fazla 10 dakikada bir yazılır); eski oturumlarda cihaz bilgisi yoksa tamamlanır
  if (!s.lastSeen || s.lastSeen < new Date(Date.now() - 600e3).toISOString()) {
    const where = clientPlace(request);
    await env.DB.prepare("UPDATE sessions SET lastSeen = ?, device = coalesce(device, ?), place = ? WHERE token = ?").bind(now(), deviceLabel(request), where, t).run();
  }
  return { user, org, token: t };
}
/** Tarayıcı bilgisinden kısa cihaz adı: "iPhone · Safari" */
function deviceLabel(request) {
  const ua = request?.headers?.get("User-Agent") || "";
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? (/Mobile/.test(ua) ? "Android telefon" : "Android tablet")
    : /Windows/.test(ua) ? "Windows bilgisayar" : /Macintosh|Mac OS X/.test(ua) ? "Mac" : /CrOS/.test(ua) ? "Chromebook" : /Linux/.test(ua) ? "Linux bilgisayar" : "Bilinmeyen cihaz";
  const br = /Edg\//.test(ua) ? "Edge" : /OPR\/|Opera/.test(ua) ? "Opera" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /CriOS|Chrome\//.test(ua) ? "Chrome"
    : /FxiOS|Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "";
  return text(os + (br ? " · " + br : ""), 60);
}
/** Yaklaşık konum (şehir, ülke) — IP adresi saklanmaz */
function clientPlace(request) {
  const cf = request?.cf || {};
  return text([cf.city, cf.country].filter(Boolean).join(", "), 60) || null;
}
async function sessionId(t) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("orilab-oturum:" + t)));
  return [...h.slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function openSession(env, userId, request) {
  const t = token();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE expiresAt < ?").bind(now()),
    env.DB.prepare("INSERT INTO sessions (token, userId, expiresAt, createdAt, lastSeen, device, place) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(t, userId, new Date(Date.now() + SESSION_DAYS * 864e5).toISOString(), now(), now(), deviceLabel(request), clientPlace(request))
  ]);
  return t;
}

/* ---------- İşlem geçmişi (kim, neyi, ne zaman değiştirdi) — yalnızca laboratuvar görür ---------- */
const AUDIT_LABELS = { clinic: "Klinik", doctor: "Hekim", patientCode: "Hasta", type: "İş türü", received: "Giriş tarihi", due: "Teslim tarihi", trial: "Prova tarihi",
  owner: "Teknisyen", assistant: "Asistan", teeth: "Diş / bölge", shade: "Renk", units: "Üye", status: "Aşama", priority: "Öncelik", temporary: "Geçici protez",
  remake: "RPT", remakeCause: "RPT nedeni", impression: "Ölçü", material: "Malzeme", implant: "İmplant", price: "Fiyat", priceNote: "Fiyat notu", deliveryNote: "Teslim notu", invoiceNo: "Fatura no", paid: "Ödeme",
  notes: "Üretim notu", doctorNotes: "Hekim notu" };
const LONG_FIELDS = new Set(["notes", "doctorNotes", "implant", "priceNote", "deliveryNote"]);
function auditValue(k, v) {
  if (v == null || v === "") return "—";
  if (k === "status") return STAGE_LABELS[v] || v;
  if (k === "priority") return v === "acil" ? "Acil" : "Normal";
  if (typeof v === "boolean") return v ? "Evet" : "Hayır";
  if (["received", "due", "trial"].includes(k) && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v.slice(8, 10) + "." + v.slice(5, 7) + "." + v.slice(0, 4);
  return String(v).slice(0, 80);
}
const same = (a, b) => (a == null || a === "" || a === false ? "" : JSON.stringify(a)) === (b == null || b === "" || b === false ? "" : JSON.stringify(b));
/** İşe geçmiş kaydı ekler (son 150 kayıt tutulur). */
function audit(j, me, text) {
  if (!text) return;
  j.audit = [...(j.audit || []), { at: now(), by: me.user.name || me.org.name || "", role: me.user.role, text: String(text).slice(0, 600) }].slice(-150);
}
/** Önceki ve yeni hâl arasındaki farkları okunur metne çevirir. */
function auditDiff(before, after) {
  const out = [];
  for (const k of Object.keys(AUDIT_LABELS)) {
    if (same(before[k], after[k])) continue;
    out.push(LONG_FIELDS.has(k) ? AUDIT_LABELS[k] + " güncellendi" : AUDIT_LABELS[k] + ": " + auditValue(k, before[k]) + " → " + auditValue(k, after[k]));
  }
  return out.join(" · ");
}

/* ---------- Fiyat / cari / tahsilat yetkisi ----------
   Yönetici (admin) her şeyi görür. Yöneticinin "Admin" yaptığı laboratuvar hesapları (finance)
   fiyat listesi, cari ve tahsilatları görür. Diğer laboratuvar hesaplarına bu veriler hiç gönderilmez. */
const canFinance = (u) => !!(u && u.role === "lab" && (u.admin || u.finance));
const MONEY_KEYS = ["prices", "clinicPrices", "payments", "jobPrices"];
const JOB_MONEY = ["price", "priceNote", "paid", "invoiceNo"];
function labDataFor(user, data) {
  if (canFinance(user) || !data || typeof data !== "object") return data;
  const out = { ...data };
  for (const k of MONEY_KEYS) delete out[k];
  if (out.clinics && typeof out.clinics === "object") {
    out.clinics = Object.fromEntries(Object.entries(out.clinics).map(([k, c]) => { const { discount, ...rest } = c || {}; return [k, rest]; }));
  }
  return out;
}
const jobFor = (user, j) => { if (canFinance(user)) return j; const o = { ...j }; for (const k of JOB_MONEY) delete o[k]; return o; };

/* ---------- Kullanıcıya göre görünüm ---------- */
/** Kliniğe gönderilen iş alanları: laboratuvarın iç notu, fiyatı, teknisyeni vb. gitmez. */
const CLINIC_VIEW = ["id", "labId", "clinicOrgId", "clinic", "doctor", "patientCode", "type", "shade", "units", "teeth", "impression", "temporary", "priority", "due", "trial", "received",
  "doctorNotes", "files", "remake", "remakeOf", "remakeReason", "remakeCause", "clinicReceivedAt", "status", "history", "source", "createdAt", "updatedAt", "version", "material", "implant"];
const clinicJob = (j) => { const o = {}; for (const k of CLINIC_VIEW) if (j[k] !== undefined) o[k] = j[k]; return o; };
async function stateFor(store, me) {
  const { user, org } = me;
  const revision = await store.revision();
  if (user.role === "platform") {
    return { revision, me: publicUser(user), org: publicOrg(org), orgs: [], users: [], jobs: [], notifications: [], platform: await platformOverview(store) };
  }
  if (user.role === "lab") {
    const [orgs, users, jobs, notifications, labRow] = await Promise.all([store.orgs(), store.users(), store.jobsWhere("labId", org.id), store.notifications(org.id),
      store.db.prepare("SELECT data, updatedAt FROM lab_data WHERE labId = ?").bind(org.id).first()]);
    const labData = labRow ? { data: labDataFor(user, JSON.parse(labRow.data)), updatedAt: labRow.updatedAt } : null;
    const scope = scopeToLab(orgs, users, org.id);
    return { revision, me: publicUser(user), org: { ...publicOrg(org), legacyImport: firstLabId(orgs) === org.id }, orgs: scope.orgs.map(publicOrg), users: scope.users.map(publicUser), jobs: jobs.map((j) => jobFor(user, j)), notifications, labData };
  }
  const labs = await Promise.all((org.labIds || []).map((id) => store.org(id)));
  const [jobs, notifications] = await Promise.all([store.jobsWhere("clinicOrgId", org.id), store.notifications(org.id)]);
  return { revision, me: publicUser(user), org: publicOrg(org), orgs: [publicOrg(org), ...labs.filter(Boolean).map(publicOrg)], users: [publicUser(user)], jobs: jobs.map(clinicJob), notifications };
}

/* ---------- İşlemler ---------- */
function requireLab(me) {
  if (me.user.role !== "lab") throw new ApiError("Bu işlem için laboratuvar hesabı gerekir.", 403);
}
/** Yönetici olmayan laboratuvar çalışanı; yöneticinin veya diğer laboratuvar çalışanlarının hesabını değiştiremez. */
/** Hesap açma, şifre, hesap kapatma/silme, yedek ve içe aktarma yalnızca yönetici hesabındadır. */
function requireAdmin(me) {
  requireLab(me);
  if (!me.user.admin) throw new ApiError("Bu işlem yalnızca yönetici hesabıyla yapılabilir.", 403);
}

async function importLegacy(store, lab, list) {
  let added = 0;
  const clinics = (await store.orgs()).filter((o) => o.type === "clinic" && orgInLab(o, lab.id));
  for (const raw of Array.isArray(list) ? list.slice(0, 5000) : []) {
    if (!raw || typeof raw !== "object") continue;
    const key = raw.submissionKey ? "legacy-" + String(raw.submissionKey).slice(0, 60) : "legacy-" + (raw.id ?? "") + "-" + (raw.updatedAt || raw.received || "");
    let data;
    try { data = cleanJobInput({ ...raw, status: STAGES.has(raw.status) ? raw.status : "kabul" }); } catch { continue; }
    delete data.files;
    const clinic = clinics.find((c) => lower(c.name) === lower(raw.clinic));
    const history = Array.isArray(raw.history) && raw.history.length
      ? raw.history.filter((h) => h && STAGES.has(h.status)).slice(-60).map((h) => ({ status: h.status, at: String(h.at || raw.updatedAt || now()), by: "lab" }))
      : [{ status: data.status, at: raw.updatedAt || now(), by: "lab" }];
    const j = { ...data, labId: lab.id, clinicOrgId: clinic?.id || null, source: "lab", legacyKey: key, legacyId: raw.id ?? null, history,
      createdAt: raw.createdAt || history[0]?.at || now(), updatedAt: raw.updatedAt || now(), version: 1 };
    if (await store.insertJob(j)) added++;
  }
  return added;
}

const actions = {
  /* --- Hesaplar --- */
  async createAccount(store, me, a) {
    requireAdmin(me);
    const email = emailKey(a.email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 120) throw new ApiError("Geçerli bir e-posta girin.");
    if (await store.userByEmail(email)) throw new ApiError("Bu e-posta ile bir hesap zaten var.");
    if (String(a.password || "").length < 6) throw new ApiError("Şifre en az 6 karakter olmalı.");
    const lab = me.org;
    let orgId = lab.id;
    if (a.role === "clinic" && !planOf(lab).clinics) throw new ApiError("Bu planda klinik girişi yok; klinik hesabı açılamaz.");
    if (a.role === "clinic") {
      const name = text(norm(a.orgName), 100);
      if (!name) throw new ApiError("Klinik / hekim adını girin.");
      let clinic = findLabClinic(await store.orgs(), lab.id, name);
      if (!clinic) {
        clinic = { id: uid(), type: "clinic", name, city: "", phone: text(a.phone, 30), labIds: [lab.id], doctors: cleanDoctors(a.doctors), createdAt: now() };
        store.putOrg(clinic);
      } else if (Array.isArray(a.doctors) && a.doctors.length) {
        clinic = { ...clinic, doctors: cleanDoctors([...(clinic.doctors || []), ...a.doctors]) };
        store.putOrg(clinic);
      }
      orgId = clinic.id;
      await store.linkJobs(clinic.id, name, lab.id);
    }
    const salt = uid();
    const user = { id: uid(), role: a.role === "clinic" ? "clinic" : "lab", admin: false, active: true, name: text(norm(a.name) || norm(a.orgName), 80), email,
      phone: text(a.phone, 30), salt, passHash: await hashPassword(String(a.password), salt), orgId, createdAt: now(), createdBy: me.user.id };
    store.putUser(user);
    await store.commit();
    return publicUser(user);
  },
  async setPassword(store, me, a) {
    const target = await store.user(a.userId);
    if (!target) throw new ApiError("Hesap bulunamadı.", 404);
    if (target.id !== me.user.id) { requireAdmin(me); await requireSameLab(store, me, target); }
    if (String(a.password || "").length < 6) throw new ApiError("Şifre en az 6 karakter olmalı.");
    target.salt = uid();
    target.passHash = await hashPassword(String(a.password), target.salt);
    store.putUser(target);
    if (target.id !== me.user.id) store.pending.push(store.db.prepare("DELETE FROM sessions WHERE userId = ?").bind(target.id));
    else store.pending.push(store.db.prepare("DELETE FROM sessions WHERE userId = ? AND token <> ?").bind(target.id, me.token));
    await store.commit();
    return true;
  },
  async setFinance(store, me, a) {
    requireAdmin(me);
    const target = await store.user(a.userId);
    await requireSameLab(store, me, target);
    if (!target || target.role !== "lab") throw new ApiError("Laboratuvar hesabı bulunamadı.", 404);
    if (target.admin) throw new ApiError("Yönetici hesabı zaten her şeyi görür.");
    target.finance = !!a.finance;
    store.putUser(target);
    await store.commit();
    return publicUser(target);
  },
  async setActive(store, me, a) {
    requireAdmin(me);
    const target = await store.user(a.userId);
    await requireSameLab(store, me, target);
    if (target.id === me.user.id) throw new ApiError("Kendi hesabınızı kapatamazsınız.");
    target.active = !!a.active;
    store.putUser(target);
    if (!target.active) store.pending.push(store.db.prepare("DELETE FROM sessions WHERE userId = ?").bind(target.id));
    await store.commit();
    return true;
  },
  async deleteAccount(store, me, a) {
    requireAdmin(me);
    const target = await store.user(a.userId);
    if (!target) return true;
    await requireSameLab(store, me, target);
    if (target.id === me.user.id) throw new ApiError("Kendi hesabınızı silemezsiniz.");
    store.deleteUser(target.id);
    await store.commit();
    return true;
  },
  async importJobs(store, me, a) {
    requireAdmin(me);
    if (firstLabId(await store.orgs()) !== me.org.id) throw new ApiError("Eski kayıt aktarımı bu laboratuvara açık değil.", 403);
    const added = await importLegacy(store, me.org, a.jobs);
    await store.commit();
    return added;
  },

  /** Kliniğin hekim listesi: klinik kendi listesini, laboratuvar herhangi bir kliniğinkini düzenler. */
  async deleteFile(store, me, a, env) {
    const j = await store.job(Number(a.jobId));
    if (!canAccessJob(me, j)) throw new ApiError("İş bulunamadı.", 404);
    const f = (j.files || []).find((x) => x.key === a.key);
    if (!f) throw new ApiError("Dosya bulunamadı.", 404);
    if (me.user.role !== "lab" && f.by !== me.user.role) throw new ApiError("Laboratuvarın eklediği dosyayı silemezsiniz.", 403);
    const expected = j.version;
    j.files = j.files.filter((x) => x.key !== a.key);
    j.updatedAt = now(); j.version++;
    audit(j, me, "Dosya silindi: " + (f.name || ""));
    if (!(await store.updateJob(j, expected))) throw new ApiError("İş az önce güncellendi; yeniden deneyin.", 409);
    await store.commit();
    if (env.FILESDB && ownKey(j, a.key)) await storeDelete(env, a.key);
    return true;
  },
  /** Anlık bildirim: genel anahtar, abone ol / çık */
  async pushKey(store, me, a, env) { return { key: pushEnabled(env) ? env.VAPID_PUBLIC : "" }; },
  async pushSubscribe(store, me, a, env) {
    if (!pushEnabled(env)) throw new ApiError("Anlık bildirim sunucuda henüz açık değil.");
    const endpoint = text(a.endpoint, 1000), p256dh = text(a.keys?.p256dh, 200), auth = text(a.keys?.auth, 100);
    if (!/^https:\/\//.test(endpoint) || !p256dh || !auth) throw new ApiError("Bildirim aboneliği geçersiz.");
    await store.db.prepare("INSERT INTO push_subs (endpoint, userId, orgId, p256dh, auth, createdAt, sessionId) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET userId = excluded.userId, orgId = excluded.orgId, p256dh = excluded.p256dh, auth = excluded.auth, sessionId = excluded.sessionId")
      .bind(endpoint, me.user.id, me.org.id, p256dh, auth, now(), await sessionId(me.token)).run();
    return { ok: true };
  },
  async pushUnsubscribe(store, me, a) {
    await store.db.prepare("DELETE FROM push_subs WHERE endpoint = ? AND userId = ?").bind(text(a.endpoint, 1000), me.user.id).run();
    return { ok: true };
  },
  async pushTest(store, me) {
    store.pushReady.push({ orgId: me.org.id, jobId: null, text: "Bildirimler açık. Yeni iş ve durum değişikliklerinde bu cihaza haber verilecek." });
    return { ok: true };
  },
  /** Açık oturumlar — yalnızca yönetici görür ve kapatabilir */
  async sessions(store, me) {
    requireAdmin(me);
    const rows = (await store.db.prepare("SELECT token, userId, createdAt, lastSeen, device, place FROM sessions WHERE expiresAt > ?").bind(now()).all()).results;
    const out = [];
    for (const r of rows) {
      const u = await store.user(r.userId);
      if (!u) continue;
      const org = await store.org(u.orgId);
      if (!orgInLab(org, me.org.id)) continue; // başka laboratuvarın oturumu
      out.push({ id: await sessionId(r.token), userId: u.id, name: u.name || "", email: u.email, role: u.role, admin: !!u.admin, orgName: org?.name || "",
        device: r.device || "", place: r.place || "", createdAt: r.createdAt || "", lastSeen: r.lastSeen || "", current: r.token === me.token });
    }
    return out.sort((a, b) => (b.lastSeen || "").localeCompare(a.lastSeen || ""));
  },
  async endSession(store, me, a) {
    requireAdmin(me);
    const id = String(a.id || "");
    if (id === await sessionId(me.token)) throw new ApiError("Bu cihazdaki oturumu kapatmak için çıkış yapın.");
    const rows = (await store.db.prepare("SELECT token, userId FROM sessions").all()).results;
    for (const r of rows) {
      if (await sessionId(r.token) !== id) continue;
      await requireSameLab(store, me, await store.user(r.userId));
      await store.db.batch([store.db.prepare("DELETE FROM sessions WHERE token = ?").bind(r.token), store.db.prepare("DELETE FROM push_subs WHERE sessionId = ?").bind(id)]);
      return { ok: true };
    }
    throw new ApiError("Oturum zaten kapanmış.", 404);
  },
  ...platformActions,
  async endUserSessions(store, me, a) {
    requireAdmin(me);
    const target = await store.user(a.userId);
    await requireSameLab(store, me, target);
    if (target.id === me.user.id) {
      const mine = await sessionId(me.token);
      await store.db.batch([store.db.prepare("DELETE FROM sessions WHERE userId = ? AND token <> ?").bind(target.id, me.token),
        store.db.prepare("DELETE FROM push_subs WHERE userId = ? AND coalesce(sessionId, '') <> ?").bind(target.id, mine)]);
    } else {
      await store.db.batch([store.db.prepare("DELETE FROM sessions WHERE userId = ?").bind(target.id), store.db.prepare("DELETE FROM push_subs WHERE userId = ?").bind(target.id)]);
    }
    return { ok: true };
  },
  async backups(store, me, a, env) {
    await requireBackup(store.db, me);
    if (!env.FILESDB) return [];
    return (await env.FILESDB.prepare("SELECT day, createdAt, size, jobs FROM backups ORDER BY day DESC LIMIT 40").all()).results;
  },
  async backupNow(store, me, a, env) {
    await requireBackup(store.db, me);
    return dailyBackup(env);
  },
  async fileUsage(store, me, a, env) {
    requireLab(me);
    const r = env.FILESDB ? await env.FILESDB.prepare("SELECT COALESCE(SUM(stored), 0) AS used, COUNT(*) AS files FROM file_meta").first() : null;
    return { used: r?.used || 0, files: r?.files || 0, limit: storeLimit(env) };
  },
  async setDoctors(store, me, a) {
    let target = me.org;
    if (me.user.role === "lab") {
      target = await store.org(a.orgId);
      if (!target || target.type !== "clinic" || !(target.labIds || []).includes(me.org.id)) throw new ApiError("Klinik bulunamadı.", 404);
    } else if (a.orgId && a.orgId !== me.org.id) throw new ApiError("Bu işlem için yetkiniz yok.", 403);
    const doctors = cleanDoctors(a.doctors);
    store.putOrg({ ...target, doctors });
    await store.commit();
    return doctors;
  },
  async saveLabData(store, me, a) {
    requireLab(me);
    if (!a.data || typeof a.data !== "object" || Array.isArray(a.data)) throw new ApiError("Laboratuvar verisi okunamadı.");
    const updatedAt = now();
    // Başka cihaz bu arada kaydettiyse üzerine yazma: güncel kopyayı döndür, istemci birleştirsin
    const cur = await store.db.prepare("SELECT data, updatedAt FROM lab_data WHERE labId = ?").bind(me.org.id).first();
    if (cur && a.base !== undefined && a.base !== cur.updatedAt) return { conflict: true, data: labDataFor(me.user, JSON.parse(cur.data)), updatedAt: cur.updatedAt };
    // Normal personel klinik kartı, laboratuvar bilgisi, fiyat veya tahsilat değiştiremez: kayıt yok sayılır
    if (!canFinance(me.user)) return { updatedAt: cur?.updatedAt || null };
    let next = a.data;
    if (!canFinance(me.user)) {
      // Yetkisiz hesap fiyat / tahsilat / iskonto göremez ve değiştiremez: sunucudaki değerler korunur
      const old = cur ? JSON.parse(cur.data) : {};
      next = { ...a.data };
      for (const k of MONEY_KEYS) { if (old[k] !== undefined) next[k] = old[k]; else delete next[k]; }
      if (next.clinics && typeof next.clinics === "object") {
        next.clinics = Object.fromEntries(Object.entries(next.clinics).map(([k, c]) => {
          const { discount, ...rest } = c || {};
          const prev = old.clinics?.[k]?.discount;
          return [k, prev !== undefined ? { ...rest, discount: prev } : rest];
        }));
      }
    }
    const raw = JSON.stringify(next);
    if (raw.length > 500000) throw new ApiError("Laboratuvar verisi çok büyük.", 413);
    const res = await store.db.prepare(cur
      ? "UPDATE lab_data SET data = ?, updatedAt = ? WHERE labId = ? AND updatedAt = ?"
      : "INSERT INTO lab_data (labId, data, updatedAt) VALUES (?, ?, ?) ON CONFLICT(labId) DO NOTHING")
      .bind(...(cur ? [raw, updatedAt, me.org.id, cur.updatedAt] : [me.org.id, raw, updatedAt])).run();
    if (!res.meta.changes) {
      const now2 = await store.db.prepare("SELECT data, updatedAt FROM lab_data WHERE labId = ?").bind(me.org.id).first();
      return { conflict: true, data: now2 ? labDataFor(me.user, JSON.parse(now2.data)) : {}, updatedAt: now2?.updatedAt || null };
    }
    await store.commit();
    return { updatedAt };
  },

  /* --- Bildirimler --- */
  async markRead(store, me, a) {
    store.markRead(me.org.id, a.id || null);
    await store.commit();
    return true;
  },

  /* --- Laboratuvar işleri --- */
  async createJobByLab(store, me, a) {
    requireLab(me);
    const data = cleanJobInput(a.data);
    delete data.files;
    if (!canFinance(me.user)) for (const k of JOB_MONEY) delete data[k];
    const clinic = (await store.orgs()).find((o) => o.type === "clinic" && (o.labIds || []).includes(me.org.id) && lower(o.name) === lower(data.clinic));
    const status = data.status || "kabul";
    const sub = /^[\w-]{6,80}$/.test(String(a.data?.submissionKey || "")) ? "sub-" + a.data.submissionKey : null;
    const j = { ...data, status, labId: me.org.id, clinicOrgId: clinic?.id || null, source: "lab", legacyKey: sub, history: [{ status, at: now(), by: "lab" }], createdAt: now(), updatedAt: now(), version: 1 };
    audit(j, me, "İş kaydı oluşturuldu (" + (STAGE_LABELS[status] || status) + ")");
    if (!(await store.insertJob(j))) {
      // Aynı form iki kez gönderildi: ilk kaydı döndür
      const row = await store.db.prepare("SELECT id, data FROM jobs WHERE legacyKey = ?").bind(sub).first();
      if (row) return jobFor(me.user, { ...JSON.parse(row.data), id: row.id });
      throw new ApiError("İş kaydedilemedi; yeniden deneyin.");
    }
    if (clinic) store.notify(clinic.id, j.id, "Laboratuvar işinizi kaydetti: " + stageMessage(j));
    await store.commit();
    return jobFor(me.user, j);
  },
  async updateJobByLab(store, me, a) {
    requireLab(me);
    const j = await store.job(a.id);
    if (!j || j.labId !== me.org.id) throw new ApiError("Bu iş kaydı artık mevcut değil.", 404);
    const patch = a.patch || {};
    if (patch.version != null && Number(patch.version) !== j.version) throw new ApiError("Bu kayıt başka bir cihazda güncellendi. Son sürümü görmek için kapatıp yeniden açın.", 409);
    const data = cleanJobInput(patch);
    delete data.files; // dosyalar yalnızca yükleme/silme ile değişir
    if (!canFinance(me.user)) for (const k of JOB_MONEY) delete data[k];
    const prev = j.status;
    const prevClinic = j.clinic;
    const expected = j.version;
    const before = { ...j };
    Object.assign(j, data, { updatedAt: now(), version: j.version + 1 });
    audit(j, me, auditDiff(before, j));
    if (prev !== j.status) j.history = [...(j.history || []), { status: j.status, at: now(), by: "lab" }].slice(-80);
    if (!j.clinicOrgId || (data.clinic !== undefined && lower(data.clinic) !== lower(prevClinic))) {
      const clinic = (await store.orgs()).find((o) => o.type === "clinic" && (o.labIds || []).includes(me.org.id) && lower(o.name) === lower(j.clinic));
      j.clinicOrgId = clinic?.id || null;
    }
    if (!(await store.updateJob(j, expected))) throw new ApiError("Bu kayıt başka bir cihazda güncellendi. Son sürümü görmek için kapatıp yeniden açın.", 409);
    if (prev !== j.status && j.clinicOrgId) store.notify(j.clinicOrgId, j.id, stageMessage(j));
    await store.commit();
    return jobFor(me.user, j);
  },
  async deleteJobByLab(store, me, a, env) {
    requireLab(me);
    const j = await store.job(a.id);
    if (!j || j.labId !== me.org.id) throw new ApiError("Bu iş kaydı artık mevcut değil.", 404);
    if (a.version != null && Number(a.version) !== j.version) throw new ApiError("Bu kayıt güncellendi.", 409);
    store.deleteJob(j.id);
    await store.commit();
    await purgeFiles(env, j);
    return true;
  },

  /* --- Klinik işleri --- */
  async createJobByClinic(store, me, a) {
    if (me.user.role !== "clinic") throw new ApiError("Bu işlem klinik hesabı içindir.", 403);
    const labId = (me.org.labIds || [])[0];
    if (!labId) throw new ApiError("Hesabınız bir laboratuvara bağlı değil.");
    const input = cleanJobInput(a.data);
    const data = {};
    for (const k of ["doctor", "patientCode", "type", "shade", "units", "teeth", "impression", "priority", "due", "trial", "temporary", "doctorNotes", "material", "implant"]) if (input[k] !== undefined) data[k] = input[k];
    data.priority = data.priority === "acil" ? "acil" : "";
    if (input.remake === true) { data.remake = true; if (input.remakeCause) data.remakeCause = input.remakeCause; } // hekim RPT işaretledi
    const j = { ...data, labId, clinicOrgId: me.org.id, clinic: me.org.name, source: "clinic", status: "talep", owner: "", assistant: "", notes: "",
      received: now().slice(0, 10), history: [{ status: "talep", at: now(), by: "clinic", name: me.user.name }], createdAt: now(), updatedAt: now(), version: 1 };
    audit(j, me, "Klinik portaldan iş gönderdi" + (j.remake ? " (RPT)" : ""));
    await store.insertJob(j);
    // Yeni hekim adı kliniğin hekim listesine eklenir
    if (j.doctor) {
      const doctors = cleanDoctors([...(me.org.doctors || []), j.doctor]);
      if (doctors.length !== (me.org.doctors || []).length) store.putOrg({ ...me.org, doctors });
    }
    store.notify(labId, j.id, (j.priority === "acil" ? "ACİL · " : "") + me.org.name + (j.doctor ? " (" + j.doctor + ")" : "") + " yeni iş gönderdi: " + (j.patientCode || "") + " · " + (j.type || ""));
    await store.commit();
    return j;
  },
  async clinicAction(store, me, a, env) {
    if (me.user.role !== "clinic") throw new ApiError("Bu işlem klinik hesabı içindir.", 403);
    const j = await store.job(a.id);
    if (!j || j.clinicOrgId !== me.org.id) throw new ApiError("İş bulunamadı.", 404);
    const note = text(a.note, 1000);
    const userName = me.user.name;
    const stamp = new Date().toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Istanbul" });
    const addNote = (t) => { j.doctorNotes = [j.doctorNotes, "[" + stamp + " · " + (userName || "Klinik") + "] " + t].filter(Boolean).join("\n").slice(-6000); };
    let message = "";
    const expected = j.version;
    const PROVA = ["prova", "gecici_prova", "gecici_goruldu"];
    if ((a.action === "approve" || a.action === "revise") && !PROVA.includes(j.status)) throw new ApiError("Bu iş şu an prova aşamasında değil.");
    if (a.action === "received" && !["hazir", "teslim"].includes(j.status)) throw new ApiError("İş henüz teslime hazır değil.");
    if (a.action === "approve") {
      const next = j.temporary && ["gecici_prova", "gecici_goruldu"].includes(j.status) ? "hekim_onay" : "uretim";
      addNote("Prova onaylandı." + (note ? " " + note : ""));
      j.status = next;
      j.history = [...(j.history || []), { status: next, at: now(), by: "clinic", name: userName }];
      message = "prova onaylandı";
    } else if (a.action === "revise") {
      const next = j.temporary && ["gecici_prova", "gecici_goruldu"].includes(j.status) ? "gecici_duzeltme" : "uretim";
      addNote("Düzeltme istendi: " + (note || "-"));
      j.status = next;
      j.history = [...(j.history || []), { status: next, at: now(), by: "clinic", name: userName }];
      message = "düzeltme istedi";
    } else if (a.action === "received") {
      j.clinicReceivedAt = now();
      if (note) addNote("Teslim alındı: " + note);
      message = "teslim aldığını onayladı";
    } else if (a.action === "note") {
      if (!note) throw new ApiError("Not boş olamaz.");
      addNote(note);
      message = "not ekledi";
    } else if (a.action === "remake") {
      if (j.status !== "teslim") throw new ApiError("Yeniden yapım yalnızca teslim edilen işler için istenebilir.");
      if (!note) throw new ApiError("Yeniden yapım nedenini yazın.");
      const pick = ["doctor", "patientCode", "type", "shade", "units", "teeth", "impression", "temporary"];
      const copy = Object.fromEntries(pick.filter((k) => j[k] != null).map((k) => [k, j[k]]));
      const r = { ...copy, labId: j.labId, clinicOrgId: j.clinicOrgId, clinic: j.clinic, source: "clinic", status: "talep", remake: true, remakeOf: j.id,
        remakeReason: note, remakeCause: RPT_CAUSES.includes(a.cause) ? a.cause : "", priority: a.urgent ? "acil" : "", owner: "", assistant: "", notes: "", doctorNotes: "[" + stamp + " · " + (userName || "Klinik") + "] Yeniden yapım (#" + j.id + "): " + note,
        received: now().slice(0, 10), history: [{ status: "talep", at: now(), by: "clinic", name: userName }], createdAt: now(), updatedAt: now(), version: 1 };
      audit(r, me, "Klinik RPT istedi (önceki iş #" + j.id + "): " + note);
      await store.insertJob(r);
      store.notify(j.labId, r.id, (r.priority === "acil" ? "ACİL · " : "") + j.clinic + " yeniden yapım istedi (#" + j.id + "): " + (j.patientCode || "") + " · " + (j.type || "") + " — " + note);
      await store.commit();
      return r;
    } else if (a.action === "cancel") {
      if (j.status !== "talep") throw new ApiError("Laboratuvar kabul ettikten sonra iş iptal edilemez; laboratuvarı arayın.");
      const del = await store.db.prepare("DELETE FROM jobs WHERE id = ? AND version = ? AND json_extract(data, '$.status') = 'talep'").bind(j.id, j.version).run();
      if (!del.meta.changes) throw new ApiError("Laboratuvar işi az önce kabul etti; iptal için laboratuvarı arayın.", 409);
      store.pending.push(store.db.prepare("DELETE FROM notifications WHERE jobId = ?").bind(j.id));
      store.notify(j.labId, null, j.clinic + " talebini geri çekti: " + (j.patientCode || "") + " · " + (j.type || ""));
      await store.commit();
      await purgeFiles(env, j);
      return null;
    } else throw new ApiError("Bilinmeyen işlem.");
    j.updatedAt = now();
    j.version++;
    audit(j, me, "Klinik " + message + (note ? ": " + note : ""));
    if (!(await store.updateJob(j, expected))) throw new ApiError("İş az önce güncellendi; yeniden deneyin.", 409);
    store.notify(j.labId, j.id, j.clinic + " " + message + ": " + (j.patientCode || "") + " · " + (j.type || "") + (note ? " — " + note : ""));
    await store.commit();
    return j;
  }
};

/* ---------- HTTP ---------- */
function allowedOrigin(request, env) {
  const origin = request.headers.get("Origin") || "";
  const list = String(env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  return list.includes(origin) ? origin : "";
}
function respond(body, status, origin, extra = {}) {
  const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...extra };
  if (origin) Object.assign(headers, { "Access-Control-Allow-Origin": origin, "Access-Control-Expose-Headers": "ETag", Vary: "Origin" });
  return new Response(body == null ? null : JSON.stringify(body), { status, headers });
}
async function readBody(request) {
  const raw = await request.text();
  if (raw.length > MAX_BODY) throw new ApiError("Gönderilen veri çok büyük.", 413);
  if (!raw) return {};
  try { const v = JSON.parse(raw); return v && typeof v === "object" ? v : {}; } catch { throw new ApiError("İstek okunamadı."); }
}

// Hatalı girişte ceza/kilit yok; yalnızca kaba deneme saldırılarını yavaşlatan kısa bir bekleme var.
const failDelay = () => new Promise((r) => setTimeout(r, 700));

async function handle(request, env, path, ctx) {
  const store = new Store(env.DB);
  try { return await route(request, env, path, store); }
  finally { if (store.pushReady.length && ctx) ctx.waitUntil(sendPushes(env, store.pushReady).catch((e) => console.error("push batch failed", e?.message))); }
}
async function route(request, env, path, store) {
  const method = request.method;

  if (path === "/api/status" && method === "GET") {
    return { needsSetup: !(await store.labOrg()) };
  }

  if (path === "/api/setup" && method === "POST") {
    const a = await readBody(request);
    if (await store.labOrg()) throw new ApiError("Kurulum zaten yapılmış. Giriş yapın.", 409);
    const email = emailKey(a.email);
    if (!norm(a.orgName) || !norm(a.name)) throw new ApiError("Laboratuvar ve yetkili adını girin.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new ApiError("Geçerli bir e-posta girin.");
    if (String(a.password || "").length < 8) throw new ApiError("Yönetici şifresi en az 8 karakter olmalı.");
    const lab = { id: uid(), type: "lab", name: text(norm(a.orgName), 100), city: text(a.city, 60), phone: text(a.phone, 30), createdAt: now() };
    const salt = uid();
    const user = { id: uid(), role: "lab", admin: true, active: true, name: text(norm(a.name), 80), email, phone: text(a.phone, 30), salt,
      passHash: await hashPassword(String(a.password), salt), orgId: lab.id, createdAt: now() };
    // Aynı anda iki kurulum yarışını önlemek için laboratuvar kaydı koşullu eklenir
    const res = await env.DB.prepare("INSERT INTO orgs (id, type, data) SELECT ?, 'lab', ? WHERE NOT EXISTS (SELECT 1 FROM orgs WHERE type = 'lab')")
      .bind(lab.id, JSON.stringify((({ id, ...d }) => d)(lab))).run();
    if (!res.meta.changes) throw new ApiError("Kurulum zaten yapılmış. Giriş yapın.", 409);
    store.putUser(user);
    await store.commit();
    // Eski sunucudaki kayıtları getir (başarısız olursa Ayarlar'dan tekrar denenebilir)
    let imported = 0;
    if (env.LEGACY_BACKUP_URL) {
      try {
        const r = await fetch(env.LEGACY_BACKUP_URL, { signal: AbortSignal.timeout(15000) });
        if (r.ok) { const b = await r.json(); imported = await importLegacy(store, lab, b.jobs); await store.commit(); }
      } catch (e) { console.error("legacy import failed", e?.message); }
    }
    const t = await openSession(env, user.id, request);
    const me = { user, org: lab, token: t };
    return { token: t, imported, state: await stateFor(store, me) };
  }

  if (path === "/api/plans" && method === "GET") {
    return { plans: (await platformPlans(store)).map(({ id, name, clinics, monthly, yearly }) => ({ id, name, clinics, monthly, yearly })) };
  }
  if (path === "/api/contact" && method === "POST") {
    const c = cleanContact(await readBody(request));
    if (!c) return { ok: true };
    const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM contact_messages WHERE at > ?").bind(new Date(Date.now() - 3600e3).toISOString()).first();
    if (Number(recent?.n || 0) >= 30) throw new ApiError("Şu an çok fazla mesaj var; biraz sonra yeniden deneyin.", 429);
    await env.DB.prepare("INSERT INTO contact_messages (id, at, done, data) VALUES (?, ?, 0, ?)").bind(uid(), now(), JSON.stringify(c)).run();
    return { ok: true };
  }

  if (path === "/api/login" && method === "POST") {
    const a = await readBody(request);
    const email = emailKey(a.email);
    const user = await store.userByEmail(email);
    const pass = String(a.password || "");
    let ok = user && safeEqual(user.passHash, await hashPassword(pass, user.salt));
    // Otomatik doldurma / kopyala-yapıştır baştaki-sondaki boşluğu eklediyse onu da dene
    if (!ok && user && pass.trim() !== pass) ok = safeEqual(user.passHash, await hashPassword(pass.trim(), user.salt));
    if (!ok) { if (!user) await hashPassword(pass, "orilab-yok"); await failDelay(); throw new ApiError("E-posta veya şifre hatalı.", 401); }
    if (user.active === false) throw new ApiError("Bu hesap kapatılmış. Laboratuvarla iletişime geçin.", 403);
    const org = await store.org(user.orgId);
    if (!org) throw new ApiError("Hesabın kuruluşu bulunamadı. Laboratuvarla iletişime geçin.", 403);
    const blocked = await blockFor(store, user, org);
    if (blocked) throw new ApiError(blocked, 403);
    const t = await openSession(env, user.id, request);
    return { token: t, state: await stateFor(store, { user, org, token: t }) };
  }

  const me = await authenticate(request, env, store);

  if (path === "/api/logout" && method === "POST") {
    await env.DB.prepare("DELETE FROM sessions WHERE token = ?").bind(me.token).run();
    const a = await readBody(request).catch(() => ({}));
    if (a.pushEndpoint) await env.DB.prepare("DELETE FROM push_subs WHERE endpoint = ? AND userId = ?").bind(text(a.pushEndpoint, 1000), me.user.id).run();
    return { ok: true };
  }
  if (path === "/api/state" && method === "GET") {
    const rev = await store.revision();
    const etag = '"r' + rev + "-" + me.user.id.slice(0, 8) + '"';
    if (request.headers.get("If-None-Match") === etag) return { __status: 304, __etag: etag };
    const state = await stateFor(store, me);
    return { ...state, __etag: etag };
  }
  if (path.startsWith("/api/backups/") && method === "GET") return downloadBackup(env, me, path.slice(13));
  if (path === "/api/files/upload" && method === "POST") return uploadFile(request, env, store, me, new URL(request.url));
  if (path.startsWith("/api/files/") && method === "GET") return downloadFile(env, store, me, decodeSafe(path.slice(11)));
  const m = /^\/api\/call\/([a-zA-Z]+)$/.exec(path);
  if (m && method === "POST" && Object.hasOwn(actions, m[1])) {
    const a = await readBody(request);
    const result = await actions[m[1]](store, me, a, env);
    // Değişiklik sonrası güncel kullanıcı ve görünüm
    const fresh = { ...me, user: (await store.user(me.user.id)) || me.user, org: (await store.org(me.org.id)) || me.org };
    return { result, state: await stateFor(store, fresh) };
  }
  throw new ApiError("Bulunamadı.", 404);
}

export default {
  /** Her gece otomatik yedek (wrangler.jsonc → triggers.crons) */
  async scheduled(event, env, ctx) {
    if (event.cron === MORNING_CRON) ctx.waitUntil(morningDigest(env).then((r) => console.log("morning digest", JSON.stringify(r))).catch((e) => console.error("morning digest failed", e?.message)));
    else ctx.waitUntil(dailyBackup(env).catch((e) => console.error("backup failed", e?.message)));
  },
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    const origin = allowedOrigin(request, env);
    if (request.method === "OPTIONS") {
      if (!origin) return new Response(null, { status: 403 });
      return new Response(null, { status: 204, headers: {
        "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization, If-None-Match, X-File-Name", "Access-Control-Max-Age": "86400", Vary: "Origin"
      } });
    }
    if (!pathname.startsWith("/api/")) return new Response("İş Nerde API", { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    // Tarayıcıdan gelen yazma isteklerinde yalnızca izinli siteler
    if (request.method === "POST" && request.headers.get("Origin") && !origin) return respond({ error: "Bu siteden erişime izin verilmiyor." }, 403, "");
    try {
      const out = await handle(request, env, pathname, ctx);
      if (out instanceof Response) {
        if (origin) { out.headers.set("Access-Control-Allow-Origin", origin); out.headers.set("Access-Control-Expose-Headers", "Content-Disposition"); out.headers.set("Vary", "Origin"); }
        return out;
      }
      if (out && out.__status === 304) return new Response(null, { status: 304, headers: { ETag: out.__etag, ...(origin ? { "Access-Control-Allow-Origin": origin, "Access-Control-Expose-Headers": "ETag", Vary: "Origin" } : {}) } });
      const extra = {};
      if (out && out.__etag) { extra.ETag = out.__etag; delete out.__etag; }
      return respond(out, 200, origin, extra);
    } catch (error) {
      if (error instanceof ApiError) return respond({ error: error.message }, error.status, origin);
      console.error("request failed", error?.stack || error?.message);
      return respond({ error: "Sunucuya şu anda ulaşılamıyor. Lütfen tekrar deneyin." }, 500, origin);
    }
  }
};
