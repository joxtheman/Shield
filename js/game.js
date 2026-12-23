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
  const test = { speed: 1, free: false, safe: false };   // test tools (press T)
  let trip = null;                          // Marsas travelling through a portal

  function newRun(mode, save) {
    clearWorld();
    G = Object.assign({
      mode, frags: 0, lumeo: false, black: false, pop: 0, best: 0, lost: 0, hits: 0, streak: 0, clean: 0,
      destroyed: 0, score: 0, energy: 0, extinctions: 0, time: 0, bossesDone: 0, won: false, tested: false, helped: [], planets: {},
    }, save || {});
    Object.assign(G, {
      forming: save ? 0 : 3, angle: 0, cool: 0, shots: 0, stun: 0, spawnT: 1.5, tributeT: 10,
      cooldowns: {}, lastTick: 4, pendingCrystal: false, beamOn: false, away: null,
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
    trip = null; cine.hidden = true;
    World.restore(); ship.group.visible = true;
    resetShip(); showPlanet(null);
    beam.group.visible = false; World.laser.visible = false;
  }

  const saveRun = () => {
    const k = ['mode', 'frags', 'lumeo', 'black', 'pop', 'best', 'lost', 'hits', 'destroyed', 'score', 'energy', 'extinctions', 'time', 'bossesDone', 'won', 'tested', 'helped', 'streak', 'planets'];
    const data = Object.fromEntries(k.map(x => [x, G[x]]));
    if (G.away) {   // never save another planet's numbers as Earth's
      data.planets = { ...G.planets, [G.away.index]: planetState() };
      Object.assign(data, G.away.home);
    }
    store.set('save.' + G.mode, data);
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
  }

  function damage(a, n) {
    if (a.dead) return;
    a.hp -= n;
    if (a.hp <= 0) destroy(a);
    else { Sound.hit(); World.burst(a.mesh.position, '#ffcc88', 6, 3, 0.3, 0.3); }
  }

  const gainEnergy = n => { if (unlocked().length && !G.forming) G.energy = Math.min(9999, G.energy + n); };

  /* ---------- the planet ---------- */
  const planetName = () => (G.away ? G.away.who.planet : 'Earth');

  // five hits, ever, and the planet is gone. Returns true if this was the fifth.
  function countHit() {
    G.hits++;
    G.streak++;
    if (G.streak >= 5) { doom(); return true; }
    if (G.streak === 4) toast(`One more hit and ${planetName()} will be destroyed!`, '#ff4040', 4);
    return false;
  }

  let end = null;
  function doom() {
    screen = 'doom';
    end = { t: 0, blown: false, name: planetName(), pulse: 0 };
    input.fire = false;
    G.beamOn = false;
    beam.group.visible = false;
    World.laser.visible = false;
    closePortal();
    shields.forEach(s => World.remove(s.mesh));
    shields = [];
    ship.group.visible = true;
    // the run is over for good
    store.set('save.' + G.mode, null);
    store.set('top', Math.max(store.get('top') || 0, G.tested ? 0 : G.score));
    $('hud').hidden = true;
    toast(`${end.name} is breaking apart!`, '#ff4040', 2.4);
  }

  function updateDoom(dt) {
    end.t += dt;
    const t = end.t;
    if (!end.blown) {          // the core tears the surface open
      World.quake(dt * 3);
      if ((end.pulse -= dt) <= 0) {
        end.pulse = Math.max(0.1, 0.55 - t * 0.2);
        const a = rand(0.2, Math.PI - 0.2), r = R * rand(0.4, 1);
        const p = V(EARTH.x + Math.cos(a) * r, EARTH.y + Math.sin(a) * r, 4);
        World.burst(p, '#ff7a20', 50, 4, 0.9, 0.6);
        World.flash();
        Sound.boom(1.2);
      }
      if (t >= 2.4) {
        end.blown = true;
        World.shatter();
        const c = V(EARTH.x, EARTH.y + 2, 2);
        World.burst(c, '#ffffff', 300, 16, 1.8, 1.1);
        World.burst(c, '#ffb040', 700, 12, 2.6, 0.9);
        World.burst(c, '#ff3a20', 700, 8, 3.2, 0.8);
        World.quake(3);
        flash('#ffffff');
        Sound.earth(); Sound.boom(3); Sound.stun();
      }
    } else if (t < 4 && Math.random() < dt * 12) Sound.boom(rand(0.5, 2));
    if (t >= 7) {
      screen = 'end';
      asteroids.forEach(a => World.remove(a.mesh));
      missiles.forEach(m => World.remove(m.mesh));
      asteroids = []; missiles = [];
      if (boss) removeBoss();
      panel(`<h2 class="r">Game over</h2><div class="text"><p>${end.name} is gone, and Marsas with it.</p>
        <dl><dt>Score</dt><dd>${fmt(G.score)}</dd><dt>Most population</dt><dd>${fmt(G.best)}</dd><dt>Asteroids destroyed</dt><dd>${G.destroyed}</dd>
        <dt>Crystal fragments</dt><dd>${G.frags}/6</dd><dt>Planets saved</dt><dd>${G.helped.length}</dd></dl></div>
        <div class="row">${btn('again', 'Try again', 'primary')}${btn('menu', 'Main menu')}</div>`);
      const mode = G.mode;
      on({ again: () => start(mode), menu: title });
    }
  }
  function hitEarth(a) {
    a.dead = true;
    const p = a.mesh.position;
    World.burst(p, '#ff6a20', 40 + a.r * 30, 3.5, 1.1, 0.6);
    World.flash();
    World.quake(0.4 + a.r * 0.5);
    Sound.earth();
    if (test.safe) return;
    if (countHit()) return;
    G.energy = Math.max(0, G.energy - Math.round(40 * a.r));
    if (G.forming) {
      G.forming = 3; G.lastTick = 4;
      toast('Earth was hit. Life cannot form yet!', '#ff4040');
      saveRun();
      return;
    }
    const [pct, flat] = SIZES[a.kind].loss;
    const loss = Math.min(G.pop, G.pop * pct + flat);
    G.pop -= loss;
    G.lost += loss;
    if (G.pop < 1) extinction();
    if (screen === 'playing') saveRun();
  }

  function extinction() {
    if (G.away) {
      G.pop = 0;
      if (!G.away.dead) failMission();
      return;
    }
    G.pop = 0; G.forming = 5; G.lastTick = 6; G.extinctions++;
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
    G.pop += G.lost; G.lost = 0; G.hits = 0;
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
  const onScreen = a => Math.abs(a.mesh.position.x) < World.view.w / 2 + a.r && a.mesh.position.y < World.view.top + a.r;

  // destroyed outright: no fragments are left behind
  function vaporize(a, color) {
    if (a.dead) return;
    a.dead = true;
    const p = a.mesh.position;
    World.burst(p, color, 24 + a.r * 30, 5, 0.8, 0.45);
    World.burst(p, '#ffffff', 6, 2, 0.3, 0.9);
    Sound.boom(a.r);
    G.destroyed++;
    G.score += SIZES[a.kind].score;
    gainEnergy(SIZES[a.kind].energy);
  }

  function flash(color) {
    const el = $('flash');
    el.style.background = color;
    el.classList.remove('go');
    void el.offsetWidth;          // restart the animation
    el.classList.add('go');
  }

  function cast(id) {
    if (screen !== 'playing') return;
    const s = SHIELDS.find(x => x.id === id);
    if (!unlocked().includes(s)) return;
    if (id === 'lumeo' && shields.some(x => x.def.id === 'lumeo')) {   // lower the master shield
      shields = shields.filter(x => (x.def.id !== 'lumeo' ? true : (World.remove(x.mesh), false)));
      Sound.tick();
      return;
    }
    const ready = test.free || (G.energy >= s.cost && !(G.cooldowns[id] > 0));
    if (G.forming || !ready) { Sound.denied(); return; }
    if (!test.free) { G.energy -= s.cost; G.cooldowns[id] = s.cooldown; }
    Sound.shield();

    // instant effects: nothing stays around the planet
    if (id === 'purple') {
      asteroids.forEach(a => {
        if (a.dead || !onScreen(a)) return;
        a.frozen = 8;
        a.mesh.material = World.iceMat;
        World.burst(a.mesh.position, '#bfe4ff', 18, 2.5, 0.7, 0.4);
      });
      flash('#9a5cff');
      return;
    }
    if (id === 'turquoise') {
      asteroids.slice().forEach(a => { if (onScreen(a)) vaporize(a, '#35d6d0'); });
      flash('#35d6d0');
      World.quake(1);
      return;
    }

    const radius = R + s.range * 0.7;
    const mesh = World.shield(s.color, radius);
    shields.push({ def: s, mesh, radius, t: 0, life: s.duration || Infinity });
    if (id === 'lumeo') {
      asteroids.slice().forEach(a => { if (onScreen(a)) vaporize(a, '#ffe14a'); });
      flash('#ffe14a');
      World.quake(1.2);
    }
  }

  function updateShields(dt, time) {
    for (const s of shields) {
      s.t += dt;
      const id = s.def.id, u = s.mesh.material.uniforms;
      u.time.value = time;
      u.fade.value = Math.min(1, s.t * 3) * (s.life - s.t < 2 ? 0.4 + 0.6 * Math.abs(Math.sin(s.t * 9)) : 1);
      // particles streaming along the rim
      const rim = a => V(EARTH.x + Math.cos(a) * s.radius, EARTH.y + Math.sin(a) * s.radius);
      for (let i = 0; i < 3; i++) {
        const a = rand(-0.1, Math.PI + 0.1);
        World.spark(rim(a), s.def.color, -Math.sin(a) * 1.5, Math.cos(a) * 1.5, 0, 0.5, 0.35);
      }
      // the hidden spikes crackle now and then
      if (id === 'blue' && Math.random() < dt * 9) {
        const a = rand(0.3, Math.PI - 0.3);
        World.bolt(rim(a), rim(a + rand(-0.25, 0.25)).add(V(rand(-0.7, 0.7), rand(-0.3, 0.9))), '#5aa0ff');
      }
      for (const a of asteroids) {
        if (a.dead) continue;
        const rel = a.mesh.position.clone().sub(EARTH), dist = rel.length();
        if (dist > s.radius + a.r + (id === 'blue' ? 1.5 : 0)) continue;
        const n = rel.divideScalar(dist);
        if (id === 'yellow') {
          a.dead = true; G.destroyed++; G.score += SIZES[a.kind].score;
          World.burst(a.mesh.position, '#ffd21e', 30, 2.5, 0.7, 0.4);
        } else if (id === 'red') {
          if (a.vel.dot(n) < 0) { a.vel.reflect(n).multiplyScalar(1.6); a.reflected = true; World.burst(a.mesh.position, s.def.color, 14, 3, 0.5); }
        } else if (id === 'blue') {
          if (!onScreen(a)) continue;
          World.bolt(EARTH.clone().addScaledVector(n, s.radius), a.mesh.position, '#5aa0ff');
          vaporize(a, '#5aa0ff');
        } else if (id === 'lumeo') {
          vaporize(a, '#ffe14a');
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
  function summon(id, custom) {
    const def = custom || BOSSES[id], model = World.boss(def.color, def.size);
    model.group.position.set(0, World.view.top + 4, 0);
    boss = { id, def, model, hp: def.hp * (G.mode === 'endless' ? 1 + G.bossesDone * 0.3 : 1), t: 0, throwT: 3, soakT: 8, soaking: 0, frozen: 0, tether: World.tether(def.color) };
    boss.max = boss.hp;
    boss.tether.visible = false;
    Sound.boss();
    toast(`${def.name} has entered the ${G.away ? G.away.who.galaxy : 'Milky Way'}!`, def.color, 4);
    ui();
  }
  function removeBoss() {
    World.remove(boss.model.group);
    World.remove(boss.tether);
    boss = null;
    $('boss').hidden = true;
  }
  // only Marsas's missiles may call this: shields, beam and portal cannot harm the main enemies
  function hurtBoss(n) {
    if (!boss) return;
    boss.hp -= n;
    if (boss.hp > 0) return;
    const p = boss.model.group.position.clone(), id = boss.id, color = boss.def.color;
    World.burst(p, color, 250, 9, 1.8, 0.8);
    World.burst(p, '#ffffff', 80, 5, 1.2, 1);
    World.quake(1.3); Sound.earth(); Sound.crystal();
    G.score += id === 'malug' && !G.away ? 20000 : 5000;
    if (!G.away) G.bossesDone++;
    gainEnergy(300);
    removeBoss();
    toast(id === 'malug' && !G.away ? 'Malug is no more!' : 'The intruder is destroyed!', '#ffe14a');
    if (id === 'malug' && !G.away && G.mode === 'story' && G.black && !G.won) { G.won = true; finish(true); }
    saveRun();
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
      if (b.soaking <= 0 && (b.soakT -= dt) <= 0) { b.soaking = 4; b.soakT = 9; Sound.boss(); toast(`It is soaking the life of ${planetName()}! Shoot it or raise a shield!`, b.def.color); }
      if (b.soaking > 0) b.soaking -= dt;
    }
    const cut = shields.length > 0;
    const active = b.soaking > 0 && !cut && !G.forming && G.pop > 0;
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

  function toggleBeam() {
    if (screen !== 'playing' || !G.lumeo) return;
    G.beamOn = !G.beamOn;
    if (G.beamOn) Sound.shield(); else { closePortal(); Sound.tick(); }
  }

  // rises from the Earth's core straight up, independent of Marsas
  function updateBeam(dt, time) {
    beam.group.visible = G.beamOn;
    if (!G.beamOn) return;
    beam.group.position.copy(EARTH);
    const width = 1 + Math.sin(time * 40) * 0.12;
    beam.outer.scale.set(0.42 * width, 40, 0.42 * width);
    beam.inner.scale.set(0.13 * width, 40, 0.13 * width);
    const touches = (p, r) => p.y > EARTH.y && Math.abs(p.x - EARTH.x) < r + 0.42;
    for (const a of asteroids) if (!a.dead && touches(a.mesh.position, a.r)) vaporize(a, '#ffcc22');
    for (let i = 0; i < 2; i++) World.spark(V(EARTH.x + rand(-0.3, 0.3), rand(EARTH.y, World.view.top)), '#ffd84a', 0, rand(3, 8), 0, 0.5, 0.35);
    if (Math.random() < dt * 8) Sound.beam();
  }

  function openPortal() {
    if (screen !== 'playing' || !G.lumeo) return;
    if (portal) { closePortal(); Sound.tick(); return; }
    if (!G.beamOn) { Sound.denied(); toast('Activate the yellow crystal beam first (F)', '#ffcc22', 1.8); return; }
    if (G.forming) { Sound.denied(); return; }
    const mesh = World.glow('#7a3cff', 1, 0.95);
    mesh.position.set(0, 3, 0);
    World.scene.add(mesh);
    portal = { mesh, t: 0 };
    Sound.shield(); Sound.boss();
  }
  function closePortal() {
    if (!portal) return;
    World.remove(portal.mesh);
    portal = null;
  }
  function updatePortal(dt) {
    portal.t += dt;
    const size = Math.min(1, portal.t * 2) * (7 + Math.sin(portal.t * 4) * 0.4);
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
  }

  /* ---------- travelling to other galaxies ---------- */
  const PORTAL_AT = () => V(0, 3, 0);
  const ease = k => k * k * (3 - 2 * k);

  function resetShip() {
    ship.body.position.set(0, ORBIT, 0);
    ship.body.rotation.z = 0;
    ship.body.scale.setScalar(1);
  }

  function showPlanet(away) {
    World.setPlanet(away ? away.index : null, !!away?.dead);
    if (away?.dead) World.setLife(0);
  }

  // where the ship's body has to be (in its orbit's coordinates) to appear at a world point
  function shipLocal(world) {
    ship.group.updateMatrixWorld(true);
    return ship.group.worldToLocal(world.clone());
  }

  function enterPortal() {
    if (screen !== 'playing' || !portal) return;
    screen = 'travel';
    input.fire = false;
    ship.group.visible = true;
    trip = { phase: 'in', t: 0 };
    Sound.shield();
  }

  // leave everything behind at this planet
  function emptySky() {
    clearBattle();
    G.beamOn = false;
    beam.group.visible = false;
    World.laser.visible = false;
  }
  function clearBattle() {
    asteroids.forEach(a => World.remove(a.mesh));
    missiles.forEach(m => World.remove(m.mesh));
    shields.forEach(s => World.remove(s.mesh));
    pickups.forEach(p => World.remove(p.mesh));
    pickups = [];
    G.pendingCrystal = false;
    asteroids = []; missiles = []; shields = [];
    if (boss) removeBoss();
    closePortal();
  }

  function chooseGalaxy() {
    screen = 'page';
    const here = G.away ? G.away.index : -1;
    const cards = MISSIONS.map((m, i) => {
      if (i === here) return '';
      const who = GUARDIANS[m.g], done = G.helped.includes(i);
      return `<button data-a="m${i}" class="btn world" style="--c:${who.color}"><b>${who.galaxy}</b>${who.name}<small>Planet ${who.planet}</small>
        <small class="${done ? 'g' : 'r'}">${done ? 'Saved' : (who.fallen ? 'Life vanished · ' : '') + 'Enemy: ' + who.enemy}</small></button>`;
    }).join('');
    panel(`<h2>Where does the portal lead?</h2><div class="cards">${cards}</div>
      <div class="row">${here >= 0 ? btn('home', 'Return to Earth', 'primary') : ''}${btn('stay', 'Stay here')}</div>`, 'wide');
    const map = { home: () => startTunnel(null), stay: () => { close(); screen = 'travel'; trip = { phase: 'out', t: 0 }; } };
    MISSIONS.forEach((m, i) => { map['m' + i] = () => startTunnel(i); });
    on(map);
  }

  function startTunnel(index) {
    close();
    screen = 'travel';
    trip = { phase: 'tunnel', t: 0, index };
    cine.hidden = false;
    $('hud').hidden = true;
    drawTunnel(0, index);
    if (index !== null) World.prepare(index);   // paint the planet while the tunnel is up
    Sound.shield(); Sound.boss();
  }

  function arrive(index) {
    if (G.away) G.planets[G.away.index] = planetState();
    const home = G.away ? G.away.home : { pop: G.pop, lost: G.lost, hits: G.hits, streak: G.streak, forming: G.forming };
    emptySky();
    if (index === null) {
      G.away = null;
      Object.assign(G, home);
    } else {
      const m = MISSIONS[index], who = GUARDIANS[m.g], saved = G.helped.includes(index);
      const dead = who.fallen && !saved;
      G.away = { index, who, home, dead, saved, queue: saved ? [] : m.enemies.slice(), wait: 3 };
      const was = G.planets[index] || { lost: 0, hits: 0, streak: 0 };
      Object.assign(G, was, { pop: dead ? 0 : was.pop >= 1 ? was.pop : 500e6, forming: 0 });
    }
    showPlanet(G.away);
    G.angle = 0;
    input.pointerAngle = 0;
    ship.group.rotation.z = 0;
    cine.hidden = true;
    $('hud').hidden = false;
    trip = { phase: 'out', t: 0 };
    screen = 'travel';
  }

  const planetState = () => ({ pop: G.pop, lost: G.lost, hits: G.hits, streak: G.streak });

  function failMission() {
    toast(`${G.away.who.planet} has fallen. Marsas is pulled back home.`, '#ff4040', 4);
    startTunnel(null);
  }

  function updateMission(dt) {
    const m = G.away;
    if (boss || m.saved) return;
    if ((m.wait -= dt) > 0) return;
    if (m.queue.length) {
      const e = m.queue.shift();
      summon(e.style, e);
      m.wait = 2;
      return;
    }
    m.saved = true;
    if (m.dead) { m.dead = false; G.pop = 1e6; }
    G.helped.push(m.index);
    G.score += 10000;
    showPlanet(m);
    saveRun();
    Sound.crystal();
    const all = G.helped.length === MISSIONS.length;
    toast(all ? 'Every galaxy is safe. You are the greatest guardian of all time!' : `${m.who.planet} is saved! Open a portal (F, 8) and press E to travel on.`, m.who.color, 7);
  }

  function updateTravel(dt) {
    const t = (trip.t += dt);
    if (trip.phase === 'in') {          // Marsas spirals into the portal
      const k = ease(Math.min(1, t / 1.6));
      const goal = shipLocal(PORTAL_AT());
      ship.body.position.set(0, ORBIT, 0).lerp(goal, k);
      ship.body.position.x += Math.sin(k * Math.PI * 3) * (1 - k) * 1.2;
      ship.body.rotation.z = k * k * 14;
      ship.body.scale.setScalar(Math.max(0.02, 1 - k * k));
      const p = ship.body.getWorldPosition(V(0, 0));
      for (let i = 0; i < 3; i++) World.spark(p, i ? '#ffd84a' : '#b488ff', rand(-1, 1), rand(-1, 1), 0, 0.6, 0.45);
      if (portal) portal.mesh.scale.setScalar(7 + k * 3);
      if (t >= 1.7) {
        World.burst(PORTAL_AT(), '#ffffff', 80, 7, 0.8, 0.7);
        chooseGalaxy();
      }
    } else if (trip.phase === 'tunnel') {
      drawTunnel(t, trip.index);
      if (t >= 2.6) arrive(trip.index);
    } else {                            // Marsas comes out and returns to orbit
      if (!trip.mesh) {
        closePortal();
        trip.mesh = World.glow('#7a3cff', 7, 0.95);
        trip.mesh.position.copy(PORTAL_AT());
        World.scene.add(trip.mesh);
      }
      const k = ease(Math.min(1, t / 1.4));
      ship.body.position.copy(shipLocal(PORTAL_AT())).lerp(V(0, ORBIT), k);
      ship.body.rotation.z = (1 - k) * (1 - k) * 12;
      ship.body.scale.setScalar(Math.max(0.02, k));
      const size = 7 * Math.min(1, (1.7 - t) * 2);
      trip.mesh.scale.set(size, size, 1);
      World.spark(ship.body.getWorldPosition(V(0, 0)), '#ffd84a', 0, 0, 0, 0.5, 0.5);
      if (t >= 1.7) {
        World.remove(trip.mesh);
        trip = null;
        resetShip();
        screen = 'playing';
        if (G.away) toast(`${G.away.who.name} · Planet ${G.away.who.planet}${G.away.saved ? ' is at peace' : ' needs you!'}`, G.away.who.color, 4);
        else toast('Home. The Earth awaits its guardian.', '#ffd21e');
      }
    }
  }

  function drawTunnel(t, index) {
    const w = (cine.width = window.innerWidth), h = (cine.height = window.innerHeight), g2 = cine.getContext('2d');
    const who = index === null ? { color: '#ffd21e', galaxy: 'Milky Way Galaxy' } : GUARDIANS[MISSIONS[index].g];
    const cx = w / 2, cy = h / 2, max = Math.hypot(cx, cy);
    g2.fillStyle = '#04010c'; g2.fillRect(0, 0, w, h);
    g2.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 150; i++) {
      const a = i * 2.399 + t * 0.9, k = (i * 0.137 + t * (0.55 + (i % 5) * 0.12)) % 1;
      const r0 = k * k * max, r1 = r0 + 20 + k * k * 160;
      g2.strokeStyle = i % 3 ? who.color : '#8a4cff';
      g2.globalAlpha = k;
      g2.lineWidth = 1 + k * 3;
      g2.beginPath();
      g2.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      g2.lineTo(cx + Math.cos(a + 0.18) * r1, cy + Math.sin(a + 0.18) * r1);
      g2.stroke();
    }
    g2.globalCompositeOperation = 'source-over';
    // the little crescent of Marsas, rolling through the tunnel
    g2.globalAlpha = 1;
    g2.save();
    g2.translate(cx + Math.sin(t * 5) * 26, cy + Math.cos(t * 4) * 18);
    g2.rotate(Math.sin(t * 3) * 0.6);
    g2.strokeStyle = '#ffd84a'; g2.shadowColor = '#ffd84a'; g2.shadowBlur = 22; g2.lineWidth = 6; g2.lineCap = 'round';
    g2.beginPath(); g2.arc(0, 90, 100, Math.PI * 1.36, Math.PI * 1.64); g2.stroke();
    g2.restore();
    g2.fillStyle = who.color; g2.textAlign = 'center';
    g2.font = `${Math.max(14, Math.min(w, h) * 0.04)}px Michroma, sans-serif`;
    g2.fillText(who.galaxy.toUpperCase(), cx, h * 0.82);
  }

  /* ---------- input ---------- */
  const input = { keys: {}, mouse: false, fire: false, pointerAngle: 0 };
  const ray = new THREE.Raycaster(), ground = new THREE.Plane(V(0, 0, 1), 0), hit = V(0, 0);
  function aimAt(e) {
    ray.setFromCamera({ x: (e.clientX / window.innerWidth) * 2 - 1, y: 1 - (e.clientY / window.innerHeight) * 2 }, World.camera);
    if (ray.ray.intersectPlane(ground, hit)) input.pointerAngle = clamp(Math.atan2(-(hit.x - EARTH.x), Math.max(0.5, hit.y - EARTH.y)), -MAX_ANGLE, MAX_ANGLE);
    input.mouse = true;
  }
  window.addEventListener('pointermove', aimAt);
  World.renderer.domElement.addEventListener('pointerdown', e => {
    Sound.init(); aimAt(e);
    if (e.button === 2) toggleBeam(); else input.fire = true;
  });
  window.addEventListener('pointerup', e => { if (e.button !== 2) input.fire = false; });
  window.addEventListener('pointercancel', () => { input.fire = false; });
  window.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('blur', () => { input.keys = {}; input.fire = false; if (screen === 'playing') pause(); });
  window.addEventListener('keydown', e => {
    const k = e.code;
    if (k === 'Space' || k.startsWith('Arrow')) e.preventDefault();
    Sound.init();
    input.keys[k] = true;
    if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(k)) input.mouse = false;
    if (e.repeat) return;
    const n = /^(Digit|Numpad)([1-8])$/.exec(k);
    if (n) { if (n[2] === '8') openPortal(); else if (G) cast(SHIELDS.find(s => s.key === +n[2]).id); }
    if (k === 'KeyF') toggleBeam();
    if (k === 'KeyT') toggleTools();
    if (k === 'KeyE') enterPortal();
    if (k === 'KeyP' || k === 'Escape') { if (screen === 'playing') pause(); else if (screen === 'paused') resume(); }
    if (k === 'KeyM') toast(Sound.toggle() ? 'Sound off' : 'Sound on', '#9fd8ff', 1.2);
  });
  window.addEventListener('keyup', e => { input.keys[e.code] = false; });

  /* ---------- test tools ---------- */
  const tools = $('tools');
  function toggleTools(show = tools.hidden) {
    if (!G) return;
    tools.hidden = !show;
  }
  tools.querySelectorAll('[data-speed]').forEach(b => b.addEventListener('click', () => {
    test.speed = +b.dataset.speed;
    if (test.speed > 1) G.tested = true;
    tools.querySelectorAll('[data-speed]').forEach(o => o.setAttribute('aria-pressed', String(o === b)));
    b.blur();
  }));
  $('t-free').addEventListener('change', e => { test.free = e.target.checked; if (test.free) G.tested = true; e.target.blur(); });
  $('t-crystal').addEventListener('click', e => {
    e.target.blur();
    if (screen !== 'playing' || G.away || G.pendingCrystal || G.lumeo) return;
    G.tested = true;
    G.forming = 0;
    G.pop = Math.max(G.pop, G.frags < 6 ? CRYSTALS[G.frags].at : LUMEO_AT);
  });
  let nextBoss = 0;
  $('t-boss').addEventListener('click', e => {
    e.target.blur();
    if (screen !== 'playing' || G.away || boss) return;
    G.tested = true;
    summon(['vokrar', 'bulesor', 'malug'][nextBoss++ % 3]);
  });
  $('t-safe').addEventListener('change', e => { test.safe = e.target.checked; if (test.safe) G.tested = true; e.target.blur(); });
  $('t-hit').addEventListener('click', e => {
    e.target.blur();
    if (screen !== 'playing') return;
    G.tested = true;
    World.flash(); World.quake(0.8); Sound.earth();
    if (!countHit()) saveRun();
  });
  $('t-close').addEventListener('click', () => toggleTools(false));

  /* ---------- main update ---------- */
  function update(dt, time) {
    G.time += dt;
    G.cool -= dt;
    G.stun = Math.max(0, G.stun - dt);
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

    if ((input.fire || k.Space) && G.cool <= 0 && !G.stun) shoot();
    World.laser.visible = G.frags >= 3;
    World.laser.position.copy(onOrbit(G.angle, ORBIT + 0.5));
    World.laser.rotation.z = G.angle;

    // life and population
    if (G.away) {
      if (G.away.saved) G.pop = Math.min(800e6, G.pop + 4e6 * dt);
    } else if (G.forming) {
      G.forming = Math.max(0, G.forming - dt);
      const tick = Math.ceil(G.forming);
      if (tick < G.lastTick && tick > 0) { G.lastTick = tick; Sound.tick(); }
      if (!G.forming) { G.pop = 1e6; Sound.crystal(); toast('Life has formed!', '#6fd64a'); }
    } else {
      const gain = (750e3 + 80e3 * G.frags + (G.frags === 6 ? 700e3 : 0)) * (G.mode === 'endless' ? 0.55 : 1);
      G.pop += gain * test.speed * dt;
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
    if (G.away) updateMission(dt);
    else if (!boss) {
      if (G.mode === 'story') {
        if (G.frags >= 3 && G.bossesDone === 0 && !G.pendingCrystal) summon('vokrar');
        else if (G.frags >= 5 && G.bossesDone === 1 && !G.pendingCrystal) summon('bulesor');
        else if (G.black && !G.won) summon('malug');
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
    if (G.lumeo) {
      list.push({ id: 'portal', key: 8, color: '#9a6cff', name: 'Portal', cost: 0, cooldown: 0, run: openPortal });
      list.push({ id: 'beam', key: 'F', color: '#ffcc22', name: 'Yellow crystal beam', cost: 0, cooldown: 0, run: toggleBeam });
      list.sort((a, b) => (a.id === 'beam') - (b.id === 'beam') || a.key - b.key);
    }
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
    $('frags').innerHTML = CRYSTALS.map((c, i) => `<i class="gem${i < G.frags ? ' on' : ''}" style="--c:${c.color}"></i>`).join('');
  }

  function hud() {
    if (!G) return;
    const forming = G.forming > 0, n = unlocked().length;
    set('poplabel', G.away ? 'Population of ' + G.away.who.planet : 'Population');
    set('hitslabel', planetName() + ' hits');
    set('streaklabel', planetName() + ' hit streak');
    set('hitpointslabel', planetName() + ' hit points');
    $('enter').hidden = !(portal && screen === 'playing');
    set('pop', G.pop < 1 ? 'ZERO' : fmt(G.pop));
    $('pop').className = G.pop < 1 ? 'r' : 'g';
    const goal = G.frags < 6 ? CRYSTALS[G.frags].at : G.lumeo ? 0 : LUMEO_AT;
    const prev = G.frags ? CRYSTALS[G.frags - 1].at : 0;
    $('goal').hidden = !goal || !!G.away;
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
    for (const s of [...unlocked(), ...(G.lumeo ? [{ id: 'portal', cost: 0, cooldown: 0 }, { id: 'beam', cost: 0, cooldown: 0 }] : [])]) {
      const el = $('sh-' + s.id);
      if (!el) continue;
      const cd = G.cooldowns[s.id] || 0;
      el.querySelector('i').style.height = (s.cooldown ? (cd / s.cooldown) * 100 : 0) + '%';
      el.classList.toggle('ready', (test.free && s.id !== 'portal') || (!cd && G.energy >= s.cost && !forming && (s.id !== 'portal' || G.beamOn)));
      el.classList.toggle('on', s.id === 'beam' ? G.beamOn : s.id === 'portal' ? !!portal : s.id === 'lumeo' && shields.some(x => x.def.id === 'lumeo'));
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

  $('enter').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); enterPortal(); });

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
        <span><u>Range</u> ${s.range ? s.range + ' shield units' : 'whole screen'}</span><span><u>Cost</u> ${s.cost ? s.cost + ' shield points' : 'free'}</span>
        <span><u>Duration</u> ${s.id === 'lumeo' ? 'timeless (on / off)' : s.duration ? s.duration + ' s' : 'instant'} · <u>Cooldown</u> ${s.cooldown ? s.cooldown + ' s' : 'none'}</span><span><u>Key</u> ${s.key}</span></article>`).join('')}
      </div><div class="cards">
      ${CRYSTALS.map(c => `<article style="--c:${c.color}"><i class="gem on" style="--c:${c.color}"></i><b>${c.title}</b><span>Found at ${fmt(c.at)} population</span>${c.powers.map(p => `<span>– ${p}</span>`).join('')}</article>`).join('')}
      <article style="--c:#ffe14a"><b>Lumeo, the yellow core crystal</b><span>At ${fmt(LUMEO_AT)} population, summoned only with all fragments combined into one.</span><span>– Scorem Perfecortus (7, on / off)</span><span>– Yellow crystal beam (F or right click, on / off)</span><span>– Portal (8, on / off, only while the beam is on)</span><span>– Travel to other galaxies (E)</span></article>
      </div><div class="row">${btn('next', 'Back', 'primary')}</div>`, 'wide');
    on({ next });
  }
  function help(next) {
    screen = 'page';
    panel(`<h2>Controls</h2><div class="text"><dl>
      <dt>Move Marsas</dt><dd>Mouse, or ← → / A D</dd><dt>Fire</dt><dd>Hold left mouse or Space</dd>
      <dt>Shields</dt><dd>Keys 1–7, or click them</dd><dt>Crystal beam</dt><dd>F or right click, on / off (needs Lumeo)</dd>
      <dt>Portal</dt><dd>Key 8, on / off, while the beam is on</dd><dt>Enter the portal</dt><dd>E, while a portal is open</dd><dt>Test tools</dt><dd>T</dd><dt>Pause · Sound</dt><dd>P or Esc · M</dd></dl>
      <p>Only Marsas’s missiles can destroy the main enemies. Shields, the beam and the portal cannot harm them.</p><p>Small asteroids cannot hurt Marsas. Bigger ones stun it. A planet can survive only four hits, ever: the fifth destroys it and Marsas, and the game is over.</p></div>
      <div class="row">${btn('next', 'Back', 'primary')}</div>`);
    on({ next });
  }

  function pause() {
    screen = 'paused';
    panel(`<h2>Paused</h2><div class="col">${btn('go', 'Resume', 'primary')}${btn('codex', 'Shields & crystals')}${btn('help', 'Controls')}${btn('tools', 'Test tools')}${btn('quit', 'Main menu')}</div>
      <p class="dim">Progress is saved each time you collect a crystal.</p>`);
    on({ go: resume, codex: () => codex(pause), help: () => help(pause), tools: () => { resume(); toggleTools(true); }, quit: title });
  }
  function resume() { close(); screen = 'playing'; input.keys = {}; input.fire = false; }

  function finish(won) {
    screen = 'end';
    input.fire = false;
    const top = Math.max(store.get('top') || 0, G.tested ? 0 : G.score);
    store.set('top', top);
    if (!won) store.set('save.' + G.mode, null);
    $('hud').hidden = true;
    panel(`<h2 class="${won ? 'y' : 'r'}">${won ? 'The Greatest Guardian' : 'The watch has ended'}</h2>
      <div class="text"><p>${won
        ? 'Malug is gone, and the timeless master shield closes around Earth. For the first time since Maelon, a guardian is free… but the Black Crystal still hums. Somewhere, two planets have no guardian at all.'
        : 'Three times life was lost. Somewhere in the dark, Malug is laughing.'}</p>
      <dl><dt>Score</dt><dd>${fmt(G.score)}</dd><dt>Most population</dt><dd>${fmt(G.best)}</dd><dt>Asteroids destroyed</dt><dd>${G.destroyed}</dd>
      <dt>Crystal fragments</dt><dd>${G.frags}/6</dd><dt>Time</dt><dd>${Math.floor(G.time / 60)} min ${Math.floor(G.time % 60)} s</dd><dt>Best score</dt><dd>${fmt(top)}</dd></dl></div>
      <div class="row">${won ? btn('go', 'Keep guarding', 'primary') : ''}${btn('menu', 'Main menu', won ? '' : 'primary')}</div>`);
    on({ menu: title, go: () => { $('hud').hidden = false; resume(); } });
  }

  /* ---------- the Black Crystal cinematic ---------- */
  const cine = $('cinema');
  let cineT = 0;
  function startCinema() {
    screen = 'cinema';
    cineT = 0;
    cine.hidden = false;
    $('hud').hidden = true;
    input.fire = false;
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
      toast('F: yellow crystal beam · 7: Scorem Perfecortus', '#ffe14a', 6);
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
    if (screen === 'travel') updateTravel(dt);
    if (screen === 'doom') updateDoom(dt);
    hud();
    World.render(frozen ? 0 : dt, time);
    requestAnimationFrame(frame);
  }

  title();
  requestAnimationFrame(frame);

  // used for testing
  window.lobc = {
    state: () => G, screen: () => screen, boss: () => boss, count: () => asteroids.length,
    step(sec, fire) { for (let i = 0; i < sec * 30; i++) { input.fire = !!fire; if (screen === 'playing') update(1 / 30, (time += 1 / 30)); else if (screen === 'cinema') drawCinema(1 / 30); else if (screen === 'travel') updateTravel(1 / 30); else if (screen === 'doom') updateDoom(1 / 30); } input.fire = false; hud(); World.render(1 / 30, time); },
  };
})();
