// Campo de Estrelas e Partículas de Velocidade Espacial (Starfield & Warp Dust)
// Cria profundidade visual cósmica e sensação de velocidade estelar

import * as THREE from 'three';

export class Starfield {
  constructor(scene) {
    this.scene = scene;
    this.skyMesh = null;
    this.initBackgroundSkyDome();
    this.initBackgroundStars();
    this.initSpeedDust();
  }

  // Abóbada Celeste com imagem panorâmica 4K baixada pelo usuário
  initBackgroundSkyDome() {
    const loader = new THREE.TextureLoader();
    loader.load('./assets/background/space_bg.jpg', (texture) => {
      texture.mapping = THREE.EquirectangularReflectionMapping;
      texture.colorSpace = THREE.SRGBColorSpace;
      this.scene.environment = texture;
      this.scene.environmentIntensity = 0.25;

      const skyGeo = new THREE.SphereGeometry(850000, 48, 48);
      const skyMat = new THREE.MeshBasicMaterial({
        map: texture,
        side: THREE.BackSide,
        depthWrite: false
      });
      this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
      this.scene.add(this.skyMesh);
    }, undefined, (err) => {
      console.warn('Usando fundo procedural estrelado padrão.');
    });
  }

  // Estrelas de fundo distantes
  initBackgroundStars() {
    const starCount = 6500;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);

    const colorChoices = [
      new THREE.Color(0xffffff), // Branco estelar puro
      new THREE.Color(0xaad5ff), // Azul jovem quente
      new THREE.Color(0xffd599), // Dourada amarelada
      new THREE.Color(0xccaaff)  // Violeta pálida
    ];

    for (let i = 0; i < starCount; i++) {
      // Distribuição uniforme sobre uma esfera gigantesca
      const radius = 650000 + Math.random() * 250000;
      const theta = 2 * Math.PI * Math.random();
      const phi = Math.acos(2 * Math.random() - 1);

      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = radius * Math.cos(phi);

      const col = colorChoices[Math.floor(Math.random() * colorChoices.length)];
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const material = new THREE.PointsMaterial({
      size: 65,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      sizeAttenuation: true
    });

    this.stars = new THREE.Points(geometry, material);
    this.scene.add(this.stars);
  }

