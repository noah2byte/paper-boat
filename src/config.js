// 게임 밸런스 값을 한 곳에 모아 튜닝할 때 코드 전체를 뒤지지 않도록 한다
export const CONFIG = {
  riverHalf: 4.2,        // 배가 움직일 수 있는 강 폭의 절반
  length: 120,           // 수면·강둑·나무가 재활용되는 구간 길이
  biome: { length: 320, blend: 50, lookAhead: 45 }, // 지역 하나의 길이, 하늘색이 섞이는 구간, 미리 바뀌기 시작하는 거리
  spawnZ: -70,           // 장애물이 생성되는 먼 거리
  despawnZ: 10,          // 카메라 뒤로 지나간 오브젝트를 제거하는 지점
  speed: { start: 8, max: 22, accel: 0.22, idle: 2 },
  spawn: { minInterval: 0.42, base: 1.1, speedFactor: 0.03, doubleRockChance: 0.35, lanternChance: 0.55 },
  steer: { keySpeed: 9, follow: 8 },
  hit: { boatRadius: 0.35, lanternRadius: 0.8 },
  lanternScore: 25,
  bestKey: 'paperboat-best',
};
