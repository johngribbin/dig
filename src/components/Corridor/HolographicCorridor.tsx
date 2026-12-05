import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Artifact, ConfidenceTier } from '../../core/types';
import {
  infiniteCatalog,
  type CatalogEntry,
} from '../../core/archaeology/catalog';

interface HolographicCorridorProps {
  artifacts: Artifact[];
  selectedArtifactId: string | null;
  targetZ: number;
  isExcavating: boolean;
  onSelectArtifact: (artifact: Artifact) => void;
  onOpenCatalogEntry?: (entry: CatalogEntry, worldZ: number) => void;
  onNeedMoreTitles?: () => void;
  onCameraZChange?: (z: number) => void;
}

const TIER_STYLES: Record<
  ConfidenceTier,
  { border: string; tint: string; tintEnd: string; glowHex: number }
> = {
  verbatim: {
    border: '#fff0c4',
    tint: 'rgba(255, 234, 178, 0.34)',
    tintEnd: 'rgba(225, 190, 118, 0.10)',
    glowHex: 0xffe4a0,
  },
  reconstruction: {
    border: '#cce8ff',
    tint: 'rgba(170, 218, 255, 0.32)',
    tintEnd: 'rgba(108, 165, 235, 0.09)',
    glowHex: 0xaad8ff,
  },
  speculative: {
    border: '#e5ccff',
    tint: 'rgba(210, 174, 255, 0.30)',
    tintEnd: 'rgba(148, 108, 224, 0.09)',
    glowHex: 0xd4b0ff,
  },
};

/** Subtle procedural frosted-glass micro-grain roughness map */
function createFrostedGrainTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  let s = 9187;
  for (let i = 0; i < img.data.length; i += 4) {
    s = (s * 16807) % 2147483647;
    const v = 145 + (s % 55);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 6);
  return tex;
}

/** Soft circular radial sprite for crisp pinpoint stars (no square pixels) */
function createPinpointStarTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.22, 'rgba(240, 245, 255, 0.85)');
  grad.addColorStop(0.55, 'rgba(170, 200, 255, 0.18)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a delicate, luminous holographic manuscript texture designed
 * to catch selective UnrealBloomPass glow on its glowing border & script lines.
 */
function createHolographicPageTexture(artifact: Artifact): THREE.CanvasTexture {
  const w = 384;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const style = TIER_STYLES[artifact.metrics.tier];

  // Translucent luminous sheet fill
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, style.tint);
  bg.addColorStop(0.55, style.tintEnd);
  bg.addColorStop(1, style.tint);
  ctx.fillStyle = bg;
  ctx.fillRect(8, 8, w - 16, h - 16);

  // Bright luminous perimeter (triggers gentle bloom)
  ctx.shadowColor = style.border;
  ctx.shadowBlur = 14;
  ctx.strokeStyle = style.border;
  ctx.lineWidth = 2.6;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.shadowBlur = 0;

  // Delicate inner hairline
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(20, 20, w - 40, h - 40);

  // Header metadata
  ctx.fillStyle = style.border;
  ctx.font = '500 12px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText(`FOLIO ${artifact.folioCode}`, 34, 50);
  ctx.textAlign = 'right';
  ctx.fillText(`${artifact.metrics.compositeScore.toFixed(1)}%`, w - 34, 50);
  ctx.textAlign = 'left';

  ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.fillRect(34, 62, w - 68, 1);

  // Title
  ctx.fillStyle = '#ffffff';
  ctx.font = '500 21px "Newsreader", Georgia, serif';
  const titleWords = artifact.title.split(' ');
  let line = '';
  let y = 96;
  for (const word of titleWords) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > w - 68 && line) {
      ctx.fillText(line, 34, y);
      line = word;
      y += 26;
      if (y > 148) break;
    } else {
      line = test;
    }
  }
  if (line && y <= 148) {
    ctx.fillText(line, 34, y);
    y += 32;
  }

  // Crisp glowing calligraphic body text
  ctx.fillStyle = 'rgba(255, 253, 248, 0.94)';
  ctx.font = '400 15px "Newsreader", Georgia, serif';
  const bodyWords = artifact.excavatedText.split(/\s+/);
  let bodyLine = '';
  for (const word of bodyWords) {
    const test = bodyLine ? `${bodyLine} ${word}` : word;
    if (ctx.measureText(test).width > w - 68) {
      ctx.fillText(bodyLine, 34, y);
      bodyLine = word;
      y += 22;
      if (y > 426) break;
    } else {
      bodyLine = test;
    }
  }
  if (bodyLine && y <= 426) {
    ctx.fillText(bodyLine, 34, y);
  }

  // Fine bottom probability waveform
  const barY = 466;
  ctx.fillStyle = style.border;
  const barCount = 48;
  const step = Math.max(1, Math.floor(artifact.tokens.length / barCount));
  for (let i = 0; i < barCount; i++) {
    const tok = artifact.tokens[i * step];
    const bh = tok ? Math.max(3, tok.prob * 22) : 5;
    ctx.globalAlpha = tok ? 0.35 + tok.prob * 0.65 : 0.3;
    ctx.fillRect(34 + i * 6.5, barY - bh / 2, 2.5, bh);
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Creates a gracefully curved 3D holographic manuscript geometry */
function createCurvedPageGeometry(width = 1.28, height = 1.72): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 14, 14);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    // Gentle organic S-curve like a weightless floating page
    const curveZ = Math.sin((x / width) * Math.PI * 0.85) * 0.11 + Math.cos((y / height) * Math.PI) * 0.04;
    pos.setZ(i, curveZ);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Custom GLSL Milky Way cosmic nebula backdrop shader for the central starry slit */
