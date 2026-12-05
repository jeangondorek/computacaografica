import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CONFIG } from '../src/config.js';
import { MarketManager } from '../src/entities/MarketManager.js';
import { CollectibleManager } from '../src/entities/Collectible.js';
import { CelestialSystem } from '../src/entities/CelestialSystem.js';
import { AsteroidField } from '../src/entities/AsteroidField.js';
import { ShipControls } from '../src/controls/ShipControls.js';
import { Ship } from '../src/entities/Ship.js';
import { Sun } from '../src/entities/Sun.js';
import { Starfield } from '../src/environment/Starfield.js';
import { HUD } from '../src/ui/HUD.js';

const textureGenerator = new Proxy({}, { get: () => () => new THREE.Texture() });
beforeEach(() => {
  const storage = new Map();
  globalThis.window = { addEventListener() {}, localStorage: {
    getItem: key => storage.get(key) || null,
    setItem: (key, value) => storage.set(key, value)
  }};
  globalThis.document = { getElementById: () => null };
});

function fixture() {
  const celestialSystem = { planets: CONFIG.PLANETS.map(config => ({
    config, planetGroup: new THREE.Group(), samplesCollected: 0
  })) };
  const collectibleManager = new CollectibleManager(new THREE.Scene(), textureGenerator, celestialSystem);
  const ship = { mesh: new THREE.Group(), health: 30, maxHealth: 30, hullLevel: 0, boostFuel: 40, update() {}, setCockpitView() {} };
  const controls = new ShipControls(ship, new THREE.PerspectiveCamera(), {});
  const game = { celestialSystem, collectibleManager, ship, controls };
  game.marketManager = new MarketManager(game);
  return game;
}

function collect(game, planetId) {
  const sample = game.collectibleManager.crystals.find(c => c.planetId === planetId && !c.collected && !c.exhausted);
  assert.ok(sample);
  const result = game.collectibleManager.checkCollection(sample.getWorldPosition(), 0, true);
  result.forEach(c => game.marketManager.registerSample(c));
  return result;
}

test('ofertas aleatórias sempre incluem uma unidade e excluem planetas esgotados', () => {
  const game = fixture();
  const manager = game.marketManager;
  const singlePositions = new Set();
  for (let i = 0; i < 300; i++) {
    manager.generateOffers();
    assert.equal(manager.offers.length, 3);
    assert.ok(manager.offers.some(o => o.quantity === 1));
    manager.offers.forEach((o, index) => { if (o.quantity === 1) singlePositions.add(index); });
    assert.ok(manager.offers.every(o => o.quantity >= 1 && o.quantity <= 3));
  }
  assert.equal(singlePositions.size, 3);
  game.collectibleManager.crystals.filter(c => c.planetId === 'anel').forEach(c => { c.exhausted = true; });
  manager.generateOffers();
  assert.ok(manager.offers.every(o => o.planetId !== 'anel'));
  game.collectibleManager.crystals.forEach(c => { c.exhausted = true; });
  manager.generateOffers();
  assert.deepEqual(manager.offers, []);
});

test('contrato de três unidades termina em três viagens com estoque de um', () => {
  const game = fixture();
  const manager = game.marketManager;
  manager.offers = [{planetId: 'vermelho', quantity: 3, reward: 400}];
  assert.equal(manager.acceptOffer(0), true);
  assert.equal(manager.claimContract(), false);
  for (let delivered = 1; delivered <= 3; delivered++) {
    assert.equal(collect(game, 'vermelho').length, 1);
    assert.equal(collect(game, 'vermelho').length, 0);
    assert.equal(manager.claimContract(), true);
    assert.equal(game.collectibleManager.totalCollected, 0);
    assert.equal(game.celestialSystem.planets[0].samplesCollected, 0);
    assert.equal(manager.credits, delivered === 3 ? 400 : 0);
    if (delivered < 3) {
      assert.equal(manager.activeContract.delivered, delivered);
      manager.syncContractProgress();
      assert.equal(manager.claimContract(), false);
      assert.equal(manager.activeContract.delivered, delivered);
    }
  }
  assert.equal(manager.activeContract, null);
  assert.equal(manager.claimContract(), false);
  assert.equal(manager.credits, 400);
});

