import * as THREE from 'three';
import { CONFIG } from './config.js';
import { BIOMES, buildBiomeModels, createDragon } from './biomes.js';
import { createSky } from './sky.js';

const { riverHalf, length, biome: { length: biomeLength, blend, lookAhead } } = CONFIG;
const { smoothstep, lerp, euclideanModulo } = THREE.MathUtils;
const pick = list => list[Math.floor(Math.random() * list.length)];
const rand = (a, b) => a + Math.random() * (b - a);

// 분위기 값은 색과 숫자로 나눠 두 지역 사이를 한꺼번에 보간한다
const COLOR_KEYS = ['top', 'mid', 'fog', 'water', 'waterGlow', 'hemiSky', 'hemiGround', 'light', 'disc', 'particle', 'dragonColor'];
const NUMBER_KEYS = ['lightPower', 'discSize', 'stars', 'aurora', 'clouds', 'particleSize', 'dragon'];
const palettes = BIOMES.map(b => ({
  ...b,
  ...Object.fromEntries(COLOR_KEYS.map(k => [k, new THREE.Color(b[k])])),
  ground: b.ground.map(c => new THREE.Color(c)),
}));

const biomeAt = d => euclideanModulo(Math.floor(d / biomeLength), BIOMES.length);

// 거리 d에서의 지역과, 다음 지역으로 넘어가는 비율 k
function mixAt(d, width) {
  const from = biomeAt(d);
  const local = euclideanModulo(d, biomeLength);
  return { from, to: (from + 1) % BIOMES.length, k: smoothstep(local, biomeLength - width, biomeLength) };
}

// 강가는 낮고 멀어질수록 솟는 지형. 소품을 땅에 붙일 때도 같은 함수를 쓴다
function groundHeight(x, d) {
  const ax = Math.abs(x);
  const m = mixAt(d, 30);
  const hills = lerp(palettes[m.from].hills, palettes[m.to].hills, m.k);
  const wave = 0.55 + 0.3 * Math.sin(d * 0.09 + x * 0.13) + 0.15 * Math.sin(d * 0.23 - x * 0.31);
  return -0.5 + smoothstep(ax, 4.9, 6.6) * 1 + smoothstep(ax, 8, 32) * hills * wave;
}

