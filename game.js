// Coastal City - game rules: walking, driving, sailing, flying, police, blasters, collapsing buildings, missions.
import * as THREE from 'three';
import { Solid, Batch, makeMat, geoFrom, U as UNI } from './world.js';
import { Shape, makeAvatar, disposeAvatar, poseAvatar, preset, FREE } from './avatar.js';
import { buildHouse, HOME } from './house.js';
import { Roads, district, PURPLE, GOLD } from './map.js';
const V3 = THREE.Vector3, pi = Math.PI, rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)], clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const wrap = a => { a = (a + pi) % (2 * pi); return (a < 0 ? a + 2 * pi : a) - pi; };
const hd = a => new V3(Math.cos(a), Math.sin(a), 0), UP = new V3(0, 0, 1), DN = new V3(0, 0, -1);
const S = s => new Set(s.split(' '));
export const CARS = S('sedan hatch suv sports pickup van taxi police ambulance firetruck bus truck racer tank'), PLANES = S('jet prop airliner'), BOATS = S('speedboat jetski yacht');
const TOP = { sports: 78, racer: 88, police: 64, tank: 18, bus: 30, truck: 32, firetruck: 36, speedboat: 33, jetski: 30, yacht: 13 }, ACC = { sports: 17, racer: 21, police: 14, tank: 8, bus: 5, truck: 5, firetruck: 7, speedboat: 11, jetski: 12, yacht: 3 };
const MASS = { bus: 11, truck: 14, firetruck: 13, tank: 40, airliner: 60, jet: 12, heli: 4, prop: 1.2, yacht: 25, van: 2.4, racer: .8, jetski: .4, ambulance: 3 }, HALF = { bus: 5.8, truck: 6.4, firetruck: 4.9, airliner: 19, jet: 8.5, heli: 4, prop: 4, tank: 3.6, yacht: 10, speedboat: 4.2, jetski: 1.7, ambulance: 2.8 };
const WID = { bus: 1.3, truck: 1.3, firetruck: 1.3, airliner: 5, jet: 4, heli: 1.6, prop: 4, tank: 1.7, yacht: 3, speedboat: 1.4, jetski: .7 }, EYE = { bus: 14, truck: 17, firetruck: 14, airliner: 46, jet: 21, prop: 14, heli: 17, tank: 13, yacht: 27, speedboat: 12, jetski: 7 };
const half = k => HALF[k] || 2.3, wid = k => WID[k] || 1, mass = k => MASS[k] || 1.5;
export const NAMES = { jet: 'Fighter jet', prop: 'Propeller plane', airliner: 'Airliner', heli: 'Helicopter', suv: 'SUV', hatch: 'Hatchback', sports: 'Sports car', racer: 'Race car', firetruck: 'Fire truck', police: 'Police car', speedboat: 'Speedboat', jetski: 'Jet ski' };
export const nm = k => NAMES[k] || k[0].toUpperCase() + k.slice(1);
export const GUNS = [['Pulse blaster', 'blue', .28, 150, 1, .004, 14, 'blaster_pulse'], ['Rapid blaster', 'green', .09, 170, 1, .02, 7, 'blaster_rapid'], ['Scatter blaster', 'orange', .75, 130, 6, .055, 11, 'blaster_scatter'], ['Boomer', 'pink', 1.3, 60, 1, .003, 100, 'blaster_boomer']];
export const PLACES = [['New York', 269, -333, .3, 0], ['Burj Khalifa', -650, -1428, .3, -1.57], ['Moscow', -585, -98, .3, 2.2], ['Shanghai', 711, -1272, .3, 1.57], ['Miami Beach', 1700, -700, -1, 0], ['Store strip', -166, 14, .4, 1.57], ['Coral International', -2280, -1300, .1, 1.2], ['North Bay Airport', 1100, 1300, .1, -1.57], ['Dustwind Airfield', -2300, -130, .1, 3.14], ['Palmetto Raceway', -858.8, 446.9, .1, -.02], ['Mountain road', -1500, 1940, .3, 1.57], ['Marina', 1128, -792, -1, 1.57], ['Lighthouse', -100, -3240, .4, -1.57], ['Home', HOME.x, HOME.y, HOME.z, HOME.yaw], ['Thread & Co', -189, 24, .4, 1.57]];
const STAR = [12, 45, 95, 170, 280, 420], WX0 = -4900, WX1 = 3500, WY0 = -4500, WY1 = 4900, WZ = 1700;

