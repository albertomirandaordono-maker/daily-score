// Daily Score: cálculo del score, objetivos y rachas.
// Lo usa la app y también el aviso diario de GitHub Actions (por eso no toca la página).
(function (root) {
'use strict';
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return ymd(d); };
const wday = s => parseD(s).getDay(); // 0 = domingo
const monday = s => addDays(s, -((wday(s) + 6) % 7));
const r1 = x => Math.round(x * 10) / 10;

const DEFAULT_SET = {
  // Valores genéricos: el perfil real (fecha de nacimiento, estatura, peso objetivo, niños) está en los datos privados.
  upd: 0, sex: 'm', birth: '1990-01-01', height: 175, act: 1.2, wTarget: 65,
  stepsWk: 8000, stepsWe: 10000, studyMin: 30, studyMinWk: 15, studyDays: [0, 6],
  kcalMin: 1600, protKg: 1.6, cokeWeek: 1000,
  kids: [],
  sound: true, anim: true,
  // Doomscrolling: X, Instagram y Reddit entre doomStart y doomEnd (horas); cuenta en Hábitos desde doomFrom
  doomFrom: '2026-12-28', doomStart: 0, doomEnd: 8
};

// Zonas de peso (de arriba abajo), relativas al peso objetivo (set.wTarget). pts = parte de los 20 puntos; def = kcal sobre el gasto.
const ZONE_DEF = [
  { k: 'danger', off: 3.5, gt: false, name: 'Peligro', pts: 0, def: -500, col: '#B23A3A', bg: '#F4D9D6' },
  { k: 'horr', off: 3, gt: true, name: 'Horrible', pts: 0.2, def: -350, col: '#C4642A', bg: '#F8E2CF' },
  { k: 'alto', off: 2.5, gt: true, name: 'Un poco alto', pts: 0.35, def: -350, col: '#BE7826', bg: '#F8E8CF' },
  { k: 'reg', off: 1.5, gt: true, name: 'Regular', pts: 0.5, def: -300, col: '#B08A1E', bg: '#F7EDCC' },
  { k: 'ok', off: 0.5, gt: true, name: 'OK', pts: 0.85, def: -200, col: '#3E8F70', bg: '#DDEEE6' },
  { k: 'perf', off: 0, gt: false, name: 'Perfecto', pts: 1, def: 0, col: '#1F7A5C', bg: '#CFE6DC' },
  { k: 'low', off: null, gt: false, name: 'Bien, pero sube un poco', pts: 0.8, def: 150, col: '#3F6A96', bg: '#DCE7F2' }
];
const zonesFor = t => ZONE_DEF.map(z => Object.assign({}, z, { min: z.off == null ? -1 : t + z.off }));
const ZONES = zonesFor(DEFAULT_SET.wTarget);
function zone(w, s) {
  if (w == null) return null;
  const zs = zonesFor((s && +s.wTarget) || DEFAULT_SET.wTarget);
  for (const z of zs) if (z.gt ? w > z.min : w >= z.min) return z;
  return zs[zs.length - 1];
}

const TIERS = [
  { k: 'skull', min: 0, name: 'Día flojo', col: '#B23A3A', bg: '#F6DCDC' },
  { k: 'meh', min: 51, name: 'Por los pelos', col: '#9A6312', bg: '#FBF0DC' },
  { k: 'good', min: 66, name: 'Buen día', col: '#2F7A6E', bg: '#E3EFEC' },
  { k: 'great', min: 81, name: '¡Gran día!', col: '#2E64A8', bg: '#E1EAF6' },
  { k: 'exc', min: 91, name: 'Excelente', col: '#6B737E', bg: '#ECEEF1' },
  { k: 'epic', min: 100, name: '¡APOTEÓSICO!', col: '#8A6A12', bg: '#F7EBC4' }
];
const tier = s => { let t = TIERS[0]; for (const x of TIERS) if (s >= x.min) t = x; return t; };

const MEALS = [['des', 'Desayuno'], ['com', 'Comida'], ['mer', 'Merienda'], ['cen', 'Cena'], ['sna', 'Snacks']];
const NUTS = ['kcal', 'p', 'c', 'su', 'f', 'fi', 'sa', 'fe'];

const S = data => Object.assign({}, DEFAULT_SET, data.set || {});
const day = (data, d) => (data.days && data.days[d]) || null;

function age(birth, d) {
  const b = parseD(birth), x = parseD(d);
  let a = x.getFullYear() - b.getFullYear();
  if (x.getMonth() < b.getMonth() || (x.getMonth() === b.getMonth() && x.getDate() < b.getDate())) a--;
  return a;
}
// Último peso en los 3 días anteriores (o el mismo día)
function weightOn(data, d, back = 3) {
  for (let i = 0; i <= back; i++) { const x = day(data, addDays(d, -i)); if (x && x.w) return { w: x.w, d: addDays(d, -i) }; }
  return null;
}
// Media de 7 días; si no hay pesos esa semana, el último conocido
function avg7(data, d) {
  const ws = [];
  for (let i = 0; i < 7; i++) { const x = day(data, addDays(d, -i)); if (x && x.w) ws.push(x.w); }
  if (ws.length) return ws.reduce((a, b) => a + b, 0) / ws.length;
  const keys = Object.keys(data.days || {}).filter(k => k <= d && data.days[k].w).sort();
  return keys.length ? data.days[keys[keys.length - 1]].w : null;
}
const isWeekend = d => { const w = wday(d); return w === 0 || w === 6; };
const stepsGoal = (data, d) => { const s = S(data); return isWeekend(d) ? s.stepsWe : s.stepsWk; };
const isStudyDay = (data, d) => S(data).studyDays.includes(wday(d));
// Objetivo de estudio del día: fin de semana (studyMin) o entre semana (studyMinWk)
const studyGoal = (data, d) => { const s = S(data), w = wday(d); return (w === 0 || w === 6) ? s.studyMin : (s.studyMinWk || s.studyMin); };

function tdee(data, d, steps) {
  const s = S(data), w = avg7(data, d) || (+s.wTarget || DEFAULT_SET.wTarget) + 2.5;
  const bmr = 10 * w + 6.25 * s.height - 5 * age(s.birth, d) + (s.sex === 'f' ? -161 : 5);
  return bmr * s.act + Math.max(0, steps - 3000) * 0.04;
}
function targets(data, d) {
  const s = S(data), x = day(data, d) || {};
  const steps = x.steps != null ? x.steps : stepsGoal(data, d);
  const w = avg7(data, d) || (+s.wTarget || DEFAULT_SET.wTarget) + 2.5, z = zone(w, s);
  const gasto = tdee(data, d, steps);
  const kcal = Math.max(s.kcalMin, Math.round((gasto + z.def) / 10) * 10);
  const p = Math.round(s.protKg * w);
  const f = Math.round(kcal * 0.3 / 9);
  const c = Math.max(0, Math.round((kcal - p * 4 - f * 9) / 4));
  return { kcal, gasto: Math.round(gasto), def: z.def, zone: z, w, steps, p, f, c, su: null, ad: 40, fi: 30, sa: 5, fe: 8 };
}
// Azúcar añadido (el del límite de 40 g): azúcar, miel, siropes, zumos, dulces y refrescos.
// El de la fruta entera, la leche, el yogur natural y las verduras no cuenta.
// Si un alimento no lo trae apuntado (los antiguos), se estima por su nombre.
const SUG_ADD = /az[uú]car|azucarad|condensad|kopi|\bteh\b|milo|kaya|miel|mermelada|confitur|chocolat|nutella|cacao|kit ?kat|galleta|cookie|biscuit|pastel|tarta|bizcocho|helado|bollo|croissant|magdalena|donut|brownie|caramel|sirope|syrup|zumo|juice|batido|smoothie|refresco|coca|fanta|sprite|soda|t[eé] (helado|fr[ií]o)|bubble|boba|dulce|sweet|kuih|ondeh|cereales|muesli|granola|barrita|yogur (de sabor|de fresa|con)|natillas|flan|ketchup|teriyaki|char ?siu|kecap|hoisin|sweet|salsa barbacoa/i;
const SUG_NAT = /fruta|manzana|pera\b|kiwi|pl[aá]tano|banana|naranja|mandarina|uva|fresa|frambuesa|ar[aá]ndano|mango|papaya|guayaba|pi[nñ]a|sand[ií]a|mel[oó]n|cereza|melocot[oó]n|albaricoque|ciruela|higo|d[aá]til|pasas|lichi|longan|pomelo|leche|latte|yogur|queso|huevo|tomate|verdura|ensalada|lechuga|br[oó]coli|zanahoria|cebolla|pimiento|calabac|berenjena|espinaca|col\b|pepino|jud[ií]a|guisante|champi|seta|shiitake|kangkong|bok choy|choy sum|patata|boniato|arroz|pasta|fideo|pan\b|tostada|avena|lenteja|garbanzo|alubia|tofu|pollo|cerdo|lomo|ternera|carne|pescado|salm[oó]n|at[uú]n|gamba|marisco|jam[oó]n|aguacate|almendra|nuez|nueces|cacahuete|aceite|mantequilla|hielo|agua|caf[eé]|t[eé]\b|espresso/i;
function adPer(name, per) { if (per && per.ad != null) return +per.ad || 0; return SUG_ADD.test(name || '') ? (+(per && per.su) || 0) : SUG_NAT.test(name || '') ? 0 : (+(per && per.su) || 0); }
function adOf(it) { if (!it) return 0; if (it.ad != null) return +it.ad || 0; return adPer(it.name, { su: it.su }); }
function totals(x) {
  const t = { kcal: 0, p: 0, c: 0, su: 0, ad: 0, f: 0, fi: 0, sa: 0, fe: 0, n: 0, feN: 0 };
  if (!x || !x.meals) return t;
  for (const [k] of MEALS) for (const it of x.meals[k] || []) { t.n++; if (it.fe != null) t.feN++; for (const n of NUTS) t[n] += +it[n] || 0; t.ad += adOf(it); }
  return t;
}
function weekCoke(data, d) {
  let tot = 0, m = monday(d);
  for (let i = 0; ; i++) { const k = addDays(m, i); if (k > d) break; const x = day(data, k); if (x && x.h) tot += +x.h.k || 0; }
  return tot;
}
const studyMin = x => (x && x.st || []).reduce((a, e) => a + (+e.min || 0), 0);

// Puntos de cada área (v = 0..1, o null si no hay datos ese día)
function areas(data, d) {
  const x = day(data, d) || {}, s = S(data), tg = targets(data, d), study = isStudyDay(data, d);
  const k = study ? 0.8 : 1, out = [];
  // Comida
  const t = totals(x);
  let fv = null;
  if (t.n) {
    const diff = t.kcal - tg.kcal, ad = Math.abs(diff);
    const ks = ad <= 100 ? 1 : Math.max(0, 1 - (ad - 100) / (diff > 0 ? 500 : 700));
    fv = 0.85 * ks + 0.15 * Math.min(1, t.p / tg.p);
  }
  out.push({ k: 'food', name: 'Comida', w: 30 * k, v: fv, t, tg });
  // Pasos
  const sg = stepsGoal(data, d);
  out.push({ k: 'steps', name: 'Pasos', w: 30 * k, v: x.steps != null ? Math.min(1, x.steps / sg) : null, steps: x.steps, goal: sg });
  // Hábitos
  let hv = null, hp = null;
  const dmOn = doomOn(data, d), dm = dmOn ? doomMin(data, x) : null, dv = dmOn ? doomV(dm) : null;
  if (x.h) {
    const te = +x.h.t || 0, co = coffee(x.h), ck = +x.h.k || 0, wk = weekCoke(data, d);
    const tv = te >= 2 ? 1 : te === 1 ? 0.7 : 0;
    const cv = Math.round(coffeeV(co) * 100) / 100;
    const kv = ck === 0 ? 1 : wk <= s.cokeWeek ? 0.6 : 0;
    hv = dmOn ? (tv + cv + kv + dv) / 4 : (tv + cv + kv) / 3; hp = { tv, cv, kv, wk, dv, dm };
  } else if (dmOn && x.dm && x.dm.length) { hv = dv; hp = { dv, dm }; }
  out.push({ k: 'habits', name: 'Hábitos', w: 20 * k, v: hv, hp });
  // Peso
  const wo = weightOn(data, d), z = wo ? zone(wo.w, S(data)) : null;
  out.push({ k: 'weight', name: 'Peso', w: 20 * k, v: z ? z.pts : null, wo, z, avg: avg7(data, d) });
  // Estudio (solo los días de estudio; cuenta como 0 si no estudias)
  if (study) out.push({ k: 'study', name: 'Estudio', w: 20, v: Math.min(1, studyMin(x) / studyGoal(data, d)), min: studyMin(x), goal: studyGoal(data, d) });
  // Puntos visibles, repartiendo los de las áreas sin datos
  const tw = out.filter(a => a.v != null).reduce((a, b) => a + b.w, 0);
  for (const a of out) { a.max = a.v != null && tw ? Math.round(a.w * 100 / tw) : null; a.pts = a.v != null && tw ? Math.round(a.w * a.v * 100 / tw) : null; }
  return out;
}
// Un día cuenta solo si tiene algún dato propio (no basta con el peso de días anteriores)
function hasData(x) {
  return !!(x && (x.w || x.steps != null || x.h || (x.st && x.st.length) || totals(x).n || x.mood));
}
// Bonus de pasos (encima de los 100): +3 si pasas el objetivo en más de 3000; +5 desde 15.000.
// Premios: «15k en un día» (> 15.000) y medalla «Usain Bolt» (> 20.000).
function stepsBonus(data, d) {
  const x = day(data, d);
  if (!x || x.steps == null) return 0;
  if (x.steps > 15000) return 5;
  if (x.steps > stepsGoal(data, d) + 3000) return 3;
  return 0;
}
const stepsAward = n => n == null ? null : n > 20000 ? 'bolt' : n > 15000 ? '15k' : null;
function dayScore(data, d) {
  if (!hasData(day(data, d))) return null;
  const as = areas(data, d), have = as.filter(a => a.v != null);
  if (!have.length) return null;
  const tw = have.reduce((a, b) => a + b.w, 0);
  return Math.round(have.reduce((a, b) => a + b.w * b.v, 0) * 100 / tw) + stepsBonus(data, d);
}
function rangeScore(data, from, to, withBonus) {
  const days = [];
  for (let k = from; k <= to; k = addDays(k, 1)) { const x = day(data, k); days.push({ d: k, s: dayScore(data, k), vac: !!(x && x.vac) }); }
  const c = days.filter(x => x.s != null && !x.vac);
  if (!c.length) return { days, avg: null, bonus: 0, n: 0 };
  let avg = c.reduce((a, b) => a + b.s, 0) / c.length, bonus = 0;
  if (withBonus && c.length >= 5 && Math.min(...c.map(x => x.s)) >= 60) bonus = 5;
  return { days, avg: Math.min(100, Math.round(avg + bonus)), raw: Math.round(avg), bonus, n: c.length };
}
const weekScore = (data, d) => { const m = monday(d); return rangeScore(data, m, addDays(m, 6), true); };
function monthScore(data, d) {
  const x = parseD(d), from = ymd(new Date(x.getFullYear(), x.getMonth(), 1)), to = ymd(new Date(x.getFullYear(), x.getMonth() + 1, 0));
  return rangeScore(data, from, to, false);
}
// Racha que termina en d (si d aún no tiene datos, empieza el día anterior) y récord
function streak(data, d, ok) {
  let n = 0, k = d;
  const x0 = day(data, d);
  if (!(x0 && x0.h)) k = addDays(d, -1);
  for (;;) { const x = day(data, k); if (x && x.h && ok(x.h)) { n++; k = addDays(k, -1); } else break; }
  let best = 0, cur = 0, prev = null;
  for (const key of Object.keys(data.days || {}).sort()) {
    const x = data.days[key];
    if (x.h && ok(x.h)) { cur = prev && addDays(prev, 1) === key ? cur + 1 : 1; prev = key; best = Math.max(best, cur); }
    else { cur = 0; prev = null; }
  }
  return { n, best: Math.max(best, n) };
}
const noCoke = h => !(+h.k);
const teeth2 = h => (+h.t || 0) >= 2;

// Qué te falta para subir (una frase)
// Café: kopi/espresso cuenta 1; latte cuenta 0,5
// Cafeína en «cafés»: kopi 1, latte ½, Coca-Cola Zero ¼
const coffee = h => (+(h && h.c) || 0) + 0.5 * (+(h && h.l) || 0) + 0.25 * (+(h && h.z) || 0);
// 0–1 bien; 2 mal; 3 o más fatal (los medios cafés quedan a mitad de camino)
const coffeeV = t => t <= 1 ? 1 : t <= 2 ? 1 - 0.7 * (t - 1) : t <= 3 ? 0.3 - 0.3 * (t - 2) : 0;
function hint(data, d) {
  const as = areas(data, d), x = day(data, d) || {};
  const st = as.find(a => a.k === 'steps'), fo = as.find(a => a.k === 'food'), we = as.find(a => a.k === 'weight'), ha = as.find(a => a.k === 'habits'), su = as.find(a => a.k === 'study');
  const nf = n => Math.round(n).toLocaleString('es-ES');
  if (su && su.min < su.goal) return 'Te faltan ' + (su.goal - su.min) + ' min de estudio.';
  if (we.v == null) return 'Pésate para sumar los puntos del peso.';
  if (ha.v == null) return 'Apunta tus hábitos de hoy.';
  if (fo.v == null) return 'Apunta lo que comes para sumar 30 puntos.';
  if (st.v == null) return 'Los pasos llegan por la noche desde Salud (o apúntalos tú).';
  if (st.steps < st.goal) return 'Te faltan ' + nf(st.goal - st.steps) + ' pasos para tu objetivo.';
  if (fo.t.kcal > fo.tg.kcal + 100) return 'Te has pasado ' + nf(fo.t.kcal - fo.tg.kcal) + ' kcal.';
  if (fo.t.kcal < fo.tg.kcal - 100) return 'Te quedan ' + nf(fo.tg.kcal - fo.t.kcal) + ' kcal.';
  if (ha.hp && ha.hp.tv < 1) return 'Lávate los dientes otra vez para sumar.';
  if (!x.mood) return '¿Qué tal el ánimo hoy?';
  return '¡Todo apuntado!';
}

// Entradas que llegan por el Atajo de iOS u otras apps (archivos en data/entrada/)
function numOf(v) {
  if (v == null) return null;
  if (typeof v === 'number') return v;
  let s = String(v).trim().replace(/\s/g, '');
  s = s.replace(/[.,]\d{1,2}$/, '');
  s = s.replace(/[^\d]/g, '');
  return s ? +s : null;
}
// ---- Doomscrolling (eventos del Atajo: abrir / cerrar X, Instagram o Reddit) ----
const doomOn = (data, d) => d >= (S(data).doomFrom || '9999');
const hms = t => { const m = String(t || '').match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/); return m ? +m[1] * 3600 + +m[2] * 60 + +(m[3] || 0) : null; };
// Sesiones dentro de la franja, en segundos desde medianoche. Sin «cerrar», se estiman 5 min.
function doomSessions(data, x) {
  const s = S(data), lo = (s.doomStart || 0) * 3600, hi = (s.doomEnd == null ? 8 : s.doomEnd) * 3600, out = [];
  const ev = ((x && x.dm) || []).filter(e => e.t != null).slice().sort((a, b) => a.t - b.t);
  let cur = null;
  const end = (b, est) => { const a = Math.max(lo, cur.a), bb = Math.min(hi, b); if (bb > a) out.push({ a, b: bb, app: cur.app, est: !!est }); cur = null; };
  for (const e of ev) {
    if (e.k === 'o') { if (cur) end(Math.min(e.t, cur.a + 300), true); cur = { a: e.t, app: e.app || '' }; }
    else if (cur) end(e.t);
  }
  if (cur) end(cur.a + 300, true);
  return out;
}
const doomMin = (data, x) => Math.round(doomSessions(data, x).reduce((a, q) => a + q.b - q.a, 0) / 60);
const doomV = m => m <= 5 ? 1 : m <= 15 ? 0.5 : 0;

