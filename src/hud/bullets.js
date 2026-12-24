// Slow, readable bullets for the killcam: a white-hot streak that flies from the muzzle to the impact and a coloured trail
// behind it, both with a fixed width on screen (a real tracer, weapon/effects.js, lives one or two frames and is a dot when
// seen along its axis). One instanced draw call; normal blending, because additive trails vanish on sunlit walls.
const MAX = 64, PER = 3; // bullets, quads per bullet (trail, streak, muzzle flash)
const VERT = `
attribute vec4 iA; attribute vec4 iB; attribute vec4 iCol; attribute float iHot;
uniform vec2 uRes; varying vec4 vCol; varying float vHot; varying vec2 vP;
void main() {
  vec4 a = viewMatrix * vec4(iA.xyz, 1.0), b = viewMatrix * vec4(iB.xyz, 1.0);
  const float N = -0.12; // clip to the near plane: the start of a trail can be behind the camera
  if (a.z > N && b.z > N) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  if (a.z > N) a = mix(a, b, (N - a.z) / (b.z - a.z)); else if (b.z > N) b = mix(b, a, (N - b.z) / (a.z - b.z));
  vec4 pa = projectionMatrix * a, pb = projectionMatrix * b;
  vec2 d = (pb.xy / pb.w - pa.xy / pa.w) * uRes; float l = length(d); d = l > 1e-4 ? d / l : vec2(1.0, 0.0);
  vec4 p = mix(pa, pb, position.x);
  p.xy += (vec2(-d.y, d.x) * position.y + d * (position.x * 2.0 - 1.0)) * iA.w / uRes * p.w;
  gl_Position = p; vCol = iCol; vCol.a *= mix(iB.w, 1.0, position.x); vHot = iHot; vP = vec2(position.x, position.y);
}`;
const FRAG = `
varying vec4 vCol; varying float vHot; varying vec2 vP;
void main() {
  float r = abs(vP.y), core = 1.0 - smoothstep(0.15, 0.6, r);
  gl_FragColor = vec4(mix(vCol.rgb, vec3(3.0, 2.6, 1.9), core * vHot), vCol.a * (1.0 - smoothstep(0.45, 1.0, r)));
  if (gl_FragColor.a < 0.004) discard;
}`;

export function createBullets(ctx) {
  const THREE = ctx.THREE, n = MAX * PER, g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const attr = (k, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; };
  const A = attr('iA', 4), B = attr('iB', 4), C = attr('iCol', 4), H = attr('iHot', 1);
  g.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({ uniforms: { uRes: { value: new THREE.Vector2(1, 1) } }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 7; mesh.visible = false;
  ctx.scene.add(mesh); ctx.world?.noAO?.push(mesh);
  const list = [], p = new THREE.Vector3(), q = new THREE.Vector3();
  let k = 0;
  const quad = (a, b, width, tail, col, alpha, hot) => {
    A.setXYZW(k, a.x, a.y, a.z, width); B.setXYZW(k, b.x, b.y, b.z, tail); C.setXYZW(k, col[0], col[1], col[2], alpha); H.setX(k, hot); k++;
  };
  return {
    list,
    // {from, to, dur (s of flight; 0 = moved by hand through .p), color (linear rgb), width (px), life (s the trail stays), onHit}
    // keep: the trail stays until clear()
    spawn(o) {
      if (list.length >= MAX) list.shift();
      const b = { width: 2, life: 1, dur: 0, keep: false, ...o, from: o.from.clone(), to: o.to.clone(), p: 0, age: 0, after: 0, hit: false };
      b.len = b.from.distanceTo(b.to); list.push(b); return b;
    },
    update(dt) {
      k = 0;
      for (let i = 0; i < list.length; i++) {
        const b = list[i]; b.age += dt;
        if (b.dur) b.p = Math.min(1, b.age / b.dur);
        if (b.p >= 1 && !b.hit) { b.hit = true; b.onHit?.(b); }
        if (b.hit) b.after += dt;
        const fade = b.keep ? 1 - 0.35 * Math.min(1, b.after) : 1 - b.after / b.life;
        if (fade <= 0) { list.splice(i--, 1); continue; }
        p.lerpVectors(b.from, b.to, b.p);
        quad(b.from, p, b.width, b.keep ? 0.75 : 0.25, b.color, 0.9 * fade, 0);
        if (!b.hit) quad(q.lerpVectors(b.from, b.to, Math.max(0, b.p - Math.min(1.6, b.len * 0.2) / Math.max(b.len, 0.1))), p, b.width * 1.9, 0.2, b.color, 1, 1);
        if (b.age < 0.09) quad(b.from, q.lerpVectors(b.from, b.to, Math.min(1, 0.35 / Math.max(b.len, 0.1))), b.width * 4, 1, [3, 1.7, 0.6], 0.9, 1);
      }
      g.instanceCount = k; mesh.visible = k > 0;
      if (k) { mat.uniforms.uRes.value.set(innerWidth, innerHeight); for (const a of [A, B, C, H]) a.needsUpdate = true; }
    },
    clear() { list.length = 0; g.instanceCount = 0; mesh.visible = false; },
  };
}