export class Game {
  constructor(scene, camera, city, sfx) {
    Object.assign(this, { scene, camera, sfx, H: city.H, t: 0, keys: new Set(), fire: false, msg: '', sub: '', msgt: 0, fade: 0, shake: 0, cash: 0, energy: 100, hurt: 9, heat: 0, seen: 0, bust: 0, gun: 0, gt: 0, first: false, aim: 0, vi: -1, kind: '', vel: new V3, vz: 0, yr: 0, v: 0, pitch: 0, roll: 0, dmg: 0, tum: 0, state: 'foot', camyaw: 0, campitch: .12, yaw: 0, walk: 0, trail: [], tres: false, storm: null, warn: 0, m: null, wet: 0, stall: 0, goal: null, lookBack: false, slip: 1, sea: 1, mx: 0, my: 0, view: 900, drops: 0, best: {}, me: preset('nb'), own: new Set(FREE), wp: null, route: null, routeC: PURPLE, routeL: 0, rt: 0, chev: [], studio: null, spin: 0, onSpot: null });
    this.pos = new V3(); this.eye = new V3(); this.look = new V3(1, 0, 0); this.gone = []; this.undo = []; this.falls = []; this.bolts = []; this.parts = []; this.stun = []; this.rubble = []; this.bhp = new Map(); this.dents = new Map();
    this.build(city); this.missions(); this.go(13); this.msgt = 0; this.eye.copy(this.pos).z += 3;
  }
  // ---------- set-up
  build({ H, get }) {
    const sc = this.scene, mats = this.mats = { stat: makeMat(), statClear: makeMat({ clear: true }), inst: makeMat({ inst: true, flat: false }), instClear: makeMat({ inst: true, clear: true, flat: false }), indoor: makeMat({ inst: true, flat: false, indoor: true }), walk: makeMat({ inst: true, walk: true, flat: false }) };
    this.chunks = []; let nv = 0, ni = 0; const TP = [], TI = [];
    for (const d of H.static) { const g = geoFrom(get, d); g.computeBoundingSphere(); const m = new THREE.Mesh(g, d.clear ? mats.statClear : mats.stat); m.castShadow = m.receiveShadow = !d.clear; m.matrixAutoUpdate = false; sc.add(m); g.computeBoundingBox(); this.chunks.push({ m, g, p: g.attributes.position.array, c: g.attributes.acol.array, i: g.index.array, bb: g.boundingBox.clone() }); nv += g.attributes.position.count; ni += g.index.count; }
    mats.house = makeMat({ indoor: true }); buildHouse().forEach((g, i) => { g.computeBoundingSphere(); g.computeBoundingBox(); const m = new THREE.Mesh(g, i ? mats.statClear : mats.house); m.castShadow = m.receiveShadow = !i; m.matrixAutoUpdate = false; sc.add(m); this.chunks.push({ m, g, p: g.attributes.position.array, c: g.attributes.acol.array, i: g.index.array, bb: g.boundingBox.clone() }); nv += g.attributes.position.count; ni += g.index.count; });
    this.pre = {}; for (const k in H.meshes) this.pre[k] = geoFrom(get, H.meshes[k], true);
    // walls, floors and counters of the stores you can enter
    const SP = [], SI = []; let sb = 0;
    for (const [k, x, y, z, r] of H.stores) { const g = this.pre[k], p = g.attributes.position.array, ix = g.index.array, c = Math.cos(r), s = Math.sin(r), a = new V3, b = new V3, q = new V3; for (let i = 0; i < ix.length; i += 3) { a.fromArray(p, ix[i] * 3); b.fromArray(p, ix[i + 1] * 3); q.fromArray(p, ix[i + 2] * 3); if (b.clone().sub(a).cross(q.clone().sub(a)).length() < .5) continue; for (const v of [a, b, q]) SP.push(x + v.x * c - v.y * s, y + v.x * s + v.y * c, z + v.z); SI.push(sb, sb + 1, sb + 2); sb += 3; } }
    const P = new Float32Array(nv * 3 + SP.length), I = new Uint32Array(ni + SI.length); let a = 0, b = 0;
    for (const c of this.chunks) { P.set(c.p, a * 3); const e = c.i, col = c.c; for (let i = 0; i < e.length; i++) I[b + i] = e[i] + a; for (let i = 0; i < e.length; i += 3) if (col[e[i] * 4 + 3] === 9) TI.push(e[i] + a, e[i + 1] + a, e[i + 2] + a); a += c.p.length / 3; b += e.length; }
    P.set(SP, a * 3); for (let i = 0; i < SI.length; i++) I[b + i] = SI[i] + a;
    this.solid = new Solid(P, I); this.land = new Solid(P, new Uint32Array(TI));
    const B = (n, o = {}) => new Batch(sc, this.pre[n], { mats, ...o });
    // stores
    this.stB = {}; this.stores = H.stores; for (const s of H.stores) (this.stB[s[0]] ||= B(s[0], { max: 12, indoor: s[0] !== 'fuel' }));
    // trees, lamps, people
    const T = { 'Trees A': 1, 'Trees B': 1, Palms: 1, Pines: 1.6, 'Street Lamps': .55, 'Traffic Lights': .45, 'Beach Umbrellas': .7 }; this.scat = [];
    for (const n in T) { const d = get(Float32Array, H.scatter[n]), L = [], it = []; for (let i = 0; i < d.length; i += 5) if (!(d[i] > -96 && d[i] < -4 && d[i + 1] > 889 && d[i + 1] < 971)) it.push([d[i], d[i + 1], d[i + 2], d[i + 3], d[i + 4]]); this.scat.push({ b: B('s_' + n, { max: 512 }), it, k: T[n] }); }
    this.ppl = []; this.pB = []; for (let i = 1; i <= 5; i++) { const d = get(Float32Array, H.scatter['People ' + i]); this.pB.push(B('s_People ' + i, { max: 160, walk: true })); for (let j = 0; j < d.length; j += 5) this.ppl.push({ k: i - 1, x: d[j], y: d[j + 1], z: d[j + 2], s: d[j + 3], r: d[j + 4], ph: Math.random() + .01, w: rnd(3, 9), sp: rnd(.7, 1.3), px: d[j], py: d[j + 1], off: false }); }
    const cl = get(Float32Array, H.clerk); for (let i = 0; i < cl.length; i += 4) this.ppl.push({ k: (i / 4) % 5, x: cl[i], y: cl[i + 1], z: cl[i + 2], s: 1, r: cl[i + 3], ph: 0, w: 0, sp: 0, px: cl[i], py: cl[i + 1], off: false });
    // vehicles
    this.V = []; const vd = get(Float32Array, H.veh); for (let i = 0; i < vd.length; i += 9) this.addV(H.kinds[vd[i]], vd[i + 1], vd[i + 2], vd[i + 3], vd[i + 4], [vd[i + 5], vd[i + 6], vd[i + 7]], vd[i + 8]);
    this.addV('sports', HOME.garage[0], HOME.garage[1], .17, HOME.garage[2], [.02, .30, .34]).own = true; this.roads = new Roads(H.roads); const cs = H.stores.find(s => s[0] === 'store_clothes'); this.stu = [cs[1], cs[2] - 1.6, .36];
    this.nV = this.V.length; this.vB = {}; for (const k of H.kinds) this.vB[k] = B(k, { max: 40 });
    this.lanes(H); this.bld = H.bld; this.balive = H.bld.map(() => true); this.cityGrid();
    this.scripted = [];
    // airport flights
    this.paths = [this.flightpath(-3080, -1480, -1863, 1), this.flightpath(300, 1900, 1848, -1)];
    const CL = [[.5, .02, .02], [.02, .1, .45], [.75, .4, .02], [.03, .35, .4], [.3, .05, .35], [.02, .3, .2], [.1, .1, .12], [.6, .1, .3], [.05, .25, .3], [.45, .3, .02]];
    this.fl = CL.map((c, i) => { const v = this.addV('airliner', 0, 0, -900, 0, c); v.st = 4; v.i0 = i; return v; });
    for (let i = 0; i < 10; i++) { const v = this.addV('racer', 0, 0, 0, 0, pick([[.7, .02, .02], [.02, .15, .6], [.8, .5, .02], [.02, .4, .2], [.8, .8, .8], [.05, .05, .05]])); v.st = 4; v.race = i; }
    for (let i = 0; i < 3; i++) { const v = this.addV('jet', 0, 0, 520, 0); v.st = 4; v.patrol = i; } { const v = this.addV('prop', 0, 0, 130, 0, [.8, .1, .05]); v.st = 4; v.stunt = 1; }
    const R = H.race; this.raceL = [0]; for (let i = 1; i <= R.length; i++) this.raceL.push(this.raceL[i - 1] + Math.hypot(R[i % R.length][0] - R[i - 1][0], R[i % R.length][1] - R[i - 1][1]));
    this.nV2 = this.V.length;
    // moving bits
    this.fx = {}; for (const [k, s] of [['dust', 0], ['chunk', 1], ['spark', 0], ['foam', 0], ['blue', 0], ['green', 0], ['orange', 0], ['pink', 0], ['ring', 0], ['marker', 0], ['target', 1], ['tornado', 0], ['chute', 1]]) this.fx[k] = B('fx_' + k, { max: 40, shadow: !!s });
    this.guns = GUNS.map(g => B(g[7], { max: 2 })); const cv = new Shape, bm = new Shape; for (const s of [-1, 1]) cv.box(0, s * .62, 0, 1.9, .62, .05, '#7d12ea', 6, 0, s * -.66); bm.loft([[0, 3.2, 3.2], [2.2, 3.2, 3.2]], PURPLE, { m: 6, n: 28, caps: false }); bm.loft([[0, .4, .4], [130, .12, .12]], PURPLE, { m: 6, n: 8 }); this.pre.fx_chev = cv.geo(); this.pre.fx_beam = bm.geo(); for (const k of ['chev', 'beam']) this.fx[k] = B('fx_' + k, { max: 24, shadow: false }); this.setLook(this.me);
    this.cops = [['police', 1], ['police', 2], ['police', 3], ['police', 4], ['truck', 4, 1], ['suv', 4, 1], ['van', 5], ['tank', 5, 1], ['truck', 6, 1], ['suv', 6], ['tank', 6, 1]].map(([k, min, mil]) => ({ k, min, mil: !!mil, col: mil ? [.10, .13, .055] : k === 'suv' ? [.75, .72, .6] : k === 'van' ? [.015, .017, .022] : [.02, .022, .03], max: k === 'tank' ? 420 : k === 'truck' ? 200 : 100, p: new V3(0, 0, -900), yaw: 0, v: 0, on: false, cd: 0, hp: 0, stuck: 0, pi: 0 })); this.helis = [[3, [.02, .04, .15]], [5, [.09, .11, .05]], [6, [.02, .04, .15]]].map(([min, col], i) => ({ min, col, i, p: new V3, on: false, cd: 0, hp: 0, yaw: 0 })); this.heli = this.helis[0]; this.pboats = [2, 4, 6].map(min => ({ min, p: new V3, yaw: 0, v: 0, on: false, cd: 0, hp: 0 })); this.fj = [null, null]; this.tar = []; this.shells = []; this.ppl.forEach(q => { q.bold = (q.ph * 7919) % 1 < .24; });
    this.near = []; this.nearT = []; this.dirty = 0;
  }
  setLook(L, tryOn) { if (this.av) disposeAvatar(this.scene, this.av); this.av = makeAvatar(this.scene, L, this.mats); this.shown = L; if (!tryOn) this.me = L; }
  addV(k, x, y, z, yaw, col = null, s = 1) { const v = { k, x, y, z, yaw, pitch: 0, roll: 0, col: col || pick([[.75, .75, .77], [.02, .02, .022], [.25, .26, .28], [.35, .015, .015], [.02, .06, .25]]), s, hp: 0, h: half(k) * Math.max(1, s), st: 0, v: new V3, w: 0, rw: 0, r: 0 }; v.home = [x, y, z, yaw, v.col]; this.V.push(v); return v; }
  cityGrid() { this.bgrid = new Map(); this.bld.forEach((r, i) => { for (let x = Math.floor((r[0] - 2) / 60); x <= Math.floor((r[1] + 2) / 60); x++) for (let y = Math.floor((r[2] - 2) / 60); y <= Math.floor((r[3] + 2) / 60); y++) { const k = x * 1000 + y; (this.bgrid.get(k) || this.bgrid.set(k, []).get(k)).push(i); } }); }
  lanes(H) {
    const R = H.roads, D = { N: [0, 1, pi / 2], S: [0, -1, -pi / 2], E: [1, 0, 0], W: [-1, 0, pi] }, X = { v: [...R.VR, [-3240, 470, 1540], [-100, 870, 1690], [-100, -3230, -1912]], h: [...R.HR, [200, -2900, -1215], [1950, -2650, -520]] }, L = new Map(); this.T = [];
    for (const [k, x, y, z, d, col] of H.traffic) {
      const vert = d === 'N' || d === 'S', c = vert ? x : y, s = vert ? y : x, seg = X[vert ? 'v' : 'h'].find(q => Math.abs(q[0] - c) < 3.5 && s > q[1] - 12 && s < q[2] + 12); if (!seg) continue;
      const sg = d === 'N' || d === 'E' ? 1 : -1, id = d + seg.join(), o = { k, col, z, c, sg, d: D[d], a: seg[1] + 6, len: seg[2] - seg[1] - 12, s: 0, v: 13, x, y, vert, fade: 1, off: false }; o.s = clamp(sg > 0 ? s - o.a : o.a + o.len - s, 0, o.len - .1); (L.get(id) || L.set(id, []).get(id)).push(o); this.T.push(o);
    }
    this.L = [...L.values()]; for (const l of this.L) l.sort((a, b) => a.s - b.s);
  }
  flightpath(x0, x1, yb, sg) {
    const Y = v => yb + sg * v, xc = (x0 + x1) / 2, W = [[x0 - 5200, Y(340), 520, 105], [x0 + 120, Y(340), 3, 72], [x0 + 260, Y(340), .05, 66], [x1 - 520, Y(340), .05, 24], [x1 - 411, Y(340), .05, 14], [x1 - 400, Y(352), .05, 12], [x1 - 400, Y(468), .05, 15], [x1 - 412, Y(480), .05, 15], [xc + 280, Y(480), .05, 20], [xc + 215, Y(480), .05, .8], [xc + 150, Y(480), .05, 20], [x0 + 40, Y(480), .05, 20], [x0 + 12, Y(468), .05, 14], [x0 + 12, Y(112), .05, 18], [x0 + 24, Y(100), .05, 12], [x0 + 60, Y(100), .05, 14], [x0 + 900, Y(100), .05, 78], [x0 + 1080, Y(100), 9, 86], [x0 + 1500, Y(100), 75, 98], [x1 + 5200, Y(100), 900, 130]], T = [0], P = [W[0].slice(0, 3)];
    for (let i = 1; i < W.length; i++) { const a = W[i - 1], b = W[i], l = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), n = Math.max(1, Math.floor(l / 12)); for (let k = 1; k <= n; k++) { const f = k / n, v = Math.sqrt(a[3] ** 2 + (b[3] ** 2 - a[3] ** 2) * (f - .5 / n)); T.push(T[T.length - 1] + l / n / Math.max(.7, v)); P.push([0, 1, 2].map(q => a[q] + (b[q] - a[q]) * f)); } }
    return { T, P, len: T[T.length - 1] };
  }
  pathAt(p, t) { t = clamp(t, 0, p.len); let a = 0, b = p.T.length - 1; while (b - a > 1) { const c = (a + b) >> 1; p.T[c] <= t ? a = c : b = c; } const f = (t - p.T[a]) / Math.max(1e-6, p.T[b] - p.T[a]); return [0, 1, 2].map(q => p.P[a][q] + (p.P[b][q] - p.P[a][q]) * f); }
  // ---------- questions about the world
  cast(o, d, L = 1e5) {
    let p = o, left = L; if (!(d.lengthSq() > .5)) return null;
    for (let i = 0; i < 8; i++) {
      const h = this.solid.first(p, d, left); if (!h) return null; const q = h.point;
      if (this.gone.length && q.z > .5 && this.gone.some(r => q.x > r[0] - 1.6 && q.x < r[1] + 1.6 && q.y > r[2] - 1.6 && q.y < r[3] + 1.6)) { p = q.clone().addScaledVector(d, .05); left -= h.distance + .05; continue; }
      return { p: q, n: h.face.normal, d: q.distanceTo(o) };
    } return null;
  }
  ground(p, up = 1.2, low = -2.6) { const h = this.cast(new V3(p.x, p.y, p.z + up), DN); return h ? Math.max(h.p.z, low) : low; }
  seabed(p) { const h = this.land.first(new V3(p.x, p.y, 900), DN, 2000); return h ? h.point.z : -30; }
  say(t, s = '', n = 3) { this.msg = t; this.sub = s; this.msgt = n; }
  get stars() { return STAR.filter(x => this.heat >= x).length; }
  crime(h, why = '') { if (this.m && this.m.b) return; const a = this.stars; this.heat = Math.min(520, this.heat + h); this.seen = 0; const n = this.stars; if (n > a) this.say('Wanted ' + '★'.repeat(n), n > 5 ? 'Everyone is after you now' : n > 3 && a < 4 ? 'The military has been called in' : why); }
  // ---------- effects
  puff(k, x, y, z, vx, vy, vz, size = 1, life = 1, grow = 0, g = 0, spin = 0) {
    if ((k === 'dust' || k === 'foam') && Math.hypot(x - this.eye.x, y - this.eye.y, z - this.eye.z) < 13) { size *= .4; grow *= .3; } if (this.parts.length > 260) this.parts.shift();
    this.parts.push({ k, x, y, z, vx, vy, vz, s: size, l: life, l0: life, gr: grow, g, spin, a: rnd(0, 6), b: rnd(0, 6), c: rnd(0, 6) });
  }
  boom(p, n = 1) { this.sfx.boom(p, n); for (let i = 0; i < 9 * n; i++) this.puff('spark', p.x, p.y, p.z, rnd(-14, 14), rnd(-14, 14), rnd(3, 16), rnd(.6, 1.6), rnd(.4, .9), 0, 18, 8); for (let i = 0; i < 4 * n; i++) this.puff('dust', p.x + rnd(-2, 2), p.y + rnd(-2, 2), p.z + 1, rnd(-3, 3), rnd(-3, 3), rnd(1, 4), rnd(1, 2.2), rnd(1, 1.8), 2.2); }
  partsStep(dt) { let n = 0; for (const q of this.parts) { q.l -= dt; if (q.l <= 0) continue; q.vz -= q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.g && q.z < .2 && q.vz < 0) { q.vz *= -.3; q.vx *= .6; q.vy *= .6; q.z = Math.max(q.z, .1); } q.s += q.gr * dt; q.a += q.spin * dt; q.b += q.spin * .7 * dt; this.parts[n++] = q; } this.parts.length = n; }
  // ---------- things that move by themselves
  world(dt) {
    const P = this.pos, onRoad = P.z < 4 && P.z > -2.4;
    const blk = []; if (onRoad) blk.push([P.x, P.y, this.vi >= 0 ? half(this.kind) : .4, 2.6]); for (let i = this.nV2 || this.V.length; i < this.V.length; i++) { const v = this.V[i]; if (v.st < 2 && v.z < 2 && v.z > -2 && Math.abs(v.x - P.x) < 220 && Math.abs(v.y - P.y) < 220) blk.push([v.x, v.y, Math.min(v.h, 2.6), 2]); }
    for (const l of this.L) {
      const c0 = l[0], n = l.length, d = blk.filter(b => Math.abs((c0.vert ? b[0] : b[1]) - c0.c) < b[3]).map(b => { const u = c0.vert ? b[1] : b[0]; return [c0.sg > 0 ? u - c0.a : c0.a + c0.len - u, b[2]]; });
      for (let i = 0; i < n; i++) {
        const o = l[i]; if (o.off) continue; let gap = 1e9; for (let j = 1; j < Math.min(n, 4); j++) { const q = l[(i + j) % n]; if (q.off) continue; gap = q.s - o.s; if (gap <= 0) gap += o.len; gap -= half(o.k) + half(q.k); break; }
        for (const [bl, hp] of d) { const g2 = bl - o.s - hp - half(o.k); if (g2 > -1.5 && g2 < 32) { gap = Math.min(gap, g2); if (g2 < 9 && o.v < 1) { o.w8 = (o.w8 || 0) + dt; if (o.w8 > 2.5) { o.w8 = -rnd(1, 4); this.sfx.honk(o); } } } } const tv = clamp((gap - 3) * .9, 0, 13); o.v += clamp(tv - o.v, -26 * dt, 5 * dt); o.s += o.v * dt; if (o.s > o.len) { o.s -= o.len; }
        const w = o.sg > 0 ? o.a + o.s : o.a + o.len - o.s; if (o.vert) { o.x = o.c; o.y = w; } else { o.x = w; o.y = o.c; } o.fade = Math.min(1, Math.min(o.s, o.len - o.s) / 9 + .02);
      }
    }
    for (const v of this.V) if (v.st === 4) this.script(v, dt);
    for (const q of this.ppl) if (q.w && !q.off && !q.m && Math.abs(q.x - P.x) < 330 && Math.abs(q.y - P.y) < 330) { const u = (this.t * q.sp / q.w + q.ph) % 2, e = u < 1 ? u * 2 - 1 : 3 - u * 2; q.px = q.x + Math.cos(q.r) * e * q.w; q.py = q.y + Math.sin(q.r) * e * q.w; q.back = u >= 1; }
  }
  script(v, dt) {
    if (v.i0 !== undefined) { const i = v.i0, p = this.paths[i % 2], T = p.len, tt = (this.t + (i >> 1) * T / 5 + (i % 2) * 13 + 10) % T, a = this.pathAt(p, tt), b = this.pathAt(p, Math.min(T, tt + .6)), dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy); [v.x, v.y, v.z] = a; if (L > .05) { v.yaw += wrap(Math.atan2(dy, dx) - v.yaw) * Math.min(1, 4 * dt); v.pitch = Math.atan2(dz, L) * (dz >= 0 ? 1 : -.7); } }
    else if (v.race !== undefined) { const R = this.H.race, T = this.raceL, tot = T[T.length - 1], s = (this.t * (43 + v.race * .35) + v.race * 34 + 300) % tot; let i = 0, j = R.length; while (j - i > 1) { const c = (i + j) >> 1; T[c] <= s ? i = c : j = c; } const a = R[i], b = R[(i + 1) % R.length], f = (s - T[i]) / (T[i + 1] - T[i]), y = Math.atan2(b[1] - a[1], b[0] - a[0]), o = v.race % 2 ? -3 : 3; v.x = a[0] + (b[0] - a[0]) * f - Math.sin(y) * o; v.y = a[1] + (b[1] - a[1]) * f + Math.cos(y) * o; v.z = .02; v.yaw += wrap(y - v.yaw) * Math.min(1, 9 * dt); }
    else if (v.patrol !== undefined) { const u = (this.t * 190) % 16000; v.x = -7000 + u - v.patrol * 30; v.y = -300 + (v.patrol - 1) * 28; v.z = 520; v.yaw = 0; }
    else if (v.stunt) { const a = this.t * .16; v.x = -2300 + 500 * Math.cos(a); v.y = -150 + 320 * Math.sin(a); v.z = 130 + 30 * Math.sin(2 * a); v.yaw = a + pi / 2; v.roll = -.45; }
  }
  popTraffic(o) { o.off = true; const v = this.addV(o.k, o.x, o.y, o.z, o.d[2], o.col); v.pop = o; return v; }
  push(v, d, w = 0, up = 0) { if (v === this.V[this.vi]) return v; if (v.st !== 1) { v.st = 1; v.v.set(0, 0, 0); v.w = 0; v.r = v.roll; v.rw = 0; this.dirty = 0; } v.v.add(d); v.v.z += up; v.w += w; if (up > 3) v.rw = rnd(-5, 5); return v; }
  dynStep(dt) {
    for (const v of this.V) {
      if (v.st !== 1) continue; const u = v.v, sp = Math.hypot(u.x, u.y), p = new V3(v.x, v.y, v.z), boat = BOATS.has(v.k);
      if (sp > .5) { const d = new V3(u.x / sp, u.y / sp, 0), h = this.cast(new V3(p.x, p.y, p.z + .9), d, sp * dt + 1.8); if (h && Math.abs(h.n.z) < .7) { const n = new V3(h.n.x, h.n.y, 0).normalize(); if (n.dot(d) > 0) n.negate(); u.addScaledVector(n, -1.4 * u.dot(n)); this.puff('spark', h.p.x, h.p.y, h.p.z, rnd(-4, 4), rnd(-4, 4), 5, 1, .4, 0, 15); } }
      p.addScaledVector(u, dt); const g = this.ground(p, 1.5); u.z -= 18 * dt; if (p.z <= g) { p.z = g; u.z = u.z < -3 ? -u.z * .25 : 0; const f = Math.max(0, 1 - (boat ? 2 : 9) * dt / Math.max(sp, .01)); u.x *= f; u.y *= f; v.w *= Math.max(0, 1 - 3 * dt); v.rw *= Math.max(0, 1 - 4 * dt); if (Math.cos(v.r) > 0) v.r -= Math.sin(v.r) * Math.min(1, 3 * dt); }
      v.yaw += v.w * dt; v.r += v.rw * dt; v.x = p.x; v.y = p.y; v.z = p.z; v.roll = v.r; v.pitch *= .9; if (sp < .3 && p.z <= g + .01 && Math.abs(v.w) < .1) { v.st = 0; this.dirty = 0; }
    }
  }
  // ---------- buildings
  bat(p) { const L = this.bgrid.get(Math.floor(p.x / 60) * 1000 + Math.floor(p.y / 60)); if (L) for (const i of L) { const r = this.bld[i]; if (this.balive[i] && p.x > r[0] - 1.8 && p.x < r[1] + 1.8 && p.y > r[2] - 1.8 && p.y < r[3] + 1.8) return i; } return -1; }
  inB(r, p, i) { const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2]; return z > .29 && x > r[0] - 1.6 && x < r[1] + 1.6 && y > r[2] - 1.6 && y < r[3] + 1.6; }
  bget(i) { let b = this.bhp.get(i); if (!b) { const r = this.bld[i]; let h = 0; for (const c of this.chunks) { const q = c.bb; if (q.min.x > r[1] || q.max.x < r[0] || q.min.y > r[3] || q.max.y < r[2]) continue; for (let k = 0; k < c.p.length / 3; k++) if (this.inB(r, c.p, k)) h = Math.max(h, c.p[k * 3 + 2]); } b = { max: h > 3 ? 30 + h * 1.1 : 1e9, h }; b.hp = b.max; this.bhp.set(i, b); } return b; }
  bhit(p, d, e) {
    const i = this.bat(p.clone().addScaledVector(d, .6)); for (let k = 0; k < 3; k++) this.puff('chunk', p.x, p.y, p.z, rnd(-5, 5) - d.x * 4, rnd(-5, 5) - d.y * 4, rnd(2, 8), rnd(.3, .9), 2, 0, 16, 5); this.puff('dust', p.x, p.y, p.z, 0, 0, 1.5, 1, 1.2, 2);
    if (i < 0 || e <= 0) return; const b = this.bget(i); b.hp -= e; if (b.hp <= 0) this.collapse(i); else if (e > 15 && b.max < 1e8) this.say('Building damaged', Math.max(1, Math.round(b.hp / b.max * 100)) + '% left', 1.5);
  }
  collapse(i) {
    const r = this.bld[i], b = this.bget(i); this.balive[i] = false; const cx = (r[0] + r[1]) / 2, cy = (r[2] + r[3]) / 2, P = [], UV = [], C = [], rec = [];
    for (const c of this.chunks) {
      const q = c.bb; if (q.min.x > r[1] + 2 || q.max.x < r[0] - 2 || q.min.y > r[3] + 2 || q.max.y < r[2] - 2) continue; const uv = c.g.attributes.auv.array, hit = new Set;
      for (let k = 0; k < c.i.length; k += 3) { const t = [c.i[k], c.i[k + 1], c.i[k + 2]]; if (!t.every(v => this.inB(r, c.p, v))) continue; for (const v of t) { P.push(c.p[v * 3] - cx, c.p[v * 3 + 1] - cy, c.p[v * 3 + 2]); UV.push(uv[v * 2], uv[v * 2 + 1]); C.push(...c.c.subarray(v * 4, v * 4 + 4)); hit.add(v); } }
      if (hit.size) { for (const v of hit) c.p[v * 3 + 2] -= 900; c.g.attributes.position.needsUpdate = true; rec.push([c, [...hit]]); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('auv', new THREE.BufferAttribute(new Float32Array(UV), 2)); g.setAttribute('acol', new THREE.BufferAttribute(new Uint8Array(C), 4, true)); g.computeVertexNormals();
    const o = new THREE.Mesh(g, this.mats.stat); o.castShadow = true; o.position.set(cx, cy, 0); this.scene.add(o); this.undo.push({ i, rec }); this.gone.push(r); this.shake = 1.5; this.sfx.rumble(new V3(cx, cy, 5)); this.drops++;
    this.falls.push({ o, t: 0, h: b.h, r, T: 1.6 + Math.sqrt(b.h) * .28, ax: rnd(0, 6), cx, cy, c: [C[0] / 255, C[1] / 255, C[2] / 255].map(x => x * x) }); this.crime(130, 'You brought down a building'); this.say('Building down', 'Everyone got out in time', 2.5);
    if (this.m && this.m.left && this.m.left.includes(i)) this.m.left = this.m.left.filter(x => x !== i);
  }
  fallsStep(dt) {
    for (const f of [...this.falls]) {
      f.t += dt; const k = Math.min(1, f.t / f.T), [a, b, c, d] = f.r, j = k < 1 ? .35 : 0; f.o.position.set(f.cx + rnd(-j, j), f.cy + rnd(-j, j), -(f.h + 2) * k ** 1.9); f.o.rotation.set(.09 * k * Math.cos(f.ax), .09 * k * Math.sin(f.ax), 0); const D = Math.hypot(f.cx - this.pos.x, f.cy - this.pos.y); this.shake = Math.max(this.shake, .8 * (1 - k) * clamp(1.3 - D / 300, 0, 1));
      for (let q = 0; q < 3; q++) { const s = Math.random() < .5, x = s ? rnd(a, b) : pick([a - 1, b + 1]), y = s ? pick([c - 1, d + 1]) : rnd(c, d); this.puff('dust', x, y, 1, (x - f.cx) * .35, (y - f.cy) * .35, rnd(1, 5), rnd(3, 6), rnd(1.6, 2.8), 4); }
      if (Math.random() < .8) this.puff('chunk', rnd(a, b), rnd(c, d), Math.max(3, f.h * (1 - k) * rnd(.4, 1)), rnd(-9, 9), rnd(-9, 9), rnd(0, 6), rnd(.8, 2.4), 2.2, 0, 15, 4);
      if (k >= 1) {
        this.scene.remove(f.o); f.o.geometry.dispose(); const B = new Batch(this.scene, this.pre.fx_chunk, { mats: this.mats, max: 80 }), n = Math.min(75, 18 + (b - a) * (d - c) / 22); for (let q = 0; q < n; q++) { const x = rnd(a, b), y = rnd(c, d), e = Math.max(0, 1 - Math.max(Math.abs(x - f.cx) / ((b - a) / 2), Math.abs(y - f.cy) / ((d - c) / 2))); B.add(x, y, .3 + e * rnd(.5, 4), rnd(0, 6), rnd(-.8, .8), rnd(-.8, .8), rnd(1.2, 4.2)); } B.flush(); this.rubble.push(B); this.falls.splice(this.falls.indexOf(f), 1);
      }
    }
  }
  rebuild() {
    for (const { i, rec } of this.undo) { this.balive[i] = true; for (const [c, L] of rec) { for (const v of L) c.p[v * 3 + 2] += 900; c.g.attributes.position.needsUpdate = true; } } this.undo = []; this.gone = []; this.bhp.clear(); this.drops = 0;
    for (const f of this.falls) this.scene.remove(f.o); this.falls = []; for (const B of this.rubble) for (const m of B.mesh) { this.scene.remove(m); m.dispose(); } this.rubble = [];
    this.leave(true); for (const o of this.T) o.off = false; for (const [, m] of this.dents) { for (const q of m.mesh) this.scene.remove(q); } this.dents.clear(); this.V.length = this.nV2; for (const v of this.V) { [v.x, v.y, v.z, v.yaw, v.col] = v.home; v.hp = 0; v.roll = v.pitch = 0; v.st = v.i0 !== undefined || v.race !== undefined || v.patrol !== undefined || v.stunt ? 4 : 0; }
    for (const q of this.stun) this.ppl[q.i].off = false; this.stun = []; this.dirty = 0; this.heat = 0; this.clearCops(); this.say('City rebuilt', 'Good as new', 2.5);
  }
  // ---------- people
  knock(i, v) { const q = this.ppl[i]; if (q.off) return; q.off = true; q.m = 0; if (q.z0 !== undefined) q.zk = q.z0; this.scare(q.px, q.py, 18); this.stun.push({ i, p: new V3(q.px, q.py, q.z), v: new V3(v.x, v.y, Math.max(4, v.length() * .35)), t: 5.5, r: 0, yaw: rnd(0, 6), k: q.k }); this.sfx.oof(new V3(q.px, q.py, q.z)); }
  stunStep(dt) {
    for (const q of [...this.stun]) {
      q.t -= dt; q.v.z -= 16 * dt; const n = q.p.clone().addScaledVector(q.v, dt), g = this.ground(n, 1), L = q.v.length(); if (L > 1 && this.cast(new V3(q.p.x, q.p.y, q.p.z + .6), q.v.clone().normalize(), L * dt + .4)) { q.v.x *= -.3; q.v.y *= -.3; n.copy(q.p); }
      if (n.z <= g) { n.z = g; q.v.multiplyScalar(Math.max(0, 1 - 6 * dt)); q.v.z = 0; } q.p = n; q.r += ((q.t > 1.4 ? pi / 2 : 0) - q.r) * Math.min(1, 6 * dt); if (q.t > 1.4 && Math.random() < dt * 5) { const a = this.t * 6; this.puff('spark', n.x + Math.cos(a) * .5, n.y + Math.sin(a) * .5, n.z + 1, 0, 0, .3, .45, .5); }
      if (q.t <= 0) { { const o = this.ppl[q.i]; o.off = false; if (o.zk !== undefined) { o.z = o.zk; o.zk = undefined; } } this.stun.splice(this.stun.indexOf(q), 1); }
    }
  }
  // ---------- getting in and out
  nearest(r = 8) { let b = null, bd = r; const P = this.pos; for (const v of this.V) { if (v.st === 2) continue; const d = Math.hypot(v.x - P.x, v.y - P.y) + Math.abs(v.z - P.z) * .7 - v.h; if (d < bd) { bd = d; b = v; } } for (const o of this.T) { if (o.off) continue; const d = Math.hypot(o.x - P.x, o.y - P.y) + Math.abs(o.z - P.z) - half(o.k); if (d < bd) { bd = d; b = o; } } return b; }
  enter() {
    let v = this.nearest(); if (!v) { this.say('Nothing to get into here', 'Stand next to a vehicle first', 2); return; } if (v.d) v = this.popTraffic(v); this.board(v); const k = this.kind;
    if (!v.own) this.crime({ police: 50, tank: 190, jet: 190, airliner: 110, heli: 80, prop: 45, yacht: 25, firetruck: 40, ambulance: 40 }[k] || 14, 'Stole a ' + nm(k).toLowerCase()); this.say(nm(k), PLANES.has(k) ? 'Hold W for speed, then Space to climb' : k === 'heli' ? 'Hold Space to lift off' : '', 3); this.sfx.door();
  }
  board(v) { v.st = 2; this.dirty = 0; this.vi = this.V.indexOf(v); this.kind = v.k; this.state = 'veh'; this.pos.set(v.x, v.y, v.z); this.yaw = this.camyaw = v.yaw; this.vel.set(0, 0, 0); this.v = this.vz = this.yr = this.pitch = this.roll = this.tum = 0; this.dmg = Math.min(80, v.hp); this.trail = [this.pos.clone()]; this.wet = 0; }
  leave(force = false) {
    if (this.state !== 'veh') return; const sp = Math.max(this.vel.length(), Math.abs(this.v)), alt = this.pos.z - this.ground(this.pos, 2), fly = PLANES.has(this.kind) || this.kind === 'heli', air = !force && fly && alt > 6;
    if (!force && !air && sp > (fly ? 12 : 9)) { this.say('Slow down first', '', 1.5); return; } const v = this.V[this.vi], k = this.kind; let sd = new V3(-Math.sin(this.yaw), Math.cos(this.yaw), 0), w = Math.min(wid(k) + 1.1, 3.5); Object.assign(v, { x: this.pos.x, y: this.pos.y, z: this.pos.z, yaw: this.yaw, roll: 0, pitch: 0, st: 0 }); this.vi = -1; this.kind = ''; this.dirty = 0;
    if (air) { this.push(v, hd(this.yaw).multiplyScalar(sp)); this.eject(); return; } if (this.cast(new V3(this.pos.x, this.pos.y, this.pos.z + 1), sd, w + .5)) sd.negate(); this.pos.addScaledVector(sd, w); this.state = 'foot'; this.vel.set(0, 0, 0); this.vz = 0; this.v = 0; this.pos.z = this.ground(this.pos, 2.5, -3.7); this.camyaw = this.yaw; this.campitch = .12;
  }
  eject() { this.state = 'chute'; this.pos.z += 14; this.vz = 0; this.v = 0; this.camyaw = this.yaw; this.campitch = .3; this.say('Ejected', 'Parachute open. Steer it down', 2.5); }
  go(i) { const [n, x, y, z, a] = PLACES[i]; this.teleport(x, y, z, a); this.say(n, '', 2); }
  teleport(x, y, z, a) { for (const q of this.ppl) if (q.m) { q.m = 0; q.fear = 0; if (!q.off) q.z = q.z0; } this.leave(true); this.state = 'foot'; this.pos.set(x, y, z); this.pos.z = this.ground(this.pos, 3, -3.7); this.yaw = this.camyaw = a; this.campitch = .12; this.vz = 0; this.vel.set(0, 0, 0); this.trail = []; this.storm = null; this.roll = 0; this.dirty = 0; }
  respawn(why, sub, police) { this.teleport(...(police ? [170, -165, .5] : [-10, -150, .5]), -1.57); this.heat = 0; this.energy = 100; this.fade = 1; const f = Math.min(this.cash, 150); this.cash -= f; this.clearCops(); this.say(why, sub + (f ? '. Fee $' + f : ''), 4); if (this.m) this.endm(false, true); }
  harm(h) { if (h <= 0) return; this.energy -= h; this.hurt = 0; if (this.energy <= 0) this.respawn('Knocked out', 'You wake up fine at City Hospital'); }
  // ---------- crashes
  dent(wp, e) {
    const k = this.kind, v = this.V[this.vi]; if (k === 'tank' || !v) return; let B = this.dents.get(v); if (!B) { const g = this.pre[k].clone(); B = new Batch(this.scene, g, { mats: this.mats, max: 1 }); B.g = g; this.dents.set(v, B); }
    const a = B.parts[0].attributes.position, c = Math.cos(-this.yaw), s = Math.sin(-this.yaw), dx = wp.x - this.pos.x, dy = wp.y - this.pos.y; let lx = clamp(dx * c - dy * s, -half(k), half(k)), ly = dx * s + dy * c, lz = wp.z - this.pos.z; const m = Math.min(.4, e * .014), L = Math.max(.1, Math.hypot(lx, ly)), p = a.array;
    for (let i = 0; i < p.length; i += 3) { const d = Math.hypot(p[i] - lx, p[i + 1] - ly, p[i + 2] - lz), q = clamp(1 - d / 1.5, 0, 1) * m; if (q > 0) { p[i] += q * (-lx / L + Math.sin(p[i] * 17 + 3) * .35); p[i + 1] += q * (-ly / L + Math.sin(p[i + 1] * 17 + 3) * .35); p[i + 2] += q * Math.sin(p[i + 2] * 17 + 3) * .35; } } a.needsUpdate = true;
  }
  crash(p, vn) {
    this.shake = Math.max(this.shake, Math.min(1.2, vn * .035)); if (vn > 3) this.sfx.crash(p, vn); for (let i = 0; i < Math.min(8, vn / 4 + 2); i++) this.puff('spark', p.x, p.y, p.z, rnd(-7, 7), rnd(-7, 7), rnd(2, 9), rnd(.6, 1.3), rnd(.3, .7), 0, 16, 9);
    if (vn > 6) { this.dent(p, vn); this.dmg += vn * (this.kind !== 'tank' ? 1.1 : .1) * (this.m ? .5 : 1); this.harm(Math.max(0, vn - 14) * .8); if (vn > 14 && this.state === 'veh') { this.puff('dust', p.x, p.y, p.z, 0, 0, 2, 1.2, 1.2, 2); this.say('Crash!', '', 1.2); } }
    if (vn > 34 && this.state === 'veh' && !['tank', 'bus', 'truck'].includes(this.kind)) { this.tum = 1.3; this.vz = 5; this.yr += rnd(-3, 3); }
  }
  wreck(p) {
    const v = this.V[this.vi], s = this.v; this.boom(this.pos, 2); this.shake = 1.5; for (let i = 0; i < 12; i++) this.puff('chunk', this.pos.x, this.pos.y, this.pos.z, rnd(-18, 18), rnd(-18, 18), rnd(4, 20), rnd(.4, 1.3), 2.5, 0, 16, 9); this.dent(p, 60);
    Object.assign(v, { x: this.pos.x, y: this.pos.y, z: this.pos.z, yaw: this.yaw, st: 0, col: [.03, .03, .03], hp: 100 }); this.vi = -1; this.kind = ''; this.push(v, hd(this.yaw).multiplyScalar(Math.min(18, s * .15)), rnd(-2, 2), 6); this.energy = Math.max(15, this.energy - 35); this.hurt = 0; this.pos.addScaledVector(hd(this.yaw), -8).z += 22; this.eject(); this.say('Aircraft down', 'You ejected just in time', 3);
  }
  carHits(dt) {
    const k = this.kind, h1 = half(k), w1 = wid(k), f = hd(this.yaw), sd = new V3(-f.y, f.x, 0), m1 = mass(k), P = this.pos, N = [];
    for (const v of this.V) if (v.st !== 2 && Math.abs(v.x - P.x) < h1 + v.h + 1 && Math.abs(v.y - P.y) < h1 + v.h + 1 && Math.abs(v.z - P.z) < 3) N.push([0, v, v.k, v.yaw]); if (P.z < 4) for (const o of this.T) if (!o.off && Math.abs(o.x - P.x) < h1 + 7 && Math.abs(o.y - P.y) < h1 + 7) N.push([1, o, o.k, o.d[2]]); for (const c of this.cops) if (c.on && c.p.distanceTo(P) < h1 + 2 + half(c.k)) N.push([2, c, c.k, c.yaw]); for (const c of this.pboats) if (c.on && c.p.distanceTo(P) < h1 + 6) N.push([2, c, 'speedboat', c.yaw]);
    for (let [ty, o, k2, yaw] of N) {
      const ox = ty === 2 ? o.p.x : o.x, oy = ty === 2 ? o.p.y : o.y, rx = ox - P.x, ry = oy - P.y, lx = rx * f.x + ry * f.y, ly = rx * sd.x + ry * sd.y, h2 = ty === 0 ? o.h : half(k2), w2 = wid(k2) * (o.s && ty === 0 ? Math.max(1, o.s) : 1), al = Math.abs(Math.cos(yaw - this.yaw)), hx = h2 * al + w2 * (1 - al), hy = w2 * al + h2 * (1 - al); if (Math.abs(lx) > h1 + hx || Math.abs(ly) > w1 + hy) continue;
      const fr = h1 + hx - Math.abs(lx) < w1 + hy - Math.abs(ly), n = (fr ? f.clone().multiplyScalar(lx > 0 ? 1 : -1) : sd.clone().multiplyScalar(ly > 0 ? 1 : -1)), v2 = ty === 1 ? new V3(o.d[0], o.d[1], 0).multiplyScalar(o.v) : ty === 0 ? (o.st === 1 ? o.v.clone() : new V3) : hd(o.yaw).multiplyScalar(o.v), vr = this.vel.clone().sub(v2).dot(n); if (vr <= .3) { if (ty !== 1) continue; if (vr <= 0) continue; }
      const m2 = mass(k2) * (ty === 0 ? o.s ** 2 : 1), J = 1.35 * vr / (1 / m1 + 1 / m2); this.vel.addScaledVector(n, -J / m1); const im = n.clone().multiplyScalar(J / m2); this.yr += (fr ? ly : -lx) * vr * .03 / m1; const cp = P.clone().addScaledVector(n, fr ? h1 : w1); cp.z += .6;
      if (ty === 2) { o.v *= .2; o.hp += vr * 2; o.p.addScaledVector(n, .6); this.crime(vr * .5, 'Rammed the police'); } else { if (ty === 1) { o = this.popTraffic(o); im.add(v2); } this.push(o, im, -ly * vr * .06 / m2, Math.min(6, Math.max(0, vr - 12) * .25)); if (vr > 2) this.crime(Math.min(12, 2 + vr * .2), 'Hit and run'); o.hp += vr; }
      this.crash(cp, vr * m2 / (m1 + m2) * 1.3); if (this.state !== 'veh') return;
    }
    if (P.z < 8 && this.vel.length() > 4) { let n = 0; for (const i of this.near) { const q = this.ppl[i]; if (q.off || Math.abs(q.z - P.z) > 2) continue; const rx = q.px - P.x, ry = q.py - P.y; if (Math.abs(rx * f.x + ry * f.y) < h1 + .5 && Math.abs(rx * sd.x + ry * sd.y) < w1 + .45) { this.knock(i, this.vel.clone().multiplyScalar(.8).add(new V3(rnd(-2, 2), rnd(-2, 2), 0))); this.crime(22, 'Knocked someone over'); this.say('Watch out!', 'They are dizzy but fine', 1.5); if (++n > 1) break; } } }
  }
  // ---------- blasters
  setGun(i) { this.gun = (i + 4) % 4; this.say(GUNS[this.gun][0], '', 1.2); }
  shoot() {
    const [, c, cd, sp, num, spr, dm] = GUNS[this.gun]; this.gt = cd; this.aim = 1.2; const look = this.look, P = this.pos; this.scare(P.x, P.y, 22); let o, d0, own = 0; this.sfx.zap(this.gun);
    if (this.state === 'veh') { const f = hd(this.yaw), c2 = Math.cos(this.pitch), nose = new V3(f.x * c2, f.y * c2, Math.sin(this.pitch)), car = CARS.has(this.kind) || BOATS.has(this.kind); d0 = car ? look.clone() : nose; if (car) { d0.z = Math.max(-.02, d0.z + .1); d0.normalize(); } o = P.clone(); o.z += car ? 1.5 : 1.8; o.addScaledVector(d0, half(this.kind) + .8); own = Math.max(0, this.vel.dot(d0)); }
    else { const h = this.cast(this.eye.clone().addScaledVector(look, 3.2), look, 500), a = h ? h.p : this.eye.clone().addScaledVector(look, 300); o = P.clone().addScaledVector(hd(this.camyaw), .7).add(new V3(Math.sin(this.camyaw) * .28, -Math.cos(this.camyaw) * .28, 1.42)); d0 = a.sub(o).normalize(); }
    for (let i = 0; i < num; i++) { const d = d0.clone().add(new V3(rnd(-spr, spr), rnd(-spr, spr), rnd(-spr, spr))).normalize(); this.bolts.push({ p: o.clone(), d, v: sp + own, t: 2.2, c, dm }); }
  }
  boltsStep(dt) {
    for (const b of [...this.bolts]) {
      const L = b.v * dt, h = this.cast(b.p, b.d, L); let best = h ? h.d : L + 1, ty = h ? 'w' : null, ob = null;
      const seg = (x, y, z, r, t, o) => { const qx = x - b.p.x, qy = y - b.p.y, qz = z - b.p.z, u = qx * b.d.x + qy * b.d.y + qz * b.d.z; if (u < -1 || u > Math.min(best, L) + 1) return; if (qx * qx + qy * qy + qz * qz - u * u < r * r) { best = Math.max(0, u); ty = t; ob = o; } };
      for (const i of this.near) { const q = this.ppl[i]; if (!q.off) seg(q.px, q.py, q.z + .95, .75, 'p', i); } for (const v of this.V) if (v.st !== 2 && Math.abs(v.x - b.p.x) < 40 && Math.abs(v.y - b.p.y) < 40) seg(v.x, v.y, v.z + 1, Math.min(v.h * .75, 6), 'v', v); for (const o of this.nearT) if (!o.off) seg(o.x, o.y, o.z + .9, 1.9, 't', o); for (const c of this.cops) if (c.on) seg(c.p.x, c.p.y, c.p.z + .9, half(c.k) * .85, 'c', c); for (const c of this.pboats) if (c.on) seg(c.p.x, c.p.y, c.p.z + .8, 3, 'c', c); for (const c of this.helis) if (c.on) seg(c.p.x, c.p.y, c.p.z + 1.5, 4, 'h', c); for (const g of this.tar) if (!g.off) seg(g.x, g.y, g.z + .8, 1.1, 'g', g);
      if (ty && best <= L + 1) {
        const q = b.p.clone().addScaledVector(b.d, best); this.bolts.splice(this.bolts.indexOf(b), 1); if (b.c === 'pink') this.blast(q, b.d); else { for (let i = 0; i < 3; i++) this.puff('spark', q.x, q.y, q.z, rnd(-4, 4), rnd(-4, 4), rnd(1, 5), .6, .35, 0, 12); if (ty === 'p') { this.knock(ob, b.d.clone().multiplyScalar(5)); this.crime(28, 'Blasted a bystander'); } else if (ty === 't') { const v = this.popTraffic(ob); this.push(v, b.d.clone().multiplyScalar(2)); this.vehHit(v, b.dm, b.d); this.crime(9, 'Blasted a car'); } else if (ty === 'v') { this.vehHit(ob, b.dm, b.d); this.crime(5, 'Property damage'); } else if (ty === 'c' || ty === 'h') { ob.hp += b.dm; this.crime(18, 'Blasted the police'); } else if (ty === 'w' && Math.random() < .4) this.bhit(q, b.d, b.dm * .06); }
        if (ty === 'g') { ob.off = true; this.boom(q, .6); this.sfx.ding(); if (this.m) this.m.hit = (this.m.hit || 0) + 1; } continue;
      }
      b.p.addScaledVector(b.d, L); b.t -= dt; if (b.t <= 0) this.bolts.splice(this.bolts.indexOf(b), 1);
    }
  }
  vehHit(v, dm, d) { const o = v.hp; v.hp += dm; const big = v.k === 'airliner' || v.k === 'yacht'; if (v.hp >= 100 && o < 100) { this.boom(new V3(v.x, v.y, v.z + 1)); v.col = [.03, .03, .03]; this.dirty = 0; this.crime(20, 'Wrecked a vehicle'); if (!big) this.push(v, d.clone().multiplyScalar(5), rnd(-3, 3), 7); } else if (!big) this.push(v, d.clone().multiplyScalar(dm * .04)); }
  blast(q, d) {
    this.boom(q, 2); this.shake = Math.max(this.shake, .7); this.crime(25, 'Fired the Boomer'); const dir = (x, y) => { const r = new V3(x - q.x, y - q.y, 0); return r.length() > .1 ? r.normalize() : new V3(d.x, d.y, 0); };
    for (const v of [...this.V]) { if (v.st === 2 || Math.hypot(v.x - q.x, v.y - q.y) + Math.abs(v.z - q.z) > 11 + v.h * .5) continue; const m = mass(v.k), o = v.hp; v.hp += 60; if (v.hp >= 100 && o < 100) v.col = [.03, .03, .03]; if (m < 20) this.push(v, dir(v.x, v.y).multiplyScalar(Math.min(16, 24 / m)), rnd(-4, 4), Math.min(9, 12 / m)); }
    let n = 0; for (const o of this.nearT) if (!o.off && Math.hypot(o.x - q.x, o.y - q.y) + Math.abs(o.z - q.z) < 10 && n++ < 4) this.push(this.popTraffic(o), dir(o.x, o.y).multiplyScalar(12), rnd(-4, 4), 7); n = 0; for (const i of this.near) { const p = this.ppl[i]; if (!p.off && Math.max(Math.abs(p.px - q.x), Math.abs(p.py - q.y), Math.abs(p.z - q.z)) < 8 && n++ < 6) { this.knock(i, dir(p.px, p.py).multiplyScalar(9)); this.crime(12, 'Boomer blast'); } }
    for (const c of [...this.cops, ...this.pboats]) if (c.on && c.p.distanceTo(q) < 11) c.hp += 100; for (const c of this.helis) if (c.on && c.p.distanceTo(q) < 14) c.hp = 200; for (const g of this.tar) if (!g.off && Math.hypot(g.x - q.x, g.y - q.y, g.z - q.z) < 8) { g.off = true; if (this.m) this.m.hit = (this.m.hit || 0) + 1; } this.bhit(q, Math.abs(d.z) < .9 ? d : new V3(1, 0, 0), 45);
  }
  // ---------- police
  clearCops() { for (const c of [...this.cops, ...this.helis, ...this.pboats]) c.on = false; this.fj = [null, null]; }
  police(dt) {
    const n = this.stars, P = this.pos, alt = P.z - this.ground(P, 2), air = alt > 25 || P.z < -2; if (!n) { if ([...this.cops, ...this.helis, ...this.pboats].some(c => c.on)) { this.clearCops(); this.say('You lost the police', '', 2); } this.heat = Math.max(0, this.heat - 1.5 * dt); this.bust = 0; return; }
    let close = false, shot = false; const aim = P.clone(); aim.z += 1; const R = this.H.roads;
    { const [s, c] = this.patrolBoats(dt, n); shot = s; close = c; } for (const q of [...this.shells]) { q[0] -= dt; if (q[0] <= 0) { this.shells.splice(this.shells.indexOf(q), 1); this.boom(q[1], 1.4); const d = q[1].distanceTo(P); if (d < 9) { const f = 1 - d / 9, r = P.clone().sub(q[1]); r.z = 0; if (r.length() > .1) this.vel.addScaledVector(r.normalize(), 11 * f); this.vz = Math.max(this.vz, 5 * f); this.harm(26 * f * (this.state === 'veh' ? .5 : 1)); if (this.state === 'veh') this.dmg += 24 * f; this.shake = 1; if (!this.stars) return; } } }
    this.cops.forEach((c, i) => {
      c.cd -= dt; if (c.min > n || air) { if (c.on && c.p.distanceTo(P) > 120) c.on = false; if (c.min > n || !c.on) return; }
      if (c.hp >= c.max && c.on) { this.boom(new V3(c.p.x, c.p.y, c.p.z + 1), c.k === 'tank' ? 2 : 1); c.on = false; c.cd = 9; c.hp = 0; this.crime(c.mil ? 45 : 30, c.mil ? 'Army vehicle wrecked' : 'Police car wrecked'); return; } const hk = half(c.k);
      if (!c.on || c.stuck > 3 || c.p.distanceTo(P) > 260) {
        if (c.cd > 0) return; c.cd = 1.5; c.on = false; let b = null; for (const [L, vt] of [[R.VR, 1], [R.HR, 0]]) for (const [k, a, z] of L) { const u = vt ? P.y : P.x, w = vt ? P.x : P.y, e = Math.abs(k - w); if (u > a - 60 && u < z + 60 && e < 170) for (const sg of [-1, 1]) { const q = u + sg * (75 + (i % 6) * 13); if (q > a && q < z) { const sc = e + rnd(0, 40); if (!b || sc < b[0]) b = [sc, ...(vt ? [k - sg * -2.2 * -1, q, -sg * pi / 2] : [q, k + sg * 2.2, sg > 0 ? pi : 0])]; } } }
        if (!b && this.trail.length > 45) { const t = this.trail[this.trail.length - 45]; b = [0, t.x, t.y, this.yaw]; } if (!b) { const a = rnd(0, 6.28), q = P.clone().addScaledVector(hd(a), 70); if (this.seabed(q) > -2.4) b = [0, q.x, q.y, a + pi]; } if (!b) return;
        c.p.set(b[1], b[2], P.z + 2); c.p.z = this.ground(c.p, 6); c.yaw = b[3]; c.v = 16; c.on = true; c.hp = 0; c.stuck = 0;
      }
      const p = c.p, tx = P.x - p.x, ty = P.y - p.y, dist = Math.hypot(tx, ty), e0 = new V3(p.x, p.y, p.z + 1.3), dv = aim.clone().sub(e0), dl = dv.length(), los = dist < 140 && !this.cast(e0, dv.normalize(), Math.max(.1, dl - 1.2)); let g = P; if (!los && this.trail.length > 4) { let bd = 1e9, bi = 0; for (let k = 0; k < this.trail.length; k += 3) { const d = this.trail[k].distanceTo(p); if (d < bd) { bd = d; bi = k; } } g = this.trail[Math.min(this.trail.length - 1, bi + 7)]; }
      let want = Math.atan2(g.y - p.y, g.x - p.x); const o = new V3(p.x, p.y, p.z + .9), h = this.cast(o, hd(c.yaw), 6 + hk + c.v * .35); if (h && Math.abs(h.n.z) < .7 && h.d < dist) { const l = this.cast(o, hd(c.yaw + .7), 22), r = this.cast(o, hd(c.yaw - .7), 22); want = c.yaw + ((l ? l.d : 30) > (r ? r.d : 30) ? 1.2 : -1.2); if (h.d < 3.4) c.v *= Math.max(0, 1 - 8 * dt); }
      c.yaw += clamp(wrap(want - c.yaw), -2.2 * dt, 2.2 * dt); const stop = 3.6 + hk; let tv = dist > stop + 10 ? clamp(this.vel.length() + 14, 9, c.k === 'tank' ? (dist > 70 ? 30 : 13) : c.k === 'truck' ? 38 : 52) : Math.max(0, (dist - stop) * 1.6); tv *= Math.max(.35, 1 - Math.abs(wrap(want - c.yaw)) * .6); c.v += clamp(tv - c.v, -30 * dt, 13 * dt); let st = c.v * dt;
      if (this.cast(o, hd(c.yaw), st + hk + .2)) { c.stuck += dt; c.v = c.stuck > .8 ? -4 : 0; st = c.v * dt; } else if (c.v > 2 || dist < 18) c.stuck = 0; else c.stuck += dt * .5; for (const e of this.cops) if (e !== c && e.on) { const d = p.distanceTo(e.p); if (d > 0 && d < hk + half(e.k) + .4) p.addScaledVector(p.clone().sub(e.p).normalize(), 4 * dt); }
      const np = p.clone().addScaledVector(hd(c.yaw), st), gz = this.ground(np, 1.5); if (gz > -2.4) p.copy(np); else c.stuck += dt * 2; const g1 = this.ground(p, 1.6); p.z += (g1 - p.z) * Math.min(1, 14 * dt); const gf = this.ground(p.clone().addScaledVector(hd(c.yaw), 1.5), 1.7); c.pi += (clamp(Math.atan2(gf - g1, 1.5), -.6, .6) - c.pi) * Math.min(1, 8 * dt);
      if (this.state === 'foot' && Math.abs(P.z - p.z) < 2) { const rx = P.x - p.x, ry = P.y - p.y, f = hd(c.yaw), lx = rx * f.x + ry * f.y, ly = ry * f.x - rx * f.y, ox = hk + .5 - Math.abs(lx), oy = wid(c.k) + .45 - Math.abs(ly); if (ox > 0 && oy > 0) { if (c.v > 7 && this.hurt > .8) { P.addScaledVector(new V3(-f.y, f.x, 0), (oy + .5) * (ly >= 0 ? 1 : -1)); this.vz = 4.5; this.sfx.crash(P, 7); this.harm(Math.min(22, c.v * .8)); if (!this.stars) return; } else if (ox < oy + 1.2) p.addScaledVector(f, -ox * (lx >= 0 ? 1 : -1)); else p.addScaledVector(new V3(-f.y, f.x, 0), -oy * (ly >= 0 ? 1 : -1)); c.v *= .2; } }
      if (los) this.seen = 0; if (dist < 6.5 + hk) close = true; if (c.k === 'tank') { if (los && dist < 90 && Math.random() < dt * .22) this.shell(new V3(p.x + Math.cos(Math.atan2(ty, tx)) * 4, p.y + Math.sin(Math.atan2(ty, tx)) * 4, p.z + 2.1)); } else if (los && dist < (c.mil ? 55 : 34) && n >= 2 && Math.random() < dt * .55 * (1 + n * .1)) { shot = true; this.tracer(new V3(p.x, p.y, p.z + 1.4), aim, c.mil ? 'orange' : 'blue'); }
    });
    for (const Q of this.helis) if (n >= Q.min) {
      if (Q.hp >= 100 && Q.on) { this.boom(Q.p, 1.5); Q.on = false; Q.cd = 14; Q.hp = 0; this.crime(30, 'Police helicopter forced down'); } Q.cd -= dt; if (!Q.on && Q.cd <= 0) { Q.on = true; Q.hp = 0; Q.p.copy(P).add(new V3(160, 90, 90)); }
      if (Q.on) { const a = this.t * .35 + Q.i * 2.1, g = P.clone().add(new V3(Math.cos(a) * 24, Math.sin(a) * 24, (air ? 8 : 26) + Q.i * 7)), d = g.sub(Q.p), mx = (45 + n * 6) * dt; if (d.length() > mx) d.setLength(mx); Q.p.add(d); Q.p.z = Math.max(Q.p.z, this.ground(Q.p, 60) + 6); const f = P.clone().sub(Q.p); Q.yaw = Math.atan2(f.y, f.x); if (f.length() < 120) this.seen = 0; if (f.length() < 60 && Math.random() < dt * .5) { shot = true; this.tracer(Q.p, aim, Q.i === 1 ? 'orange' : 'blue'); } }
    } else Q.on = false;
    for (let i = 0; i < 2; i++) { if (n >= 6 || (n >= 4 && air)) { const a = this.t * .55 + i * pi, p = P.clone().add(new V3(Math.cos(a) * 170, Math.sin(a) * 170, 60 + 20 * Math.sin(this.t + i))); p.z = Math.max(p.z, this.ground(new V3(p.x, p.y, 600), 1) + 30); this.fj[i] = [p, a + pi / 2]; this.seen = 0; if (Math.random() < dt * .3) { shot = true; this.tracer(p, aim, 'orange'); } } else this.fj[i] = null; }
    if (shot) this.harm(rnd(2, 5) * (this.state === 'veh' ? .45 : 1) * (this.vel.length() < 20 ? 1 : .5)); this.seen += dt; if (this.seen > 7) this.heat = Math.max(0, this.heat - 16 * dt);
    const slow = (this.state === 'foot' && this.vel.length() < 7) || (this.state === 'veh' && CARS.has(this.kind) && this.vel.length() < 2.5); this.bust = close && slow ? this.bust + dt * (n > 5 ? 1.5 : 1) : Math.max(0, this.bust - dt); if (this.bust > 3.5) { this.bust = 0; this.respawn('Busted', 'Released outside police HQ', true); }
  }
  shell(a) { const P = this.pos, miss = 2 + Math.min(9, this.vel.length() * .3), q = new V3(P.x + rnd(-miss, miss), P.y + rnd(-miss, miss), P.z + .4); this.tracer(a, q, 'pink'); this.sfx.zap(3); this.shells.push([Math.min(.9, a.distanceTo(q) / 90), q]); }
  // boats join in when you are on the water
  patrolBoats(dt, n) {
    const P = this.pos, sea = P.z < -2 && this.seabed(P) < -3; let shot = false, close = false; for (const [i, b] of this.pboats.entries()) {
      b.cd -= dt; if (b.min > n || !sea) { if (b.on && (b.min > n || b.p.distanceTo(P) > 90)) b.on = false; if (!b.on) continue; } if (b.hp >= 100) { this.boom(b.p); b.on = false; b.hp = 0; b.cd = 12; this.crime(30, 'Police boat wrecked'); continue; }
      if (!b.on || b.p.distanceTo(P) > 420) { if (b.cd > 0) continue; b.cd = 1; for (let k = 0; k < 10; k++) { const a = rnd(0, 6.28), q = P.clone().addScaledVector(hd(a), 130 + i * 20); if (this.seabed(q) < -4) { b.p.set(q.x, q.y, -2.6); b.yaw = a + pi; b.v = 10; b.on = true; b.hp = 0; break; } } if (!b.on) continue; }
      const tx = P.x - b.p.x, ty = P.y - b.p.y, d = Math.hypot(tx, ty); let w = Math.atan2(ty, tx); if (d < 30) w += (i % 2 ? .9 : -.9) * (1 - d / 30); const ahead = b.p.clone().addScaledVector(hd(b.yaw), 9 + b.v * .5); if (this.seabed(ahead) > -3.1) w = b.yaw + (this.seabed(b.p.clone().addScaledVector(hd(b.yaw + .9), 18)) < this.seabed(b.p.clone().addScaledVector(hd(b.yaw - .9), 18)) ? 1.3 : -1.3); b.yaw += clamp(wrap(w - b.yaw), -1.5 * dt, 1.5 * dt); b.v += clamp((d > 14 ? clamp(this.vel.length() + 7, 8, 36) : 3) - b.v, -14 * dt, 9 * dt); const np = b.p.clone().addScaledVector(hd(b.yaw), b.v * dt); if (this.seabed(np) < -2.9) b.p.copy(np); else b.v *= .5; b.p.z = -2.7 + .1 * Math.sin(this.t * 2 + i); if (Math.random() < dt * b.v) this.puff('foam', b.p.x - Math.cos(b.yaw) * 4, b.p.y - Math.sin(b.yaw) * 4, -2.5, rnd(-1, 1), rnd(-1, 1), rnd(.5, 2), .4, .9, .4, 3); if (d < 150) this.seen = 0; if (d < 11) close = true; if (d < 60 && Math.random() < dt * .5) { shot = true; this.tracer(new V3(b.p.x, b.p.y, -1), new V3(P.x, P.y, P.z + 1), 'blue'); }
    } return [shot, close];
  }
  // ---------- people react: most run, a few fight
  crowd(dt) {
    const P = this.pos, six = this.stars >= 6 && P.z < 6 && this.state !== 'chute', foot = this.state === 'foot'; let fighters = 0; this.punch = (this.punch || 0) - dt;
    for (const i of this.near) { const q = this.ppl[i]; if (q.off || !q.w) continue; const dx = q.px - P.x, dy = q.py - P.y, d = Math.hypot(dx, dy); q.fear = Math.max(0, (q.fear || 0) - dt); const on = d < 48 && (six || q.fear > 0) && Math.abs(q.z - P.z) < 4;
      if (!on) { if (q.m) { if (d > 85) { q.m = 0; q.z = q.z0; } else { const hx = q.x - q.px, hy = q.y - q.py, h = Math.hypot(hx, hy); if (h < 1) { q.m = 0; q.z = q.z0; q.ph = ((-this.t * q.sp / q.w + .5) % 2 + 2) % 2; } else { q.yw = Math.atan2(hy, hx); q.px += hx / h * 1.6 * dt; q.py += hy / h * 1.6 * dt; } } } continue; }
      if (!q.m) { q.m = 1; q.z0 = q.z; q.yw = q.r; q.ck = 0; q.say = 0; } const bold = six && q.bold && fighters < 5 && (foot || this.vel.length() < 5); if (bold) fighters++; const reach = foot ? 1.15 : half(this.kind) * .6 + 1.1; let w = Math.atan2(dy, dx), v = 5.2; if (bold) { w += pi; v = d > reach ? 6.1 : 0; } else if (q.dodge > 0) { q.dodge -= dt; w = q.dw; }
      q.yw += clamp(wrap(w - q.yw), -9 * dt, 9 * dt); q.ck -= dt; if (q.ck <= 0) { q.ck = .22; const o = new V3(q.px, q.py, q.z + .8); q.bl = !!this.cast(o, hd(q.yw), 1.9); if (q.bl && !bold) { q.dodge = 1.1; q.dw = q.yw + pick([1.4, -1.4]); } const gz = this.ground(new V3(q.px, q.py, q.z), 1.2, -3.7); if (gz > -2.4) q.z = gz; else { q.dodge = 1.5; q.dw = q.yw + pi; } } if (!q.bl) { q.px += Math.cos(q.yw) * v * dt; q.py += Math.sin(q.yw) * v * dt; }
      if (bold && d <= reach + .35 && (q.hit = (q.hit || 0) - dt) <= 0 && this.punch <= 0) { q.hit = 1.1; this.punch = .35; this.sfx.oof(P); this.shake = Math.max(this.shake, .35); this.puff('spark', (q.px + P.x) / 2, (q.py + P.y) / 2, P.z + 1.3, 0, 0, 1.5, .7, .25); if (foot) { P.x -= dx / d * .35; P.y -= dy / d * .35; this.harm(6); if (this.state === 'foot' && this.msgt < 0) this.say('Someone is fighting back', 'Run, or knock them down', 1.4); } else this.dmg += 2.5; if (this.fade > .9) return; }
    }
  }
  scare(x, y, r = 26) { for (const i of this.near) { const q = this.ppl[i]; if (Math.hypot(q.px - x, q.py - y) < r) q.fear = 7; } }
  tracer(a, b, col = 'blue') { const d = b.clone().add(new V3(rnd(-1, 1), rnd(-1, 1), rnd(-.5, .5))).sub(a), L = d.length(); d.normalize(); this.parts.push({ k: col, x: a.x, y: a.y, z: a.z, vx: d.x * 90, vy: d.y * 90, vz: d.z * 90, s: 1, l: Math.min(.9, L / 90), l0: .001, gr: 0, g: 0, spin: 0, dir: d }); }
  // ---------- places you can use on foot, and the way to where you are going
  spot() { if (this.state !== 'foot') return null; const P = this.pos, d = q => Math.hypot(P.x - q[0], P.y - q[1]); if (P.z < 2 && P.z > -.5) { if (d(HOME.closet) < 2.2) return { k: 'home', n: 'change clothes' }; if (d(HOME.bed) < 2.6) return { k: 'bed', n: 'take a nap' }; for (const s of this.stores) if (s[0] === 'store_clothes' && Math.abs(P.x - s[1]) < 9.8 && P.y > s[2] - 8 && P.y < s[2] + 8) return { k: 'shop', n: 'shop for clothes' }; } return null; }
  placeName(x, y) { const d = district(x, y, this.seabed({ x, y }) < -3), s = this.roads.street(x, y); return s && d !== 'Home' ? s + ', ' + d : d; }
  setWp(p) { this.wp = p ? { x: p.x, y: p.y, n: p.n } : null; this.route = null; this.rt = 0; this.guide(0); }
  guide(dt) {
    this.rt -= dt; if (this.rt > 0) return; this.rt = .2; const P = this.pos, mg = this.m && this.goal, t = mg ? this.goal : this.wp; if (!t) { this.route = null; this.chev = []; this.routeL = 0; return; } this.routeC = mg ? GOLD : PURPLE;
    if (!mg && Math.hypot(t.x - P.x, t.y - P.y) < 17 && P.z < 60 + this.ground(P, 2)) { const n = t.n; this.wp = null; this.route = null; this.chev = []; this.routeL = 0; this.sfx.ding(); this.say('You have arrived', n, 2.5); return; }
    const free = PLANES.has(this.kind) || BOATS.has(this.kind) || this.kind === 'heli' || this.state === 'chute' || P.z < -2.2; let R = this.route; if (free) R = [[P.x, P.y], [t.x, t.y]]; else {
      let off = 1e9, at = 0; if (R && this.rkey === t.x + ',' + t.y && !this.rfree) for (let i = 0; i + 1 < Math.min(R.length, 16); i++) { const a = R[i], b = R[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], u = clamp(((P.x - a[0]) * dx + (P.y - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), d = Math.hypot(P.x - a[0] - u * dx, P.y - a[1] - u * dy); if (d < off - .01) { off = d; at = i; } } if (off > 26) R = this.roads.route(P.x, P.y, t.x, t.y); else R = [[P.x, P.y], ...R.slice(at + 1)];
    } this.route = R; this.rfree = free; this.rkey = t.x + ',' + t.y; let L = 0; for (let i = 1; i < R.length; i++) L += Math.hypot(R[i][0] - R[i - 1][0], R[i][1] - R[i - 1][1]); this.routeL = L; this.chev = []; if (free || mg) return;
    let s = L % 13, i = 1, acc = 0; if (s < 6) s += 13; while (this.chev.length < 10 && i < R.length) { const a = R[i - 1], b = R[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (acc + l < s) { acc += l; i++; continue; } const u = (s - acc) / l, x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u; this.chev.push([x, y, this.ground(new V3(x, y, Math.max(P.z, 0)), 9), Math.atan2(b[1] - a[1], b[0] - a[0])]); s += 13; }
  }
  // ---------- edge of the world
  edge(dt) {
    const p = this.pos, st = this.storm; if (st) {
      st.t += dt; const t = st.t; if (t < 2.2) { const k = t / 2.2, q = st.p.clone().lerp(p, k); st.at = [q.x, q.y]; st.c = p.clone(); this.shake = .5 * k; return false; } st.at = [st.c.x, st.c.y];
      if (t < 6) { const a = t * 5; p.set(st.c.x + Math.cos(a) * (8 + t * 3), st.c.y + Math.sin(a) * (8 + t * 3), st.c.z + (t - 2.2) * 22); this.yaw += 7 * dt; this.roll += 5 * dt; this.shake = .6; this.vel.set(0, 0, 0); this.v = 0; this.say(st.n, 'Nature wins this one', .5); return true; } this.respawn('Swept away', 'The ' + st.n.toLowerCase() + ' dropped you back in the city'); return true;
    }
    const m = Math.min(p.x - WX0, WX1 - p.x, p.y - WY0, WY1 - p.y, WZ - p.z); if (m < 0) { const n = p.z > 1200 ? 'Superstorm' : this.seabed(p) < -3 ? 'Waterspout' : 'Tornado'; this.storm = { t: 0, p: p.clone().addScaledVector(hd(this.yaw), 420), c: p.clone(), z: p.z < 350 ? -3 : p.z - 170, n, at: [p.x + 400, p.y] }; this.say(n + '!', 'You went too far', 2); this.sfx.wind(); } this.warn = m >= 0 && m < 450 ? 1 : 0; this.edgem = m; return false;
  }
  // ---------- missions
  missions() {
    const R = this.H.roads, mr = R.MR, tr = R.TRACK, j = tr.reduce((b, p, i) => Math.abs(p[0] + 858) + Math.abs(p[1] - 447) < Math.abs(tr[b][0] + 858) + Math.abs(tr[b][1] - 447) ? i : b, 0), tk = []; for (let k = 5; k <= tr.length; k += 5) { const p = tr[(j + k) % tr.length]; tk.push([p[0], p[1], 0]); } tk.push([tr[j][0], tr[j][1], 0]); const su = []; for (let i = 12; i < mr.length - 1; i += 12) su.push(mr[i]); su.push(mr[mr.length - 1]);
    this.ms = [
      { n: 'Taxi rush', d: 'Get your passenger to 4 stops in time', k: 'taxi', at: [-102, 25, .2, -1.57], t: 200, r: 600, c: [[-102, -400, .2], [260, -418, .2], [438, -740, .2], [982, -420, .2]] },
      { n: 'Downtown street race', d: 'Hit every checkpoint in a sports car', k: 'sports', at: [82.2, -895, .2, 1.57], t: 210, r: 1000, c: [[82, -600, .2], [82, -262, .2], [440, -258, .2], [442, 60, .2], [800, 62, .2], [798, -420, .2], [620, -740, .2], [82, -738, .2]] },
      { n: 'Raceway time trial', d: 'One full lap of Palmetto Raceway', k: 'racer', at: [tr[j][0], tr[j][1], .1, -.02], t: 170, r: 900, c: tk },
      { n: 'Island speed run', d: 'Race a speedboat out to the lighthouse', k: 'speedboat', at: [1183, -900, -2.6, -1.57], t: 170, r: 1200, w: 1, c: [[1183, -1250, -2.6], [1183, -1700, -2.6], [1150, -2150, -2.6], [700, -2350, -2.6], [300, -2600, -2.6], [250, -3000, -2.6], [230, -3420, -2.6], [-60, -3560, -2.6]] },
      { n: 'Sky rings', d: 'Fly a fighter jet through all the rings', k: 'jet', at: [-1900, -1000, 220, 0], v: 120, t: 100, r: 1500, a: 1, c: [[-1300, -1000, 200], [-500, -1000, 130], [300, -1000, 110], [1150, -1000, 160], [1900, -600, 260], [2100, 300, 320], [1500, 1000, 280], [500, 1250, 300], [-600, 1300, 260], [-1500, 900, 200]] },
      { n: 'Summit dash', d: 'Drive the mountain road to the top', k: 'suv', at: [...mr[1], 1.57], t: 270, r: 1100, c: su },
      { n: 'Target practice', d: 'Blast 10 targets on the beach', k: '', at: [1712, -520, -1, 0], t: 50, r: 500, g: 10 },
      { n: 'Demolition day', d: 'Use the tank to bring down 3 condemned blocks', k: 'tank', at: [-538, -835, .2, 1.57], t: 200, r: 1500, b: 3 }];
  }
  start(i) {
    if (this.m) this.endm(false, true); const m = { ...this.ms[i], id: i }, [x, y, z, a] = m.at; this.teleport(x, y, z, a); this.clearCops(); this.heat = 0; this.energy = 100; m.left_t = m.t; m.i = 0; this.goal = null;
    if (m.k) { if (!this.mv) this.mv = this.addV(m.k, x, y, z, a); const v = this.mv; if (!this.V.includes(v)) this.V.push(v); this.dents.has(v) && (this.dents.get(v).mesh.forEach(q => this.scene.remove(q)), this.dents.delete(v)); Object.assign(v, { k: m.k, x, y, z, yaw: a, hp: 0, h: half(m.k), col: m.k === 'taxi' || m.k === 'speedboat' ? [.8, .42, .01] : [.65, .02, .015], roll: 0, pitch: 0, s: 1 }); for (const o of this.T) if (Math.hypot(o.x - x, o.y - y) < 14) o.s = (o.s + 40) % o.len; this.board(v); this.v = m.v || 0; this.eye.copy(this.pos).addScaledVector(hd(a), -20).z += 5; }
    if (m.g) this.tar = Array.from({ length: 10 }, (_, i) => { const x = 1728 + (i % 5) * 9, y = -548 + i * 6.2; return { x, y, z: this.ground(new V3(x, y, -1), 4) + .1 + (i % 3) * .9, off: false }; });
    if (m.b) { m.left = this.bld.map((r, i) => [Math.hypot((r[0] + r[1]) / 2 + 500, (r[2] + r[3]) / 2 + 660), i]).sort((a, b) => a[0] - b[0]).map(q => q[1]).filter(i => this.balive[i]).slice(0, 40).filter(i => { const h = this.bget(i).h; return h > 10 && h < 42; }).slice(0, m.b); for (const i of m.left) this.bget(i).hp = this.bget(i).max; }
    if (i < 2) this.T.forEach((o, q) => { if (!o.off && q % 4) o.off = o.thin = true; });
    this.m = m; this.say(m.n, m.d, 3); this.sfx.ding();
  }
  endm(ok, quiet) { for (const o of this.T) if (o.thin) { o.thin = false; o.off = false; } const m = this.m; this.m = null; this.goal = null; this.tar = []; if (ok) { const b = Math.floor(m.left_t) * 5, used = m.t - m.left_t; this.cash += m.r + b; const rec = !this.best[m.id] || used < this.best[m.id]; if (rec) this.best[m.id] = used; this.say('Mission passed', `$${m.r} + $${b} time bonus${rec ? '. New best time' : ''}`, 5); this.sfx.win(); this.save && this.save(); } else if (!quiet) { this.say('Mission failed', 'Open Missions to try again', 4); this.sfx.lose(); } }
  mission(dt) {
    const m = this.m; if (!m) return; m.left_t -= dt; if (m.left_t <= 0) return this.endm(false); m.out = m.k && this.state !== 'veh' ? (m.out || 0) + dt : 0; if (m.out > 15) return this.endm(false);
    if (m.g) { if ((m.hit || 0) >= m.g) return this.endm(true); const t = this.tar.find(q => !q.off); this.goal = t ? new V3(t.x, t.y, t.z) : null; return; }
    if (m.b) { if (!m.left.length) return this.endm(true); const c = m.left.map(i => { const r = this.bld[i]; return new V3((r[0] + r[1]) / 2, (r[2] + r[3]) / 2, 0); }); this.goal = c.sort((a, b) => a.distanceTo(this.pos) - b.distanceTo(this.pos))[0]; return; }
    const c = new V3(...m.c[m.i]); this.goal = c; if (c.distanceTo(this.pos) < (m.a ? 34 : m.w ? 16 : 14)) { m.i++; this.sfx.ding(); for (let i = 0; i < 8; i++) this.puff('spark', c.x, c.y, c.z + 1, rnd(-9, 9), rnd(-9, 9), rnd(3, 12), 1.2, .7, 0, 14, 6); if (m.i >= m.c.length) this.endm(true); else this.say(`Checkpoint ${m.i} of ${m.c.length}`, '', 1.2); }
  }
  // ---------- the player
  foot(dt, f, t, fast, jump) {
    const K = this.keys, P = this.pos; this.camyaw += ((K.has('KeyQ') + K.has('ArrowLeft')) - (K.has('KeyE') + K.has('ArrowRight'))) * 2 * dt; this.campitch = clamp(this.campitch + (K.has('ArrowDown') - K.has('ArrowUp')) * 1.2 * dt, -1.1, 1.2); const d = hd(this.camyaw).multiplyScalar(f).add(new V3(-Math.sin(this.camyaw) * t, Math.cos(this.camyaw) * t, 0)); this.aim = Math.max(0, this.aim - dt);
    if (this.state === 'chute') { const alt = P.z - this.ground(P, 2, -3.7); this.vz += ((alt < 45 ? -6.5 : -22) - this.vz) * Math.min(1, 2.2 * dt); P.addScaledVector(d, 9 * dt); P.z += this.vz * dt; const g = this.ground(P, 2, -3.7); if (P.z <= g + .05) { P.z = g; this.state = 'foot'; this.vz = 0; } return; }
    let g = this.ground(P, 1.1, -3.7); const sw = P.z < -3.3; let sl = sw ? 2.6 : fast ? 11 : 4.6; const L = d.length(); if (L > .05) { d.multiplyScalar(1 / Math.max(1, L)); const q = Math.min(1, L); this.yaw += wrap(Math.atan2(d.y, d.x) - this.yaw) * Math.min(1, 12 * dt); for (const ax of [new V3(d.x, 0, 0), new V3(0, d.y, 0)]) { const l = ax.length(); if (l > .01) { const h = this.cast(new V3(P.x, P.y, P.z + .75), ax.clone().normalize(), l * sl * dt + .45); if (!h || Math.abs(h.n.z) > .75) P.addScaledVector(ax, sl * dt); } } this.walk += sl * q * dt * 2.1; this.vel.copy(d).multiplyScalar(sl); } else { this.vel.set(0, 0, 0); this.walk *= Math.max(0, 1 - 8 * dt); }
    if (this.aim > 0) this.yaw += wrap(this.camyaw - this.yaw) * Math.min(1, 16 * dt); g = this.ground(P, 1.1, -3.7); if (jump && P.z <= g + .03 && !sw) this.vz = 5.6; this.vz -= 15 * dt; P.z += this.vz * dt; if (P.z <= g) { if (this.vz < -14) this.harm((-this.vz - 14) * 5); P.z = g; this.vz = 0; }
    if (P.z < 3) for (const o of this.nearT) if (!o.off && o.v > 4 && Math.hypot(o.x - P.x, o.y - P.y) < 2.1 && this.hurt > 1) { P.x += -o.d[1] * 2.2; P.y += o.d[0] * 2.2; this.vz = 4; this.harm(18); this.say('Look both ways!', '', 1.5); this.sfx.crash(P, 6); break; }
    const T = this.trail; if (!T.length || P.distanceTo(T[T.length - 1]) > 2) { T.push(P.clone()); if (T.length > 160) T.shift(); }
  }
  drive(dt, f, t, fast, sp) {
    const k = this.kind, P = this.pos, top = (TOP[k] || 50) * (fast ? 1.12 : 1) * (1 - Math.min(.6, this.dmg / 220)), acc = (ACC[k] || 11) * (fast ? 1.15 : 1), F = hd(this.yaw), Sd = new V3(-F.y, F.x, 0); let g = this.ground(P, 1.7); const on = P.z <= g + .25, v = this.vel; let vf = v.dot(F), vl = v.dot(Sd);
    if (this.dmg >= 120) { f = 0; if (Math.random() < dt * 6) this.puff('dust', P.x + F.x * 1.6, P.y + F.y * 1.6, P.z + 1.2, 0, 0, 3, .5, 1.4, 1.2); if (this.dmg < 900) { this.say('Engine wrecked', 'Get out and find another ride', 4); this.dmg = 999; } } else if (this.dmg > 60 && Math.random() < dt * 3) this.puff('dust', P.x + F.x * 1.6, P.y + F.y * 1.6, P.z + 1.1, 0, 0, 2, .3, 1, .7);
    this.skid = 0; if (on && this.tum <= 0) {
      if (f > 0) vf += (vf >= 0 ? acc * f * (1 - Math.min(1, Math.max(0, vf) / top) ** 2) : 30) * dt; else if (f < 0) vf -= (vf > 0 ? 28 : acc * .6 * (1 - Math.min(1, -vf / 13))) * dt; vf -= vf * (.05 + (sp ? 1.3 : 0) + (f === 0 ? .25 : 0)) * dt; vf -= Math.sin(this.pitch) * 7 * dt; vl *= Math.exp(-(sp ? 1.3 : { racer: 11, sports: 8.5, tank: 12 }[k] || 6.5) * this.slip * dt);
      const mx = k !== 'tank' ? 1.9 : 1.1; let r = t * Math.min(1, Math.abs(vf) / 6) * Math.min(mx, (k === 'sports' || k === 'racer' ? 11 : 8) * (sp ? 1.5 : 1) * (.55 + .45 * this.slip) / Math.max(4, Math.abs(vf))) * (vf >= 0 ? 1 : -1); if (k === 'tank') r = t; this.yr += (r - this.yr) * Math.min(1, 9 * dt); this.vel.set(F.x * vf + Sd.x * vl, F.y * vf + Sd.y * vl, 0); this.skid = Math.abs(vl) > 4 || (sp && Math.abs(vf) > 12) ? 1 : 0; if (this.skid && Math.random() < dt * 14) this.puff('dust', P.x - F.x * 1.6, P.y - F.y * 1.6, P.z + .2, 0, 0, .6, .35, .7, 1.1);
    } else this.yr *= Math.max(0, 1 - .6 * dt);
    this.yaw += this.yr * dt; const s = Math.hypot(v.x, v.y);
    if (s > .4) {
      const d = new V3(v.x / s, v.y / s, 0), q = new V3(-d.y, d.x, 0), al = Math.abs(d.dot(hd(this.yaw))), R = half(k) * al + wid(k) * (1 - al); let bh = null; for (const o of [0, -.85, .85]) { const h = this.cast(new V3(P.x + q.x * o, P.y + q.y * o, P.z + .85), d, s * dt + R); if (h && Math.abs(h.n.z) < .72 && (!bh || h.d < bh.d)) bh = h; }
      if (bh) { const n = new V3(bh.n.x, bh.n.y, 0).normalize(); if (n.dot(d) > 0) n.negate(); const vn = -v.dot(n); if (vn > 0) { v.addScaledVector(n, vn * 1.25).multiplyScalar(.88); this.yr += q.dot(n) * vn * .05; P.addScaledVector(n, Math.max(0, R - bh.d) * .5); this.crash(bh.p, vn); if (vn > 7) this.bhit(bh.p, d, mass(k) * vn); } if (this.state !== 'veh') return; } else { P.x += v.x * dt; P.y += v.y * dt; }
    }
    this.vz -= 19 * dt; P.z += this.vz * dt; g = this.ground(P, 1.8); if (P.z <= g) { if (this.vz < -13) { this.crash(P.clone(), -this.vz * .8); if (this.state !== 'veh') return; } const up = (g - P.z) / Math.max(dt, .001); P.z = g; this.vz = s > 14 ? clamp(up * .55, 0, 9) : 0; } this.tum = Math.max(0, this.tum - dt);
    if (P.z < -2.2 && this.seabed(P) < -3.2) { v.multiplyScalar(Math.max(0, 1 - 4 * dt)); this.wet += dt; P.z -= .5 * this.wet; if (this.wet > 1.4) { this.wet = 0; for (let i = 0; i < 6; i++) this.puff('foam', P.x + rnd(-2, 2), P.y + rnd(-2, 2), -2.4, 0, 0, rnd(2, 5), 1, 1, 1.5, 6); this.leave(true); P.z = -3.7; this.sfx.splash(); this.say('Splash!', 'Swim to shore or find a boat', 3); return; } } else this.wet = 0;
    const at = (d, o) => this.ground(new V3(P.x + d.x * o, P.y + d.y * o, P.z), 1.7), air = P.z > g + .3, a = air ? 0 : at(F, 1.5) - at(F, -1.5), b = air ? 0 : at(Sd, .8) - at(Sd, -.8), tp = air ? this.pitch * .98 : clamp(Math.atan2(a, 3), -.7, .7), tr = (air ? this.roll : clamp(Math.atan2(b, 1.6), -.6, .6)) + this.yr * Math.min(1, s / 30) * .055; this.pitch += (tp - this.pitch) * Math.min(1, 9 * dt); this.roll += (tr - this.roll) * Math.min(1, 9 * dt); this.v = v.dot(hd(this.yaw)); const T = this.trail; if (!T.length || P.distanceTo(T[T.length - 1]) > 2.5) { T.push(P.clone()); if (T.length > 160) T.shift(); } this.carHits(dt);
  }
  sail(dt, f, t, fast, sp) {
    const k = this.kind, P = this.pos, top = TOP[k] * (fast ? 1.15 : 1), F = hd(this.yaw), Sd = new V3(-F.y, F.x, 0), y = k === 'yacht'; let vf = this.vel.dot(F), vl = this.vel.dot(Sd); vf += f * ACC[k] * (f * vf > 0 ? 1 - Math.min(1, Math.abs(vf) / top) : 1) * dt; vf -= vf * (.12 + (sp ? 1 : 0)) * dt; vl *= Math.exp(-1.6 * dt); this.yr += (t * Math.min(1, .25 + Math.abs(vf) / 8) * (y ? .5 : 1.3) * (vf >= -1 ? 1 : -1) - this.yr) * Math.min(1, 4 * dt); this.yaw += this.yr * dt; this.vel.set(F.x * vf + Sd.x * vl, F.y * vf + Sd.y * vl, 0); const s = this.vel.length(), H = half(k);
    if (s > .2) { const d = this.vel.clone().normalize(), n = P.clone().addScaledVector(this.vel, dt), h = this.cast(new V3(P.x, P.y, -1.9), d, s * dt + H * .9), sh = this.seabed(n.clone().addScaledVector(d, H * .7)); if (h || (sh > -3 && sh >= this.seabed(P) - .02)) { if (s > 5) this.crash(P.clone().addScaledVector(d, H), s * .7); if (this.state !== 'veh') return; this.vel.copy(d).multiplyScalar(-Math.min(5, s * .35)); P.addScaledVector(this.vel, dt * 2); } else P.copy(n); }
    P.z = -2.62 - (y ? 0 : .15) + .09 * this.sea * Math.sin(this.t * 2.1) + Math.min(.35, s * .012); this.pitch = Math.min(.13, s * .0045) + .02 * this.sea * Math.sin(this.t * 2.4); this.roll = this.yr * s * -.009 * (y ? .3 : 1) + .03 * Math.sin(this.t * 1.7); this.v = vf; if (s > 5 && Math.random() < dt * (10 + s)) this.puff('foam', P.x - F.x * H + rnd(-.8, .8), P.y - F.y * H + rnd(-.8, .8), -2.5, rnd(-1, 1), rnd(-1, 1), rnd(.5, 2.5), rnd(.25, .5) * (y ? 2 : 1), .9, .35, 3); this.carHits(dt);
  }
  fly(dt, f, t, fast, sp) {
    const K = this.keys, k = this.kind, P = this.pos; let g = this.ground(P, 2.5); const dn = K.has('KeyC') || K.has('ControlLeft');
    if (k === 'heli') {
      const up = (sp - dn) * 15, air = P.z > g + .4; this.v += ((air ? f * (fast ? 62 : 42) : 0) - this.v) * .8 * dt; this.yr += (t * 1.25 - this.yr) * 3 * dt; this.yaw += this.yr * dt; this.vz += (up - this.vz) * 1.8 * dt; const d = hd(this.yaw).multiplyScalar(this.v >= 0 ? 1 : -1), a = Math.abs(this.v), h = this.cast(new V3(P.x, P.y, P.z + 1.6), d, a * dt + 5.5); if (h) { if (a > 24) return this.wreck(h.p); this.v *= -.3; this.crash(h.p, a * .5); if (this.state !== 'veh') return; } else P.addScaledVector(d, a * dt);
      if (P.z + this.vz * dt < g) { if (this.vz < -11) return this.wreck(P.clone()); this.vz = 0; P.z = g; } else P.z += this.vz * dt; this.pitch += ((air ? -this.v / 62 * .32 : 0) - this.pitch) * 3 * dt; this.roll += ((air ? -this.yr * .22 * Math.min(1, a / 20) : 0) - this.roll) * 3 * dt; this.vel.copy(hd(this.yaw)).multiplyScalar(this.v); return;
    }
    const [rot, top, ac] = { jet: [66, 235, 27], prop: [29, 82, 9], airliner: [68, 190, 9] }[k], j = k === 'jet', air = P.z > g + .5, ab = fast && j ? 1.45 : 1, dr = .5 * ac / top; this.v += (Math.max(0, f) * ac * ab - (f < 0 ? (air ? 7 : 14) : 0) - dr * this.v * .9 - (air ? 9.8 * Math.sin(this.pitch) * .75 : f <= 0 ? .6 : 0)) * dt; this.v = clamp(this.v, 0, top * 1.3); const pu = (sp || K.has('ArrowUp') ? 1 : 0) - (dn || K.has('ArrowDown') ? 1 : 0) + (this.stickP || 0), lift = Math.min(1, this.v / rot);
    if (air) { this.roll += (-t * 1.12 * (j ? 1 : .75) - this.roll) * Math.min(1, (j ? 2.8 : 1.4) * dt); this.yaw += Math.tan(-this.roll * .85) * 9.8 * (j ? 3.2 : 2.2) / Math.max(45, this.v) * dt; this.pitch += (clamp(pu, -1, 1) * (j ? .95 : .5) - this.pitch) * Math.min(1, (pu ? 1.5 : .7) * dt); if (this.v < rot * .8) { this.pitch += (-.5 - this.pitch) * 1.4 * dt; this.stall = 1; } } else { this.roll *= Math.max(0, 1 - 6 * dt); this.yaw += t * Math.min(1, this.v / 8) * Math.min(.8, 16 / Math.max(12, this.v)) * dt; this.pitch += ((this.v > rot * .9 ? Math.max(0, pu) * .24 : 0) - this.pitch) * Math.min(1, 2.2 * dt); }
    const c = Math.cos(this.pitch), d = new V3(Math.cos(this.yaw) * c, Math.sin(this.yaw) * c, Math.sin(this.pitch)), H = half(k), h = this.cast(new V3(P.x, P.y, P.z + 2.2), d, this.v * dt + H * .8); if (h && (Math.abs(h.n.z) < .7 || (air && this.v * Math.abs(d.dot(h.n)) > 16))) { if (this.v > 22) return this.wreck(h.p); this.v = 0; } else P.addScaledVector(d, this.v * dt); if (air) P.z -= (1 - lift) * 22 * dt; g = this.ground(P, 2.5);
    if (P.z <= g) { const sink = air ? -d.z * this.v + (1 - lift) * 22 : 0; if (air && (sink > 11 || Math.abs(this.roll) > .55 || g <= -2.5)) return this.wreck(P.clone()); P.z = g; if (air && sink > 2) { this.puff('dust', P.x, P.y, P.z, 0, 0, 1, 1, 1, 2); this.shake = .25; this.sfx.screech(); } } this.vel.copy(d).multiplyScalar(this.v);
    if (this.v > 6 && P.z < 9) for (const v of this.V) if (v.st !== 2 && Math.hypot(v.x - P.x, v.y - P.y) < H * .6 + v.h * .7 && Math.abs(v.z - P.z) < 4) { if (mass(v.k) >= mass(k) && this.v > 22) return this.wreck(new V3(v.x, v.y, v.z)); const r = new V3(v.x - P.x, v.y - P.y, 0); this.push(v, (r.length() > .1 ? r.normalize() : hd(this.yaw)).multiplyScalar(Math.min(20, this.v * .5)), rnd(-3, 3), 3); this.v *= .8; }
  }
  // ---------- one tick
  step(dt) {
    const K = this.keys, f = clamp(K.has('KeyW') - K.has('KeyS') + this.my, -1, 1), t = clamp(K.has('KeyA') - K.has('KeyD') - this.mx, -1, 1), fast = K.has('ShiftLeft') || K.has('ShiftRight'), sp = K.has('Space') ? 1 : 0; this.t += dt; this.msgt -= dt; this.gt -= dt; this.hurt += dt; this.fade = Math.max(0, this.fade - dt * .7); this.shake = Math.max(0, this.shake - dt * 1.6); this.stall = Math.max(0, this.stall - dt * 3); if (this.hurt > 5) this.energy = Math.min(100, this.energy + 7 * dt);
    this.world(dt); this.nearT = this.T.filter(o => !o.off && Math.abs(o.x - this.pos.x) < 180 && Math.abs(o.y - this.pos.y) < 180); if (this.tickN = ((this.tickN || 0) + 1) % 8, this.tickN === 1 || !this.near.length) { this.near.length = 0; for (let i = 0; i < this.ppl.length; i++) { const q = this.ppl[i]; if (Math.abs(q.x - this.pos.x) < 190 && Math.abs(q.y - this.pos.y) < 190) this.near.push(i); } }
    if (!this.edge(dt)) { const n = Math.max(1, Math.ceil(dt / .022)), q = dt / n; for (let i = 0; i < n; i++) { if (this.state !== 'veh') this.foot(q, f, t, fast, sp); else if (CARS.has(this.kind)) this.drive(q, f, t, fast, sp); else if (BOATS.has(this.kind)) this.sail(q, f, t, fast, sp); else this.fly(q, f, t, fast, sp); } }
    if (this.fire && this.gt <= 0 && this.state !== 'chute' && this.kind !== 'airliner' && !this.storm) this.shoot(); this.boltsStep(dt); this.dynStep(dt); this.fallsStep(dt); this.stunStep(dt); this.partsStep(dt);
    const P = this.pos, r = P.x > -2900 && P.x < -1750 && P.y > 540 && P.y < 1400 && P.z < 140; if (r && !this.tres && !this.m) this.crime(100, 'Trespassing on a military base'); this.tres = r; this.police(dt); this.crowd(dt); this.mission(dt); this.guide(dt); this.place(dt);
  }
  place(dt) {
    const P = this.pos; let tg, v; if (this.state === 'veh') { const k = this.kind, dist = EYE[k] || 8.2, car = CARS.has(k) || BOATS.has(k); this.camyaw += wrap(this.yaw - this.camyaw) * Math.min(1, (CARS.has(k) ? 5.5 : 3.5) * dt); const a = this.camyaw + (this.keys.has('KeyB') ? pi : 0) + (this.orbit || 0), py = PLANES.has(k) ? this.pitch * .75 : 0; tg = P.clone(); tg.z += car ? 1.5 : 3; v = new V3(-Math.cos(a) * Math.cos(py), -Math.sin(a) * Math.cos(py), -Math.sin(py)).multiplyScalar(dist + Math.min(5, Math.max(this.vel.length(), this.v) * .045)); v.z += dist * .27; }
    else { const cp = Math.cos(this.campitch), b = new V3(-Math.cos(this.camyaw) * cp, -Math.sin(this.camyaw) * cp, Math.sin(this.campitch)); tg = P.clone(); tg.z += 1.62; if (this.first && this.state === 'foot') { this.eye.copy(tg).addScaledVector(hd(this.camyaw), .2); this.look.copy(b).negate(); return; } tg.x += Math.sin(this.camyaw) * .45; tg.y -= Math.cos(this.camyaw) * .45; v = b.multiplyScalar(this.state !== 'chute' ? 3.4 : 9); }
    const L = v.length(), d = v.clone().normalize(), h = this.cast(tg, d, L); this.eye.copy(tg).addScaledVector(d, h ? Math.max(.5, h.d - .25) : L); this.eye.z = Math.max(this.eye.z, -2.1); this.look.copy(tg).sub(this.eye).normalize(); if (this.shake > 0) { const q = this.shake * .22; this.eye.add(new V3(rnd(-q, q), rnd(-q, q), rnd(-q, q))); }
  }
  // ---------- drawing
  draw() {
    const P = this.pos, E = this.eye, R = this.view, high = E.z > 60, moved = Math.hypot(E.x - (this.lx ?? 1e9), E.y - (this.ly ?? 1e9), (E.z - (this.lz ?? 0)) * .5) > 28; UNI.uTime.value = this.t; const vr = R * (high ? 1.25 : .62);
    if (moved) { this.lx = E.x; this.ly = E.y; this.lz = E.z; for (const s of this.scat) { const r = R * s.k * (high ? 1.25 : 1), r2 = r * r; s.b.n = 0; for (const q of s.it) { const dx = q[0] - E.x, dy = q[1] - E.y; if (dx * dx + dy * dy < r2) s.b.add(q[0], q[1], q[2], q[4], 0, 0, q[3]); } s.b.flush(); } for (const k in this.stB) this.stB[k].n = 0; for (const [k, x, y, z, r] of this.stores) if (Math.hypot(x - E.x, y - E.y) < R * .8) this.stB[k].add(x, y, z, r); for (const k in this.stB) this.stB[k].flush(); this.dirty = 0; }
    if (!this.dirty) { this.dirty = 1; for (const k in this.vB) this.vB[k].n = 0; for (const v of this.V) if (v.st === 0 && !this.dents.has(v) && Math.abs(v.x - E.x) < vr * (v.h > 6 ? 2 : 1) + 30 && Math.abs(v.y - E.y) < vr * (v.h > 6 ? 2 : 1) + 30) this.vB[v.k].add(v.x, v.y, v.z, v.yaw, v.pitch, v.roll, v.s, v.col); for (const k in this.vB) this.vB[k].n0 = this.vB[k].n; }
    for (const k in this.vB) this.vB[k].n = this.vB[k].n0 || 0;
    for (const v of this.V) { if (v.st === 0 && !this.dents.has(v)) continue; let x = v.x, y = v.y, z = v.z, yw = v.yaw, pt = v.pitch, rl = v.roll; if (v.st === 2) { const tu = this.tum > 0 ? (1 - this.tum / 1.3) * 2 * pi : 0; x = P.x; y = P.y; z = P.z + .9 * (1 - Math.cos(tu)); yw = this.yaw; pt = this.pitch; rl = this.roll + tu; } else if (v.st === 1) z += .9 * (1 - Math.cos(v.r)); const D = this.dents.get(v); if (D) { D.n = 0; D.add(x, y, z, yw, pt, rl, v.s, v.col); D.flush(); } else if (v.st !== 4 || Math.hypot(x - E.x, y - E.y) < 5200) this.vB[v.k].add(x, y, z, yw, pt, rl, v.s, v.col); }
    const tr = high ? R * 1.2 : R * .75; for (const o of this.T) if (!o.off && Math.abs(o.x - E.x) < tr && Math.abs(o.y - E.y) < tr) this.vB[o.k].add(o.x, o.y, o.z, o.d[2], 0, 0, o.fade, o.col);
    for (const c of this.cops) if (c.on) this.vB[c.k].add(c.p.x, c.p.y, c.p.z, c.yaw, c.pi, 0, 1, c.col); for (const c of this.helis) if (c.on) this.vB.heli.add(c.p.x, c.p.y, c.p.z, c.yaw, -.12, 0, 1, c.col); for (const c of this.pboats) if (c.on) this.vB.speedboat.add(c.p.x, c.p.y, c.p.z, c.yaw, Math.min(.12, c.v * .004), 0, 1, [.03, .07, .28]); for (const j of this.fj) if (j) this.vB.jet.add(j[0].x, j[0].y, j[0].z, j[1], 0, -.9, 1); for (const k in this.vB) this.vB[k].flush();
    for (const b of this.pB) b.n = 0; if (!high && !this.studio) for (const i of this.near) { const q = this.ppl[i]; if (!q.off) this.pB[q.k].add(q.px, q.py, q.z, q.m ? q.yw : q.r + (q.back ? pi : 0), q.m ? -.12 : 0, 0, q.s, null, q.w ? q.ph : 0); } for (const q of this.stun) this.pB[q.k].add(q.p.x, q.p.y, q.p.z + .2 * Math.sin(q.r), q.yaw, q.r, 0, 1); for (const b of this.pB) b.flush();
    const F = this.fx; for (const k in F) F[k].n = 0; for (const q of this.parts) { if (q.dir) { F[q.k].add(q.x, q.y, q.z, Math.atan2(q.dir.y, q.dir.x), Math.asin(clamp(q.dir.z, -1, 1))); continue; } F[q.k].add(q.x, q.y, q.z, q.a, q.b, q.c, q.s * Math.min(1, q.l / (q.l0 * .35))); } for (const b of this.bolts) F[b.c].add(b.p.x, b.p.y, b.p.z, Math.atan2(b.d.y, b.d.x), Math.asin(clamp(b.d.z, -1, 1)), 0, b.c === 'pink' ? 2.6 : 1.2);
    if (this.storm) F.tornado.add(this.storm.at[0], this.storm.at[1], this.storm.z, -this.t * 5); const m = this.m; if (m) { for (const g of this.tar) if (!g.off) F.target.add(g.x, g.y, g.z, pi); if (m.b) for (const i of m.left) { const r = this.bld[i]; F.marker.add((r[0] + r[1]) / 2, (r[2] + r[3]) / 2, this.bget(i).h); } else if (m.c && this.goal) { const c = this.goal; if (m.a || m.w) { const n = m.c[m.i + 1] || [2 * c.x - P.x, 2 * c.y - P.y]; F.ring.add(c.x, c.y, c.z, Math.atan2(n[1] - c.y, n[0] - c.x), 0, 0, m.a ? 2.4 : 1); } else F.marker.add(c.x, c.y, c.z - .6, 0, 0, 0, 1.8); } } if (this.state === 'chute') F.chute.add(P.x, P.y, P.z, this.camyaw); if (this.wp && !this.studio) F.beam.add(this.wp.x, this.wp.y, this.wpz ??= 0); const pu = .75 + .25 * Math.sin(this.t * 5); if (!this.studio) this.chev.forEach((c, i) => F.chev.add(c[0], c[1], c[2] + .34, c[3], 0, 0, 1.7 * pu)); for (const k in F) F[k].flush();
    for (const b of this.guns) b.n = 0; for (const b of this.av.all) b.n = 0;
    if (this.studio) poseAvatar(this.av, this.shown, ...this.stu, -pi / 2 + this.spin, { idle: this.t }); else if (this.state !== 'veh' && !(this.first && this.state === 'foot')) { const sp = this.vel.length(), mv = sp > .1, ch = this.state === 'chute'; poseAvatar(this.av, this.me, P.x, P.y, P.z, this.yaw, { walk: this.walk, amp: mv && !ch ? (sp > 7 ? .8 : .46) : 0, chute: ch, aim: this.aim > 0, pitch: this.campitch, idle: this.t, gun: this.guns[this.gun] }); }
    for (const b of this.av.all) b.flush(); for (const b of this.guns) b.flush();
    this.camera.position.copy(E); this.camera.up.set(0, 0, 1); this.camera.lookAt(E.x + this.look.x, E.y + this.look.y, E.z + this.look.z);
  }
}
