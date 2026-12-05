// Campos e Cinturões de Asteroides com Detecção de Colisão por Esferas Delimitadoras
// Cria obstáculos dinâmicos entre as órbitas planetárias que causam dano por impacto

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CONFIG } from '../config.js';

export class AsteroidField {
  constructor(scene, textureGenerator, celestialSystem) {
    this.scene = scene;
    this.textureGenerator = textureGenerator;
    this.asteroids = []; // Lista de objetos para física e colisão
    this.group = new THREE.Group();
    this.renderBatches = null;
    this.celestialSystem = celestialSystem;

    this.scene.add(this.group);
    this.loadImportedAsteroids(celestialSystem);
  }

  loadImportedAsteroids(celestialSystem) {
    const loader = new GLTFLoader();
    const firstMesh = group => {
      let result = null;
      group.updateMatrixWorld(true);
      group.traverse(node => { if (node.isMesh && !result) result = node; });
      return result;
    };
    const normalizeGeometry = mesh => {
      const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
      geometry.computeBoundingBox();
      const center = geometry.boundingBox.getCenter(new THREE.Vector3());
      const size = geometry.boundingBox.getSize(new THREE.Vector3());
      const scale = 1 / Math.max(size.x, size.y, size.z);
      geometry.translate(-center.x, -center.y, -center.z);
      geometry.scale(scale, scale, scale);
      geometry.computeBoundingSphere();
      return geometry;
    };
    const initialize = () => {
      this.baseRadius = this.highGeometry.boundingSphere.radius;
      this.initBelts(celestialSystem);
      this.initRendering();
      this.update(0);
    };
    loader.load('./itens/asteroid.glb', gltf => {
      const source = firstMesh(gltf.scene);
      this.highGeometry = normalizeGeometry(source);
      this.sharedMaterial = source.material.clone();
      this.sharedMaterial.color.setHex(0xffffff);
      this.sharedMaterial.roughness = 0.82;
      this.sharedMaterial.metalness = 0.06;
      this.sharedMaterial.side = THREE.FrontSide;
      if (this.sharedMaterial.map) {
        this.sharedMaterial.map.colorSpace = THREE.SRGBColorSpace;
        this.sharedMaterial.map.anisotropy = this.scene.userData.maxAnisotropy || 4;
      }
      loader.load('./itens/asteroid-lod.glb', lod => {
        this.lowGeometry = normalizeGeometry(firstMesh(lod.scene));
        initialize();
      }, undefined, () => {
        console.warn('LOD indisponível: usando o modelo original com instanciamento.');
        this.lowGeometry = this.highGeometry;
        initialize();
      });
    }, undefined, () => {
      // A falha do arquivo não remove os obstáculos nem as colisões do jogo.
      this.highGeometry = new THREE.IcosahedronGeometry(0.5, 1);
      this.highGeometry.computeBoundingSphere();
      this.lowGeometry = this.highGeometry;
      this.sharedMaterial = new THREE.MeshStandardMaterial({ color: 0x9a8e80, roughness: 0.9 });
      initialize();
      console.warn('Asteroide GLB indisponível: usando rochas geométricas.');
    });
  }

  initRendering() {
    this.allAsteroids = [
      ...this.asteroids,
      ...this.celestialSystem.planets.flatMap(p => p.localAsteroids || [])
    ];
    const makeBatch = geometry => {
      const mesh = new THREE.InstancedMesh(geometry, this.sharedMaterial, this.allAsteroids.length);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      // Sombras globais ficam nos planetas, luas e naves. Milhares de rochas
      // não precisam gerar seis mapas de sombra do Sol a cada quadro.
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false; // Filtragem individual feita abaixo.
      this.scene.add(mesh);
      return mesh;
    };
    this.renderBatches = { near: makeBatch(this.highGeometry), far: makeBatch(this.lowGeometry) };
    this.frustum = new THREE.Frustum();
    this.viewProjection = new THREE.Matrix4();
    this.testSphere = new THREE.Sphere();
    this.worldPosition = new THREE.Vector3();
  }