export function createWorld(renderer) {
  const scene = new THREE.Scene();
  // 안개의 끝을 장애물 생성 지점에 맞춰 갑자기 튀어나오는 느낌을 없앤다
  scene.fog = new THREE.Fog('#000000', 24, 78);

  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 400);
  camera.position.set(0, 4.5, 7);

  const hemi = new THREE.HemisphereLight('#FFFFFF', '#FFFFFF', 0.95 * Math.PI);
  const keyLight = new THREE.DirectionalLight('#FFFFFF', 1);
  keyLight.position.set(-8, 14, 4);
  scene.add(hemi, keyLight);

  const sky = createSky();
  scene.add(sky.mesh);

  // 수면
  const waterGeometry = new THREE.PlaneGeometry(riverHalf * 2 + 4, length, 24, 72);
  waterGeometry.rotateX(-Math.PI / 2);
  const base = waterGeometry.attributes.position.array.slice();
  const waterMaterial = new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.3, metalness: 0.12, emissiveIntensity: 0.5 });
  // 기본 재질의 조명·안개는 그대로 쓰고 물결 줄무늬와 강가 물거품만 셰이더에 끼워 넣는다
  const waterUniforms = { uFlow: { value: 0 }, uTime: { value: 0 } };
  waterMaterial.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, waterUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vRiver;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRiver = position.xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vRiver;
        uniform float uFlow, uTime;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 r = vec2(vRiver.x, vRiver.y - uFlow);
        float warp = sin(r.y * 0.7 + uTime * 0.6) * 0.5 + sin(r.x * 1.7 + r.y * 0.35) * 0.6;
        float band = sin(r.y * 2.1 + warp * 2.2 + sin(r.x * 2.3 - uTime * 0.5));
        float gaps = smoothstep(0.1, 0.7, sin(r.x * 1.9 + r.y * 0.53 + warp));
        float ripple = smoothstep(0.86, 0.97, band) * gaps;
        float shore = abs(vRiver.x) + sin(r.y * 1.3 + uTime) * 0.12 + sin(r.y * 3.1 - uTime * 0.7) * 0.07;
        float foam = smoothstep(5.0, 5.12, shore);
        diffuseColor.rgb *= 0.8 + 0.25 * smoothstep(1.0, 5.0, abs(vRiver.x)); // 가운데가 깊어 보이게
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), ripple * 0.22 + foam * 0.5);`);
  };
  const water = new THREE.Mesh(waterGeometry, waterMaterial);
  water.position.z = -length / 2 + 8;
  water.frustumCulled = false;
  scene.add(water);

  // 지형: 한 칸만큼 흘러갈 때마다 다시 계산하고 그 사이에는 메시만 옮긴다
  const cell = 4;
  const rows = 33;
  const columns = [4.9, 6.2, 7.6, 10, 13, 17, 23, 32, 50, 90];
  const terrainMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, side: THREE.DoubleSide });
  const terrains = [-1, 1].map(side => {
    const geometry = new THREE.BufferGeometry();
    const count = rows * columns.length;
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    const index = [];
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < columns.length - 1; c++) {
        const a = r * columns.length + c;
        const b = a + columns.length;
        index.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    geometry.setIndex(index);
    const mesh = new THREE.Mesh(geometry, terrainMaterial);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { side, mesh };
  });

  const tint = new THREE.Color();
  const tintNext = new THREE.Color();
  let terrainStep = null;
  function updateTerrain() {
    const step = Math.floor(flow / cell);
    for (const { mesh } of terrains) mesh.position.z = flow - step * cell;
    if (step === terrainStep) return;
    terrainStep = step;
    for (const { side, mesh } of terrains) {
      const { position, color } = mesh.geometry.attributes;
      for (let r = 0; r < rows; r++) {
        const z = 12 - r * cell;
        const d = step * cell - z;
        const m = mixAt(d, 16);
        for (let c = 0; c < columns.length; c++) {
          const i = r * columns.length + c;
          const x = side * columns[c];
          // 위치에서 나온 값이라 다시 계산해도 같은 땅은 같은 모양을 유지한다
          const grain = euclideanModulo(Math.sin(d * 12.9898 + x * 78.233) * 43758.5453, 1);
          position.setXYZ(i, x, groundHeight(x, d) + (c > 1 ? (grain - 0.5) * 0.35 : 0), z);
          const a = palettes[m.from].ground;
          const b = palettes[m.to].ground;
          tint.lerpColors(a[0], a[1], grain).lerp(tintNext.lerpColors(b[0], b[1], grain), m.k);
          color.setXYZ(i, tint.r, tint.g, tint.b);
        }
      }
      position.needsUpdate = true;
      color.needsUpdate = true;
    }
  }

  // 소품 슬롯: 메시는 재활용하고, 뒤로 되돌릴 때 그 거리의 지역에 맞는 모양으로 갈아 끼운다
  const models = buildBiomeModels();
  const matte = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  const slots = [];
  function addSlot(kind, z, loop, place) {
    const group = new THREE.Group();
    const slot = { kind, loop, place, group, matte: new THREE.Mesh(undefined, matte), glow: new THREE.Mesh(undefined, glow), startZ: z, baseY: 0, phase: Math.random() * 6 };
    group.add(slot.matte, slot.glow);
    scene.add(group);
    slots.push(slot);
  }
  function dress(slot) {
    const d = flow - slot.group.position.z;
    const model = pick(models[biomeAt(d)][slot.kind]);
    for (const layer of ['matte', 'glow']) {
      slot[layer].visible = !!model[layer];
      if (model[layer]) slot[layer].geometry = model[layer];
    }
    slot.place(slot.group, d);
    slot.baseY = slot.group.position.y;
  }

  const placeProp = (side, near, far, minScale, maxScale) => (group, d) => {
    group.position.x = side * rand(near, far);
    group.position.y = groundHeight(group.position.x, d) - 0.15;
    group.rotation.y = rand(-0.6, 0.6); // 문·창문·두개골의 앞면이 카메라를 보도록 조금만 돌린다
    group.scale.setScalar(rand(minScale, maxScale));
  };
  for (let i = 0; i < 48; i++) {
    const side = i % 2 ? 1 : -1;
    const z = 8 - ((i + Math.random()) / 48) * length;
    const front = i % 4 < 2;
    addSlot('props', z, length, front ? placeProp(side, 7, 9.5, 0.6, 0.95) : placeProp(side, 11, 24, 1.2, 2.1));
  }
  addSlot('gate', -62, length, () => {});
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? 1 : -1;
    addSlot('air', -6 - i * 15, length, group => {
      group.position.x = side * rand(12, 30);
      group.position.y = rand(8, 14);
      group.rotation.y = rand(-0.5, 0.5);
      group.scale.setScalar(rand(0.7, 1.4));
    });
  }

  // 지평선의 상징물: 지역이 바뀌면 지평선 아래로 가라앉고 다음 것이 떠오른다
  const farMatte = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, fog: false });
  const farGlow = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  const landmarks = models.map(({ landmark }) => {
    const group = new THREE.Group();
    if (landmark.matte) group.add(new THREE.Mesh(landmark.matte, farMatte));
    if (landmark.glow) group.add(new THREE.Mesh(landmark.glow, farGlow));
    group.position.set(20, 0, -160);
    scene.add(group);
    return group;
  });

  const { dragon, material: dragonMaterial, wings } = createDragon();
  scene.add(dragon);

  // 반딧불·꽃잎·불티·눈: 같은 입자를 지역마다 색과 바람만 바꿔 쓴다
  const dot = document.createElement('canvas');
  dot.width = dot.height = 32;
  const ctx = dot.getContext('2d');
  const soft = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  soft.addColorStop(0, 'rgba(255,255,255,1)');
  soft.addColorStop(0.4, 'rgba(255,255,255,.8)');
  soft.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = soft;
  ctx.fillRect(0, 0, 32, 32);
  const particleGeometry = new THREE.BufferGeometry();
  const particlePositions = new Float32Array(280 * 3);
  for (let i = 0; i < particlePositions.length; i += 3) {
    particlePositions[i] = rand(-18, 18);
    particlePositions[i + 1] = rand(0, 12);
    particlePositions[i + 2] = rand(-50, 4);
  }
  particleGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
  const particleMaterial = new THREE.PointsMaterial({ map: new THREE.CanvasTexture(dot), transparent: true, depthWrite: false });
  const particles = new THREE.Points(particleGeometry, particleMaterial);
  particles.frustumCulled = false;
  scene.add(particles);

  const mood = Object.fromEntries(COLOR_KEYS.map(k => [k, new THREE.Color()]));
  mood.wind = [0, 0];
  function updateMood(t) {
    const { from, to, k } = mixAt(flow + lookAhead, blend);
    const a = palettes[from];
    const b = palettes[to];
    for (const key of COLOR_KEYS) mood[key].lerpColors(a[key], b[key], k);
    for (const key of NUMBER_KEYS) mood[key] = lerp(a[key], b[key], k);
    mood.wind[0] = lerp(a.wind[0], b.wind[0], k);
    mood.wind[1] = lerp(a.wind[1], b.wind[1], k);

    const u = sky.uniforms;
    u.top.value.copy(mood.top);
    u.mid.value.copy(mood.mid);
    u.fogColor.value.copy(mood.fog);
    u.disc.value.copy(mood.disc);
    for (const key of ['discSize', 'stars', 'aurora', 'clouds']) u[key].value = mood[key];
    u.time.value = t;

    scene.fog.color.copy(mood.fog);
    hemi.color.copy(mood.hemiSky);
    hemi.groundColor.copy(mood.hemiGround);
    keyLight.color.copy(mood.light);
    keyLight.intensity = mood.lightPower * Math.PI;
    waterMaterial.color.copy(mood.water);
    waterMaterial.emissive.copy(mood.waterGlow);
    particleMaterial.color.copy(mood.particle);
    particleMaterial.size = mood.particleSize;
    glow.color.setScalar(0.92 + Math.sin(t * 2) * 0.08);

    landmarks.forEach((group, i) => {
      const weight = i === from ? 1 - k : i === to ? k : 0;
      group.visible = weight > 0.01;
      group.position.y = -2 - (1 - weight) * 60;
    });

    dragonMaterial.color.copy(mood.dragonColor);
    dragon.visible = mood.dragon > 0.01;
    const a1 = t * 0.32;
    dragon.position.set(Math.sin(a1) * 20, 14 + Math.sin(t * 0.8) * 1.2 + (1 - mood.dragon) * 30, -48 + Math.cos(a1) * 10);
    dragon.rotation.y = a1; // 원을 그리는 진행 방향과 일치한다
    for (const { wing, side } of wings) wing.rotation.x = -side * (0.15 + Math.sin(t * 4.5) * 0.55);
  }

  let flow = 0;
  function reset(distance = 0) {
    flow = distance;
    terrainStep = null;
    for (const slot of slots) {
      slot.group.position.z = slot.startZ;
      dress(slot);
    }
  }

  function update(dt, t, velocity) {
    const move = velocity * dt;
    flow += move;

    const p = waterGeometry.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) {
      const x = base[i];
      const z = base[i + 2] - flow; // 흐름만큼 위상을 밀어 물결이 배 쪽으로 다가오게 한다
      p[i + 1] = Math.sin(x * 0.9 + t * 1.3) * 0.08
        + Math.sin(z * 0.45 + t * 0.7) * 0.12
        + Math.cos((x + z) * 0.32 + t) * 0.035;
    }
    waterGeometry.attributes.position.needsUpdate = true;
    waterUniforms.uFlow.value = flow;
    waterUniforms.uTime.value = t;

    updateTerrain();
    updateMood(t);

    for (const slot of slots) {
      const { position } = slot.group;
      position.z += move;
      if (position.z > CONFIG.despawnZ) {
        position.z -= slot.loop;
        dress(slot);
      }
      if (slot.kind === 'air') position.y = slot.baseY + Math.sin(t * 0.6 + slot.phase) * 0.4;
    }

    for (let i = 0; i < particlePositions.length; i += 3) {
      const sway = Math.sin(t * 1.3 + i) * 0.4;
      particlePositions[i] = euclideanModulo(particlePositions[i] + (mood.wind[0] + sway) * dt + 18, 36) - 18;
      particlePositions[i + 1] = euclideanModulo(particlePositions[i + 1] + mood.wind[1] * dt, 12);
      particlePositions[i + 2] = euclideanModulo(particlePositions[i + 2] + move + 50, 54) - 50;
    }
    particleGeometry.attributes.position.needsUpdate = true;
  }

  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  }

  reset();
  return { scene, camera, update, resize, reset, biomeAtZ: z => biomeAt(flow - z) };
}
