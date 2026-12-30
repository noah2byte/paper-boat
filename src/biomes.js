import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// 지역(바이옴)의 색·분위기와 소품 모양을 모은 파일. 지역을 추가하려면 BIOMES에 항목 하나만 더하면 된다

const rand = (a, b) => a + Math.random() * (b - a);
const G = {
  cyl: (top, bottom, h, n = 6) => new THREE.CylinderGeometry(top, bottom, h, n),
  cone: (r, h, n = 6) => new THREE.ConeGeometry(r, h, n),
  box: (x, y, z) => new THREE.BoxGeometry(x, y, z),
  blob: (r, detail = 1) => new THREE.IcosahedronGeometry(r, detail),
  gem: r => new THREE.OctahedronGeometry(r, 0),
  dome: (r, n = 9) => new THREE.SphereGeometry(r, n, 4, 0, Math.PI * 2, 0, Math.PI / 2),
  arch: (r, tube, n = 12) => new THREE.TorusGeometry(r, tube, 5, n, Math.PI),
};

// 도형 하나를 배치하고 면마다 밝기를 조금씩 달리 칠한다 (종이를 접은 듯한 질감)
function part(geometry, color, { at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], glow = false } = {}) {
  const geo = geometry.index ? geometry.toNonIndexed() : geometry;
  geo.deleteAttribute('uv');
  geo.applyMatrix4(new THREE.Matrix4().compose(
    new THREE.Vector3(...at),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
    new THREE.Vector3(...scale),
  ));
  const c = new THREE.Color(color);
  const colors = new Float32Array(geo.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 9) {
    const shade = rand(0.82, 1.15);
    for (let v = 0; v < 9; v += 3) {
      colors[i + v] = c.r * shade;
      colors[i + v + 1] = c.g * shade;
      colors[i + v + 2] = c.b * shade;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return { geo, glow };
}

// 소품 하나를 최대 두 덩어리(일반/발광)로 합쳐 드로우콜을 줄인다
function bake(parts) {
  const merge = list => (list.length ? mergeGeometries(list.map(p => p.geo)) : null);
  return { matte: merge(parts.filter(p => !p.glow)), glow: merge(parts.filter(p => p.glow)) };
}

// ── 여러 지역이 함께 쓰는 모양 ──────────────────────────────

function mushroom(x, z, h, cap, spot) {
  const r = h * 0.55;
  const parts = [
    part(G.cyl(h * 0.09, h * 0.15, h, 7), '#E6D9C6', { at: [x, h / 2, z] }),
    part(G.dome(r), cap, { at: [x, h * 0.92, z], scale: [1, 0.75, 1] }),
    part(G.cyl(r * 0.9, r * 0.5, h * 0.06, 9), spot, { at: [x, h * 0.9, z], glow: true }),
  ];
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + 0.4;
    parts.push(part(G.blob(r * 0.13, 0), spot, {
      at: [x + Math.cos(a) * r * 0.68, h * 0.92 + r * 0.52, z + Math.sin(a) * r * 0.68], glow: true,
    }));
  }
  return parts;
}

function shards(count, height, colors, spread = 1) {
  return Array.from({ length: count }, (_, i) => {
    const h = i === 0 ? height : height * rand(0.35, 0.7);
    const a = i * 2.4;
    const d = i === 0 ? 0 : spread * rand(0.6, 1.1);
    return part(G.gem(1), colors[i % colors.length], {
      at: [Math.cos(a) * d, h * 0.38, Math.sin(a) * d],
      rot: [Math.sin(a) * 0.35 * Math.sign(d), a, -Math.cos(a) * 0.35 * Math.sign(d)],
      scale: [h * 0.16, h * 0.55, h * 0.16],
      glow: i % 2 === 1,
    });
  });
}

function blobTree(trunk, leaves, h) {
  const parts = [part(G.cyl(0.12, 0.3, h, 6), trunk, { at: [0, h / 2, 0], rot: [0, 0, 0.06] })];
  leaves.forEach((color, i) => {
    const a = i * 2.1;
    const d = i === 0 ? 0 : 0.95;
    parts.push(part(G.blob(1.25 - i * 0.1), color, {
      at: [Math.cos(a) * d, h + (i === 0 ? 0.7 : 0.05), Math.sin(a) * d], scale: [1, 0.8, 1],
    }));
  });
  return parts;
}

function floatingIsland(top, rock, extra = []) {
  return [
    part(G.cyl(2.6, 2.2, 0.5, 8), top),
    part(G.cone(2.2, 3.6, 7), rock, { at: [0, -2, 0], rot: [Math.PI, 0.3, 0] }),
    part(G.cone(0.9, 2, 5), rock, { at: [1.1, -1.3, 0.5], rot: [Math.PI, 0, 0] }),
    ...extra,
  ];
}

function tower(x, z, r, h, wall, roof, light) {
  return [
    part(G.cyl(r, r * 1.15, h, 8), wall, { at: [x, h / 2, z] }),
    part(G.cyl(r * 1.25, r, r * 0.5, 8), wall, { at: [x, h, z] }),
    part(G.cone(r * 1.35, r * 3.2, 8), roof, { at: [x, h + r * 1.8, z] }),
    part(G.box(r * 0.4, r * 0.9, 0.1), light, { at: [x, h * 0.75, z + r * 1.06], glow: true }),
  ];
}

function castle(wall, roof, light) {
  return [
    part(G.box(18, 9, 6), wall, { at: [0, 4.5, 0] }),
    ...tower(0, 0, 2.8, 22, wall, roof, light),
    ...tower(-6, 1, 1.9, 15, wall, roof, light),
    ...tower(6, 1, 1.9, 17, wall, roof, light),
    ...tower(-10, 2, 1.5, 10, wall, roof, light),
    ...tower(10, 2, 1.5, 11, wall, roof, light),
  ];
}

function pillar(h, color) {
  return [
    part(G.box(1.1, 0.3, 1.1), color, { at: [0, 0.15, 0] }),
    part(G.cyl(0.34, 0.4, h, 8), color, { at: [0, h / 2 + 0.3, 0] }),
    part(G.box(1, 0.28, 1), color, { at: [0, h + 0.4, 0] }),
  ];
}

// 강을 가로지르는 문. 안쪽 반경이 7 안팎이라 배와 카메라가 닿지 않고 통과한다
function crystalGate(colors, base) {
  const parts = [part(G.arch(8.4, 0.75), base)];
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * Math.PI;
    const h = rand(1.1, 2.2);
    parts.push(part(G.gem(1), colors[i % colors.length], {
      at: [Math.cos(a) * 9.2, Math.sin(a) * 9.2, 0], rot: [0, 0, a - Math.PI / 2],
      scale: [0.4, h, 0.4], glow: i % 2 === 0,
    }));
  }
  return parts;
}