test('estoque inicia com uma amostra por planeta e melhora até cinco de cada tipo', () => {
  const game = fixture();
  const inventory = game.collectibleManager;
  const manager = game.marketManager;
  assert.equal(inventory.inventoryCapacity, 3);
  assert.equal(inventory.capacityPerPlanet, 1);

  for (const planet of CONFIG.PLANETS) {
    assert.equal(collect(game, planet.id).length, 1);
    assert.equal(collect(game, planet.id).length, 0);
  }
  assert.equal(inventory.totalCollected, 3);

  manager.addTestCredits(1000);
  for (let level = 2; level <= 5; level++) {
    assert.equal(manager.buyUpgrade('inventory'), true);
    assert.equal(inventory.capacityPerPlanet, level);
    assert.equal(inventory.inventoryCapacity, level * CONFIG.PLANETS.length);
  }
  assert.equal(manager.buyUpgrade('inventory'), false);

  for (const planet of CONFIG.PLANETS) {
    for (let count = 1; count < CONFIG.INVENTORY.maxPerPlanet; count++) {
      assert.equal(collect(game, planet.id).length, 1);
    }
    assert.equal(collect(game, planet.id).length, 0);
  }
  assert.equal(inventory.totalCollected, 15);
});

test('entrega só consome o restante do contrato e mantém amostras excedentes', () => {
  const game = fixture();
  game.marketManager.addTestCredits(500);
  game.marketManager.buyUpgrade('inventory');
  game.marketManager.buyUpgrade('inventory');
  collect(game, 'agua'); collect(game, 'agua'); collect(game, 'agua');
  const manager = game.marketManager;
  manager.offers = [{planetId: 'agua', quantity: 2, reward: 450}];
  manager.acceptOffer(0);
  assert.equal(manager.activeContract.collected, 2);
  manager.claimContract();
  assert.equal(game.collectibleManager.totalCollected, 1);
  assert.equal(game.celestialSystem.planets[1].samplesCollected, 1);
  assert.equal(manager.credits, 450);
});

test('cancelamento após entrega parcial mantém estoque e não paga nem devolve entregas', () => {
  const game = fixture();
  const manager = game.marketManager;
  manager.offers = [{planetId: 'agua', quantity: 3, reward: 550}];
  manager.acceptOffer(0);
  collect(game, 'agua'); manager.claimContract(); collect(game, 'agua');
  assert.equal(manager.cancelContract(), true);
  assert.equal(manager.activeContract, null);
  assert.equal(manager.credits, 0);
  assert.equal(game.collectibleManager.totalCollected, 1);
  assert.equal(game.collectibleManager.crystals.filter(c => c.exhausted).length, 1);
  assert.equal(manager.acceptOffer(0), true);
});

test('regeneração após cinco minutos preserva estoque e entregas parciais', () => {
  const game = fixture();
  const manager = game.marketManager;
  manager.offers = [{planetId: 'vermelho', quantity: 3, reward: 400}];
  manager.acceptOffer(0);
  collect(game, 'vermelho'); manager.claimContract(); collect(game, 'vermelho');
  const inventory = game.collectibleManager;
  inventory.crystals.filter(c => !c.collected).forEach(c => { c.exhausted = true; c.group.visible = false; });
  assert.equal(inventory.update(299), false);
  assert.equal(inventory.update(1.01), true);
  manager.syncContractProgress();
  assert.equal(inventory.totalCollected, 1);
  assert.equal(inventory.crystals.filter(c => c.collected).length, 1);
  assert.equal(inventory.crystals.filter(c => c.group.visible).length, 29);
  assert.equal(game.celestialSystem.planets[0].samplesCollected, 1);
  assert.equal(manager.activeContract.delivered, 1);
  assert.equal(manager.activeContract.collected, 1);
});

test('reinício zera créditos persistidos e melhorias', () => {
  const game = fixture();
  game.marketManager.addTestCredits(1000);
  game.marketManager.buyUpgrade('engine');
  game.controls.infiniteBoost = true;
  game.controls.orbitLocked = true;
  game.marketManager.resetRun();
  game.controls.resetUpgrades();
  assert.equal(new MarketManager(game).credits, 0);
  assert.equal(game.controls.engineLevel, 0);
  assert.equal(game.controls.infiniteBoost, false);
  assert.equal(game.controls.orbitLocked, false);
});

