import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Starfield } from '../src/environment/Starfield.js';

function fixture(t) {
  let seed = 17;
  t.mock.method(Math, 'random', () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  });
  const field = Object.create(Starfield.prototype);
  field.scene = new THREE.Scene();
  field.initSpeedDust();
  return field;
}

test('rastros cobrem as bordas com câmera distante da nave, FOV amplo e tela redimensionada', t => {
  const field = fixture(t);
  const camera = new THREE.PerspectiveCamera(90, 32 / 9, 0.5, 250000);
  camera.position.set(500, -300, 900);
  camera.rotation.set(0.4, 1.1, 2.3);
  const velocity = camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(1000);
  for (const aspect of [32 / 9, 16 / 9, 9 / 16]) {
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    for (let i = 0; i < 120; i++) field.update(new THREE.Vector3(), velocity, true, 1 / 60, camera);
    field.dustTrails.updateMatrixWorld(true);
    assert.ok(field.dustTrails.position.distanceTo(camera.position) < 1e-8);
    const edges = [0, 0, 0, 0];
    for (let i = 0; i < field.dustCount; i++) {
      if (field.dustColors[i * 6] < 0.05) continue;
      const point = new THREE.Vector3().fromArray(field.dustPositions, i * 6)
        .applyMatrix4(field.dustTrails.matrixWorld).project(camera);
      if (point.x < -0.65 && point.x > -1) edges[0]++;
      if (point.x > 0.65 && point.x < 1) edges[1]++;
      if (point.y < -0.65 && point.y > -1) edges[2]++;
      if (point.y > 0.65 && point.y < 1) edges[3]++;
    }
    assert.ok(edges.every(count => count >= 3), `Cobertura das bordas (${aspect}): ${edges}`);
  }
});

test('rastros seguem o fluxo e sobrevivem a turbo, ré, rolagem e quadros longos', t => {
  const field = fixture(t);
  const camera = new THREE.PerspectiveCamera(80, 16 / 9);
  camera.rotation.set(0.8, -1.2, Math.PI);
  const worldVelocity = new THREE.Vector3(600, -700, 400).normalize().multiplyScalar(1000);
  for (const delta of [1 / 144, 1 / 30, 0.1, 1]) {
    for (const sign of [1, -1]) {
      const velocity = worldVelocity.clone().multiplyScalar(sign);
      for (let frame = 0; frame < 20; frame++) field.update(new THREE.Vector3(), velocity, true, delta, camera);
      const flow = velocity.clone().applyQuaternion(camera.quaternion.clone().invert()).negate().normalize();
      for (let i = 0; i < field.dustCount; i++) {
        const head = new THREE.Vector3().fromArray(field.dustPositions, i * 6);
        const tail = new THREE.Vector3().fromArray(field.dustPositions, i * 6 + 3);
        assert.ok(head.toArray().concat(tail.toArray()).every(Number.isFinite));
        assert.ok(-head.z >= field.dustNear && -head.z <= field.dustFar);
        const segment = head.sub(tail);
        assert.ok(segment.length() <= 14.001, 'Sem riscos gigantes após reciclar uma partícula');
        assert.ok(segment.normalize().dot(flow) > 0.9999);
      }
    }
  }
  assert.equal(field.dustMaterial.depthWrite, false);
  assert.equal(field.dustMaterial.depthTest, true);
});

test('brilho fica discreto em cruzeiro e transita suavemente entre turbo e repouso', t => {
  const field = fixture(t);
  const camera = new THREE.PerspectiveCamera(65, 16 / 9);
  const origin = new THREE.Vector3();
  const run = (speed, boost, frames) => {
    for (let i = 0; i < frames; i++) field.update(origin, new THREE.Vector3(0, 0, -speed), boost, 1 / 60, camera);
    return field.dustMaterial.opacity;
  };
  assert.equal(run(16.5, false, 120), 0);
  const normal = run(80, false, 120);
  assert.ok(normal > 0 && normal < 0.02);
  const firstBoostFrame = run(1000, true, 1);
  assert.ok(firstBoostFrame > normal && firstBoostFrame < 0.05);
  const boost = run(1000, true, 120);
  assert.ok(boost > 0.2 && boost < 0.3);
  assert.ok(run(0, false, 1) > 0.15);
  assert.ok(run(0, false, 120) < 0.001);
  assert.equal(field.dustTrails.visible, false);
});
