// Gerenciador e Entidades dos Corpos Celestes (Planetas e Luas)
// Aplica conceitos fundamentais de Computação Gráfica:
// - Transformações geométricas hierárquicas (Matrizes de translação e rotação em cascata)
// - Materiais MeshStandardMaterial com iluminação difusa, rugosidade e emissão
// - Transparência, camadas atmosféricas e sistemas de anéis planetários

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CONFIG } from '../config.js';

export class CelestialSystem {
  constructor(scene, textureGenerator) {
    this.scene = scene;
    this.textureGenerator = textureGenerator;
    this.planets = [];
    this.moons = [];

    this.init();
  }

  init() {
    CONFIG.PLANETS.forEach(planetConfig => {
      const planet = this.createPlanet(planetConfig);
      this.planets.push(planet);
    });
  }

  createPlanet(config) {
    // Grupo que gira em torno do Sol (Translação Orbital)
    const orbitGroup = new THREE.Group();
    orbitGroup.rotation.y = config.orbitAngle || 0;
    this.scene.add(orbitGroup);

    // Linha de órbita elíptica/circular para orientação espacial do jogador
    const orbitLine = this.createOrbitLine(config.distance, config.color);
    this.scene.add(orbitLine);

    // Grupo do próprio planeta posicionado na sua distância orbital
    const planetGroup = new THREE.Group();
    planetGroup.position.set(config.distance, 0, 0);
    orbitGroup.add(planetGroup);

    // Criação da malha principal do planeta com materiais distintos para cada corpo celeste
    const loader = new THREE.TextureLoader();
    let material;

    if (config.type === 'red' || config.type === 'lava') {
      // 1. Planeta Vermelho: MeshStandardMaterial com crosta vulcânica HD e magma emissivo
      const redTex = loader.load('./assets/planets/planet_vermelho.png');
      redTex.colorSpace = THREE.SRGBColorSpace;
      redTex.wrapS = THREE.RepeatWrapping;
      redTex.wrapT = THREE.ClampToEdgeWrapping;
      redTex.anisotropy = this.scene.userData.maxAnisotropy || 4;
      const redEmissive = loader.load('./assets/planets/planet_vermelho_emissive.png');
      redEmissive.colorSpace = THREE.SRGBColorSpace;

      material = new THREE.MeshStandardMaterial({
        map: redTex,
        emissiveMap: redEmissive,
        emissive: new THREE.Color(0xff3300),
        emissiveIntensity: 0.35,
        roughness: 0.85,
        metalness: 0.15
      });
    } else if (config.type === 'water' || config.type === 'forest') {
      // Superfície de Oceanus com mapa UV local.
      const waterTex = loader.load('./assets/planets/planet_agua.png');
      waterTex.colorSpace = THREE.SRGBColorSpace;
      waterTex.wrapS = THREE.RepeatWrapping;
      waterTex.wrapT = THREE.ClampToEdgeWrapping;
      waterTex.anisotropy = this.scene.userData.maxAnisotropy || 4;
      material = new THREE.MeshStandardMaterial({ map: waterTex, color: 0xffffff, roughness: 0.75 });
    } else {
      // Superfície de Kronos com mapa UV local.
      const beltTex = loader.load('./assets/planets/planet_anel.png');
      beltTex.colorSpace = THREE.SRGBColorSpace;
      beltTex.wrapS = THREE.RepeatWrapping;
      beltTex.wrapT = THREE.ClampToEdgeWrapping;
      beltTex.anisotropy = this.scene.userData.maxAnisotropy || 4;
      material = new THREE.MeshStandardMaterial({ map: beltTex, color: 0xffffff, roughness: 0.82 });
    }

    const geometry = new THREE.SphereGeometry(config.radius, 64, 64);
    const planetMesh = new THREE.Mesh(geometry, material);
    planetMesh.castShadow = true;
    planetMesh.receiveShadow = true;
    planetGroup.add(planetMesh);

    // Camada de Nuvens para o planeta de Água (Oceanus)
    let cloudsMesh = null;
    let atmosphereMesh = null;
    if (config.hasClouds) {
      const cloudsTex = this.textureGenerator.createCloudsTexture();
      const cloudsGeo = new THREE.SphereGeometry(config.radius * 1.018, 48, 48);
      const cloudsMat = new THREE.MeshStandardMaterial({
        map: cloudsTex,
        transparent: true,
        opacity: 0.82,
        blending: THREE.NormalBlending,
        depthWrite: false
      });
      cloudsMesh = new THREE.Mesh(cloudsGeo, cloudsMat);
      planetGroup.add(cloudsMesh);
    }

    // Camada de Brilho Atmosférico suave
    if (config.atmosphereColor) {
      const atmoGeo = new THREE.SphereGeometry(config.radius * 1.055, 32, 32);
      const atmoMat = new THREE.MeshBasicMaterial({
        color: config.atmosphereColor,
        transparent: true,
        opacity: 0.15,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending
      });
      const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
      planetGroup.add(atmoMesh);
      atmosphereMesh = atmoMesh;
    }

    // Sistema de Anéis de Gelo para Cryo ou Anel Denso de Asteroides
    let ringsMesh = null;
    let ringAsteroidGroup = null;
    let localAsteroids = [];
    let importedModel = null;

    if (config.hasDenseAsteroidRing) {
      // AsteroidField cria o cinturão a partir de asteroid.glb.
      ringAsteroidGroup = null;
      ringsMesh = null;
    } else if (config.hasRings) {
      const ringsTex = this.textureGenerator.createRingsTexture();
      const ringGeo = new THREE.RingGeometry(config.ringInnerRadius, config.ringOuterRadius, 64);
      ringGeo.rotateX(Math.PI / 2.3);
      const ringMat = new THREE.MeshBasicMaterial({
        map: ringsTex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.88
      });
      ringsMesh = new THREE.Mesh(ringGeo, ringMat);
      planetGroup.add(ringsMesh);
    }

    // Usa o planeta/cinturão trazido pelo usuário e convertido do .blend.
    if (config.type === 'red') {
      const planetLoader = new GLTFLoader();
      planetLoader.load('./itens/planet-textured.glb', (gltf) => {
        const importedPlanet = gltf.scene;
        planetMesh.visible = false;
        importedPlanet.rotation.y = planetMesh.rotation.y;
        importedModel = importedPlanet;
        planetGroup.userData.importedModel = importedPlanet;
        const redTexture = loader.load('./assets/planets/planet_vermelho.png');
        redTexture.colorSpace = THREE.SRGBColorSpace;
        redTexture.flipY = false; // Coordenadas UV glTF.
        redTexture.wrapS = THREE.RepeatWrapping;
        redTexture.wrapT = THREE.ClampToEdgeWrapping;
        redTexture.anisotropy = this.scene.userData.maxAnisotropy || 8;
        const redEmissive = loader.load('./assets/planets/planet_vermelho_emissive.png');
        redEmissive.colorSpace = THREE.SRGBColorSpace;
        redEmissive.flipY = false;

        importedPlanet.traverse(node => {
          if (!node.isMesh) return;
          node.material = new THREE.MeshStandardMaterial({
            map: redTexture,
            emissiveMap: redEmissive,
            color: 0xffffff,
            emissive: new THREE.Color(0xff3300),
            emissiveIntensity: 0.18,
            roughness: 0.82,
            metalness: 0.08
          });
          node.castShadow = true;
          node.receiveShadow = true;
        });
        importedPlanet.scale.setScalar(config.radius);
        planetGroup.add(importedPlanet);
      }, undefined, () => {
        planetMesh.visible = true;
        console.warn('planet-textured.glb não carregou; mantendo o fallback vermelho.');
      });
    }

    // Oceanus e Kronos usam esferas com mapas UV locais. O anel de Kronos
    // é montado em AsteroidField com o modelo asteroid.glb disponível.

    // Checkpoints foram removidos: não há anel de renascimento nos planetas.
    const checkpointRing = null;
    const checkpointRingMat = null;

    // Criação das Luas Orbitais com textura lunar de alta definição
    const planetMoons = [];
    if (config.moons && config.moons.length > 0) {
      // Textura comum das luas. O mesmo objeto é usado nos materiais para que
      // o carregamento assíncrono do TextureLoader atualize todas elas.
      const moonTex = loader.load('./assets/planets/moon_hd.png');
      moonTex.colorSpace = THREE.SRGBColorSpace;
      moonTex.wrapS = THREE.RepeatWrapping;
      moonTex.wrapT = THREE.ClampToEdgeWrapping;
      moonTex.anisotropy = this.scene.userData.maxAnisotropy || 4;

      config.moons.forEach(mConfig => {
        const moonOrbitGroup = new THREE.Group();
        planetGroup.add(moonOrbitGroup);

        const moonGeo = new THREE.SphereGeometry(mConfig.radius, 32, 32);
        const moonMat = new THREE.MeshStandardMaterial({
          map: moonTex,
          // Mantém as cores e detalhes da textura baixada sem aplicar uma
          // tonalidade que possa esconder o mapa.
          color: 0xffffff,
          emissive: new THREE.Color(mConfig.color),
          emissiveIntensity: 0.04,
          roughness: 0.95,
          metalness: 0.05
        });
        const moonMesh = new THREE.Mesh(moonGeo, moonMat);
        moonMesh.castShadow = true;
        moonMesh.receiveShadow = true;
        moonMesh.position.set(mConfig.distance, 0, 0);
        moonOrbitGroup.add(moonMesh);

        const moonData = {
          name: mConfig.name,
          orbitGroup: moonOrbitGroup,
          mesh: moonMesh,
          orbitSpeed: mConfig.orbitSpeed,
          rotationSpeed: mConfig.rotationSpeed,
          radius: mConfig.radius,
          getWorldPosition: () => {
            const v = new THREE.Vector3();
            moonMesh.getWorldPosition(v);
            return v;
          }
        };
        planetMoons.push(moonData);
        this.moons.push(moonData);
      });
    }

    return {
      config,
      orbitGroup,
      planetGroup,
      mesh: planetMesh,
      importedModel,
      cloudsMesh,
      checkpointRing,
      checkpointRingMat,
      moons: planetMoons,
      ringAsteroidGroup,
      localAsteroids,
      samplesCollected: 0,
      isCheckpointActive: false,
      // Helper para obter a posição absoluta no espaço 3D global
      getWorldPosition: () => {
        const v = new THREE.Vector3();
        planetGroup.getWorldPosition(v);
        return v;
      }
    };
  }

