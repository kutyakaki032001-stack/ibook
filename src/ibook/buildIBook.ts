import * as THREE from 'three';
import {
  IBOOK_DIMS,
  computeHandleState,
  computeLatchState,
  computeTrayState,
  findOutlinePointAtZ,
  getClamshellPerimeterPoints,
  lidAngleDegToRotationX,
} from './kinematics';
import {
  KEYBOARD_TOTAL_H_U,
  KEYBOARD_TOTAL_W_U,
  KeyDef,
  buildKeyboardLayout,
} from './keyboardLayout';
import { IBookMaterials, createIBookMaterials } from './materials';
import {
  LEFT_PORT_SPECS,
  RIGHT_ODD_BAY,
  createAppleLogoGeometry,
  createBasePerimeterRimGeometry,
  createBaseShellGeometries,
  createBaseTopDeckGeometry,
  createCarryHandleTubeGeometries,
  createClickBarGeometry,
  createHingeCornerHookGeometry,
  createLidInnerBezelGeometry,
  createLidPerimeterRimGeometry,
  createPortBezelGeometry,
  createRearPanelGeometries,
  createRightOpticalTrayGeometries,
  createRoundedRectPath,
  createSculptedKeycapGeometry,
  createTwoToneLidOuterGeometries,
  lidDomeSurfaceY,
} from './geometry';

export interface IBookRig {
  root: THREE.Group;
  baseGroup: THREE.Group;
  hingeGroup: THREE.Group;
  lidPivot: THREE.Group;
  lidGroup: THREE.Group;
  lcdMesh: THREE.Mesh;
  lidHitProxy: THREE.Mesh;
  materials: IBookMaterials;
  setLidAngle: (angleDeg: number) => void;
  setHandleProgress: (progress: number) => void;
  setTrayProgress: (progress: number) => void;
  setDebugOutlineVisible: (visible: boolean) => void;
  dispose: () => void;
}