  // Rastros finos no volume visível da câmera, sem pontos quadrados ampliados.
  initSpeedDust() {
    this.dustCount = 240;
    this.dustNear = 16;
    this.dustFar = 260;
    this.dustMargin = 1.15;
    // x/y em coordenadas de tela; z é a profundidade à frente da câmera.
    this.dustSeeds = new Float32Array(this.dustCount * 3);
    this.dustAges = new Float32Array(this.dustCount);
    this.dustPositions = new Float32Array(this.dustCount * 6);
    this.dustColors = new Float32Array(this.dustCount * 6);
    this.dustVelocity = new THREE.Vector3();
    this.dustCameraRotation = new THREE.Quaternion();
    const geometry = new THREE.BufferGeometry();
    for (let i = 0; i < this.dustCount; i++) {
      this.resetDustParticle(i);
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(this.dustPositions, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('color', new THREE.BufferAttribute(this.dustColors, 3).setUsage(THREE.DynamicDrawUsage));
    this.dustMaterial = new THREE.LineBasicMaterial({
      color: 0xc8e2ff,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.dustTrails = new THREE.LineSegments(geometry, this.dustMaterial);
    // O volume muda com FOV/aspecto; já mantemos cada rastro dentro dele.
    this.dustTrails.frustumCulled = false;
    this.dustTrails.visible = false;
    this.scene.add(this.dustTrails);
  }

  resetDustParticle(index) {
    const offset = index * 3;
    this.dustSeeds[offset] = (Math.random() * 2 - 1) * this.dustMargin;
    this.dustSeeds[offset + 1] = (Math.random() * 2 - 1) * this.dustMargin;
    this.dustSeeds[offset + 2] = this.dustNear + Math.random() * (this.dustFar - this.dustNear);
    this.dustAges[index] = 0;
  }

  // O fluxo segue a velocidade real; o volume acompanha a câmera, inclusive no turbo.
  update(shipPosition, shipVelocity, isBoosting, delta, camera) {
    if (this.skyMesh) {
      this.skyMesh.position.copy(shipPosition);
    }
    if (!this.dustTrails || !camera) return;
    camera.getWorldPosition(this.dustTrails.position);
    camera.getWorldQuaternion(this.dustTrails.quaternion);
    this.dustCameraRotation.copy(this.dustTrails.quaternion).invert();
    this.dustVelocity.copy(shipVelocity).applyQuaternion(this.dustCameraRotation).negate();

    const speed = shipVelocity.length();
    const intensity = THREE.MathUtils.smoothstep(speed, 80, 1000);
    const targetOpacity = 0.018 * THREE.MathUtils.smoothstep(speed, 20, 80)
      + intensity * (isBoosting ? 0.24 : 0.18);
    this.dustMaterial.opacity = THREE.MathUtils.lerp(
      this.dustMaterial.opacity, targetOpacity, 1 - Math.exp(-delta * 5)
    );
    this.dustTrails.visible = this.dustMaterial.opacity > 0.001;
    const halfHeight = Math.tan(THREE.MathUtils.degToRad(camera.getEffectiveFOV()) / 2);
    const halfWidth = halfHeight * camera.aspect;
    const trailLength = Math.min(14, speed * 0.014);
    const directionScale = speed > 0 ? trailLength / speed : 0;
    // Fluxo visual reduzido para que os rastros sejam legíveis mesmo a 1.000 u/s.
    const travelTime = delta * 0.35;

    for (let i = 0; i < this.dustCount; i++) {
      const idx = i * 3;
      const oldDepth = this.dustSeeds[idx + 2];
      const depth = oldDepth - this.dustVelocity.z * travelTime;
      const x = (this.dustSeeds[idx] * oldDepth * halfWidth + this.dustVelocity.x * travelTime) / (depth * halfWidth);
      const y = (this.dustSeeds[idx + 1] * oldDepth * halfHeight + this.dustVelocity.y * travelTime) / (depth * halfHeight);
      if (depth <= this.dustNear || depth >= this.dustFar || Math.abs(x) > this.dustMargin || Math.abs(y) > this.dustMargin) {
        // Recria o segmento inteiro, sem ligar uma borda à outra nem acumular saltos.
        this.resetDustParticle(i);
      } else {
        this.dustSeeds[idx] = x;
        this.dustSeeds[idx + 1] = y;
        this.dustSeeds[idx + 2] = depth;
        this.dustAges[i] += delta;
      }
      const z = this.dustSeeds[idx + 2];
      const px = this.dustSeeds[idx] * z * halfWidth;
      const py = this.dustSeeds[idx + 1] * z * halfHeight;
      // Limita o tamanho aparente perto da câmera; brilho menor no centro da tela.
      const lengthScale = directionScale * Math.min(1, z * 0.06 / Math.max(trailLength, 0.001));
      const edge = Math.max(Math.abs(this.dustSeeds[idx]), Math.abs(this.dustSeeds[idx + 1]));
      const fade = THREE.MathUtils.smoothstep(this.dustAges[i], 0, 0.18)
        * THREE.MathUtils.smoothstep(z, this.dustNear, this.dustNear + 24)
        * (1 - THREE.MathUtils.smoothstep(z, this.dustFar - 40, this.dustFar))
        * (1 - THREE.MathUtils.smoothstep(edge, 0.95, this.dustMargin))
        * (0.25 + 0.75 * THREE.MathUtils.smoothstep(edge, 0.15, 0.75));
      const vertex = i * 6;
      this.dustPositions[vertex] = px;
      this.dustPositions[vertex + 1] = py;
      this.dustPositions[vertex + 2] = -z;
      this.dustPositions[vertex + 3] = px - this.dustVelocity.x * lengthScale;
      this.dustPositions[vertex + 4] = py - this.dustVelocity.y * lengthScale;
      this.dustPositions[vertex + 5] = -z - this.dustVelocity.z * lengthScale;
      for (let channel = 0; channel < 3; channel++) {
        this.dustColors[vertex + channel] = fade;
        this.dustColors[vertex + 3 + channel] = fade * 0.04;
      }
    }
    this.dustTrails.geometry.attributes.position.needsUpdate = true;
    this.dustTrails.geometry.attributes.color.needsUpdate = true;
  }
}
