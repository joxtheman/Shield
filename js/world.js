/* The 3D scene: sky, Earth, asteroids, ship, crystals, shields, bosses and particles. */
'use strict';
const World = (() => {
  const EARTH = new THREE.Vector3(0, -8.9, 0);
  const R = 5;          // planet radius
  const ORBIT = 6.2;    // Marsas orbit radius

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  document.getElementById('stage').appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 400);
  const view = { w: 32, h: 18, top: 9, camY: 0, dist: 24.7 };

  const sun = new THREE.Vector3(0.75, 0.35, 0.55).normalize();
  const light = new THREE.DirectionalLight(0xfff2e0, 1.5);
  light.position.copy(sun);
  const ambient = new THREE.AmbientLight(0x334466, 0.55);
  scene.add(light, ambient);

  /* ---------- noise ---------- */
  function hash(x, y, z) {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function noise(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    let u = x - xi, v = y - yi, w = z - zi;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
    const l = (a, b, t) => a + (b - a) * t;
    return l(l(l(hash(xi, yi, zi), hash(xi + 1, yi, zi), u), l(hash(xi, yi + 1, zi), hash(xi + 1, yi + 1, zi), u), v),
      l(l(hash(xi, yi, zi + 1), hash(xi + 1, yi, zi + 1), u), l(hash(xi, yi + 1, zi + 1), hash(xi + 1, yi + 1, zi + 1), u), v), w);
  }
  function fbm(x, y, z, o) {
    let s = 0, a = 0.5, f = 1;
    for (let i = 0; i < o; i++) { s += a * noise(x * f, y * f, z * f); a *= 0.5; f *= 2.03; }
    return s;
  }

  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  const texture = c => { const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; };

  /* ---------- sky with a Milky Way band ---------- */
  (function sky() {
    const c = canvas(2048, 1152), g = c.getContext('2d');
    g.fillStyle = '#02030a'; g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 900; i++) {
      const t = Math.random(), x = t * c.width, spread = (Math.random() - 0.5) * (Math.random() * 320);
      const y = c.height * (0.2 + 0.28 * t) + spread;
      const rad = 20 + Math.random() * 90, warm = Math.max(0, 1 - Math.abs(t - 0.12) * 4);
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, `rgba(${60 + warm * 90},${75 + warm * 30},${120 - warm * 60},0.035)`);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    for (let i = 0; i < 4200; i++) {
      const band = i < 2400, x = Math.random() * c.width;
      const y = band ? c.height * (0.2 + 0.28 * x / c.width) + (Math.random() - 0.5) * Math.random() * 500 : Math.random() * c.height;
      const s = Math.random() < 0.985 ? Math.random() * 1.3 + 0.3 : 2.6;
      g.fillStyle = `rgba(${200 + Math.random() * 55},${210 + Math.random() * 45},255,${0.25 + Math.random() * 0.7})`;
      g.fillRect(x, y, s, s);
    }
    scene.background = texture(c);
  })();
  const homeSky = scene.background;

  /* ---------- Earth ---------- */
  const earth = new THREE.Group();
  earth.position.copy(EARTH);
  scene.add(earth);
  const W = 1024, H = 512;
  const day = canvas(W, H), night = canvas(W, H), clouds = canvas(W, H);
  (function paint() {
    const dg = day.getContext('2d'), ng = night.getContext('2d'), cg = clouds.getContext('2d');
    const d = dg.createImageData(W, H), n = ng.createImageData(W, H), cl = cg.createImageData(W, H);
    for (let j = 0; j < H; j++) {
      const lat = (j / H - 0.5) * Math.PI, cy = Math.sin(lat), cr = Math.cos(lat);
      for (let i = 0; i < W; i++) {
        const lon = (i / W) * Math.PI * 2, x = Math.cos(lon) * cr, z = Math.sin(lon) * cr;
        const e = fbm(x * 2.1 + 5, cy * 2.1 + 5, z * 2.1 + 5, 6);
        const dry = fbm(x * 4 + 20, cy * 4 + 20, z * 4 + 20, 3);
        const ice = Math.abs(cy) + (dry - 0.5) * 0.25 > 0.88;
        const land = e > 0.505;
        let col;
        if (ice) col = [225, 235, 245];
        else if (!land) { const s = Math.max(0, 1 - (0.505 - e) * 9); col = [8 + 14 * s, 38 + 70 * s, 90 + 80 * s]; }
        else {
          const hi = Math.min(1, (e - 0.505) * 7);
          col = dry > 0.52 ? [150 - 40 * hi, 126 - 40 * hi, 72 - 20 * hi] : [52 + 70 * hi, 104 - 10 * hi, 46 + 25 * hi];
        }
        const k = (j * W + i) * 4;
        d.data.set([col[0], col[1], col[2], 255], k);
        const city = land && !ice && fbm(x * 9, cy * 9, z * 9, 3) > 0.53 && hash(i, j, 7) > 0.6;
        const coast = land ? Math.max(0.35, 1 - (e - 0.505) * 14) : 0;
        n.data.set(city ? [255 * coast, 190 * coast, 100 * coast, 255] : [0, 0, 0, 255], k);
        const cv = fbm(x * 3 + 40, cy * 6 + 40, z * 3 + 40, 5);
        cl.data.set([255, 255, 255, Math.max(0, Math.min(1, (cv - 0.5) * 4.5)) * 225], k);
      }
    }
    dg.putImageData(d, 0, 0); ng.putImageData(n, 0, 0); cg.putImageData(cl, 0, 0);
  })();

  const earthMat = new THREE.ShaderMaterial({
    uniforms: { glowAll: { value: 0 }, tint: { value: new THREE.Color(1, 1, 1) }, alien: { value: 0 }, day: { value: texture(day) }, night: { value: texture(night) }, sun: { value: sun }, life: { value: 0 }, flash: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; void main(){ vUv=uv; vN=normalize(mat3(modelMatrix)*normal);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform sampler2D day, night; uniform vec3 sun; uniform float life, flash, alien, glowAll; uniform vec3 tint; varying vec2 vUv; varying vec3 vN;
      void main(){ float l=dot(normalize(vN),sun); float d=smoothstep(-0.15,0.35,l);
        vec3 base=texture2D(day,vUv).rgb;
        base=mix(base, vec3(dot(base,vec3(0.3,0.55,0.15))*1.5)*tint, alien);
        vec3 c=base*(0.07+1.15*max(l,0.0));
        c+=texture2D(night,vUv).rgb*((1.0-d)*life*1.4*(1.0-glowAll)+glowAll*1.1);
        c+=vec3(1.0,0.25,0.05)*flash*0.6;
        gl_FragColor=vec4(c,1.0); }`,
  });
  const globe = new THREE.Mesh(new THREE.SphereGeometry(R, 96, 64), earthMat);
  const cloudMesh = new THREE.Mesh(new THREE.SphereGeometry(R * 1.012, 96, 64),
    new THREE.MeshLambertMaterial({ map: texture(clouds), transparent: true, depthWrite: false }));
  earth.add(globe, cloudMesh);
  earth.rotation.z = -0.25;

  function fresnel(color, radius, power, strength, side) {
    return new THREE.Mesh(new THREE.SphereGeometry(radius, 64, 48), new THREE.ShaderMaterial({
      uniforms: { color: { value: new THREE.Color(color) }, time: { value: 0 }, fade: { value: 1 }, power: { value: power }, strength: { value: strength }, wave: { value: side === THREE.FrontSide ? 1 : 0 } },
      vertexShader: `varying vec3 vN, vV, vP; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vP=position; vN=normalize(mat3(modelMatrix)*normal);
        vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform vec3 color; uniform float time, fade, power, strength, wave; varying vec3 vN, vV, vP;
        void main(){ float f=pow(1.0-abs(dot(vN,vV)),power);
          float s=1.0+wave*0.45*sin(vP.x*2.3+time*3.0)*sin(vP.y*2.7-time*2.2)*sin(vP.z*3.1+time*2.6);
          gl_FragColor=vec4(color,f*strength*fade*s); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side,
    }));
  }
  const atmosphere = fresnel(0x3a7bff, R * 1.035, 2.6, 0.9, THREE.FrontSide);
  earth.add(atmosphere);

  /* ---------- the other guardians' planets and skies ---------- */
  const earthLook = { day: earthMat.uniforms.day.value, night: earthMat.uniforms.night.value, clouds: cloudMesh.material.map };
  const cache = [];
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

  function paintPlanet(L) {
    const w = 768, h = 384, dayC = canvas(w, h), nightC = canvas(w, h), cloudC = canvas(w, h);
    const d = dayC.getContext('2d').createImageData(w, h), n = nightC.getContext('2d').createImageData(w, h), cl = cloudC.getContext('2d').createImageData(w, h);
    for (let j = 0; j < h; j++) {
      const lat = (j / h - 0.5) * Math.PI, cy = Math.sin(lat), cr = Math.cos(lat);
      for (let i = 0; i < w; i++) {
        const lon = (i / w) * Math.PI * 2, x = Math.cos(lon) * cr, z = Math.sin(lon) * cr, k = (j * w + i) * 4, s = L.seed;
        let e = fbm(x * L.scale + s, cy * L.scale + s, z * L.scale + s, 6);
        const dry = fbm(x * 4 + s * 2, cy * 4, z * 4, 3);
        if (L.bands) e += Math.sin(cy * 22 + dry * 9) * L.bands * 0.3;
        const land = e > L.sea;
        let col, glowing = [0, 0, 0];
        if (land) {
          const hi = Math.min(1, (e - L.sea) * 5.5);
          col = hi < 0.5 ? mix(L.land[0], L.land[1], hi * 2) : mix(L.land[1], L.land[2], hi * 2 - 1);
          col = col.map(v => v * (0.8 + dry * 0.45));
        } else col = L.seaColor.map(v => v * (0.55 + Math.max(0, 1 - (L.sea - e) * 8) * 0.6));
        const vein = 1 - Math.abs(noise(x * 7 + s, cy * 7, z * 7) + noise(x * 15, cy * 15 + s, z * 15) * 0.4 - 0.7) * 2;
        if (L.cracks && land && vein > 1 - L.cracks.width * 2) { col = L.cracks.color; if (!L.cracks.cold) glowing = L.cracks.color; }
        if (L.rivers && land && vein > 0.95) col = L.rivers;
        if (L.cap && Math.abs(cy) + (dry - 0.5) * 0.25 > L.cap) col = L.capColor;
        if (L.city && land && fbm(x * 9 + s, cy * 9, z * 9, 3) > 0.54 && hash(i, j, s) > 0.6) glowing = L.city.map(v => v * 0.8);
        if (L.cracks && !L.cracks.cold && !land) glowing = col;
        d.data.set([col[0], col[1], col[2], 255], k);
        n.data.set([glowing[0], glowing[1], glowing[2], 255], k);
        const cv = fbm(x * 3 + s, cy * 3 * L.clouds.stretch, z * 3 + s, 5);
        cl.data.set([255, 255, 255, Math.max(0, Math.min(1, (cv - 0.52) * 4.5)) * 230 * L.clouds.amount], k);
      }
    }
    dayC.getContext('2d').putImageData(d, 0, 0); nightC.getContext('2d').putImageData(n, 0, 0); cloudC.getContext('2d').putImageData(cl, 0, 0);
    return { day: texture(dayC), night: texture(nightC), clouds: texture(cloudC) };
  }

  function paintSky(S) {
    const c = canvas(2048, 1152), g = c.getContext('2d');
    g.fillStyle = S.base; g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'lighter';
    const blob = (x, y, r, col, a) => {
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    };
    const scatter = v => (Math.random() - 0.5) * v;
    // a point on a tilted spiral disc
    const disc = (cx, cy, ang, rad, flat, tilt) => {
      const x = Math.cos(ang) * rad, y = Math.sin(ang) * rad * flat;
      return [cx + x * Math.cos(tilt) - y * Math.sin(tilt), cy + x * Math.sin(tilt) + y * Math.cos(tilt)];
    };
    const spiral = (cx, cy, size, flat, tilt, arms, loose) => {
      blob(cx, cy, size * 0.45, [255, 240, 220], 0.28);
      for (let i = 0; i < 700; i++) {
        const t = Math.random(), ang = (i % arms) * (Math.PI * 2 / arms) + t * 4.5 + scatter(loose);
        const [x, y] = disc(cx, cy, ang, t * size + scatter(size * 0.12), flat, tilt);
        blob(x, y, 12 + Math.random() * 40, t < 0.4 ? S.b : S.a, 0.07);
        g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillRect(x + scatter(30), y + scatter(20), 1.5, 1.5);
      }
    };
    if (S.shape === 'spiral') spiral(1320, 330, 520, 0.42, -0.4, 2, 0.5);
    if (S.shape === 'loose') spiral(700, 340, 430, 0.75, 0.3, 3, 1.4);
    if (S.shape === 'tail') {
      spiral(620, 330, 250, 0.6, 0.5, 2, 0.6);
      for (let i = 0; i < 500; i++) {
        const t = Math.random();
        blob(760 + t * 1150 + scatter(40), 380 + Math.sin(t * 2.4) * 220 + scatter(70 * (1 - t)), 10 + (1 - t) * 40, t < 0.5 ? S.a : S.b, 0.07 * (1 - t * 0.6));
      }
    }
    if (S.shape === 'sombrero') {
      for (let i = 0; i < 800; i++) { const t = scatter(2); blob(1024 + t * 850, 360 + scatter(120 * (1 - Math.abs(t))) , 20 + Math.random() * 60, S.a, 0.05); }
      for (let i = 0; i < 90; i++) blob(1024 + scatter(300), 340 + scatter(150), 70 + Math.random() * 120, S.b, 0.035);
      g.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 700; i++) { const t = scatter(2); blob(1024 + t * 800, 385 + scatter(16) + t * t * -30, 10 + Math.random() * 20, [5, 2, 10], 0.45); }
      g.globalCompositeOperation = 'lighter';
    }
    if (S.shape === 'clouds') {
      for (let n = 0; n < 9; n++) {
        const cx = Math.random() * 2048, cy = Math.random() * 800, col = n % 2 ? S.a : S.b;
        for (let i = 0; i < 90; i++) blob(cx + scatter(380), cy + scatter(260), 30 + Math.random() * 110, col, 0.033);
      }
    }
    if (S.shape === 'aurora') {
      for (let n = 0; n < 5; n++) {
        const y0 = 130 + n * 120, col = n % 2 ? S.a : S.b;
        for (let x = 0; x < 2048; x += 14) {
          const y = y0 + Math.sin(x / 210 + n * 2) * 90 + Math.sin(x / 67 + n) * 25;
          const gr = g.createLinearGradient(0, y - 150, 0, y + 20);
          gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.85, `rgba(${col[0]},${col[1]},${col[2]},${0.07 + Math.random() * 0.07})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = gr; g.fillRect(x, y - 150, 15, 170);
        }
      }
    }
    for (let i = 0; i < 2600; i++) {
      const s = Math.random() < 0.98 ? Math.random() * 1.4 + 0.3 : 3;
      g.fillStyle = `rgba(${S.star[0]},${S.star[1]},${S.star[2]},${0.25 + Math.random() * 0.7})`;
      g.fillRect(Math.random() * 2048, Math.random() * 1152, s, s);
    }
    return texture(c);
  }

  let extras = [];   // rings and moons of the current planet
  function prepare(index) {
    if (!cache[index]) cache[index] = { ...paintPlanet(LOOKS[index]), sky: paintSky(LOOKS[index].sky) };
    return cache[index];
  }

  // index = which rescue planet (null for Earth); dead = a planet without life
  function setPlanet(index, dead) {
    extras.forEach(o => o.parent.remove(o));
    extras = [];
    const L = index === null ? null : LOOKS[index], p = L ? prepare(index) : earthLook, u = earthMat.uniforms;
    u.day.value = p.day; u.night.value = p.night;
    u.alien.value = dead ? 0.95 : 0;
    u.tint.value.set(dead ? '#6a6a70' : '#ffffff');
    u.glowAll.value = L && L.cracks && !L.cracks.cold && !dead ? 1 : 0;
    cloudMesh.material.map = p.clouds;
    cloudMesh.material.color.set(L ? L.clouds.color : '#ffffff');
    cloudMesh.visible = !dead;
    atmosphere.material.uniforms.color.value.set(dead ? '#55555f' : L ? L.atmo : '#3a7bff');
    scene.background = L ? p.sky : homeSky;
    light.color.set(L ? L.light : '#fff2e0');
    ambient.color.set(L ? L.ambient : '#334466');
    globe.rotation.y = L ? index * 1.7 : 0;
    if (!L) return;
    if (L.ring) {
      const ring = new THREE.Group();
      for (let i = 0; i < 7; i++) {
        const a = R * (L.ring.inner + (L.ring.outer - L.ring.inner) * i / 7), b = a + R * (L.ring.outer - L.ring.inner) / 9;
        ring.add(new THREE.Mesh(new THREE.RingGeometry(a, b, 128), new THREE.MeshBasicMaterial({ color: dead ? '#55555a' : L.ring.color, transparent: true, opacity: 0.22 + (i % 3) * 0.17, side: THREE.DoubleSide, depthWrite: false })));
      }
      ring.rotation.set(-1.36, 0.12, 0);
      earth.add(ring);
      extras.push(ring);
    }
    for (const m of L.moons || []) {
      const moon = new THREE.Mesh(new THREE.SphereGeometry(m.r, 32, 24), new THREE.MeshStandardMaterial({ color: dead ? '#55555a' : m.color, roughness: 1 }));
      moon.position.set(m.x, m.y, -4);
      scene.add(moon);
      extras.push(moon);
    }
  }

  /* ---------- the end of a world ---------- */
  let debris = [], shipParts = null;
  function shatter() {
    earth.visible = false;
    extras.forEach(o => (o.visible = false));
    const hot = new THREE.MeshStandardMaterial({ color: 0x8a5a44, emissive: 0xff5a10, emissiveIntensity: 0.55, flatShading: true });
    const fling = (obj, speed, life) => {
      const dir = obj.position.clone().sub(EARTH).normalize();
      debris.push({ obj, life, v: dir.multiplyScalar(speed), spin: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(6) });
      scene.add(obj);
    };
    for (let i = 0; i < 150; i++) {
      const m = new THREE.Mesh(rockGeos[i % rockGeos.length], hot);
      const a = Math.random() * Math.PI * 2, b = Math.acos(Math.random() * 2 - 1), r = R * (0.2 + Math.random() * 0.8);
      m.position.set(EARTH.x + Math.sin(b) * Math.cos(a) * r, EARTH.y + Math.sin(b) * Math.sin(a) * r, Math.cos(b) * r);
      m.scale.setScalar(i < 14 ? 0.8 + Math.random() : 0.12 + Math.random() * 0.4);
      fling(m, 2 + Math.random() * 7, 20);
    }
    // Marsas breaks apart
    if (shipParts) {
      shipParts.group.updateMatrixWorld(true);
      shipParts.body.children.forEach(part => {
        if (!part.isMesh) return;
        const piece = part.clone();
        part.matrixWorld.decompose(piece.position, piece.quaternion, piece.scale);
        fling(piece, 2 + Math.random() * 5, 20);
      });
      shipParts.group.visible = false;
    }
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 96), new THREE.MeshBasicMaterial({ color: ['#ffffff', '#ffb040', '#ff3a20'][i], transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      ring.position.copy(EARTH);
      ring.scale.setScalar(R);
      scene.add(ring);
      debris.push({ obj: ring, ring: 14 - i * 3.5, life: 4 });
    }
    const core = glow(0xffd090, 12, 1);
    core.position.copy(EARTH);
    scene.add(core);
    debris.push({ obj: core, core: true, life: 4.5 });
  }
  function updateDebris(dt) {
    for (const d of debris) {
      d.life -= dt;
      const o = d.obj;
      if (d.ring) { o.scale.addScalar(d.ring * dt); o.material.opacity = Math.max(0, d.life / 4); }
      else if (d.core) { o.scale.setScalar(12 + (4.5 - d.life) * 9); o.material.opacity = Math.max(0, d.life / 4.5); }
      else {
        o.position.addScaledVector(d.v, dt);
        o.rotation.x += d.spin.x * dt; o.rotation.y += d.spin.y * dt; o.rotation.z += d.spin.z * dt;
      }
      if (d.life <= 0) scene.remove(o);
    }
    debris = debris.filter(d => d.life > 0);
  }
  function restore() {
    debris.forEach(d => scene.remove(d.obj));
    debris = [];
    earth.visible = true;
    extras.forEach(o => (o.visible = true));
  }

  /* ---------- glow sprites ---------- */
  const glowTex = (() => {
    const c = canvas(128, 128), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return texture(c);
  })();
  function glow(color, size, opacity = 1) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.scale.set(size, size, 1);
    return s;
  }

  /* ---------- asteroids ---------- */
  const rockGeos = [];
  for (let v = 0; v < 7; v++) {
    const geo = new THREE.IcosahedronGeometry(1, 4), p = geo.attributes.position, q = new THREE.Vector3();
    const colors = [];
    for (let i = 0; i < p.count; i++) {
      q.fromBufferAttribute(p, i).normalize();
      const a = fbm(q.x * 1.6 + v * 9, q.y * 1.6, q.z * 1.6, 3), b = fbm(q.x * 4.5 + v * 3, q.y * 4.5, q.z * 4.5, 2);
      const r = 0.55 + a * 0.85 + (b - 0.4) * 0.3;
      p.setXYZ(i, q.x * r, q.y * r * 0.85, q.z * r);
      const s = 0.35 + b * 0.75;
      colors.push(s, s * 0.95, s * 0.88);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    rockGeos.push(geo);
  }
  const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });
  const iceMat = new THREE.MeshStandardMaterial({ color: 0x99ccff, emissive: 0x224466, roughness: 0.4, flatShading: true });
  const cometMat = new THREE.MeshStandardMaterial({ color: 0xffb070, emissive: 0x662200, roughness: 0.8, flatShading: true });
  function rock(radius) {
    const m = new THREE.Mesh(rockGeos[(Math.random() * rockGeos.length) | 0], rockMat);
    m.scale.setScalar(radius);
    m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    scene.add(m);
    return m;
  }

  /* ---------- Marsas: a crescent ship that hugs its orbit ---------- */
  function marsas() {
    const g = new THREE.Group(), span = 0.34;
    const gold = new THREE.MeshStandardMaterial({ color: 0xffd84a, emissive: 0x8a6500, metalness: 0.5, roughness: 0.35 });
    const segs = 18;
    for (let i = 0; i < segs; i++) {
      const t = (i + 0.5) / segs - 0.5, a = Math.PI / 2 + t * span;
      const thick = 0.035 + 0.11 * (1 - Math.abs(t) * 2);
      const s = new THREE.Mesh(new THREE.BoxGeometry(ORBIT * span / segs * 1.15, thick, thick * 1.6), gold);
      s.position.set(Math.cos(a) * ORBIT, Math.sin(a) * ORBIT, 0);
      s.rotation.z = a - Math.PI / 2;
      g.add(s);
    }
    // everything sits in one body so the ship can leave its orbit (portal travel)
    const body = new THREE.Group();
    const pod = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.6, 8), gold);
    pod.position.set(0, ORBIT + 0.22, 0);
    const core = glow(0xffe9a0, 1.3, 0.8);
    core.position.set(0, ORBIT + 0.1, 0.1);
    g.add(pod, core);
    g.children.slice().forEach(o => { o.position.y -= ORBIT; body.add(o); });
    body.position.y = ORBIT;
    g.add(body);
    g.position.copy(EARTH);
    scene.add(g);
    shipParts = { group: g, body };
    return { group: g, body, core, mat: gold };
  }

  /* ---------- crystals ---------- */
  function crystal(color, size = 0.55) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(size, 0),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, metalness: 0.3, roughness: 0.2, flatShading: true }));
    m.scale.set(0.6, 1.3, 0.6);
    g.add(m, glow(color, size * 6, 0.65));
    g.userData.body = m;
    scene.add(g);
    return g;
  }

  /* ---------- missiles ---------- */
  const missileGeo = new THREE.CylinderGeometry(0.05, 0.07, 0.5, 6);
  function missile(color) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(missileGeo, new THREE.MeshBasicMaterial({ color: 0xffffff })));
    const s = glow(color, 0.9, 0.9);
    s.scale.set(0.45, 1.5, 1);
    g.add(glow(color, 0.55, 1));
    scene.add(g);
    return g;
  }

  /* ---------- beam / laser ---------- */
  function beam() {
    const g = new THREE.Group();
    const geo = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true);
    geo.translate(0, 0.5, 0);
    const mk = (r, color, op) => {
      // no depth test, so the beam is seen rising out of the planet's core
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
      m.scale.set(r, 40, r);
      g.add(m);
      return m;
    };
    const outer = mk(0.34, 0xffcc22, 0.4), inner = mk(0.11, 0xffffff, 0.9);
    const core = glow(0xffdd55, 3, 0.9);
    core.material.depthTest = false;
    g.add(core);
    g.visible = false;
    scene.add(g);
    return { group: g, outer, inner };
  }
  const laser = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 30, 0)]),
    new THREE.LineBasicMaterial({ color: 0xff3344, transparent: true, opacity: 0.35 }));
  laser.visible = false;
  scene.add(laser);

  /* ---------- shields ---------- */
  function shield(color, radius) {
    const m = fresnel(color, radius, 2.2, 1.0, THREE.FrontSide);
    m.position.copy(EARTH);
    scene.add(m);
    return m;
  }

  /* ---------- lightning ---------- */
  const bolts = [];
  function bolt(from, to, color) {
    const pts = [], len = from.distanceTo(to), n = Math.max(4, Math.round(len * 3));
    for (let i = 0; i <= n; i++) {
      const p = from.clone().lerp(to, i / n), jag = i && i < n ? 0.45 : 0;
      p.x += (Math.random() - 0.5) * jag; p.y += (Math.random() - 0.5) * jag; p.z = 0.6;
      pts.push(p);
      spark(p, color, 0, 0, 0, 0.2, 0.3);
    }
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0xcfe8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    scene.add(line);
    bolts.push({ line, life: 0.18 });
  }
  function updateBolts(dt) {
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      b.life -= dt;
      b.line.material.opacity = Math.max(0, b.life / 0.18);
      if (b.life > 0) continue;
      scene.remove(b.line); b.line.geometry.dispose(); b.line.material.dispose();
      bolts.splice(i, 1);
    }
  }

  /* ---------- bosses ---------- */
  function boss(color, size) {
    const g = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: 0x1a1020, emissive: color, emissiveIntensity: 0.12, metalness: 0.7, roughness: 0.35, flatShading: true });
    const body = new THREE.Mesh(new THREE.DodecahedronGeometry(size, 0), skin);
    const spikes = new THREE.Group();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const s = new THREE.Mesh(new THREE.ConeGeometry(size * 0.2, size * 1.3, 5), skin);
      s.position.set(Math.cos(a) * size * 1.25, Math.sin(a) * size * 1.25, 0);
      s.rotation.z = a - Math.PI / 2;
      spikes.add(s);
    }
    const eye = new THREE.Mesh(new THREE.SphereGeometry(size * 0.3, 16, 12), new THREE.MeshBasicMaterial({ color }));
    eye.position.z = size * 0.9;
    const halo = glow(color, size * 6, 0.45);
    halo.position.z = -1;
    const eyeGlow = glow(color, size * 1.8, 0.9);
    eyeGlow.position.z = size * 1.1;
    g.add(halo, body, spikes, eye, eyeGlow);
    scene.add(g);
    return { group: g, body, spikes };
  }

  function tether(color) {
    const geo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 30 }, () => new THREE.Vector3()));
    const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }));
    l.frustumCulled = false;
    scene.add(l);
    return l;
  }

  /* ---------- particles ---------- */
  const MAX = 3000;
  const pPos = new Float32Array(MAX * 3), pCol = new Float32Array(MAX * 3), pSize = new Float32Array(MAX);
  const parts = Array.from({ length: MAX }, () => ({ life: 0, max: 1, vx: 0, vy: 0, vz: 0, size: 0, r: 0, g: 0, b: 0 }));
  let pNext = 0;
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  pGeo.setAttribute('size', new THREE.BufferAttribute(pSize, 1));
  const pMat = new THREE.ShaderMaterial({
    uniforms: { map: { value: glowTex }, scale: { value: 1 } },
    vertexShader: `attribute float size; attribute vec3 color; uniform float scale; varying vec3 vC;
      void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=size*scale/-mv.z; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform sampler2D map; varying vec3 vC; void main(){ gl_FragColor=vec4(vC,1.0)*texture2D(map,gl_PointCoord); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(pGeo, pMat);
  points.frustumCulled = false;
  scene.add(points);
  const tmp = new THREE.Color();

  function spark(pos, color, vx, vy, vz, life, size) {
    const i = pNext; pNext = (pNext + 1) % MAX;
    const p = parts[i];
    tmp.set(color);
    Object.assign(p, { life, max: life, vx, vy, vz, size, r: tmp.r, g: tmp.g, b: tmp.b });
    pPos[i * 3] = pos.x; pPos[i * 3 + 1] = pos.y; pPos[i * 3 + 2] = pos.z;
  }
  function burst(pos, color, count, speed, life = 0.8, size = 0.4) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, s = speed * (0.2 + Math.random());
      spark(pos, color, Math.cos(a) * s, Math.sin(a) * s, (Math.random() - 0.5) * s, life * (0.5 + Math.random() * 0.8), size * (0.5 + Math.random()));
    }
  }
  function updateParticles(dt) {
    for (let i = 0; i < MAX; i++) {
      const p = parts[i];
      if (p.life <= 0) { pSize[i] = 0; continue; }
      p.life -= dt;
      pPos[i * 3] += p.vx * dt; pPos[i * 3 + 1] += p.vy * dt; pPos[i * 3 + 2] += p.vz * dt;
      p.vx *= 1 - dt * 1.2; p.vy *= 1 - dt * 1.2;
      const f = Math.max(0, p.life / p.max);
      pCol[i * 3] = p.r * f; pCol[i * 3 + 1] = p.g * f; pCol[i * 3 + 2] = p.b * f;
      pSize[i] = p.size;
    }
    pGeo.attributes.position.needsUpdate = pGeo.attributes.color.needsUpdate = pGeo.attributes.size.needsUpdate = true;
  }

  /* ---------- camera ---------- */
  let shake = 0;
  function resize() {
    const w = window.innerWidth || 1, h = window.innerHeight || 1, aspect = w / h;
    renderer.setSize(w, h);
    camera.aspect = aspect;
    view.h = Math.max(18, 24 / aspect);   // narrow screens zoom out
    view.w = view.h * aspect;
    view.dist = view.h / 2 / Math.tan((camera.fov * Math.PI) / 360);
    view.camY = -9 + view.h / 2;
    view.top = view.camY + view.h / 2;
    camera.updateProjectionMatrix();
    pMat.uniforms.scale.value = (h * renderer.getPixelRatio()) / (2 * Math.tan((camera.fov * Math.PI) / 360));
  }
  window.addEventListener('resize', resize);
  resize();

  function render(dt, time) {
    globe.rotation.y += dt * 0.025;
    cloudMesh.rotation.y += dt * 0.036;
    earthMat.uniforms.flash.value = Math.max(0, earthMat.uniforms.flash.value - dt * 2);
    shake = Math.max(0, shake - dt * 1.8);
    const s = shake * shake * 0.6;
    camera.position.set((Math.random() - 0.5) * s, view.camY + (Math.random() - 0.5) * s, view.dist);
    camera.lookAt(camera.position.x, camera.position.y, 0);
    updateParticles(dt);
    updateBolts(dt);
    updateDebris(dt);
    renderer.render(scene, camera);
  }

  return {
    EARTH, R, ORBIT, view, scene, camera, renderer, laser,
    rock, rockMat, iceMat, cometMat, bolt, marsas, crystal, missile, beam, shield, boss, tether, glow, spark, burst, render,
    remove(o) { scene.remove(o); },
    quake(v) { shake = Math.min(1.4, shake + v); },
    flash() { earthMat.uniforms.flash.value = 1; },
    prepare, setPlanet, shatter, restore,
    setLife(v) { earthMat.uniforms.life.value = v; },
  };
})();