function createMilkyWayBackdrop(): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(70, 220);
  const mat = new THREE.ShaderMaterial({
    depthWrite: false,
    transparent: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 5; i++) {
          v += a * noise(p);
          p = p * 2.05 + vec2(13.2, 7.8);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        // Seamless deep midnight indigo night sky
        vec3 base = vec3(0.016, 0.028, 0.082);

        // Diagonal Milky Way dust column smoothly fading out toward upper & outer edges
        float centerDist = abs((vUv.x - 0.5) * 4.2 + (vUv.y - 0.35) * 0.25);
        float band = exp(-centerDist * centerDist * 4.0);
        float verticalFade = smoothstep(0.04, 0.25, vUv.y) * smoothstep(0.95, 0.45, vUv.y);
        float cloud = fbm(vec2(vUv.x * 6.0, vUv.y * 12.0 + uTime * 0.003));
        float cloud2 = fbm(vec2(vUv.x * 12.0 - 2.0, vUv.y * 18.0));

        vec3 nebulaCold = vec3(0.14, 0.22, 0.44);
        vec3 nebulaWarm = vec3(0.28, 0.26, 0.36);
        vec3 dust = mix(nebulaCold, nebulaWarm, cloud2) * band * verticalFade * smoothstep(0.32, 0.86, cloud) * 0.62;

        vec3 col = base + dust;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

/** Draws a crisp, titled holographic folio onto a reusable canvas for the infinite flowing stream */
function drawCatalogFolioCanvas(
  canvas: HTMLCanvasElement,
  entry: CatalogEntry
) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const palette =
    entry.accent === 'gold'
      ? {
          border: '#ffeaaf',
          tintA: 'rgba(255, 232, 172, 0.30)',
          tintB: 'rgba(218, 182, 108, 0.08)',
          sub: 'rgba(255, 234, 182, 0.85)',
        }
      : entry.accent === 'blue'
      ? {
          border: '#c4e4ff',
          tintA: 'rgba(165, 215, 255, 0.28)',
          tintB: 'rgba(98, 156, 228, 0.08)',
          sub: 'rgba(196, 228, 255, 0.85)',
        }
      : {
          border: '#e2c6ff',
          tintA: 'rgba(206, 170, 255, 0.28)',
          tintB: 'rgba(138, 102, 218, 0.08)',
          sub: 'rgba(226, 198, 255, 0.85)',
        };

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, palette.tintA);
  bg.addColorStop(0.55, palette.tintB);
  bg.addColorStop(1, palette.tintA);
  ctx.fillStyle = bg;
  ctx.fillRect(8, 8, w - 16, h - 16);

  ctx.shadowColor = palette.border;
  ctx.shadowBlur = 12;
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 2.4;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.shadowBlur = 0;

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(18, 18, w - 36, h - 36);

  // Domain eyebrow
  ctx.fillStyle = palette.sub;
  ctx.font = '500 11px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText(entry.domain.toUpperCase(), 30, 48);

  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(30, 60, w - 60, 1);

  // Crisp editorial title in Newsreader
  ctx.fillStyle = '#ffffff';
  ctx.font = '500 24px "Newsreader", Georgia, serif';
  const words = entry.title.split(' ');
  let line = '';
  let y = 104;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > w - 60 && line) {
      ctx.fillText(line, 30, y);
      line = word;
      y += 30;
      if (y > 205) break;
    } else {
      line = test;
    }
  }
  if (line && y <= 205) {
    ctx.fillText(line, 30, y);
    y += 36;
  }

  // Delicate luminous manuscript cadence bars beneath title
  ctx.fillStyle = 'rgba(255, 252, 244, 0.28)';
  let seed = Math.abs(entry.slotIndex * 97 + 13) + 1;
  for (let row = 0; row < 6; row++) {
    const lineY = Math.max(y + 6, 224) + row * 19;
    if (lineY > h - 62) break;
    seed = (seed * 16807) % 2147483647;
    const lineW = (w - 86) * (0.45 + ((seed % 100) / 100) * 0.55);
    ctx.fillRect(30, lineY, lineW, 2);
  }

  // Bottom whisper prompt
  ctx.fillStyle = palette.sub;
  ctx.font = '500 10px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText(`FOLIO #${String(Math.abs(entry.slotIndex) + 101).padStart(4, '0')}`, 30, h - 30);
  ctx.textAlign = 'right';
  ctx.fillText('DIG →', w - 30, h - 30);
  ctx.textAlign = 'left';
}

