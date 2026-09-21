import * as THREE from 'three';
import { CONFIG } from './config.js';

const { riverHalf, length } = CONFIG;

export function createWorld(renderer) {
  const scene = new THREE.Scene();

  // 노을 하늘은 셰이더 대신 캔버스 그라디언트 텍스처로 만든다 (구현이 단순하고 비용이 거의 없다)
  const sky = document.createElement('canvas');
  sky.width = 2; sky.height = 256;
  const g = sky.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#2E3160');
  grad.addColorStop(0.55, '#8A5A7A');
  grad.addColorStop(1, '#E8A87C');
  g.fillStyle = grad; g.fillRect(0, 0, 2, 256);
  const skyTex = new THREE.CanvasTexture(sky);
  skyTex.colorSpace = THREE.SRGBColorSpace; // r152+ 색 관리에서 색이 바래지 않도록 지정
  scene.background = skyTex;
  scene.fog = new THREE.Fog('#C98A80', 18, 75); // 먼 곳의 생성 지점을 안개로 가려 오브젝트가 튀어나오는 느낌을 없앤다

  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 200);
  camera.position.set(0, 4.5, 7);
  camera.lookAt(0, 0, -6);

  // r155+ 물리 기반 조명 단위 기준이라 r128 시절 값에 π를 곱해 밝기를 맞췄다
  scene.add(new THREE.HemisphereLight('#FFD9B0', '#2E3160', 0.95 * Math.PI));
  const sun = new THREE.DirectionalLight('#FFB88A', 0.9 * Math.PI);
  sun.position.set(-6, 8, -12); // 역광으로 두어 노을 분위기를 낸다
  scene.add(sun);

  // 수면: 정점을 매 프레임 흔들기 위해 원래 좌표를 보관한다
  const waterGeo = new THREE.PlaneGeometry(riverHalf * 2 + 2, length, 18, 60);
  waterGeo.rotateX(-Math.PI / 2);
  const base = waterGeo.attributes.position.array.slice();
  const water = new THREE.Mesh(
    waterGeo,
    new THREE.MeshStandardMaterial({ color: '#2F6B7A', flatShading: true, roughness: 0.35, metalness: 0.15 }),
  );
  water.position.z = -length / 2 + 8;
  scene.add(water);

  // 강둑
  const bankMat = new THREE.MeshStandardMaterial({ color: '#4A5A3F', flatShading: true });
  for (const s of [-1, 1]) {
    const bank = new THREE.Mesh(new THREE.BoxGeometry(20, 1, length), bankMat);
    bank.position.set(s * (riverHalf + 11), 0, -length / 2 + 8);
    scene.add(bank);
  }

  // 나무: 속도감을 주는 배경. 생성/삭제 대신 뒤로 되돌려 재활용한다
  const treeMats = ['#3E4E3A', '#5A6B45', '#6B5A4A'].map(c => new THREE.MeshStandardMaterial({ color: c, flatShading: true }));
  const trees = [];
  for (let i = 0; i < 40; i++) {
    const h = 1.5 + Math.random() * 2;
    const tree = new THREE.Mesh(new THREE.ConeGeometry(0.5 + Math.random() * 0.4, h, 5), treeMats[i % 3]);
    const side = i % 2 ? 1 : -1;
    tree.position.set(side * (riverHalf + 1.8 + Math.random() * 6), 0.5 + h / 2, 8 - Math.random() * length);
    scene.add(tree);
    trees.push(tree);
  }

  let flow = 0;
  function update(dt, t, velocity) {
    flow += velocity * dt;
    const p = waterGeo.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) {
      const x = base[i];
      const z = base[i + 2] - flow; // 흐름만큼 위상을 밀어 물결이 배 쪽으로 다가오게 한다
      p[i + 1] = Math.sin(x * 0.9 + t * 1.3) * 0.08 + Math.sin(z * 0.45) * 0.12;
    }
    waterGeo.attributes.position.needsUpdate = true;
    waterGeo.computeVertexNormals();

    for (const tree of trees) {
      tree.position.z += velocity * dt;
      if (tree.position.z > CONFIG.despawnZ) tree.position.z -= length;
    }
  }

  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  }

  return { scene, camera, update, resize };
}
