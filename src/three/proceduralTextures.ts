import * as THREE from 'three';

export interface ProceduralMotorTextures {
  brushedMetalColor: THREE.CanvasTexture;
  brushedMetalRoughness: THREE.CanvasTexture;
  laminatedSteelColor: THREE.CanvasTexture;
  laminatedSteelBump: THREE.CanvasTexture;
  copperWireColor: THREE.CanvasTexture;
  copperWireBump: THREE.CanvasTexture;
  graphiteColor: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function createCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createProceduralMotorTextures(maxAnisotropy = 4): ProceduralMotorTextures {
  // 1. Brushed steel albedo + roughness
  const [brushCanvas, brushCtx] = createCanvas(512, 512);
  brushCtx.fillStyle = '#9aa4b2';
  brushCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y++) {
    const v = 135 + Math.floor((Math.sin(y * 0.7) * 0.5 + Math.random() * 0.5) * 32);
    brushCtx.fillStyle = `rgb(${v}, ${v + 4}, ${v + 10})`;
    brushCtx.fillRect(0, y, 512, 1);
  }
  const brushedMetalColor = new THREE.CanvasTexture(brushCanvas);
  brushedMetalColor.colorSpace = THREE.SRGBColorSpace;
  brushedMetalColor.wrapS = THREE.RepeatWrapping;
  brushedMetalColor.wrapT = THREE.RepeatWrapping;
  brushedMetalColor.anisotropy = maxAnisotropy;

  const [brushRoughCanvas, brushRoughCtx] = createCanvas(256, 256);
  brushRoughCtx.fillStyle = '#606060';
  brushRoughCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const r = 75 + Math.floor(Math.random() * 55);
    brushRoughCtx.fillStyle = `rgb(${r}, ${r}, ${r})`;
    brushRoughCtx.fillRect(0, y, 256, 1);
  }
  const brushedMetalRoughness = new THREE.CanvasTexture(brushRoughCanvas);
  brushedMetalRoughness.wrapS = THREE.RepeatWrapping;
  brushedMetalRoughness.wrapT = THREE.RepeatWrapping;
  brushedMetalRoughness.anisotropy = maxAnisotropy;

  // 2. Laminated silicon steel (stacked sheets along Z axis)
  const [lamCanvas, lamCtx] = createCanvas(512, 512);
  const [lamBumpCanvas, lamBumpCtx] = createCanvas(512, 512);
  const sheetCount = 64;
  const sheetHeight = 512 / sheetCount;
  for (let i = 0; i < sheetCount; i++) {
    const y = i * sheetHeight;
    const shade = 78 + Math.floor(Math.random() * 18);
    lamCtx.fillStyle = `rgb(${shade}, ${shade + 5}, ${shade + 12})`;
    lamCtx.fillRect(0, y, 512, sheetHeight);
    lamCtx.fillStyle = 'rgba(20, 24, 32, 0.72)';
    lamCtx.fillRect(0, y, 512, 1.4);

    lamBumpCtx.fillStyle = '#c8c8c8';
    lamBumpCtx.fillRect(0, y, 512, sheetHeight);
    lamBumpCtx.fillStyle = '#2a2a2a';
    lamBumpCtx.fillRect(0, y, 512, 1.5);
  }
  const laminatedSteelColor = new THREE.CanvasTexture(lamCanvas);
  laminatedSteelColor.colorSpace = THREE.SRGBColorSpace;
  laminatedSteelColor.wrapS = THREE.RepeatWrapping;
  laminatedSteelColor.wrapT = THREE.RepeatWrapping;
  laminatedSteelColor.repeat.set(2, 2);
  laminatedSteelColor.anisotropy = maxAnisotropy;

  const laminatedSteelBump = new THREE.CanvasTexture(lamBumpCanvas);
  laminatedSteelBump.wrapS = THREE.RepeatWrapping;
  laminatedSteelBump.wrapT = THREE.RepeatWrapping;
  laminatedSteelBump.repeat.set(2, 2);
  laminatedSteelBump.anisotropy = maxAnisotropy;

  // 3. Enameled copper wire strand texture
  const [cuCanvas, cuCtx] = createCanvas(256, 256);
  const [cuBumpCanvas, cuBumpCtx] = createCanvas(256, 256);
  const strands = 32;
  const strandH = 256 / strands;
  for (let i = 0; i < strands; i++) {
    const y = i * strandH;
    const grad = cuCtx.createLinearGradient(0, y, 0, y + strandH);
    grad.addColorStop(0, '#7c3416');
    grad.addColorStop(0.35, '#d97736');
    grad.addColorStop(0.65, '#f09c56');
    grad.addColorStop(1, '#6b2a10');
    cuCtx.fillStyle = grad;
    cuCtx.fillRect(0, y, 256, strandH);

    const bGrad = cuBumpCtx.createLinearGradient(0, y, 0, y + strandH);
    bGrad.addColorStop(0, '#303030');
    bGrad.addColorStop(0.5, '#f0f0f0');
    bGrad.addColorStop(1, '#303030');
    cuBumpCtx.fillStyle = bGrad;
    cuBumpCtx.fillRect(0, y, 256, strandH);
  }
  const copperWireColor = new THREE.CanvasTexture(cuCanvas);
  copperWireColor.colorSpace = THREE.SRGBColorSpace;
  copperWireColor.wrapS = THREE.RepeatWrapping;
  copperWireColor.wrapT = THREE.RepeatWrapping;
  copperWireColor.repeat.set(3, 4);
  copperWireColor.anisotropy = maxAnisotropy;

  const copperWireBump = new THREE.CanvasTexture(cuBumpCanvas);
  copperWireBump.wrapS = THREE.RepeatWrapping;
  copperWireBump.wrapT = THREE.RepeatWrapping;
  copperWireBump.repeat.set(3, 4);
  copperWireBump.anisotropy = maxAnisotropy;

  // 4. Matte carbon graphite texture
  const [grCanvas, grCtx] = createCanvas(256, 256);
  grCtx.fillStyle = '#252830';
  grCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const g = 26 + Math.floor(Math.random() * 34);
    grCtx.fillStyle = `rgb(${g}, ${g + 2}, ${g + 5})`;
    grCtx.fillRect(x, y, 2, 2);
  }
  const graphiteColor = new THREE.CanvasTexture(grCanvas);
  graphiteColor.colorSpace = THREE.SRGBColorSpace;
  graphiteColor.wrapS = THREE.RepeatWrapping;
  graphiteColor.wrapT = THREE.RepeatWrapping;
  graphiteColor.anisotropy = maxAnisotropy;

  // 5. Soft radial contact shadow
  const [shCanvas, shCtx] = createCanvas(256, 256);
  const radial = shCtx.createRadialGradient(128, 128, 10, 128, 128, 126);
  radial.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  radial.addColorStop(0.5, 'rgba(0, 0, 0, 0.35)');
  radial.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  shCtx.fillStyle = radial;
  shCtx.fillRect(0, 0, 256, 256);
  const contactShadow = new THREE.CanvasTexture(shCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  return {
    brushedMetalColor,
    brushedMetalRoughness,
    laminatedSteelColor,
    laminatedSteelBump,
    copperWireColor,
    copperWireBump,
    graphiteColor,
    contactShadow,
    dispose: () => {
      brushedMetalColor.dispose();
      brushedMetalRoughness.dispose();
      laminatedSteelColor.dispose();
      laminatedSteelBump.dispose();
      copperWireColor.dispose();
      copperWireBump.dispose();
      graphiteColor.dispose();
      contactShadow.dispose();
    },
  };
}
