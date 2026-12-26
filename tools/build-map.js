// Draws apps-script/PortalMap.html from OpenStreetMap outlines.
// Usage: node tools/build-map.js osm.json   (Overpass "out geom" of buildings, highways and leisure around the campus)
// Outlines (c) OpenStreetMap contributors, ODbL. Keep the credit under the map.
const fs = require('fs'), d = JSON.parse(fs.readFileSync(process.argv[2])).elements;
const K = 1.55, X0 = 30, Y0 = 40, W = 820, H = 1010, R = Math.round;
const P = g => g.map(p => [(p.lon - 121.0752) * 107740 * K - X0, (14.6422 - p.lat) * 110600 * K - Y0]);
const rings = e => e.geometry ? [e.geometry] : (e.members || []).filter(m => m.role === 'outer' && m.geometry).map(m => m.geometry);
const box = a => { const x = a.map(p => p[0]), y = a.map(p => p[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
const seen = a => { const b = box(a); return b[2] > 0 && b[0] < W && b[3] > 0 && b[1] < H; };
// Drop points that sit within `t` of a straight line, which squares off noisy outlines.
const simp = (a, t) => { if (a.length < 3) return a; let m = 0, k = 0; const [p, q] = [a[0], a[a.length - 1]], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1e-9; for (let i = 1; i < a.length - 1; i++) { const h = l < 1e-6 ? Math.hypot(a[i][0] - p[0], a[i][1] - p[1]) : Math.abs((q[0] - p[0]) * (p[1] - a[i][1]) - (p[0] - a[i][0]) * (q[1] - p[1])) / l; if (h > m) { m = h; k = i; } } return m > t ? simp(a.slice(0, k + 1), t).slice(0, -1).concat(simp(a.slice(k), t)) : [p, q]; };
const ring = (a, t) => { const m = a.length >> 1; return simp(a.slice(0, m + 1), t).slice(0, -1).concat(simp(a.slice(m), t)).slice(0, -1); };
const path = (a, z) => 'M' + a.map(p => R(p[0]) + ' ' + R(p[1])).join('L') + (z ? 'z' : '');
// id: [OSM name, label, what tapping it filters by, height, label x, label y]
const SITES = [
  ['Bellarmine Hall', 'Bellarmine', 'Bellarmine'], ['Dr. Ricardo Leong Hall', 'Leong', 'q:Leong'], ['Social Sciences Building', 'SocSci', 'q:Social Sciences'], ['Faber Hall', 'Faber', 'q:Faber'],
  ['Dela Costa Hall', 'Dela Costa', 'q:Dela Costa'], ['Manuel V. Pangilinan Student Leadership Center', 'MVP', 'q:MVP'], ['Kostka Hall', 'Kostka', 'Kostka'], ['Berchmans Hall', 'Berchmans', 'Berchmans'], ['Faura Hall', 'Faura', 'Faura'],
  ['Gonzaga Hall', 'Gonzaga', 'Gonzaga'], ['JG School of Management Building', 'JGSOM', 'JGSOM'], ['PLDT-Convergent Technology Center', 'CTC', 'CTC'], ['Science and Engineering Complex C', 'SEC C', 'q:Science Education Complex C'],
  ['Science and Engineering Complex B', 'SEC B', 'q:Science Education Complex B'], ['Science and Engineering Complex A', 'SEC A', 'SEC A'], ['LS Covered Courts', 'Covered courts', 'q:covered court'],
  ['Moro Lorenzo Football Field', 'Moro field', 'q:Moro'], ['Ocampo Field', 'Ocampo field', 'q:Ocampo'], ['Science Education Complex Field', 'SEC field', 'q:SEC Field'], ['Zen Garden', 'Zen Garden', 'q:Zen Garden']];
const NUDGE = { JGSOM: [-34, -30], CTC: [-6, 2], 'SEC C': [-22, 44], 'SEC B': [34, 58], 'SEC A': [26, 2], Kostka: [4, -30], 'Zen Garden': [0, 6], 'SEC field': [0, 2], Bellarmine: [-8, 34], Berchmans: [72, 6], Leong: [0, 24], SocSci: [0, 26], Faber: [0, 6] };
const by = new Map(SITES.map(s => [s[0], s])), sites = [], other = [], solid = [], roads = [], paths = [], green = [];
for (const e of d) for (const g of rings(e)) {
  const a = P(g), t = e.tags; if (a.length < 2 || !seen(a)) continue; const s = by.get(t.name);
  if (t.building || (t.leisure && s)) {
    const r = ring(a, 2.2); if (r.length < 3) continue; const b = box(r); solid.push(b);
    if (s) { const n = NUDGE[s[1]] || [0, 0]; sites.push({ n: s[1], f: s[2], g: t.building ? 0 : 1, p: r.map(p => p.map(R)), x: R((b[0] + b[2]) / 2 + n[0]), y: R((b[1] + b[3]) / 2 + n[1]) }); }
    else other.push(r);
  } else if (t.leisure) green.push(ring(a, 3)); else if (t.highway) (/foot|path|step|corridor|pedestrian/.test(t.highway) ? paths : roads).push(simp(a, 1.5));
}
// Trees fill open ground, kept clear of roads, roofs and labels. A fixed seed keeps the drawing the same each build.
let z = 7; const rnd = () => (z = (z * 16807) % 2147483647) / 2147483647, dist = (p, l) => { let m = 1e9; for (let i = 1; i < l.length; i++) { const [a, b] = [l[i - 1], l[i]], v = [b[0] - a[0], b[1] - a[1]], k = Math.max(0, Math.min(1, ((p[0] - a[0]) * v[0] + (p[1] - a[1]) * v[1]) / (v[0] ** 2 + v[1] ** 2 || 1))); m = Math.min(m, Math.hypot(p[0] - a[0] - k * v[0], p[1] - a[1] - k * v[1])); } return m; };
const trees = []; for (let i = 0; i < 6000 && trees.length < 130; i++) { const p = [rnd() * W, rnd() * H], r = 8 + rnd() * 7; if (solid.some(b => p[0] > b[0] - r - 6 && p[0] < b[2] + r + 6 && p[1] > b[1] - r - 16 && p[1] < b[3] + r + 14) || roads.some(l => dist(p, l) < r + 9) || paths.some(l => dist(p, l) < r + 2) || trees.some(t => Math.hypot(t[0] - p[0], t[1] - p[1]) < t[2] + r + (rnd() < .5 ? 1 : 26))) continue; trees.push([R(p[0]), R(p[1]), R(r)]); }
trees.sort((a, b) => a[1] - b[1]);
sites.sort((a, b) => Math.max(...a.p.map(p => p[1])) - Math.max(...b.p.map(p => p[1]))); other.sort((a, b) => box(a)[3] - box(b)[3]);
const out = { w: W, h: H, green: green.map(a => path(a, 1)).join(''), roads: roads.map(a => path(a)).join(''), paths: paths.map(a => path(a)).join(''), other: other.map(a => a.map(p => p.map(R))), trees, sites };
fs.writeFileSync(__dirname + '/../apps-script/PortalMap.html', '<script>\n/* Campus map, drawn by tools/build-map.js from OpenStreetMap outlines (OpenStreetMap contributors, ODbL). Do not edit by hand. */\nconst CAMPUS=' + JSON.stringify(out) + ';\n</script>\n');
console.log(sites.map(s => s.n).join(', '), '| other', other.length, 'trees', trees.length, 'roads', roads.length, 'missing', SITES.filter(s => !sites.some(x => x.n === s[1])).map(s => s[1]));
