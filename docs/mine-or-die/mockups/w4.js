// biome-ignore-all format: dense drawing code, kept as drawn in the accepted mockups
// biome-ignore-all lint: mockup drawing code, not game code
/* Round 4: Furnace Night (2a) expanded. Isometric engine + wide world, phone view, kit sheet. */
(function () {
  const f1 = (v) => Math.round(v * 10) / 10;
  const hexa = (c) => { c = c.replace('#', ''); if (c.length === 3) c = c.split('').map((x) => x + x).join(''); return [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16)); };
  const rgb = (a) => '#' + a.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const mix = (c, t, k) => { const a = hexa(c), b = hexa(t); return rgb(a.map((v, i) => v + (b[i] - v) * k)); };
  const lighten = (c, k) => mix(c, '#ffffff', k), darken = (c, k) => mix(c, '#000000', k);
  const H = (x, y, s) => { let h = Math.imul(Math.round(x * 4) + 101, 374761393) ^ Math.imul(Math.round(y * 4) + 211, 668265263) ^ Math.imul((s || 0) + 7, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const LC = '#080706', OL = `stroke="${LC}" stroke-width="2.4" stroke-linejoin="miter"`, OR = `stroke="${LC}" stroke-width="1.8" stroke-linejoin="round"`;
  const cT = (c) => lighten(c, .196), cF = (c) => darken(c, .196), cE = (c) => darken(c, .448);
  const GV = { l: ['#33302c', '#2b2825', '#3a3631'], i: ['#3c4854', '#36424e', '#435060'], c: ['#623d25', '#56331f', '#6e4429'], k: ['#2a232e', '#241e28', '#302834'], s: ['#66645d', '#5b5953', '#72706a'] };
  const OC = { i: '#9db4cc', c: '#e0802c', k: '#17151a', s: '#d2cbbb' };
  const WATER = ['#123a35', '#0f302c'], SHALLOW = ['#1f5c54', '#1a504a'], BANK = '#1a1512', FOAM = '#58b8a0';
  const ROCK = { top: ['#6a625a', '#5f5851'], cF: '#4a443e', cE: '#332f2b', strata: '#1e1b18' };
  const noise = (x, y) => 1 + .2 * Math.sin(x * 1.9 + y * 1.3) + .14 * Math.cos(x * .9 - y * 2.3);
  const ellv = (x, y, e) => { const dx = (x + .5 - e[0]) / e[2], dy = (y + .5 - e[1]) / e[3]; return Math.sqrt(dx * dx + dy * dy) / noise(x, y); };
  const MONO = 'ui-monospace,DejaVu Sans Mono,Menlo,monospace';
  let UID = 0;

  function Eng(ox, oy) {
    const P = (x, y, z) => [ox + (x - y) * 26, oy + (x + y) * 13 - (z || 0)];
    const pts = (a, dy) => a.map((p) => f1(p[0]) + ',' + f1(p[1] + (dy || 0))).join(' ');
    const pl = (a, fill) => `<polygon points="${pts(a)}" fill="${fill}" ${OL}/>`;
    const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const line = (a, b, c, w, o) => `<path d="M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round"${o ? ` opacity="${o}"` : ''}/>`;
    const E = { P, pts, pl, line };

    E.box = (x, y, w, d, h, c, z, col) => {
      z = z || 0; const A = P(x, y, z + h), B = P(x + w, y, z + h), C = P(x + w, y + d, z + h), D = P(x, y + d, z + h), C0 = P(x + w, y + d, z), D0 = P(x, y + d, z), B0 = P(x + w, y, z);
      const polys = [[D, C, C0, D0], [B, C, C0, B0], [A, B, C, D]]; if (col) col.push(...polys);
      return pl(polys[0], cF(c)) + pl(polys[1], cE(c)) + pl(polys[2], cT(c));
    };
    E.faceQ = (x, y, w, d, u0, u1, z0, z1) => [P(x + u0 * w, y + d, z1), P(x + u1 * w, y + d, z1), P(x + u1 * w, y + d, z0), P(x + u0 * w, y + d, z0)];
    E.shadow = (x, y, w, d, h) => {
      const fp = [P(x, y, 0), P(x + w, y, 0), P(x + w, y + d, 0), P(x, y + d, 0)], sv = [h * .96, h * .45];
      let s = '<g opacity=".6" fill="#000">'; for (let i = 0; i <= 5; i++) { const t = i / 5; s += `<polygon points="${fp.map((p) => f1(p[0] + sv[0] * t) + ',' + f1(p[1] + sv[1] * t)).join(' ')}"/>`; } return s + '</g>';
    };

    // ---- terrain tile. ter(x,y) -> {t,z}
    E.tile = (x, y, ter) => {
      const t = ter(x, y), z = t.z, h = H(x, y, 3), Q = (u, v) => P(x + u, y + v, z), top = [Q(0, 0), Q(1, 0), Q(1, 1), Q(0, 1)];
      const zs = ter(x, y + 1).z, ze = ter(x + 1, y).z; let s = '';
      const face = (p, q, zn, col, rock, kind) => {
        const hg = z - zn; if (hg <= 0) return '';
        let r = pl([P(p[0], p[1], z), P(q[0], q[1], z), P(q[0], q[1], zn), P(p[0], p[1], zn)], col);
        if (rock) { for (let k = 1; k * 20 < hg; k++) { const zz = z - k * 20; r += line(P(p[0], p[1], zz), P(q[0], q[1], zz), ROCK.strata, 1.4, .75); } if (h > .5 && kind === 'S') { const m = lerp(P(p[0], p[1], z), P(q[0], q[1], z), .3 + h * .3); r += line(m, [m[0], m[1] + hg * .7], ROCK.strata, 1.1, .6); } }
        else r += line(P(p[0], p[1], zn), P(q[0], q[1], zn), FOAM, 2.2, .85);
        return r;
      };
      if (t.t === 'w') {
        const sh = [ter(x - 1, y), ter(x + 1, y), ter(x, y - 1), ter(x, y + 1)].some((n) => n.t !== 'w' && n.t !== 'r'), c = (sh ? SHALLOW : WATER)[h < .6 ? 0 : 1];
        s += `<polygon points="${pts(top)}" fill="${c}" stroke="${c}" stroke-width=".6"/>`;
        if (h > .5) { const q = Q(.5, .5); s += `<path d="M${f1(q[0] - 9)} ${f1(q[1])}q4.5 -3.6 9 0t9 0" stroke="#6fd0b4" stroke-width="1.6" fill="none" stroke-linecap="round" opacity=".75"/>`; }
        return s;
      }
      if (t.t === 'r') {
        s += face([x, y + 1], [x + 1, y + 1], zs, ROCK.cF, true, 'S') + face([x + 1, y + 1], [x + 1, y], ze, ROCK.cE, true, 'E');
        const c = ROCK.top[h < .6 ? 0 : 1]; s += pl(top, c);
        const q = Q(.3 + h * .4, .4 + H(x, y, 4) * .3); s += `<polygon points="${f1(q[0] - 6)},${f1(q[1])} ${f1(q[0])},${f1(q[1] - 3)} ${f1(q[0] + 6)},${f1(q[1])} ${f1(q[0])},${f1(q[1] + 3)}" fill="${darken(c, .16)}"/>`;
        s += `<path d="M${pts([Q(0, 1), Q(0, 0), Q(1, 0)]).replace(/ /g, 'L')}" fill="none" stroke="${lighten(c, .25)}" stroke-width="1.4"/>`;
        return s;
      }
      const arr = GV[t.t], c = arr[h < .6 ? 0 : h < .85 ? 1 : 2];
      if (zs < z) s += face([x, y + 1], [x + 1, y + 1], zs, BANK, false);
      if (ze < z) s += face([x + 1, y + 1], [x + 1, y], ze, darken(BANK, .18), false);
      s += `<polygon points="${pts(top)}" fill="${c}" stroke="#0e0c0b" stroke-opacity=".9" stroke-width="1"/>`;
      const a = Q(.1, .1), b = Q(.9, .1), cc = Q(.9, .9), d = Q(.1, .9);
      s += `<polygon points="${pts([a, b, cc, d])}" fill="none" stroke="${darken(c, .35)}" stroke-width="1" opacity=".85"/>`;
      for (const q of [Q(.2, .2), Q(.8, .2), Q(.8, .8), Q(.2, .8)]) s += `<circle cx="${f1(q[0])}" cy="${f1(q[1])}" r="1.3" fill="${lighten(c, .22)}"/>`;
      if (t.t === 'l' && h > .82) { const q = Q(.5, .55); s += `<ellipse cx="${f1(q[0])}" cy="${f1(q[1])}" rx="9" ry="4" fill="#000" opacity=".22"/>`; }
      if (t.t !== 'l') for (let i = 0; i < 3; i++) { const q = Q(.2 + H(x, y, 20 + i) * .6, .2 + H(x, y, 30 + i) * .6); s += `<polygon points="${f1(q[0] - 3)},${f1(q[1])} ${f1(q[0])},${f1(q[1] - 1.7)} ${f1(q[0] + 3)},${f1(q[1])} ${f1(q[0])},${f1(q[1] + 1.7)}" fill="${OC[t.t]}" ${t.t === 'k' ? 'stroke="#6a6a7a" stroke-width=".8"' : ''}/>`; }
      return s;
    };

    // ---- ores (upright sprites, base at x,y)
    E.ore = (k, x, y, s) => {
      let g;
      if (k === 'i') g = `<polygon points="-9,0 -10,-7 -4,-15 4,-13 10,-5 8,0" fill="#9db4cc" ${OR}/><polygon points="-4,-15 4,-13 10,-5 1,-7" fill="#d4e2f0"/><polygon points="1,-7 10,-5 8,0 0,0" fill="#5d7388"/><path d="M-5 -9L-1 -2" stroke="#e8f2fc" stroke-width="1.2"/>`;
      else if (k === 'c') g = `<circle cx="-4" cy="-6" r="6.5" fill="#e0802c" ${OR}/><circle cx="5" cy="-5" r="5.5" fill="#c86a1c" ${OR}/><circle cx="-6" cy="-8" r="2.2" fill="#ffc08a"/><circle cx="3" cy="-7" r="1.8" fill="#ffc08a"/><circle cx="7" cy="-2" r="1.6" fill="#4aa88a"/>`;
      else if (k === 'k') g = `<polygon points="-9,0 -10,-6 -5,-13 3,-14 9,-8 8,0" fill="#17151a" stroke="#7a7a8c" stroke-width="1.6" stroke-linejoin="round"/><polygon points="-5,-13 3,-14 0,-8" fill="#4a4a5c"/><path d="M-6 -6L-3 -10M2 -5L5 -8" stroke="#c4c4de" stroke-width="1.4" stroke-linecap="round"/>`;
      else g = `<ellipse cx="0" cy="-6" rx="10" ry="7.5" fill="#d2cbbb" ${OR}/><ellipse cx="2" cy="-3" rx="8" ry="4.5" fill="#a8a090"/><ellipse cx="-3" cy="-9" rx="4" ry="2.4" fill="#f2ede0"/><path d="M-1 -12L2 -6L-2 -2" stroke="#6a6458" stroke-width="1.1" fill="none"/>`;
      return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${s || 1})">${g}</g>`;
    };

    // ---- nature
    E.tree = (x, y, s, v) => {
      const d = v ? 'M0 0V-30M0 -14L-11 -27M0 -21L11 -35M0 -30L-6 -43M0 -9L8 -19M0 -27L7 -40' : 'M0 0V-26M0 -13L-10 -25M0 -19L10 -31M0 -26L-5 -38M0 -8L7 -17';
      return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${s})"><ellipse cx="9" cy="0" rx="15" ry="5" fill="#000" opacity=".5"/><path d="${d}" stroke="${LC}" stroke-width="7.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" stroke="#b8a68a" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M-1 -2V-22" stroke="#e0d0b0" stroke-width="1.2"/></g>`;
    };
    E.stump = (x, y, s) => `<g transform="translate(${f1(x)} ${f1(y)}) scale(${s || 1})"><ellipse cx="6" cy="1" rx="12" ry="4" fill="#000" opacity=".5"/><path d="M-8,-9 L-8,0 Q0,5 8,0 L8,-9Z" fill="#7a6a54" ${OR}/><ellipse cy="-9" rx="8" ry="4" fill="#d8c8a8" ${OR}/><ellipse cy="-9" rx="4.5" ry="2.2" fill="none" stroke="#9a8a6a" stroke-width="1"/><ellipse cy="-9" rx="1.6" ry=".8" fill="#9a8a6a"/></g>`;
    E.sapling = (x, y, s) => `<g transform="translate(${f1(x)} ${f1(y)}) scale(${s || 1})"><ellipse cx="4" cy="0" rx="7" ry="2.6" fill="#000" opacity=".45"/><path d="M0 0V-13" stroke="${LC}" stroke-width="4.2" stroke-linecap="round"/><path d="M0 0V-13" stroke="#8a7a5a" stroke-width="2" stroke-linecap="round"/><ellipse cx="-4.5" cy="-13" rx="4.8" ry="2.6" transform="rotate(-25 -4.5 -13)" fill="#7ea040" ${OR}/><ellipse cx="4.5" cy="-15" rx="4.8" ry="2.6" transform="rotate(25 4.5 -15)" fill="#8fb44c" ${OR}/><ellipse cx="0" cy="-19" rx="2.4" ry="3.6" fill="#9cc458" ${OR}/></g>`;

    // ---- people and tools
    const toolSp = (k) => {
      const hd = '#8a5a2e', mt = '#b8c0c8';
      if (k === 'pick') return `<path d="M0 0L0 -30" stroke="${LC}" stroke-width="5" stroke-linecap="round"/><path d="M0 0L0 -30" stroke="${hd}" stroke-width="2.6" stroke-linecap="round"/><path d="M-13,-26 Q0,-38 13,-26 Q0,-33 -13,-26Z" fill="${mt}" ${OR}/>`;
      if (k === 'axe') return `<path d="M0 0L0 -30" stroke="${LC}" stroke-width="5" stroke-linecap="round"/><path d="M0 0L0 -30" stroke="${hd}" stroke-width="2.6" stroke-linecap="round"/><path d="M1,-30 L13,-34 L13,-20 L1,-23Z" fill="${mt}" ${OR}/><path d="M12 -33V-21" stroke="#eef2f6" stroke-width="1.3"/>`;
      if (k === 'hammer') return `<path d="M0 0L0 -28" stroke="${LC}" stroke-width="5" stroke-linecap="round"/><path d="M0 0L0 -28" stroke="${hd}" stroke-width="2.6" stroke-linecap="round"/><rect x="-9" y="-36" width="18" height="9" rx="1.5" fill="${mt}" ${OR}/><rect x="-9" y="-36" width="18" height="3" fill="#eef2f6"/>`;
      return `<path d="M0 0L0 -28" stroke="${LC}" stroke-width="6" stroke-linecap="round"/><path d="M0 0L0 -28" stroke="${mt}" stroke-width="3" stroke-linecap="round"/><path d="M-6,-28 Q-8,-38 0,-37 L0,-33 Q-3,-33 -3,-30Z" fill="${mt}" ${OR}/>`;
    };
    E.tool = (k, x, y, s) => `<g transform="translate(${f1(x)} ${f1(y)}) scale(${s || 1})">${toolSp(k)}</g>`;
    E.fig = (x, y, p, o) => {
      o = o || {}; const b = p.body, back = o.face === 'b', sc = (o.s || .86), fl = o.flip ? -1 : 1;
      const ol = `stroke="${darken(b, .75)}" stroke-width="1.7" stroke-linejoin="round"`;
      let g = `<ellipse cx="6" cy="1" rx="13" ry="4.5" fill="#000" opacity=".65"/>`;
      g += `<rect x="-6.5" y="-13" width="5.5" height="13" rx="1.6" fill="${darken(b, .45)}" ${ol}/><rect x="1" y="-13" width="5.5" height="13" rx="1.6" fill="${darken(b, .45)}" ${ol}/>`;
      if (o.carry) g += `<rect x="-13" y="-30" width="5.5" height="11" rx="2.7" fill="${b}" ${ol}/><rect x="7.5" y="-30" width="5.5" height="11" rx="2.7" fill="${b}" ${ol}/>`;
      else if (o.tool) g += `<rect x="-13" y="-28" width="5.5" height="15" rx="2.7" fill="${b}" ${ol}/><rect x="6" y="-31" width="5.5" height="13" rx="2.7" fill="${b}" ${ol} transform="rotate(-25 8 -28)"/>`;
      else g += `<rect x="-13" y="-28" width="5.5" height="15" rx="2.7" fill="${b}" ${ol}/><rect x="7.5" y="-28" width="5.5" height="15" rx="2.7" fill="${b}" ${ol}/>`;
      g += `<rect x="-8.5" y="-30" width="17" height="19" rx="4" fill="${b}" ${ol}/><rect x="-8.5" y="-17" width="17" height="3.2" fill="${p.acc}"/>`;
      if (back) g += `<rect x="-5" y="-27" width="10" height="9" rx="2" fill="${darken(b, .3)}"/>`;
      g += `<circle cy="-38" r="8.6" fill="${back ? darken(p.hat, .35) : '#d9b48a'}" ${ol}/>`;
      if (!back) g += `<circle cx="-3" cy="-38" r="1.5" fill="#1a1a1a"/><circle cx="3" cy="-38" r="1.5" fill="#1a1a1a"/>`;
      g += `<path d="M-10,-39 C-10,-53 10,-53 10,-39 Z" fill="${p.hat}" ${ol}/><rect x="-11" y="-41" width="22" height="3.4" rx="1.5" fill="${p.hat}" ${ol}/>`;
      g += back ? `<circle cx="0" cy="-47" r="3.2" fill="#8a7a50"/>` : `<circle cx="0" cy="-47" r="3.6" fill="#fff6c8"/><circle cx="0" cy="-47" r="11" fill="#ffd27a" opacity=".28"/>`;
      if (o.carry) g += `<g transform="translate(0 -28) scale(.78)">${E.item(o.carry, 0, 0, 1)}</g>`;
      if (o.tool) g += `<g transform="translate(13 -21) rotate(18)">${toolSp(o.tool)}</g>`;
      return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${sc * fl} ${sc})">${g}</g>`;
    };

    // ---- iso mini box for items, origin at base centre
    const mb = (w, h, c, z0) => {
      z0 = z0 || 0; const y0 = -z0;
      return `<polygon points="${-w},${y0 - h} 0,${y0 + w / 2 - h} 0,${y0 + w / 2} ${-w},${y0}" fill="${cF(c)}" ${OR}/><polygon points="0,${y0 + w / 2 - h} ${w},${y0 - h} ${w},${y0} 0,${y0 + w / 2}" fill="${cE(c)}" ${OR}/><polygon points="0,${y0 - w / 2 - h} ${w},${y0 - h} 0,${y0 + w / 2 - h} ${-w},${y0 - h}" fill="${cT(c)}" ${OR}/>`;
    };
    E.item = (k, x, y, s) => {
      let g = '';
      if ('ickl'.includes(k) && k.length === 1 && k !== 'l') return E.ore(k === 'l' ? 's' : k, x, y, (s || 1) * .85);
      if (k === 's') return E.ore('s', x, y, (s || 1) * .85);
      if (k === 'wood') g = `<rect x="-13" y="-9" width="26" height="9" rx="4" fill="#8a5a2e" ${OR}/><rect x="-10" y="-17" width="22" height="9" rx="4" fill="#9a6a38" ${OR}/><ellipse cx="13" cy="-4.5" rx="3.2" ry="4.4" fill="#d8b078" ${OR}/><ellipse cx="12" cy="-12.5" rx="3.2" ry="4.4" fill="#e0b880" ${OR}/><path d="M-8 -5H8M-6 -13H6" stroke="#6a4020" stroke-width="1"/>`;
      else if (k === 'iplate') g = mb(11, 3.5, '#9fb4c8') + mb(11, 3.5, '#8aa0b6', 5) + `<path d="M-6 -9L4 -4" stroke="#e8f2fc" stroke-width="1.2"/>`;
      else if (k === 'cplate') g = mb(11, 3.5, '#e0802c') + mb(11, 3.5, '#c86a1c', 5) + `<path d="M-6 -9L4 -4" stroke="#ffc08a" stroke-width="1.2"/>`;
      else if (k === 'brick') g = mb(9, 8, '#a8502f') + `<path d="M-9 -4L0 .5L9 -4M0 -12V0" stroke="#d8a888" stroke-width="1" fill="none" opacity=".8"/>`;
      else if (k === 'plank') g = mb(12, 2.6, '#d9a868') + mb(12, 2.6, '#c89858', 3.6) + mb(12, 2.6, '#e0b878', 7.2) + `<path d="M-8 -9L6 -2" stroke="#8a5a2e" stroke-width="1"/>`;
      else if (k === 'gear') { let d = ''; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.2832, r = i % 2 ? 8.6 : 11.8; d += (i ? 'L' : 'M') + f1(Math.cos(a) * r) + ' ' + f1(Math.sin(a) * r * .9 - 11); } g = `<path d="${d}Z" fill="#a4aab4" ${OR}/><circle cy="-11" r="5.2" fill="#6a707a" ${OR}/><circle cy="-11" r="2.4" fill="#1a1a1e"/>`; }
      else if (k === 'wire') g = `<ellipse cy="-3" rx="11" ry="5" fill="#a85a1c" ${OR}/><rect x="-11" y="-12" width="22" height="9" fill="#c86a1c"/><ellipse cy="-12" rx="11" ry="5" fill="#e0802c" ${OR}/><ellipse cy="-12" rx="5" ry="2.2" fill="#1a1410"/><path d="M-11 -12V-3M11 -12V-3" stroke="#080706" stroke-width="1.8"/><path d="M11 -4Q20 -4 22 -12" stroke="#e0802c" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
      else if (k === 'crate') g = mb(12, 13, '#b8863e') + `<path d="M-12 -13L0 -7M0 -7L12 -13M-12 0L0 6" stroke="#6a4a1c" stroke-width="1.3" fill="none"/><path d="M-12 -13V0M0 -7V6M12 -13V0" stroke="#6a4a1c" stroke-width="1.6"/>`;
      else if (k === 'motor') g = `<rect x="-11" y="-5" width="22" height="5" rx="1.5" fill="#4a5058" ${OR}/><path d="M-9,-6 L-9,-19 Q0,-14 9,-19 L9,-6 Q0,-1 -9,-6Z" fill="#5a86a6" ${OR}/><ellipse cy="-19" rx="9" ry="4" fill="#8ab0d0" ${OR}/><rect x="-9" y="-12" width="18" height="3.4" fill="#e0802c"/><rect x="-2" y="-27" width="4" height="8" fill="#c4cad2" ${OR}/>`;
      else if (k === 'kit') g = mb(12, 9, '#6a7886') + mb(12, 3, '#d9772a', 9) + `<path d="M-4 -16L5 -12M-4 -12L5 -16" stroke="#080706" stroke-width="1.8"/><circle cx="-9" cy="-2" r="1.3" fill="#c4cad2"/><circle cx="9" cy="-2" r="1.3" fill="#c4cad2"/>`;
      return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${s || 1})">${g}</g>`;
    };

    // ---- machines
    E.pit = (m, col) => {
      let s = E.box(m.x, m.y, m.w, m.d, 8, '#6a645c', 0, col); const i = .45;
      const hp = [P(m.x + i, m.y + i, 8), P(m.x + m.w - i, m.y + i, 8), P(m.x + m.w - i, m.y + m.d - i, 8), P(m.x + i, m.y + m.d - i, 8)], id = 'cp' + (UID++);
      s += `<clipPath id="${id}"><polygon points="${pts(hp)}"/></clipPath><polygon points="${pts(hp)}" fill="#0a0908" ${OL}/><g clip-path="url(#${id})"><polygon points="${pts(hp, 16)}" fill="#ff8a1f"/><polygon points="${pts(hp, 16)}" fill="none" stroke="#ffd36a" stroke-width="5" opacity=".6"/></g>`;
      const j = .9, hp2 = [P(m.x + j, m.y + j, 8), P(m.x + m.w - j, m.y + j, 8), P(m.x + m.w - j, m.y + m.d - j, 8), P(m.x + j, m.y + m.d - j, 8)]; s += `<polygon points="${pts(hp2, 6)}" fill="none" stroke="#2a2420" stroke-width="1.6" opacity=".8"/>`;
      for (let k = 0; k < 12; k++) if (k % 2 === 0) s += pl(E.faceQ(m.x, m.y, m.w, m.d, k / 12, (k + 1) / 12, 0, 8), '#222222');
      return s;
    };
    E.smelter = (m, col) => {
      const c = '#5c564f', h = 58; let s = E.box(m.x, m.y, 2, 2, h, c, 0, col) + E.box(m.x + 1.15, m.y + .15, .55, .55, 40, '#3a3530', h, col) + E.box(m.x + .25, m.y + .3, .7, .7, 6, '#2a2622', h, col);
      s += pl(E.faceQ(m.x, m.y, 2, 2, .12, .58, 5, 36), '#0a0908');
      s += `<polygon points="${pts([P(m.x + .3 * 2, m.y + 2, 5), P(m.x + .46 * 2, m.y + 2, 5), P(m.x + .38 * 2, m.y + 2, 24)])}" fill="#ff9a2a"/><polygon points="${pts([P(m.x + .42, m.y + 2, 5), P(m.x + .6, m.y + 2, 5), P(m.x + .52, m.y + 2, 15)])}" fill="#ffd36a"/>`;
      for (const z of [18, 27, 36]) s += pl(E.faceQ(m.x, m.y, 2, 2, .68, .9, z, z + 3.5), darken(c, .4));
      for (let k = 0; k < 8; k++) s += pl(E.faceQ(m.x, m.y, 2, 2, k / 8, (k + 1) / 8, 0, 5), k % 2 ? '#2a2a2a' : '#ff9a2a');
      const gq = P(m.x + 1.24, m.y + 2, 48); s += `<circle cx="${f1(gq[0])}" cy="${f1(gq[1])}" r="4.6" fill="#a4a098" stroke="#111" stroke-width="1.3"/><path d="M${f1(gq[0])} ${f1(gq[1])}l2.6 -2.2" stroke="#111" stroke-width="1.3"/>`;
      s += line(P(m.x + 2, m.y + .4, h), P(m.x + 2, m.y + .4, 6), darken(c, .5), 4.4) + line(P(m.x + 2, m.y + .4, h), P(m.x + 2, m.y + .4, 6), lighten(c, .25), 1.3);
      const sm = P(m.x + 1.45, m.y + .42, 104); s += `<g fill="#d8d8d8" opacity=".3"><circle cx="${f1(sm[0])}" cy="${f1(sm[1])}" r="7"/><circle cx="${f1(sm[0] + 7)}" cy="${f1(sm[1] - 13)}" r="9"/><circle cx="${f1(sm[0] + 3)}" cy="${f1(sm[1] - 28)}" r="11"/></g>`;
      return s;
    };
    E.crafter = (m, col) => {
      const c = '#4d5866', h = 46; let s = E.box(m.x, m.y, 2, 2, h, c, 0, col) + E.box(m.x - .06, m.y - .06, 2.12, 2.12, 4, '#d9772a', 38, col);
      s += E.box(m.x + .15, m.y + .15, .22, .22, 34, '#2e3640', h, col) + E.box(m.x + 1.63, m.y + .15, .22, .22, 34, '#2e3640', h, col) + E.box(m.x + .15, m.y + .15, 1.7, .22, 7, '#d9772a', h + 34, col) + E.box(m.x + .8, m.y + .16, .4, .3, 18, '#a4aab4', h + 16, col);
      s += pl(E.faceQ(m.x, m.y, 2, 2, .1, .5, 6, 22), '#0a0908') + pl(E.faceQ(m.x, m.y, 2, 2, .62, .9, 24, 38), '#10281a') + pl(E.faceQ(m.x, m.y, 2, 2, .66, .86, 27, 35), '#3ecf7a');
      for (const [u, z] of [[.58, 8], [.7, 8], [.82, 8]]) { const q = P(m.x + u * 2, m.y + 2, z); s += `<circle cx="${f1(q[0])}" cy="${f1(q[1])}" r="2.4" fill="${u > .75 ? '#ff5a3a' : '#ffd36a'}" stroke="#111" stroke-width="1"/>`; }
      for (let k = 0; k < 8; k++) s += pl(E.faceQ(m.x, m.y, 2, 2, k / 8, (k + 1) / 8, 0, 4), k % 2 ? '#2a2a2a' : '#d9772a');
      s += line(P(m.x + 2, m.y + .5, 40), P(m.x + 2, m.y + .5, 6), '#2e3640', 4) + line(P(m.x + 2, m.y + 1.4, 36), P(m.x + 2, m.y + 1.4, 8), '#2e3640', 4);
      return s;
    };
    E.mine = (m, col) => {
      const c = '#7a736a'; let s = E.box(m.x, m.y, 1.3, 1.3, 20, c, 0, col) + E.box(m.x + .22, m.y + .22, .86, .86, 18, lighten(c, .12), 20, col) + E.box(m.x + 1.0, m.y + .3, .4, .5, 10, '#5a544d', 6, col);
      s += pl(E.faceQ(m.x + .22, m.y + .22, .86, .86, .2, .8, 22, 32), '#0a0908');
      for (let k = 0; k < 6; k++) s += pl(E.faceQ(m.x, m.y, 1.3, 1.3, k / 6, (k + 1) / 6, 0, 4), k % 2 ? '#2a2a2a' : '#ffcf3a');
      const tp = P(m.x + .65, m.y + .65, 38), ap = [tp[0], tp[1] - 30];
      s += `<path d="M${f1(tp[0] - 13)} ${f1(tp[1] + 2)}L${f1(ap[0])} ${f1(ap[1])}L${f1(tp[0] + 13)} ${f1(tp[1] + 2)}M${f1(tp[0] - 7)} ${f1(tp[1] - 12)}H${f1(tp[0] + 7)}" stroke="#080706" stroke-width="6" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M${f1(tp[0] - 13)} ${f1(tp[1] + 2)}L${f1(ap[0])} ${f1(ap[1])}L${f1(tp[0] + 13)} ${f1(tp[1] + 2)}M${f1(tp[0] - 7)} ${f1(tp[1] - 12)}H${f1(tp[0] + 7)}" stroke="#a4a098" stroke-width="2.6" fill="none" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${f1(ap[0])}" cy="${f1(ap[1])}" r="5" fill="#c8c4bc" stroke="#080706" stroke-width="2"/><circle cx="${f1(ap[0])}" cy="${f1(ap[1])}" r="1.8" fill="#080706"/><circle cx="${f1(tp[0] + 15)}" cy="${f1(tp[1] + 8)}" r="3" fill="#fff0a0"/><circle cx="${f1(tp[0] + 15)}" cy="${f1(tp[1] + 8)}" r="9" fill="#ffd27a" opacity=".3"/>`;
      return s;
    };
    E.belt = (path, mode) => {
      const q = path.map((p) => P(p[0], p[1], 0)), d = 'M' + q.map((p) => f1(p[0]) + ' ' + f1(p[1])).join(' L');
      return `<g fill="none" stroke-linejoin="round" stroke-linecap="butt"><path d="${d}" transform="translate(0 4)" stroke="${LC}" stroke-width="26"/><path d="${d}" transform="translate(0 4)" stroke="#2e2b27" stroke-width="21"/><path d="${d}" stroke="#5c564f" stroke-width="21"/><path d="${d}" stroke="#d9772a" stroke-width="16" stroke-dasharray="4 8"/></g>`;
    };
    E.foundation = (m) => {
      const a = P(m.x, m.y, 0), b = P(m.x + 2, m.y, 0), c = P(m.x + 2, m.y + 2, 0), d = P(m.x, m.y + 2, 0);
      let s = `<polygon points="${pts([a, b, c, d])}" fill="#ffd36a" opacity=".16" stroke="#ffd36a" stroke-width="2" stroke-dasharray="7 5"/>`;
      s += E.box(m.x + .15, m.y + .15, 1.7, 1.7, 12, '#5c564f') + `<g opacity=".55">${E.box(m.x + .3, m.y + .3, 1.4, 1.4, 18, '#5c564f', 12)}</g>`;
      for (const [px, py] of [[m.x, m.y], [m.x + 2, m.y], [m.x + 2, m.y + 2], [m.x, m.y + 2]]) s += E.line(P(px, py, 0), P(px, py, 40), LC, 5) + E.line(P(px, py, 0), P(px, py, 40), '#d9a868', 2.6);
      s += E.line(P(m.x, m.y + 2, 40), P(m.x + 2, m.y + 2, 40), '#d9a868', 3) + E.line(P(m.x + 2, m.y, 40), P(m.x + 2, m.y + 2, 40), '#d9a868', 3);
      return s;
    };
    return E;
  }

  // ================= scene builder =================
  function world(cfg) {
    const E = Eng(cfg.ox, cfg.oy), P = E.P, W = cfg.W, Hh = cfg.H;
    const memo = new Map();
    const ter = (x, y) => {
      const k = x + ',' + y; if (memo.has(k)) return memo.get(k); let r = { t: 'l', z: 0 };
      if ((cfg.lakes || []).some((e) => ellv(x, y, e) < 1)) r = { t: 'w', z: -8 };
      else { let done = false; for (const e of cfg.mounts || []) { const v = ellv(x, y, e); if (v < .5 && e[4] !== 1) { r = { t: 'r', z: 46 }; done = true; break; } if (v < 1) { r = { t: 'r', z: 22 }; done = true; break; } }
        if (!done) for (const p of cfg.patches || []) if (ellv(x, y, [p.cx, p.cy, p.rx, p.ry]) < 1) { r = { t: p.o, z: 0 }; break; } }
      memo.set(k, r); return r;
    };
    const rects = []; const addR = (x0, y0, x1, y1, m) => rects.push([x0 - m, y0 - m, x1 + m, y1 + m]);
    for (const m of cfg.machines) { const w = m.t === 'mine' ? 1.3 : m.t === 'pit' ? m.w : 2, d = m.t === 'mine' ? 1.3 : m.t === 'pit' ? m.d : 2; addR(m.x, m.y, m.x + w, m.y + d, .5); }
    for (const b of cfg.belts) for (let i = 0; i + 1 < b.p.length; i++) { const a = b.p[i], c = b.p[i + 1]; addR(Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[0], c[0]), Math.max(a[1], c[1]), .9); }
    for (const f of cfg.foundations || []) addR(f.x, f.y, f.x + 2, f.y + 2, .8);
    for (const p of cfg.players) addR(p.x, p.y, p.x, p.y, .6);
    for (const p of cfg.props || []) addR(p[0], p[1], p[0], p[1], .6);
    for (const p of cfg.fixed || []) addR(p.x, p.y, p.x, p.y, .5);
    const occ = (x, y) => rects.some((r) => x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]);

    let flat = [], rocks = [], objs = [], ground = '', defs = '';
    // bounds
    for (let x = -12; x < 110; x++) for (let y = -12; y < 110; y++) { const p = P(x, y, 0); if (p[0] < -80 || p[0] > W + 80 || p[1] < -110 || p[1] > Hh + 110) continue; const t = ter(x, y); (t.z > 0 ? rocks : flat).push({ k: x + y, x, s: E.tile(x, y, ter) }); }
    // ore sprites
    for (let x = -12; x < 110; x++) for (let y = -12; y < 110; y++) { const t = ter(x, y); if ('icks'.includes(t.t) && t.t !== 'l') { const p = P(x + .5, y + .5, 0); if (p[0] < -40 || p[0] > W + 40 || p[1] < -40 || p[1] > Hh + 60) continue; if (H(x, y, 11) < .5 && !occ(x + .5, y + .5)) { const jx = (H(x, y, 12) - .5) * .5, jy = (H(x, y, 13) - .5) * .5, q = P(x + .5 + jx, y + .5 + jy, 0); objs.push({ k: x + y + .5 + jx + jy, s: E.ore(t.t, q[0], q[1] + 4, 1.05) }); } } }
    // forests
    for (const f of cfg.forests || []) for (let x = Math.floor(f[0] - f[2]) - 1; x <= f[0] + f[2] + 1; x++) for (let y = Math.floor(f[1] - f[3]) - 1; y <= f[1] + f[3] + 1; y++) {
      if (ter(x, y).t !== 'l' || ellv(x, y, f) >= 1 || occ(x + .5, y + .5)) continue; const r = H(x, y, 5), dn = f[4]; if (r > dn) continue;
      const jx = (H(x, y, 6) - .5) * .6, jy = (H(x, y, 7) - .5) * .6, q = P(x + .5 + jx, y + .5 + jy, 0), k = x + y + 1 + jx + jy, rr = r / dn;
      if (rr < .62) objs.push({ k, s: E.tree(q[0], q[1], .85 + H(x, y, 8) * .35, H(x, y, 9) > .5) }); else if (rr < .8) objs.push({ k, s: E.stump(q[0], q[1], 1) }); else objs.push({ k, s: E.sapling(q[0], q[1], 1.05) });
    }
    for (const f of cfg.fixed || []) { const q = P(f.x, f.y, 0); objs.push({ k: f.x + f.y, s: f.t === 'tree' ? E.tree(q[0], q[1], f.s || 1, f.v) : f.t === 'stump' ? E.stump(q[0], q[1], 1) : E.sapling(q[0], q[1], 1.05) }); }
    // belts + items
    for (const b of cfg.belts) { ground += E.belt(b.p); for (const it of b.items || []) { const q = P(it[0], it[1], 0); objs.push({ k: it[0] + it[1] + .3, s: E.item(it[2], q[0], q[1] - 5, .62) }); } }
    // machines
    const clips = {};
    for (const m of cfg.machines) {
      const col = []; if (m.id) clips[m.id] = col;
      if (m.t === 'pit') { ground += E.shadow(m.x, m.y, m.w, m.d, 8); ground = `<circle cx="${P(m.x + m.w / 2, m.y + m.d / 2, 0)[0]}" cy="${P(m.x + m.w / 2, m.y + m.d / 2, 0)[1]}" r="130" fill="url(#pg)"/>` + ground; objs.push({ k: m.x + m.y + m.w + m.d - 1.9, s: E.pit(m, col) }); }
      else if (m.t === 'smelter') { ground += E.shadow(m.x, m.y, 2, 2, 58); const q = P(m.x + .8, m.y + 2.4, 0); ground += `<ellipse cx="${q[0]}" cy="${q[1]}" rx="46" ry="20" fill="#ff8a1f" opacity=".16"/>`; objs.push({ k: m.x + m.y + 2.1, s: E.smelter(m, col) }); }
      else if (m.t === 'crafter') { ground += E.shadow(m.x, m.y, 2, 2, 46); objs.push({ k: m.x + m.y + 2.1, s: E.crafter(m, col) }); }
      else { ground += E.shadow(m.x, m.y, 1.3, 1.3, 30); objs.push({ k: m.x + m.y + .7, s: E.mine(m, col) }); }
    }
    for (const f of cfg.foundations || []) objs.push({ k: f.x + f.y + 2.1, s: E.foundation(f) });
    for (const p of cfg.props || []) { const q = P(p[0], p[1], 0); objs.push({ k: p[0] + p[1], s: E.item(p[2], q[0], q[1], 1.1) }); }
    // players
    const ghosts = []; const tags = [];
    for (const p of cfg.players) {
      const q = P(p.x, p.y, 0), pp = { body: p.col[0], acc: p.col[1], hat: p.col[2] };
      objs.push({ k: p.x + p.y, s: E.fig(q[0], q[1], pp, p) });
      if (p.hid) ghosts.push({ s: E.fig(q[0], q[1], pp, p), clip: clips[p.hid] });
      tags.push(`<text x="${f1(q[0])}" y="${f1(q[1] + 15)}" text-anchor="middle" font-size="11" font-weight="800" fill="#ffb347" stroke="#0c0b0a" stroke-width="3" paint-order="stroke" font-family="${MONO}">${p.name}</text>`);
    }
    defs += `<radialGradient id="pg"><stop offset="0" stop-color="#ff8a1f" stop-opacity=".5"/><stop offset="1" stop-color="#ff8a1f" stop-opacity="0"/></radialGradient><radialGradient id="vg" cx="50%" cy="52%" r="72%"><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient><filter id="gr" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 .6  0 0 0 0 .4  0 0 0 0 .3  0 0 0 .2 0"/></filter>`;
    let gh = '';
    ghosts.forEach((g, i) => { if (!g.clip) return; defs += `<clipPath id="gc${i}">${g.clip.map((pp) => `<polygon points="${pts(pp)}"/>`).join('')}</clipPath><filter id="gh${i}" x="-40%" y="-40%" width="180%" height="180%"><feMorphology in="SourceAlpha" operator="dilate" radius="1.8" result="d"/><feFlood flood-color="#ffe9a8" result="c"/><feComposite in="c" in2="d" operator="in" result="o"/><feComposite in="o" in2="SourceAlpha" operator="out"/></filter>`; gh += `<g clip-path="url(#gc${i})"><g opacity=".42">${g.s}</g><g filter="url(#gh${i})">${g.s}</g></g>`; });
    function pts(a) { return E.pts(a); }
    const byK = (a, b) => a.k - b.k || (a.x || 0) - (b.x || 0);
    flat.sort(byK); rocks.sort(byK); objs.sort(byK);
    let merged = flat.map((c) => c.s).join('') + ground, ci = 0, oi = 0;
    while (ci < rocks.length || oi < objs.length) { if (oi >= objs.length || (ci < rocks.length && rocks[ci].k <= objs[oi].k)) merged += rocks[ci++].s; else merged += objs[oi++].s; }
    return { defs, body: merged + gh + tags.join(''), W, H: Hh };
  }
  const wrap = (r, extra) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r.W} ${r.H}" width="${r.W}" height="${r.H}"><defs>${r.defs}</defs><rect width="${r.W}" height="${r.H}" fill="#2b2825"/>${r.body}<rect width="${r.W}" height="${r.H}" filter="url(#gr)"/><rect width="${r.W}" height="${r.H}" fill="url(#vg)"/>${extra || ''}</svg>`;
  const mount = (svg, w, h) => { document.documentElement.style.background = '#1b1a18'; document.body.style.cssText = `margin:0;width:${w}px;height:${h}px;overflow:hidden`; document.body.innerHTML = svg; };

  const C = { a: ['#a8794a', '#ffd36a', '#ffd36a'], b: ['#5a86a6', '#ffd36a', '#ffd36a'], g: ['#6a9a5a', '#e8e0c0', '#e8e0c0'], r: ['#b8503a', '#ffd36a', '#ff9a4a'] };

  // ================= WIDE WORLD =================
  function wide() {
    const cfg = {
      W: 1600, H: 1000, ox: 696, oy: -111,
      lakes: [[7.2, 20.3, 4.6, 3.0]], mounts: [[25.7, 0.5, 4.6, 3.4], [49.5, 20.5, 2.6, 2.2, 1], [26.5, 47.5, 2.6, 2.1, 1]],
      patches: [
        { o: 'i', cx: 15, cy: 29.2, rx: 3.6, ry: 5.3 }, { o: 'c', cx: 31, cy: 14, rx: 3.3, ry: 2.9 }, { o: 'k', cx: 25.5, cy: 31, rx: 3.1, ry: 3.4 }, { o: 's', cx: 37.6, cy: 20, rx: 2.3, ry: 2.1 },
        { o: 'c', cx: 9.5, cy: 10, rx: 1.9, ry: 1.7 }, { o: 'i', cx: 36, cy: 30.2, rx: 1.9, ry: 1.8 }, { o: 'k', cx: 30, cy: 7, rx: 1.9, ry: 1.7 }, { o: 's', cx: 20, cy: 6.4, rx: 1.8, ry: 1.6 },
      ],
      forests: [[13.9, 6.1, 4.2, 2.6, .85], [26.6, 41.8, 6, 3.5, .9], [44.5, 27.5, 6, 4, .85], [12.6, 38.5, 3, 2.6, .85], [22.8, 11.6, 2.8, 2, .7], [40, 8, 3, 2.6, .8]],
      machines: [
        { t: 'pit', x: 24, y: 20, w: 3, d: 3 },
        { t: 'smelter', x: 14, y: 21, id: 's1' }, { t: 'crafter', x: 19, y: 21, id: 'c1' },
        { t: 'smelter', x: 25, y: 13, id: 's2' }, { t: 'crafter', x: 31, y: 19, id: 'c2' },
        { t: 'mine', x: 13.3, y: 25.2 }, { t: 'mine', x: 13.3, y: 29.4 }, { t: 'mine', x: 15.4, y: 25.2 }, { t: 'mine', x: 15.4, y: 29.4 },
        { t: 'mine', x: 29.6, y: 12.3 }, { t: 'mine', x: 29.6, y: 14.4 },
        { t: 'mine', x: 23.8, y: 28.0 }, { t: 'mine', x: 26.0, y: 30.8 },
        { t: 'mine', x: 36.2, y: 19.4 },
        { t: 'mine', x: 9.0, y: 9.4 }, { t: 'mine', x: 35.4, y: 29.6 }, { t: 'mine', x: 29.4, y: 6.4 }, { t: 'mine', x: 19.4, y: 5.8 },
      ],
      belts: [
        { p: [[15, 34], [15, 23]], items: [[15, 32.5, 'i'], [15, 31, 'i'], [15, 27.6, 'i'], [15, 24.2, 'i']] },
        { p: [[16, 22], [19, 22]], items: [[17.2, 22, 'iplate'], [18.3, 22, 'iplate']] },
        { p: [[21, 22], [24, 22]], items: [[22, 22, 'gear'], [23.1, 22, 'gear']] },
        { p: [[33, 14], [27, 14]], items: [[32.3, 14, 'c'], [31, 14, 'c'], [28.4, 14, 'c']] },
        { p: [[26, 15], [26, 20]], items: [[26, 16.1, 'cplate'], [26, 17.4, 'cplate'], [26, 18.7, 'wire']] },
        { p: [[25.5, 33.5], [25.5, 23]], items: [[25.5, 32.6, 'k'], [25.5, 29.4, 'k'], [25.5, 26, 'k'], [25.5, 24.4, 'k']] },
        { p: [[36.2, 20], [33, 20]], items: [[35.4, 20, 's'], [34.2, 20, 's']] },
        { p: [[32, 21], [32, 22.5], [27, 22.5]], items: [[32, 21.8, 'brick'], [30.6, 22.5, 'brick'], [28.8, 22.5, 'brick']] },
        { p: [[10.3, 10], [13.4, 10]], items: [[11, 10, 'c'], [12.2, 10, 'c']] },
        { p: [[35.8, 30.9], [35.8, 33.4]], items: [[35.8, 31.8, 'i']] },
        { p: [[30.7, 7.1], [33.4, 7.1]], items: [[31.4, 7.1, 'k'], [32.6, 7.1, 'k']] },
        { p: [[20.7, 6.4], [23, 6.4]], items: [[21.4, 6.4, 's']] },
      ],
      props: [[14, 10.4, 'crate'], [36.2, 34.2, 'crate'], [34, 7.4, 'crate'], [23.8, 6.7, 'crate'], [21, 6.9, 'wood'], [12, 12, 'plank'], [28.2, 24.2, 'brick'], [29.2, 24.6, 'plank'], [30, 23.8, 'kit']],
      foundations: [{ x: 29, y: 25.5 }],
      fixed: [{ t: 'tree', x: 17.4, y: 9.4, s: 1.15, v: 1 }, { t: 'stump', x: 18.4, y: 10.2 }, { t: 'sapling', x: 19.2, y: 9.2 }, { t: 'sapling', x: 16.2, y: 10.6 }, { t: 'tree', x: 41, y: 30.6, s: 1.1 }, { t: 'stump', x: 40.2, y: 31.2 }],
      players: [
        { x: 22.3, y: 19.4, col: C.a, face: 'f', carry: 'crate', name: 'You' },
        { x: 16.3, y: 10.2, col: C.b, face: 'f', tool: 'axe', name: 'Ana', flip: true },
        { x: 28.4, y: 27.4, col: C.g, face: 'f', tool: 'hammer', name: 'Bo' },
        { x: 17.7, y: 27.3, col: C.r, face: 'f', tool: 'pick', name: 'Cy' },
        { x: 20.0, y: 20.3, col: C.b, face: 'b', name: 'Di', hid: 'c1' },
      ],
    };
    const r = world(cfg); mount(wrap(r), 1600, 1000);
  }

  // ================= PHONE =================
  function phone() {
    const cfg = {
      W: 390, H: 844, ox: 195, oy: -12,
      lakes: [[5.6, 9.8, 3.0, 2.4]], mounts: [[10.6, 5.6, 2.7, 2.4], [24, 33.5, 2.4, 2, 1]],
      patches: [{ o: 'i', cx: 22.6, cy: 25.6, rx: 2.8, ry: 2.4 }, { o: 'c', cx: 12.6, cy: 16.8, rx: 2.0, ry: 1.8 }],
      forests: [[30.2, 26.0, 3.2, 2.6, .85], [27.8, 33.2, 3.0, 3.0, .85], [15.4, 22.8, 1.8, 2.2, .85], [19.4, 10.5, 1.4, 1.2, .8]],
      machines: [
        { t: 'pit', x: 16, y: 16, w: 3, d: 3 }, { t: 'smelter', x: 21, y: 16, id: 's1' }, { t: 'crafter', x: 13, y: 11, id: 'c1' },
        { t: 'mine', x: 21.2, y: 22.8 }, { t: 'mine', x: 22.9, y: 25.0 }, { t: 'mine', x: 11.9, y: 15.2 },
      ],
      belts: [
        { p: [[22.6, 27], [22.6, 18]], items: [[22.6, 26.3, 'i'], [22.6, 24, 'i'], [22.6, 21.2, 'i'], [22.6, 19, 'i']] },
        { p: [[21.4, 18], [21.4, 20.3], [18, 20.3], [18, 19]], items: [[21.4, 19, 'iplate'], [19.6, 20.3, 'iplate']] },
        { p: [[13.35, 16], [13.35, 13]], items: [[13.35, 15.2, 'c'], [13.35, 14, 'c']] },
        { p: [[14.4, 13], [14.4, 14.6], [17.2, 14.6], [17.2, 16]], items: [[14.4, 13.9, 'wire'], [15.8, 14.6, 'gear']] },
      ],
      props: [], foundations: [],
      fixed: [{ t: 'tree', x: 28.2, y: 29.6, s: 1.1, v: 1 }, { t: 'stump', x: 27.2, y: 30.2 }, { t: 'sapling', x: 29, y: 30.6 }],
      players: [
        { x: 19.9, y: 17.8, col: C.a, face: 'f', carry: 'crate', name: 'You' },
        { x: 27.2, y: 28.8, col: C.b, face: 'f', tool: 'axe', name: 'Ana', flip: true },
        { x: 21.8, y: 15.1, col: C.g, face: 'b', name: 'Bo', hid: 's1' },
        { x: 24.8, y: 24.0, col: C.r, face: 'f', tool: 'pick', name: 'Cy' },
      ],
    };
    const r = world(cfg);
    const btn = (i, lab, icon, sel) => { const x = 14 + i * 72; return `<g><rect x="${x}" y="772" width="64" height="62" rx="4" fill="${sel ? '#4a3a22' : '#2b2724'}" stroke="${sel ? '#ffb347' : '#0a0908'}" stroke-width="3"/>${sel ? `<rect x="${x - 3}" y="769" width="70" height="68" rx="6" fill="none" stroke="#ff8a1f" stroke-width="2" opacity=".5"/>` : ''}<g transform="translate(${x + 32} 806)">${icon}</g><text x="${x + 32}" y="828" text-anchor="middle" font-size="10" font-weight="800" fill="${sel ? '#ffd36a' : '#b8a888'}" font-family="${MONO}">${lab}</text>${[[x + 6, 778], [x + 58, 778]].map((q) => `<circle cx="${q[0]}" cy="${q[1]}" r="1.5" fill="#8a8278"/>`).join('')}</g>`; };
    const ic = {
      mine: `<path d="M-11 6L0 -14L11 6M-6 -3H6" stroke="#080706" stroke-width="6" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M-11 6L0 -14L11 6M-6 -3H6" stroke="#c8c4bc" stroke-width="2.6" fill="none" stroke-linejoin="round" stroke-linecap="round"/><circle cy="-14" r="3.4" fill="#ffb347" stroke="#080706" stroke-width="1.6"/>`,
      belt: `<path d="M-13 6L0 12L13 6M-13 -2L0 4L13 -2" stroke="#080706" stroke-width="7" fill="none" stroke-linejoin="round"/><path d="M-13 6L0 12L13 6M-13 -2L0 4L13 -2" stroke="#d9772a" stroke-width="3" stroke-dasharray="3 4" fill="none"/>`,
      smelter: `<rect x="-11" y="-7" width="22" height="18" fill="#5c564f" stroke="#080706" stroke-width="2.4"/><rect x="3" y="-15" width="6" height="9" fill="#3a3530" stroke="#080706" stroke-width="2"/><rect x="-7" y="-1" width="9" height="10" fill="#0a0908"/><path d="M-2 8c-4-2-3-6 0-8c1 3 4 3 4 6c0 2-1 2-4 2Z" fill="#ff9a2a"/>`,
      crafter: `<rect x="-11" y="-5" width="22" height="16" fill="#4d5866" stroke="#080706" stroke-width="2.4"/><rect x="-11" y="-9" width="22" height="4" fill="#d9772a" stroke="#080706" stroke-width="1.6"/><rect x="-3" y="-17" width="6" height="8" fill="#a4aab4" stroke="#080706" stroke-width="1.6"/><rect x="2" y="1" width="7" height="6" fill="#3ecf7a" stroke="#080706" stroke-width="1.2"/>`,
      axe: `<g transform="translate(0 12) rotate(-30) scale(.9)">${Eng(0, 0).tool('axe', 0, 0, 1)}</g>`,
    };
    const bar = `<rect x="0" y="758" width="390" height="86" fill="#1f1c1a"/><rect x="0" y="758" width="390" height="4" fill="#0a0908"/>${btn(0, 'MINE', ic.mine, true)}${btn(1, 'BELT', ic.belt)}${btn(2, 'SMELT', ic.smelter)}${btn(3, 'CRAFT', ic.crafter)}${btn(4, 'AXE', ic.axe)}`;
    const hb = [[12, 108], [128, 134], [270, 108]]; let hud = '';
    hb.forEach((b, i) => { hud += `<rect x="${b[0]}" y="14" width="${b[1]}" height="48" rx="2" fill="#2b2724" stroke="#0a0908" stroke-width="3"/>`; for (const q of [[b[0] + 5, 19], [b[0] + b[1] - 5, 19], [b[0] + 5, 57], [b[0] + b[1] - 5, 57]]) hud += `<circle cx="${q[0]}" cy="${q[1]}" r="1.7" fill="#8a8278"/>`; const x = b[0] + 12; hud += `<text x="${x}" y="29" font-size="10" font-weight="800" font-family="${MONO}" fill="#b8a888">${['MONEY', 'QUOTA', 'DAY 4'][i]}</text>`; if (i === 1) { hud += `<text x="${x}" y="44" font-size="13" font-weight="800" font-family="${MONO}" fill="#ffb347">1,240 / 2,000</text><rect x="${x}" y="49" width="110" height="7" fill="#0a0908"/><rect x="${x}" y="49" width="68" height="7" fill="#e0802c"/>`; } else hud += `<text x="${x}" y="54" font-size="20" font-weight="800" font-family="${MONO}" fill="#ffb347">${i === 0 ? '$1,240' : '01:42'}</text>`; });
    mount(wrap(r, hud + bar), 390, 844);
  }

  // ================= KIT SHEET =================
  function kit() {
    const W = 1560, Hh = 1400; let s = '', defs = `<radialGradient id="pg"><stop offset="0" stop-color="#ff8a1f" stop-opacity=".5"/><stop offset="1" stop-color="#ff8a1f" stop-opacity="0"/></radialGradient>`;
    const T = (x, y, t, sz, c, a) => `<text x="${x}" y="${y}" text-anchor="${a || 'middle'}" font-size="${sz}" font-weight="800" font-family="${MONO}" fill="${c || '#c8c4bc'}">${t}</text>`;
    const plate = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="#23252b" stroke="#34373f" stroke-width="2"/>`;
    const sec = (y, t, h) => { s += `<rect x="20" y="${y}" width="${W - 40}" height="${h}" rx="12" fill="#1f2126" stroke="#30333a" stroke-width="2"/>` + T(40, y + 30, t, 20, '#ffb347', 'start'); };
    const flat = () => ({ t: 'l', z: 0 });
    const slab = (E, n, ter) => { let o = ''; for (let x = -1; x < n; x++) for (let y = -1; y < n; y++) o += E.tile(x, y, ter || flat); return o; };
    s += T(780, 40, 'MINE OR DIE  /  FURNACE NIGHT  /  KIT SHEET', 24, '#e8e0c8');
    s += T(780, 62, 'machines and tiles at game size; items, tools and people enlarged', 13, '#8a8a90');
    // machines
    sec(80, 'MACHINES (game size, player for scale)', 330);
    { const items = [
        ['MINE', 120, 'mine', (E) => E.mine({ x: 0, y: 0 })],
        ['BELT STRAIGHT', 330, 'belt', (E) => E.belt([[-1, .65], [2.3, .65]])],
        ['BELT CORNER', 520, 'belt', (E) => E.belt([[-1, .65], [.65, .65], [.65, 2.3]])],
        ['SMELTER', 760, 'smelter', (E) => E.smelter({ x: 0, y: 0 })],
        ['CRAFTER', 1030, 'crafter', (E) => E.crafter({ x: 0, y: 0 })],
      ];
      for (const [lab, cx, kind, fn] of items) { const E = Eng(cx, 270); const n = kind === 'belt' ? 3 : 3; defs += ''; s += `<g>${slab(E, n)}${kind === 'belt' ? '' : E.shadow(0, 0, kind === 'mine' ? 1.3 : 2, kind === 'mine' ? 1.3 : 2, kind === 'mine' ? 30 : 56)}${fn(E)}</g>`; if (kind === 'belt') { const q = (lab === 'BELT STRAIGHT' ? [[.2, .65, 'i'], [1.2, .65, 'iplate']] : [[-.2, .65, 'i'], [.65, 1.4, 'c']]); for (const it of q) { const p = E.P(it[0], it[1], 0); s += E.item(it[2], p[0], p[1] - 5, .62); } } s += T(cx, 395, lab, 14); }
      const Ep = Eng(1360, 262); s += `<g>${slab(Ep, 4)}${Ep.pit({ x: 0, y: 0, w: 3, d: 3 })}</g>` + T(1360, 395, 'PIT (3x3)', 14);
      const Es = Eng(930, 300); s += Es.fig(Es.P(2.6, 1.7, 0)[0], Es.P(2.6, 1.7, 0)[1], { body: C.a[0], acc: C.a[1], hat: C.a[2] }, { face: 'f' }); s += T(930, 332, '', 1); }
    // terrain
    sec(430, 'TERRAIN TILES', 270);
    { const tiles = [
        ['GROUND', 'l', (x, y) => ({ t: 'l', z: 0 })], ['IRON', 'i', () => ({ t: 'i', z: 0 })], ['COPPER', 'c', () => ({ t: 'c', z: 0 })], ['COAL', 'k', () => ({ t: 'k', z: 0 })], ['STONE', 's', () => ({ t: 's', z: 0 })],
        ['WATER', 'w', () => ({ t: 'w', z: -8 })], ['SHORE', 'sh', (x, y) => (x + y >= 1 ? { t: 'w', z: -8 } : { t: 'l', z: 0 })], ['RAISED ROCK', 'r1', (x, y) => (x >= 0 && x < 2 && y >= 0 && y < 2 ? { t: 'r', z: 22 } : { t: 'l', z: 0 })], ['CLIFF (2 TIERS)', 'r2', (x, y) => (x >= 0 && x < 2 && y >= 0 && y < 2 ? { t: 'r', z: x === 0 && y === 0 ? 46 : 22 } : { t: 'l', z: 0 })],
      ];
      tiles.forEach(([lab, k, fn], i) => { const cx = 100 + i * 170, E = Eng(cx, 560); let o = ''; const tl = []; for (let x = 0; x <= 1; x++) for (let y = 0; y <= 1; y++) tl.push([x, y]); tl.sort((a, b) => (a[0] + a[1]) - (b[0] + b[1])); const full = fn; const flatT = [], rk = []; for (const [x, y] of tl) { (full(x, y).z > 0 ? rk : flatT).push([x, y]); } for (const [x, y] of flatT) o += E.tile(x, y, full); for (const [x, y] of rk) o += E.tile(x, y, full); s += `<g>${o}</g>` + T(cx, 665, lab, 13); }); }
    // nature
    sec(720, 'NATURE', 190);
    { const Ev = Eng(0, 0); const nat = [['TREE', (E, q) => E.tree(q[0], q[1], 1.5, 1)], ['TREE (SMALL)', (E, q) => E.tree(q[0], q[1], 1.2, 0)], ['STUMP', (E, q) => E.stump(q[0], q[1], 1.8)], ['SAPLING', (E, q) => E.sapling(q[0], q[1], 2)]]; void Ev;
      nat.forEach(([lab, fn], i) => { const cx = 150 + i * 240, E = Eng(cx, 840); s += `<g>${slab(E, 2)}${fn(E, E.P(.5, .5, 0))}</g>` + T(cx, 895, lab, 13); }); }
    // items
    sec(930, 'ITEMS (shown 2x)', 200);
    { const it = [['IRON ORE', 'i'], ['COPPER ORE', 'c'], ['COAL', 'k'], ['STONE', 's'], ['WOOD', 'wood'], ['IRON PLATE', 'iplate'], ['COPPER PLATE', 'cplate'], ['BRICK', 'brick'], ['PLANK', 'plank'], ['GEAR', 'gear'], ['WIRE', 'wire'], ['CRATE', 'crate'], ['MOTOR', 'motor'], ['MACHINE KIT', 'kit']];
      const E = Eng(0, 0); it.forEach(([lab, k], i) => { const cx = 70 + i * 108; s += plate(cx - 46, 975, 92, 125) + E.item(k, cx, 1058, 2) + T(cx, 1088, lab, 10); }); }
    // tools + players
    sec(1150, 'HAND TOOLS (2x) AND PLAYERS (1.7x, front and back, one carrying)', 220);
    { const E = Eng(0, 0); [['PICKAXE', 'pick'], ['AXE', 'axe'], ['HAMMER', 'hammer'], ['WRENCH', 'wrench']].forEach(([lab, k], i) => { const cx = 90 + i * 130; s += plate(cx - 52, 1190, 104, 130) + E.tool(k, cx, 1285, 2.2) + T(cx, 1310, lab, 11); });
      const cols = [['ORANGE', C.a], ['BLUE', C.b], ['GREEN', C.g], ['RED', C.r]];
      cols.forEach(([lab, c], i) => { const pp = { body: c[0], acc: c[1], hat: c[2] }; [['f', 'FRONT'], ['b', 'BACK']].forEach(([fc, fl], j) => { const cx = 620 + i * 190 + j * 90; s += plate(cx - 42, 1190, 84, 130); const o = { face: fc, s: 1.45 }; if (i === 2 && j === 0) o.carry = 'crate'; s += E.fig(cx, 1290, pp, o) + T(cx, 1312, fl, 10); }); s += T(620 + i * 190 + 45, 1340, lab + (i === 2 ? ' (CARRYING)' : ''), 12, '#ffb347'); });
      // tool in hand examples
      const pp = { body: C.b[0], acc: C.b[1], hat: C.b[2] }; s += plate(1400 - 50, 1190, 120, 130) + E.fig(1400, 1290, pp, { face: 'f', s: 1.45, tool: 'pick' }) + T(1410, 1312, 'WITH TOOL', 10); }
    mountKit(s, defs, W, Hh);
  }
  function mountKit(s, defs, W, Hh) { document.documentElement.style.background = '#16171a'; document.body.style.cssText = `margin:0;width:${W}px;height:${Hh}px;overflow:hidden`; document.body.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${Hh}" width="${W}" height="${Hh}"><defs>${defs}</defs><rect width="${W}" height="${Hh}" fill="#16171a"/>${s}</svg>`; }

  // x: the engine and helpers, for g1.js
  window.W4 = { wide, phone, kit, x: { Eng, lighten, darken, H, LC, OL, OR, MONO, f1, cT, cF, cE } };
})();