test('sincronização orbital elimina movimento residual sem impedir rotação', () => {
  const game = fixture();
  game.controls.speed = 200;
  game.controls.orbitLocked = true;
  game.controls.keys.yawLeft = true;
  for (let i = 0; i < 600; i++) game.controls.update(1 / 60);
  assert.equal(game.ship.mesh.position.length(), 0);
  assert.equal(game.controls.speed, 0);
  assert.ok(Math.abs(game.ship.mesh.quaternion.y) > 0);
  game.controls.orbitLocked = false;
  game.controls.keys.forward = true;
  game.controls.update(1 / 60);
  assert.ok(game.ship.mesh.position.length() > 0);
});

test('radar coincide com esquerda/direita da câmera e indica elevação', () => {
  const hud = Object.create(HUD.prototype);
  hud.domElements = {radarArrow: {style: {}}, targetElevation: {textContent: ''}};
  const ship = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(65, 1, 0.5, 1000);
  camera.position.set(0, 2.2, -7.2);
  camera.lookAt(0, 0, 25); camera.updateMatrixWorld(true);
  for (const x of [-10, 10]) {
    const target = new THREE.Vector3(x, 0, 20);
    hud.updateRadarArrow(target, ship, camera);
    const angle = Number.parseFloat(hud.domElements.radarArrow.style.transform.slice(7));
    assert.equal(Math.sign(angle), Math.sign(target.clone().project(camera).x));
  }
  hud.updateRadarArrow(new THREE.Vector3(0, 30, 20), ship, camera);
  assert.match(hud.domElements.targetElevation.textContent, /Acima/);
  hud.updateRadarArrow(new THREE.Vector3(0, -30, 20), ship, camera);
  assert.match(hud.domElements.targetElevation.textContent, /Abaixo/);
});

test('órbitas e rotações acumulam o mesmo ângulo a 30, 60 e 144 FPS', () => {
  const results = [30, 60, 144].map(fps => {
    const p = {config: CONFIG.PLANETS[0], orbitGroup: new THREE.Group(), mesh: new THREE.Group(), planetGroup: new THREE.Group(), moons: []};
    const system = Object.create(CelestialSystem.prototype); system.planets = [p];
    for (let i = 0; i < fps * 10; i++) system.update(1 / fps);
    return [p.orbitGroup.rotation.y, p.mesh.rotation.y];
  });
  results.forEach(value => value.forEach((angle, i) => assert.ok(Math.abs(angle - results[0][i]) < 1e-10)));
});

test('câmera suaviza por tempo, sem extrapolar o alvo no cockpit', () => {
  const results = [30, 60, 144].map(fps => {
    const game = fixture(); game.ship.mesh.position.set(100, 0, 200);
    for (let i = 0; i < fps; i++) game.controls.updateCamera(1 / fps, false);
    return game.controls.camera.position;
  });
  results.forEach(position => assert.ok(position.distanceTo(results[0]) < 1e-8));
  const game = fixture(); game.controls.cameraMode = 2;
  game.controls.currentLookAt.set(500, 500, 500);
  game.controls.updateCamera(1 / 60, false);
  assert.ok(game.controls.currentLookAt.distanceTo(game.controls.camera.position.clone().add(new THREE.Vector3(0, 0, 50))) < 1e-8);
});

