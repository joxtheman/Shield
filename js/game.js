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

  let ship = World.ship('Marsas', '#ffd84a');
  const beam = World.beam();
  let G = null;             // current run
  let screen = 'title';     // title | page | playing | paused | cinema | end
  let asteroids = [], missiles = [], shields = [], pickups = [], boss = null, portal = null;
  const test = { speed: 1, free: false, safe: false, noMaster: false };   // test tools (press T)
  let trip = null;                          // travelling through a portal
  let allies = [], prison = null;           // the final battle in Andromeda

  // everything that belongs to one planet; the rest of the run is shared
  const PLANET_KEYS = ['frags', 'lumeo', 'pop', 'lost', 'hits', 'streak', 'energy', 'bossesDone', 'saved', 'beamOn', 'best', 'visited'];
  const RUN_KEYS = ['mode', 'world', 'score', 'destroyed', 'time', 'extinctions', 'won', 'tested', 'bossAt'];
  const freshPlanet = () => ({ frags: 0, lumeo: false, pop: 0, lost: 0, hits: 0, streak: 0, energy: 0, bossesDone: 0, saved: false, beamOn: false, best: 0, visited: false });
  const pick = (o, keys) => Object.fromEntries(keys.map(k => [k, o[k]]));
  const planet = () => WORLDS[G.world];
  const guardian = () => GUARDIANS[planet().g];
  const HOME = 1;                           // Naboo, in Andromeda: the last battle
  // in Andromeda it is Jorf who leads, because Maelon is in prison
  const pilot = () => (G.world === HOME ? GUARDIANS[WORLDS[0].g] : guardian());
  const shipName = () => pilot().ship;
  const planetName = () => guardian().planet;
  const planetRecord = i => (i === G.world ? G : G.planets[i]);
  const beamsOn = () => WORLDS.filter((w, i) => { const p = planetRecord(i); return i !== HOME && p && p.saved && p.beamOn; }).length;
  const andromedaOpen = () => beamsOn() >= WORLDS.length - 1;

  const loadSave = mode => store.get('save3.' + mode);

  function newRun(mode, save) {
    clearWorld();
    G = Object.assign({ mode, world: 0, score: 0, destroyed: 0, time: 0, extinctions: 0, won: false, tested: false, bossAt: 210, planets: {} }, freshPlanet(), save || {});
    Object.assign(G, G.planets[G.world] || {});
    G.angle = 0;
    screen = 'playing';
    enterWorld();
  }

  // set the stage for the planet G.world points at
  function enterWorld() {
    const w = planet(), who = guardian(), fresh = !G.visited, fallen = who.fallen && !G.lumeo;
    Object.assign(G, {
      forming: G.pop >= 1 ? 0 : fallen && fresh ? 6 : 3, cool: 0, shots: 0, stun: 0, spawnT: 1.5, tributeT: 10,
      cooldowns: {}, pendingCrystal: false, visited: true,
    });
    G.lastTick = G.forming + 1;
    ship = World.ship(pilot().ship, pilot().ship === 'Marsas' ? '#ffd84a' : who.color);
    ship.group.rotation.z = G.angle;
    input.pointerAngle = G.angle;
    showPlanet();
    beam.outer.material.color.set(w.core.color);
    beam.core.material.color.set(w.core.color);
    raiseRealm();
    ui();
    if (G.world === HOME && !G.saved) toast('Maelon is imprisoned here. Raise Ertumal to break the Black Crystal!', '#c9a0ff', 5);
    else if (G.forming) toast(fallen ? `Life vanished from ${who.planet}. It is returning, and ${who.name} with it…` : `Guard ${who.planet}. Life is forming…`, w.core.color, 4);
    else toast(`${who.name} · Planet ${who.planet}${G.saved ? ' is at peace' : ''}`, w.core.color, 4);
  }

  // Andromeda: the other guardians fly with you, and Maelon waits in the prison
  function raiseRealm() {
    realmClear();
    if (G.world !== HOME) return;
    const spots = [[-1.25, 1.1], [-0.8, 2.2], [-0.3, 3.1], [0.55, 2.7], [1.1, 1.4]];
    WORLDS.map(w => GUARDIANS[w.g]).filter(g => g.ship !== 'Marsas' && g.ship !== 'Yird').forEach((g, i) => {
      const s = World.ally(g.ship, g.color);
      s.body.position.y = ORBIT + spots[i][1];
      allies.push({ ...s, color: g.color, angle: spots[i][0], cool: rand(0.3, 1.2) });
      s.group.rotation.z = spots[i][0];
    });
    if (G.saved) return;
    const cell = World.ally('Yird', '#ffffff');
    const bars = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 0), new THREE.MeshBasicMaterial({ color: 0x8a2cff, wireframe: true }));
    cell.body.position.y = ORBIT;
    cell.body.add(bars);
    cell.group.position.set(-World.view.w * 0.27, 5.5 - ORBIT, -1);
    prison = { ...cell, bars };
  }
  function realmClear() {
    allies.forEach(a => World.remove(a.group));
    if (prison) World.remove(prison.group);
    allies = []; prison = null;
  }

  function updateRealm(dt, time) {
    if (prison) { prison.bars.rotation.y += dt * 0.6; prison.bars.rotation.x += dt * 0.3; }
    for (const s of allies) {
      s.group.rotation.z = s.angle + Math.sin(time * 0.7 + s.angle * 4) * 0.09;
      if ((s.cool -= dt) > 0 || G.forming) continue;
      const from = s.body.getWorldPosition(V(0, 0));
      if (boss && G.lumeo && Math.random() < 0.6) {      // the White Crystal lets every guardian wound Prarb
        const mesh = World.missile(s.color);
        mesh.position.copy(from);
        missiles.push({ mesh, type: 'ally', color: s.color, vel: boss.model.group.position.clone().sub(from).normalize().multiplyScalar(13), life: 3 });
      } else {
        const near = asteroids.filter(a => !a.dead && onScreen(a)).sort((a, b) => a.mesh.position.distanceToSquared(from) - b.mesh.position.distanceToSquared(from))[0];
        if (near) homing(from, near, s.color);
      }
      s.cool = rand(0.8, 1.5);
    }
  }

  // life is absent on a fallen planet until it forms again
  function showPlanet() {
    const dead = !!guardian().fallen && !G.lumeo && G.pop < 1;
    World.setPlanet(G.world ? G.world - 1 : null, dead);
    if (dead) World.setLife(0);
  }

  function clearWorld() {
    if (G) clearBattle();
    asteroids.forEach(a => World.remove(a.mesh));
    missiles.forEach(m => World.remove(m.mesh));
    shields.forEach(s => World.remove(s.mesh));
    pickups.forEach(p => World.remove(p.mesh));
    if (boss) removeBoss();
    closePortal();
    realmClear();
    asteroids = []; missiles = []; shields = []; pickups = [];
    trip = null; cine.hidden = true;
    World.restore(); ship.group.visible = true;
    World.setPlanet(null, false);
    beam.group.visible = false; World.laser.visible = false;
  }

  const saveRun = () => {
    const data = pick(G, RUN_KEYS);
    data.planets = { ...G.planets, [G.world]: pick(G, PLANET_KEYS) };
    store.set('save3.' + G.mode, data);
  };
  const forgetRun = mode => store.set('save3.' + mode, null);

  const fireInterval = () => 0.5 - CRYSTALS.slice(0, G.frags).reduce((s, c) => s + (c.fire || 0), 0);
  const shipSpeed = () => 200 + CRYSTALS.slice(0, G.frags).reduce((s, c) => s + (c.speed || 0), 0);
  const growthPct = () => 0.5 * (1 + G.frags);
  // the shields of the current planet: six from its fragments, the master shield from its core crystal
  const shieldList = () => planet().shields.map((x, i) => ({ ...SLOTS[i], ...KINDS[x.kind], ...x, id: 's' + (i + 1), key: i + 1, duration: KINDS[x.kind].instant ? 0 : SLOTS[i].duration, range: KINDS[x.kind].instant ? 0 : SLOTS[i].range }))
    .concat({ id: 'master', key: 7, kind: 'master', name: planet().master, color: planet().core.color, cost: 0, duration: 0, cooldown: 0, range: 7 });
  const unlocked = () => shieldList().filter((s, i) => (i < 6 ? i < G.frags : G.lumeo));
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
    realmClear();
    shields.forEach(s => World.remove(s.mesh));
    shields = [];
    ship.group.visible = true;
    // the run is over for good
    forgetRun(G.mode);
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
      panel(`<h2 class="r">Game over</h2><div class="text"><p>${end.name} is gone, and ${shipName()} with it.</p>
        <dl><dt>Score</dt><dd>${fmt(G.score)}</dd><dt>Most population</dt><dd>${fmt(G.best)}</dd><dt>Asteroids destroyed</dt><dd>${G.destroyed}</dd>
        <dt>Planets saved</dt><dd>${WORLDS.filter((w, i) => planetRecord(i)?.saved).length}/7</dd></dl></div>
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
      toast(`${planetName()} was hit. Life cannot form yet!`, '#ff4040');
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
    G.pop = 0; G.forming = 5; G.lastTick = 6; G.extinctions++;
    shields.forEach(s => World.remove(s.mesh));
    shields = [];
    toast('All life is lost. It must be formed again.', '#ff4040');
    if (G.mode === 'endless' && G.extinctions >= 3) gameLost();
  }

  /* ---------- crystals ---------- */
  function offerCrystal(isCore) {
    const color = isCore ? planet().core.color : planet().shields[G.frags].color;
    const mesh = World.crystal(color, isCore ? 0.8 : 0.5);
    pickups.push({ mesh, core: isCore, color, angle: rand(-0.9, 0.9), t: 0 });
    G.pendingCrystal = true;
    Sound.crystal();
    toast(isCore ? `${planet().core.name.toUpperCase()} rises from the core. Claim it!` : 'A crystal fragment rises from the core. Catch it!', color);
  }

  function collect(p) {
    World.remove(p.mesh);
    World.burst(p.mesh.position, p.color, 90, 6, 1.2, 0.6);
    Sound.crystal();
    G.pendingCrystal = false;
    G.pop += G.lost; G.lost = 0; G.hits = 0;
    G.score += 1000;
    if (p.core) {
      G.lumeo = true;
      G.energy += 2000;
      saveRun();
      startCinema(G.world === HOME ? 'white' : 'core');
      return;
    }
    const c = CRYSTALS[G.frags], shield = shieldList()[G.frags];
    G.frags++;
    G.energy += shield.cost;   // the new shield can be tried at once
    toast(`${planet().core.name} fragment ${G.frags}/6: ${[shield.name, ...c.powers].join(' · ')}`, shield.color, 5);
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

  function raiseShield(def) {
    const radius = R + def.range * 0.7;
    const mesh = def.kind === 'vortex' ? World.glow(def.color, 1, 0.9) : World.shield(def.color, radius);
    if (def.kind === 'vortex') { mesh.position.set(0, 4.5, 0); World.scene.add(mesh); }
    shields.push({ def, mesh, radius, t: 0, life: def.duration || Infinity, fire: 0 });
    // whatever is already on the rim or inside is destroyed at once (main enemies are not asteroids)
    asteroids.forEach(a => { if (a.mesh.position.distanceTo(EARTH) <= radius + a.r + 0.3) vaporize(a, def.color); });
  }

  // the timeless master shield: raised by itself on every planet that has its core crystal
  function raiseMaster() {
    const def = shieldList()[6];
    raiseShield(def);
    asteroids.slice().forEach(a => { if (onScreen(a)) vaporize(a, def.color); });
    flash(def.color);
    World.quake(1.2);
    Sound.shield();
  }

  function cast(id) {
    if (screen !== 'playing') return;
    const s = unlocked().find(x => x.id === id);
    if (!s) return;
    if (id === 'master') {
      // only while testing can the timeless shield be switched off and on
      if (tools.hidden && !G.tested && !test.noMaster) { toast(`${s.name} is timeless. It is always on.`, s.color, 2); return; }
      $('t-master').click();
      toast(`${s.name} ${test.noMaster ? 'off (test)' : 'on'}`, s.color, 1.5);
      return;
    }
    const ready = test.free || (G.energy >= s.cost && !(G.cooldowns[id] > 0));
    if (G.forming || !ready) { Sound.denied(); return; }
    if (!test.free) { G.energy -= s.cost; G.cooldowns[id] = s.cooldown; }
    Sound.shield();

    if (!s.instant) { raiseShield(s); return; }
    // instant effects: nothing stays around the planet
    const seen = asteroids.filter(a => !a.dead && onScreen(a));
    if (s.kind === 'freeze') {
      seen.forEach(a => {
        a.frozen = 8;
        a.mesh.material = World.iceMat;
        World.burst(a.mesh.position, '#bfe4ff', 18, 2.5, 0.7, 0.4);
      });
    } else if (s.kind === 'destroy') {
      seen.forEach(a => vaporize(a, s.color));
      World.quake(1);
    } else if (s.kind === 'push') {
      seen.forEach(a => {
        a.vel.copy(a.mesh.position.clone().sub(EARTH).setZ(0).normalize().multiplyScalar(9));
        a.reflected = true;
        World.burst(a.mesh.position, s.color, 14, 3, 0.5);
      });
      World.quake(0.8);
    } else {   // volley
      seen.forEach(a => { for (let i = 0; i < 2; i++) homing(onOrbit(rand(-1.2, 1.2), R + 0.5), a, s.color); });
    }
    flash(s.color);
  }

  // a missile that hunts one asteroid; it can never harm a main enemy
  function homing(from, target, color) {
    const mesh = World.missile(color);
    mesh.position.copy(from);
    const vel = from.clone().sub(EARTH).setZ(0).normalize().multiplyScalar(12).add(V(rand(-5, 5), rand(-2, 5)));
    missiles.push({ mesh, type: 'homing', color, vel, target, life: 3 });
  }

  function updateShields(dt, time) {
    for (const s of shields) {
      s.t += dt;
      const kind = s.def.kind, color = s.def.color;
      const fading = s.life - s.t < 2 ? 0.4 + 0.6 * Math.abs(Math.sin(s.t * 9)) : 1;
      // particles streaming along the rim
      const rim = a => V(EARTH.x + Math.cos(a) * s.radius, EARTH.y + Math.sin(a) * s.radius);
      if (kind === 'vortex') {
        const c = s.mesh.position, size = Math.min(1, s.t * 2) * (4.5 + Math.sin(s.t * 6) * 0.4) * fading;
        s.mesh.scale.set(size, size, 1);
        for (let i = 0; i < 4; i++) {
          const a = rand(0, 6.28), r = rand(1, 3.5);
          World.spark(c.clone().add(V(Math.cos(a) * r, Math.sin(a) * r)), color, -Math.cos(a) * r - Math.sin(a) * 4, -Math.sin(a) * r + Math.cos(a) * 4, 0, 0.6, 0.35);
        }
      } else {
        const u = s.mesh.material.uniforms;
        u.time.value = time;
        u.fade.value = Math.min(1, s.t * 3) * fading;
        for (let i = 0; i < 3; i++) {
          const a = rand(-0.1, Math.PI + 0.1);
          World.spark(rim(a), color, -Math.sin(a) * 1.5, Math.cos(a) * 1.5, 0, kind === 'slow' ? 1.1 : 0.5, 0.35);
        }
      }
      // the hidden spikes crackle now and then
      if (kind === 'zap' && Math.random() < dt * 9) {
        const a = rand(0.3, Math.PI - 0.3);
        World.bolt(rim(a), rim(a + rand(-0.25, 0.25)).add(V(rand(-0.7, 0.7), rand(-0.3, 0.9))), color);
      }
      if (kind === 'master' && (s.fire -= dt) <= 0) {   // a storm of missiles at everything in sight
        s.fire = 0.12;
        asteroids.filter(a => !a.dead && onScreen(a) && missiles.filter(m => m.target === a).length < 2)
          .slice(0, 4).forEach(a => {
            const rel = a.mesh.position.clone().sub(EARTH);
            homing(rim(clamp(Math.atan2(rel.y, rel.x) + rand(-0.5, 0.5), 0.1, Math.PI - 0.1)), a, color);
          });
      }
      for (const a of asteroids) {
        if (a.dead) continue;
        if (kind === 'vortex') {
          const to = s.mesh.position.clone().sub(a.mesh.position), d = to.length();
          if (!onScreen(a)) continue;
          a.vel.lerp(to.normalize().multiplyScalar(6), Math.min(1, dt * 2.5));
          if (d < 1.2) vaporize(a, color);
          continue;
        }
        if (kind === 'slow') continue;   // handled where the asteroids move
        const rel = a.mesh.position.clone().sub(EARTH), dist = rel.length();
        if (dist > s.radius + a.r + (kind === 'zap' || kind === 'burn' ? 1.5 : 0)) continue;
        const n = rel.divideScalar(dist);
        if (kind === 'teleport') {
          a.dead = true; G.destroyed++; G.score += SIZES[a.kind].score;
          World.burst(a.mesh.position, color, 30, 2.5, 0.7, 0.4);
        } else if (kind === 'reflect') {
          if (a.vel.dot(n) < 0) { a.vel.reflect(n).multiplyScalar(1.6); a.reflected = true; World.burst(a.mesh.position, color, 14, 3, 0.5); }
        } else if (kind === 'zap') {
          if (!onScreen(a)) continue;
          World.bolt(EARTH.clone().addScaledVector(n, s.radius), a.mesh.position, color);
          vaporize(a, color);
        } else if (kind === 'burn') {
          a.hp -= dt * 3;
          World.spark(a.mesh.position, color, rand(-1, 1), rand(0, 2), 0, 0.5, 0.5);
          if (a.hp <= 0) vaporize(a, color);
        } else if (kind === 'master') {
          vaporize(a, color);
        } else { // barrier: rocks stop and crumble against it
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
  // which fragment count calls each of a planet's enemies; 7 means after the core crystal
  const BOSS_AT = { 1: [7], 2: [3, 7], 3: [3, 5, 7] };
  function summon(def) {
    const model = World.boss(def.color, def.size);
    model.group.position.set(0, World.view.top + 4, 0);
    boss = { id: def.style, def, model, hp: def.hp * (G.mode === 'endless' ? 1 + G.bossesDone * 0.3 : 1), t: 0, throwT: 3, soakT: 8, soaking: 0, frozen: 0, tether: World.tether(def.color) };
    boss.max = boss.hp;
    if (def.final) {   // the Black Crystal in his hand
      const stone = World.crystal('#4a0a8a', 0.6);
      stone.position.set(def.size * 1.25, -def.size * 0.5, 0.5);
      model.group.add(stone);
    }
    boss.tether.visible = false;
    Sound.boss();
    toast(`${def.name} has entered the ${guardian().galaxy}!`, def.color, 4);
    ui();
  }
  function removeBoss() {
    World.remove(boss.model.group);
    World.remove(boss.tether);
    boss = null;
    $('boss').hidden = true;
  }
  // only the guardian's own missiles may call this: shields, beam and portal cannot harm the main enemies
  function hurtBoss(n) {
    if (!boss) return;
    if (boss.def.final && !G.lumeo) {   // nothing but the White Crystal can harm him
      if (!(G.time < boss.warned)) { boss.warned = G.time + 6; toast('The Black Crystal shields Prarb. Raise Ertumal!', '#c9a0ff'); }
      return;
    }
    boss.hp -= n;
    if (boss.hp > 0) return;
    const p = boss.model.group.position.clone(), color = boss.def.color, name = boss.def.name.split(',')[0];
    World.burst(p, color, 250, 9, 1.8, 0.8);
    World.burst(p, '#ffffff', 80, 5, 1.2, 1);
    World.quake(1.3); Sound.earth(); Sound.crystal();
    G.score += name === 'Malug' ? 20000 : 5000;
    G.bossesDone++;
    G.bossAt = G.time + 210;
    gainEnergy(300);
    removeBoss();
    toast(`${name} is no more!`, '#ffe14a');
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
      missiles.push({ mesh, type, color, vel: d.multiplyScalar(type === 'seek' ? 11 : 15), pierce: type === 'seek' ? 3 : 0, seen: new Set(), life: 3 });
    };
    add('normal', shipName() === 'Marsas' ? '#ffae40' : pilot().color, 0);
    if (G.frags >= 5 && G.shots % 3 === 0) add('blast', planet().shields[4].color, 0.09);
    if (G.frags >= 6 && G.shots % 4 === 0) add('seek', planet().shields[5].color, -0.09);
    World.burst(onOrbit(G.angle, ORBIT + 0.5), '#ffcc66', 4, 1.5, 0.2, 0.35);
    Sound.shoot();
  }

  function updateMissiles(dt) {
    for (const m of missiles) {
      m.life -= dt;
      const p = m.mesh.position;
      if (m.type === 'ally') {
        p.addScaledVector(m.vel, dt);
        m.mesh.rotation.z = Math.atan2(-m.vel.x, m.vel.y);
        World.spark(p, m.color, 0, 0, 0, 0.2, 0.25);
        if (boss && p.distanceTo(boss.model.group.position) < boss.def.size * 1.3) { hurtBoss(1); m.life = 0; }
        continue;
      }
      if (m.type === 'homing') {
        const t = m.target;
        if (!t.dead) m.vel.lerp(t.mesh.position.clone().sub(p).normalize().multiplyScalar(17), Math.min(1, dt * 8));
        p.addScaledVector(m.vel, dt);
        m.mesh.rotation.z = Math.atan2(-m.vel.x, m.vel.y);
        World.spark(p, m.color, 0, 0, 0, 0.2, 0.25);
        if (!t.dead && p.distanceTo(t.mesh.position) < t.r + 0.35) { vaporize(t, m.color); m.life = 0; }
        continue;
      }
      if (m.type === 'seek') {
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
        if (m.type === 'blast') {
          World.burst(p, m.color, 60, 6, 0.6, 0.6);
          asteroids.slice().forEach(o => { if (!o.dead && o.mesh.position.distanceTo(p) < 2.4 + o.r) damage(o, 3); });
        } else damage(a, m.type === 'seek' ? 3 : 1);
        if (m.pierce-- <= 0) { m.life = 0; break; }
      }
    }
    missiles = missiles.filter(m => (m.life > 0 && m.mesh.position.y < World.view.top + 3 ? true : (World.remove(m.mesh), false)));
  }

  function toggleBeam() {
    if (screen !== 'playing' || !G.lumeo) return;
    G.beamOn = !G.beamOn;
    if (G.beamOn) { Sound.shield(); toast(`Beam of ${planet().core.name} active · ${beamsOn()}/6`, planet().core.color); }
    else { closePortal(); Sound.tick(); }
    saveRun();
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
    for (const a of asteroids) if (!a.dead && touches(a.mesh.position, a.r)) vaporize(a, planet().core.color);
    for (let i = 0; i < 2; i++) World.spark(V(EARTH.x + rand(-0.3, 0.3), rand(EARTH.y, World.view.top)), planet().core.color, 0, rand(3, 8), 0, 0.5, 0.35);
    if (Math.random() < dt * 8) Sound.beam();
  }

  const portalColor = () => (G.world ? planet().core.color : '#7a3cff');
  // the core power opens it: the planet must be saved and its beam lit
  function openPortal() {
    if (screen !== 'playing') return;
    if (portal) { closePortal(); Sound.tick(); return; }
    if (!G.saved || !G.beamOn) {
      Sound.denied();
      toast(!G.lumeo ? `The portal needs the power of ${planet().core.name}, the core crystal` : !G.saved ? `Defeat the enemy of ${planetName()} first` : 'Light the crystal beam first (F)', planet().core.color, 2.2);
      return;
    }
    const mesh = World.glow(portalColor(), 1, 0.95);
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
      World.spark(c.clone().add(V(Math.cos(a) * r, Math.sin(a) * r)), portalColor(), -Math.cos(a) * r - Math.sin(a) * 3, -Math.sin(a) * r + Math.cos(a) * 3, 0, 0.6, 0.35);
    }
    // it only swallows asteroids once the core crystal gives it that power
    for (const a of asteroids) {
      if (a.dead || !G.lumeo) continue;
      const to = c.clone().sub(a.mesh.position), d = to.length();
      a.vel.lerp(to.normalize().multiplyScalar(9), Math.min(1, dt * 3));
      if (d < 1) { a.dead = true; G.destroyed++; G.score += SIZES[a.kind].score; World.burst(c, portalColor(), 20, 3); }
    }
  }

  /* ---------- travelling to other galaxies ---------- */
  const PORTAL_AT = () => V(0, 3, 0);

  function enterPortal() {
    if (screen !== 'playing' || !portal) return;
    screen = 'travel';
    input.fire = false;
    trip = { phase: 'in', t: 0 };
    Sound.shield();
  }

  // leave everything behind at this planet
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

  const worldStatus = i => {
    const p = planetRecord(i), w = WORLDS[i], who = GUARDIANS[w.g];
    if (i === HOME && !p?.visited) return andromedaOpen() ? ['r', 'Open · Prarb awaits'] : ['r', `Sealed · ${beamsOn()}/6 beams active`];
    if (p?.saved) return p.beamOn ? ['g', `Saved · ${w.core.name} beam active`] : ['g', 'Saved · beam is off'];
    if (p?.lumeo) return ['r', `${w.core.name} found · enemy remains`];
    if (p?.visited) return ['r', `${p.frags}/6 fragments of ${w.core.name}`];
    return ['r', (who.fallen ? 'Life vanished · ' : '') + 'Enemy: ' + who.enemy];
  };

  function chooseGalaxy() {
    screen = 'page';
    const cards = WORLDS.map((w, i) => {
      if (i === G.world) return '';
      const who = GUARDIANS[w.g], [cls, text] = worldStatus(i);
      return `<button data-a="w${i}" ${i === HOME && !andromedaOpen() ? 'disabled' : ''} class="btn world" style="--c:${who.color}"><b>${who.galaxy}</b>${who.name}<small>Planet ${who.planet} · Ship ${who.ship}</small>
        <small class="${cls}">${text}</small></button>`;
    }).join('');
    panel(`<h2>Where does the portal lead?</h2><p class="dim">Beams active: ${beamsOn()}/6</p><div class="cards">${cards}</div>
      <div class="row">${btn('stay', 'Stay here')}</div>`, 'wide');
    const map = { stay: () => { close(); screen = 'travel'; trip = { phase: 'out', t: 0 }; } };
    WORLDS.forEach((w, i) => { map['w' + i] = () => startTunnel(i); });
    on(map);
  }

  function startTunnel(index) {
    close();
    screen = 'travel';
    trip = { phase: 'tunnel', t: 0, index };
    cine.hidden = false;
    $('hud').hidden = true;
    drawTunnel(0, index);
    if (index) World.prepare(index - 1);   // paint the planet while the tunnel is up
    Sound.shield(); Sound.boss();
  }

  function arrive(index) {
    G.planets[G.world] = pick(G, PLANET_KEYS);
    const first = !G.planets[index];
    clearBattle();
    G.world = index;
    Object.assign(G, freshPlanet(), G.planets[index] || {});
    G.angle = 0;
    cine.hidden = true;
    $('hud').hidden = false;
    enterWorld();
    saveRun();
    trip = { phase: 'out', t: 0 };
    screen = 'travel';
    if (index === HOME && first) startCinema('awaken');
  }

  function updateTravel(dt) {
    const t = (trip.t += dt);
    if (trip.phase === 'in') {          // the portal swells and takes the view
      const k = Math.min(1, t / 1.2);
      if (portal) portal.mesh.scale.setScalar(7 + k * k * 8);
      for (let i = 0; i < 4; i++) World.spark(PORTAL_AT(), portalColor(), rand(-7, 7), rand(-7, 7), 0, 0.6, 0.45);
      if (t >= 1.3) {
        World.burst(PORTAL_AT(), '#ffffff', 80, 7, 0.8, 0.7);
        chooseGalaxy();
      }
    } else if (trip.phase === 'tunnel') {
      drawTunnel(t, trip.index);
      if (t >= 2.6) arrive(trip.index);
    } else {                            // the portal closes behind
      if (!trip.mesh) {
        closePortal();
        trip.mesh = World.glow(portalColor(), 7, 0.95);
        trip.mesh.position.copy(PORTAL_AT());
        World.scene.add(trip.mesh);
      }
      const size = 7 * Math.max(0.01, 1 - t / 1.2);
      trip.mesh.scale.set(size, size, 1);
      if (t >= 1.2) {
        World.remove(trip.mesh);
        trip = null;
        screen = 'playing';
      }
    }
  }

  function drawTunnel(t, index) {
    const w = (cine.width = window.innerWidth), h = (cine.height = window.innerHeight), g2 = cine.getContext('2d');
    const who = GUARDIANS[WORLDS[index].g];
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
    g2.globalAlpha = 1;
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
    if (n && G) { if (n[2] === '8') openPortal(); else cast(n[2] === '7' ? 'master' : 's' + n[2]); }
    if (screen === 'cinema' && (k === 'Space' || k === 'Escape' || k === 'Enter')) { skipCinema(); return; }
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
    if (screen !== 'playing' || G.pendingCrystal || G.lumeo) return;
    G.tested = true;
    G.forming = 0;
    G.pop = Math.max(G.pop, G.frags < 6 ? CRYSTALS[G.frags].at : CORE_AT);
  });
  let nextBoss = 0;
  $('t-boss').addEventListener('click', e => {
    e.target.blur();
    if (screen !== 'playing' || boss) return;
    G.tested = true;
    summon(planet().enemies[nextBoss++ % planet().enemies.length]);
  });
  // to try the ending: every planet but this one is saved and beaming
  $('t-others').addEventListener('click', e => {
    e.target.blur();
    if (screen !== 'playing') return;
    G.tested = true;
    WORLDS.forEach((w, i) => {
      if (i !== G.world) G.planets[i] = { ...freshPlanet(), frags: 6, lumeo: true, saved: true, beamOn: true, visited: true, pop: 800e6, best: 800e6, bossesDone: w.enemies.length };
      if (i === HOME && i !== G.world) delete G.planets[i];
    });
    saveRun();
    toast('The other planets are saved and beaming. Andromeda is left for you.', '#fff');
  });
  $('t-master').addEventListener('change', e => {
    test.noMaster = e.target.checked;
    if (test.noMaster) {
      G.tested = true;
      shields = shields.filter(x => (x.def.kind !== 'master' ? true : (World.remove(x.mesh), false)));
    }
    e.target.blur();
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
    ship.core.material.color.set(G.stun ? '#ff3030' : G.lumeo ? planet().core.color : shipName() === 'Marsas' ? '#ffe9a0' : pilot().color);
    ship.group.visible = !G.stun || Math.floor(time * 14) % 2 === 0;

    if ((input.fire || k.Space) && G.cool <= 0 && !G.stun) shoot();
    World.laser.visible = G.frags >= 3;
    World.laser.position.copy(onOrbit(G.angle, ORBIT + 0.5));
    World.laser.rotation.z = G.angle;

    // life and population
    if (G.forming) {
      G.forming = Math.max(0, G.forming - dt);
      const tick = Math.ceil(G.forming);
      if (tick < G.lastTick && tick > 0) { G.lastTick = tick; Sound.tick(); }
      if (!G.forming) { G.pop = 1e6; Sound.crystal(); toast('Life has formed!', '#6fd64a'); if (guardian().fallen) showPlanet(); }
    } else {
      // the other planets grow faster than Earth, so each takes about half as long
      const gain = (750e3 + 80e3 * G.frags + (G.frags === 6 ? 700e3 : 0)) * (G.mode === 'endless' ? 0.55 : 1) * (G.world ? 2.4 : 1);
      G.pop = Math.min(G.saved ? Math.max(G.pop, 1.5e9) : Infinity, G.pop + gain * test.speed * dt);
      G.best = Math.max(G.best, G.pop);
      if ((G.tributeT -= dt) <= 0) {
        G.tributeT = 10;
        const t = tribute();
        gainEnergy(Math.round(t.pop + t.lost + t.hit));
      }
      if (!G.pendingCrystal) {
        if (G.frags < 6 && G.pop >= CRYSTALS[G.frags].at) offerCrystal(false);
        else if (G.frags === 6 && !G.lumeo && G.pop >= CORE_AT) offerCrystal(true);
      }
      if (G.lumeo && !test.noMaster && !shields.some(x => x.def.kind === 'master')) raiseMaster();
    }
    World.setLife(Math.min(1, G.pop / 400e6 + (G.pop > 0 ? 0.15 : 0)));

    // the main enemies of this planet
    const roster = planet().enemies;
    if (!boss && !G.forming && !G.pendingCrystal) {
      const at = BOSS_AT[roster.length][G.bossesDone];
      if (G.world === HOME) { if (!G.saved && !G.bossesDone) summon(roster[0]); }
      else if (G.mode === 'endless') { if (G.time > G.bossAt) summon(roster[G.bossesDone % roster.length]); }
      else if (at !== undefined && (at === 7 ? G.lumeo : G.frags >= at)) summon(roster[G.bossesDone]);
    }
    if (!G.saved && G.lumeo && ((G.mode === 'endless' && G.world !== HOME) || G.bossesDone >= roster.length)) {
      G.saved = true;
      G.score += 10000;
      saveRun();
      Sound.crystal();
      if (G.world !== HOME) toast(`${planetName()} is saved! Light its beam (F), then open a portal (8, E)`, planet().core.color, 7);
      else G.winT = 2.5;
    }
    if (G.world === HOME && G.saved && !G.won && (G.winT = (G.winT || 0) - dt) <= 0) { if (prison) { World.remove(prison.group); prison = null; } startCinema('freed'); return; }
    if (boss) updateBoss(dt, time);
    if (screen !== 'playing') return;

    // asteroid waves: calm stretches, then surges
    if ((G.spawnT -= dt) <= 0) {
      spawn();
      const surge = G.time % 60 > 45 ? 0.6 : 1;
      G.spawnT = Math.max(0.38, 1.7 - difficulty() * 0.17) * surge * rand(0.7, 1.3) * (boss ? 1.8 : 1) * (G.forming ? 1.6 : 1);
    }
    const slow = shields.some(x => x.def.kind === 'slow') ? 0.25 : 1;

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
        p.addScaledVector(a.vel, dt * slow);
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
        if (stun) { G.stun = stun; Sound.stun(); World.quake(0.5); toast(`${shipName()} is hit!`, '#ff9a40', 1.2); }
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
    updateRealm(dt, time);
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
      list.push({ id: 'portal', key: 8, color: G.world ? planet().core.color : '#9a6cff', name: 'Portal', cost: 0, cooldown: 0, run: openPortal });
      list.push({ id: 'beam', key: 'F', color: planet().core.color, name: `${planet().core.name} crystal beam`, cost: 0, cooldown: 0, run: toggleBeam });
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
    $('frags').innerHTML = planet().shields.map((c, i) => `<i class="gem${i < G.frags ? ' on' : ''}" style="--c:${c.color}"></i>`).join('');
  }

  function hud() {
    if (!G) return;
    const forming = G.forming > 0, n = unlocked().length;
    set('poplabel', 'Population of ' + planetName());
    set('speedlabel', shipName() + ' speed');
    set('hitslabel', planetName() + ' hits');
    set('streaklabel', planetName() + ' hit streak');
    set('hitpointslabel', planetName() + ' hit points');
    $('enter').hidden = !(portal && screen === 'playing');
    set('pop', G.pop < 1 ? 'ZERO' : fmt(G.pop));
    $('pop').className = G.pop < 1 ? 'r' : 'g';
    const goal = G.frags < 6 ? CRYSTALS[G.frags].at : G.lumeo ? 0 : CORE_AT;
    const prev = G.frags ? CRYSTALS[G.frags - 1].at : 0;
    $('goal').hidden = !goal;
    if (goal) {
      $('goalfill').style.width = clamp(((G.pop - prev) / (goal - prev)) * 100, 0, 100) + '%';
      $('goalfill').style.background = G.frags < 6 ? planet().shields[G.frags].color : planet().core.color;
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
    set('ext', `Beams ${beamsOn()}/6` + (G.mode === 'endless' ? ` · Extinctions ${G.extinctions}/3` : ''));
    for (const s of [...unlocked(), { id: 'portal', cost: 0, cooldown: 0 }, { id: 'beam', cost: 0, cooldown: 0 }]) {
      const el = $('sh-' + s.id);
      if (!el) continue;
      const cd = G.cooldowns[s.id] || 0;
      el.querySelector('i').style.height = (s.cooldown ? (cd / s.cooldown) * 100 : 0) + '%';
      el.classList.toggle('ready', s.id === 'portal' ? G.saved && G.beamOn : test.free || s.id === 'master' || (!cd && G.energy >= s.cost && !forming));
      el.classList.toggle('on', s.id === 'beam' ? G.beamOn : s.id === 'portal' ? !!portal : s.id === 'master' && shields.some(x => x.def.id === 'master'));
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
    const story = loadSave('story'), endless = loadSave('endless'), top = store.get('top') || 0;
    const saved = x => Object.values(x.planets || {}).filter(p => p.saved).length;
    panel(`<p class="over">The Legend Of</p><h1>Black Crystal</h1>
      <p class="quote">“Maelon was deceived and prevented from activating Ertumal on time… and all was lost!”</p>
      <div class="col">
        ${story ? btn('cstory', `Continue story · ${saved(story)}/7 planets saved`, 'primary') : ''}
        ${btn('story', 'New story <small>seven planets, about an hour</small>', story ? '' : 'primary')}
        ${endless ? btn('cendless', `Continue endless · ${saved(endless)}/7 planets saved`) : ''}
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
    if (!save) forgetRun(mode);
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
        <i></i><div>${g.fallen ? '<strong class="r">Imprisoned! Life vanished!</strong>' : ''}
        <b>${g.name}</b><span>${g.fallen ? 'Was protector' : 'Protector'} of planet ${g.planet}</span><span>Ship: ${g.ship}</span><span>${g.galaxy}</span><span class="r">Enemy: ${g.enemy}</span></div></div>`).join('')}
      </div><div class="row">${btn('next', 'Continue', 'primary')}</div>`, 'wide');
    on({ next });
  }
  function codex(next) {
    screen = 'page';
    const i = G ? G.world : 0, w = WORLDS[i], who = GUARDIANS[w.g];
    const list = w.shields.map((x, n) => ({ ...SLOTS[n], ...KINDS[x.kind], ...x, key: n + 1 }));
    panel(`<h2>Shields & crystals of ${who.planet}</h2><div class="cards">
      ${list.map((s, n) => `<article style="--c:${s.color}"><i class="gem on" style="--c:${s.color}"></i>
        <b>${s.name}</b><span class="r">${w.core.name} fragment ${n + 1} · ${fmt(CRYSTALS[n].at)} population</span>
        <span><u>Effect</u> ${s.effect}</span><span><u>Appearance</u> ${s.look}</span><span><u>Cost</u> ${s.cost} shield points</span>
        <span><u>Duration</u> ${s.instant ? 'instant' : s.duration + ' s'} · <u>Cooldown</u> ${s.cooldown} s</span><span><u>Key</u> ${s.key}</span>
        ${CRYSTALS[n].powers.map(p => `<span>– ${p}</span>`).join('')}</article>`).join('')}
      <article style="--c:${w.core.color}"><i class="dot"></i><b>${w.master}</b><span class="r">${w.core.name}, the core crystal · ${fmt(CORE_AT)} population</span>
        <span>The timeless master shield: always on. Fires storms of missiles at every asteroid and destroys all that touches it.</span><span>– ${w.core.name} crystal beam (F or right click, on / off)</span><span><u>Key</u> 7</span></article>
      </div><p class="dim">Core crystals: ${WORLDS.map(x => `${x.core.name} (${GUARDIANS[x.g].planet})`).join(' · ')}</p>
      <div class="row">${btn('next', 'Back', 'primary')}</div>`, 'wide');
    on({ next });
  }
  function help(next) {
    screen = 'page';
    panel(`<h2>Controls</h2><div class="text"><dl>
      <dt>Move your ship</dt><dd>Mouse, or ← → / A D</dd><dt>Fire</dt><dd>Hold left mouse or Space</dd>
      <dt>Shields</dt><dd>Keys 1–7, or click them</dd><dt>Crystal beam</dt><dd>F or right click, on / off (needs the core crystal)</dd>
      <dt>Portal</dt><dd>Key 8, on / off, once the planet is saved and its beam is lit</dd><dt>Enter the portal</dt><dd>E, while a portal is open</dd><dt>Test tools</dt><dd>T</dd><dt>Pause · Sound</dt><dd>P or Esc · M</dd></dl>
      <p>Save six planets and light their beams to break the seal on Andromeda, where Prarb holds Maelon. Each planet keeps its progress while you are away.</p><p>Only your ship’s missiles can destroy the main enemies. Shields, the beam and the portal cannot harm them.</p><p>Small asteroids cannot hurt your ship. Bigger ones stun it. A planet can survive only four hits, ever: the fifth destroys it and your ship, and the game is over.</p></div>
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

  const stats = () => {
    const top = Math.max(store.get('top') || 0, G.tested ? 0 : G.score);
    store.set('top', top);
    return `<dl><dt>Score</dt><dd>${fmt(G.score)}</dd><dt>Asteroids destroyed</dt><dd>${G.destroyed}</dd>
      <dt>Planets saved</dt><dd>${WORLDS.filter((w, i) => planetRecord(i)?.saved).length}/7</dd><dt>Time</dt><dd>${Math.floor(G.time / 60)} min ${Math.floor(G.time % 60)} s</dd><dt>Best score</dt><dd>${fmt(top)}</dd></dl>`;
  };
  function gameLost() {
    screen = 'end';
    input.fire = false;
    $('hud').hidden = true;
    const mode = G.mode;
    forgetRun(mode);
    panel(`<h2 class="r">The watch has ended</h2><div class="text"><p>Three times life was lost. Somewhere in the dark, Malug is laughing.</p>${stats()}</div>
      <div class="row">${btn('menu', 'Main menu', 'primary')}</div>`);
    on({ menu: title });
  }
  function victory() {
    screen = 'end';
    input.fire = false;
    $('hud').hidden = true;
    panel(`<h2 class="y">The Greatest Guardian</h2>
      <div class="text"><p>Ertumal rose in time. The mighty White Crystal broke the Black Crystal, Prarb is gone, and Maelon, the greatest guardian the universe has ever seen, is free. The guardians stand together again.</p>${stats()}</div>
      <div class="row">${btn('go', 'Explore freely', 'primary')}${btn('menu', 'Main menu')}</div>`);
    on({ menu: title, go: () => { $('hud').hidden = false; resume(); } });
  }

  const cine = $('cinema');
  let cineT = 0, cineKind = 'core';
  function startCinema(kind) {
    screen = 'cinema';
    cineKind = kind;
    cineT = 0;
    cine.hidden = false;
    $('hud').hidden = true;
    $('toast').classList.remove('show');
    input.fire = false;
    Sound.boss(); Sound.crystal();
    ui();
  }
  function endCinema() {
    cine.hidden = true;
    if (cineKind === 'freed') { G.won = true; saveRun(); victory(); return; }
    $('hud').hidden = false;
    if (cineKind === 'awaken') { screen = 'travel'; toast('Maelon is imprisoned here. Raise Ertumal to break the Black Crystal!', '#c9a0ff', 5); return; }
    screen = 'playing';
    if (cineKind === 'white') { toast('The White Crystal is risen. Now Prarb can be defeated!', '#ffffff', 6); return; }
    toast(`F: ${planet().core.name} crystal beam · ${planet().master} is awake`, planet().core.color, 6);
  }
  const skipCinema = () => { if (screen === 'cinema' && cineT > 1.5) endCinema(); };
  cine.addEventListener('pointerdown', skipCinema);

  function drawCinema(dt) {
    cineT += dt;
    const w = (cine.width = window.innerWidth), h = (cine.height = window.innerHeight), g = cine.getContext('2d');
    g.fillStyle = '#02010a'; g.fillRect(0, 0, w, h);
    g.textAlign = 'center';
    const scene = cineKind === 'core' ? coreScene : finaleScene;
    // 'white' and 'freed' pick the story up where the awakening left it
    scene(g, w / 2, h / 2, Math.min(w, h) * 0.36, cineT + ({ white: 9, freed: 14 }[cineKind] || 0));
    g.globalAlpha = 1; g.shadowBlur = 0; g.globalCompositeOperation = 'source-over';
    if (screen === 'cinema' && cineT > 1.5) {
      g.fillStyle = '#ffffff70'; g.font = '10px Michroma, sans-serif';
      g.fillText('CLICK OR SPACE TO SKIP', w / 2, h - 16);
    }
    if (cineT > { core: 9, awaken: 12, white: 11, freed: 9 }[cineKind]) endCinema();
  }

  function glowAt(g, x, y, r, color, alpha = 1) {
    if (r <= 0 || alpha <= 0) return;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.18, color); grad.addColorStop(1, color + '00');
    g.globalAlpha = Math.min(1, alpha); g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
    g.globalAlpha = 1;
  }
  // a cut gem: flat facets around a bright heart
  function gem(g, x, y, size, color, spin, dark) {
    if (size <= 0) return;
    const wide = size * (0.34 + 0.1 * Math.abs(Math.cos(spin)));
    const top = [x, y - size], bottom = [x, y + size], left = [x - wide, y - size * 0.18], right = [x + wide, y - size * 0.18];
    const mid = [x + Math.sin(spin) * wide * 0.8, y - size * 0.02];
    g.shadowColor = dark ? '#8a2cff' : color; g.shadowBlur = size * 0.5;
    [[top, left, mid, 0.95], [top, mid, right, 0.6], [left, bottom, mid, 0.55], [mid, bottom, right, 0.3]].forEach(([a, b, c, light]) => {
      g.fillStyle = color;
      g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(...c); g.closePath(); g.fill();
      g.shadowBlur = 0;
      g.fillStyle = dark ? `rgba(150,70,255,${light * 0.4})` : `rgba(255,255,255,${light * 0.6})`;
      g.fill();
    });
    g.strokeStyle = dark ? '#a860ff' : '#ffffffcc'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(...top); g.lineTo(...left); g.lineTo(...bottom); g.lineTo(...right); g.closePath();
    g.moveTo(...top); g.lineTo(...mid); g.lineTo(...bottom); g.stroke();
  }
  function caption(g, text, x, y, size, color, alpha) {
    if (alpha <= 0) return;
    g.globalAlpha = Math.min(1, alpha);
    g.font = `${Math.max(11, size)}px Michroma, sans-serif`;
    g.shadowColor = color; g.shadowBlur = 18; g.fillStyle = color;
    g.fillText(text.toUpperCase(), x, y);
    g.globalAlpha = 1; g.shadowBlur = 0;
  }
  function raysAt(g, x, y, r, color, turn, count, alpha) {
    g.globalAlpha = Math.max(0, Math.min(1, alpha)); g.fillStyle = color;
    for (let i = 0; i < count; i++) {
      const a = turn + (i * Math.PI * 2) / count, wide = 0.035 + 0.03 * Math.sin(i * 7.3);
      g.beginPath(); g.moveTo(x, y);
      g.lineTo(x + Math.cos(a - wide) * r, y + Math.sin(a - wide) * r);
      g.lineTo(x + Math.cos(a + wide) * r, y + Math.sin(a + wide) * r);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  // one planet's core crystal, alone, waking up
  function coreScene(g, cx, cy, s, t) {
    const color = planet().core.color, born = clamp((t - 2.2) / 0.8, 0, 1);
    g.globalCompositeOperation = 'lighter';
    // light and dust drawn in from all around
    for (let i = 0; i < 140; i++) {
      const k = 1 - ((t * (0.25 + (i % 7) * 0.05) + i * 0.137) % 1), a = i * 2.399 + t * 0.4;
      const x = cx + Math.cos(a) * k * s * 2.4, y = cy + Math.sin(a) * k * s * 2.4;
      g.globalAlpha = (1 - k) * 0.9; g.fillStyle = i % 4 ? color : '#ffffff';
      g.fillRect(x, y, 2 + (i % 3), 2 + (i % 3));
    }
    raysAt(g, cx, cy, s * 3, color, t * 0.25, 18, born * 0.14);
    glowAt(g, cx, cy, s * (0.4 + born * 1.1) * (1 + Math.sin(t * 5) * 0.05), color, 0.3 + born * 0.4);
    for (let i = 0; i < 3; i++) {   // shockwaves at the moment of waking
      const k = (t - 2.4 - i * 0.45) / 1.6;
      if (k > 0 && k < 1) { g.globalAlpha = 1 - k; g.strokeStyle = color; g.lineWidth = 5 * (1 - k) + 1; g.beginPath(); g.arc(cx, cy, s * 2.2 * k, 0, Math.PI * 2); g.stroke(); }
    }
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = clamp(t / 1.5, 0, 1);
    const rise = 1 - Math.pow(1 - clamp(t / 2.4, 0, 1), 3);
    gem(g, cx, cy + (1 - rise) * s * 1.3 + Math.sin(t * 2) * 5, s * (0.3 + 0.45 * rise), color, t * 1.6);
    g.globalAlpha = 1;
    caption(g, planet().core.name, cx, cy - s * 1.05, s * 0.19, color, t - 3);
    caption(g, `Core crystal of ${planetName()}`, cx, cy + s * 1.02, s * 0.075, '#ffffff', t - 3.8);
    caption(g, `${planet().master}, the timeless master shield, awakens`, cx, cy + s * 1.18, s * 0.065, color, t - 5);
    if (t > 2.2 && t < 3) { g.globalAlpha = 1 - (t - 2.2) / 0.8; g.fillStyle = '#fff'; g.fillRect(0, 0, cine.width, cine.height); }
  }

  // six beams make a black deceiver; later Ertumal turns it into the White Crystal
  function finaleScene(g, cx, cy, s, t) {
    const last = HOME, waking = cineKind === 'awaken', freed = cineKind === 'freed';
    const others = WORLDS.map((w, i) => i).filter(i => i !== last);
    const order = [last, ...others];
    const at = i => { const a = -Math.PI / 2 + (order.indexOf(i) * Math.PI * 2) / 7; return [cx + Math.cos(a) * s * 1.35, cy + Math.sin(a) * s * 1.08]; };
    const born = clamp((t - 12) / 1.2, 0, 1);
    // planets and their beams
    WORLDS.forEach((w, i) => {
      const [x, y] = at(i), color = w.core.color, show = clamp(t - order.indexOf(i) * 0.25, 0, 1) * (1 - born);
      if (!show) return;
      const reach = i === last ? (waking ? 0 : clamp((t - 9.5) / 1.6, 0, 1)) : clamp((t - 2.5) / 2.5, 0, 1);
      g.globalCompositeOperation = 'lighter';
      if (reach) {
        const ex = x + (cx - x) * reach, ey = y + (cy - y) * reach;
        for (const [width, alpha, c] of [[22, 0.18, color], [9, 0.5, color], [3, 1, '#ffffff']]) {
          g.globalAlpha = alpha * show; g.strokeStyle = c; g.lineCap = 'round';
          g.lineWidth = width * (1 + 0.2 * Math.sin(t * 25 + i)) * (i === last ? 1.6 : 1);
          g.beginPath(); g.moveTo(x, y); g.lineTo(ex, ey); g.stroke();
        }
      }
      glowAt(g, x, y, s * 0.24, color, show * 0.9);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = show;
      gem(g, x, y, s * 0.11, color, t * 2 + i);
      g.globalAlpha = 1;
      caption(g, GUARDIANS[w.g].planet, x, y + s * 0.22, s * 0.055, color, show);
    });
    // the dark spark and the deceiver
    const dark = clamp((t - 5) / 1.5, 0, 1) * (waking ? 1 : 1 - clamp((t - 11) / 1, 0, 1));
    if (dark) {
      glowAt(g, cx, cy, s * 0.75 * dark, '#6a18c0', 0.9);
      g.strokeStyle = '#c070ff'; g.lineWidth = 2; g.globalAlpha = dark;
      for (let i = 0; i < 7; i++) {
        let x = cx, y = cy; const a = i * 0.9 + Math.floor(t * 12) * 1.7;
        g.beginPath(); g.moveTo(x, y);
        for (let k = 1; k <= 5; k++) { x = cx + Math.cos(a + Math.sin(k * 9 + t * 30) * 0.4) * s * 0.12 * k; y = cy + Math.sin(a + Math.cos(k * 7 + t * 27) * 0.4) * s * 0.12 * k; g.lineTo(x, y); }
        g.stroke();
      }
      g.globalAlpha = 1;
      gem(g, cx, cy, s * 0.45 * clamp((t - 6.2) / 1.5, 0, 1) * dark, '#08020f', t, true);
      if (waking) {
        caption(g, 'Prarb awakens with the Black Crystal', cx, cy + s * 1.5, s * 0.075, '#b060ff', t - 7);
        caption(g, 'Maelon is his prisoner', cx, cy - s * 0.68, s * 0.075, '#ffffff', t - 8.5);
      }
    }
    if (!waking) caption(g, 'Ertumal!', cx, cy + s * 1.5, s * 0.1, '#ffffff', Math.min(t - 9.5, 12 - t) * 2);
    if (born) {
      g.globalCompositeOperation = 'lighter';
      raysAt(g, cx, cy, s * 4, '#bfd8ff', t * 0.18, 24, born * 0.16);
      WORLDS.forEach((w, i) => raysAt(g, cx, cy, s * 2.4, w.core.color, -t * 0.3 + i * 0.9, 2, born * 0.2));
      glowAt(g, cx, cy, s * 1.5 * born * (1 + Math.sin(t * 4) * 0.04), '#cfe4ff', 0.85);
      WORLDS.forEach((w, i) => {   // the seven colours orbit what they made
        const a = t * 0.7 + (i * Math.PI * 2) / 7;
        glowAt(g, cx + Math.cos(a) * s * 0.95, cy + Math.sin(a) * s * 0.45, s * 0.13, w.core.color, born);
      });
      g.globalCompositeOperation = 'source-over';
      gem(g, cx, cy + Math.sin(t * 1.6) * 6, s * 0.72 * born, '#e8f2ff', t * 1.2);
      caption(g, freed ? 'Maelon is free' : 'The mighty White Crystal', cx, cy - s * 1.15, s * 0.13, '#ffffff', t - 14);
      caption(g, freed ? 'The guardians stand together again' : 'Now Prarb can be defeated', cx, cy + s * 1.2, s * 0.08, '#cfe4ff', t - 15.5);
    }
    const bang = t > 12 ? 1 - (t - 12) / 1.4 : 0;
    if (bang > 0) { g.globalAlpha = bang; g.fillStyle = '#fff'; g.fillRect(0, 0, cine.width, cine.height); }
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
