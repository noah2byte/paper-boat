import * as THREE from 'three';

// 하늘 전체를 셰이더 하나로 그린다. 지역이 바뀔 때 색·별·구름·오로라를 끊김 없이 섞기 위해서다
export function createSky() {
  const uniforms = {
    top: { value: new THREE.Color() },
    mid: { value: new THREE.Color() },
    fogColor: { value: new THREE.Color() },
    disc: { value: new THREE.Color() },
    discSize: { value: 0.05 },
    stars: { value: 0 },
    aurora: { value: 0 },
    clouds: { value: 0 },
    time: { value: 0 },
  };
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(300, 32, 24),
    new THREE.ShaderMaterial({
      uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: /* glsl */`
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */`
        varying vec3 vDir;
        uniform vec3 top, mid, fogColor, disc;
        uniform float discSize, stars, aurora, clouds, time;

        float hash(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
                     mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
        }

        void main() {
          vec3 d = normalize(vDir);
          vec2 p = vec2(atan(d.x, -d.z), asin(d.y));
          // 지평선은 안개색과 똑같이 맞춰 땅과 하늘의 경계를 없앤다
          vec3 col = mix(fogColor, mid, smoothstep(0.0, 0.13, p.y));
          col = mix(col, top, smoothstep(0.1, 0.38, p.y));

          vec2 cell = p * 55.0;
          vec2 id = floor(cell);
          float seed = hash(id + 7.0);
          float dist = length(fract(cell) - 0.2 - 0.6 * vec2(hash(id), hash(id + 3.0)));
          float star = step(0.72, seed) * smoothstep(0.09, 0.02, dist);
          col += star * stars * smoothstep(0.03, 0.15, p.y) * (0.6 + 0.4 * sin(time * 2.0 + seed * 90.0));

          float wave = 0.17 + 0.035 * sin(p.x * 5.0 + time * 0.25) + 0.02 * sin(p.x * 13.0 - time * 0.4);
          float curtain = smoothstep(wave - 0.02, wave + 0.01, p.y) * smoothstep(wave + 0.16, wave, p.y);
          float rays = 0.55 + 0.45 * noise(vec2(p.x * 38.0 + time * 0.3, time * 0.2));
          col += aurora * curtain * rays * mix(vec3(0.1, 0.85, 0.5), vec3(0.5, 0.2, 0.9), smoothstep(wave, wave + 0.13, p.y));

          float angle = distance(p, vec2(-0.2, 0.185));
          col += disc * 0.35 * exp(-angle * 9.0);
          col = mix(col, disc, smoothstep(discSize, discSize - 0.004, angle));

          vec2 c = vec2(p.x * 5.0 + time * 0.02, p.y * 16.0);
          float cloud = noise(c) * 0.55 + noise(c * 2.1) * 0.3 + noise(c * 4.3) * 0.15;
          cloud = smoothstep(0.48, 0.72, cloud) * smoothstep(0.0, 0.08, p.y);
          col = mix(col, mix(fogColor, vec3(1.0), 0.45), cloud * clouds * 0.8);

          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}