// ── 지역 정의 ───────────────────────────────────────────────
// props: 강가 소품 / gate: 강 위의 문 / air: 공중에 뜬 것 / landmark: 지평선의 상징물

export const BIOMES = [
  {
    name: '요정의 숲',
    top: '#10183F', mid: '#2C5A78', fog: '#4F8F8C', water: '#1E7F86', waterGlow: '#0B3F55',
    ground: ['#2F6B4F', '#46835A'], rock: '#8A7AA8', hills: 3,
    hemiSky: '#A8E6E0', hemiGround: '#3A2F5C', light: '#CFE4FF', lightPower: 0.8,
    disc: '#FFF3C4', discSize: 0.055, stars: 1, aurora: 0, clouds: 0.15,
    particle: '#E6FF8A', particleSize: 0.16, wind: [0.3, 0.12], dragon: 0, dragonColor: '#3C5C6C',
    build: () => ({
      props: [
        mushroom(0, 0, 3.6, '#C2417C', '#FFC4E4'),
        mushroom(0, 0, 2.8, '#5B4BC4', '#8FF5FF'),
        [...mushroom(0, 0, 1.6, '#E0713F', '#FFE9A8'), ...mushroom(0.9, 0.5, 1, '#C2417C', '#FFC4E4'), ...mushroom(-0.8, 0.4, 0.8, '#5B4BC4', '#8FF5FF')],
        blobTree('#4A3550', ['#2F8F6B', '#3FAE7A', '#24735F'], 2.6),
        blobTree('#4A3550', ['#5A4FA8', '#7562C9', '#443B8C'], 3.2),
        // 버섯 집
        [
          part(G.cyl(0.9, 1.1, 1.7, 8), '#EFE0C4', { at: [0, 0.85, 0] }),
          part(G.dome(1.9, 10), '#D14B4B', { at: [0, 1.5, 0], scale: [1, 0.85, 1] }),
          part(G.box(0.5, 0.9, 0.1), '#6B4630', { at: [0, 0.45, 1.05] }),
          part(G.box(0.4, 0.4, 0.1), '#FFD777', { at: [0.62, 1.05, 0.82], rot: [0, 0.65, 0], glow: true }),
          part(G.box(0.4, 0.4, 0.1), '#FFD777', { at: [-0.62, 1.05, 0.82], rot: [0, -0.65, 0], glow: true }),
        ],
      ],
      // 덩굴이 얽힌 나무뿌리 아치
      gate: [
        part(G.arch(8.4, 0.8), '#54405C'),
        part(G.arch(8.9, 0.4), '#3F8F62', { at: [0, 0, 0.5], rot: [0, 0.06, 0] }),
        ...Array.from({ length: 9 }, (_, i) => {
          const a = 0.35 + i * 0.305;
          return part(G.blob(0.28, 0), i % 2 ? '#FFE28A' : '#9CFFE0', { at: [Math.cos(a) * 7.5, Math.sin(a) * 7.5 - 0.35, 0.3], glow: true });
        }),
      ],
      air: [
        floatingIsland('#3F9468', '#4C4468', mushroom(0, 0, 2.4, '#C2417C', '#FFC4E4').map(p => (p.geo.translate(0, 0.2, 0), p))),
        floatingIsland('#4FA574', '#4C4468'),
      ],
      // 세계수
      landmark: [
        part(G.cyl(3, 7, 26, 9), '#5B5676', { at: [0, 13, 0] }),
        ...[[0, 33, 13], [-11, 27, 9], [11, 28, 9], [-5, 38, 8], [6, 39, 8]].map(([x, y, r]) =>
          part(G.blob(r), '#3E9B84', { at: [x, y, 0], scale: [1, 0.65, 1] })),
        ...Array.from({ length: 16 }, () => part(G.blob(0.6, 0), '#FFF0A0', { at: [rand(-17, 17), rand(22, 36), 12], glow: true })),
      ],
    }),
  },
  {
    name: '수정 협곡',
    top: '#160B3D', mid: '#5B2A8C', fog: '#A65BB5', water: '#3A3FA0', waterGlow: '#2A1470',
    ground: ['#4B3A78', '#6B4A94'], rock: '#D9C6F2', hills: 13,
    hemiSky: '#D9B8FF', hemiGround: '#2D2A6B', light: '#FFC7F2', lightPower: 0.9,
    disc: '#FFB8F0', discSize: 0.09, stars: 1, aurora: 0.25, clouds: 0,
    particle: '#FFC9FF', particleSize: 0.13, wind: [0, 0.5], dragon: 0, dragonColor: '#6A4A9C',
    build: () => ({
      props: [
        shards(6, 4, ['#6FE8FF', '#B98BFF', '#FF8BE0']),
        shards(5, 2.6, ['#FF8BE0', '#FFC2F4', '#B98BFF']),
        shards(7, 5.4, ['#8E7BFF', '#6FE8FF', '#C9B4FF'], 1.4),
        [ // 층층이 깎인 바위기둥
          part(G.cyl(0.9, 1.4, 2, 7), '#5A4488', { at: [0, 1, 0] }),
          part(G.cyl(1.2, 0.8, 1.4, 7), '#7A579F', { at: [0, 2.6, 0] }),
          part(G.cyl(0.5, 1, 1.4, 7), '#5A4488', { at: [0, 4, 0] }),
          part(G.gem(0.5), '#6FE8FF', { at: [0, 5.3, 0], scale: [0.7, 1.4, 0.7], glow: true }),
        ],
      ],
      gate: crystalGate(['#6FE8FF', '#FF8BE0', '#B98BFF'], '#5A4488'),
      air: [
        shards(5, 4.5, ['#6FE8FF', '#B98BFF', '#FF8BE0'], 1.6),
        [part(G.gem(1.6), '#FF9BE6', { scale: [0.7, 1.6, 0.7], glow: true }), part(G.gem(0.8), '#8E7BFF', { at: [2, 0.6, 0] })],
      ],
      landmark: [[0, 42, 6], [-9, 28, 5], [9, 31, 5], [-16, 18, 4], [17, 20, 4]].map(([x, h, r], i) =>
        part(G.gem(1), i % 2 ? '#C58BF0' : '#8FA8FF', { at: [x, h * 0.4, i], rot: [0, i, -x * 0.012], scale: [r, h * 0.6, r] })),
    }),
  },
  {
    name: '하늘 왕국',
    top: '#4B8FE0', mid: '#9CC8F5', fog: '#FFD3D8', water: '#3FAFC9', waterGlow: '#1A5F86',
    ground: ['#79B86A', '#A5CF7C'], rock: '#75608F', hills: 3.5,
    hemiSky: '#FFFFFF', hemiGround: '#C48FA8', light: '#FFE9C2', lightPower: 1,
    disc: '#FFF6D8', discSize: 0.08, stars: 0, aurora: 0, clouds: 1,
    particle: '#FF9FC4', particleSize: 0.2, wind: [1.1, -0.8], dragon: 1, dragonColor: '#F4F0FF',
    build: () => ({
      props: [
        blobTree('#7A5548', ['#FF9EC2', '#FFB9D3', '#F584B0'], 2.4),
        blobTree('#7A5548', ['#FFC9DC', '#FF9EC2', '#FFDCE8'], 3),
        pillar(3.4, '#F3EBDD'),
        [...pillar(1.7, '#E9DECB'), part(G.cyl(0.34, 0.34, 1.8, 8), '#F3EBDD', { at: [1.3, 0.35, 0.4], rot: [Math.PI / 2, 0, 0.7] })],
        [ // 작은 신전
          part(G.cyl(1.9, 2.1, 0.4, 10), '#E9DECB', { at: [0, 0.2, 0] }),
          ...Array.from({ length: 6 }, (_, i) => part(G.cyl(0.15, 0.18, 2.4, 6), '#FBF5EA', { at: [Math.cos(i * 1.047) * 1.5, 1.6, Math.sin(i * 1.047) * 1.5] })),
          part(G.dome(1.95, 10), '#5E8FD8', { at: [0, 2.8, 0], scale: [1, 0.75, 1] }),
          part(G.blob(0.35, 0), '#FFE38A', { at: [0, 1.5, 0], glow: true }),
        ],
        Array.from({ length: 8 }, (_, i) => part(G.blob(0.28, 0), ['#FF7FA8', '#FFF2A8', '#B79BFF'][i % 3], { at: [rand(-1.2, 1.2), 0.25, rand(-1.2, 1.2)] })),
      ],
      gate: [
        part(G.arch(8, 0.7), '#F3EBDD', { at: [0, 1.4, 0] }),
        part(G.arch(8.7, 0.22), '#FFD777', { at: [0, 1.4, 0], glow: true }),
        ...[-8, 8].flatMap(x => [
          part(G.cyl(0.9, 1.1, 2.6, 8), '#E9DECB', { at: [x, 0.8, 0] }),
          part(G.box(2.4, 0.4, 2.4), '#FBF5EA', { at: [x, 1.9, 0] }),
        ]),
        part(G.gem(0.9), '#8FE3FF', { at: [0, 10.6, 0], scale: [0.7, 1.3, 0.7], glow: true }),
      ],
      air: [
        floatingIsland('#8CC96F', '#A78A9C', [ // 폭포가 떨어지는 섬
          part(G.box(0.9, 7, 0.15), '#D8F6FF', { at: [0.3, -3.3, 2.35], glow: true }),
          part(G.blob(1.1), '#FF9EC2', { at: [-0.8, 1.3, 0] }),
        ]),
        floatingIsland('#8CC96F', '#A78A9C', tower(0, 0, 0.7, 2.6, '#FBF5EA', '#5E8FD8', '#FFD777')),
        floatingIsland('#A5CF7C', '#B79AA8'),
      ],
      landmark: castle('#F7E6E8', '#7FA6E8', '#FFE9A0'),
    }),
  },
  {
    name: '용의 화산',
    top: '#1A0A1E', mid: '#6B1E2C', fog: '#B8492F', water: '#7E1F33', waterGlow: '#6A1408',
    ground: ['#35242F', '#54303A'], rock: '#1B1422', hills: 9,
    hemiSky: '#FFB08A', hemiGround: '#4A1420', light: '#FF9A5C', lightPower: 0.95,
    disc: '#FF6A3C', discSize: 0.1, stars: 0.3, aurora: 0, clouds: 0.35,
    particle: '#FFB04A', particleSize: 0.13, wind: [0.5, 1.5], dragon: 1, dragonColor: '#2A1420',
    build: () => ({
      props: [
        [ // 용암이 흐르는 바위산
          part(G.cyl(0.6, 2, 2.8, 7), '#3B2832', { at: [0, 1.4, 0] }),
          part(G.cyl(0.62, 0.5, 0.2, 7), '#FFB33C', { at: [0, 2.8, 0], glow: true }),
          part(G.box(0.3, 2.9, 0.12), '#FF6A28', { at: [0.1, 1.4, 1.27], rot: [-0.44, 0, 0], glow: true }),
        ],
        [...Array.from({ length: 5 }, (_, i) => part(G.cone(0.45, rand(2, 4.4), 4), '#2A1E2C', { at: [Math.cos(i * 2.4) * 0.8, 1.2, Math.sin(i * 2.4) * 0.8], rot: [Math.sin(i * 2.4) * 0.25, i, -Math.cos(i * 2.4) * 0.25] })),
          part(G.blob(0.5, 0), '#FF7A2E', { at: [0, 0.3, 0], glow: true })],
        [ // 죽은 나무
          part(G.cyl(0.1, 0.3, 3, 5), '#2B1C22', { at: [0, 1.5, 0] }),
          part(G.cyl(0.04, 0.12, 1.7, 4), '#2B1C22', { at: [0.6, 2.6, 0], rot: [0, 0, -0.9] }),
          part(G.cyl(0.04, 0.12, 1.4, 4), '#2B1C22', { at: [-0.5, 2.2, 0.1], rot: [0.2, 0, 0.9] }),
        ],
        [ // 용의 두개골
          part(G.box(1.3, 0.9, 1.3), '#E3D2B8', { at: [0, 0.8, 0] }),
          part(G.box(0.85, 0.5, 1.4), '#D6C2A4', { at: [0, 0.55, 1.2] }),
          part(G.cone(0.2, 1.5, 5), '#C9B08E', { at: [0.6, 1.6, -0.6], rot: [-0.7, 0, -0.4] }),
          part(G.cone(0.2, 1.5, 5), '#C9B08E', { at: [-0.6, 1.6, -0.6], rot: [-0.7, 0, 0.4] }),
          part(G.blob(0.17, 0), '#FF5A1F', { at: [0.4, 0.95, 0.66], glow: true }),
          part(G.blob(0.17, 0), '#FF5A1F', { at: [-0.4, 0.95, 0.66], glow: true }),
        ],
        [ // 화로
          part(G.cyl(0.25, 0.5, 1.8, 6), '#4A3640', { at: [0, 0.9, 0] }),
          part(G.cyl(0.7, 0.35, 0.5, 7), '#5E434C', { at: [0, 2, 0] }),
          part(G.cone(0.5, 1.3, 5), '#FFA02E', { at: [0, 2.8, 0], glow: true }),
        ],
      ],
      // 거대한 용의 갈비뼈
      gate: [-4.5, -1.5, 1.5, 4.5].flatMap((z, i) => {
        const r = 8.6 - Math.abs(i - 1.5) * 0.45;
        return [part(G.arch(r, 0.38), '#E3D2B8', { at: [0, 0, z] }), part(G.box(1, 1, 1.7), '#CDB694', { at: [0, r + 0.2, z] })];
      }),
      air: [
        floatingIsland('#4A2E36', '#2E1F2A', [part(G.cyl(1.6, 1.6, 0.1, 7), '#FF7A2E', { at: [0, 0.27, 0], glow: true })]),
        floatingIsland('#54303A', '#2E1F2A'),
      ],
      landmark: [
        part(G.cyl(5, 27, 30, 11), '#5C2430', { at: [0, 15, 0] }),
        part(G.cyl(5.1, 4.6, 1, 11), '#FFC04A', { at: [0, 30, 0], glow: true }),
        part(G.box(1.8, 24, 0.5), '#FF7A2E', { at: [2, 18, 16], rot: [-0.63, 0, 0.12], glow: true }),
        part(G.box(1.2, 16, 0.5), '#FF9A3C', { at: [-3.5, 22, 13.2], rot: [-0.63, 0, -0.18], glow: true }),
        ...[[0, 36, 5], [4, 42, 6], [10, 47, 7]].map(([x, y, r]) => part(G.blob(r), '#4A2230', { at: [x, y, -4] })),
      ],
    }),
  },
  {
    name: '서리 왕국',
    top: '#071A3D', mid: '#1D4F82', fog: '#8FC4DC', water: '#1D5C94', waterGlow: '#0A2F66',
    ground: ['#C9E2F0', '#EEF7FC'], rock: '#E8F6FF', hills: 8,
    hemiSky: '#D6F0FF', hemiGround: '#4A5FA0', light: '#C9E4FF', lightPower: 0.65,
    disc: '#E8F8FF', discSize: 0.05, stars: 1, aurora: 1, clouds: 0,
    particle: '#FFFFFF', particleSize: 0.15, wind: [0.5, -1.4], dragon: 0, dragonColor: '#BFE4F5',
    build: () => ({
      props: [
        ...[1, 1.35].map(s => [ // 눈 덮인 전나무
          part(G.cyl(0.16 * s, 0.22 * s, s, 6), '#5B4A5C', { at: [0, s / 2, 0] }),
          ...[0, 1, 2].flatMap(i => [
            part(G.cone((1.3 - i * 0.32) * s, 1.4 * s, 7), '#3B7C8C', { at: [0, (1.4 + i * 0.85) * s, 0] }),
            part(G.cone((0.95 - i * 0.24) * s, 0.95 * s, 7), '#F4FBFF', { at: [0, (1.68 + i * 0.85) * s, 0] }),
          ]),
        ]),
        shards(6, 3.8, ['#BFEFFF', '#8FDBFF', '#E6FAFF']),
        [ // 얼음 등대
          ...tower(0, 0, 0.7, 3.2, '#CDEBFA', '#5F8FCB', '#FFE39A'),
        ],
        [ // 이글루
          part(G.dome(1.5, 9), '#F0F9FF'),
          part(G.box(0.9, 0.8, 0.8), '#D5EAF7', { at: [0, 0.4, 1.4] }),
          part(G.box(0.5, 0.55, 0.05), '#FFCF7A', { at: [0, 0.32, 1.82], glow: true }),
        ],
      ],
      gate: crystalGate(['#BFF3FF', '#F2FCFF', '#7FCBFF'], '#A9D8EE'),
      air: [
        floatingIsland('#F4FBFF', '#8DB9D6'),
        floatingIsland('#F4FBFF', '#8DB9D6', shards(4, 2.6, ['#BFEFFF', '#8FDBFF'])),
      ],
      landmark: castle('#B5DDF0', '#6FA9DC', '#FFF0B0'),
    }),
  },
];

