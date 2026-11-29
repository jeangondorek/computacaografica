// Gerador Procedural de Texturas Autorais usando HTML5 Canvas e Three.js
// Gera mapas por código; a cena também usa imagens e materiais de modelos externos.

import * as THREE from 'three';

// Ruído de gradiente 2D do tipo Perlin para geração procedural
class SimpleNoise {
  constructor(seed = 12345) {
    this.p = new Uint8Array(512);
    const perm = new Uint8Array(256);
    for (let i = 0; i < 256; i++) perm[i] = i;
    
    // Embaralha com semente
    let s = seed;
    for (let i = 255; i > 0; i--) {
      s = (s * 16807) % 2147483647;
      const j = s % (i + 1);
      const tmp = perm[i];
      perm[i] = perm[j];
      perm[j] = tmp;
    }
    for (let i = 0; i < 512; i++) {
      this.p[i] = perm[i & 255];
    }
  }

  fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
  lerp(t, a, b) { return a + t * (b - a); }
  grad(hash, x, y) {
    const h = hash & 7;
    const u = h < 4 ? x : y;
    const v = h < 4 ? y : x;
    return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
  }

  noise2D(x, y) {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const u = this.fade(xf);
    const v = this.fade(yf);

    const aa = this.p[this.p[X] + Y];
    const ab = this.p[this.p[X] + Y + 1];
    const ba = this.p[this.p[X + 1] + Y];
    const bb = this.p[this.p[X + 1] + Y + 1];

    return this.lerp(v,
      this.lerp(u, this.grad(aa, xf, yf), this.grad(ba, xf - 1, yf)),
      this.lerp(u, this.grad(ab, xf, yf - 1), this.grad(bb, xf - 1, yf - 1))
    );
  }

  // Ruído fractal (Fractal Brownian Motion)
  fbm(x, y, octaves = 5, persistence = 0.5, lacunarity = 2.0) {
    let total = 0;
    let frequency = 1;
    let amplitude = 1;
    let maxValue = 0;
    for (let i = 0; i < octaves; i++) {
      total += this.noise2D(x * frequency, y * frequency) * amplitude;
      maxValue += amplitude;
      amplitude *= persistence;
      frequency *= lacunarity;
    }
    return total / maxValue;
  }
}

export class TextureGenerator {
  constructor() {
    this.noise = new SimpleNoise(4242);
    this.cache = new Map();
  }

  // Textura do Sol (Plasma solar incandescente com manchas e convecção)
  createSunTexture(size = 1024) {
    if (this.cache.has('sun')) return this.cache.get('sun');

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size / 2;
    const ctx = canvas.getContext('2d');
    const imgData = ctx.createImageData(canvas.width, canvas.height);
    const data = imgData.data;

    for (let y = 0; y < canvas.height; y++) {
      const ny = (y / canvas.height) * Math.PI;
      const sinNy = Math.sin(ny);
      for (let x = 0; x < canvas.width; x++) {
        const nx = (x / canvas.width) * Math.PI * 2;
        // Mapeamento esférico
        const px = Math.cos(nx) * sinNy * 4;
        const py = Math.sin(nx) * sinNy * 4;

        const n1 = (this.noise.fbm(px, py, 4) + 1) * 0.5;
        const turbulence = Math.sin(px * 3 + n1 * 5) * 0.5 + 0.5;
        const val = n1 * 0.6 + turbulence * 0.4;

        const idx = (y * canvas.width + x) * 4;
        // Gradiente de plasma: branco amarelado -> laranja -> vermelho profundo
        data[idx] = 255;                     // R
        data[idx + 1] = Math.min(255, Math.floor(160 + val * 95)); // G
        data[idx + 2] = Math.min(255, Math.floor(val * 80));       // B
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(imgData, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    this.cache.set('sun', texture);
    return texture;
  }

  // Camada de nuvens semitransparentes de Oceanus
  createCloudsTexture(size = 1024) {
    if (this.cache.has('clouds')) return this.cache.get('clouds');

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size / 2;
    const ctx = canvas.getContext('2d');
    const imgData = ctx.createImageData(canvas.width, canvas.height);
    const data = imgData.data;

    for (let y = 0; y < canvas.height; y++) {
      const ny = (y / canvas.height) * Math.PI;
      const sinNy = Math.sin(ny);
      for (let x = 0; x < canvas.width; x++) {
        const nx = (x / canvas.width) * Math.PI * 2;
        const px = Math.cos(nx) * sinNy * 4;
        const py = Math.sin(nx) * sinNy * 4;

        // Turbulência de nuvens atmosféricas
        const n = (this.noise.fbm(px * 1.8, py * 1.8, 5) + 1) * 0.5;
        const density = Math.max(0, (n - 0.48) / 0.52);

        const idx = (y * canvas.width + x) * 4;
        data[idx] = 255;
        data[idx + 1] = 255;
        data[idx + 2] = 255;
        data[idx + 3] = Math.floor(density * 220); // Transparência gradual
      }
    }

    ctx.putImageData(imgData, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    this.cache.set('clouds', texture);
    return texture;
  }

  // Textura metálica futurista para a fuselagem da nave
  createHullTexture(size = 512) {
    if (this.cache.has('hull')) return this.cache.get('hull');

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    // Fundo metálico titânio escuro
    ctx.fillStyle = '#1e242d';
    ctx.fillRect(0, 0, size, size);

    // Painéis de blindagem
    ctx.strokeStyle = '#384353';
    ctx.lineWidth = 3;
    const grid = 64;
    for (let x = 0; x < size; x += grid) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size);
      ctx.stroke();
    }
    for (let y = 0; y < size; y += grid) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }

    // Rebites nos cantos dos painéis
    ctx.fillStyle = '#6b7a8d';
    for (let x = 0; x < size; x += grid) {
      for (let y = 0; y < size; y += grid) {
        ctx.beginPath();
        ctx.arc(x + 6, y + 6, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Faixa estilizada de pintura aeroespacial laranja néon
    ctx.fillStyle = '#ff7700';
    ctx.fillRect(0, size * 0.45, size, size * 0.08);

    ctx.fillStyle = '#00e5ff';
    ctx.fillRect(size * 0.1, size * 0.55, size * 0.8, 4);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.cache.set('hull', texture);
    return texture;
  }

  // Converte string de cor ou hex para rgba CSS válido
  hexToRgba(color, alpha = 1.0) {
    if (typeof color === 'number') {
      const r = (color >> 16) & 255;
      const g = (color >> 8) & 255;
      const b = color & 255;
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
    if (typeof color === 'string') {
      if (color.startsWith('rgb')) return color;
      let c = color.replace('#', '');
      if (c.length === 3) c = c.split('').map(x => x + x).join('');
      const num = parseInt(c, 16);
      if (!isNaN(num)) {
        const r = (num >> 16) & 255;
        const g = (num >> 8) & 255;
        const b = num & 255;
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
      }
    }
    return `rgba(0, 229, 255, ${alpha})`;
  }

  // Sprite circular brilhante para propulsores da nave, sol e cristais
  createGlowSprite(colorHex = '#00ffff', size = 128) {
    const key = 'glow_' + colorHex;
    if (this.cache.has(key)) return this.cache.get(key);

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.25, this.hexToRgba(colorHex, 0.95));
    grad.addColorStop(0.65, this.hexToRgba(colorHex, 0.35));
    grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    this.cache.set(key, texture);
    return texture;
  }
}
