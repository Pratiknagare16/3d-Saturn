// ─────────────────────────────────────────────────────────────
//  NASA-Grade Interactive 3D Saturn Visualization — ULTRA
//  Three.js r0.161 · ES Modules · PBR + Custom Shaders
//  Gas Bands · Rings · Titan · Atmosphere · Starfield
// ─────────────────────────────────────────────────────────────

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

// ── Constants ──────────────────────────────────────────────
const SATURN_RADIUS = 9;
const SATURN_TILT = THREE.MathUtils.degToRad(26.7);

// Ring system
const RING_INNER = 11;
const RING_OUTER = 18;

// Moons
const TITAN_RADIUS = 0.8;
const TITAN_ORBIT_RADIUS = 22;
const TITAN_ORBIT_SPEED = 0.08;

const RHEA_RADIUS = 0.3;
const RHEA_ORBIT_RADIUS = 16;
const RHEA_ORBIT_SPEED = 0.15;

const ENCELADUS_RADIUS = 0.2;
const ENCELADUS_ORBIT_RADIUS = 13.5;
const ENCELADUS_ORBIT_SPEED = 0.22;

const DIONE_RADIUS = 0.25;
const DIONE_ORBIT_RADIUS = 14.8;
const DIONE_ORBIT_SPEED = 0.18;

// ── Renderer ───────────────────────────────────────────────
const container = document.getElementById("app");
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.physicallyCorrectLights = true;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

// ── Scene ──────────────────────────────────────────────────
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x010104);
scene.fog = new THREE.FogExp2(0x020104, 0.0008);

// ── Camera ─────────────────────────────────────────────────
const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  0.1,
  1000
);
camera.position.set(0, 12, 40);

// ── Controls ───────────────────────────────────────────────
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.04;
controls.minDistance = 15;
controls.maxDistance = 80;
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

// ── Saturn Group (tilted) ──────────────────────────────────
const saturnGroup = new THREE.Group();
saturnGroup.rotation.z = SATURN_TILT;
scene.add(saturnGroup);

// ── Global State ───────────────────────────────────────────
const state = {
  showTitan: true,
  showRings: true,
  showClouds: true,
  showSmallMoons: true,
  rotationSpeed: 1.0,
};