// 용: 날개를 따로 움직여야 해서 몸통과 날개를 나눠 만든다
export function createDragon() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, fog: false });
  const dragon = new THREE.Group();
  const white = '#FFFFFF';
  dragon.add(new THREE.Mesh(bake([
    part(G.cone(0.55, 3.4, 6), white, { rot: [0, 0, Math.PI / 2], at: [-1.4, 0, 0] }),
    part(G.blob(0.7, 0), white, { scale: [1.4, 0.9, 0.9] }),
    part(G.cyl(0.2, 0.4, 1.6, 6), white, { at: [1.3, 0.45, 0], rot: [0, 0, -1.05] }),
    part(G.cone(0.34, 1.1, 5), white, { at: [2.3, 0.85, 0], rot: [0, 0, -Math.PI / 2 - 0.15] }),
    part(G.cone(0.09, 0.7, 4), white, { at: [1.8, 1.2, 0.16], rot: [0, 0, 0.9] }),
    part(G.cone(0.09, 0.7, 4), white, { at: [1.8, 1.2, -0.16], rot: [0, 0, 0.9] }),
    part(G.gem(0.45), white, { at: [-3.2, 0, 0], scale: [1.2, 0.15, 1] }),
  ]).matte, material));
  const wings = [1, -1].map(side => {
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute([
      0.7, 0, 0, 0.9, 0.2, side * 2.2, -0.9, 0, 0,
      0.9, 0.2, side * 2.2, -0.6, 0.1, side * 4.2, -0.7, 0, side * 1.9,
      0.9, 0.2, side * 2.2, -0.7, 0, side * 1.9, -0.9, 0, 0,
    ], 3));
    shape.setAttribute('uv', new THREE.Float32BufferAttribute(18, 2));
    shape.computeVertexNormals();
    const wing = new THREE.Mesh(part(shape, white).geo, material);
    dragon.add(wing);
    return { wing, side };
  });
  return { dragon, material, wings };
}

export function buildBiomeModels() {
  return BIOMES.map(biome => {
    const m = biome.build();
    return { props: m.props.map(bake), gate: [bake(m.gate)], air: m.air.map(bake), landmark: bake(m.landmark) };
  });
}