test('cockpit acompanha direção e rolagem e sai diretamente para fora do casco', () => {
  const game = fixture();
  const {controls, ship} = game;
  controls.cameraMode = 2;
  ship.mesh.position.set(120, 40, -500);
  ship.mesh.scale.setScalar(CONFIG.SHIP.scale);
  for (const rotation of [[0.5, 0.7, 1.2], [Math.PI / 2, 0, 0], [0, 0, Math.PI]]) {
    ship.mesh.rotation.set(...rotation);
    controls.updateCamera(1 / 60, true);
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(ship.mesh.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(ship.mesh.quaternion);
    assert.ok(controls.camera.getWorldDirection(new THREE.Vector3()).distanceTo(forward) < 1e-8);
    assert.ok(new THREE.Vector3(0, 1, 0).applyQuaternion(controls.camera.quaternion).distanceTo(up) < 1e-8);
    assert.ok(controls.camera.position.distanceTo(ship.mesh.localToWorld(controls.cameraOffsets[2].clone())) < 1e-8);
  }
  controls.onKeyDown({code: 'KeyC', repeat: false});
  controls.updateCamera(1 / 144, false);
  const outside = controls.cameraOffsets[0].clone().applyQuaternion(ship.mesh.quaternion).add(ship.mesh.position);
  assert.ok(controls.camera.position.distanceTo(outside) < 1e-8);
  assert.deepEqual(controls.camera.up.toArray(), [0, 1, 0]);
});

test('cockpit oculta casco e efeitos mesmo com dano e carregamento tardio do GLB', t => {
  let onLoad;
  t.mock.method(GLTFLoader.prototype, 'load', (_url, callback) => { onLoad = callback; });
  const ship = new Ship(new THREE.Scene(), textureGenerator);
  const controls = new ShipControls(ship, new THREE.PerspectiveCamera(), {});
  controls.cameraMode = 2;
  controls.update(1 / 60);
  assert.equal(ship.proceduralModel.visible, false);
  assert.equal(ship.effects.visible, false);
  controls.cameraMode = 0;
  controls.update(1 / 60);
  assert.equal(ship.proceduralModel.visible, true);
  controls.cameraMode = 2;
  controls.update(1 / 60);
  const scene = new THREE.Group();
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(4, 2, 8), new THREE.MeshStandardMaterial()));
  onLoad({scene});
  ship.takeDamage(1);
  controls.update(1 / 60);
  assert.equal(ship.importedModel.visible, false);
  assert.equal(ship.proceduralModel.visible, false);
  assert.equal(ship.effects.visible, false);
  ship.invulnerableTimer = 0;
  controls.onKeyDown({code: 'KeyC', repeat: false});
  controls.update(1 / 60);
  assert.equal(ship.importedModel.visible, true);
  assert.equal(ship.proceduralModel.visible, false);
  assert.equal(ship.effects.visible, true);
  assert.equal(ship.mesh.visible, true);
});

test('escudo e propulsores continuam visíveis com o modelo GLB', t => {
  t.mock.method(GLTFLoader.prototype, 'load', (_url, onLoad) => {
    const scene = new THREE.Group(); scene.add(new THREE.Mesh(new THREE.BoxGeometry(4, 2, 8), new THREE.MeshStandardMaterial()));
    onLoad({scene});
  });
  const ship = new Ship(new THREE.Scene(), textureGenerator);
  assert.equal(ship.proceduralModel.visible, false);
  assert.equal(ship.shieldMesh.parent, ship.effects);
  assert.equal(ship.flameRight.parent, ship.effects);
  assert.equal(ship.effects.visible, true);
  ship.takeDamage(1);
  assert.ok(ship.shieldMaterial.opacity > 0);
});

test('iluminação solar chega aos três planetas na escala configurada', () => {
  const sun = new Sun(new THREE.Scene(), textureGenerator);
  for (const planet of CONFIG.PLANETS) {
    const received = sun.light.intensity / Math.max(Math.pow(planet.distance, sun.light.decay), 0.01) *
      Math.pow(1 - Math.pow(planet.distance / sun.light.distance, 4), 2);
    assert.ok(received > 1 && received < 5);
  }
  assert.equal(sun.light.castShadow, true);
});

function readGlb(file) {
  const buffer = fs.readFileSync(new URL('../itens/' + file, import.meta.url));
  const jsonLength = buffer.readUInt32LE(12);
  return { json: JSON.parse(buffer.subarray(20, 20 + jsonLength)), binary: buffer.subarray(28 + jsonLength) };
}