  // Desenha a linha da órbita com Shader/Linha
  createOrbitLine(radius, colorHex) {
    const points = [];
    const segments = 128;
    for (let i = 0; i <= segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      points.push(new THREE.Vector3(Math.cos(theta) * radius, 0, Math.sin(theta) * radius));
    }
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.16
    });
    return new THREE.Line(geometry, material);
  }

  update(delta) {
    const frames = delta * 60; // Preserva as velocidades históricas de 60 FPS.
    this.planets.forEach(p => {
      // Translação orbital ao redor do Sol
      p.orbitGroup.rotation.y += p.config.orbitSpeed * frames;

      // Rotação axial do planeta
      p.mesh.rotation.y += p.config.rotationSpeed * frames;
      if (p.planetGroup.userData.importedModel) {
        p.planetGroup.userData.importedModel.rotation.y += p.config.rotationSpeed * frames;
      }

      // Movimento independente das nuvens (ventos atmosféricos)
      if (p.cloudsMesh) {
        p.cloudsMesh.rotation.y += p.config.rotationSpeed * 1.35 * frames;
      }

      // Rotação do anel perigoso de asteroides (Planeta Mais Difícil)
      if (p.ringAsteroidGroup) {
        p.ringAsteroidGroup.rotation.y += 0.0014 * frames;
      }

      // Pulsação suave do anel de checkpoint
      if (p.checkpointRing) {
        p.checkpointRing.rotation.z += 0.005 * frames;
        if (p.isCheckpointActive) {
          const pulse = 0.65 + Math.sin(Date.now() * 0.004) * 0.25;
          p.checkpointRingMat.opacity = pulse;
        }
      }

      // Translação e rotação das luas em torno do planeta
      p.moons.forEach(m => {
        m.orbitGroup.rotation.y += m.orbitSpeed * frames;
        m.mesh.rotation.y += m.rotationSpeed * frames;
      });
    });
  }
}