function applyEntry(data, e, now) {
  const d = String(e.fecha || e.date || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  data.days = data.days || {};
  const x = data.days[d] = data.days[d] || {};
  const p = numOf(e.pasos != null ? e.pasos : e.steps);
  if (p != null) { x.steps = Math.round(p); x.stepsSrc = 'salud'; }
  const m = numOf(e.estudio != null ? e.estudio : e.minutos);
  if (m) {
    x.st = (x.st || []).filter(s => s.id !== e.id);
    x.st.push({ id: e.id || ('in' + now), lang: String(e.idioma || e.lang || 'chino').toLowerCase(), min: m, src: e.app || 'app' });
  }
  if (e.doom) {
    const t = hms(e.hora || e.time);
    if (t != null) {
      x.dm = (x.dm || []).filter(q => q.id !== e.id);
      x.dm.push({ id: e.id || ('dm' + now), k: /cerr|close|sal/i.test(e.doom) ? 'c' : 'o', t, app: String(e.app || '').slice(0, 20) });
    }
  }
  // Comidas y hábitos que llegan ya calculados (por ejemplo, apuntados desde Claude). Se añaden sin borrar nada.
  if (Array.isArray(e.comidas)) {
    x.meals = x.meals || {};
    for (const it of e.comidas) {
      const m = MEALS.some(q => q[0] === it.meal) ? it.meal : 'sna';
      if (!it || !it.name || !it.id) continue;
      const list = x.meals[m] = x.meals[m] || [];
      if (list.some(q => q.id === it.id)) continue;
      const o = { id: String(it.id), name: String(it.name).slice(0, 120), src: it.src || 'ia' };
      if (it.g && it.per) { o.g = +it.g; o.per = {}; for (const k of NUTS) o.per[k] = +it.per[k] || 0; if (it.per.ad != null) o.per.ad = +it.per.ad || 0; }
      for (const k of NUTS) o[k] = +it[k] || 0;
      if (it.ad != null) o.ad = +it.ad || 0;
      list.push(o);
    }
  }
  if (e.habitos && typeof e.habitos === 'object') {
    x.h = x.h || { t: 0, c: 0, k: 0 };
    for (const k of ['t', 'c', 'l', 'z']) if (e.habitos[k] != null) x.h[k] = Math.max(0, +e.habitos[k] || 0);
  }
  if (e.peso) { const w = parseFloat(String(e.peso).replace(',', '.')); if (w > 20 && w < 300) x.w = r1(w); }
  x.upd = now;
  return d;
}

const DS = { pad, ymd, parseD, addDays, wday, monday, r1, DEFAULT_SET, ZONES, zone, TIERS, tier, MEALS, NUTS, S, day, age, adOf, adPer,
  weightOn, avg7, hasData, isWeekend, stepsGoal, isStudyDay, studyGoal, tdee, targets, totals, weekCoke, studyMin, areas, dayScore,
  rangeScore, weekScore, monthScore, streak, noCoke, teeth2, stepsBonus, stepsAward, hint, numOf, applyEntry, coffee, coffeeV,
  doomOn, doomSessions, doomMin, doomV };
if (typeof module !== 'undefined' && module.exports) module.exports = DS; else root.DS = DS;
})(typeof self !== 'undefined' ? self : this);