test('LOD reduz geometria e mantém os mapas e coordenadas do asteroide original', () => {
  const original = readGlb('asteroid.glb'); const lod = readGlb('asteroid-lod.glb');
  const primitive = original.json.meshes[0].primitives[0]; const reduced = lod.json.meshes[0].primitives[0];
  const originalCount = original.json.accessors[primitive.indices].count;
  const reducedCount = lod.json.accessors[reduced.indices].count;
  assert.ok(reducedCount < originalCount / 8);
  assert.deepEqual(lod.json.materials, original.json.materials);
  assert.deepEqual(reduced.attributes, primitive.attributes);
  assert.ok(lod.binary.subarray(0, original.json.buffers[0].byteLength).equals(original.binary.subarray(0, original.json.buffers[0].byteLength)));
});

test('instanciamento limita alta resolução e mantém posições/colisões dos anéis', () => {
  const field = Object.create(AsteroidField.prototype);
  field.scene = new THREE.Scene();
  field.highGeometry = new THREE.IcosahedronGeometry(0.5, 1);
  field.lowGeometry = new THREE.IcosahedronGeometry(0.5, 0);
  field.sharedMaterial = new THREE.MeshStandardMaterial();
  field.asteroids = Array.from({length: 80}, (_, i) => {
    const mesh = field.createAsteroidInstance(i, 10); mesh.position.set(i, 0, 20);
    field.scene.add(mesh); return {mesh, radius: 5};
  });
  const ring = new THREE.Group(); ring.position.set(1000, 20, 0); ring.rotation.z = 0.5;
  field.scene.add(ring);
  const rock = field.createAsteroidInstance(0, 10); rock.position.set(100, 0, 0); ring.add(rock);
  const planet = { config: {hasDenseAsteroidRing: true, ringInnerRadius: 50, ringOuterRadius: 150},
    localAsteroids: [{mesh: rock, radius: 5}], getWorldPosition: () => ring.getWorldPosition(new THREE.Vector3()) };
  field.celestialSystem = {planets: [planet]};
  field.initRendering(); field.updateInstances(new THREE.Vector3(), null);
  assert.equal(field.renderBatches.near.count, 64);
  assert.equal(field.renderBatches.far.count, 17);
  const rockWorld = rock.getWorldPosition(new THREE.Vector3());
  const matrix = new THREE.Matrix4(); field.renderBatches.far.getMatrixAt(16, matrix);
  assert.ok(new THREE.Vector3().setFromMatrixPosition(matrix).distanceTo(rockWorld) < 0.001);
  assert.equal(field.checkCollision(rockWorld.clone().add(new THREE.Vector3(1, 0, 0)), 2.5, field.celestialSystem).collided, true);
});

test('todos os caminhos de assets ativos no código existem', () => {
  const walk = dir => fs.readdirSync(dir, {withFileTypes: true}).flatMap(entry => {
    const file = new URL(entry.name + (entry.isDirectory() ? '/' : ''), dir);
    return entry.isDirectory() ? walk(file) : [file];
  });
  for (const file of walk(new URL('../src/', import.meta.url)).filter(f => f.pathname.endsWith('.js'))) {
    const source = fs.readFileSync(file, 'utf8');
    for (const match of source.matchAll(/['"](\.\/(?:assets|itens)\/[^'"]+)['"]/g)) {
      assert.ok(fs.existsSync(new URL('../' + match[1], import.meta.url)), `${file.pathname}: ${match[1]}`);
    }
  }
});

test('botões do mercado entregam parcelas e cancelam sem perder o estoque', async () => {
  const {Game} = await import('../src/main.js');
  const elements = new Map();
  const element = id => {
    const node = {style: {}, callbacks: {}, textContent: '', dataset: {},
      addEventListener(event, callback) { this.callbacks[event] = callback; },
      querySelector(selector) { return elements.get(selector.slice(1)); },
      querySelectorAll() { return []; },
      set innerHTML(html) {
        this.html = html;
        for (const match of html.matchAll(/<button[^>]*id="([^"]+)"[^>]*>/g)) {
          const button = element(match[1]); button.disabled = match[0].includes('disabled');
        }
      },
      get innerHTML() { return this.html; }
    };
    elements.set(id, node); return node;
  };
  ['market-credits', 'market-offers', 'market-active', 'market-stats'].forEach(element);
  document.getElementById = id => elements.get(id);
  const game = Object.assign(Object.create(Game.prototype), fixture());
  game.marketManager.offers = [{planetId: 'vermelho', planetName: 'Ignis', quantity: 3, reward: 400}];
  game.marketManager.acceptOffer(0);
  game.renderMarket();
  assert.equal(elements.get('claim-contract').disabled, true);
  collect(game, 'vermelho'); game.renderMarket();
  assert.equal(elements.get('claim-contract').disabled, false);
  elements.get('claim-contract').callbacks.click();
  assert.match(elements.get('market-active').innerHTML, /Entregues: 1\/3/);
  collect(game, 'vermelho'); game.renderMarket();
  elements.get('cancel-contract').callbacks.click();
  assert.equal(game.marketManager.activeContract, null);
  assert.equal(game.collectibleManager.totalCollected, 1);
  assert.equal(elements.get('market-active').textContent, 'Nenhum contrato ativo.');
});