  updateInstances(shipPosition, camera) {
    if (!this.renderBatches) return;
    if (camera) {
      camera.updateMatrixWorld(true);
      this.viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      this.frustum.setFromProjectionMatrix(this.viewProjection);
    }
    const { near, far } = this.renderBatches;
    near.count = far.count = 0;
    for (const asteroid of this.allAsteroids) {
      asteroid.mesh.updateWorldMatrix(true, false);
      this.worldPosition.setFromMatrixPosition(asteroid.mesh.matrixWorld);
      this.testSphere.set(this.worldPosition, asteroid.radius);
      if (camera && !this.frustum.intersectsSphere(this.testSphere)) continue;
      const detailed = shipPosition && near.count < 64 &&
        this.worldPosition.distanceToSquared(shipPosition) < 1200 * 1200;
      const batch = detailed ? near : far;
      batch.setMatrixAt(batch.count, asteroid.mesh.matrixWorld);
      batch.setColorAt(batch.count, asteroid.mesh.userData.tint);
      batch.count++;
    }
    for (const batch of [near, far]) {
      batch.instanceMatrix.needsUpdate = true;
      if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
    }
  }

  initBelts(celestialSystem) {
    CONFIG.ASTEROID_BELTS.forEach(belt => {
      for (let i = 0; i < belt.count; i++) {
        // Distribuição anular polar
        const radius = belt.innerRadius + Math.random() * (belt.outerRadius - belt.innerRadius);
        const theta = Math.random() * Math.PI * 2;
        const y = (Math.random() - 0.5) * belt.heightSpread;

        const x = Math.cos(theta) * radius;
        const z = Math.sin(theta) * radius;

        // Variação de tamanho da rocha
        const size = belt.minSize + Math.random() * (belt.maxSize - belt.minSize);
        const mesh = this.createAsteroidInstance(i, size);
        mesh.position.set(x, y, z);

        // Rotação inicial aleatória
        mesh.rotation.set(
          Math.random() * Math.PI,
          Math.random() * Math.PI,
          Math.random() * Math.PI
        );

        this.group.add(mesh);

        // Registro para colisão
        this.asteroids.push({
          position: mesh.position,
          radius: size * this.baseRadius,
          mesh,
          rotSpeedX: (Math.random() - 0.5) * 0.008,
          rotSpeedY: (Math.random() - 0.5) * 0.008,
          rotSpeedZ: (Math.random() - 0.5) * 0.008,
          distFromSun: radius
        });
      }
    });

    // Cinturão de Kronos: o mesmo asteroide GLB e sua versão simplificada.
    celestialSystem.planets.forEach(planet => {
      if (!planet.config.hasDenseAsteroidRing) return;

      const ringGroup = new THREE.Group();
      ringGroup.rotation.x = Math.PI / 4;
      planet.planetGroup.add(ringGroup);
      planet.ringAsteroidGroup = ringGroup;
      planet.localAsteroids = [];

      const count = planet.config.ringAsteroidCount || 140;
      for (let i = 0; i < count; i++) {
        const dist = planet.config.ringInnerRadius +
          Math.random() * (planet.config.ringOuterRadius - planet.config.ringInnerRadius);
        const theta = Math.random() * Math.PI * 2;
        const yOffset = (Math.random() - 0.5) * 90;
        const size = 16 + Math.random() * 44;
        const mesh = this.createAsteroidInstance(i, size);

        mesh.position.set(Math.cos(theta) * dist, yOffset, Math.sin(theta) * dist);
        mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
        ringGroup.add(mesh);
        planet.localAsteroids.push({
          mesh,
          radius: size * this.baseRadius,
          dist,
          theta,
          speed: 0.001 + Math.random() * 0.001
        });
      }
    });

    this.initRoamingAsteroids();

    this.scene.add(this.group);
  }

  initRoamingAsteroids() {
    const roaming = CONFIG.ROAMING_ASTEROIDS;
    if (!roaming) return;

    for (let i = 0; i < roaming.count; i++) {
      let x;
      let y;
      let z;

      do {
        x = (Math.random() - 0.5) * roaming.mapRadius * 2;
        y = (Math.random() - 0.5) * roaming.mapRadius * 0.55;
        z = (Math.random() - 0.5) * roaming.mapRadius * 2;
      } while (Math.sqrt(x * x + z * z) < CONFIG.SUN.radius + roaming.maxSize);

      const size = roaming.minSize + Math.random() * (roaming.maxSize - roaming.minSize);
      const mesh = this.createAsteroidInstance(i, size);
      mesh.position.set(x, y, z);
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      this.group.add(mesh);

      const direction = new THREE.Vector3(
        Math.random() - 0.5,
        (Math.random() - 0.5) * 0.35,
        Math.random() - 0.5
      ).normalize();
      const speed = roaming.minSpeed + Math.random() * (roaming.maxSpeed - roaming.minSpeed);

      this.asteroids.push({
        position: mesh.position,
        radius: size * this.baseRadius,
        mesh,
        velocity: direction.multiplyScalar(speed),
        rotSpeedX: (Math.random() - 0.5) * 0.014,
        rotSpeedY: (Math.random() - 0.5) * 0.014,
        rotSpeedZ: (Math.random() - 0.5) * 0.014,
        distFromSun: Math.sqrt(x * x + z * z),
        roaming: true
      });
    }
  }