// ═════════════════════════════════════════════════════════
//  1. SATURN SURFACE — Gas Giant PBR + Flowing Band Shader
// ═════════════════════════════════════════════════════════
function createSaturn() {
  const geometry = new THREE.SphereGeometry(SATURN_RADIUS, 128, 128);

  const albedoMap = loadTex("textures/saturn_surface.png", "srgb");
  albedoMap.wrapS = THREE.RepeatWrapping;
  albedoMap.wrapT = THREE.ClampToEdgeWrapping;

  const material = new THREE.MeshPhysicalMaterial({
    map: albedoMap,
    roughness: 0.85,
    metalness: 0.0,
    emissive: new THREE.Color(0x1a1000),
    emissiveIntensity: 0.08,
    clearcoat: 0.02,
    clearcoatRoughness: 0.9,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  // ── Gas band atmosphere shader ──────────────────────────────
  material.onBeforeCompile = (shader) => {
    shader.uniforms.time = { value: 0 };
    shader.uniforms.cloudIntensity = { value: 1.0 };

    // Inject simplex noise + time + cloud uniforms
    shader.fragmentShader =
      `
      uniform float time;
      uniform float cloudIntensity;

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

    // Replace map sampling with gas-band atmospheric flow
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `
      #ifdef USE_MAP
        vec2 distortedUv = vMapUv;

        // --- Seam protection mask ---
        float seam = smoothstep(0.0, 0.02, distortedUv.x) *
                     smoothstep(1.0, 0.98, distortedUv.x);
        float seamMask = min(seam, 1.0);

        // --- Horizontal jet streams (latitude-dependent east-west flow) ---
        float bandPattern = sin(distortedUv.y * 40.0);
        float bandFlow = bandPattern * 0.002 * sin(time * 0.3) * cloudIntensity;
        distortedUv.x += bandFlow * seamMask;

        // --- Slow differential rotation (equator faster than poles) ---
        float latFactor = 1.0 - abs(distortedUv.y - 0.5) * 2.0;
        distortedUv.x += latFactor * 0.0008 * time * cloudIntensity * seamMask;

        // --- Gentle turbulence ---
        float turb1 = snoise(vec2(distortedUv.x * 6.0 + time * 0.015, distortedUv.y * 30.0)) * 0.001;
        float turb2 = snoise(vec2(distortedUv.x * 12.0 + time * 0.008, distortedUv.y * 50.0)) * 0.0005;
        distortedUv.x += (turb1 + turb2) * cloudIntensity * seamMask;

        // Wrap UV
        distortedUv.x = fract(distortedUv.x);

        vec4 sampledDiffuseColor = texture2D(map, distortedUv);

        // --- Procedural atmospheric band enhancement ---
        // Main horizontal bands
        float bands = sin(distortedUv.y * 40.0) * 0.5 + 0.5;
        float fineBands = sin(distortedUv.y * 120.0) * 0.5 + 0.5;

        // Saturn band colors — pale yellow, beige, cream
        vec3 lightBand = vec3(0.95, 0.88, 0.65);   // Pale gold
        vec3 darkBand = vec3(0.75, 0.62, 0.42);     // Warm brown
        vec3 bandColor = mix(darkBand, lightBand, bands * 0.6 + fineBands * 0.15);

        // Blend procedural bands with texture (subtle overlay)
        float bandBlend = 0.15 * cloudIntensity;
        sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, bandColor, bandBlend);

        // --- Subtle atmospheric turbulence shimmer ---
        float shimmer = snoise(vec2(distortedUv.x * 8.0 + time * 0.02,
                                     distortedUv.y * 25.0 + time * 0.005)) * 0.02;
        sampledDiffuseColor.rgb += shimmer * cloudIntensity * vec3(0.9, 0.8, 0.5);

        // --- Warm tone shift ---
        sampledDiffuseColor.rgb += vec3(0.01, 0.005, -0.005) * cloudIntensity;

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
//  2. SATURN RINGS — Semi-transparent multi-band system
// ═════════════════════════════════════════════════════════
function createRings() {
  const geometry = new THREE.RingGeometry(RING_INNER, RING_OUTER, 256, 8);

  // Fix UVs so texture maps radially from inner to outer edge
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const dist = Math.sqrt(x * x + y * y);
    const t = (dist - RING_INNER) / (RING_OUTER - RING_INNER);
    const angle = Math.atan2(y, x);
    uv.setXY(i, t, angle / (Math.PI * 2) + 0.5);
  }

  const ringTexture = loadTex("textures/saturn_rings.png", "srgb");
  ringTexture.wrapS = THREE.ClampToEdgeWrapping;
  ringTexture.wrapT = THREE.RepeatWrapping;

  const material = new THREE.MeshPhysicalMaterial({
    map: ringTexture,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.85,
    roughness: 0.7,
    metalness: 0.05,
    depthWrite: false,
    emissive: new THREE.Color(0x0a0800),
    emissiveIntensity: 0.05,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2; // Flat ring plane
  mesh.receiveShadow = true;

  return mesh;
}

// ═════════════════════════════════════════════════════════
//  3. ATMOSPHERE — Thick warm golden glow
// ═════════════════════════════════════════════════════════
function createAtmosphere() {
  // --- Inner glow (strong limb haze) ---
  const innerGeo = new THREE.SphereGeometry(SATURN_RADIUS + 0.15, 128, 128);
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
        // Stronger glow than Mars — thick atmosphere
        float glow = pow(fresnel, 4.0);

        vec3 atmColor = vec3(1.0, 0.9, 0.6);
        float alpha = glow * 0.18;
        gl_FragColor = vec4(atmColor, alpha);
      }
    `,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
  });

  const innerMesh = new THREE.Mesh(innerGeo, innerMat);

  // --- Outer haze (visible golden edge glow) ---
  const outerGeo = new THREE.SphereGeometry(SATURN_RADIUS + 0.6, 64, 64);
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
        float haze = pow(fresnel, 5.0);
        vec3 hazeColor = vec3(1.0, 0.85, 0.5);
        gl_FragColor = vec4(hazeColor, haze * 0.12);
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
//  4. TITAN — Large orange moon
// ═════════════════════════════════════════════════════════
function createTitan() {
  const group = new THREE.Group();

  const geometry = new THREE.SphereGeometry(TITAN_RADIUS, 64, 64);

  // Procedural Titan texture — hazy orange
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  // Base orange-brown
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, "rgb(180, 120, 60)");
  grad.addColorStop(0.3, "rgb(200, 140, 70)");
  grad.addColorStop(0.5, "rgb(190, 130, 65)");
  grad.addColorStop(0.7, "rgb(170, 110, 55)");
  grad.addColorStop(1, "rgb(160, 100, 50)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Hazy cloud patterns
  for (let i = 0; i < 40; i++) {
    const cx = Math.random() * 256;
    const cy = Math.random() * 256;
    const r = 10 + Math.random() * 30;
    const alpha = 0.1 + Math.random() * 0.15;
    const rGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    rGrad.addColorStop(0, `rgba(220, 160, 80, ${alpha})`);
    rGrad.addColorStop(1, "rgba(220, 160, 80, 0)");
    ctx.fillStyle = rGrad;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  // Subtle horizontal banding (Titan's atmosphere)
  for (let y = 0; y < 256; y += 4) {
    ctx.fillStyle = `rgba(200, 140, 70, ${0.02 + Math.random() * 0.05})`;
    ctx.fillRect(0, y, 256, 2);
  }

  const titanTexture = new THREE.CanvasTexture(canvas);

  const material = new THREE.MeshPhysicalMaterial({
    map: titanTexture,
    roughness: 0.9,
    metalness: 0.0,
    emissive: new THREE.Color(0x1a0c00),
    emissiveIntensity: 0.08,
  });

  const moonMesh = new THREE.Mesh(geometry, material);
  moonMesh.castShadow = true;
  group.add(moonMesh);

  // Titan atmosphere glow
  const atmosGeo = new THREE.SphereGeometry(TITAN_RADIUS + 0.08, 32, 32);
  const atmosMat = new THREE.ShaderMaterial({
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
        float glow = pow(fresnel, 4.0);
        vec3 color = vec3(1.0, 0.7, 0.3);
        gl_FragColor = vec4(color, glow * 0.15);
      }
    `,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
  });
  const atmosMesh = new THREE.Mesh(atmosGeo, atmosMat);
  group.add(atmosMesh);

  return group;
}

// ═════════════════════════════════════════════════════════
//  5. SMALL MOONS — Rhea, Enceladus, Dione
// ═════════════════════════════════════════════════════════
function createSmallMoon(radius, colorBase) {
  const group = new THREE.Group();
  const geometry = new THREE.SphereGeometry(radius, 32, 32);

  // Subtle vertex displacement
  const posAttr = geometry.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    const jitter = 1.0 + (Math.random() - 0.5) * 0.08;
    posAttr.setXYZ(i, x * jitter, y * jitter, z * jitter);
  }
  geometry.computeVertexNormals();

  const material = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(...colorBase.map((c) => c / 255)),
    roughness: 0.92,
    metalness: 0.0,
    emissive: new THREE.Color(0x050505),
    emissiveIntensity: 0.1,
  });

  const moonMesh = new THREE.Mesh(geometry, material);
  moonMesh.castShadow = true;
  group.add(moonMesh);

  return group;
}

