import * as THREE from 'three';
import './style.css';
import { CONFIG } from './config.js';
import { createWorld } from './world.js';
import { BIOMES } from './biomes.js';
import { createBoat, Obstacles } from './entities.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); // 고해상도 모바일에서 픽셀 수 폭증을 막는다
renderer.setSize(innerWidth, innerHeight);
document.body.prepend(renderer.domElement);

const world = createWorld(renderer);
const { scene, camera } = world;
const boat = createBoat();
scene.add(boat);
const obstacles = new Obstacles(scene);

const $ = id => document.getElementById(id);
const state = { running: false, speed: 0, dist: 0, count: 0, spawnT: 0, targetX: 0, best: 0, biome: -1 };

// 사파리 비공개 모드 등에서 localStorage가 예외를 던질 수 있어 감싼다
try { state.best = Number(localStorage.getItem(CONFIG.bestKey)) || 0; } catch { /* 기록 없이 진행 */ }

const score = () => Math.floor(state.dist) + state.count * CONFIG.lanternScore;

// 입력
const keys = {};
// 블로그 글에 iframe으로 넣으면 방향키가 바깥 페이지까지 스크롤시키므로 기본 동작을 막는다
const GAME_KEYS = new Set(['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' ']);
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (GAME_KEYS.has(k)) e.preventDefault();
  keys[k] = true;
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
// 화면 가로 위치를 강 폭에 1:1로 매핑한다. 상대 드래그보다 직관적이라 모바일에서 조작이 쉽다
const steer = e => { if (state.running) state.targetX = (e.clientX / innerWidth * 2 - 1) * CONFIG.riverHalf; };
addEventListener('pointerdown', steer);
addEventListener('pointermove', e => { if (e.buttons || e.pointerType === 'touch') steer(e); });

// 개발 서버에서는 ?biome=0~4 로 원하는 지역부터 시작해 바로 확인할 수 있다
const startDistance = import.meta.env.DEV
  ? (Number(new URLSearchParams(location.search).get('biome')) || 0) * CONFIG.biome.length
  : 0;
world.reset(startDistance);

function showBiome(index) {
  state.biome = index;
  const el = $('biome');
  el.textContent = BIOMES[index].name;
  el.classList.remove('show');
  void el.offsetWidth; // 리플로를 일으켜 같은 애니메이션을 다시 재생한다
  el.classList.add('show');
}

function start() {
  obstacles.clear();
  world.reset(startDistance);
  Object.assign(state, { running: true, speed: CONFIG.speed.start, dist: 0, count: 0, spawnT: 0, targetX: 0 });
  boat.position.x = 0;
  // 시작 직후 강이 텅 비어 보이지 않도록 미리 몇 줄 깔아둔다
  for (let z = -25; z > CONFIG.spawnZ; z -= 12) obstacles.spawnRow(z, world.biomeAtZ(z));
  showBiome(world.biomeAtZ(0));
  $('start').classList.add('hidden');
  $('over').classList.add('hidden');
  $('hud').classList.remove('hidden');
}

function end() {
  state.running = false;
  const s = score();
  if (s > state.best) {
    state.best = s;
    try { localStorage.setItem(CONFIG.bestKey, String(s)); } catch { /* 저장 실패는 무시 */ }
  }
  $('result').innerHTML = `점수 ${s}점<br>최고 기록 ${state.best}점`;
  $('over').classList.remove('hidden');
  $('retryBtn').focus();
}

$('startBtn').addEventListener('click', start);
$('retryBtn').addEventListener('click', start);

function updateGame(dt, t) {
  const { speed: sp, spawn, steer: st, riverHalf, spawnZ } = CONFIG;
  state.speed = Math.min(sp.max, state.speed + sp.accel * dt);
  state.dist += state.speed * dt;

  if (keys.arrowleft || keys.a) state.targetX -= st.keySpeed * dt;
  if (keys.arrowright || keys.d) state.targetX += st.keySpeed * dt;
  state.targetX = THREE.MathUtils.clamp(state.targetX, -riverHalf, riverHalf);

  // 속도가 오를수록 생성 간격을 줄여 난이도를 자연스럽게 올린다
  state.spawnT -= dt;
  if (state.spawnT <= 0) {
    obstacles.spawnRow(spawnZ, world.biomeAtZ(spawnZ));
    state.spawnT = Math.max(spawn.minInterval, spawn.base - state.speed * spawn.speedFactor);
  }

  const biome = world.biomeAtZ(0);
  if (biome !== state.biome) showBiome(biome);

  const { hit, collected } = obstacles.update(dt, t, state.speed, boat.position.x);
  state.count += collected;
  if (hit) end();

  $('score').textContent = `${score()}점`;
  $('lanterns').textContent = `등불 ${state.count}개`;
}

function updateBoat(dt, t) {
  const prevX = boat.position.x;
  // 목표 위치로 지수 감쇠 보간해 조작이 부드럽게 느껴지게 한다
  boat.position.x += (state.targetX - boat.position.x) * Math.min(1, dt * CONFIG.steer.follow);
  boat.rotation.z = -(boat.position.x - prevX) / Math.max(dt, 0.001) * 0.04; // 이동 방향으로 기울인다
  boat.rotation.x = Math.sin(t * 2.2) * 0.05;
  boat.position.y = 0.2 + Math.sin(t * 2.2) * 0.05;
  camera.position.x = boat.position.x * 0.3; // 카메라가 살짝 따라가 좌우 움직임에 깊이감을 준다
  camera.lookAt(boat.position.x * 0.3, 1.6, -6); // 하늘과 지평선이 충분히 보이는 각도
}

const clock = new THREE.Clock();
let t = 0;
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05); // 탭 전환 후 큰 dt로 바위를 뚫고 지나가는 것을 막는다
  t += dt;
  world.update(dt, t, state.running ? state.speed : CONFIG.speed.idle);
  if (state.running) updateGame(dt, t);
  updateBoat(dt, t);
  renderer.render(scene, camera);
});

addEventListener('resize', world.resize);