export function buildIBookModel(
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): IBookRig {
  const keys: KeyDef[] = buildKeyboardLayout();
  const materials = createIBookMaterials(keys, maxAnisotropy, isSoftwareGl);
  const disposables: THREE.BufferGeometry[] = [];
  const lineMatDisposables: THREE.Material[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };

  const root = new THREE.Group();
  root.name = 'iBook';

  // =========================================================================
  // 1. BASE GROUP (iBook > Base)
  // =========================================================================
  const baseGroup = new THREE.Group();
  baseGroup.name = 'Base';
  root.add(baseGroup);

  // 1A. Two-tone Clamshell Base Lower Tub (Tangerine) & Upper Skirt (Frosted White)
  // Both have real physical cutout openings for the 5 left ports & right optical bay.
  const { bottomTubGeo, upperSkirtGeo } = createBaseShellGeometries();
  track(bottomTubGeo);
  track(upperSkirtGeo);

  const baseBottomShell = new THREE.Mesh(bottomTubGeo, materials.tangerineBottom);
  baseBottomShell.name = 'BaseBottomShell';
  baseBottomShell.castShadow = true;
  baseBottomShell.receiveShadow = true;
  baseGroup.add(baseBottomShell);

  const baseUpperSkirt = new THREE.Mesh(upperSkirtGeo, materials.frostedWhiteDeck);
  baseUpperSkirt.name = 'BaseUpperSkirt';
  baseUpperSkirt.castShadow = true;
  baseUpperSkirt.receiveShadow = true;
  baseGroup.add(baseUpperSkirt);

  // 1B. Base Top Deck Plate (Frosted White with soft edge glow) & Thin Tangerine Perimeter Rim
  const topDeckGeo = track(createBaseTopDeckGeometry());
  const baseTopDeck = new THREE.Mesh(topDeckGeo, materials.frostedWhiteDeckGlow);
  baseTopDeck.name = 'BaseTopDeck';
  baseTopDeck.castShadow = true;
  baseTopDeck.receiveShadow = true;
  baseGroup.add(baseTopDeck);

  const baseRimGeo = track(createBasePerimeterRimGeometry());
  const basePerimeterRim = new THREE.Mesh(baseRimGeo, materials.tangerineOuter);
  basePerimeterRim.name = 'BasePerimeterRim';
  basePerimeterRim.castShadow = true;
  basePerimeterRim.receiveShadow = true;
  baseGroup.add(basePerimeterRim);

  // 4 Small Soft Rubber Corner Bumpers on Base Top Deck
  const baseBumperGeo = track(new THREE.CylinderGeometry(0.24, 0.30, 0.12, 18));
  for (const [bx, bz] of [
    [-14.0, -5.8],
    [14.0, -5.8],
    [-13.5, 7.8],
    [13.5, 7.8],
  ]) {
    const r = Math.min(1, Math.hypot(bx / IBOOK_DIMS.halfW, bz / IBOOK_DIMS.halfD));
    const deckTopY = 2.95 + (1 - r * r) * 0.05;
    const bumper = new THREE.Mesh(baseBumperGeo, materials.rubberBezelDot);
    bumper.name = 'BaseCornerBumper';
    bumper.position.set(bx, deckTopY + 0.01, bz);
    baseGroup.add(bumper);
  }

  // 1C. Subtle Internal Silhouettes (visible softly through translucent Tangerine & frosted shells)
  const internalsGroup = new THREE.Group();
  internalsGroup.name = 'Internals';
  baseGroup.add(internalsGroup);

  const logicBoardGeo = track(new THREE.BoxGeometry(20.0, 0.22, 12.6));
  const logicBoard = new THREE.Mesh(logicBoardGeo, materials.darkInternalBoard);
  logicBoard.position.set(-1.2, 1.05, -2.8);
  internalsGroup.add(logicBoard);

  const emiGeo = track(new THREE.BoxGeometry(22.5, 0.14, 9.4));
  const emiShield = new THREE.Mesh(emiGeo, materials.internalAluminum);
  emiShield.position.set(0, 1.85, -3.5);
  internalsGroup.add(emiShield);

  const fanHousingGeo = track(new THREE.CylinderGeometry(2.35, 2.35, 0.45, 24));
  const fanHousing = new THREE.Mesh(fanHousingGeo, materials.internalBatteryCell);
  fanHousing.position.set(-5.8, 1.25, -8.5);
  internalsGroup.add(fanHousing);

  const cellGeo = track(new THREE.CylinderGeometry(0.72, 0.72, 5.4, 16));
  cellGeo.rotateZ(Math.PI / 2);
  for (const offset of [-4.4, 4.4]) {
    const cellA = new THREE.Mesh(cellGeo, materials.internalBatteryCell);
    cellA.position.set(offset, 1.15, 8.2);
    internalsGroup.add(cellA);
    const cellB = new THREE.Mesh(cellGeo, materials.internalBatteryCell);
    cellB.position.set(offset, 1.15, 9.8);
    internalsGroup.add(cellB);
  }

  const bossGeo = track(new THREE.CylinderGeometry(0.32, 0.32, 0.65, 14));
  for (const [bx, bz] of [
    [-13.6, -2.5],
    [13.6, -2.5],
    [-13.0, 7.6],
    [13.0, 7.6],
  ]) {
    const boss = new THREE.Mesh(bossGeo, materials.internalAluminum);
    boss.position.set(bx, 2.32, bz);
    internalsGroup.add(boss);
  }

  // 1D. Keyboard Well & 77 Individual Sculpted Concave Keys (resting cleanly in 3.0 cm deck)
  const keyboardGroup = new THREE.Group();
  keyboardGroup.name = 'Keyboard';
  baseGroup.add(keyboardGroup);

  const keyPitch = 1.81;
  const keyGap = 0.11;
  const kbWidth = KEYBOARD_TOTAL_W_U * keyPitch;
  const kbDepth = KEYBOARD_TOTAL_H_U * keyPitch;
  const kbOriginX = -kbWidth / 2;
  const kbOriginZ = -3.45 - kbDepth / 2;

  const keyTrayGeo = track(new THREE.BoxGeometry(25.95, 0.18, 10.15));
  const keyTray = new THREE.Mesh(keyTrayGeo, materials.keyWellTray);
  keyTray.position.set(0, 2.45, -3.45);
  keyTray.receiveShadow = true;
  keyboardGroup.add(keyTray);

  for (const k of keys) {
    const kw = k.w * keyPitch - keyGap;
    const kd = k.h * keyPitch - keyGap;
    const keyH = k.row === 0 ? 0.30 : 0.36;
    const keyGeo = track(createSculptedKeycapGeometry(kw, kd, keyH, k.atlasIndex));
    const keyMesh = new THREE.Mesh(keyGeo, materials.keycapPlastic);
    keyMesh.name = `Key_${k.id}`;
    keyMesh.position.set(
      kbOriginX + (k.x + k.w * 0.5) * keyPitch,
      2.52,
      kbOriginZ + (k.y + k.h * 0.5) * keyPitch,
    );
    keyMesh.castShadow = true;
    keyMesh.receiveShadow = true;
    keyboardGroup.add(keyMesh);
  }

  // 1E. Speaker Grille (top-left of deck above Esc/F1/F2)
  const speakerGroup = new THREE.Group();
  speakerGroup.name = 'SpeakerGrille';
  speakerGroup.position.set(-9.6, 2.93, -10.55);
  baseGroup.add(speakerGroup);

  const spkBezelGeo = track(new THREE.TorusGeometry(1.42, 0.10, 12, 36));
  spkBezelGeo.rotateX(Math.PI / 2);
  const spkBezel = new THREE.Mesh(spkBezelGeo, materials.frostedWhiteDeck);
  spkBezel.position.y = 0.04;
  speakerGroup.add(spkBezel);

  const spkDiscGeo = track(new THREE.CylinderGeometry(1.36, 1.36, 0.14, 36));
  const spkDisc = new THREE.Mesh(spkDiscGeo, materials.speakerGrille);
  spkDisc.receiveShadow = true;
  speakerGroup.add(spkDisc);

  // 1F. Power Button (top-right of deck above F10/F11)
  const powerGroup = new THREE.Group();
  powerGroup.name = 'PowerButton';
  powerGroup.position.set(8.6, 2.94, -10.75);
  baseGroup.add(powerGroup);

  const pwrRingGeo = track(new THREE.TorusGeometry(0.64, 0.07, 10, 28));
  pwrRingGeo.rotateX(Math.PI / 2);
  const pwrRing = new THREE.Mesh(pwrRingGeo, materials.frostedWhiteDeck);
  powerGroup.add(pwrRing);

  const pwrCapGeo = track(new THREE.CylinderGeometry(0.57, 0.59, 0.14, 28));
  const pwrCap = new THREE.Mesh(pwrCapGeo, materials.powerButton);
  pwrCap.position.y = 0.03;
  powerGroup.add(pwrCap);

  // 1G. Trackpad Assembly (cool grey/silver recessed pad + faint orange-tinted bezel ring)
  const trackpadGroup = new THREE.Group();
  trackpadGroup.name = 'TrackpadAssembly';
  trackpadGroup.position.set(0, 2.83, 6.25);
  baseGroup.add(trackpadGroup);

  const tpOuterShape = createRoundedRectPath(0, 0, 7.16, 5.76, 0.72, true);
  tpOuterShape.holes.push(createRoundedRectPath(0, 0, 6.52, 5.12, 0.46, false));
  const tpBezelGeo = track(
    new THREE.ExtrudeGeometry(tpOuterShape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.06,
      bevelSegments: 3,
    }),
  );
  tpBezelGeo.rotateX(Math.PI / 2);
  const tpBezel = new THREE.Mesh(tpBezelGeo, materials.trackpadBezelTint);
  tpBezel.name = 'TrackpadBezel';
  tpBezel.position.y = 0.11;
  tpBezel.receiveShadow = true;
  trackpadGroup.add(tpBezel);

  const tpPadShape = createRoundedRectPath(0, 0, 6.46, 5.06, 0.42, true);
  const tpPadGeo = track(
    new THREE.ExtrudeGeometry(tpPadShape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.035,
      bevelSegments: 2,
    }),
  );
  tpPadGeo.rotateX(Math.PI / 2);
  const tpPad = new THREE.Mesh(tpPadGeo, materials.trackpadSurface);
  tpPad.name = 'TrackpadSurface';
  tpPad.position.y = 0.01;
  tpPad.receiveShadow = true;
  trackpadGroup.add(tpPad);

  // 1H. Tangerine Pill Click Bar (slightly raised) + Small Round Dark Center Dot
  const clickBarGroup = new THREE.Group();
  clickBarGroup.name = 'ClickBarAssembly';
  clickBarGroup.position.set(0, 2.81, 10.65);
  baseGroup.add(clickBarGroup);

  const clickBarGeo = track(createClickBarGeometry(8.55, 1.98, 0.38));
  const clickBarMesh = new THREE.Mesh(clickBarGeo, materials.tangerineClickBar);
  clickBarMesh.name = 'ClickBar';
  clickBarMesh.position.y = 0.05;
  clickBarMesh.castShadow = true;
  clickBarMesh.receiveShadow = true;
  clickBarGroup.add(clickBarMesh);

  const latchSlotGeo = track(new THREE.CylinderGeometry(0.19, 0.21, 0.07, 20));
  latchSlotGeo.scale(1.22, 1, 0.88);
  const latchSlot = new THREE.Mesh(latchSlotGeo, materials.portCavityDark);
  latchSlot.position.set(0, 0.195, 0.04);
  clickBarGroup.add(latchSlot);

  const latchButtonGeo = track(new THREE.CylinderGeometry(0.145, 0.155, 0.08, 20));
  latchButtonGeo.scale(1.2, 1, 0.86);
  const clickBarLatchBtn = new THREE.Mesh(latchButtonGeo, materials.portCavityDark);
  clickBarLatchBtn.name = 'ClickBarCenterDot';
  clickBarLatchBtn.position.set(0, 0.21, 0.04);
  clickBarGroup.add(clickBarLatchBtn);

  // 1I. Left-Side Open Recessed Ports (exact order: Modem RJ-11, Ethernet RJ-45, USB, FireWire, Headphone)
  const leftPortsGroup = new THREE.Group();
  leftPortsGroup.name = 'LeftPorts';
  baseGroup.add(leftPortsGroup);

  for (const ps of LEFT_PORT_SPECS) {
    const pSurf = findOutlinePointAtZ('left', ps.z, 0.996, 0.996);
    // Align local -X with outward normal (pSurf.nx, 0, pSurf.nz) so +X goes inward into the base
    const rotY = Math.atan2(pSurf.nz, -pSurf.nx);

    const portHolder = new THREE.Group();
    portHolder.name = `Port_${ps.kind}`;
    portHolder.position.set(pSurf.x, ps.y, pSurf.z);
    portHolder.rotation.y = rotY;
    leftPortsGroup.add(portHolder);

    if (ps.kind === 'headphone') {
      const collarGeo = track(new THREE.CylinderGeometry(0.46, 0.46, 0.30, 24));
      collarGeo.rotateZ(Math.PI / 2);
      const collar = new THREE.Mesh(collarGeo, materials.portCavityDark);
      collar.position.x = 0.14;
      portHolder.add(collar);

      const ringGeo = track(new THREE.TorusGeometry(0.28, 0.07, 12, 24));
      ringGeo.rotateY(Math.PI / 2);
      const ring = new THREE.Mesh(ringGeo, materials.portMetalShield);
      ring.position.x = 0.03;
      portHolder.add(ring);

      const boreGeo = track(new THREE.CylinderGeometry(0.21, 0.21, 0.72, 20));
      boreGeo.rotateZ(Math.PI / 2);
      const bore = new THREE.Mesh(boreGeo, materials.portCavityDark);
      bore.position.x = 0.36;
      portHolder.add(bore);
    } else {
      const bezelGeo = track(createPortBezelGeometry(ps.kind, ps.w, ps.h));
      const bezelMat =
        ps.kind === 'modem' || ps.kind === 'ethernet'
          ? materials.frostedWhiteBezel
          : materials.portMetalShield;
      const bezel = new THREE.Mesh(bezelGeo, bezelMat);
      bezel.position.x = 0.39;
      portHolder.add(bezel);

      const cavityGeo = track(new THREE.BoxGeometry(0.55, ps.h * 0.90, ps.w * 0.90));
      const cavity = new THREE.Mesh(cavityGeo, materials.portCavityDark);
      cavity.position.x = 0.56;
      portHolder.add(cavity);

      if (ps.kind === 'modem' || ps.kind === 'ethernet') {
        const pinCount = ps.kind === 'modem' ? 4 : 8;
        const pinGeo = track(new THREE.BoxGeometry(0.32, 0.055, 0.048));
        for (let i = 0; i < pinCount; i++) {
          const pin = new THREE.Mesh(pinGeo, materials.goldPin);
          const span = ps.w * 0.56;
          pin.position.set(0.24, -ps.h * 0.16, -span / 2 + (i / (pinCount - 1)) * span);
          portHolder.add(pin);
        }
      } else {
        const tongueGeo = track(
          new THREE.BoxGeometry(0.34, 0.13, ps.w * (ps.kind === 'firewire' ? 0.50 : 0.58)),
        );
        const tongue = new THREE.Mesh(tongueGeo, materials.frostedWhiteDeck);
        tongue.position.set(0.22, 0, 0);
        portHolder.add(tongue);
      }
    }

    // Silkscreened port symbol positioned flush on the curved outer shell beside each port
    const iconZ = ps.kind === 'headphone' ? ps.z - 0.68 : ps.z - ps.w * 0.86;
    const iconY = ps.kind === 'headphone' ? ps.y + 0.52 : ps.y + 0.04;
    const iconPt = findOutlinePointAtZ('left', iconZ, 1.003, 1.003);
    const iconGeo = track(new THREE.PlaneGeometry(0.62, 0.62));
    iconGeo.rotateY(-Math.PI / 2);
    const iconMesh = new THREE.Mesh(iconGeo, materials.portIcons[ps.kind]);
    iconMesh.position.set(iconPt.x, iconY, iconPt.z);
    iconMesh.rotation.y = Math.atan2(iconPt.nz, -iconPt.nx);
    leftPortsGroup.add(iconMesh);
  }

  // 1J. Right-Side Optical CD-ROM Drive Assembly (curved flush tray door + sliding bed & spindle)
  const oddGroup = new THREE.Group();
  oddGroup.name = 'RightOpticalDrive';
  baseGroup.add(oddGroup);

  const { trayFaceGeo, traySeamGeo, trayBedGeo } = createRightOpticalTrayGeometries();
  track(trayFaceGeo);
  track(traySeamGeo);
  track(trayBedGeo);

  const oddMidZ = (RIGHT_ODD_BAY.zMin + RIGHT_ODD_BAY.zMax) * 0.5;
  const oddSlideDir = findOutlinePointAtZ('right', oddMidZ, 1.0, 1.0);

  // Dark recessed seam surround & internal optical pocket plate
  const oddSeam = new THREE.Mesh(traySeamGeo, materials.portCavityDark);
  oddSeam.name = 'OpticalBaySeam';
  oddGroup.add(oddSeam);

  const oddPocketGeo = track(new THREE.BoxGeometry(10.2, 0.22, 11.4));
  const oddPocket = new THREE.Mesh(oddPocketGeo, materials.darkInternalBoard);
  oddPocket.position.set(oddSlideDir.x - 7.1, 1.12, oddMidZ);
  oddGroup.add(oddPocket);

  // Animated sliding CD-ROM tray group
  const cdRomTrayGroup = new THREE.Group();
  cdRomTrayGroup.name = 'OpticalTraySlide';
  oddGroup.add(cdRomTrayGroup);

  const trayFace = new THREE.Mesh(trayFaceGeo, materials.tangerineBottom);
  trayFace.name = 'OpticalTrayDoorFace';
  trayFace.castShadow = true;
  trayFace.receiveShadow = true;
  cdRomTrayGroup.add(trayFace);

  const trayBed = new THREE.Mesh(trayBedGeo, materials.keyWellTray);
  trayBed.name = 'OpticalTrayBed';
  trayBed.castShadow = true;
  trayBed.receiveShadow = true;
  cdRomTrayGroup.add(trayBed);

  // Recessed circular 12 cm disc well dish floor + brushed metal spindle hub
  const discFloorGeo = track(new THREE.CircleGeometry(5.85, 36));
  discFloorGeo.rotateX(-Math.PI / 2);
  const discFloor = new THREE.Mesh(discFloorGeo, materials.portCavityDark);
  discFloor.position.set(oddSlideDir.x - 6.35, 1.24, oddMidZ);
  discFloor.receiveShadow = true;
  cdRomTrayGroup.add(discFloor);

  const spindleHubGeo = track(new THREE.CylinderGeometry(0.72, 0.80, 0.24, 24));
  const spindleHub = new THREE.Mesh(spindleHubGeo, materials.brushedMetal);
  spindleHub.name = 'OpticalSpindleHub';
  spindleHub.position.set(oddSlideDir.x - 6.35, 1.36, oddMidZ);
  cdRomTrayGroup.add(spindleHub);

  const spindleCapGeo = track(new THREE.CylinderGeometry(0.34, 0.34, 0.28, 18));
  const spindleCap = new THREE.Mesh(spindleCapGeo, materials.frostedWhiteDeck);
  spindleCap.position.set(oddSlideDir.x - 6.35, 1.38, oddMidZ);
  cdRomTrayGroup.add(spindleCap);

  // Small round flush eject button + manual emergency-eject pinhole on curved tray face
  const ejectBtnPt = findOutlinePointAtZ('right', 3.4, 0.998, 0.998);
  const ejectBtnGeo = track(new THREE.CylinderGeometry(0.20, 0.22, 0.14, 20));
  ejectBtnGeo.rotateZ(Math.PI / 2);
  const ejectBtn = new THREE.Mesh(ejectBtnGeo, materials.frostedWhiteDeck);
  ejectBtn.name = 'OpticalEjectButton';
  ejectBtn.position.set(ejectBtnPt.x, 1.54, ejectBtnPt.z);
  ejectBtn.rotation.y = Math.atan2(-ejectBtnPt.nz, ejectBtnPt.nx);
  cdRomTrayGroup.add(ejectBtn);

  const pinholePt = findOutlinePointAtZ('right', 2.45, 0.999, 0.999);
  const pinholeGeo = track(new THREE.CylinderGeometry(0.055, 0.055, 0.14, 12));
  pinholeGeo.rotateZ(Math.PI / 2);
  const ejectPinhole = new THREE.Mesh(pinholeGeo, materials.portCavityDark);
  ejectPinhole.name = 'OpticalManualPinhole';
  ejectPinhole.position.set(pinholePt.x, 1.54, pinholePt.z);
  ejectPinhole.rotation.y = Math.atan2(-pinholePt.nz, pinholePt.nx);
  cdRomTrayGroup.add(ejectPinhole);

  // 1K. Bottom Shell Details (White Apple logo, Battery/RAM bay cover, screws, regulatory text, rubber feet)
  const bottomDetails = new THREE.Group();
  bottomDetails.name = 'BottomDetails';
  baseGroup.add(bottomDetails);

  const bottomAppleGeo = track(createAppleLogoGeometry(3.8, 0.08, 0.03, undefined, true));
  const bottomApple = new THREE.Mesh(bottomAppleGeo, materials.frostedWhiteApple);
  bottomApple.name = 'BottomAppleLogo';
  bottomApple.position.set(0, IBOOK_DIMS.baseBottomY + 0.02, -1.8);
  bottomDetails.add(bottomApple);

  const bayShape = createRoundedRectPath(0, 0, 23.6, 5.2, 2.0, true);
  const bayGeo = track(
    new THREE.ExtrudeGeometry(bayShape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.08,
      bevelSegments: 3,
      curveSegments: 24,
    }),
  );
  bayGeo.rotateX(Math.PI / 2);
  const bayCover = new THREE.Mesh(bayGeo, materials.clearPolycarbonate);
  bayCover.name = 'BatteryBayCover';
  bayCover.position.set(0, IBOOK_DIMS.baseBottomY + 0.24, 9.2);
  bottomDetails.add(bayCover);

  const regGeo = track(new THREE.PlaneGeometry(20.0, 4.8));
  regGeo.rotateX(Math.PI / 2);
  const regMesh = new THREE.Mesh(regGeo, materials.bottomRegulatory);
  regMesh.position.set(0, IBOOK_DIMS.baseBottomY - 0.01, 9.15);
  bottomDetails.add(regMesh);

  const clipGeo = track(new THREE.BoxGeometry(0.85, 0.12, 0.34));
  for (const cx of [-8.2, -3.0, 3.0, 8.2]) {
    const clip = new THREE.Mesh(clipGeo, materials.portCavityDark);
    clip.position.set(cx, IBOOK_DIMS.baseBottomY + 0.01, 6.65);
    bottomDetails.add(clip);
  }

  const screwGeo = track(new THREE.CylinderGeometry(0.56, 0.56, 0.12, 24));
  const screwSlotGeo = track(new THREE.BoxGeometry(0.92, 0.08, 0.14));
  for (const sx of [-7.2, 7.2]) {
    const screw = new THREE.Mesh(screwGeo, materials.brushedMetal);
    screw.position.set(sx, IBOOK_DIMS.baseBottomY + 0.02, 10.65);
    bottomDetails.add(screw);
    const slot = new THREE.Mesh(screwSlotGeo, materials.portCavityDark);
    slot.position.set(sx, IBOOK_DIMS.baseBottomY - 0.03, 10.65);
    slot.rotation.y = 0.25;
    bottomDetails.add(slot);
  }

  const padGeo = track(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 16));
  for (const px of [-1.05, 1.05]) {
    const pad = new THREE.Mesh(padGeo, materials.goldPin);
    pad.position.set(px, IBOOK_DIMS.baseBottomY + 0.02, 4.6);
    bottomDetails.add(pad);
  }

  // 4 Rubber Feet (touching floor y = 0)
  const rearFootGeo = track(new THREE.CylinderGeometry(0.55, 0.62, IBOOK_DIMS.footHeight + 0.08, 20));
  for (const fx of [-6.4, 6.4]) {
    const foot = new THREE.Mesh(rearFootGeo, materials.rubberFoot);
    foot.name = `RubberFoot_Rear_${fx < 0 ? 'L' : 'R'}`;
    foot.position.set(fx, (IBOOK_DIMS.footHeight + 0.08) * 0.5, -11.4);
    bottomDetails.add(foot);
  }

  const frontFootShape = createRoundedRectPath(0, 0, 1.4, 0.68, 0.32, true);
  const frontFootGeo = track(
    new THREE.ExtrudeGeometry(frontFootShape, {
      depth: IBOOK_DIMS.footHeight + 0.16,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.06,
      bevelSegments: 2,
    }),
  );
  frontFootGeo.rotateX(Math.PI / 2);
  for (const fx of [-9.4, 9.4]) {
    const foot = new THREE.Mesh(frontFootGeo, materials.rubberFoot);
    foot.name = `RubberFoot_Front_${fx < 0 ? 'L' : 'R'}`;
    foot.position.set(fx, IBOOK_DIMS.footHeight + 0.16, 10.6);
    bottomDetails.add(foot);
  }

  // =========================================================================
  // 2. 5-SEGMENT HINGE BARRELS & REAR VENTILATION SLOTS
  // =========================================================================
  const hingeGroup = new THREE.Group();
  hingeGroup.name = 'HingeAssembly';
  hingeGroup.position.set(0, IBOOK_DIMS.hingePivotY, IBOOK_DIMS.hingePivotZ);
  root.add(hingeGroup);

  // Row of 5 glassy Tangerine hinge cylinder segments: short, medium, lighter/clearer long center, medium, short
  const hingeSegments: Array<{ name: string; x: number; len: number; isCenter?: boolean }> = [
    { name: 'HingeBarrelOuterLeft', x: -9.55, len: 1.70 },
    { name: 'HingeBarrelMidLeft', x: -6.70, len: 3.70 },
    { name: 'HingeBarrelCenter', x: 0.0, len: 9.40, isCenter: true },
    { name: 'HingeBarrelMidRight', x: 6.70, len: 3.70 },
    { name: 'HingeBarrelOuterRight', x: 9.55, len: 1.70 },
  ];
  for (const seg of hingeSegments) {
    const segGeo = track(
      new THREE.CylinderGeometry(IBOOK_DIMS.hingeRadius, IBOOK_DIMS.hingeRadius, seg.len, 32),
    );
    segGeo.rotateZ(Math.PI / 2);
    const mesh = new THREE.Mesh(
      segGeo,
      seg.isCenter ? materials.tangerineHingeCenter : materials.tangerineHandle,
    );
    mesh.name = seg.name;
    mesh.position.set(seg.x, 0, 0);
    mesh.castShadow = true;
    hingeGroup.add(mesh);
  }

  // Subtle darker separator rings in the tiny gaps between the 5 hinge segments
  const sepGeo = track(new THREE.CylinderGeometry(IBOOK_DIMS.hingeRadius + 0.015, IBOOK_DIMS.hingeRadius + 0.015, 0.14, 28));
  sepGeo.rotateZ(Math.PI / 2);
  for (const sx of [-8.625, -4.775, 4.775, 8.625]) {
    const sep = new THREE.Mesh(sepGeo, materials.handleRingSeparator);
    sep.position.set(sx, 0, 0);
    hingeGroup.add(sep);
  }

  // Internal metallic hinge axle gleaming subtly through the translucent barrels
  const hingePinGeo = track(new THREE.CylinderGeometry(0.24, 0.24, 21.0, 18));
  hingePinGeo.rotateZ(Math.PI / 2);
  const hingePin = new THREE.Mesh(hingePinGeo, materials.brushedMetal);
  hingePin.name = 'HingeInternalPin';
  hingeGroup.add(hingePin);

  // Rear cooling vent teeth row along deck directly in front of the hinge (muted grey, clear of barrels)
  const ventCount = 28;
  const ventGeo = track(new THREE.BoxGeometry(0.20, 0.16, 0.58));
  const ventInstanced = new THREE.InstancedMesh(ventGeo, materials.keyWellTray, ventCount);
  ventInstanced.name = 'RearCoolingVents';
  const dummy = new THREE.Object3D();
  for (let i = 0; i < ventCount; i++) {
    const vx = -9.4 + (i / (ventCount - 1)) * 18.8;
    dummy.position.set(vx, 1.18, 1.25);
    dummy.updateMatrix();
    ventInstanced.setMatrixAt(i, dummy.matrix);
  }
  ventInstanced.instanceMatrix.needsUpdate = true;
  ventInstanced.computeBoundingSphere();
  hingeGroup.add(ventInstanced);

  // Fine ribbed ventilation slots along the base's rear edge just below the hinge (subtle recessed ribs)
  const rearRibCount = 34;
  const rearRibGeo = track(new THREE.BoxGeometry(0.14, 0.34, 0.18));
  const rearRibs = new THREE.InstancedMesh(rearRibGeo, materials.keyWellTray, rearRibCount);
  rearRibs.name = 'BaseRearVentilationSlots';
  for (let i = 0; i < rearRibCount; i++) {
    const rx = -9.2 + (i / (rearRibCount - 1)) * 18.4;
    dummy.position.set(rx, -0.78, -0.32);
    dummy.updateMatrix();
    rearRibs.setMatrixAt(i, dummy.matrix);
  }
  rearRibs.instanceMatrix.needsUpdate = true;
  rearRibs.computeBoundingSphere();
  hingeGroup.add(rearRibs);

  // =========================================================================
  // 3. LID PIVOT & LID ASSEMBLY (iBook > LidPivot > Lid)
  // =========================================================================
  const lidPivot = new THREE.Group();
  lidPivot.name = 'LidPivot';
  lidPivot.position.set(0, IBOOK_DIMS.hingePivotY, IBOOK_DIMS.hingePivotZ);
  root.add(lidPivot);

  const lidGroup = new THREE.Group();
  lidGroup.name = 'Lid';
  lidPivot.add(lidGroup);

  const lidCenterZ = -IBOOK_DIMS.hingePivotZ;

  // Lid body group shifted relative to the lowered hinge axis so closed lid rim sits cleanly at world y = 3.00 cm
  const lidBodyGroup = new THREE.Group();
  lidBodyGroup.name = 'LidBody';
  lidBodyGroup.position.set(0, 3.25 - IBOOK_DIMS.hingePivotY, 0);
  lidGroup.add(lidBodyGroup);

  // 3A. Two-Tone 1.60 cm Pillowed Outer Lid Shell (rim y = -0.25 -> world y = 3.00 cm; peak = 4.60 cm)
  const { whiteGeo: lidWhiteGeo, tangerineGeo: lidOrangeGeo } = createTwoToneLidOuterGeometries();
  track(lidWhiteGeo);
  track(lidOrangeGeo);

  const lidOuterWhite = new THREE.Mesh(lidWhiteGeo, materials.frostedWhiteOuter);
  lidOuterWhite.name = 'LidOuterWhiteShell';
  lidOuterWhite.position.set(0, -0.25, lidCenterZ);
  lidOuterWhite.castShadow = true;
  lidOuterWhite.receiveShadow = true;
  lidBodyGroup.add(lidOuterWhite);

  const lidOuterOrange = new THREE.Mesh(lidOrangeGeo, materials.tangerineOuter);
  lidOuterOrange.name = 'LidOuterTangerineApron';
  lidOuterOrange.position.set(0, -0.25, lidCenterZ);
  lidOuterOrange.castShadow = true;
  lidOuterOrange.receiveShadow = true;
  lidBodyGroup.add(lidOuterOrange);

  // Translucent Tangerine rim framing the entire open Lid Inner Bezel
  const lidRimGeo = track(createLidPerimeterRimGeometry());
  const lidPerimeterRim = new THREE.Mesh(lidRimGeo, materials.tangerineOuter);
  lidPerimeterRim.name = 'LidPerimeterRim';
  lidPerimeterRim.castShadow = true;
  lidPerimeterRim.receiveShadow = true;
  lidBodyGroup.add(lidPerimeterRim);

  // Upturned short outer hinge corner J-hooks hugging the lid's lower corners
  const hookLeftGeo = track(createHingeCornerHookGeometry('left'));
  const hookLeftMesh = new THREE.Mesh(hookLeftGeo, materials.tangerineHandle);
  hookLeftMesh.name = 'HingeCornerHookLeft';
  hookLeftMesh.castShadow = true;
  lidGroup.add(hookLeftMesh);

  const hookRightGeo = track(createHingeCornerHookGeometry('right'));
  const hookRightMesh = new THREE.Mesh(hookRightGeo, materials.tangerineHandle);
  hookRightMesh.name = 'HingeCornerHookRight';
  hookRightMesh.castShadow = true;
  lidGroup.add(hookRightMesh);

  // 3A-2. Steeply Slanted (~64-degree) Frosted White Rear Panel, Raised Rim, Finger Notch & 3 Phillips Screws
  const rearPanelGroup = new THREE.Group();
  rearPanelGroup.name = 'LidRearHandlePanel';
  rearPanelGroup.rotation.x = (-IBOOK_DIMS.handleStowTiltDeg * Math.PI) / 180;
  lidGroup.add(rearPanelGroup);

  const { panelGeo, rimGeo, notchGeo } = createRearPanelGeometries();
  track(panelGeo);
  track(rimGeo);
  track(notchGeo);

  const rearPanelMesh = new THREE.Mesh(panelGeo, materials.frostedWhiteBezel);
  rearPanelMesh.position.set(0, -0.44, 0);
  rearPanelMesh.receiveShadow = true;
  rearPanelGroup.add(rearPanelMesh);

  const rearRimMesh = new THREE.Mesh(rimGeo, materials.frostedWhiteDeck);
  rearRimMesh.position.set(0, -0.39, 0);
  rearRimMesh.castShadow = true;
  rearRimMesh.receiveShadow = true;
  rearPanelGroup.add(rearRimMesh);

  const rearNotchFloor = new THREE.Mesh(notchGeo, materials.rearNotchRecess);
  rearNotchFloor.position.set(0, -0.47, 0);
  rearNotchFloor.receiveShadow = true;
  rearPanelGroup.add(rearNotchFloor);

  // 3 evenly spaced round silver Phillips screws with recessed collar rings on the slanted rear panel
  const screwRecessRingGeo = track(new THREE.CylinderGeometry(0.36, 0.36, 0.025, 24));
  const panelScrewWasherGeo = track(new THREE.CylinderGeometry(0.28, 0.30, 0.035, 24));
  const panelScrewHeadGeo = track(new THREE.CylinderGeometry(0.20, 0.22, 0.055, 22));
  const phillipsBarAGeo = track(new THREE.BoxGeometry(0.24, 0.035, 0.05));
  const phillipsBarBGeo = track(new THREE.BoxGeometry(0.05, 0.035, 0.24));
  for (const sx of [-5.6, 0.0, 5.6]) {
    const screwHolder = new THREE.Group();
    screwHolder.name = 'RearPanelScrew';
    screwHolder.position.set(sx, -0.415, 1.25);

    const recessRing = new THREE.Mesh(screwRecessRingGeo, materials.internalAluminum);
    recessRing.position.y = 0.005;
    screwHolder.add(recessRing);

    const washer = new THREE.Mesh(panelScrewWasherGeo, materials.internalAluminum);
    washer.position.y = 0.015;
    screwHolder.add(washer);

    const head = new THREE.Mesh(panelScrewHeadGeo, materials.brushedMetal);
    head.position.y = 0.032;
    screwHolder.add(head);

    const slotA = new THREE.Mesh(phillipsBarAGeo, materials.portCavityDark);
    slotA.position.y = 0.052;
    screwHolder.add(slotA);

    const slotB = new THREE.Mesh(phillipsBarBGeo, materials.portCavityDark);
    slotB.position.y = 0.052;
    screwHolder.add(slotB);

    rearPanelGroup.add(screwHolder);
  }

  // 3A-3. Hollow Glassy Tangerine Stadium-Ring Carrying Handle (attached to Lid so it travels 0°..125°)
  const carryHandlePivot = new THREE.Group();
  carryHandlePivot.name = 'CarryHandlePivot';
  carryHandlePivot.position.set(0, 0, 0);
  lidGroup.add(carryHandlePivot);

  const { outerTubeGeo, innerLumenGeo } = createCarryHandleTubeGeometries();
  track(outerTubeGeo);
  track(innerLumenGeo);

  const handleTubeMesh = new THREE.Mesh(outerTubeGeo, materials.tangerineHandle);
  handleTubeMesh.name = 'CarryHandleTube';
  handleTubeMesh.castShadow = true;
  carryHandlePivot.add(handleTubeMesh);

  const handleInnerMesh = new THREE.Mesh(innerLumenGeo, materials.tangerineHandleInner);
  handleInnerMesh.name = 'CarryHandleInnerLumen';
  carryHandlePivot.add(handleInnerMesh);

  // 3B. Molded Translucent Tangerine Apple Logo Insert on Outer Lid
  const lidAppleGeo = track(
    createAppleLogoGeometry(
      4.15,
      0.16,
      0.045,
      (x, z) => lidDomeSurfaceY(x, z - 0.6) - 0.015,
      false,
    ),
  );
  const lidAppleMesh = new THREE.Mesh(lidAppleGeo, materials.tangerineAppleInsert);
  lidAppleMesh.name = 'LidAppleLogo';
  lidAppleMesh.position.set(0, -0.25, lidCenterZ - 0.6);
  lidBodyGroup.add(lidAppleMesh);

  // 3C. Lid Inner Bezel (Frosted White with soft warm orange edge glow & beveled 4:3 cutout)
  const bezelGeo = track(createLidInnerBezelGeometry());
  const lidInnerBezel = new THREE.Mesh(bezelGeo, materials.frostedWhiteBezelGlow);
  lidInnerBezel.name = 'LidInnerBezel';
  lidInnerBezel.position.set(0, 0.19, 0);
  lidInnerBezel.receiveShadow = true;
  lidBodyGroup.add(lidInnerBezel);

  // 3D. 12.1" 4:3 Blank Powered-Off LCD (800x600 CanvasTexture ready!)
  const lcdGeo = track(new THREE.PlaneGeometry(IBOOK_DIMS.screenWidth, IBOOK_DIMS.screenHeight));
  lcdGeo.rotateX(Math.PI / 2);
  const lcdMesh = new THREE.Mesh(lcdGeo, materials.lcdGlass);
  lcdMesh.name = 'iBook_LCD_Screen';
  lcdMesh.position.set(0, -0.21, IBOOK_DIMS.screenCenterYOffset);
  lidBodyGroup.add(lcdMesh);

  const lcdBackGeo = track(
    new THREE.BoxGeometry(IBOOK_DIMS.screenWidth + 0.4, 0.16, IBOOK_DIMS.screenHeight + 0.2),
  );
  const lcdBack = new THREE.Mesh(lcdBackGeo, materials.lcdBackplate);
  lcdBack.name = 'LCD_Backing_Plate';
  lcdBack.position.set(0, 0.24, IBOOK_DIMS.screenCenterYOffset);
  lidBodyGroup.add(lcdBack);

  // 3E. "iBook" Wordmark above Screen (condensed Apple Garamond serif decal) & Small Tangerine Apple Logo below
  const wordmarkGeo = track(new THREE.PlaneGeometry(3.82, 1.75));
  wordmarkGeo.rotateX(Math.PI / 2);
  const wordmarkMesh = new THREE.Mesh(wordmarkGeo, materials.bezelWordmark);
  wordmarkMesh.name = 'Bezel_iBook_Wordmark';
  wordmarkMesh.position.set(0, -0.395, IBOOK_DIMS.screenCenterYOffset + 11.25);
  wordmarkMesh.renderOrder = 5;
  lidBodyGroup.add(wordmarkMesh);

  const bezelAppleGeo = track(createAppleLogoGeometry(1.56, 0.06, 0.02, undefined, true));
  const bezelAppleMesh = new THREE.Mesh(bezelAppleGeo, materials.tangerineAppleInsert);
  bezelAppleMesh.name = 'BezelAppleLogo';
  bezelAppleMesh.position.set(0, -0.36, IBOOK_DIMS.screenCenterYOffset - 10.65);
  lidBodyGroup.add(bezelAppleMesh);

  // 4 Small Soft Rubber Screen Bumper Dots around bezel
  const dotGeo = track(new THREE.CylinderGeometry(0.24, 0.30, 0.14, 16));
  for (const [dx, dz] of [
    [-12.6, 23.6],
    [12.6, 23.6],
    [-12.5, 4.4],
    [12.5, 4.4],
  ]) {
    const dot = new THREE.Mesh(dotGeo, materials.rubberBezelDot);
    dot.name = 'BezelRubberDot';
    dot.position.set(dx, -0.39, dz);
    lidBodyGroup.add(dot);
  }

  // 3F. Working Clamshell Latch Hook (top center of inner bezel)
  const lidLatchPivot = new THREE.Group();
  lidLatchPivot.name = 'LidLatch';
  lidLatchPivot.position.set(0, -0.11, 24.35);
  lidBodyGroup.add(lidLatchPivot);

  const latchStemGeo = track(new THREE.BoxGeometry(0.52, 0.42, 0.24));
  const latchStem = new THREE.Mesh(latchStemGeo, materials.clearPolycarbonate);
  latchStem.position.set(0, -0.18, 0);
  lidLatchPivot.add(latchStem);

  const latchHookTipGeo = track(new THREE.BoxGeometry(0.48, 0.16, 0.28));
  const latchHookTip = new THREE.Mesh(latchHookTipGeo, materials.brushedMetal);
  latchHookTip.position.set(0, -0.38, -0.06);
  lidLatchPivot.add(latchHookTip);

  // 3G. Invisible simplified proxy mesh on Layer 1 for zero-lag raycast dragging of the Lid
  const proxyGeo = track(new THREE.BoxGeometry(IBOOK_DIMS.width, 2.4, IBOOK_DIMS.depth));
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  const lidHitProxy = new THREE.Mesh(proxyGeo, proxyMat);
  lidHitProxy.name = 'LidHitProxy';
  lidHitProxy.position.set(0, 0.55, lidCenterZ);
  lidHitProxy.layers.set(1);
  lidBodyGroup.add(lidHitProxy);

  // =========================================================================
  // 4. DEBUG PLANFORM OUTLINE OVERLAY (thin high-contrast perimeter spline)
  // =========================================================================
  const outlinePts = getClamshellPerimeterPoints().map(
    (p) => new THREE.Vector3(p.x, 4.72, p.z),
  );
  const outlineGeo = track(new THREE.BufferGeometry().setFromPoints(outlinePts));
  const outlineMat = new THREE.LineBasicMaterial({
    color: 0x0f172a,
    transparent: true,
    opacity: 0.92,
  });
  lineMatDisposables.push(outlineMat);
  const debugOutlineLine = new THREE.LineLoop(outlineGeo, outlineMat);
  debugOutlineLine.name = 'DebugTrapezoidOutline';
  debugOutlineLine.visible = false;
  root.add(debugOutlineLine);

  // =========================================================================
  // KINEMATIC UPDATERS
  // =========================================================================
  const setLidAngle = (angleDeg: number) => {
    lidPivot.rotation.x = lidAngleDegToRotationX(angleDeg);
    const latch = computeLatchState(angleDeg);
    lidLatchPivot.rotation.x = latch.hookRotationX;
    lidLatchPivot.position.y = -0.11 + latch.hookRetractY;
    clickBarLatchBtn.position.y = 0.21 - latch.buttonDepressZ;
  };

  const setHandleProgress = (progress: number) => {
    const h = computeHandleState(progress);
    carryHandlePivot.rotation.x = h.rotationX;
  };

  const setTrayProgress = (progress: number) => {
    const slide = computeTrayState(progress).slideOutCm;
    cdRomTrayGroup.position.set(oddSlideDir.nx * slide, 0, oddSlideDir.nz * slide);
  };

  const setDebugOutlineVisible = (visible: boolean) => {
    debugOutlineLine.visible = visible;
  };

  // Default initial pose: open at 105° so screen, keyboard, and Tangerine wrap are showcased
  setLidAngle(105);
  setHandleProgress(0);
  setTrayProgress(0);

  const dispose = () => {
    disposables.forEach((g) => g.dispose());
    lineMatDisposables.forEach((m) => m.dispose());
    proxyMat.dispose();
    materials.dispose();
  };

  return {
    root,
    baseGroup,
    hingeGroup,
    lidPivot,
    lidGroup,
    lcdMesh,
    lidHitProxy,
    materials,
    setLidAngle,
    setHandleProgress,
    setTrayProgress,
    setDebugOutlineVisible,
    dispose,
  };
}