function createOrbitLine(orbitRadius, color) {
  const orbitCurve = new THREE.EllipseCurve(
    0, 0, orbitRadius, orbitRadius * 0.98, 0, Math.PI * 2, false, 0
  );
  const orbitPoints = orbitCurve.getPoints(128);
  const orbitGeo = new THREE.BufferGeometry().setFromPoints(orbitPoints);
  const orbitMat = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity: 0.08,
    depthWrite: false,
  });
  const orbitLine = new THREE.Line(orbitGeo, orbitMat);
  orbitLine.rotation.x = -Math.PI / 2;
  return orbitLine;
}

// ═════════════════════════════════════════════════════════
//  6. STARFIELD — Multi-layer parallax + twinkling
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
//  7. SPACE DUST — Warm cosmic dust
// ═════════════════════════════════════════════════════════
function createNebulaDust() {
  const count = 800;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  const palette = [
    [0.25, 0.2, 0.1],   // Warm amber
    [0.2, 0.15, 0.08],  // Deep gold
    [0.15, 0.12, 0.18], // Subtle purple
    [0.22, 0.18, 0.1],  // Dusty gold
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
//  8. LIGHTING — Warm golden Saturn sunlight
// ═════════════════════════════════════════════════════════
function createLighting() {
  // Warm golden sunlight — Saturn at ~10 AU
  const sunLight = new THREE.DirectionalLight(0xfff2d0, 2.2);
  sunLight.position.set(30, 8, 25);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 0.5;
  sunLight.shadow.camera.far = 80;
  sunLight.shadow.camera.left = -20;
  sunLight.shadow.camera.right = 20;
  sunLight.shadow.camera.top = 20;
  sunLight.shadow.camera.bottom = -20;
  sunLight.shadow.bias = -0.0005;

  // Soft warm ambient
  const ambientLight = new THREE.AmbientLight(0x443820, 0.12);

  // Subtle golden rim
  const rimLight = new THREE.DirectionalLight(0xccaa44, 0.2);
  rimLight.position.set(-20, 5, -20);

  // Soft warm fill
  const fillLight = new THREE.DirectionalLight(0x332200, 0.1);
  fillLight.position.set(0, -12, 8);

  return { sunLight, ambientLight, rimLight, fillLight };
}

// ═════════════════════════════════════════════════════════
//  9. SUN LENS FLARE (warm golden sprite)
// ═════════════════════════════════════════════════════════
function createSunSprite() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,255,230,1)");
  grad.addColorStop(0.1, "rgba(255,245,200,0.8)");
  grad.addColorStop(0.3, "rgba(255,210,100,0.3)");
  grad.addColorStop(1, "rgba(255,180,50,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.SpriteMaterial({
    map: tex,
    blending: THREE.AdditiveBlending,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.position.set(30, 8, 25);
  sprite.scale.set(4, 4, 1);
  return sprite;
}

// ═════════════════════════════════════════════════════════
//  ASSEMBLE SCENE
// ═════════════════════════════════════════════════════════

// Saturn surface
const saturn = createSaturn();
saturnGroup.add(saturn);

// Ring system
const rings = createRings();
saturnGroup.add(rings);

// Atmosphere glow
const atmosphere = createAtmosphere();
saturnGroup.add(atmosphere);

// Titan
const titanGroup = createTitan();
let titanAngle = 0;
titanGroup.position.set(TITAN_ORBIT_RADIUS, 0, 0);
const titanOrbit = createOrbitLine(TITAN_ORBIT_RADIUS, 0xaa6622);
saturnGroup.add(titanGroup);
saturnGroup.add(titanOrbit);

// Rhea
const rheaGroup = createSmallMoon(RHEA_RADIUS, [180, 175, 170]);
let rheaAngle = Math.PI * 0.5;
rheaGroup.position.set(RHEA_ORBIT_RADIUS, 0, 0);
const rheaOrbit = createOrbitLine(RHEA_ORBIT_RADIUS, 0x666655);
saturnGroup.add(rheaGroup);
saturnGroup.add(rheaOrbit);

// Enceladus
const enceladusGroup = createSmallMoon(ENCELADUS_RADIUS, [220, 225, 230]);
let enceladusAngle = Math.PI;
enceladusGroup.position.set(ENCELADUS_ORBIT_RADIUS, 0, 0);
const enceladusOrbit = createOrbitLine(ENCELADUS_ORBIT_RADIUS, 0x556666);
saturnGroup.add(enceladusGroup);
saturnGroup.add(enceladusOrbit);

// Dione
const dioneGroup = createSmallMoon(DIONE_RADIUS, [190, 185, 180]);
let dioneAngle = Math.PI * 1.5;
dioneGroup.position.set(DIONE_ORBIT_RADIUS, 0, 0);
const dioneOrbit = createOrbitLine(DIONE_ORBIT_RADIUS, 0x665555);
saturnGroup.add(dioneGroup);
saturnGroup.add(dioneOrbit);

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

  // ── Saturn rotation (~10.7 hour day, much faster than Earth) ──
  saturn.rotation.y += delta * 0.25 * speed;

  // ── Gas band shader time ──
  if (saturn.userData.shader) {
    saturn.userData.shader.uniforms.time.value += delta * speed;
    saturn.userData.shader.uniforms.cloudIntensity.value = state.showClouds ? 1.0 : 0.0;
  }

  // ── Rings visibility & subtle shimmer ──
  rings.visible = state.showRings;

  // ── Titan orbit ──
  titanGroup.visible = state.showTitan;
  titanOrbit.visible = state.showTitan;
  if (state.showTitan) {
    titanAngle += delta * TITAN_ORBIT_SPEED * speed;
    titanGroup.position.x = Math.cos(titanAngle) * TITAN_ORBIT_RADIUS;
    titanGroup.position.z = Math.sin(titanAngle) * TITAN_ORBIT_RADIUS * 0.98;
    titanGroup.position.y = Math.sin(titanAngle * 0.3) * 0.3;
    titanGroup.children[0].rotation.y += delta * 0.04;
  }

  // ── Small moons orbit ──
  const showSmall = state.showSmallMoons;
  rheaGroup.visible = showSmall;
  rheaOrbit.visible = showSmall;
  enceladusGroup.visible = showSmall;
  enceladusOrbit.visible = showSmall;
  dioneGroup.visible = showSmall;
  dioneOrbit.visible = showSmall;

  if (showSmall) {
    // Rhea
    rheaAngle += delta * RHEA_ORBIT_SPEED * speed;
    rheaGroup.position.x = Math.cos(rheaAngle) * RHEA_ORBIT_RADIUS;
    rheaGroup.position.z = Math.sin(rheaAngle) * RHEA_ORBIT_RADIUS * 0.98;
    rheaGroup.position.y = Math.sin(rheaAngle * 0.4) * 0.15;
    rheaGroup.children[0].rotation.y += delta * 0.06;

    // Enceladus
    enceladusAngle += delta * ENCELADUS_ORBIT_SPEED * speed;
    enceladusGroup.position.x = Math.cos(enceladusAngle) * ENCELADUS_ORBIT_RADIUS;
    enceladusGroup.position.z = Math.sin(enceladusAngle) * ENCELADUS_ORBIT_RADIUS * 0.98;
    enceladusGroup.position.y = Math.sin(enceladusAngle * 0.5) * 0.1;
    enceladusGroup.children[0].rotation.y += delta * 0.08;

    // Dione
    dioneAngle += delta * DIONE_ORBIT_SPEED * speed;
    dioneGroup.position.x = Math.cos(dioneAngle) * DIONE_ORBIT_RADIUS;
    dioneGroup.position.z = Math.sin(dioneAngle) * DIONE_ORBIT_RADIUS * 0.98;
    dioneGroup.position.y = Math.sin(dioneAngle * 0.35) * 0.12;
    dioneGroup.children[0].rotation.y += delta * 0.07;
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

// ── Saturn Info Panel ──
const saturnBtn = document.getElementById("saturnBtn");
const saturnPanel = document.getElementById("saturnPanel");
const closePanel = document.getElementById("closePanel");

saturnBtn.addEventListener("click", () => {
  saturnPanel.classList.add("visible");
});

closePanel.addEventListener("click", () => {
  saturnPanel.classList.remove("visible");
});

saturnPanel.addEventListener("click", (e) => {
  if (e.target === saturnPanel) {
    saturnPanel.classList.remove("visible");
  }
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    saturnPanel.classList.remove("visible");
  }
});

// ── Control Bar Interactions ──
const toggleTitanBtn = document.getElementById("toggleTitan");
const toggleRingsBtn = document.getElementById("toggleRings");
const toggleCloudsBtn = document.getElementById("toggleClouds");
const toggleMoonsBtn = document.getElementById("toggleMoons");
const speedSlider = document.getElementById("speedSlider");
const speedValue = document.getElementById("speedValue");

if (toggleTitanBtn) {
  toggleTitanBtn.addEventListener("click", () => {
    state.showTitan = !state.showTitan;
    toggleTitanBtn.classList.toggle("active", state.showTitan);
    toggleTitanBtn.textContent = state.showTitan ? "◉ Titan" : "○ Titan";
  });
}

if (toggleRingsBtn) {
  toggleRingsBtn.addEventListener("click", () => {
    state.showRings = !state.showRings;
    toggleRingsBtn.classList.toggle("active", state.showRings);
    toggleRingsBtn.textContent = state.showRings ? "◉ Rings" : "○ Rings";
  });
}

if (toggleCloudsBtn) {
  toggleCloudsBtn.addEventListener("click", () => {
    state.showClouds = !state.showClouds;
    toggleCloudsBtn.classList.toggle("active", state.showClouds);
    toggleCloudsBtn.textContent = state.showClouds ? "◉ Clouds" : "○ Clouds";
  });
}

if (toggleMoonsBtn) {
  toggleMoonsBtn.addEventListener("click", () => {
    state.showSmallMoons = !state.showSmallMoons;
    toggleMoonsBtn.classList.toggle("active", state.showSmallMoons);
    toggleMoonsBtn.textContent = state.showSmallMoons ? "◉ Moons" : "○ Moons";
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
        target = new THREE.Vector3(0, 5, 40);
        break;
      case "top":
        target = new THREE.Vector3(0, 45, 0.1);
        break;
      case "rings":
        target = new THREE.Vector3(25, 2, 20);
        break;
      case "titan":
        target = new THREE.Vector3(10, 8, 25);
        break;
      default:
        target = new THREE.Vector3(0, 12, 40);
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
