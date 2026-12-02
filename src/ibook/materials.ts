import * as THREE from 'three';
import {
  createBezelWordmarkTexture,
  createBottomRegulatoryTexture,
  createKeyboardLegendAtlas,
  createPlasticMicroWearMaps,
  createPortIconTexture,
  createPowerIconTexture,
  createSpeakerGrilleTextures,
  MicroWearMaps,
} from './textures';
import { KeyDef } from './keyboardLayout';

export interface IBookMaterials {
  tangerineOuter: THREE.MeshPhysicalMaterial;
  tangerineBottom: THREE.MeshPhysicalMaterial;
  tangerineAppleInsert: THREE.MeshPhysicalMaterial;
  tangerineClickBar: THREE.MeshPhysicalMaterial;
  tangerineHandle: THREE.MeshPhysicalMaterial;
  tangerineHingeCenter: THREE.MeshPhysicalMaterial;
  tangerineHandleInner: THREE.MeshPhysicalMaterial;
  handleRingSeparator: THREE.MeshPhysicalMaterial;
  frostedWhiteOuter: THREE.MeshPhysicalMaterial;
  frostedWhiteDeck: THREE.MeshPhysicalMaterial;
  frostedWhiteDeckGlow: THREE.MeshPhysicalMaterial;
  frostedWhiteBezel: THREE.MeshPhysicalMaterial;
  frostedWhiteBezelGlow: THREE.MeshPhysicalMaterial;
  trackpadBezelTint: THREE.MeshPhysicalMaterial;
  frostedWhiteApple: THREE.MeshPhysicalMaterial;
  clearPolycarbonate: THREE.MeshPhysicalMaterial;
  keycapPlastic: THREE.MeshPhysicalMaterial;
  keyWellTray: THREE.MeshPhysicalMaterial;
  rearNotchRecess: THREE.MeshPhysicalMaterial;
  trackpadSurface: THREE.MeshPhysicalMaterial;
  lcdGlass: THREE.MeshPhysicalMaterial;
  lcdBackplate: THREE.MeshPhysicalMaterial;
  speakerGrille: THREE.MeshPhysicalMaterial;
  powerButton: THREE.MeshPhysicalMaterial;
  rubberFoot: THREE.MeshPhysicalMaterial;
  rubberBezelDot: THREE.MeshPhysicalMaterial;
  rubberHandleGrip: THREE.MeshPhysicalMaterial;
  brushedMetal: THREE.MeshPhysicalMaterial;
  portCavityDark: THREE.MeshPhysicalMaterial;
  portMetalShield: THREE.MeshPhysicalMaterial;
  goldPin: THREE.MeshPhysicalMaterial;
  darkInternalBoard: THREE.MeshPhysicalMaterial;
  internalAluminum: THREE.MeshPhysicalMaterial;
  internalBatteryCell: THREE.MeshPhysicalMaterial;
  bezelWordmark: THREE.MeshPhysicalMaterial;
  bottomRegulatory: THREE.MeshPhysicalMaterial;
  portIcons: Record<'modem' | 'ethernet' | 'usb' | 'firewire' | 'headphone', THREE.MeshPhysicalMaterial>;
  dispose: () => void;
}

