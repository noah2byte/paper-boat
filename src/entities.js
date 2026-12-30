import * as THREE from 'three';
import { CONFIG } from './config.js';
import { BIOMES } from './biomes.js';

const { riverHalf } = CONFIG;

export function createBoat() {
  const paper = new THREE.MeshStandardMaterial({ color: '#F7F4EC', flatShading: true, roughness: 0.9 });
  const boat = new THREE.Group();

  // 4각 원뿔대를 늘려 선체 모양을 낸다 (모델 파일 없이 기본 도형만 쓰기 위함)
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.22, 0.35, 4, 1), paper);
  hull.rotation.y = Math.PI / 4;
  hull.scale.set(0.7, 1, 1.7);

  const sail = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.85, 3), paper);
  sail.scale.z = 0.25;
  sail.position.y = 0.55;

  boat.add(hull, sail);
  boat.position.y = 0.2;
  return boat;
}

// 지오메트리를 공유해 오브젝트가 많아져도 GPU 버퍼가 늘지 않게 한다. 크기 차이는 scale로 준다
const rockGeo = new THREE.DodecahedronGeometry(1, 0);
// 지역마다 물색과 대비되는 바위색을 써서 장애물이 항상 눈에 띄게 한다
const rockMats = BIOMES.map(b => new THREE.MeshStandardMaterial({ color: b.rock, flatShading: true, roughness: 1 }));
const lanternGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.4, 6);
const lanternMat = new THREE.MeshStandardMaterial({ color: '#FFC857', emissive: '#FF9F1C', emissiveIntensity: 0.9 });

export class Obstacles {
  constructor(scene) {
    this.scene = scene;
    this.rocks = [];
    this.lanterns = [];
  }

  clear() {
    for (const o of [...this.rocks, ...this.lanterns]) this.scene.remove(o);
    this.rocks = [];
    this.lanterns = [];
  }

  spawnRow(z, biome) {
    const { doubleRockChance, lanternChance } = CONFIG.spawn;
    const count = Math.random() < doubleRockChance ? 2 : 1;
    const usedX = [];

    for (let i = 0; i < count; i++) {
      const r = 0.45 + Math.random() * 0.5;
      const x = (Math.random() * 2 - 1) * riverHalf;
      const rock = new THREE.Mesh(rockGeo, rockMats[biome]);
      rock.scale.setScalar(r);
      rock.position.set(x, r * 0.25, z);
      rock.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      rock.userData.r = r;
      this.scene.add(rock);
      this.rocks.push(rock);
      usedX.push(x);
    }

    if (Math.random() < lanternChance) {
      // 바위와 겹친 등불은 먹으려다 죽는 억울한 상황을 만들므로 떨어진 위치를 고른다
      let x, tries = 0;
      do {
        x = (Math.random() * 2 - 1) * (riverHalf - 0.3);
      } while (usedX.some(u => Math.abs(u - x) < 1.5) && ++tries < 10);
      const lantern = new THREE.Mesh(lanternGeo, lanternMat);
      lantern.position.set(x, 0.45, z - 3);
      this.scene.add(lantern);
      this.lanterns.push(lantern);
    }
  }

  // 반환값: { hit: 바위 충돌 여부, collected: 이번 프레임에 먹은 등불 수 }
  update(dt, t, speed, boatX) {
    const { boatRadius, lanternRadius } = CONFIG.hit;
    let hit = false;
    let collected = 0;

    this.rocks = this.rocks.filter(rock => {
      rock.position.z += speed * dt;
      if (Math.hypot(rock.position.x - boatX, rock.position.z) < rock.userData.r + boatRadius) hit = true;
      return this.#keep(rock);
    });

    this.lanterns = this.lanterns.filter(l => {
      l.position.z += speed * dt;
      l.position.y = 0.45 + Math.sin(t * 3 + l.position.x) * 0.08;
      l.rotation.y += dt;
      if (Math.hypot(l.position.x - boatX, l.position.z) < lanternRadius) {
        collected++;
        this.scene.remove(l);
        return false;
      }
      return this.#keep(l);
    });

    return { hit, collected };
  }

  #keep(obj) {
    if (obj.position.z > CONFIG.despawnZ) {
      this.scene.remove(obj);
      return false;
    }
    return true;
  }
}
