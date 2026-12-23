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

  /* ---------- painting on the graphics card ---------- */
  // Planets and skies are drawn by shaders into textures, so they stay sharp without any image files.
  const bakeScene = new THREE.Scene(), bakeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const bakeQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  bakeScene.add(bakeQuad);
  function bake(material, target) {
    bakeQuad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(bakeScene, bakeCam);
    renderer.setRenderTarget(null);
  }
  const bakeVertex = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }';
  const rgb = c => new THREE.Vector3(c[0] / 255, c[1] / 255, c[2] / 255);

  const NOISE = `
    vec4 perm(vec4 x){ return mod(((x*34.0)+1.0)*x, 289.0); }
    float snoise(vec3 v){
      const vec2 C=vec2(1.0/6.0,1.0/3.0);
      vec3 i=floor(v+dot(v,C.yyy)), x0=v-i+dot(i,C.xxx);
      vec3 g=step(x0.yzx,x0.xyz), l=1.0-g, i1=min(g.xyz,l.zxy), i2=max(g.xyz,l.zxy);
      vec3 x1=x0-i1+C.xxx, x2=x0-i2+C.yyy, x3=x0-0.5;
      i=mod(i,289.0);
      vec4 p=perm(perm(perm(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
      vec4 j=p-49.0*floor(p/49.0), x_=floor(j/7.0), y_=floor(j-7.0*x_);
      vec4 x=(x_*2.0+0.5)/7.0-1.0, y=(y_*2.0+0.5)/7.0-1.0, h=1.0-abs(x)-abs(y);
      vec4 b0=vec4(x.xy,y.xy), b1=vec4(x.zw,y.zw);
      vec4 s0=floor(b0)*2.0+1.0, s1=floor(b1)*2.0+1.0, sh=-step(h,vec4(0.0));
      vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy, a1=b1.xzyw+s1.xzyw*sh.zzww;
      vec3 p0=vec3(a0.xy,h.x), p1=vec3(a0.zw,h.y), p2=vec3(a1.xy,h.z), p3=vec3(a1.zw,h.w);
      vec4 norm=1.79284291400159-0.85373472095314*vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3));
      p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
      vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m*=m;
      return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
    }
    float fbm(vec3 p){ float s=0.0, a=0.5; for(int i=0;i<8;i++){ s+=a*snoise(p); p=p*2.03+17.1; a*=0.52; } return s; }
    float fbm3(vec3 p){ return 0.5*snoise(p)+0.25*snoise(p*2.03+5.0)+0.125*snoise(p*4.1+9.0); }
    float hash(vec3 p){ p=fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  `;

  /* ---------- planets ---------- */
  const EARTH_LOOK = {
    seed: 5, scale: 1.7, sea: 0.505, seaColor: [18, 78, 150], land: [[46, 100, 44], [112, 96, 62], [205, 200, 190]], cap: 0.9, capColor: [232, 240, 248],
    dry: [178, 146, 88], city: [255, 190, 100], clouds: { color: '#ffffff', amount: 1, stretch: 2 },
  };

  const planetMat = new THREE.ShaderMaterial({
    vertexShader: bakeVertex,
    uniforms: {
      mode: { value: 0 }, seed: { value: 0 }, scale: { value: 2 }, sea: { value: 0.5 }, seaColor: { value: new THREE.Vector3() },
      land0: { value: new THREE.Vector3() }, land1: { value: new THREE.Vector3() }, land2: { value: new THREE.Vector3() },
      cap: { value: 0 }, capColor: { value: new THREE.Vector3() }, dry: { value: new THREE.Vector3() }, dryAmount: { value: 0 },
      crackColor: { value: new THREE.Vector3() }, crackWidth: { value: 0 }, hot: { value: 0 }, riverColor: { value: new THREE.Vector3() }, rivers: { value: 0 },
      city: { value: new THREE.Vector3() }, bands: { value: 0 }, stretch: { value: 2 }, amount: { value: 1 },
    },
    fragmentShader: `uniform int mode; uniform float seed, scale, sea, cap, dryAmount, crackWidth, hot, rivers, bands, stretch, amount;
      uniform vec3 seaColor, land0, land1, land2, capColor, dry, crackColor, riverColor, city; varying vec2 vUv;
      ${NOISE}
      void main(){
        float phi=vUv.x*6.2831853, lat=(vUv.y-0.5)*3.14159265;
        vec3 p=vec3(-cos(phi)*cos(lat), sin(lat), sin(phi)*cos(lat));
        vec3 off=vec3(seed*1.37, seed*0.71, seed*2.11);
        if(mode==2){                       // clouds, swirled by warping the noise
          vec3 q=p*vec3(2.6,2.6*stretch,2.6)+off;
          q+=0.55*vec3(fbm3(q*0.9), fbm3(q*0.9+31.0), fbm3(q*0.9+67.0));
          float c=smoothstep(0.0,0.6,fbm(q))*amount;
          gl_FragColor=vec4(1.0,1.0,1.0,c*0.92); return;
        }
        vec3 q=p*scale+off;
        q+=0.28*vec3(fbm3(q*1.7), fbm3(q*1.7+19.0), fbm3(q*1.7+43.0));
        float moist=fbm3(p*3.5+off*2.0);
        float e=0.495+fbm(q)*0.3;
        if(bands>0.0) e+=sin(p.y*22.0+moist*11.0)*bands*0.3;
        bool land=e>sea;
        float hi=clamp((e-sea)*4.2,0.0,1.0);
        float ridge=1.0-abs(snoise(q*4.0)); ridge*=ridge*smoothstep(0.08,0.5,hi);
        float fine=fbm3(p*38.0+off);
        vec3 col;
        if(land){
          float t=clamp(hi*0.8+ridge*0.55-0.12,0.0,1.0);
          col = t<0.5 ? mix(land0,land1,t*2.0) : mix(land1,land2,t*2.0-1.0);
          col=mix(col,dry,dryAmount*smoothstep(0.0,0.22,-moist+0.06)*(1.0-smoothstep(0.35,0.75,abs(p.y)))*(1.0-t));
          col*=0.95+moist*0.45+fine*0.35;
        } else {
          float shallow=smoothstep(sea-0.07,sea,e);
          col=seaColor*(0.55+0.55*shallow*shallow+fine*0.08);
        }
        float vein=abs(snoise(q*3.2+7.0)+0.35*snoise(q*8.0));
        float crack=land && crackWidth>0.0 ? 1.0-smoothstep(crackWidth*0.8,crackWidth*2.2,vein) : 0.0;
        col=mix(col,crackColor,crack);
        if(land && rivers>0.5) col=mix(col,riverColor,1.0-smoothstep(0.02,0.06,vein));
        bool ice=cap>0.0 && abs(p.y)+moist*0.16+fine*0.09>cap;
        if(ice) col=capColor*(0.93+fine*0.2);
        if(mode==1){                       // the night side: cities and lava
          vec3 glow=vec3(0.0);
          if(land && !ice){
            float town=smoothstep(0.02,0.25,fbm3(p*8.0+off))*(1.0-smoothstep(0.1,0.7,hi));
            glow=city*town*step(0.72,hash(floor(p*330.0)));
          }
          if(hot>0.5) glow=max(glow, land ? crackColor*crack : col*(0.8+0.5*fbm3(p*11.0)));
          gl_FragColor=vec4(glow,1.0); return;
        }
        float height = land && !ice ? 0.06+0.55*hi+0.35*ridge+fine*0.06 : (ice && land ? 0.3 : 0.0);
        gl_FragColor=vec4(col,height);
      }`,
  });

  const big = renderer.capabilities.maxTextureSize >= 4096 && Math.max(screen.width, screen.height) * (window.devicePixelRatio || 1) >= 1400;
  function surface(w) {
    const t = new THREE.WebGLRenderTarget(w, w / 2, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    t.texture.wrapS = THREE.RepeatWrapping;
    t.texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  }
  function paintPlanet(L, p = { day: surface(big ? 4096 : 2048), night: surface(2048), clouds: surface(2048) }) {
    const u = planetMat.uniforms;
    u.seed.value = L.seed; u.scale.value = L.scale; u.sea.value = L.sea; u.seaColor.value = rgb(L.seaColor);
    u.land0.value = rgb(L.land[0]); u.land1.value = rgb(L.land[1]); u.land2.value = rgb(L.land[2]);
    u.cap.value = L.cap || 0; u.capColor.value = rgb(L.capColor || [240, 244, 250]);
    u.dry.value = rgb(L.dry || [0, 0, 0]); u.dryAmount.value = L.dry ? 1 : 0;
    u.crackColor.value = rgb(L.cracks ? L.cracks.color : [0, 0, 0]); u.crackWidth.value = L.cracks ? L.cracks.width : 0;
    u.hot.value = L.cracks && !L.cracks.cold ? 1 : 0;
    u.riverColor.value = rgb(L.rivers || [0, 0, 0]); u.rivers.value = L.rivers ? 1 : 0;
    u.city.value = rgb(L.city || [0, 0, 0]); u.bands.value = L.bands || 0;
    u.stretch.value = L.clouds.stretch; u.amount.value = L.clouds.amount;
    [p.day, p.night, p.clouds].forEach((target, mode) => { u.mode.value = mode; bake(planetMat, target); });
    return p;
  }

  /* ---------- skies ---------- */
  // painted at the exact size of the window, so every star is a crisp point
  const SHAPES = ['band', 'spiral', 'tail', 'loose', 'sombrero', 'clouds', 'aurora'];
  const HOME_SKY = { shape: 'band', base: '#02030a', a: [70, 90, 150], b: [190, 130, 90], star: [215, 225, 255] };
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: bakeVertex,
    uniforms: { shape: { value: 0 }, base: { value: new THREE.Color() }, a: { value: new THREE.Vector3() }, b: { value: new THREE.Vector3() }, star: { value: new THREE.Vector3() }, px: { value: 1 } },
    fragmentShader: `uniform int shape; uniform vec3 base, a, b, star; uniform float px; varying vec2 vUv;
      ${NOISE}
      vec3 spiral(vec2 s, vec2 c, float size, float flat_, float tilt, float arms, float wild){
        vec2 d=s-c; float cs=cos(tilt), sn=sin(tilt);
        vec2 q=vec2(d.x*cs+d.y*sn, -d.x*sn+d.y*cs); q.y/=flat_;
        float r=length(q)/size, ang=atan(q.y,q.x);
        float n=fbm(vec3(q/70.0,3.0)), m=fbm(vec3(q/22.0,8.0));
        float arm=pow(0.5+0.5*cos(arms*(ang-r*4.5+n*wild)),3.0);
        float body=(arm*0.85+0.12)*exp(-r*r*2.2)*clamp(0.65+n+m*0.9,0.0,1.6);
        return mix(b,a,smoothstep(0.08,0.55,r))*body*0.85 + vec3(1.0,0.94,0.85)*(exp(-r*r*28.0)*0.9+exp(-r*r*6.0)*0.16);
      }
      // one layer of stars on a grid of screen pixels
      float stars(float cell, float rare, float radius){
        vec2 g=gl_FragCoord.xy/(cell*px), id=floor(g);
        float h=hash(vec3(id,cell));
        if(h<rare) return 0.0;
        vec2 at=vec2(hash(vec3(id,1.7)), hash(vec3(id,4.2)))*0.7+0.15;
        float d=length(g-id-at)*cell;
        return smoothstep(radius,radius*0.25,d)*(0.35+0.65*hash(vec3(id,9.1)));
      }
      void main(){
        vec2 s=vec2(vUv.x*2048.0, (1.0-vUv.y)*1152.0);    // same layout on every screen
        vec3 col=base; float dense=0.0;
        if(shape==0){
          float y=1152.0*(0.2+0.28*s.x/2048.0), d=(s.y-y)/150.0;
          float n=fbm(vec3(s/190.0,1.0)), dust=fbm(vec3(s/80.0,5.0));
          float g=exp(-d*d)*clamp(0.5+n*1.3,0.0,1.3);
          float warm=clamp(1.0-abs(s.x-250.0)/520.0,0.0,1.0);
          col+=mix(a,b,warm)*g*0.34;
          col*=1.0-0.6*smoothstep(0.0,0.35,dust)*exp(-d*d*5.0);
          dense=exp(-d*d);
        } else if(shape==1){ col+=spiral(s, vec2(1320.0,330.0), 520.0, 0.42, -0.4, 2.0, 1.2);
        } else if(shape==3){ col+=spiral(s, vec2(700.0,340.0), 430.0, 0.75, 0.3, 3.0, 3.0);
        } else if(shape==2){
          col+=spiral(s, vec2(620.0,330.0), 250.0, 0.6, 0.5, 2.0, 1.4);
          float t=(s.x-760.0)/1150.0;
          if(t>-0.1 && t<1.0){
            float y=380.0+sin(t*2.4)*220.0+fbm3(vec3(s/90.0,2.0))*40.0, d=(s.y-y)/(16.0+44.0*(1.0-clamp(t,0.0,1.0)));
            col+=mix(a,b,smoothstep(0.2,0.8,t))*exp(-d*d)*smoothstep(-0.1,0.1,t)*(1.0-t*0.75)*clamp(0.7+fbm(vec3(s/35.0,4.0))*1.4,0.0,1.5)*0.6;
          }
        } else if(shape==4){
          vec2 q=s-vec2(1024.0,360.0);
          float n=fbm(vec3(q.x/160.0,q.y/45.0,2.0));
          col+=a*exp(-(q.x*q.x/490000.0+q.y*q.y/4200.0))*clamp(0.8+n,0.0,1.6)*0.75;
          col+=b*exp(-(q.x*q.x/70000.0+q.y*q.y/11000.0))*0.42;
          float lane=(q.y-26.0+q.x*q.x/22000.0+fbm3(vec3(s/45.0,7.0))*16.0)/15.0;
          col*=1.0-0.88*exp(-lane*lane)*(1.0-smoothstep(550.0,900.0,abs(q.x)));
          dense=exp(-q.y*q.y/20000.0)*0.6;
        } else if(shape==5){
          vec3 q=vec3(s/360.0,3.0);
          q.xy+=0.7*vec2(fbm3(q*1.3), fbm3(q*1.3+27.0));
          float n=fbm(q), m=fbm(q*1.7+13.0);
          col+=mix(a,b,smoothstep(-0.2,0.35,m))*smoothstep(-0.05,0.7,n)*0.55;
          col*=1.0-0.5*smoothstep(0.1,0.5,fbm(q*3.0+41.0));
        } else {
          for(int i=0;i<5;i++){
            float k=float(i);
            float y=130.0+k*125.0+fbm3(vec3(s.x/520.0,k*7.0,1.0))*230.0, d=y-s.y;
            float rays=pow(0.5+0.5*snoise(vec3(s.x/17.0+d/160.0,k*9.0,s.y/900.0)),2.0)*1.5+0.12;
            float patchy=smoothstep(-0.35,0.35,snoise(vec3(s.x/340.0,k*5.0,4.0)));
            col+=(mod(k,2.0)<0.5 ? b : a)*smoothstep(-40.0,24.0,d)*exp(-max(d,0.0)/95.0)*rays*patchy*0.24;
          }
        }
        float twinkle=stars(6.0,0.93-dense*0.12,0.9)*0.7 + stars(19.0,0.9,1.4) + stars(90.0,0.82,2.4);
        vec2 g=gl_FragCoord.xy/(90.0*px), id=floor(g);
        if(hash(vec3(id,90.0))>=0.82){
          float d=length(g-id-vec2(hash(vec3(id,1.7)),hash(vec3(id,4.2)))*0.7-0.15)*90.0;
          col+=star*exp(-d*d/40.0)*0.12;
        }
        col+=star*twinkle;
        gl_FragColor=vec4(col+(hash(vec3(gl_FragCoord.xy,0.0))-0.5)/255.0,1.0);
      }`,
  });
  const skyTarget = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
  let skySpec = HOME_SKY;
  function paintSky() {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2()), u = skyMat.uniforms;
    skyTarget.setSize(size.x, size.y);
    u.shape.value = SHAPES.indexOf(skySpec.shape);
    u.base.value.set(skySpec.base);
    u.a.value = rgb(skySpec.a); u.b.value = rgb(skySpec.b); u.star.value = rgb(skySpec.star);
    u.px.value = renderer.getPixelRatio();
    bake(skyMat, skyTarget);
    scene.background = skyTarget.texture;
  }

  /* ---------- Earth ---------- */
  const earth = new THREE.Group();
  earth.position.copy(EARTH);
  scene.add(earth);
  const home = paintPlanet(EARTH_LOOK);
  const earthMat = new THREE.ShaderMaterial({
    uniforms: { glowAll: { value: 0 }, tint: { value: new THREE.Color(1, 1, 1) }, alien: { value: 0 }, day: { value: home.day.texture }, night: { value: home.night.texture }, sun: { value: sun }, life: { value: 0 }, flash: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vN, vE, vNo, vV;
      void main(){ vUv=uv;
        vec3 east=normalize(cross(vec3(0.0,1.0,0.0),normal)+vec3(0.00001,0.0,0.0)), north=cross(normal,east);
        vN=normalize(mat3(modelMatrix)*normal); vE=normalize(mat3(modelMatrix)*east); vNo=normalize(mat3(modelMatrix)*north);
        vec4 w=modelMatrix*vec4(position,1.0); vV=cameraPosition-w.xyz;
        gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform sampler2D day, night; uniform vec3 sun; uniform float life, flash, alien, glowAll; uniform vec3 tint; varying vec2 vUv; varying vec3 vN, vE, vNo, vV;
      void main(){ vec3 n=normalize(vN); float l0=dot(n,sun); float d=smoothstep(-0.15,0.35,l0);
        vec4 t=texture2D(day,vUv);
        // mountains catch the light: tilt the normal by the slope of the height stored in alpha
        vec2 step_=vec2(1.0/2048.0, 1.0/1024.0);
        float dx=texture2D(day,vUv+vec2(step_.x,0.0)).a-texture2D(day,vUv-vec2(step_.x,0.0)).a;
        float dy=texture2D(day,vUv+vec2(0.0,step_.y)).a-texture2D(day,vUv-vec2(0.0,step_.y)).a;
        vec3 bumped=normalize(n-1.6*(dx*normalize(vE)+dy*normalize(vNo)));
        float l=max(dot(bumped,sun),0.0)*smoothstep(-0.1,0.15,l0);
        vec3 base=t.rgb;
        base=mix(base, vec3(dot(base,vec3(0.3,0.55,0.15))*1.5)*tint, alien);
        vec3 c=base*(0.07+1.15*l);
        float water=1.0-smoothstep(0.0,0.04,t.a);
        c+=vec3(1.0,0.9,0.7)*pow(max(dot(reflect(-sun,n),normalize(vV)),0.0),38.0)*water*(1.0-glowAll)*(1.0-alien)*0.55;
        c+=texture2D(night,vUv).rgb*((1.0-d)*life*1.4*(1.0-glowAll)+glowAll*1.1);
        c+=vec3(1.0,0.25,0.05)*flash*0.6;
        gl_FragColor=vec4(c,1.0); }`,
  });
  const globe = new THREE.Mesh(new THREE.SphereGeometry(R, 192, 128), earthMat);
  const cloudMesh = new THREE.Mesh(new THREE.SphereGeometry(R * 1.012, 192, 128),
    new THREE.MeshLambertMaterial({ map: home.clouds.texture, transparent: true, depthWrite: false }));
  earth.add(globe, cloudMesh);
  earth.rotation.z = -0.25;

  function fresnel(color, radius, power, strength, side) {
    return new THREE.Mesh(new THREE.SphereGeometry(radius, 128, 96), new THREE.ShaderMaterial({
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

  /* ---------- rocky surfaces (asteroids, moons) ---------- */
  function rockify(material) {
    material.extensions = { derivatives: true };
    material.onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec3 vObj;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vObj=position;');
      shader.fragmentShader = `varying vec3 vObj;
        float rh(vec3 p){ p=fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
        float rn(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
          return mix(mix(mix(rh(i),rh(i+vec3(1,0,0)),f.x), mix(rh(i+vec3(0,1,0)),rh(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(rh(i+vec3(0,0,1)),rh(i+vec3(1,0,1)),f.x), mix(rh(i+vec3(0,1,1)),rh(i+vec3(1,1,1)),f.x),f.y),f.z); }
        float grain(vec3 p){ return 0.55*rn(p*4.0)+0.3*rn(p*9.0)+0.15*rn(p*21.0); }
      ` + shader.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb*=0.45+1.1*grain(vObj);')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { float h=grain(vObj*1.3)*0.09;
            vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition), r1=cross(sy,normal), r2=cross(normal,sx);
            float det=dot(sx,r1);
            normal=normalize(abs(det)*normal-sign(det)*(dFdx(h)*r1+dFdy(h)*r2)); }`);
    };
    return material;
  }

  /* ---------- the other guardians' planets and skies ---------- */
  let alien = null;          // only one other planet is kept in memory
  let extras = [];           // rings and moons of the current planet
  function prepare(index) {
    if (alien?.index !== index) alien = { ...paintPlanet(LOOKS[index], alien || undefined), index };
    return alien;
  }

  // index = which rescue planet (null for Earth); dead = a planet without life
  function setPlanet(index, dead) {
    extras.forEach(o => o.parent.remove(o));
    extras = [];
    const L = index === null ? null : LOOKS[index], p = L ? prepare(index) : home, u = earthMat.uniforms;
    u.day.value = p.day.texture; u.night.value = p.night.texture;
    u.alien.value = dead ? 0.95 : 0;
    u.tint.value.set(dead ? '#6a6a70' : '#ffffff');
    u.glowAll.value = L && L.cracks && !L.cracks.cold && !dead ? 1 : 0;
    cloudMesh.material.map = p.clouds.texture;
    cloudMesh.material.color.set(L ? L.clouds.color : '#ffffff');
    cloudMesh.visible = !dead;
    atmosphere.material.uniforms.color.value.set(dead ? '#55555f' : L ? L.atmo : '#3a7bff');
    light.color.set(L ? L.light : '#fff2e0');
    ambient.color.set(L ? L.ambient : '#334466');
    globe.rotation.y = L ? index * 1.7 : 0;
    const sky = L ? L.sky : HOME_SKY;
    if (sky !== skySpec) { skySpec = sky; paintSky(); }
    if (!L) return;
    if (L.ring) {
      const ring = new THREE.Group();
      for (let i = 0; i < 24; i++) {
        const step = (L.ring.outer - L.ring.inner) / 24, a = R * (L.ring.inner + step * i), b = a + R * step * 0.85;
        ring.add(new THREE.Mesh(new THREE.RingGeometry(a, b, 192), new THREE.MeshBasicMaterial({ color: dead ? '#55555a' : L.ring.color, transparent: true, opacity: 0.12 + hash(i, 3, L.seed) * 0.55, side: THREE.DoubleSide, depthWrite: false })));
      }
      ring.rotation.set(-1.36, 0.12, 0);
      earth.add(ring);
      extras.push(ring);
    }
    for (const m of L.moons || []) {
      const moon = new THREE.Mesh(new THREE.SphereGeometry(m.r, 64, 48), rockify(new THREE.MeshStandardMaterial({ color: dead ? '#55555a' : m.color, roughness: 1 })));
      moon.position.set(m.x, m.y, -4);
      scene.add(moon);
      extras.push(moon);
    }
  }

  // the graphics card may drop its textures (sleep, driver reset): paint them again
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    paintPlanet(EARTH_LOOK, home);
    if (alien) paintPlanet(LOOKS[alien.index], alien);
    paintSky();
  });

  /* ---------- the end of a world ---------- */
  let debris = [], shipParts = null;
  function shatter() {
    earth.visible = false;
    extras.forEach(o => (o.visible = false));
    const hot = rockify(new THREE.MeshStandardMaterial({ color: 0x8a5a44, emissive: 0xff5a10, emissiveIntensity: 0.55 }));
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
    // join the shared corners first, so the surface is shaded smoothly
    const soup = new THREE.IcosahedronGeometry(1, 20).attributes.position, seen = new Map(), verts = [], index = [];
    for (let i = 0; i < soup.count; i++) {
      const q = new THREE.Vector3().fromBufferAttribute(soup, i).normalize();
      const key = `${Math.round(q.x * 1e4)},${Math.round(q.y * 1e4)},${Math.round(q.z * 1e4)}`;
      if (!seen.has(key)) { seen.set(key, verts.length); verts.push(q); }
      index.push(seen.get(key));
    }
    const craters = Array.from({ length: 16 }, (_, i) => ({
      at: new THREE.Vector3(hash(v, i, 1) - 0.5, hash(v, i, 2) - 0.5, hash(v, i, 3) - 0.5).normalize(),
      size: 0.13 + Math.pow(hash(v, i, 4), 3) * 0.5,
    }));
    const pos = [], colors = [];
    for (const q of verts) {
      const a = fbm(q.x * 1.6 + v * 9, q.y * 1.6, q.z * 1.6, 3), b = fbm(q.x * 4.5 + v * 3, q.y * 4.5, q.z * 4.5, 4);
      let r = 0.55 + a * 0.85 + (b - 0.47) * 0.32, s = 0.3 + b * 0.8;
      for (const c of craters) {
        const k = q.distanceTo(c.at) / c.size;
        if (k < 1) { r -= (1 - k * k) * c.size * 0.22; s *= 0.72 + k * 0.28; }
        if (k > 0.75 && k < 1.3) { const rim = 1 - Math.abs(k - 1) / 0.3; if (rim > 0) { r += rim * c.size * 0.055; s *= 1 + rim * 0.22; } }
      }
      pos.push(q.x * r, q.y * r * 0.85, q.z * r);
      colors.push(s * 0.72, s * 0.67, s * 0.61);
    }
    const geo = new THREE.BufferGeometry();
    geo.setIndex(index);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    rockGeos.push(geo);
  }
  const rockMat = rockify(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  const iceMat = rockify(new THREE.MeshStandardMaterial({ color: 0x99ccff, emissive: 0x224466, roughness: 0.4 }));
  const cometMat = rockify(new THREE.MeshStandardMaterial({ color: 0xffb070, emissive: 0x662200, roughness: 0.8 }));
  function rock(radius) {
    const m = new THREE.Mesh(rockGeos[(Math.random() * rockGeos.length) | 0], rockMat);
    m.scale.setScalar(radius);
    m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    scene.add(m);
    return m;
  }

  /* ---------- the guardians' ships ---------- */
  // outlines of one half of each hull (x, y); the other half is mirrored
  const HULLS = {
    Yird: [[[0, 0.55], [0.14, 0.05], [0.75, -0.32], [0.2, -0.14], [0, -0.3]]],
    Varun: [[[0, 0.18], [0.16, 0.1], [0.34, 0.6], [0.4, 0.12], [0.68, -0.22], [0.2, -0.2], [0, -0.1]]],
    Dal: [[[0, 0.75], [0.07, 0.2], [0.55, 0.02], [0.62, -0.22], [0.46, -0.08], [0.09, -0.08], [0, -0.34]]],
    Warinot: [[[0, 0.42], [0.2, 0.2], [0.62, 0.26], [0.8, -0.02], [0.45, -0.24], [0.12, -0.12], [0, -0.26]]],
    Bain: [[[0, 0.62], [0.09, 0.08], [0.42, 0.14], [0.46, 0.5], [0.58, 0.02], [0.36, -0.22], [0.1, -0.12], [0, -0.28]]],
    Adunon: [[[0, 0.68], [0.24, 0.02], [0.72, -0.08], [0.3, -0.16], [0.38, -0.42], [0, -0.18]]],
  };
  let current = null;
  function ship(name, color) {
    if (current) scene.remove(current);
    const made = ally(name, color);
    current = made.group;
    shipParts = { group: made.group, body: made.body };
    return made;
  }
  // a ship that flies beside yours
  function ally(name, color) {
    const g = new THREE.Group(), body = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.3, metalness: 0.5, roughness: 0.35 });
    if (name === 'Marsas') {
      const span = 0.34, segs = 18;
      for (let i = 0; i < segs; i++) {
        const t = (i + 0.5) / segs - 0.5, a = Math.PI / 2 + t * span;
        const thick = 0.035 + 0.11 * (1 - Math.abs(t) * 2);
        const s = new THREE.Mesh(new THREE.BoxGeometry(ORBIT * span / segs * 1.15, thick, thick * 1.6), mat);
        s.position.set(Math.cos(a) * ORBIT, Math.sin(a) * ORBIT - ORBIT, 0);
        s.rotation.z = a - Math.PI / 2;
        body.add(s);
      }
      const pod = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.6, 8), mat);
      pod.position.y = 0.22;
      body.add(pod);
    } else {
      for (const half of HULLS[name]) {
        const pts = half.concat(half.slice(1, -1).reverse().map(([x, y]) => [-x, y])).map(([x, y]) => new THREE.Vector2(x, y));
        const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.1, bevelThickness: 0.05, bevelSize: 0.025, bevelSegments: 1 });
        body.add(new THREE.Mesh(geo, mat));
      }
      const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      cockpit.position.set(0, 0.08, 0.18);
      body.add(cockpit);
    }
    const core = glow(color, 1.3, 0.7);
    core.position.set(0, 0.1, 0.1);
    body.add(core);
    body.position.y = ORBIT;
    g.add(body);
    g.position.copy(EARTH);
    scene.add(g);
    return { group: g, body, core, mat };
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
    return { group: g, outer, inner, core };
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
    paintSky();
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
    rock, rockMat, iceMat, cometMat, bolt, ship, ally, crystal, missile, beam, shield, boss, tether, glow, spark, burst, render,
    remove(o) { scene.remove(o); },
    quake(v) { shake = Math.min(1.4, shake + v); },
    flash() { earthMat.uniforms.flash.value = 1; },
    prepare, setPlanet, shatter, restore,
    setLife(v) { earthMat.uniforms.life.value = v; },
  };
})();