export function HolographicCorridor({
  artifacts,
  selectedArtifactId,
  targetZ,
  isExcavating,
  onSelectArtifact,
  onOpenCatalogEntry,
  onNeedMoreTitles,
  onCameraZChange,
}: HolographicCorridorProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [hoveredTitle, setHoveredTitle] = useState<string | null>(null);

  const targetZRef = useRef(targetZ);
  const selectedIdRef = useRef(selectedArtifactId);
  const isExcavatingRef = useRef(isExcavating);
  const onSelectRef = useRef(onSelectArtifact);
  const onOpenCatalogRef = useRef(onOpenCatalogEntry);
  const onNeedMoreRef = useRef(onNeedMoreTitles);
  const onCameraZRef = useRef(onCameraZChange);
  const artifactsRef = useRef(artifacts);

  const folioGroupRef = useRef<THREE.Group | null>(null);
  const folioMeshesRef = useRef<
    Map<
      string,
      {
        group: THREE.Group;
        mesh: THREE.Mesh;
        baseY: number;
        baseRotY: number;
        phase: number;
      }
    >
  >(new Map());

  useEffect(() => {
    targetZRef.current = targetZ;
  }, [targetZ]);

  useEffect(() => {
    selectedIdRef.current = selectedArtifactId;
  }, [selectedArtifactId]);

  useEffect(() => {
    isExcavatingRef.current = isExcavating;
  }, [isExcavating]);

  useEffect(() => {
    onSelectRef.current = onSelectArtifact;
    onOpenCatalogRef.current = onOpenCatalogEntry;
    onNeedMoreRef.current = onNeedMoreTitles;
    onCameraZRef.current = onCameraZChange;
  }, [onSelectArtifact, onOpenCatalogEntry, onNeedMoreTitles, onCameraZChange]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth;
    const height = container.clientHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#040817');
    scene.fog = new THREE.FogExp2('#060c20', 0.0085);

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 340);
    camera.position.set(0, 2.35, targetZRef.current + 12);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    container.appendChild(renderer.domElement);

    // Real PBR Environment Map so antique brushed brass & frosted glass gleam naturally
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.42;

    // Post-processing: RenderPass + Selective UnrealBloomPass + OutputPass
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.55, // crisp ethereal hologram glow
      0.65,
      0.78 // keeps books moody & crisp while blooming glowing manuscripts
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());

    // Moody scholarly gallery lighting (prevents whiteout so holograms pop!)
    const ambient = new THREE.AmbientLight(0x6d82ad, 0.62);
    scene.add(ambient);

    const hemi = new THREE.HemisphereLight(0x9fb8e8, 0x10162c, 0.72);
    scene.add(hemi);

    const dirKey = new THREE.DirectionalLight(0xf6e6c8, 0.68);
    dirKey.position.set(6, 22, 14);
    scene.add(dirKey);

    // Soft traveling gallery lights anchored to camera
    const camWarmLight = new THREE.PointLight(0xffdfb0, 8.5, 36, 1.6);
    camWarmLight.position.set(0, 4.0, -3);
    camera.add(camWarmLight);

    const camCoolFill = new THREE.PointLight(0x88b4f0, 7.5, 48, 1.6);
    camCoolFill.position.set(0, 8.5, -18);
    camera.add(camCoolFill);
    scene.add(camera);

    // =========================================================================
    // 1. INFINITE CORRIDOR SHELL GROUP (Treadmill-tiled seamlessly around camera)
    // =========================================================================
    const corridorShell = new THREE.Group();
    scene.add(corridorShell);

    // REAL PLANAR MIRROR FLOOR (Reflector) + TINTED OBSIDIAN SHEEN + BRASS RAILS
    const mirrorGeo = new THREE.PlaneGeometry(16, 420);
    const reflector = new Reflector(mirrorGeo, {
      clipBias: 0.004,
      textureWidth: Math.min(1024, width * window.devicePixelRatio),
      textureHeight: Math.min(1024, height * window.devicePixelRatio),
      color: 0x4b5c87,
    });
    reflector.rotation.x = -Math.PI / 2;
    reflector.position.set(0, 0, -110);
    corridorShell.add(reflector);

    // Deep midnight-indigo obsidian glaze over reflector for subtle luxury reflections
    const glazeMat = new THREE.MeshStandardMaterial({
      color: 0x060b20,
      transparent: true,
      opacity: 0.78,
      roughness: 0.14,
      metalness: 0.55,
    });
    const floorGlaze = new THREE.Mesh(new THREE.PlaneGeometry(16, 420), glazeMat);
    floorGlaze.rotation.x = -Math.PI / 2;
    floorGlaze.position.set(0, 0.008, -110);
    corridorShell.add(floorGlaze);

    // Sleek dark antique brushed-brass architectural material (matches concept render!)
    const antiqueBrassMat = new THREE.MeshStandardMaterial({
      color: 0x9e895c,
      roughness: 0.28,
      metalness: 0.9,
      emissive: 0x261f10,
      emissiveIntensity: 0.25,
    });

    const darkBronzeMat = new THREE.MeshStandardMaterial({
      color: 0x4b4230,
      roughness: 0.36,
      metalness: 0.86,
    });

    // Double inlaid brass floor rails down the gallery
    for (const rx of [-3.05, -2.78, 2.78, 3.05]) {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 0.018, 420),
        antiqueBrassMat
      );
      rail.position.set(rx, 0.016, -110);
      corridorShell.add(rail);
    }

    // =========================================================================
    // 2. REAL 3D ARCHITECTURAL GLASS & BRASS LIBRARY TOWERS + REAL 3D BOOKS
    // =========================================================================
    const bayCount = 60; // Spans Z = +49 to -245 around the camera, tiled infinitely!
    const baySpacing = 4.9;
    const levelsPerTower = 6;
    const levelHeight = 2.45;
    const towerHeight = levelsPerTower * levelHeight; // 14.7 units tall!
    const towerW = 2.6;
    const towerD = 2.9;

    const totalForegroundTowers = bayCount * 2;
    // Also add recessed secondary stacks behind the main aisle for true architectural depth
    const backBayCount = 40;
    const totalBackTowers = backBayCount * 2;

    // A) Softly lit interior spine backing inside each tower (moody archival slate glow)
    const coreGeo = new THREE.BoxGeometry(towerW - 0.72, towerHeight - 0.4, towerD - 0.72);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x2c364d,
      emissive: 0x1e263b,
      emissiveIntensity: 0.45,
      roughness: 0.86,
      metalness: 0.05,
    });
    const coreMesh = new THREE.InstancedMesh(
      coreGeo,
      coreMat,
      totalForegroundTowers + totalBackTowers
    );

    // B) Heavy dark-bronze pedestal plinth at the base of every tower
    const plinthGeo = new THREE.BoxGeometry(towerW + 0.16, 0.46, towerD + 0.16);
    const plinthMesh = new THREE.InstancedMesh(
      plinthGeo,
      darkBronzeMat,
      totalForegroundTowers + totalBackTowers
    );

    // C) Slim horizontal antique brushed-brass shelf dividers wrapping each tower
    const shelfTrimGeo = new THREE.BoxGeometry(towerW + 0.1, 0.095, towerD + 0.1);
    const shelfTrimMesh = new THREE.InstancedMesh(
      shelfTrimGeo,
      antiqueBrassMat,
      (totalForegroundTowers + totalBackTowers) * (levelsPerTower + 1)
    );

    // D) 4 vertical slim antique brass corner pilasters per foreground tower
    const postGeo = new THREE.BoxGeometry(0.085, towerHeight + 0.2, 0.085);
    const postMesh = new THREE.InstancedMesh(
      postGeo,
      antiqueBrassMat,
      totalForegroundTowers * 4
    );

    // E) Translucent physical frosted-glass vitrine panels enclosing the 3D books!
    const frostedGrain = createFrostedGrainTexture();
    const glassBoxGeo = new THREE.BoxGeometry(towerW, towerHeight, towerD);
    const frostedGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xa4b4d2,
      emissive: 0x1c253d,
      emissiveIntensity: 0.22,
      roughness: 0.46,
      roughnessMap: frostedGrain,
      metalness: 0.05,
      clearcoat: 0.35,
      clearcoatRoughness: 0.4,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    const glassMesh = new THREE.InstancedMesh(
      glassBoxGeo,
      frostedGlassMat,
      totalForegroundTowers + totalBackTowers
    );

    // F) REAL 3D INSTANCED ANTIQUE BOOKS on BOTH aisle face AND front (+Z) face!
    const booksPerAisleShelf = 9;
    const booksPerFrontShelf = 7;
    const maxBooks =
      totalForegroundTowers *
      levelsPerTower *
      (booksPerAisleShelf + booksPerFrontShelf);
    const bookGeo = new THREE.BoxGeometry(1, 1, 1);
    const bookMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.05,
      emissive: 0x1e1b16,
      emissiveIntensity: 0.2,
    });
    const bookMesh = new THREE.InstancedMesh(bookGeo, bookMat, maxBooks);

    // Rich antique vellum, warm parchment, leather umber, linen, and slate-blue bindings
    const bookPalette = [
      new THREE.Color('#cfc0a6'), // warm antique vellum
      new THREE.Color('#baa787'), // parchment
      new THREE.Color('#9e8d70'), // aged linen
      new THREE.Color('#827058'), // warm leather tan
      new THREE.Color('#615240'), // dark umber leather
      new THREE.Color('#473c30'), // espresso folio
      new THREE.Color('#66748e'), // muted slate cloth
      new THREE.Color('#3f4b63'), // deep indigo binding
      new THREE.Color('#ddd2bc'), // ivory manuscript
    ];

    const dummy = new THREE.Object3D();
    let towerIdx = 0;
    let trimIdx = 0;
    let postIdx = 0;
    let bookIdx = 0;

    let seed = 7331;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < bayCount; i++) {
      const z = 49 - i * baySpacing;
      for (const side of [-1, 1]) {
        const x = side * 4.85;

        // Tower core, glass envelope, and dark bronze plinth
        dummy.position.set(x, towerHeight / 2 + 0.35, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        coreMesh.setMatrixAt(towerIdx, dummy.matrix);
        glassMesh.setMatrixAt(towerIdx, dummy.matrix);

        dummy.position.set(x, 0.23, z);
        dummy.updateMatrix();
        plinthMesh.setMatrixAt(towerIdx, dummy.matrix);

        // Horizontal brass shelf dividers
        for (let l = 0; l <= levelsPerTower; l++) {
          dummy.position.set(x, 0.46 + l * levelHeight, z);
          dummy.updateMatrix();
          shelfTrimMesh.setMatrixAt(trimIdx++, dummy.matrix);
        }

        // 4 slim brass corner pilasters
        for (const px of [-towerW / 2, towerW / 2]) {
          for (const pz of [-towerD / 2, towerD / 2]) {
            dummy.position.set(x + px, towerHeight / 2 + 0.35, z + pz);
            dummy.updateMatrix();
            postMesh.setMatrixAt(postIdx++, dummy.matrix);
          }
        }

        // Populate REAL 3D books on BOTH the aisle-facing side AND front (+Z) face!
        const aisleFaceX = x - side * (towerW / 2 - 0.36);
        const frontFaceZ = z + towerD / 2 - 0.34;
        for (let l = 0; l < levelsPerTower; l++) {
          const shelfY = 0.52 + l * levelHeight;

          // Aisle-facing row
          const usableZ = towerD - 0.48;
          const slotZ = usableZ / booksPerAisleShelf;
          for (let b = 0; b < booksPerAisleShelf; b++) {
            const bookThick = slotZ * (0.68 + rand() * 0.26);
            const bookH = levelHeight * (0.54 + rand() * 0.32);
            const bookDepth = 0.56 + rand() * 0.2;
            const zPos = z - usableZ / 2 + slotZ * (b + 0.5);
            const lean = (rand() - 0.5) * 0.09;

            dummy.position.set(
              aisleFaceX + side * (bookDepth * 0.14),
              shelfY + bookH / 2,
              zPos
            );
            dummy.rotation.set(lean, 0, 0);
            dummy.scale.set(bookDepth, bookH, bookThick);
            dummy.updateMatrix();

            bookMesh.setMatrixAt(bookIdx, dummy.matrix);
            bookMesh.setColorAt(
              bookIdx,
              bookPalette[Math.floor(rand() * bookPalette.length)]
            );
            bookIdx++;
          }

          // Front (+Z) face row (so foreground glass bays show rich rows of books head-on!)
          const usableX = towerW - 0.52;
          const slotX = usableX / booksPerFrontShelf;
          for (let b = 0; b < booksPerFrontShelf; b++) {
            const bookThick = slotX * (0.68 + rand() * 0.26);
            const bookH = levelHeight * (0.54 + rand() * 0.32);
            const bookDepth = 0.52 + rand() * 0.18;
            const xPos = x - usableX / 2 + slotX * (b + 0.5);
            const lean = (rand() - 0.5) * 0.08;

            dummy.position.set(
              xPos,
              shelfY + bookH / 2,
              frontFaceZ - bookDepth * 0.14
            );
            dummy.rotation.set(0, 0, lean);
            dummy.scale.set(bookThick, bookH, bookDepth);
            dummy.updateMatrix();

            bookMesh.setMatrixAt(bookIdx, dummy.matrix);
            bookMesh.setColorAt(
              bookIdx,
              bookPalette[Math.floor(rand() * bookPalette.length)]
            );
            bookIdx++;
          }
        }

        towerIdx++;
      }
    }

    // Populate secondary background gallery stacks visible through the cross-aisles!
    for (let i = 0; i < backBayCount; i++) {
      const z = 49 - i * (baySpacing * 1.5);
      for (const side of [-1, 1]) {
        const x = side * 8.6;
        dummy.position.set(x, towerHeight / 2 + 0.35, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        coreMesh.setMatrixAt(towerIdx, dummy.matrix);
        glassMesh.setMatrixAt(towerIdx, dummy.matrix);

        dummy.position.set(x, 0.23, z);
        dummy.updateMatrix();
        plinthMesh.setMatrixAt(towerIdx, dummy.matrix);

        for (let l = 0; l <= levelsPerTower; l++) {
          dummy.position.set(x, 0.46 + l * levelHeight, z);
          dummy.updateMatrix();
          shelfTrimMesh.setMatrixAt(trimIdx++, dummy.matrix);
        }
        towerIdx++;
      }
    }

    coreMesh.instanceMatrix.needsUpdate = true;
    plinthMesh.instanceMatrix.needsUpdate = true;
    shelfTrimMesh.instanceMatrix.needsUpdate = true;
    postMesh.instanceMatrix.needsUpdate = true;
    glassMesh.instanceMatrix.needsUpdate = true;
    bookMesh.instanceMatrix.needsUpdate = true;
    if (bookMesh.instanceColor) bookMesh.instanceColor.needsUpdate = true;

    corridorShell.add(coreMesh);
    corridorShell.add(bookMesh);
    corridorShell.add(plinthMesh);
    corridorShell.add(shelfTrimMesh);
    corridorShell.add(postMesh);
    corridorShell.add(glassMesh);

    // =========================================================================
    // 2B. SOARING CELESTIAL BRASS ARCHES OVERHEAD (Cathedral Perspective Rhythm)
    // =========================================================================
    const archCount = 10; // Spaced every 6 bays (29.4 units) for seamless infinite tiling
    const archGeo = new THREE.TorusGeometry(3.65, 0.055, 10, 40, Math.PI);
    const archMesh = new THREE.InstancedMesh(archGeo, antiqueBrassMat, archCount);
    const archRibGeo = new THREE.BoxGeometry(7.3, 0.06, 0.14);
    const archRibMesh = new THREE.InstancedMesh(archRibGeo, darkBronzeMat, archCount);

    for (let a = 0; a < archCount; a++) {
      const z = 49 - a * (baySpacing * 6);
      dummy.position.set(0, 12.6, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 0.72, 1);
      dummy.updateMatrix();
      archMesh.setMatrixAt(a, dummy.matrix);

      dummy.position.set(0, 12.6, z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      archRibMesh.setMatrixAt(a, dummy.matrix);
    }
    archMesh.instanceMatrix.needsUpdate = true;
    archRibMesh.instanceMatrix.needsUpdate = true;
    corridorShell.add(archMesh);
    corridorShell.add(archRibMesh);

    // =========================================================================
    // 2C. AMBIENT UPPER-GALLERY HOLOGRAPHIC MANUSCRIPTS (Infinite Depth Alive!)
    // =========================================================================
    const createAmbientGhostTex = (warm: boolean) => {
      const c = document.createElement('canvas');
      c.width = 160;
      c.height = 220;
      const g = c.getContext('2d')!;
      const col = warm ? 'rgba(255, 232, 172, ' : 'rgba(168, 214, 255, ';
      const grad = g.createLinearGradient(0, 0, 160, 220);
      grad.addColorStop(0, `${col}0.24)`);
      grad.addColorStop(0.5, `${col}0.07)`);
      grad.addColorStop(1, `${col}0.18)`);
      g.fillStyle = grad;
      g.fillRect(6, 6, 148, 208);
      g.strokeStyle = `${col}0.75)`;
      g.lineWidth = 2;
      g.strokeRect(7, 7, 146, 206);
      // Fine glowing script lines
      g.fillStyle = `${col}0.62)`;
      for (let row = 0; row < 12; row++) {
        const wLine = 65 + ((row * 37) % 52);
        g.fillRect(20, 28 + row * 14, wLine, 2);
      }
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };

    const ghostWarmTex = createAmbientGhostTex(true);
    const ghostCoolTex = createAmbientGhostTex(false);
    const ghostPageGeo = createCurvedPageGeometry(0.95, 1.3);
    const ghostWarmMat = new THREE.MeshBasicMaterial({
      map: ghostWarmTex,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const ghostCoolMat = new THREE.MeshBasicMaterial({
      map: ghostCoolTex,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });

    const ghostWarmCount = 20;
    const ghostCoolCount = 20;
    const ghostWarmMesh = new THREE.InstancedMesh(ghostPageGeo, ghostWarmMat, ghostWarmCount);
    const ghostCoolMesh = new THREE.InstancedMesh(ghostPageGeo, ghostCoolMat, ghostCoolCount);

    for (let i = 0; i < ghostWarmCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = 42 - i * 14.2 - 3.5;
      const y = 5.6 + (i % 4) * 1.75;
      dummy.position.set(side * 3.1, y, z);
      dummy.rotation.set(0, side * -0.58, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ghostWarmMesh.setMatrixAt(i, dummy.matrix);
    }
    for (let i = 0; i < ghostCoolCount; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const z = 36 - i * 14.2 - 7.0;
      const y = 6.2 + ((i + 2) % 4) * 1.65;
      dummy.position.set(side * 3.15, y, z);
      dummy.rotation.set(0, side * -0.54, 0);
      dummy.scale.set(0.94, 0.94, 0.94);
      dummy.updateMatrix();
      ghostCoolMesh.setMatrixAt(i, dummy.matrix);
    }
    ghostWarmMesh.instanceMatrix.needsUpdate = true;
    ghostCoolMesh.instanceMatrix.needsUpdate = true;
    corridorShell.add(ghostWarmMesh);
    corridorShell.add(ghostCoolMesh);

    // =========================================================================
    // 2C-II. INFINITE FLOWING STREAM OF UNIQUE, CLICKABLE TITLED FOLIOS
    // =========================================================================
    // Rolling pool of 34 individually-textured curved folios that dynamically
    // recycle ahead of the camera as you glide infinitely through the library.
    const STREAM_POOL_SIZE = 34;
    const STREAM_SLOT_SPACING = 5.4;
    const catalogGroup = new THREE.Group();
    scene.add(catalogGroup);

    const streamPageGeo = createCurvedPageGeometry(1.22, 1.64);
    const streamHaloGeo = createCurvedPageGeometry(1.48, 1.94);

    interface StreamSlotItem {
      group: THREE.Group;
      mesh: THREE.Mesh;
      haloMat: THREE.MeshBasicMaterial;
      canvas: HTMLCanvasElement;
      texture: THREE.CanvasTexture;
      slotIndex: number;
      entry: CatalogEntry;
      baseY: number;
      baseRotY: number;
      phase: number;
    }

    const streamPool: StreamSlotItem[] = [];
    const assignSlot = (item: StreamSlotItem, slotIndex: number) => {
      const entry = infiniteCatalog.getEntryForSlot(slotIndex);
      item.slotIndex = slotIndex;
      item.entry = entry;

      const side = Math.abs(slotIndex) % 2 === 0 ? -1 : 1;
      const worldZ = -slotIndex * STREAM_SLOT_SPACING;
      const baseY = 2.05 + ((Math.abs(slotIndex) * 0.73) % 1.9);
      const baseRotY = side === -1 ? 0.58 : -0.58;

      item.baseY = baseY;
      item.baseRotY = baseRotY;
      item.group.position.set(side * 2.82, baseY, worldZ);
      item.group.rotation.y = baseRotY;

      drawCatalogFolioCanvas(item.canvas, entry);
      item.texture.needsUpdate = true;

      item.haloMat.color.setHex(
        entry.accent === 'gold'
          ? 0xffe29c
          : entry.accent === 'blue'
          ? 0xa4d4ff
          : 0xd4b0ff
      );
      item.mesh.userData.streamItem = item;
    };

    for (let i = 0; i < STREAM_POOL_SIZE; i++) {
      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = 428;
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;

      const mat = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(streamPageGeo, mat);

      const haloMat = new THREE.MeshBasicMaterial({
        color: 0xffe29c,
        transparent: true,
        opacity: 0.12,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const halo = new THREE.Mesh(streamHaloGeo, haloMat);
      halo.position.z = -0.04;

      const group = new THREE.Group();
      group.add(mesh);
      group.add(halo);
      catalogGroup.add(group);

      const initialSlot = i - 2;
      const item: StreamSlotItem = {
        group,
        mesh,
        haloMat,
        canvas,
        texture,
        slotIndex: initialSlot,
        entry: infiniteCatalog.getEntryForSlot(initialSlot),
        baseY: 2.2,
        baseRotY: 0.58,
        phase: i * 0.85,
      };
      assignSlot(item, initialSlot);
      streamPool.push(item);
    }
    let lastWindowStart = -2;
    let maxSlotRequested = 0;

    // =========================================================================
    // 2D. LIVE EXCAVATION PULSE SCANNER WAVE (Sweeps down stacks while probing)
    // =========================================================================
    const pulseGroup = new THREE.Group();
    const pulseLineMat = new THREE.MeshBasicMaterial({
      color: 0xffdf94,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const pulseFloorBar = new THREE.Mesh(
      new THREE.PlaneGeometry(7.0, 0.22),
      pulseLineMat
    );
    pulseFloorBar.rotation.x = -Math.PI / 2;
    pulseFloorBar.position.y = 0.04;
    pulseGroup.add(pulseFloorBar);

    const pulseLeftBar = new THREE.Mesh(
      new THREE.PlaneGeometry(0.14, 14.5),
      pulseLineMat
    );
    pulseLeftBar.rotation.y = Math.PI / 2;
    pulseLeftBar.position.set(-3.45, 7.25, 0);
    pulseGroup.add(pulseLeftBar);

    const pulseRightBar = new THREE.Mesh(
      new THREE.PlaneGeometry(0.14, 14.5),
      pulseLineMat
    );
    pulseRightBar.rotation.y = -Math.PI / 2;
    pulseRightBar.position.set(3.45, 7.25, 0);
    pulseGroup.add(pulseRightBar);
    scene.add(pulseGroup);

    // =========================================================================
    // 3. MILKY WAY COSMIC BACKDROP + FINE PINPOINT STARFIELD
    // =========================================================================
    const milkyWay = createMilkyWayBackdrop();
    milkyWay.position.set(0, 48, -280);
    scene.add(milkyWay);

    const starTex = createPinpointStarTexture();
    const starCount = 2600;
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const cGold = new THREE.Color('#ffebc2');
    const cBlue = new THREE.Color('#b8d6ff');
    const cWhite = new THREE.Color('#ffffff');

    for (let i = 0; i < starCount; i++) {
      // Keep stars strictly in the starry sky slit above/beyond the aisle — zero giant clutter in your face!
      starPositions[i * 3] = (Math.random() - 0.5) * 14;
      starPositions[i * 3 + 1] = 2.0 + Math.random() * 36;
      starPositions[i * 3 + 2] = -55 - Math.random() * 220;

      const p = Math.random();
      const col = p < 0.3 ? cGold : p < 0.65 ? cBlue : cWhite;
      starColors[i * 3] = col.r;
      starColors[i * 3 + 1] = col.g;
      starColors[i * 3 + 2] = col.b;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starMat = new THREE.PointsMaterial({
      size: 0.24,
      map: starTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const stars = new THREE.Points(starGeo, starMat);
    corridorShell.add(stars);

    // Group holding curved glowing holographic manuscript pages
    const folioGroup = new THREE.Group();
    scene.add(folioGroup);
    folioGroupRef.current = folioGroup;

    // Input & Raycasting
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2(-99, -99);
    const mouseParallax = { x: 0, y: 0 };
    const keysPressed = new Set<string>();
    let hoveredId: string | null = null;

    const handleWheel = (e: WheelEvent) => {
      if (e.target !== renderer.domElement) return;
      e.preventDefault();
      // Truly infinite glide down or up the archive corridor!
      targetZRef.current -= e.deltaY * 0.036;
    };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      mouseParallax.x = pointer.x * 0.32;
      mouseParallax.y = pointer.y * 0.16;
    };

    const handleClick = (e: MouseEvent) => {
      if (e.target !== renderer.domElement) return;
      raycaster.setFromCamera(pointer, camera);

      // 1. Check active session excavated folios first
      const meshes = Array.from(folioMeshesRef.current.values()).map((v) => v.mesh);
      const hits = raycaster.intersectObjects(meshes, false);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData.artifactId as string | undefined;
        const found = artifactsRef.current.find((a) => a.id === hitId);
        if (found) {
          onSelectRef.current(found);
          return;
        }
      }

      // 2. Check the infinite flowing stream of unique titled catalog folios!
      if (!isExcavatingRef.current && onOpenCatalogRef.current) {
        const streamHits = raycaster.intersectObjects(
          streamPool.map((s) => s.mesh),
          false
        );
        if (streamHits.length > 0 && streamHits[0].distance < 85) {
          const item = streamHits[0].object.userData.streamItem as
            | StreamSlotItem
            | undefined;
          if (item) {
            onOpenCatalogRef.current(
              item.entry,
              Math.round(item.group.position.z)
            );
          }
        }
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (['ArrowUp', 'ArrowDown', 'w', 'W', 's', 'S', 'Shift'].includes(e.key)) {
        keysPressed.add(e.key.toLowerCase());
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysPressed.delete(e.key.toLowerCase());
    };

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer.setSize(w, h);
      bloomPass.resolution.set(w, h);
    };

    renderer.domElement.addEventListener('wheel', handleWheel, { passive: false });
    window.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('click', handleClick);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('resize', handleResize);

    let rafId = 0;
    let lastFrameTime = 0;
    let lastReportedZ = camera.position.z;
    let prevCamZ = camera.position.z;
    let pulseOffset = 0;
    const clock = new THREE.Clock();

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);

      if (isExcavatingRef.current && now - lastFrameTime < 44) {
        return;
      }
      lastFrameTime = now;

      const t = clock.getElapsedTime();

      const glideSpeed = keysPressed.has('shift') ? 1.85 : 0.72;
      if (keysPressed.has('w') || keysPressed.has('arrowup')) {
        targetZRef.current -= glideSpeed;
      }
      if (keysPressed.has('s') || keysPressed.has('arrowdown')) {
        targetZRef.current += glideSpeed;
      }

      const desiredCamZ = targetZRef.current + 9.2;
      camera.position.z += (desiredCamZ - camera.position.z) * 0.068;
      camera.position.x += (mouseParallax.x - camera.position.x) * 0.05;
      camera.position.y += (2.35 + mouseParallax.y - camera.position.y) * 0.05;
      camera.lookAt(mouseParallax.x * 0.25, 2.55, camera.position.z - 26);

      // Dynamic cinema FOV boost proportional to glide speed
      const velocity = Math.abs(camera.position.z - prevCamZ);
      prevCamZ = camera.position.z;
      const desiredFov = THREE.MathUtils.clamp(48 + velocity * 3.8, 48, 56);
      if (Math.abs(camera.fov - desiredFov) > 0.05) {
        camera.fov += (desiredFov - camera.fov) * 0.1;
        camera.updateProjectionMatrix();
      }

      // Seamless infinite corridor tiling: snap shell in exact LCM(baySpacing, 1.5*baySpacing, 6*baySpacing) = 6*baySpacing steps
      const tileStride = baySpacing * 6;
      corridorShell.position.z =
        Math.round(camera.position.z / tileStride) * tileStride;

      // Recycle the rolling pool of 34 unique titled folios smoothly ahead of the camera
      const camSlot = Math.floor(-camera.position.z / STREAM_SLOT_SPACING);
      const windowStart = camSlot - 3;
      if (windowStart !== lastWindowStart) {
        lastWindowStart = windowStart;
        const windowEnd = windowStart + STREAM_POOL_SIZE - 1;
        const occupied = new Set<number>();
        const toRecycle: StreamSlotItem[] = [];

        for (const item of streamPool) {
          if (item.slotIndex >= windowStart && item.slotIndex <= windowEnd) {
            occupied.add(item.slotIndex);
          } else {
            toRecycle.push(item);
          }
        }

        let nextSlot = windowStart;
        for (const item of toRecycle) {
          while (occupied.has(nextSlot)) nextSlot++;
          assignSlot(item, nextSlot);
          occupied.add(nextSlot);
          nextSlot++;
        }

        // Ask Qwen4 in the background to mint fresh obscure titles before the user reaches the catalog frontier!
        if (
          windowEnd > infiniteCatalog.getSize() - 18 &&
          windowEnd > maxSlotRequested
        ) {
          maxSlotRequested = windowEnd + 10;
          onNeedMoreRef.current?.();
        }
      }

      // Animate Excavation Pulse Scanner Wave while probing model weights
      if (isExcavatingRef.current) {
        pulseOffset = (pulseOffset + 1.8) % 95;
        pulseGroup.position.z = camera.position.z - 4 - pulseOffset;
        pulseLineMat.opacity = Math.sin((pulseOffset / 95) * Math.PI) * 0.85;
      } else if (pulseLineMat.opacity > 0.01) {
        pulseLineMat.opacity *= 0.88;
      }

      // Keep Milky Way sky slit anchored far ahead of the camera
      milkyWay.position.z = camera.position.z - 270;
      (milkyWay.material as THREE.ShaderMaterial).uniforms.uTime.value = t;

      if (Math.abs(camera.position.z - lastReportedZ) > 0.6) {
        lastReportedZ = camera.position.z;
        onCameraZRef.current?.(camera.position.z - 9.2);
      }

      raycaster.setFromCamera(pointer, camera);
      const folioEntries = Array.from(folioMeshesRef.current.entries());
      const hits = raycaster.intersectObjects(
        folioEntries.map(([, v]) => v.mesh),
        false
      );
      const nextHovered =
        hits.length > 0 ? (hits[0].object.userData.artifactId as string) : null;

      let hoveredStreamSlot: number | null = null;
      if (nextHovered) {
        if (nextHovered !== hoveredId) {
          hoveredId = nextHovered;
          renderer.domElement.style.cursor = 'pointer';
          const art = artifactsRef.current.find((a) => a.id === hoveredId);
          setHoveredTitle(art ? `${art.folioCode} · ${art.title}` : null);
        }
      } else {
        const streamHits = raycaster.intersectObjects(
          streamPool.map((s) => s.mesh),
          false
        );
        const hitItem =
          streamHits.length > 0 && streamHits[0].distance < 75
            ? (streamHits[0].object.userData.streamItem as StreamSlotItem)
            : null;
        hoveredStreamSlot = hitItem ? hitItem.slotIndex : null;
        const marker = hitItem ? `stream:${hitItem.slotIndex}` : null;
        if (marker !== hoveredId) {
          hoveredId = marker;
          renderer.domElement.style.cursor = hitItem ? 'pointer' : 'grab';
          setHoveredTitle(
            hitItem ? `${hitItem.entry.title} · ${hitItem.entry.domain}` : null
          );
        }
      }

      // Levitate & highlight infinite stream folios
      for (const item of streamPool) {
        const isHover = item.slotIndex === hoveredStreamSlot;
        item.group.position.y =
          item.baseY + Math.sin(t * 0.95 + item.phase) * 0.08;
        item.group.rotation.y =
          item.baseRotY + Math.sin(t * 0.5 + item.phase) * 0.035;
        const s = isHover ? 1.12 : 1.0;
        item.group.scale.lerp(new THREE.Vector3(s, s, s), 0.12);
        const mat = item.mesh.material as THREE.MeshBasicMaterial;
        const targetOp = isHover ? 0.98 : 0.84;
        mat.opacity += (targetOp - mat.opacity) * 0.14;
      }

      for (const [id, entry] of folioEntries) {
        const isSelected = id === selectedIdRef.current;
        const isHover = id === hoveredId;

        entry.group.position.y =
          entry.baseY + Math.sin(t * 1.05 + entry.phase) * 0.09;
        entry.group.rotation.y =
          entry.baseRotY + Math.sin(t * 0.6 + entry.phase) * 0.04;

        const targetScale = isSelected ? 1.15 : isHover ? 1.08 : 1.0;
        entry.group.scale.lerp(
          new THREE.Vector3(targetScale, targetScale, targetScale),
          0.1
        );

        const mat = entry.mesh.material as THREE.MeshBasicMaterial;
        const targetOpacity = isSelected ? 0.98 : isHover ? 0.95 : 0.88;
        mat.opacity += (targetOpacity - mat.opacity) * 0.12;
      }

      composer.render();
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener('wheel', handleWheel);
      window.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('click', handleClick);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('resize', handleResize);
      envRT.dispose();
      pmrem.dispose();
      frostedGrain.dispose();
      starTex.dispose();
      ghostWarmTex.dispose();
      ghostCoolTex.dispose();
      for (const item of streamPool) {
        item.texture.dispose();
        (item.mesh.material as THREE.Material).dispose();
        item.haloMat.dispose();
      }
      streamPageGeo.dispose();
      streamHaloGeo.dispose();
      composer.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Sync curved glowing holographic manuscript pages
  useEffect(() => {
    artifactsRef.current = artifacts;
    const folioGroup = folioGroupRef.current;
    if (!folioGroup) return;

    const currentIds = new Set(artifacts.map((a) => a.id));

    for (const [id, entry] of folioMeshesRef.current.entries()) {
      if (!currentIds.has(id)) {
        folioGroup.remove(entry.group);
        entry.mesh.geometry.dispose();
        const mat = entry.mesh.material as THREE.MeshBasicMaterial;
        mat.map?.dispose();
        mat.dispose();
        folioMeshesRef.current.delete(id);
      }
    }

    artifacts.forEach((art, idx) => {
      if (folioMeshesRef.current.has(art.id)) return;

      const group = new THREE.Group();
      const xPos = art.coords.side === 'left' ? -2.75 : 2.75;
      const baseRotY = art.coords.side === 'left' ? 0.62 : -0.62;
      const baseY = 2.0 + ((idx * 0.85) % 2.2);

      group.position.set(xPos, baseY, art.coords.z);
      group.rotation.y = baseRotY;

      const tex = createHolographicPageTexture(art);
      const geo = createCurvedPageGeometry(1.26, 1.68);
      // toneMapped: false pushes bright edges past bloom threshold for real holographic aura!
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData.artifactId = art.id;
      group.add(mesh);

      // Soft additive light-bloom halo behind the curved page
      const style = TIER_STYLES[art.metrics.tier];
      const haloGeo = createCurvedPageGeometry(1.56, 2.04);
      const haloMat = new THREE.MeshBasicMaterial({
        color: style.glowHex,
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.position.z = -0.04;
      group.add(halo);

      folioGroup.add(group);
      folioMeshesRef.current.set(art.id, {
        group,
        mesh,
        baseY,
        baseRotY,
        phase: idx * 1.15,
      });
    });
  }, [artifacts]);

  return (
    <div className="fixed inset-0 z-0">
      <div ref={mountRef} className="w-full h-full" />
      {hoveredTitle && (
        <div className="glass-pill pointer-events-none fixed bottom-20 left-1/2 -translate-x-1/2 rounded-full px-4 py-1.5 text-xs font-medium tracking-wide text-[#fff6df]">
          {hoveredTitle} · Click to Inspect
        </div>
      )}
    </div>
  );
}