export function createIBookMaterials(
  keys: KeyDef[],
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): IBookMaterials {
  const wearMaps: MicroWearMaps = createPlasticMicroWearMaps(256);
  const keyAtlas = createKeyboardLegendAtlas(keys, maxAnisotropy);
  const speakerMaps = createSpeakerGrilleTextures(maxAnisotropy);
  const powerIconMap = createPowerIconTexture(maxAnisotropy);
  const wordmarkMap = createBezelWordmarkTexture(maxAnisotropy);
  const regulatoryMap = createBottomRegulatoryTexture(maxAnisotropy);

  const portIconMaps = {
    modem: createPortIconTexture('modem', maxAnisotropy),
    ethernet: createPortIconTexture('ethernet', maxAnisotropy),
    usb: createPortIconTexture('usb', maxAnisotropy),
    firewire: createPortIconTexture('firewire', maxAnisotropy),
    headphone: createPortIconTexture('headphone', maxAnisotropy),
  };

  // Helper: on real GPUs use full physical transmission; on software WebGL (SwiftShader)
  // avoid multi-pass transmission bottleneck while keeping identical translucent visual look.
  const tx = (val: number) => (isSoftwareGl ? 0 : val);
  const swAlpha = (opacity: number) =>
    isSoftwareGl ? { transparent: true, opacity } : { transparent: false, opacity: 1 };

  // Unified rich Tangerine color recipe (~21-22° hue) calibrated for ACES Filmic & SwiftShader
  const tangerineBaseColor = new THREE.Color().setHSL(21 / 360, 1.0, 0.45);
  const tangerineEmissive = new THREE.Color().setHSL(21 / 360, 0.95, 0.08);
  const tangerineAtten = new THREE.Color().setHSL(23 / 360, 0.98, 0.56);

  const tangerineOuter = new THREE.MeshPhysicalMaterial({
    color: tangerineBaseColor.clone(),
    emissive: tangerineEmissive.clone(),
    emissiveIntensity: 0.06,
    roughness: 1.0,
    roughnessMap: wearMaps.glossyRoughnessMap,
    normalMap: wearMaps.normalMap,
    normalScale: new THREE.Vector2(0.1, 0.1),
    bumpMap: wearMaps.bumpMap,
    bumpScale: 0.005,
    metalness: 0.0,
    ior: 1.49,
    transmission: tx(0.76),
    thickness: 2.2,
    attenuationColor: tangerineAtten.clone(),
    attenuationDistance: 2.2,
    clearcoat: 0.85,
    clearcoatRoughness: 0.10,
    specularIntensity: 0.85,
    envMapIntensity: 0.68,
    ...swAlpha(0.96),
  });

  const tangerineBottom = new THREE.MeshPhysicalMaterial({
    color: tangerineBaseColor.clone(),
    emissive: tangerineEmissive.clone(),
    emissiveIntensity: 0.06,
    roughness: 1.0,
    roughnessMap: wearMaps.glossyRoughnessMap,
    normalMap: wearMaps.normalMap,
    normalScale: new THREE.Vector2(0.14, 0.14),
    metalness: 0.0,
    ior: 1.49,
    transmission: tx(0.80),
    thickness: 2.4,
    attenuationColor: tangerineAtten.clone(),
    attenuationDistance: 2.2,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
    envMapIntensity: 0.65,
    ...swAlpha(0.92),
  });

  const tangerineAppleInsert = new THREE.MeshPhysicalMaterial({
    color: tangerineBaseColor.clone(),
    emissive: tangerineEmissive.clone(),
    emissiveIntensity: 0.08,
    roughness: 0.10,
    metalness: 0.0,
    ior: 1.5,
    transmission: tx(0.76),
    thickness: 1.4,
    attenuationColor: tangerineAtten.clone(),
    attenuationDistance: 1.8,
    clearcoat: 0.92,
    clearcoatRoughness: 0.05,
    envMapIntensity: 0.75,
    ...swAlpha(0.97),
  });

  const tangerineClickBar = new THREE.MeshPhysicalMaterial({
    color: tangerineBaseColor.clone(),
    emissive: tangerineEmissive.clone(),
    emissiveIntensity: 0.06,
    roughness: 0.13,
    roughnessMap: wearMaps.glossyRoughnessMap,
    metalness: 0.0,
    ior: 1.49,
    transmission: tx(0.75),
    thickness: 1.5,
    attenuationColor: tangerineAtten.clone(),
    attenuationDistance: 2.0,
    clearcoat: 0.88,
    clearcoatRoughness: 0.07,
    envMapIntensity: 0.68,
    ...swAlpha(0.96),
  });

  // Neutral white-to-cream longitudinal highlight texture so multiplying with tangerineBaseColor preserves ~22° hue
  const handleTintCanvas = document.createElement('canvas');
  handleTintCanvas.width = 256;
  handleTintCanvas.height = 32;
  const hCtx = handleTintCanvas.getContext('2d')!;
  const grad = hCtx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0.0, '#f7f2ec');
  grad.addColorStop(0.25, '#ffffff');
  grad.addColorStop(0.5, '#f6efe8');
  grad.addColorStop(0.75, '#ffffff');
  grad.addColorStop(1.0, '#f7f2ec');
  hCtx.fillStyle = grad;
  hCtx.fillRect(0, 0, 256, 32);
  hCtx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  hCtx.fillRect(0, 8, 256, 5);
  const handleTintMap = new THREE.CanvasTexture(handleTintCanvas);
  handleTintMap.colorSpace = THREE.SRGBColorSpace;
  handleTintMap.wrapS = THREE.RepeatWrapping;
  handleTintMap.wrapT = THREE.RepeatWrapping;
  handleTintMap.repeat.set(3, 1);

  const tangerineHandle = new THREE.MeshPhysicalMaterial({
    color: tangerineBaseColor.clone(),
    map: handleTintMap,
    emissive: tangerineEmissive.clone(),
    emissiveIntensity: 0.06,
    roughness: 0.09,
    metalness: 0.0,
    ior: 1.5,
    transmission: tx(0.84),
    thickness: 1.25,
    attenuationColor: new THREE.Color().setHSL(24 / 360, 0.98, 0.62),
    attenuationDistance: 3.0,
    clearcoat: 0.92,
    clearcoatRoughness: 0.05,
    specularIntensity: 0.85,
    envMapIntensity: 0.78,
    ...swAlpha(0.90),
  });

  // Lighter, clearer translucent Tangerine for the center hinge barrel segment
  const tangerineHingeCenter = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color().setHSL(23 / 360, 0.96, 0.56),
    emissive: tangerineEmissive.clone(),
    emissiveIntensity: 0.04,
    roughness: 0.08,
    metalness: 0.0,
    ior: 1.49,
    transmission: tx(0.91),
    thickness: 0.95,
    attenuationColor: new THREE.Color().setHSL(24 / 360, 0.95, 0.72),
    attenuationDistance: 4.5,
    clearcoat: 0.92,
    clearcoatRoughness: 0.05,
    specularIntensity: 0.85,
    envMapIntensity: 0.78,
    ...swAlpha(0.68),
  });

  const tangerineHandleInner = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color().setHSL(24 / 360, 0.98, 0.58),
    roughness: 0.14,
    metalness: 0.0,
    ior: 1.48,
    transmission: tx(0.7),
    clearcoat: 0.6,
    transparent: true,
    opacity: isSoftwareGl ? 0.28 : 0.45,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const handleRingSeparator = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color().setHSL(21 / 360, 0.90, 0.30),
    roughness: 0.25,
    metalness: 0.1,
    clearcoat: 0.7,
  });

  const frostedWhiteOuter = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#dce1e8'),
    roughness: 1.0,
    roughnessMap: wearMaps.frostedRoughnessMap,
    normalMap: wearMaps.normalMap,
    normalScale: new THREE.Vector2(0.16, 0.16),
    bumpMap: wearMaps.bumpMap,
    bumpScale: 0.01,
    metalness: 0.0,
    ior: 1.48,
    transmission: tx(0.62),
    thickness: 1.8,
    attenuationColor: new THREE.Color('#ffd6b8'),
    attenuationDistance: 2.6,
    clearcoat: 0.32,
    clearcoatRoughness: 0.28,
    sheen: 0.42,
    sheenRoughness: 0.62,
    sheenColor: new THREE.Color('#ff8e47'),
    envMapIntensity: 0.72,
    ...swAlpha(0.94),
  });

  const frostedWhiteDeck = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#cfd6df'),
    roughness: 1.0,
    roughnessMap: wearMaps.frostedRoughnessMap,
    normalMap: wearMaps.normalMap,
    normalScale: new THREE.Vector2(0.12, 0.12),
    metalness: 0.0,
    ior: 1.48,
    transmission: tx(0.48),
    thickness: 1.5,
    attenuationColor: new THREE.Color('#ffe0c9'),
    attenuationDistance: 3.0,
    clearcoat: 0.22,
    clearcoatRoughness: 0.36,
    sheen: 0.26,
    sheenRoughness: 0.7,
    sheenColor: new THREE.Color('#ff9652'),
    envMapIntensity: 0.48,
    ...swAlpha(0.96),
  });

  const frostedWhiteDeckGlow = frostedWhiteDeck.clone();
  frostedWhiteDeckGlow.vertexColors = true;

  const frostedWhiteBezel = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#d4dbe4'),
    roughness: 1.0,
    roughnessMap: wearMaps.frostedRoughnessMap,
    normalMap: wearMaps.normalMap,
    normalScale: new THREE.Vector2(0.12, 0.12),
    metalness: 0.0,
    ior: 1.48,
    transmission: tx(0.45),
    thickness: 1.4,
    attenuationColor: new THREE.Color('#ffe0c9'),
    attenuationDistance: 3.2,
    clearcoat: 0.24,
    clearcoatRoughness: 0.32,
    sheen: 0.22,
    sheenColor: new THREE.Color('#ff9652'),
    envMapIntensity: 0.50,
    ...swAlpha(0.97),
  });

  const frostedWhiteBezelGlow = frostedWhiteBezel.clone();
  frostedWhiteBezelGlow.vertexColors = true;

  const trackpadBezelTint = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#f0bc96'),
    roughness: 1.0,
    roughnessMap: wearMaps.frostedRoughnessMap,
    normalMap: wearMaps.normalMap,
    normalScale: new THREE.Vector2(0.1, 0.1),
    metalness: 0.0,
    ior: 1.48,
    transmission: tx(0.46),
    thickness: 1.2,
    attenuationColor: new THREE.Color('#ff9040'),
    attenuationDistance: 1.8,
    clearcoat: 0.28,
    clearcoatRoughness: 0.28,
    sheen: 0.55,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color('#ff731a'),
    envMapIntensity: 0.50,
    ...swAlpha(0.94),
  });

  const frostedWhiteApple = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#fafbfc'),
    roughness: 0.25,
    metalness: 0.0,
    ior: 1.48,
    transmission: tx(0.42),
    thickness: 0.8,
    clearcoat: 0.65,
    clearcoatRoughness: 0.15,
    ...swAlpha(0.96),
  });

  const clearPolycarbonate = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#dde4ec'),
    roughness: 0.16,
    roughnessMap: wearMaps.glossyRoughnessMap,
    metalness: 0.0,
    ior: 1.49,
    transmission: tx(0.86),
    thickness: 1.0,
    attenuationColor: new THREE.Color('#eef4fa'),
    attenuationDistance: 4.5,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
    ...swAlpha(0.58),
  });

  const keycapPlastic = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#f7f3ef'),
    map: keyAtlas,
    roughness: 0.56,
    metalness: 0.0,
    ior: 1.47,
    transmission: tx(0.20),
    thickness: 0.45,
    attenuationColor: new THREE.Color('#ffe8d6'),
    attenuationDistance: 2.4,
    clearcoat: 0.08,
    clearcoatRoughness: 0.5,
    envMapIntensity: 0.62,
    ...swAlpha(0.98),
  });

  const keyWellTray = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#6a7280'),
    roughness: 0.72,
    metalness: 0.12,
    clearcoat: 0.02,
  });

  const rearNotchRecess = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#3b424d'),
    roughness: 0.88,
    metalness: 0.0,
    clearcoat: 0.0,
    envMapIntensity: 0.35,
  });

  const trackpadSurface = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#b0b7c2'),
    roughness: 0.66,
    normalMap: wearMaps.normalMap,
    normalScale: new THREE.Vector2(0.08, 0.08),
    metalness: 0.06,
    clearcoat: 0.05,
    clearcoatRoughness: 0.55,
    envMapIntensity: 0.58,
  });

  // Powered-off 12.1" 4:3 LCD ready for future CanvasTexture map assignment
  const lcdGlass = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#171a20'),
    roughness: 0.24,
    metalness: 0.05,
    ior: 1.50,
    reflectivity: 0.45,
    clearcoat: 0.35,
    clearcoatRoughness: 0.22,
    envMapIntensity: 0.42,
  });

  const lcdBackplate = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#8e95a0'),
    roughness: 0.42,
    metalness: 0.72,
  });

  const speakerGrille = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    map: speakerMaps.map,
    bumpMap: speakerMaps.bumpMap,
    bumpScale: 0.05,
    roughness: 0.52,
    metalness: 0.15,
  });

  const powerButton = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    map: powerIconMap,
    roughness: 0.38,
    metalness: 0.0,
    clearcoat: 0.35,
    clearcoatRoughness: 0.25,
  });

  const rubberFoot = new THREE.MeshPhysicalMaterial({
    color: tangerineBaseColor.clone().multiplyScalar(0.92),
    roughness: 0.9,
    metalness: 0.0,
    clearcoat: 0.0,
  });

  const rubberBezelDot = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#c5cad3'),
    roughness: 0.86,
    metalness: 0.0,
  });

  const rubberHandleGrip = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e8e9ed'),
    roughness: 0.86,
    metalness: 0.0,
  });

  const brushedMetal = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#c8cdd5'),
    roughness: 0.24,
    metalness: 0.92,
    anisotropy: 0.75,
    clearcoat: 0.1,
  });

  const portCavityDark = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#181a1f'),
    roughness: 0.72,
    metalness: 0.1,
  });

  const portMetalShield = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#aeb5bf'),
    roughness: 0.28,
    metalness: 0.88,
  });

  const goldPin = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#d6a84f'),
    roughness: 0.22,
    metalness: 0.94,
  });

  // Internal silhouette structures visible subtly through frosted/tangerine shells
  const darkInternalBoard = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#233834'),
    roughness: 0.6,
    metalness: 0.2,
  });

  const internalAluminum = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#7f8691'),
    roughness: 0.45,
    metalness: 0.75,
  });

  const internalBatteryCell = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#2d333d'),
    roughness: 0.55,
    metalness: 0.35,
  });

  const bezelWordmark = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    map: wordmarkMap,
    transparent: true,
    opacity: 0.98,
    roughness: 0.92,
    metalness: 0.0,
    clearcoat: 0.0,
    specularIntensity: 0.1,
    envMapIntensity: 0.15,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const bottomRegulatory = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#ffffff'),
    map: regulatoryMap,
    transparent: true,
    opacity: 0.85,
    roughness: 0.5,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const portIcons = {
    modem: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#ffffff'),
      map: portIconMaps.modem,
      transparent: true,
      roughness: 0.5,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    ethernet: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#ffffff'),
      map: portIconMaps.ethernet,
      transparent: true,
      roughness: 0.5,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    usb: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#ffffff'),
      map: portIconMaps.usb,
      transparent: true,
      roughness: 0.5,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    firewire: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#ffffff'),
      map: portIconMaps.firewire,
      transparent: true,
      roughness: 0.5,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    headphone: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#ffffff'),
      map: portIconMaps.headphone,
      transparent: true,
      roughness: 0.5,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  };

  const dispose = () => {
    const allTex: THREE.Texture[] = [
      wearMaps.frostedRoughnessMap,
      wearMaps.glossyRoughnessMap,
      wearMaps.bumpMap,
      wearMaps.normalMap,
      keyAtlas,
      speakerMaps.map,
      speakerMaps.bumpMap,
      powerIconMap,
      wordmarkMap,
      regulatoryMap,
      handleTintMap,
      ...Object.values(portIconMaps),
    ];
    allTex.forEach((t) => t.dispose());

    const allMats: THREE.Material[] = [
      tangerineOuter,
      tangerineBottom,
      tangerineAppleInsert,
      tangerineClickBar,
      tangerineHandle,
      tangerineHingeCenter,
      tangerineHandleInner,
      handleRingSeparator,
      frostedWhiteOuter,
      frostedWhiteDeck,
      frostedWhiteDeckGlow,
      frostedWhiteBezel,
      frostedWhiteBezelGlow,
      trackpadBezelTint,
      frostedWhiteApple,
      clearPolycarbonate,
      keycapPlastic,
      keyWellTray,
      rearNotchRecess,
      trackpadSurface,
      lcdGlass,
      lcdBackplate,
      speakerGrille,
      powerButton,
      rubberFoot,
      rubberBezelDot,
      rubberHandleGrip,
      brushedMetal,
      portCavityDark,
      portMetalShield,
      goldPin,
      darkInternalBoard,
      internalAluminum,
      internalBatteryCell,
      bezelWordmark,
      bottomRegulatory,
      ...Object.values(portIcons),
    ];
    allMats.forEach((m) => m.dispose());
  };

  return {
    tangerineOuter,
    tangerineBottom,
    tangerineAppleInsert,
    tangerineClickBar,
    tangerineHandle,
    tangerineHingeCenter,
    tangerineHandleInner,
    handleRingSeparator,
    frostedWhiteOuter,
    frostedWhiteDeck,
    frostedWhiteDeckGlow,
    frostedWhiteBezel,
    frostedWhiteBezelGlow,
    trackpadBezelTint,
    frostedWhiteApple,
    clearPolycarbonate,
    keycapPlastic,
    keyWellTray,
    rearNotchRecess,
    trackpadSurface,
    lcdGlass,
    lcdBackplate,
    speakerGrille,
    powerButton,
    rubberFoot,
    rubberBezelDot,
    rubberHandleGrip,
    brushedMetal,
    portCavityDark,
    portMetalShield,
    goldPin,
    darkInternalBoard,
    internalAluminum,
    internalBatteryCell,
    bezelWordmark,
    bottomRegulatory,
    portIcons,
    dispose,
  };
}
