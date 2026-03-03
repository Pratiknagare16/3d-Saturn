// ─────────────────────────────────────────────────────────────
//  NASA-Grade Interactive 3D Mars Visualization — ULTRA
//  Three.js r0.161 · ES Modules · PBR + Custom Shaders
//  Dust Storms · Phobos · Deimos · Thin Atmosphere · Terrain
// ─────────────────────────────────────────────────────────────

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

// ── Constants ──────────────────────────────────────────────
const MARS_RADIUS = 3.4;
const MARS_TILT = THREE.MathUtils.degToRad(25.19);
const PHOBOS_RADIUS = 0.12;
const PHOBOS_ORBIT_RADIUS = 5.5;
const PHOBOS_ORBIT_SPEED = 0.3;
const DEIMOS_RADIUS = 0.08;
const DEIMOS_ORBIT_RADIUS = 9.0;
const DEIMOS_ORBIT_SPEED = 0.1;

// ── Renderer ───────────────────────────────────────────────
const container = document.getElementById("app");
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.physicallyCorrectLights = true;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

// ── Scene ──────────────────────────────────────────────────
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x020100);
scene.fog = new THREE.FogExp2(0x030201, 0.0012);

// ── Camera ─────────────────────────────────────────────────
const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);
camera.position.set(0, 5, 16);

// ── Controls ───────────────────────────────────────────────
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.04;
controls.minDistance = 6;
controls.maxDistance = 50;
controls.enablePan = false;
controls.rotateSpeed = 0.5;
controls.autoRotate = false;
controls.autoRotateSpeed = 0.3;

// ── Texture Loader ─────────────────────────────────────────
const loader = new THREE.TextureLoader();

