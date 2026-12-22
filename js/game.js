/* Game rules, input, HUD and menus. */
'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const { EARTH, R, ORBIT } = World;
  const MAX_ANGLE = 1.38;
  const SIZES = {
    small: { r: 0.3, hp: 1, score: 100, energy: 5, loss: [0.02, 1e6], stun: 0 },
    medium: { r: 0.55, hp: 2, score: 150, energy: 8, loss: [0.06, 3e6], stun: 1 },
    big: { r: 1.15, hp: 7, score: 400, energy: 20, loss: [0.14, 10e6], stun: 2.4 },
    comet: { r: 0.36, hp: 1, score: 250, energy: 12, loss: [0.05, 2e6], stun: 0.8 },
  };

  /* ---------- storage ---------- */
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem('lobc.' + k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem('lobc.' + k, JSON.stringify(v)); } catch { /* private mode */ } },
  };

  const ship = World.marsas();
  const beam = World.beam();
  let G = null;             // current run
  let screen = 'title';     // title | page | playing | paused | cinema | end
  let asteroids = [], missiles = [], shields = [], pickups = [], boss = null, portal = null;

  function newRun(mode, save) {
    clearWorld();
    G = Object.assign({
      mode, frags: 0, lumeo: false, black: false, pop: 0, best: 0, lost: 0, hits: 0, streak: 0, clean: 0,
      destroyed: 0, score: 0, energy: 0, extinctions: 0, time: 0, bossesDone: 0,
    }, save || {});
    Object.assign(G, {
      forming: save ? 0 : 3, angle: 0, cool: 0, shots: 0, stun: 0, spawnT: 1.5, tributeT: 10, portalCool: 0,
      cooldowns: {}, lastTick: 4, pendingCrystal: false,
    });
    if (save) G.pop = Math.max(G.pop, 1e6);
    screen = 'playing';
    ui();
    toast(save ? 'Life returns to Earth' : 'Guard the Earth. Life is forming…', '#6fd64a');
  }

  function clearWorld() {
    asteroids.forEach(a => World.remove(a.mesh));
    missiles.forEach(m => World.remove(m.mesh));
    shields.forEach(s => World.remove(s.mesh));
    pickups.forEach(p => World.remove(p.mesh));
    if (boss) removeBoss();
    if (portal) World.remove(portal.mesh);
    asteroids = []; missiles = []; shields = []; pickups = []; portal = null;
    beam.group.visible = false; World.laser.visible = false;
  }

  const saveRun = () => {
    const k = ['mode', 'frags', 'lumeo', 'black', 'pop', 'best', 'lost', 'hits', 'destroyed', 'score', 'energy', 'extinctions', 'time', 'bossesDone'];
    store.set('save.' + G.mode, Object.fromEntries(k.map(x => [x, G[x]])));
  };

  const fireInterval = () => 0.5 - CRYSTALS.slice(0, G.frags).reduce((s, c) => s + (c.fire || 0), 0);
  const shipSpeed = () => 200 + CRYSTALS.slice(0, G.frags).reduce((s, c) => s + (c.speed || 0), 0);
  const growthPct = () => 0.5 * (1 + G.frags);
  const unlocked = () => SHIELDS.filter((s, i) => (i < 6 ? i < G.frags : G.lumeo));
  const difficulty = () => G.frags + (G.lumeo ? 1 : 0) + (G.mode === 'endless' ? G.time / 420 : 0);

  /* ---------- asteroids ---------- */
  function addAsteroid(kind, pos, vel) {
    const k = SIZES[kind], mesh = World.rock(k.r * rand(0.85, 1.15));
    if (kind === 'comet') mesh.material = World.cometMat;
    mesh.position.copy(pos);
    const a = { kind, mesh, r: mesh.scale.x, hp: k.hp, vel, spin: V(rand(-1, 1), rand(-1, 1), rand(-1, 1)), curve: rand(-0.12, 0.12), frozen: 0, reflected: false, dead: false };
    asteroids.push(a);
    return a;
  }

  function spawn() {
    const d = difficulty(), roll = Math.random();
    let kind = roll < 0.55 - d * 0.02 ? 'small' : roll < 0.86 - d * 0.01 ? 'medium' : 'big';
    if (kind === 'big' && G.time < 40) kind = 'medium';
    if (d >= 2 && Math.random() < 0.09) kind = 'comet';
    const { w, top } = World.view;
    const side = Math.random();
    const pos = side < 0.66 ? V(rand(-w / 2, w / 2), top + 1.5)
      : V((side < 0.83 ? -1 : 1) * (w / 2 + 1.5), rand(-2, top));
    // most rocks are aimed at the planet, the rest drift past
    const aim = Math.random() < 0.8 ? V(EARTH.x + rand(-R, R) * 0.8, EARTH.y + rand(1, R)) : V(rand(-w / 2, w / 2), rand(-3, 1));
    let speed = rand(0.9, 1.5) * (1 + d * 0.09);
    if (kind === 'big') speed *= 0.65;
    if (kind === 'comet') speed *= 2.4;
    addAsteroid(kind, pos, aim.sub(pos).normalize().multiplyScalar(speed));
  }

  function destroy(a, credit = true) {
    if (a.dead) return;
    a.dead = true;
    const k = SIZES[a.kind], p = a.mesh.position;
    World.burst(p, a.kind === 'comet' ? '#ff9a40' : '#c9b49a', 10 + a.r * 22, 2 + a.r * 2, 0.8, 0.28);
    World.burst(p, '#ffaa33', 6 + a.r * 8, 2, 0.35, 0.7 * a.r + 0.3);
    Sound.boom(a.r);
    if (a.kind === 'big' && credit) {
      for (const s of [-1, 1]) addAsteroid('medium', p.clone().add(V(s * 0.6, 0)), a.vel.clone().add(V(s * 0.7, 0.35)));
    }
    if (!credit) return;
    G.destroyed++;
    G.score += k.score;
    gainEnergy(k.energy);
    if (++G.clean >= 5 && G.streak) { G.streak = 0; G.clean = 0; }
  }

  function damage(a, n) {
    if (a.dead) return;
    a.hp -= n;
    if (a.hp <= 0) destroy(a);
    else { Sound.hit(); World.burst(a.mesh.position, '#ffcc88', 6, 3, 0.3, 0.3); }
  }

  const gainEnergy = n => { if (unlocked().length && !G.forming) G.energy = Math.min(9999, G.energy + n); };

  /* ---------- the planet ---------- */
  function hitEarth(a) {
    a.dead = true;
    const p = a.mesh.position;
    World.burst(p, '#ff6a20', 40 + a.r * 30, 3.5, 1.1, 0.6);
    World.flash();
    World.quake(0.4 + a.r * 0.5);
    Sound.earth();
    G.hits++;
    G.clean = 0;
    G.streak++;
    G.energy = Math.max(0, G.energy - Math.round(40 * a.r));
    if (G.forming) {
      G.forming = 3; G.lastTick = 4; G.streak = 0;
      toast('Earth was hit. Life cannot form yet!', '#ff4040');
      return;
    }
    const [pct, flat] = SIZES[a.kind].loss;
    let loss = Math.min(G.pop, G.pop * pct + flat);
    if (G.streak >= 5) { loss = G.pop; toast('Five hits in a row. Catastrophe!', '#ff4040'); }
    G.pop -= loss;
    G.lost += loss;
    if (G.pop < 1) extinction();
  }

  function extinction() {
    G.pop = 0; G.forming = 5; G.lastTick = 6; G.streak = 0; G.extinctions++;
    shields.forEach(s => World.remove(s.mesh));
    shields = [];
    toast('All life is lost. It must be formed again.', '#ff4040');
    if (G.mode === 'endless' && G.extinctions >= 3) finish(false);
  }

  /* ---------- crystals ---------- */
  function offerCrystal(isLumeo) {
    const def = isLumeo ? { color: '#ffe14a' } : CRYSTALS[G.frags];
    const mesh = World.crystal(def.color, isLumeo ? 0.8 : 0.5);
    const target = rand(-0.9, 0.9);
    pickups.push({ mesh, lumeo: isLumeo, color: def.color, angle: target, t: 0 });
    G.pendingCrystal = true;
    Sound.crystal();
    toast(isLumeo ? 'LUMEO rises from the core. Claim it!' : 'A crystal fragment rises from the core. Catch it!', def.color);
  }

  function collect(p) {
    World.remove(p.mesh);
    World.burst(p.mesh.position, p.color, 90, 6, 1.2, 0.6);
    Sound.crystal();
    G.pendingCrystal = false;
    G.pop += G.lost; G.lost = 0; G.hits = 0; G.streak = 0;
    G.score += 1000;
    if (p.lumeo) {
      G.lumeo = true;
      G.energy += 2000;
      startCinema();
      return;
    }
    const c = CRYSTALS[G.frags];
    G.frags++;
    G.energy += SHIELDS[G.frags - 1].cost;   // the new shield can be tried at once
    toast(`${c.title}: ${c.powers.join(' · ')}`, c.color, 5);
    saveRun();
    ui();
  }

  /* ---------- shields ---------- */
  function cast(id) {
    if (screen !== 'playing') return;
    const s = SHIELDS.find(x => x.id === id);
    if (!unlocked().includes(s)) return;
    if (G.forming || G.energy < s.cost || G.cooldowns[id] > 0) { Sound.denied(); return; }
    G.energy -= s.cost;
    G.cooldowns[id] = s.cooldown;
    Sound.shield();
    const radius = R + s.range * 0.7;
    const mesh = World.shield(s.color, radius);
    shields.push({ def: s, mesh, radius, t: 0, life: s.duration || 0.9 });
    if (id === 'purple') {
      asteroids.forEach(a => {
        if (a.mesh.position.distanceTo(EARTH) < radius + a.r) { a.frozen = 8; a.mesh.material = World.iceMat; }
      });
      if (boss) boss.frozen = 4;
    }
    if (id === 'turquoise') {
      asteroids.slice().forEach(a => { if (a.mesh.position.distanceTo(EARTH) < radius + a.r) destroy(a, true); });
      // destroying big rocks makes pieces; clear those too
      asteroids.slice().forEach(a => destroy(a, true));
      if (boss) hurtBoss(30);
      World.quake(1);
    }
  }

  function updateShields(dt, time) {
    for (const s of shields) {
      s.t += dt;
      const u = s.mesh.material.uniforms;
      u.time.value = time;
      const instant = !s.def.duration;
      u.fade.value = instant ? 1 - s.t / s.life : Math.min(1, s.t * 3) * (s.life - s.t < 2 ? 0.4 + 0.6 * Math.abs(Math.sin(s.t * 9)) : 1);
      if (instant) { s.mesh.scale.setScalar(0.6 + 0.4 * Math.min(1, s.t * 2.5)); continue; }
      // particles streaming along the rim
      for (let i = 0; i < 3; i++) {
        const a = rand(-0.1, Math.PI + 0.1), r = s.radius;
        World.spark(V(EARTH.x + Math.cos(a) * r, EARTH.y + Math.sin(a) * r), s.def.color, -Math.sin(a) * 1.5, Math.cos(a) * 1.5, 0, 0.5, 0.35);
      }
      for (const a of asteroids) {
        if (a.dead) continue;
        const rel = a.mesh.position.clone().sub(EARTH), dist = rel.length();
        if (dist > s.radius + a.r) continue;
        const n = rel.divideScalar(dist), id = s.def.id;
        if (id === 'yellow') {
          a.dead = true; G.destroyed++; G.score += SIZES[a.kind].score;
          World.burst(a.mesh.position, '#ffd21e', 30, 2.5, 0.7, 0.4);
        } else if (id === 'red' || id === 'lumeo') {
          if (a.vel.dot(n) < 0) { a.vel.reflect(n).multiplyScalar(1.6); a.reflected = true; World.burst(a.mesh.position, s.def.color, 14, 3, 0.5); }
        } else if (id === 'blue') {
          destroy(a);
        } else { // green barrier: rocks stop and crumble against it
          a.vel.set(0, 0, 0);
          a.mesh.position.copy(EARTH).addScaledVector(n, s.radius + a.r);
          a.hp -= dt * 2.5;
          if (a.hp <= 0) destroy(a);
        }
      }
    }
    shields = shields.filter(s => (s.t < s.life ? true : (World.remove(s.mesh), false)));
  }

  /* ---------- bosses ---------- */
  const BOSSES = {
    vokrar: { name: 'Vokrar, soaker of life', color: '#ff2d55', hp: 45, size: 1.1 },
    bulesor: { name: 'Bulesor, hurler of worlds', color: '#ff8a1e', hp: 70, size: 1.35 },
    malug: { name: 'Malug', color: '#c02cff', hp: 260, size: 1.8 },
  };
  function summon(id) {
    const def = BOSSES[id], model = World.boss(def.color, def.size);
    model.group.position.set(0, World.view.top + 4, 0);
    boss = { id, def, model, hp: def.hp * (G.mode === 'endless' ? 1 + G.bossesDone * 0.3 : 1), t: 0, throwT: 3, soakT: 8, soaking: 0, frozen: 0, tether: World.tether(def.color) };
    boss.max = boss.hp;
    boss.tether.visible = false;
    Sound.boss();
    toast(`${def.name} has entered the Milky Way!`, def.color, 4);
    ui();
  }
  function removeBoss() {
    World.remove(boss.model.group);
    World.remove(boss.tether);
    boss = null;
    $('boss').hidden = true;
  }
  function hurtBoss(n) {
    if (!boss) return;
    boss.hp -= n;
    if (boss.hp > 0) return;
    const p = boss.model.group.position.clone(), id = boss.id, color = boss.def.color;
    World.burst(p, color, 250, 9, 1.8, 0.8);
    World.burst(p, '#ffffff', 80, 5, 1.2, 1);
    World.quake(1.3); Sound.earth(); Sound.crystal();
    G.score += id === 'malug' ? 20000 : 5000;
    G.bossesDone++;
    gainEnergy(300);
    removeBoss();
    toast(id === 'malug' ? 'Malug is no more!' : 'The intruder is destroyed!', '#ffe14a');
    if (id === 'malug' && G.mode === 'story') finish(true);
    else saveRun();
  }
  function updateBoss(dt, time) {
    const b = boss, m = b.model.group;
    b.t += dt;
    b.frozen = Math.max(0, b.frozen - dt);
    if (b.frozen) return;
    const wx = Math.sin(b.t * 0.45) * World.view.w * 0.28, wy = 4.2 + Math.sin(b.t * 0.9) * 0.8;
    m.position.x += (wx - m.position.x) * Math.min(1, dt * 1.2);
    m.position.y += (wy - m.position.y) * Math.min(1, dt * 0.9);
    b.model.body.rotation.y += dt * 0.8;
    b.model.spikes.rotation.z += dt * (b.soaking ? 3 : 0.5);
    if ((b.throwT -= dt) <= 0) {
      b.throwT = b.id === 'vokrar' ? 4.5 : b.id === 'bulesor' ? 3 : 2.4;
      const n = b.id === 'vokrar' ? 1 : 3;
      for (let i = 0; i < n; i++) {
        const aim = V(EARTH.x + rand(-4, 4), EARTH.y + 3);
        const kind = b.id === 'bulesor' && i === 0 ? 'big' : b.id === 'malug' && i === 0 ? 'comet' : 'small';
        addAsteroid(kind, m.position.clone().setZ(0), aim.sub(m.position).setZ(0).normalize().multiplyScalar(rand(1.6, 2.4)));
      }
    }
    // Vokrar and Malug soak life through a tether until a shield cuts it
    if (b.id !== 'bulesor') {
      if (b.soaking <= 0 && (b.soakT -= dt) <= 0) { b.soaking = 4; b.soakT = 9; Sound.boss(); toast('It is soaking the life of Earth! Shoot it or raise a shield!', b.def.color); }
      if (b.soaking > 0) b.soaking -= dt;
    }
    const cut = shields.some(s => s.def.duration);
    const active = b.soaking > 0 && !cut && !G.forming;
    b.tether.visible = active;
    if (active) {
      const end = V(EARTH.x, EARTH.y + R), pos = b.tether.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const k = i / (pos.count - 1);
        pos.setXYZ(i, m.position.x + (end.x - m.position.x) * k + Math.sin(k * 18 - time * 14) * 0.25 * Math.sin(k * Math.PI), m.position.y + (end.y - m.position.y) * k, 0.5);
      }
      pos.needsUpdate = true;
      const drain = Math.min(G.pop, (b.id === 'malug' ? 6e6 : 3e6) * dt);
      G.pop -= drain; G.lost += drain;
      if (G.pop < 1) extinction();
    }
  }

  /* ---------- weapons ---------- */
  const radial = angle => V(-Math.sin(angle), Math.cos(angle));
  const onOrbit = (angle, r = ORBIT) => radial(angle).multiplyScalar(r).add(EARTH);

  function shoot() {
    G.cool = Math.max(0.1, fireInterval());
    G.shots++;
    const add = (type, color, angleOff) => {
      const d = radial(G.angle + angleOff), mesh = World.missile(color);
      mesh.position.copy(onOrbit(G.angle, ORBIT + 0.5));
      mesh.rotation.z = G.angle + angleOff;
      missiles.push({ mesh, type, color, vel: d.multiplyScalar(type === 'turquoise' ? 11 : 15), pierce: type === 'turquoise' ? 3 : 0, seen: new Set(), life: 3 });
    };
    add('normal', '#ffae40', 0);
    if (G.frags >= 5 && G.shots % 3 === 0) add('purple', '#c04cff', 0.09);
    if (G.frags >= 6 && G.shots % 4 === 0) add('turquoise', '#35e6e0', -0.09);
    World.burst(onOrbit(G.angle, ORBIT + 0.5), '#ffcc66', 4, 1.5, 0.2, 0.35);
    Sound.shoot();
  }

  function updateMissiles(dt) {
    for (const m of missiles) {
      m.life -= dt;
      const p = m.mesh.position;
      if (m.type === 'turquoise') {
        let best = null, bd = 49;
        for (const a of asteroids) { if (a.dead || m.seen.has(a)) continue; const d = a.mesh.position.distanceToSquared(p); if (d < bd) { bd = d; best = a; } }
        if (best) {
          m.vel.lerp(best.mesh.position.clone().sub(p).normalize().multiplyScalar(11), Math.min(1, dt * 7));
          m.mesh.rotation.z = Math.atan2(-m.vel.x, m.vel.y);
        }
      }
      p.addScaledVector(m.vel, dt);
      World.spark(p, m.color, 0, 0, 0, 0.18, 0.3);
      if (boss && p.distanceTo(boss.model.group.position) < boss.def.size * 1.3) {
        hurtBoss(m.type === 'normal' ? 1 : 3);
        World.burst(p, '#ffffff', 8, 4, 0.3, 0.3);
        Sound.hit();
        m.life = 0;
        continue;
      }
      for (const a of asteroids) {
        if (a.dead || m.seen.has(a) || p.distanceTo(a.mesh.position) > a.r + 0.18) continue;
        m.seen.add(a);
        if (m.type === 'purple') {
          World.burst(p, '#c04cff', 60, 6, 0.6, 0.6);
          asteroids.slice().forEach(o => { if (!o.dead && o.mesh.position.distanceTo(p) < 2.4 + o.r) damage(o, 3); });
        } else damage(a, m.type === 'turquoise' ? 3 : 1);
        if (m.pierce-- <= 0) { m.life = 0; break; }
      }
    }
    missiles = missiles.filter(m => (m.life > 0 && m.mesh.position.y < World.view.top + 3 ? true : (World.remove(m.mesh), false)));
  }

  function updateBeam(dt, time) {
    const on = G.lumeo && input.beam && !G.stun;
    beam.group.visible = on;
    if (!on) return;
    const from = onOrbit(G.angle, ORBIT + 0.4), dir = radial(G.angle);
    beam.group.position.copy(from);
    beam.group.rotation.z = G.angle;
    const width = (G.black ? 1.9 : 1) * (1 + Math.sin(time * 40) * 0.12);
    beam.outer.material.color.set(G.black ? '#8a2cff' : '#ffcc22');
    beam.inner.material.color.set(G.black ? '#000000' : '#ffffff');
    beam.inner.material.blending = G.black ? THREE.NormalBlending : THREE.AdditiveBlending;
    beam.outer.scale.set(0.34 * width, 40, 0.34 * width);
    beam.inner.scale.set(0.11 * width, 40, 0.11 * width);
    const inBeam = (p, r) => {
      const rel = p.clone().sub(from).setZ(0), along = rel.dot(dir);
      return along > 0 && rel.addScaledVector(dir, -along).length() < r + 0.3 * width;
    };
    for (const a of asteroids) if (!a.dead && inBeam(a.mesh.position, a.r)) damage(a, 30);
    if (boss && inBeam(boss.model.group.position, boss.def.size)) {
      hurtBoss(dt * (G.black ? 22 : 8));
      if (boss) World.burst(boss.model.group.position, G.black ? '#8a2cff' : '#ffcc22', 2, 5, 0.3, 0.6);
    }
    if (Math.random() < dt * 10) Sound.beam();
  }

  function openPortal() {
    if (screen !== 'playing' || !G.lumeo) return;
    if (G.portalCool > 0 || G.forming) { Sound.denied(); return; }
    G.portalCool = 45;
    const mesh = World.glow('#7a3cff', 1, 0.95);
    mesh.position.set(0, 3, 0);
    World.scene.add(mesh);
    portal = { mesh, t: 0 };
    Sound.shield(); Sound.boss();
  }
  function updatePortal(dt) {
    portal.t += dt;
    const size = Math.min(1, portal.t * 2) * Math.min(1, (5 - portal.t) * 2) * 7;
    portal.mesh.scale.set(size, size, 1);
    const c = portal.mesh.position;
    for (let i = 0; i < 6; i++) {
      const a = rand(0, 6.28), r = rand(1.5, 4);
      World.spark(c.clone().add(V(Math.cos(a) * r, Math.sin(a) * r)), '#b488ff', -Math.cos(a) * r - Math.sin(a) * 3, -Math.sin(a) * r + Math.cos(a) * 3, 0, 0.6, 0.35);
    }
    for (const a of asteroids) {
      if (a.dead) continue;
      const to = c.clone().sub(a.mesh.position), d = to.length();
      a.vel.lerp(to.normalize().multiplyScalar(9), Math.min(1, dt * 3));
      if (d < 1) { a.dead = true; G.destroyed++; G.score += SIZES[a.kind].score; World.burst(c, '#b488ff', 20, 3); }
    }
    if (portal.t >= 5) { World.remove(portal.mesh); portal = null; }
  }

  /* ---------- input ---------- */
  const input = { keys: {}, mouse: false, fire: false, beam: false, rightDown: false, pointerAngle: 0 };
  const ray = new THREE.Raycaster(), ground = new THREE.Plane(V(0, 0, 1), 0), hit = V(0, 0);
  function aimAt(e) {
    ray.setFromCamera({ x: (e.clientX / window.innerWidth) * 2 - 1, y: 1 - (e.clientY / window.innerHeight) * 2 }, World.camera);
    if (ray.ray.intersectPlane(ground, hit)) input.pointerAngle = clamp(Math.atan2(-(hit.x - EARTH.x), Math.max(0.5, hit.y - EARTH.y)), -MAX_ANGLE, MAX_ANGLE);
    input.mouse = true;
  }
  window.addEventListener('pointermove', aimAt);
  World.renderer.domElement.addEventListener('pointerdown', e => {
    Sound.init(); aimAt(e);
    if (e.button === 2) input.rightDown = true; else input.fire = true;
  });
  window.addEventListener('pointerup', e => { if (e.button === 2) input.rightDown = false; else input.fire = false; });
  window.addEventListener('pointercancel', () => { input.fire = input.rightDown = false; });
  window.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('blur', () => { input.keys = {}; input.fire = input.rightDown = false; if (screen === 'playing') pause(); });
  window.addEventListener('keydown', e => {
    const k = e.code;
    if (k === 'Space' || k.startsWith('Arrow')) e.preventDefault();
    Sound.init();
    input.keys[k] = true;
    if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(k)) input.mouse = false;
    if (e.repeat) return;
    const n = /^(Digit|Numpad)([1-8])$/.exec(k);
    if (n) { if (n[2] === '8') openPortal(); else if (G) cast(SHIELDS[n[2] - 1].id); }
    if (k === 'KeyP' || k === 'Escape') { if (screen === 'playing') pause(); else if (screen === 'paused') resume(); }
    if (k === 'KeyM') toast(Sound.toggle() ? 'Sound off' : 'Sound on', '#9fd8ff', 1.2);
  });
  window.addEventListener('keyup', e => { input.keys[e.code] = false; });

  /* ---------- main update ---------- */
  function update(dt, time) {
    G.time += dt;
    G.cool -= dt;
    G.stun = Math.max(0, G.stun - dt);
    G.portalCool = Math.max(0, G.portalCool - dt);
    for (const k in G.cooldowns) G.cooldowns[k] = Math.max(0, G.cooldowns[k] - dt);

    // move Marsas
    const k = input.keys, turn = ((k.ArrowLeft || k.KeyA) ? 1 : 0) - ((k.ArrowRight || k.KeyD) ? 1 : 0);
    const rate = (shipSpeed() / 200) * 1.9 * (G.stun ? 0.3 : 1);
    if (turn) G.angle += turn * rate * dt;
    else if (input.mouse) G.angle += clamp(input.pointerAngle - G.angle, -rate * dt, rate * dt);
    G.angle = clamp(G.angle, -MAX_ANGLE, MAX_ANGLE);
    ship.group.rotation.z = G.angle;
    ship.core.material.color.set(G.stun ? '#ff3030' : G.black ? '#9a4cff' : '#ffe9a0');
    ship.group.visible = !G.stun || Math.floor(time * 14) % 2 === 0;

    input.beam = input.rightDown || !!k.KeyF;
    if ((input.fire || k.Space) && G.cool <= 0 && !G.stun) shoot();
    World.laser.visible = G.frags >= 3;
    World.laser.position.copy(onOrbit(G.angle, ORBIT + 0.5));
    World.laser.rotation.z = G.angle;

    // life and population
    if (G.forming) {
      G.forming = Math.max(0, G.forming - dt);
      const tick = Math.ceil(G.forming);
      if (tick < G.lastTick && tick > 0) { G.lastTick = tick; Sound.tick(); }
      if (!G.forming) { G.pop = 1e6; Sound.crystal(); toast('Life has formed!', '#6fd64a'); }
    } else {
      const gain = (750e3 + 80e3 * G.frags + (G.frags === 6 ? 700e3 : 0)) * (G.mode === 'endless' ? 0.55 : 1);
      G.pop += gain * dt;
      G.best = Math.max(G.best, G.pop);
      if ((G.tributeT -= dt) <= 0) {
        G.tributeT = 10;
        const t = tribute();
        gainEnergy(Math.round(t.pop + t.lost + t.hit));
      }
      if (!G.pendingCrystal) {
        if (G.frags < 6 && G.pop >= CRYSTALS[G.frags].at) offerCrystal(false);
        else if (G.frags === 6 && !G.lumeo && G.pop >= LUMEO_AT) offerCrystal(true);
      }
    }
    World.setLife(Math.min(1, G.pop / 400e6 + (G.pop > 0 ? 0.15 : 0)));

    // bosses
    if (!boss) {
      if (G.mode === 'story') {
        if (G.frags >= 3 && G.bossesDone === 0 && !G.pendingCrystal) summon('vokrar');
        else if (G.frags >= 5 && G.bossesDone === 1 && !G.pendingCrystal) summon('bulesor');
        else if (G.black) summon('malug');
      } else if (G.time > 210 * (G.bossesDone + 1)) summon(['vokrar', 'bulesor', 'malug'][G.bossesDone % 3]);
    }
    if (boss) updateBoss(dt, time);
    if (screen !== 'playing') return;

    // asteroid waves: calm stretches, then surges
    if ((G.spawnT -= dt) <= 0) {
      spawn();
      const surge = G.time % 60 > 45 ? 0.6 : 1;
      G.spawnT = Math.max(0.38, 1.7 - difficulty() * 0.17) * surge * rand(0.7, 1.3) * (boss ? 1.8 : 1) * (G.forming ? 1.6 : 1);
    }

    const shipPos = onOrbit(G.angle);
    for (const a of asteroids) {
      if (a.dead) continue;
      const p = a.mesh.position;
      if (a.frozen > 0) {
        a.frozen -= dt;
        if (a.frozen <= 0) a.mesh.material = a.kind === 'comet' ? World.cometMat : World.rockMat;
      } else {
        const vx = a.vel.x, c = a.curve * dt;
        a.vel.x -= a.vel.y * c; a.vel.y += vx * c;
        p.addScaledVector(a.vel, dt);
        p.z *= 1 - Math.min(1, dt * 3);
        a.mesh.rotation.x += a.spin.x * dt; a.mesh.rotation.y += a.spin.y * dt;
      }
      if (a.kind === 'comet') World.spark(p, '#ff8830', -a.vel.x * 0.3, -a.vel.y * 0.3, 0, 0.5, 0.7);
      if (p.distanceTo(EARTH) < R + a.r * 0.4) { hitEarth(a); if (screen !== 'playing') return; continue; }
      // reflected rocks smash into others
      if (a.reflected) {
        for (const o of asteroids) if (o !== a && !o.dead && !o.reflected && p.distanceTo(o.mesh.position) < a.r + o.r) damage(o, 4);
        if (boss && p.distanceTo(boss.model.group.position) < a.r + boss.def.size) { hurtBoss(6); destroy(a); continue; }
      }
      // Marsas: sturdy against small rocks, stunned by larger ones
      const rel = p.clone().sub(EARTH), dist = rel.length(), ang = Math.atan2(-rel.x, rel.y);
      if (p.distanceTo(shipPos) < a.r + 0.35 || (Math.abs(dist - ORBIT) < a.r + 0.1 && Math.abs(ang - G.angle) < 0.17)) {
        const stun = SIZES[a.kind].stun;
        destroy(a, a.kind !== 'big');
        if (stun) { G.stun = stun; Sound.stun(); World.quake(0.5); toast('Marsas is hit!', '#ff9a40', 1.2); }
      }
    }
    const { w, top } = World.view;
    asteroids = asteroids.filter(a => {
      const p = a.mesh.position;
      const gone = a.dead || Math.abs(p.x) > w / 2 + 4 || p.y > top + 5 || p.y < -13;
      if (gone) World.remove(a.mesh);
      return !gone;
    });

    updateMissiles(dt);
    updateShields(dt, time);
    updateBeam(dt, time);
    if (portal) updatePortal(dt);

    for (const c of pickups) {
      c.t += dt;
      const rise = Math.min(1, c.t / 2.5);
      c.mesh.position.copy(onOrbit(c.angle + Math.sin(c.t * 0.8) * 0.12 * rise, R * 0.6 + (ORBIT - R * 0.6) * rise));
      c.mesh.position.z = (1 - rise) * 6;
      c.mesh.userData.body.rotation.y += dt * 2.5;
      World.spark(c.mesh.position, c.color, rand(-1, 1), rand(-1, 1), 0, 0.7, 0.35);
      if (rise === 1 && c.mesh.position.distanceTo(onOrbit(G.angle)) < 1.1) { c.done = true; collect(c); }
    }
    pickups = pickups.filter(c => !c.done);
  }

  function tribute() {
    const n = unlocked().length;
    return {
      pop: G.pop / 25e6,
      lost: (20 * n) / (1 + G.lost / 20e6) * 0.5,
      hit: Math.max(0, 15 + 10 * n - 5 * G.hits) * 0.5,
    };
  }

  /* ---------- HUD ---------- */
  const fmt = n => Math.floor(n).toLocaleString('en-US').replace(/,/g, ' ');
  const set = (id, text) => { const el = $(id); if (el.textContent !== text) el.textContent = text; };

  function ui() {
    const bar = $('shields');
    bar.innerHTML = '';
    if (!G) return;
    const list = unlocked().map(s => ({ ...s, run: () => cast(s.id) }));
    if (G.lumeo) list.push({ id: 'portal', key: 8, color: '#9a6cff', name: 'Portal', cost: 0, cooldown: 45, run: openPortal });
    for (const s of list) {
      const b = document.createElement('button');
      b.className = 'shield';
      b.id = 'sh-' + s.id;
      b.style.setProperty('--c', s.color);
      b.title = s.name;
      b.setAttribute('aria-label', `${s.name}, key ${s.key}`);
      b.innerHTML = `<span class="orb"><i></i><em>${s.cost || '∞'}</em></span><kbd>${s.key}</kbd>`;
      b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); Sound.init(); s.run(); });
      bar.appendChild(b);
    }
    $('beamhint').hidden = !G.lumeo;
    $('frags').innerHTML = CRYSTALS.map((c, i) => `<i class="gem${i < G.frags ? ' on' : ''}" style="--c:${c.color}"></i>`).join('');
  }

  function hud() {
    if (!G) return;
    const forming = G.forming > 0, n = unlocked().length;
    set('pop', G.pop < 1 ? 'ZERO' : fmt(G.pop));
    $('pop').className = G.pop < 1 ? 'r' : 'g';
    const goal = G.frags < 6 ? CRYSTALS[G.frags].at : G.lumeo ? 0 : LUMEO_AT;
    const prev = G.frags ? CRYSTALS[G.frags - 1].at : 0;
    $('goal').hidden = !goal;
    if (goal) {
      $('goalfill').style.width = clamp(((G.pop - prev) / (goal - prev)) * 100, 0, 100) + '%';
      $('goalfill').style.background = G.frags < 6 ? CRYSTALS[G.frags].color : '#ffe14a';
    }
    $('forming').hidden = !forming;
    if (forming) set('count', String(Math.ceil(G.forming)));
    set('score', fmt(G.score));
    const t = tribute(), need = 'ONE SHIELD REQUIRED!';
    set('ppop', n ? fmt(t.pop) : need);
    $('ppop').className = n ? 'b' : 'r';
    set('plost', (n ? t.lost : 0).toFixed(1));
    set('phit', (n ? t.hit : 0).toFixed(1));
    set('pnext', n && !forming ? Math.ceil(G.tributeT) + 's' : '—');
    set('speed', String(shipSpeed()));
    set('rate', fireInterval().toFixed(1));
    $('missiles').dataset.n = G.frags >= 6 ? 3 : G.frags >= 5 ? 2 : 1;
    set('energy', n ? fmt(G.energy) : need);
    $('energy').className = n ? 'b' : 'r';
    set('best', fmt(G.best));
    set('lost', G.lost >= 1 ? '-' + fmt(G.lost) : '0');
    $('lost').className = G.lost >= 1 ? 'r' : 'g';
    set('hits', String(G.hits));
    set('streak', G.streak + '/5');
    $('streak').className = G.streak >= 3 ? 'r' : 'g';
    set('destroyed', String(G.destroyed));
    set('growth', growthPct() + '%');
    set('ext', G.mode === 'endless' ? `Extinctions ${G.extinctions}/3` : '');
    for (const s of [...unlocked(), ...(G.lumeo ? [{ id: 'portal', cost: 0, cooldown: 45 }] : [])]) {
      const el = $('sh-' + s.id);
      if (!el) continue;
      const cd = s.id === 'portal' ? G.portalCool : G.cooldowns[s.id] || 0;
      el.querySelector('i').style.height = (cd / s.cooldown) * 100 + '%';
      el.classList.toggle('ready', !cd && G.energy >= s.cost && !forming);
    }
    $('boss').hidden = !boss;
    if (boss) { set('bossname', boss.def.name); $('bossfill').style.width = (boss.hp / boss.max) * 100 + '%'; $('bossfill').style.background = boss.def.color; }
  }

  let toastTimer;
  function toast(text, color = '#fff', secs = 2.8) {
    const t = $('toast');
    t.textContent = text;
    t.style.color = color;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), secs * 1000);
  }

  /* ---------- menus ---------- */
  const overlay = $('overlay');
  function panel(html, cls = '') {
    overlay.className = cls;
    overlay.innerHTML = `<div class="panel">${html}</div>`;
    overlay.hidden = false;
    overlay.scrollTop = 0;
    overlay.querySelector('.primary')?.focus({ preventScroll: true });
  }
  const close = () => { overlay.hidden = true; document.activeElement?.blur(); };
  function on(map) {
    overlay.querySelectorAll('[data-a]').forEach(b => b.addEventListener('click', () => { Sound.init(); map[b.dataset.a](); }));
  }
  const btn = (a, text, cls = '') => `<button data-a="${a}" class="btn ${cls}">${text}</button>`;

  function title() {
    screen = 'title';
    G = null;
    clearWorld();
    World.setLife(0.8);
    $('hud').hidden = true;
    $('toast').classList.remove('show');
    const story = store.get('save.story'), endless = store.get('save.endless'), top = store.get('top') || 0;
    panel(`<p class="over">The Legend Of</p><h1>Black Crystal</h1>
      <p class="quote">“Maelon was deceived and prevented from activating Ertumal on time… and all was lost!”</p>
      <div class="col">
        ${story ? btn('cstory', `Continue story · ${story.frags}/6 fragments`, 'primary') : ''}
        ${btn('story', 'New story <small>about 15–20 minutes</small>', story ? '' : 'primary')}
        ${endless ? btn('cendless', `Continue endless · ${endless.frags}/6 fragments`) : ''}
        ${btn('endless', 'Endless <small>survive as long as you can</small>')}
      </div>
      <div class="row">${btn('legend', 'Legend')}${btn('galaxy', 'Guardians')}${btn('codex', 'Shields & crystals')}${btn('help', 'Controls')}</div>
      ${top ? `<p class="dim">Best score: ${fmt(top)}</p>` : ''}`, 'title');
    on({
      story: () => legend(() => galaxy(() => briefing(() => start('story')))),
      cstory: () => start('story', story),
      endless: () => briefing(() => start('endless')),
      cendless: () => start('endless', endless),
      legend: () => legend(title), galaxy: () => galaxy(title), codex: () => codex(title), help: () => help(title),
    });
  }

  function start(mode, save) {
    if (!save) store.set('save.' + mode, null);
    close();
    $('hud').hidden = false;
    newRun(mode, save);
  }

  function legend(next) {
    screen = 'page';
    panel(`<h2>The Legend</h2><div class="text">${LEGEND.map(p => `<p>${p}</p>`).join('')}</div><div class="row">${btn('next', 'Continue', 'primary')}</div>`);
    on({ next });
  }
  function briefing(next) {
    screen = 'page';
    panel(`<h2>A message for the guardian</h2><div class="text blue">${BRIEFING.map(p => `<p>${p}</p>`).join('')}</div><div class="row">${btn('next', 'Begin the watch', 'primary')}</div>`);
    on({ next });
  }
  function galaxy(next) {
    screen = 'page';
    const at = i => `${GUARDIANS[i].x + 3},${GUARDIANS[i].y + 4}`;
    panel(`<h2>The Guardians</h2><div class="map">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${[5, 0, 1, 2, 4, 6].map(at).join(' ')}"/></svg>
      ${GUARDIANS.map(g => `<div class="guardian${g.fallen ? ' fallen' : ''}" style="left:${g.x}%;top:${g.y}%;--c:${g.color}">
        <i></i><div>${g.fallen ? '<strong class="r">No guardian! Life vanished!</strong>' : ''}
        <b>${g.name}</b><span>${g.fallen ? 'Was protector' : 'Protector'} of planet ${g.planet}</span><span>Ship: ${g.ship}</span><span>${g.galaxy}</span><span class="r">Enemy: ${g.enemy}</span></div></div>`).join('')}
      </div><div class="row">${btn('next', 'Continue', 'primary')}</div>`, 'wide');
    on({ next });
  }
  function codex(next) {
    screen = 'page';
    panel(`<h2>Shields & crystals</h2><div class="cards">
      ${SHIELDS.map((s, i) => `<article style="--c:${s.color}"><i class="dot"></i>
        <b>${s.name}</b><span class="r">Requires: ${i < 6 ? CRYSTALS[i].title : 'Lumeo, the yellow core crystal'}</span>
        <span><u>Effect</u> ${s.effect}</span><span><u>Appearance</u> ${s.look}</span>
        <span><u>Range</u> ${s.range} shield units</span><span><u>Cost</u> ${s.cost} shield points</span>
        <span><u>Duration</u> ${s.duration ? s.duration + ' s' : 'instant'} · <u>Cooldown</u> ${s.cooldown} s</span><span><u>Key</u> ${s.key}</span></article>`).join('')}
      </div><div class="cards">
      ${CRYSTALS.map(c => `<article style="--c:${c.color}"><i class="gem on" style="--c:${c.color}"></i><b>${c.title}</b><span>Found at ${fmt(c.at)} population</span>${c.powers.map(p => `<span>– ${p}</span>`).join('')}</article>`).join('')}
      <article style="--c:#ffe14a"><b>Lumeo, the yellow core crystal</b><span>At ${fmt(LUMEO_AT)} population, summoned only with all fragments combined into one.</span><span>– Scorem Perfecortus (7)</span><span>– Yellow crystal beam (hold F or right mouse)</span><span>– Portal (8)</span></article>
      </div><div class="row">${btn('next', 'Back', 'primary')}</div>`, 'wide');
    on({ next });
  }
  function help(next) {
    screen = 'page';
    panel(`<h2>Controls</h2><div class="text"><dl>
      <dt>Move Marsas</dt><dd>Mouse, or ← → / A D</dd><dt>Fire</dt><dd>Hold left mouse or Space</dd>
      <dt>Shields</dt><dd>Keys 1–7, or click them</dd><dt>Crystal beam</dt><dd>Hold F or right mouse (needs Lumeo)</dd>
      <dt>Portal</dt><dd>Key 8 (needs Lumeo)</dd><dt>Pause · Sound</dt><dd>P or Esc · M</dd></dl>
      <p>Small asteroids cannot hurt Marsas. Bigger ones stun it. Five Earth hits in a row end all life; destroying five asteroids without a hit clears the streak.</p></div>
      <div class="row">${btn('next', 'Back', 'primary')}</div>`);
    on({ next });
  }

  function pause() {
    screen = 'paused';
    panel(`<h2>Paused</h2><div class="col">${btn('go', 'Resume', 'primary')}${btn('codex', 'Shields & crystals')}${btn('help', 'Controls')}${btn('quit', 'Main menu')}</div>
      <p class="dim">Progress is saved each time you collect a crystal.</p>`);
    on({ go: resume, codex: () => codex(pause), help: () => help(pause), quit: title });
  }
  function resume() { close(); screen = 'playing'; input.keys = {}; input.fire = input.rightDown = false; }

  function finish(won) {
    screen = 'end';
    input.fire = input.rightDown = false;
    const top = Math.max(store.get('top') || 0, G.score);
    store.set('top', top);
    store.set('save.' + G.mode, null);
    $('hud').hidden = true;
    panel(`<h2 class="${won ? 'y' : 'r'}">${won ? 'The Greatest Guardian' : 'The watch has ended'}</h2>
      <div class="text"><p>${won
        ? 'Malug is gone, and the timeless master shield closes around Earth. For the first time since Maelon, a guardian is free… but the Black Crystal still hums. Somewhere, two planets have no guardian at all.'
        : 'Three times life was lost. Somewhere in the dark, Malug is laughing.'}</p>
      <dl><dt>Score</dt><dd>${fmt(G.score)}</dd><dt>Most population</dt><dd>${fmt(G.best)}</dd><dt>Asteroids destroyed</dt><dd>${G.destroyed}</dd>
      <dt>Crystal fragments</dt><dd>${G.frags}/6</dd><dt>Time</dt><dd>${Math.floor(G.time / 60)} min ${Math.floor(G.time % 60)} s</dd><dt>Best score</dt><dd>${fmt(top)}</dd></dl></div>
      <div class="row">${btn('menu', 'Main menu', 'primary')}</div>`);
    on({ menu: title });
  }

  /* ---------- the Black Crystal cinematic ---------- */
  const cine = $('cinema');
  let cineT = 0;
  function startCinema() {
    screen = 'cinema';
    cineT = 0;
    cine.hidden = false;
    $('hud').hidden = true;
    input.fire = input.rightDown = false;
    Sound.boss();
    ui();
  }
  function drawCinema(dt) {
    cineT += dt;
    const w = (cine.width = window.innerWidth), h = (cine.height = window.innerHeight), g = cine.getContext('2d');
    const cx = w / 2, cy = h / 2, s = Math.min(w, h) * 0.36, t = cineT;
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    const crystal = (x, y, color, k) => {
      g.fillStyle = color; g.shadowColor = color; g.shadowBlur = 24;
      g.beginPath(); g.moveTo(x - 6 * k, y - 38 * k); g.quadraticCurveTo(x + 18 * k, y, x - 4 * k, y + 38 * k); g.quadraticCurveTo(x + 6 * k, y, x - 6 * k, y - 38 * k); g.fill();
    };
    g.font = `${Math.max(11, s * 0.07)}px Michroma, sans-serif`;
    g.textAlign = 'center';
    CORE_CRYSTALS.forEach((c, i) => {
      const a = -Math.PI / 2 + (i * Math.PI) / 3, x = cx + Math.cos(a) * s * 1.2, y = cy + Math.sin(a) * s;
      const show = clamp(t * 1.5 - i * 0.35, 0, 1);
      if (!show) return;
      g.globalAlpha = show;
      crystal(x, y, c.color, s / 260);
      g.fillText(c.name.toUpperCase(), x, y - s * 0.19);
      const reach = clamp((t - 3) / 2, 0, 1);
      if (reach) {
        g.strokeStyle = c.color; g.lineWidth = 3 + Math.sin(t * 20 + i) * 1.5 + reach * 3;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + (cx - x) * reach, y + (cy - y) * reach); g.stroke();
      }
    });
    g.globalAlpha = 1;
    const spark = clamp((t - 4.8) / 2, 0, 1);
    if (spark) {
      const rad = s * 0.6 * spark * (1 + Math.sin(t * 9) * 0.04);
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
      gr.addColorStop(0, '#fff'); gr.addColorStop(0.45, 'rgba(255,240,220,0.9)'); gr.addColorStop(1, 'rgba(255,200,150,0)');
      g.shadowBlur = 0; g.fillStyle = gr; g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
      const k = clamp((t - 5.8) / 1.5, 0, 1) * s * 0.3;
      g.fillStyle = '#000'; g.beginPath(); g.moveTo(cx, cy - k); g.lineTo(cx + k * 0.38, cy); g.lineTo(cx, cy + k); g.lineTo(cx - k * 0.38, cy); g.fill();
    }
    if (t > 7.5) {
      g.shadowBlur = 16; g.shadowColor = '#a050ff'; g.fillStyle = '#e8d8ff';
      g.font = `${Math.max(14, s * 0.11)}px Michroma, sans-serif`;
      g.fillText('THE BLACK CRYSTAL', cx, cy + s * 1.28);
    }
    if (t > 11) {
      cine.hidden = true;
      $('hud').hidden = false;
      screen = 'playing';
      G.black = true;
      saveRun();
      toast('Hold F or right mouse: unleash the Black Crystal beam', '#c58cff', 6);
    }
  }

  /* ---------- loop ---------- */
  let last = performance.now(), time = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const frozen = screen === 'paused' || (screen === 'page' && G);
    if (!frozen) time += dt;
    if (screen === 'playing') update(dt, time);
    if (screen === 'cinema') drawCinema(dt);
    hud();
    World.render(frozen ? 0 : dt, time);
    requestAnimationFrame(frame);
  }

  title();
  requestAnimationFrame(frame);

  // used for testing
  window.lobc = {
    state: () => G, screen: () => screen, boss: () => boss, count: () => asteroids.length,
    step(sec, fire) { for (let i = 0; i < sec * 30; i++) { input.fire = !!fire; if (screen === 'playing') update(1 / 30, (time += 1 / 30)); else if (screen === 'cinema') drawCinema(1 / 30); } input.fire = false; hud(); World.render(1 / 30, time); },
  };
})();