  createAsteroidInstance(index, targetDiameter) {
    // Nó leve para as transformações/colisões; a geometria é desenhada em lotes.
    const instance = new THREE.Object3D();
    instance.scale.setScalar(targetDiameter);
    const colors = [0x8faaa6, 0xa68f78, 0x64758a, 0x91849b];
    instance.userData.tint = new THREE.Color(colors[index % colors.length]);
    return instance;
  }

  // Detecção rápida de colisão com a nave usando particionamento radial e verificação do anel planetário
  checkCollision(shipPosition, shipRadius = 2.5, celestialSystem = null) {
    // 1. Verificação de colisão nos asteroides do anel do planeta mais difícil
    if (celestialSystem && celestialSystem.planets) {
      for (let p = 0; p < celestialSystem.planets.length; p++) {
        const planet = celestialSystem.planets[p];
        if (planet.config.hasDenseAsteroidRing && planet.localAsteroids && planet.localAsteroids.length > 0) {
          const planetPos = planet.getWorldPosition();
          const distToPlanet = shipPosition.distanceTo(planetPos);
          if (distToPlanet <= planet.config.ringOuterRadius + 120 && distToPlanet >= planet.config.ringInnerRadius - 120) {
            const tempPos = new THREE.Vector3();
            for (let i = 0; i < planet.localAsteroids.length; i++) {
              const ast = planet.localAsteroids[i];
              ast.mesh.getWorldPosition(tempPos);
              const distSq = shipPosition.distanceToSquared(tempPos);
              const minSafe = ast.radius + shipRadius;
              if (distSq < minSafe * minSafe) {
                const normal = shipPosition.clone().sub(tempPos).normalize();
                return {
                  collided: true,
                  normal,
                  asteroid: ast,
                  damage: 30
                };
              }
            }
          }
        }
      }
    }

    // 2. Verificação nos cinturões do sistema solar
    const shipDistFromSun = Math.sqrt(
      shipPosition.x * shipPosition.x + shipPosition.z * shipPosition.z
    );

    // Só testa asteroides cujas órbitas estão próximas da distância atual da nave ao Sol
    const candidateRange = 220;

    for (let i = 0; i < this.asteroids.length; i++) {
      const ast = this.asteroids[i];

      if (Math.abs(ast.distFromSun - shipDistFromSun) > candidateRange) {
        continue;
      }

      const dx = shipPosition.x - ast.position.x;
      const dy = shipPosition.y - ast.position.y;
      const dz = shipPosition.z - ast.position.z;
      const distSq = dx * dx + dy * dy + dz * dz;

      const minSafeDist = ast.radius + shipRadius;

      if (distSq < minSafeDist * minSafeDist) {
        // Colisão confirmada!
        const normal = new THREE.Vector3(dx, dy, dz).normalize();
        return {
          collided: true,
          normal,
          asteroid: ast,
          damage: 25
        };
      }
    }

    return { collided: false };
  }

  update(delta) {
    // Rotação axial lenta e contínua dos asteroides
    for (let i = 0; i < this.asteroids.length; i++) {
      const ast = this.asteroids[i];
      ast.mesh.rotation.x += ast.rotSpeedX * delta * 60;
      ast.mesh.rotation.y += ast.rotSpeedY * delta * 60;
      ast.mesh.rotation.z += ast.rotSpeedZ * delta * 60;

      if (ast.roaming && ast.velocity) {
        ast.mesh.position.addScaledVector(ast.velocity, delta);
        ast.distFromSun = Math.sqrt(
          ast.mesh.position.x * ast.mesh.position.x +
          ast.mesh.position.z * ast.mesh.position.z
        );

        const roaming = CONFIG.ROAMING_ASTEROIDS;
        const limitX = roaming.mapRadius;
        const limitZ = roaming.mapRadius;
        const limitY = roaming.mapRadius * 0.275;

        if (Math.abs(ast.mesh.position.x) > limitX) ast.velocity.x *= -1;
        if (Math.abs(ast.mesh.position.y) > limitY) ast.velocity.y *= -1;
        if (Math.abs(ast.mesh.position.z) > limitZ) ast.velocity.z *= -1;
      }
    }
  }
}