function loadTex(path, encoding) {
  const tex = loader.load(path);
  if (encoding === "srgb") tex.encoding = THREE.sRGBEncoding;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

// ── Mars Group (tilted) ────────────────────────────────────
const marsGroup = new THREE.Group();
marsGroup.rotation.z = MARS_TILT;
scene.add(marsGroup);

// ── Global State ───────────────────────────────────────────
const state = {
  showPhobos: true,
  showDeimos: true,
  showDustStorms: true,
  rotationSpeed: 1.0,
};

// ═════════════════════════════════════════════════════════
//  1. MARS SURFACE — Rocky PBR + Procedural Dust Storms
// ═════════════════════════════════════════════════════════
function createMars() {
  const geometry = new THREE.SphereGeometry(MARS_RADIUS, 128, 128);

  const albedoMap = loadTex("textures/mars_surface.png", "srgb");
  albedoMap.wrapS = THREE.RepeatWrapping;
  albedoMap.wrapT = THREE.ClampToEdgeWrapping;

  const material = new THREE.MeshPhysicalMaterial({
    map: albedoMap,
    roughness: 0.95,
    metalness: 0.0,
    emissive: new THREE.Color(0x1a0800),
    emissiveIntensity: 0.12,
    clearcoat: 0.0,
    clearcoatRoughness: 1.0,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  // ── Procedural dust storm shader ──────────────────────────
  material.onBeforeCompile = (shader) => {
    shader.uniforms.time = { value: 0 };
    shader.uniforms.dustIntensity = { value: 1.0 };

    // Inject simplex noise + time + dust intensity
    shader.fragmentShader =
      `
      uniform float time;
      uniform float dustIntensity;

      // Simplex-like hash noise
      vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
      vec2 mod289v2(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
      vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

      float snoise(vec2 v) {
        const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                           -0.577350269189626, 0.024390243902439);
        vec2 i = floor(v + dot(v, C.yy));
        vec2 x0 = v - i + dot(i, C.xx);
        vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
        vec4 x12 = x0.xyxy + C.xxzz;
        x12.xy -= i1;
        i = mod289v2(i);
        vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
        vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
        m = m * m;
        m = m * m;
        vec3 x_ = 2.0 * fract(p * C.www) - 1.0;
        vec3 h = abs(x_) - 0.5;
        vec3 ox = floor(x_ + 0.5);
        vec3 a0 = x_ - ox;
        m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);
        vec3 g;
        g.x = a0.x * x0.x + h.x * x0.y;
        g.yz = a0.yz * x12.xz + h.yz * x12.yw;
        return 130.0 * dot(m, g);
      }
      ` + shader.fragmentShader;

    // Replace map sampling with dust storm overlays
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `
      #ifdef USE_MAP
        vec2 distortedUv = vMapUv;

        // --- Seam protection mask ---
        float seam = smoothstep(0.0, 0.02, distortedUv.x) *
                     smoothstep(1.0, 0.98, distortedUv.x);
        float seamMask = min(seam, 1.0);

        // --- Subtle surface texture drift (much slower than gas giants) ---
        distortedUv.x += sin(distortedUv.y * 6.0 + time * 0.02) * 0.0003 * seamMask;

        // Wrap UV
        distortedUv.x = fract(distortedUv.x);

        vec4 sampledDiffuseColor = texture2D(map, distortedUv);

        // --- Procedural dust storm systems ---
        // Global dust storm — slow oscillating coverage
        float globalStormPhase = sin(time * 0.03) * 0.5 + 0.5;
        float globalDust = snoise(vec2(distortedUv.x * 3.0 + time * 0.01, distortedUv.y * 2.0)) * 0.5 + 0.5;
        globalDust *= globalStormPhase * 0.12 * dustIntensity;

        // Regional dust storm 1 — moving dust cloud
        vec2 storm1Center = vec2(
          fract(0.3 + time * 0.005),
          0.4 + sin(time * 0.02) * 0.05
        );
        float storm1Dist = length(distortedUv - storm1Center);
        float storm1Mask = smoothstep(0.15, 0.0, storm1Dist);
        float storm1Noise = snoise(vec2(distortedUv.x * 8.0 + time * 0.04, distortedUv.y * 8.0 + time * 0.02));
        float storm1 = storm1Noise * storm1Mask * 0.2 * dustIntensity;

        // Regional dust storm 2 — smaller, faster
        vec2 storm2Center = vec2(
          fract(0.7 + time * 0.008),
          0.6 + cos(time * 0.03) * 0.03
        );
        float storm2Dist = length(distortedUv - storm2Center);
        float storm2Mask = smoothstep(0.08, 0.0, storm2Dist);
        float storm2Noise = snoise(vec2(distortedUv.x * 12.0 + time * 0.06, distortedUv.y * 12.0));
        float storm2 = storm2Noise * storm2Mask * 0.15 * dustIntensity;

        // Fine dust turbulence overlay — gritty texture
        float fineDust = snoise(vec2(distortedUv.x * 20.0 + time * 0.03, distortedUv.y * 20.0 + time * 0.01)) * 0.015;
        fineDust += snoise(vec2(distortedUv.x * 40.0 + time * 0.05, distortedUv.y * 40.0)) * 0.008;
        fineDust *= dustIntensity;

        // Dust color — warm sandy orange overlay
        vec3 dustColor = vec3(0.85, 0.45, 0.18);

        // Blend dust storms into surface
        float totalDust = globalDust + max(storm1, 0.0) + max(storm2, 0.0);
        sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, dustColor, totalDust * 0.5);
        sampledDiffuseColor.rgb += fineDust * dustColor;

        // Slight warm tint shift during heavy storms
        float stormTint = globalStormPhase * 0.03 * dustIntensity;
        sampledDiffuseColor.rgb += vec3(stormTint, stormTint * 0.3, 0.0);

        // Safety clamp
        sampledDiffuseColor.rgb = clamp(sampledDiffuseColor.rgb, vec3(0.05), vec3(1.0));

        #ifdef DECODE_VIDEO_TEXTURE
          sampledDiffuseColor = vec4(mix(pow(sampledDiffuseColor.rgb * 0.9478672986 + vec3(0.0521327014), vec3(2.4)), sampledDiffuseColor.rgb * 0.0773993808, vec3(lessThanEqual(sampledDiffuseColor.rgb, vec3(0.04045)))), sampledDiffuseColor.w);
        #endif
        diffuseColor *= sampledDiffuseColor;
      #endif
      `
    );

    mesh.userData.shader = shader;
  };

  return mesh;
}

// ═════════════════════════════════════════════════════════
//  2. ATMOSPHERE — Very thin, subtle Mars atmosphere
// ═════════════════════════════════════════════════════════
function createAtmosphere() {
  // --- Inner glow (extremely subtle limb haze) ---
  const innerGeo = new THREE.SphereGeometry(MARS_RADIUS + 0.08, 128, 128);
  const innerMat = new THREE.ShaderMaterial({
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        float fresnel = 1.0 - dot(vNormal, vViewDir);
        // Very tight falloff — barely visible
        float glow = pow(fresnel, 6.0);

        vec3 atmColor = vec3(0.8, 0.3, 0.1);
        float alpha = glow * 0.06;
        gl_FragColor = vec4(atmColor, alpha);
      }
    `,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
  });

  const innerMesh = new THREE.Mesh(innerGeo, innerMat);

  // --- Outer haze (barely perceptible edge glow) ---
  const outerGeo = new THREE.SphereGeometry(MARS_RADIUS + 0.3, 64, 64);
  const outerMat = new THREE.ShaderMaterial({
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float fresnel = 1.0 - dot(vNormal, vViewDir);
        float haze = pow(fresnel, 8.0);
        vec3 hazeColor = vec3(0.9, 0.4, 0.15);
        gl_FragColor = vec4(hazeColor, haze * 0.08);
      }
    `,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
  });

  const outerMesh = new THREE.Mesh(outerGeo, outerMat);

  const group = new THREE.Group();
  group.add(innerMesh, outerMesh);
  return group;
}

// ═════════════════════════════════════════════════════════
//  3. PHOBOS — Close, fast-orbiting irregular moon
// ═════════════════════════════════════════════════════════
function createMoon(radius, orbitRadius, colorBase) {
  const group = new THREE.Group();

  // Irregular shape via icosahedron with vertex jitter
  const geometry = new THREE.IcosahedronGeometry(radius, 2);
  const posAttr = geometry.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    const len = Math.sqrt(x * x + y * y + z * z);
    const jitter = 1.0 + (Math.random() - 0.5) * 0.35;
    posAttr.setXYZ(i, x * jitter, y * jitter, z * jitter);
  }
  geometry.computeVertexNormals();

  // Procedural cratered texture (canvas)
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  // Base dark gray
  ctx.fillStyle = `rgb(${colorBase[0]}, ${colorBase[1]}, ${colorBase[2]})`;
  ctx.fillRect(0, 0, 256, 256);

  // Add craters
  for (let i = 0; i < 60; i++) {
    const cx = Math.random() * 256;
    const cy = Math.random() * 256;
    const cr = 2 + Math.random() * 12;
    const brightness = Math.floor(colorBase[0] * (0.6 + Math.random() * 0.3));
    ctx.beginPath();
    ctx.arc(cx, cy, cr, 0, Math.PI * 2);
    ctx.fillStyle = `rgb(${brightness}, ${brightness - 5}, ${brightness - 10})`;
    ctx.fill();
    // Crater rim highlight
    ctx.beginPath();
    ctx.arc(cx - cr * 0.2, cy - cr * 0.2, cr * 0.8, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${brightness + 20}, ${brightness + 15}, ${brightness + 10}, 0.3)`;
    ctx.fill();
  }

  // Noise texture overlay
  for (let px = 0; px < 256; px++) {
    for (let py = 0; py < 256; py++) {
      if (Math.random() > 0.7) {
        const v = Math.floor(Math.random() * 30);
        ctx.fillStyle = `rgba(${v}, ${v}, ${v}, 0.15)`;
        ctx.fillRect(px, py, 1, 1);
      }
    }
  }

  const moonTexture = new THREE.CanvasTexture(canvas);

  const material = new THREE.MeshPhysicalMaterial({
    map: moonTexture,
    roughness: 0.95,
    metalness: 0.0,
    emissive: new THREE.Color(0x0a0604),
    emissiveIntensity: 0.1,
  });

  const moonMesh = new THREE.Mesh(geometry, material);
  moonMesh.castShadow = true;
  group.add(moonMesh);

  // Orbit path indicator
  const orbitCurve = new THREE.EllipseCurve(
    0, 0, orbitRadius, orbitRadius * 0.98, 0, Math.PI * 2, false, 0
  );
  const orbitPoints = orbitCurve.getPoints(128);
  const orbitGeo = new THREE.BufferGeometry().setFromPoints(orbitPoints);
  const orbitMat = new THREE.LineBasicMaterial({
    color: 0x662211,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
  });
  const orbitLine = new THREE.Line(orbitGeo, orbitMat);
  orbitLine.rotation.x = -Math.PI / 2;

  return { moonGroup: group, orbitLine };
}

// ═════════════════════════════════════════════════════════
//  4. STARFIELD — Multi-layer parallax + twinkling
// ═════════════════════════════════════════════════════════
function createStarfield() {
  const layers = [];
  const configs = [
    { count: 3000, minR: 150, maxR: 200, size: 0.6, speed: 0.0005, opacity: 0.7 },
    { count: 4000, minR: 200, maxR: 300, size: 0.4, speed: 0.0003, opacity: 0.5 },
    { count: 5000, minR: 300, maxR: 450, size: 0.25, speed: 0.0001, opacity: 0.35 },
  ];

  for (const cfg of configs) {
    const positions = new Float32Array(cfg.count * 3);
    const colors = new Float32Array(cfg.count * 3);
    const sizes = new Float32Array(cfg.count);

    for (let i = 0; i < cfg.count; i++) {
      const r = cfg.minR + Math.random() * (cfg.maxR - cfg.minR);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);

      sizes[i] = cfg.size * (0.5 + Math.random());

      // Color temperature variation
      const temp = Math.random();
      if (temp < 0.1) {
        colors[i * 3] = 0.7; colors[i * 3 + 1] = 0.85; colors[i * 3 + 2] = 1.0;
      } else if (temp < 0.2) {
        colors[i * 3] = 1.0; colors[i * 3 + 1] = 0.92; colors[i * 3 + 2] = 0.7;
      } else if (temp < 0.25) {
        colors[i * 3] = 1.0; colors[i * 3 + 1] = 0.7; colors[i * 3 + 2] = 0.5;
      } else {
        colors[i * 3] = 1.0; colors[i * 3 + 1] = 1.0; colors[i * 3 + 2] = 1.0;
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute("size", new THREE.BufferAttribute(sizes, 1));

    // Twinkling shader
    const material = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 },
        baseOpacity: { value: cfg.opacity },
        pointSize: { value: cfg.size },
      },
      vertexShader: `
        attribute float size;
        attribute vec3 color;
        varying vec3 vColor;
        varying float vTwinkle;
        uniform float time;
        uniform float pointSize;

        float hash(float n) { return fract(sin(n) * 43758.5453123); }

        void main() {
          vColor = color;
          float starId = position.x * 73.0 + position.y * 127.0 + position.z * 311.0;
          vTwinkle = 0.7 + 0.3 * sin(time * (1.0 + hash(starId) * 3.0) + hash(starId * 2.0) * 6.28);

          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = pointSize * size * (300.0 / -mvPos.z);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vTwinkle;
        uniform float baseOpacity;

        void main() {
          float dist = length(gl_PointCoord - vec2(0.5));
          if (dist > 0.5) discard;
          float softness = 1.0 - smoothstep(0.2, 0.5, dist);

          gl_FragColor = vec4(vColor, softness * baseOpacity * vTwinkle);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geometry, material);
    points.userData.rotSpeed = cfg.speed;
    points.userData.material = material;
    layers.push(points);
  }

  return layers;
}

// ═════════════════════════════════════════════════════════
//  5. SPACE DUST — Warm-tinted cosmic dust
// ═════════════════════════════════════════════════════════
function createNebulaDust() {
  const count = 800;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  const palette = [
    [0.35, 0.15, 0.08],  // Deep rust
    [0.25, 0.12, 0.05],  // Brown
    [0.4, 0.18, 0.06],   // Warm amber
    [0.2, 0.1, 0.15],    // Dark mauve
  ];

  for (let i = 0; i < count; i++) {
    const r = 80 + Math.random() * 120;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    positions[i * 3 + 2] = r * Math.cos(phi);

    const c = palette[Math.floor(Math.random() * palette.length)];
    colors[i * 3] = c[0];
    colors[i * 3 + 1] = c[1];
    colors[i * 3 + 2] = c[2];
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  const material = new THREE.PointsMaterial({
    size: 5,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.06,
    vertexColors: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  return new THREE.Points(geometry, material);
}

// ═════════════════════════════════════════════════════════
//  6. LIGHTING — Warm harsh Mars sunlight
// ═════════════════════════════════════════════════════════
function createLighting() {
  // Warm orange sunlight — Mars is closer to the sun than outer planets
  const sunLight = new THREE.DirectionalLight(0xffe0c0, 2.5);
  sunLight.position.set(25, 5, 20);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 0.5;
  sunLight.shadow.camera.far = 60;
  sunLight.shadow.camera.left = -10;
  sunLight.shadow.camera.right = 10;
  sunLight.shadow.camera.top = 10;
  sunLight.shadow.camera.bottom = -10;
  sunLight.shadow.bias = -0.0005;

  // Very dim warm ambient — harsh contrast
  const ambientLight = new THREE.AmbientLight(0x553320, 0.08);

  // Deep rust rim light
  const rimLight = new THREE.DirectionalLight(0x882200, 0.25);
  rimLight.position.set(-15, 5, -15);

  // Subtle warm fill from below
  const fillLight = new THREE.DirectionalLight(0x221100, 0.1);
  fillLight.position.set(0, -10, 5);

  return { sunLight, ambientLight, rimLight, fillLight };
}

// ═════════════════════════════════════════════════════════
//  7. SUN LENS FLARE (warm sprite)
// ═════════════════════════════════════════════════════════
function createSunSprite() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,255,230,1)");
  grad.addColorStop(0.1, "rgba(255,240,200,0.8)");
  grad.addColorStop(0.3, "rgba(255,180,80,0.3)");
  grad.addColorStop(1, "rgba(255,120,30,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.SpriteMaterial({
    map: tex,
    blending: THREE.AdditiveBlending,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.position.set(25, 5, 20);
  sprite.scale.set(4, 4, 1);
  return sprite;
}

// ═════════════════════════════════════════════════════════
//  ASSEMBLE SCENE
// ═════════════════════════════════════════════════════════

// Mars surface
const mars = createMars();
marsGroup.add(mars);

// Atmosphere glow
const atmosphere = createAtmosphere();
marsGroup.add(atmosphere);

// Phobos
const { moonGroup: phobosGroup, orbitLine: phobosOrbit } = createMoon(
  PHOBOS_RADIUS, PHOBOS_ORBIT_RADIUS, [85, 80, 75]
);
let phobosAngle = 0;
phobosGroup.position.set(PHOBOS_ORBIT_RADIUS, 0, 0);
marsGroup.add(phobosGroup);
marsGroup.add(phobosOrbit);

// Deimos
const { moonGroup: deimosGroup, orbitLine: deimosOrbit } = createMoon(
  DEIMOS_RADIUS, DEIMOS_ORBIT_RADIUS, [95, 90, 82]
);
let deimosAngle = Math.PI; // Start opposite to Phobos
deimosGroup.position.set(DEIMOS_ORBIT_RADIUS, 0, 0);
marsGroup.add(deimosGroup);
marsGroup.add(deimosOrbit);

// Starfield layers
const starLayers = createStarfield();
starLayers.forEach((l) => scene.add(l));

// Nebula dust
const nebula = createNebulaDust();
scene.add(nebula);

// Lighting
const { sunLight, ambientLight, rimLight, fillLight } = createLighting();
scene.add(sunLight, ambientLight, rimLight, fillLight);

// Sun sprite
const sunSprite = createSunSprite();
scene.add(sunSprite);

// ═════════════════════════════════════════════════════════
//  ANIMATION LOOP
// ═════════════════════════════════════════════════════════

const clockEl = document.getElementById("utc-clock");
let previousTime = performance.now() / 1000;
let elapsedTime = 0;

function animate() {
  requestAnimationFrame(animate);

  const currentTime = performance.now() / 1000;
  const delta = Math.min(currentTime - previousTime, 0.1);
  previousTime = currentTime;
  elapsedTime += delta;

  const speed = state.rotationSpeed;

  // ── Mars rotation (similar to Earth ~24.6h) ──
  mars.rotation.y += delta * 0.10 * speed;

  // ── Dust storm shader time ──
  if (mars.userData.shader) {
    mars.userData.shader.uniforms.time.value += delta * speed;
    mars.userData.shader.uniforms.dustIntensity.value = state.showDustStorms ? 1.0 : 0.0;
  }

  // ── Phobos orbit (fast, close, prograde) ──
  phobosGroup.visible = state.showPhobos;
  phobosOrbit.visible = state.showPhobos;
  if (state.showPhobos) {
    phobosAngle += delta * PHOBOS_ORBIT_SPEED * speed;
    phobosGroup.position.x = Math.cos(phobosAngle) * PHOBOS_ORBIT_RADIUS;
    phobosGroup.position.z = Math.sin(phobosAngle) * PHOBOS_ORBIT_RADIUS * 0.98;
    phobosGroup.position.y = Math.sin(phobosAngle * 0.5) * 0.15;
    // Self rotation
    phobosGroup.children[0].rotation.y += delta * 0.08;
    phobosGroup.children[0].rotation.x += delta * 0.03;
  }

  // ── Deimos orbit (slower, farther, prograde) ──
  deimosGroup.visible = state.showDeimos;
  deimosOrbit.visible = state.showDeimos;
  if (state.showDeimos) {
    deimosAngle += delta * DEIMOS_ORBIT_SPEED * speed;
    deimosGroup.position.x = Math.cos(deimosAngle) * DEIMOS_ORBIT_RADIUS;
    deimosGroup.position.z = Math.sin(deimosAngle) * DEIMOS_ORBIT_RADIUS * 0.98;
    deimosGroup.position.y = Math.sin(deimosAngle * 0.3) * 0.1;
    // Self rotation
    deimosGroup.children[0].rotation.y += delta * 0.04;
    deimosGroup.children[0].rotation.x += delta * 0.015;
  }

  // ── Starfield parallax rotation + twinkling ──
  for (const layer of starLayers) {
    layer.rotation.y += delta * layer.userData.rotSpeed;
    if (layer.userData.material) {
      layer.userData.material.uniforms.time.value = elapsedTime;
    }
  }

  // ── Nebula slow drift ──
  nebula.rotation.y += delta * 0.0002;
  nebula.rotation.x += delta * 0.0001;

  // ── UTC clock ──
  if (clockEl) {
    const now = new Date();
    clockEl.textContent =
      "UTC " +
      String(now.getUTCHours()).padStart(2, "0") +
      ":" +
      String(now.getUTCMinutes()).padStart(2, "0") +
      ":" +
      String(now.getUTCSeconds()).padStart(2, "0");
  }

  controls.update();
  renderer.render(scene, camera);
}

animate();

// ═════════════════════════════════════════════════════════
//  RESIZE HANDLER
// ═════════════════════════════════════════════════════════

function onWindowResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}

window.addEventListener("resize", onWindowResize);

// ═════════════════════════════════════════════════════════
//  UI INTERACTIONS
// ═════════════════════════════════════════════════════════

// ── Mars Info Panel ──
const marsBtn = document.getElementById("marsBtn");
const marsPanel = document.getElementById("marsPanel");
const closePanel = document.getElementById("closePanel");

marsBtn.addEventListener("click", () => {
  marsPanel.classList.add("visible");
});

closePanel.addEventListener("click", () => {
  marsPanel.classList.remove("visible");
});

marsPanel.addEventListener("click", (e) => {
  if (e.target === marsPanel) {
    marsPanel.classList.remove("visible");
  }
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    marsPanel.classList.remove("visible");
  }
});

// ── Control Bar Interactions ──
const togglePhobosBtn = document.getElementById("togglePhobos");
const toggleDeimosBtn = document.getElementById("toggleDeimos");
const toggleDustBtn = document.getElementById("toggleDust");
const speedSlider = document.getElementById("speedSlider");
const speedValue = document.getElementById("speedValue");

if (togglePhobosBtn) {
  togglePhobosBtn.addEventListener("click", () => {
    state.showPhobos = !state.showPhobos;
    togglePhobosBtn.classList.toggle("active", state.showPhobos);
    togglePhobosBtn.textContent = state.showPhobos ? "◉ Phobos" : "○ Phobos";
  });
}

if (toggleDeimosBtn) {
  toggleDeimosBtn.addEventListener("click", () => {
    state.showDeimos = !state.showDeimos;
    toggleDeimosBtn.classList.toggle("active", state.showDeimos);
    toggleDeimosBtn.textContent = state.showDeimos ? "◉ Deimos" : "○ Deimos";
  });
}

if (toggleDustBtn) {
  toggleDustBtn.addEventListener("click", () => {
    state.showDustStorms = !state.showDustStorms;
    toggleDustBtn.classList.toggle("active", state.showDustStorms);
    toggleDustBtn.textContent = state.showDustStorms ? "◉ Dust Storms" : "○ Dust Storms";
  });
}

if (speedSlider) {
  speedSlider.addEventListener("input", () => {
    state.rotationSpeed = parseFloat(speedSlider.value);
    if (speedValue) speedValue.textContent = state.rotationSpeed.toFixed(1) + "×";
  });
}

// ── Camera Presets ──
const presetBtns = document.querySelectorAll("[data-preset]");
presetBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    const preset = btn.dataset.preset;
    let target;
    switch (preset) {
      case "front":
        target = new THREE.Vector3(0, 0, 16);
        break;
      case "top":
        target = new THREE.Vector3(0, 20, 0.1);
        break;
      case "surface":
        target = new THREE.Vector3(3, 1, 5);
        break;
      case "olympus":
        target = new THREE.Vector3(-2, 3, 6);
        break;
      default:
        target = new THREE.Vector3(0, 5, 16);
    }
    animateCameraTo(target);
  });
});

function animateCameraTo(targetPos) {
  const start = camera.position.clone();
  const dur = 1500;
  const startTime = Date.now();

  function step() {
    const t = Math.min((Date.now() - startTime) / dur, 1);
    const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    camera.position.lerpVectors(start, targetPos, ease);
    controls.update();
    if (t < 1) requestAnimationFrame(step);
  }
  step();
}