test('laço principal pausa menus e sincroniza órbita antes de atualizar a câmera', async () => {
  const {Game} = await import('../src/main.js');
  globalThis.requestAnimationFrame = () => {};
  const game = Object.assign(Object.create(Game.prototype), fixture());
  let rendered = 0;
  let lastCameraPosition;
  Object.assign(game, {
    clock: {getDelta: () => 1 / 60},
    renderer: {render() { rendered++; }},
    audio: {updateEngine() {}, playOrbitSync() {}},
    hud: {update() {}, showNotification() {}},
    sun: {update() {}},
    asteroidField: {update() {}, updateInstances() {}, checkCollision: () => ({collided: false})},
    merchantShip: {update() {}}, starfield: {update() {}},
    lastPlanetWorldPos: new THREE.Vector3(), marketOpen: false
  });
  const planet = game.celestialSystem.planets[0];
  planet.planetGroup.position.set(10000, 0, 0);
  planet.getWorldPosition = () => planet.planetGroup.position.clone();
  game.celestialSystem.planets = [planet];
  game.celestialSystem.update = () => { planet.planetGroup.position.x += 1; };
  const shipStartX = 10000 + planet.config.radius * 2;
  game.ship.mesh.position.set(shipStartX, 0, 0);
  game.controls.updateCamera = () => { lastCameraPosition = game.ship.mesh.position.clone(); };
  game.toggleOrbitSync();
  game.animate();
  assert.equal(game.ship.mesh.position.x, shipStartX + 1);
  assert.equal(lastCameraPosition.x, shipStartX + 1);
  game.marketOpen = true;
  game.controls.keys.forward = true;
  game.animate();
  assert.equal(game.ship.mesh.position.x, shipStartX + 1);
  assert.equal(game.controls.keys.forward, false);
  game.marketOpen = false;
  game.controls.keys.forward = true;
  game.animate();
  assert.equal(game.syncedPlanet, null);
  assert.equal(game.controls.orbitLocked, false);
  assert.ok(game.ship.mesh.position.z > 0);
  assert.equal(rendered, 3);
});

test('planetas mantêm nuvens e texturas válidas sem solicitar modelos ausentes', t => {
  const requested = [];
  let loaded;
  t.mock.method(THREE.TextureLoader.prototype, 'load', url => { requested.push(url); return new THREE.Texture(); });
  t.mock.method(GLTFLoader.prototype, 'load', (url, callback) => {
    requested.push(url); loaded = callback;
  });
  const system = new CelestialSystem(new THREE.Scene(), textureGenerator);
  const red = system.planets[0]; const water = system.planets[1];
  assert.equal(red.mesh.visible, true); // Alternativa permanece até o carregamento.
  assert.equal(water.cloudsMesh.visible, true);
  assert.equal(system.planets[2].mesh.visible, true);
  system.update(1);
  const imported = new THREE.Group(); imported.add(new THREE.Mesh(new THREE.SphereGeometry(), new THREE.MeshStandardMaterial()));
  loaded({scene: imported});
  assert.equal(red.mesh.visible, false);
  assert.equal(imported.rotation.y, red.mesh.rotation.y);
  assert.equal(imported.children[0].material.map.flipY, false);
  requested.forEach(url => assert.ok(fs.existsSync(new URL('../' + url, import.meta.url)), url));
});
