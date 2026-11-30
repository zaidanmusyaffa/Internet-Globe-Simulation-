import * as THREE from 'three';
import type { NodeId } from '../sim/networkData';
import type { ProceduralTextureSet } from './proceduralTextures';

export interface AnimatedSceneRefs {
  wifiRings: THREE.Mesh[];
  towerBeaconMat: THREE.MeshStandardMaterial;
  towerBeaconHalo: THREE.Sprite;
  dnsCrystal: THREE.Mesh;
  dnsOuterRing: THREE.Mesh;
  dnsInnerRing: THREE.Mesh;
  ixpRotor: THREE.Group;
  ixpCoreCylinder: THREE.Mesh;
  oceanMaterial: THREE.MeshStandardMaterial;
  primaryCableCoreMat: THREE.MeshStandardMaterial;
  primaryCableSheathMat: THREE.MeshStandardMaterial;
  primaryCableAlertMarker: THREE.Group;
  backupCableCoreMat: THREE.MeshStandardMaterial;
  leoGroup: THREE.Group;
  leoBasePos: THREE.Vector3;
  leoUplinkBeam: THREE.Mesh;
  leoDownlinkBeam: THREE.Mesh;
  dcLedMesh: THREE.InstancedMesh;
  dcLedCount: number;
  dcLedPhases: Float32Array;
  dcHaloRing: THREE.Mesh;
  dcCoolingFans: THREE.Group[];
  switchPortLeds: THREE.Mesh[];
  modemOpticLed: THREE.MeshStandardMaterial;
  apHaloMat: THREE.MeshStandardMaterial;
  selectionRing: THREE.Mesh;
  hitMeshes: THREE.Mesh[];
  nodeGroundPositions: Record<NodeId, THREE.Vector3>;
}

function addContactShadow(
  parent: THREE.Object3D,
  tex: THREE.Texture,
  radiusX: number,
  radiusZ: number,
  x = 0,
  z = 0
): void {
  const geo = new THREE.CircleGeometry(1, 24);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
  });
  const disc = new THREE.Mesh(geo, mat);
  disc.rotation.x = -Math.PI / 2;
  disc.scale.set(radiusX, radiusZ, 1);
  disc.position.set(x, 0.015, z);
  parent.add(disc);
}

function createHitProxy(
  nodeId: NodeId,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  hitMeshes: THREE.Mesh[],
  parent: THREE.Object3D
): void {
  const proxy = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  proxy.position.set(x, y, z);
  proxy.userData.nodeId = nodeId;
  parent.add(proxy);
  hitMeshes.push(proxy);
}

export function buildArchitectureWorld(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  curves: Record<string, THREE.CatmullRomCurve3>
): AnimatedSceneRefs {
  const hitMeshes: THREE.Mesh[] = [];
  const nodeGroundPositions = {} as Record<NodeId, THREE.Vector3>;
  const dcCoolingFans: THREE.Group[] = [];

  // Shared high-contrast PBR materials with Sobel normal maps & calibrated roughness
  const darkSlateMat = new THREE.MeshStandardMaterial({
    color: 0x0c1527,
    roughness: 0.64,
    metalness: 0.34,
    envMapIntensity: 0.55,
    normalMap: textures.brushedMetalNormal,
    normalScale: new THREE.Vector2(0.45, 0.45),
  });
  const brushedSteelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.3,
    metalness: 0.86,
    envMapIntensity: 0.8,
    normalMap: textures.brushedMetalNormal,
    normalScale: new THREE.Vector2(0.35, 0.35),
  });
  const brightAluminumMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.28,
    metalness: 0.82,
    envMapIntensity: 0.85,
  });
  const concretePlinthMat = new THREE.MeshStandardMaterial({
    color: 0x0a1324,
    roughness: 0.92,
    metalness: 0.08,
    envMapIntensity: 0.14,
    bumpMap: textures.brushedMetalBump,
    bumpScale: 0.015,
  });
  const architecturalGlassMat = new THREE.MeshStandardMaterial({
    color: 0x0f4c6e,
    roughness: 0.12,
    metalness: 0.68,
    envMapIntensity: 0.85,
    transparent: true,
    opacity: 0.46,
  });
  const cyanAccentMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x0891b2,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.4,
  });
  const warmAccentMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.4,
    roughness: 0.25,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 0.78,
    roughness: 0.2,
    metalness: 0.9,
    envMapIntensity: 0.95,
  });

  // =========================================================================
  // 0. FLOOR & ZONE BASE PLATFORMS
  // =========================================================================
  const floorGeo = new THREE.PlaneGeometry(180, 120);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.gridFloorMap,
    normalMap: textures.gridFloorNormal,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.84,
    metalness: 0.14,
    envMapIntensity: 0.28,
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.y = 0;
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  // Subtle recessed metallic perimeter framing & zone boundary inlays
  const outerTrackGeo = new THREE.RingGeometry(34, 34.22, 96);
  const outerTrackMat = new THREE.MeshBasicMaterial({
    color: 0x1e3a5f,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
  });
  const outerTrack = new THREE.Mesh(outerTrackGeo, outerTrackMat);
  outerTrack.rotation.x = -Math.PI / 2;
  outerTrack.position.y = 0.02;
  scene.add(outerTrack);

  // Architectural floor cable duct inlays connecting terrestrial zones
  const ductMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.48,
    metalness: 0.65,
  });
  const duct1 = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.04, 0.44), ductMat);
  duct1.position.set(-16.2, 0.02, 2.3);
  const duct2 = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.04, 0.46), ductMat);
  duct2.position.set(-6.3, 0.02, 1.3);
  duct2.rotation.y = 0.28;
  scene.add(duct1, duct2);

  // =========================================================================
  // 1. END-USER & LOCAL NETWORK HARDWARE ZONE
  //    Laptop/Phone (-24.2) -> Access Point (-21.6) -> Switch/Hub (-19.9)
  //    -> Edge Router (-16.5) -> Modem/ONT (-13.8) -> ISP Lokal (-10.6)
  // =========================================================================
  const endUserGroup = new THREE.Group();
  endUserGroup.position.set(-23.0, 0, 1.5);
  scene.add(endUserGroup);
  addContactShadow(endUserGroup, textures.contactShadowMap, 5.6, 4.6);

  // Two-stepped architectural concrete foundation plinth + chamfered edge trim
  const euPlinthBase = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.2, 6.0), concretePlinthMat);
  euPlinthBase.position.y = 0.1;
  euPlinthBase.receiveShadow = true;
  euPlinthBase.castShadow = true;
  endUserGroup.add(euPlinthBase);

  const euPlinth = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.22, 5.6), darkSlateMat);
  euPlinth.position.y = 0.31;
  euPlinth.receiveShadow = true;
  euPlinth.castShadow = true;
  endUserGroup.add(euPlinth);

  const euTrim = new THREE.Mesh(new THREE.BoxGeometry(7.28, 0.045, 5.68), cyanAccentMat);
  euTrim.position.y = 0.43;
  endUserGroup.add(euTrim);

  // Architectural cutaway studio walls with aluminum mullions & interior wood flooring
  const studioFloor = new THREE.Mesh(
    new THREE.BoxGeometry(6.6, 0.04, 4.9),
    new THREE.MeshStandardMaterial({
      map: textures.woodDeskMap,
      roughness: 0.62,
      metalness: 0.08,
      color: 0xb89678,
    })
  );
  studioFloor.position.set(0, 0.44, 0);
  studioFloor.receiveShadow = true;
  endUserGroup.add(studioFloor);

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.68,
    metalness: 0.16,
    normalMap: textures.brushedMetalNormal,
    normalScale: new THREE.Vector2(0.25, 0.25),
  });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(6.5, 2.75, 0.18), wallMat);
  backWall.position.set(0, 1.82, -2.25);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  endUserGroup.add(backWall);

  const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.75, 4.5), wallMat);
  sideWall.position.set(-3.16, 1.82, 0);
  sideWall.castShadow = true;
  sideWall.receiveShadow = true;
  endUserGroup.add(sideWall);

  // Panoramic architectural studio window with dark aluminum mullion frame
  const windowFrame = new THREE.Mesh(new THREE.BoxGeometry(3.85, 1.38, 0.24), brushedSteelMat);
  windowFrame.position.set(-0.2, 2.0, -2.25);
  endUserGroup.add(windowFrame);

  const windowGlass = new THREE.Mesh(
    new THREE.BoxGeometry(3.65, 1.18, 0.26),
    new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0369a1,
      emissiveIntensity: 0.65,
      roughness: 0.12,
      metalness: 0.58,
    })
  );
  windowGlass.position.set(-0.2, 2.0, -2.25);
  endUserGroup.add(windowGlass);

  // Vertical mullions dividing panoramic window into 3 architectural panes
  for (const mx of [-0.82, 0.42]) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.24, 0.28), brushedSteelMat);
    mullion.position.set(mx, 2.0, -2.25);
    endUserGroup.add(mullion);
  }

  // Front steel H-column pillar & cantilevered roof frame with glazed skylight
  const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.78, 0.18), brushedSteelMat);
  pillar.position.set(3.08, 1.84, 2.08);
  pillar.castShadow = true;
  endUserGroup.add(pillar);

  const roofRimBack = new THREE.Mesh(new THREE.BoxGeometry(7.05, 0.18, 0.22), brushedSteelMat);
  roofRimBack.position.set(0, 3.24, -2.35);
  const roofRimFront = roofRimBack.clone();
  roofRimFront.position.z = 2.22;
  const roofRimLeft = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 4.78), brushedSteelMat);
  roofRimLeft.position.set(-3.42, 3.24, -0.06);
  const roofRimRight = roofRimLeft.clone();
  roofRimRight.position.x = 3.42;
  const roofMesh = new THREE.Mesh(new THREE.BoxGeometry(6.75, 0.1, 4.45), architecturalGlassMat);
  roofMesh.position.set(0, 3.24, -0.06);
  endUserGroup.add(roofRimBack, roofRimFront, roofRimLeft, roofRimRight, roofMesh);

  // Walnut Executive Workstation Desk + Steel Legs + Ergonomic Chair + Warm Desk Lamp
  const deskMat = new THREE.MeshStandardMaterial({
    map: textures.woodDeskMap,
    roughness: 0.42,
    metalness: 0.08,
  });
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.1, 1.48), deskMat);
  deskTop.position.set(-1.05, 1.22, -0.35);
  deskTop.castShadow = true;
  deskTop.receiveShadow = true;
  endUserGroup.add(deskTop);

  const legGeo = new THREE.BoxGeometry(0.08, 0.78, 1.26);
  const legL = new THREE.Mesh(legGeo, brushedSteelMat);
  legL.position.set(-2.55, 0.82, -0.35);
  const legR = new THREE.Mesh(legGeo, brushedSteelMat);
  legR.position.set(0.45, 0.82, -0.35);
  const modestyPanel = new THREE.Mesh(new THREE.BoxGeometry(2.92, 0.42, 0.06), darkSlateMat);
  modestyPanel.position.set(-1.05, 0.96, -0.92);
  endUserGroup.add(legL, legR, modestyPanel);

  // Subtle architectural ergonomic desk chair
  const chairGroup = new THREE.Group();
  chairGroup.position.set(-1.25, 0.46, 0.88);
  chairGroup.rotation.y = 0.25;
  const chairBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.06, 6), brushedSteelMat);
  const chairStem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.44, 8), brushedSteelMat);
  chairStem.position.y = 0.24;
  const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.58), darkSlateMat);
  chairSeat.position.y = 0.48;
  const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.68, 0.07), darkSlateMat);
  chairBack.position.set(0, 0.84, 0.26);
  chairBack.rotation.x = 0.12;
  chairGroup.add(chairBase, chairStem, chairSeat, chairBack);
  endUserGroup.add(chairGroup);

  // Architectural Desk Lamp casting a warm accent
  const lampGroup = new THREE.Group();
  lampGroup.position.set(-2.3, 1.27, -0.78);
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.04, 16), brushedSteelMat);
  const lampArm = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.62, 8), brushedSteelMat);
  lampArm.position.set(0, 0.31, 0.04);
  lampArm.rotation.x = 0.18;
  const lampHead = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.12), brushedSteelMat);
  lampHead.position.set(0.12, 0.6, 0.12);
  const lampGlow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, 0.08), warmAccentMat);
  lampGlow.position.set(0.12, 0.57, 0.12);
  lampGroup.add(lampBase, lampArm, lampHead, lampGlow);
  endUserGroup.add(lampGroup);

  // High-LOD Composite Ultrabook Laptop with real browser/chart UI screen texture
  const laptopGroup = new THREE.Group();
  laptopGroup.position.set(-1.35, 1.3, -0.2);
  laptopGroup.rotation.y = 0.2;
  const laptopBase = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.055, 0.8), brightAluminumMat);
  const laptopKeyboard = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.015, 0.42), darkSlateMat);
  laptopKeyboard.position.set(0, 0.032, -0.06);
  const laptopTrackpad = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.012, 0.2), brushedSteelMat);
  laptopTrackpad.position.set(0, 0.032, 0.25);
  const laptopLid = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.78, 0.04), brightAluminumMat);
  laptopLid.position.set(0, 0.38, -0.38);
  laptopLid.rotation.x = -0.22;
  const laptopScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.06, 0.66),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.laptopScreenMap,
      emissive: 0x38bdf8,
      emissiveMap: textures.laptopScreenMap,
      emissiveIntensity: 0.95,
      roughness: 0.08,
      metalness: 0.12,
    })
  );
  laptopScreen.position.set(0, 0.38, -0.354);
  laptopScreen.rotation.x = -0.22;
  laptopGroup.add(laptopBase, laptopKeyboard, laptopTrackpad, laptopLid, laptopScreen);
  endUserGroup.add(laptopGroup);

  // Composite Smartphone on Qi Wireless Dock
  const phoneGroup = new THREE.Group();
  phoneGroup.position.set(-0.18, 1.3, 0.12);
  phoneGroup.rotation.y = -0.32;
  const phoneStand = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.07, 16), darkSlateMat);
  const phoneBody = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.64, 0.045), brightAluminumMat);
  phoneBody.position.set(0, 0.35, 0);
  phoneBody.rotation.x = -0.24;
  const phoneScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.27, 0.56),
    new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 1.05,
      roughness: 0.08,
    })
  );
  phoneScreen.position.set(0, 0.35, 0.026);
  phoneScreen.rotation.x = -0.24;
  phoneGroup.add(phoneStand, phoneBody, phoneScreen);
  endUserGroup.add(phoneGroup);

  // 1B. WIRELESS ACCESS POINT (Wi-Fi 6E Ceiling/Wall Mount Dome at world -21.6, 2.85, -0.15)
  const apGroup = new THREE.Group();
  apGroup.position.set(1.4, 2.86, -1.65);
  const apMountPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.08, 24), brushedSteelMat);
  apMountPlate.position.y = 0.14;
  const apBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.52, 0.44, 0.16, 28),
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.32,
      metalness: 0.22,
    })
  );
  apBody.position.y = 0.03;
  apBody.castShadow = true;
  const apHaloMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x06b6d4,
    emissiveIntensity: 1.9,
    roughness: 0.15,
  });
  const apHalo = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.03, 10, 32), apHaloMat);
  apHalo.rotation.x = Math.PI / 2;
  apHalo.position.y = -0.055;
  // Wall mounting bracket tying AP cleanly to studio rear beam
  const apBracket = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.62), brushedSteelMat);
  apBracket.position.set(0, 0.16, -0.32);
  apGroup.add(apMountPlate, apBody, apHalo, apBracket);
  endUserGroup.add(apGroup);

  // Expanding Wi-Fi Signal Rings radiating cleanly from the Access Point
  const wifiRings: THREE.Mesh[] = [];
  const wifiRingGeo = new THREE.TorusGeometry(0.58, 0.032, 10, 36);
  for (let i = 0; i < 3; i++) {
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(wifiRingGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(-21.6, 2.74, -0.15);
    ring.userData.phaseOffset = i / 3;
    scene.add(ring);
    wifiRings.push(ring);
  }

  // 1C. MANAGED 24-PORT GIGABIT SWITCH / HUB (Studio East Comms Console at world -19.9, 0, 2.2)
  const switchGroup = new THREE.Group();
  switchGroup.position.set(3.1, 0.42, 0.7);
  const switchCabinet = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.78, 1.14), darkSlateMat);
  switchCabinet.position.y = 0.39;
  switchCabinet.castShadow = true;
  switchCabinet.receiveShadow = true;
  const switchTopPlate = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.06, 1.18), brushedSteelMat);
  switchTopPlate.position.y = 0.8;
  // 2U Managed Switch Chassis
  const switchChassis = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.28, 0.86), darkSlateMat);
  switchChassis.position.y = 0.97;
  switchChassis.castShadow = true;
  const switchFaceplate = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.22, 0.04), brushedSteelMat);
  switchFaceplate.position.set(0, 0.97, 0.43);
  const switchTopStripe = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 0.025, 0.04),
    new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      emissive: 0x2563eb,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    })
  );
  switchTopStripe.position.set(0, 1.09, 0.43);
  switchGroup.add(switchCabinet, switchTopPlate, switchChassis, switchFaceplate, switchTopStripe);

  // Recessed RJ45 Port Bank + Blinking Activity LEDs on Switch Front Panel
  const switchPortLeds: THREE.Mesh[] = [];
  const portGeo = new THREE.BoxGeometry(0.085, 0.07, 0.045);
  const portMat = new THREE.MeshStandardMaterial({ color: 0x020617, roughness: 0.5, metalness: 0.4 });
  const portLedGeo = new THREE.BoxGeometry(0.045, 0.025, 0.03);
  for (let i = 0; i < 8; i++) {
    const px = -0.49 + i * 0.125;
    const port = new THREE.Mesh(portGeo, portMat);
    port.position.set(px, 0.94, 0.442);
    switchGroup.add(port);

    const ledMat = new THREE.MeshBasicMaterial({
      color: i % 3 === 0 ? 0xf59e0b : 0x22c55e,
    });
    const led = new THREE.Mesh(portLedGeo, ledMat);
    led.position.set(px, 1.025, 0.455);
    led.userData.phaseOffset = i * 0.87;
    switchGroup.add(led);
    switchPortLeds.push(led);
  }
  // Dual SFP+ Fiber Uplink Cages on right side of Switch
  const sfpPort = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.05), cyanAccentMat);
  sfpPort.position.set(0.54, 0.97, 0.445);
  switchGroup.add(sfpPort);
  endUserGroup.add(switchGroup);

  // =========================================================================
  // 1D. NETWORK DEMARCATION PEDESTAL: EDGE ROUTER (-16.5) + MODEM/ONT (-13.8)
  // =========================================================================
  const edgePlinthGroup = new THREE.Group();
  edgePlinthGroup.position.set(-15.15, 0, 2.35);
  scene.add(edgePlinthGroup);
  addContactShadow(edgePlinthGroup, textures.contactShadowMap, 3.4, 1.65);

  const edgeBase = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.2, 2.15), concretePlinthMat);
  edgeBase.position.y = 0.1;
  edgeBase.receiveShadow = true;
  edgeBase.castShadow = true;
  const edgeTrim = new THREE.Mesh(
    new THREE.BoxGeometry(5.08, 0.04, 1.96),
    new THREE.MeshStandardMaterial({
      color: 0x2dd4bf,
      emissive: 0x0d9488,
      emissiveIntensity: 1.15,
      roughness: 0.25,
    })
  );
  edgeTrim.position.y = 0.21;
  const edgeDeck = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.17, 1.88), darkSlateMat);
  edgeDeck.position.y = 0.31;
  edgeDeck.receiveShadow = true;
  edgePlinthGroup.add(edgeBase, edgeTrim, edgeDeck);

  // EDGE ROUTER (Layer 3 NAT / DHCP Gateway at world -16.5, 0, 2.3)
  const routerGroup = new THREE.Group();
  routerGroup.position.set(-1.35, 0.39, -0.05);
  const routerStand = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.68, 1.1), darkSlateMat);
  routerStand.position.y = 0.34;
  routerStand.castShadow = true;
  const routerTopPlate = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.055, 1.14), brushedSteelMat);
  routerTopPlate.position.y = 0.7;
  const routerChassis = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.26, 0.78), darkSlateMat);
  routerChassis.position.y = 0.86;
  routerChassis.castShadow = true;
  const routerBezel = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.05, 0.72), brightAluminumMat);
  routerBezel.position.y = 1.01;
  const routerLedStrip = new THREE.Mesh(
    new THREE.BoxGeometry(0.94, 0.04, 0.035),
    new THREE.MeshStandardMaterial({
      color: 0x2dd4bf,
      emissive: 0x14b8a6,
      emissiveIntensity: 1.7,
      roughness: 0.2,
    })
  );
  routerLedStrip.position.set(0, 0.86, 0.395);

  const antGeo = new THREE.BoxGeometry(0.05, 0.84, 0.09);
  [-0.46, -0.16, 0.16, 0.46].forEach((ax, idx) => {
    const ant = new THREE.Mesh(antGeo, brushedSteelMat);
    ant.position.set(ax, 1.34, -0.28);
    ant.rotation.z = (idx - 1.5) * -0.14;
    routerGroup.add(ant);
  });
  routerGroup.add(routerStand, routerTopPlate, routerChassis, routerBezel, routerLedStrip);
  edgePlinthGroup.add(routerGroup);

  // FIBER MODEM / ONT (Layer 1 Optical Network Terminal at world -13.8, 0, 2.4)
  const modemGroup = new THREE.Group();
  modemGroup.position.set(1.35, 0.39, 0.05);
  const modemStand = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.68, 1.04), darkSlateMat);
  modemStand.position.y = 0.34;
  modemStand.castShadow = true;
  const modemTopPlate = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.055, 1.08), brushedSteelMat);
  modemTopPlate.position.y = 0.7;
  // Upright telecom ONT / Fiber Modem housing with cooling louvers & optical splice loop
  const modemChassis = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.84, 0.72), darkSlateMat);
  modemChassis.position.set(0, 1.15, 0);
  modemChassis.castShadow = true;
  const modemSideAccent = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.72, 0.14), brightAluminumMat);
  modemSideAccent.position.set(0, 1.15, 0.26);
  const modemOpticLed = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 1.9,
    roughness: 0.15,
  });
  const modemLedBar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.56, 0.04), modemOpticLed);
  modemLedBar.position.set(0, 1.16, 0.365);
  // Yellow armored GPON fiber patch coil beside ONT
  const fiberCoil = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.024, 8, 24),
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.65,
      roughness: 0.35,
    })
  );
  fiberCoil.position.set(0.42, 0.96, 0);
  fiberCoil.rotation.y = Math.PI / 2;
  modemGroup.add(modemStand, modemTopPlate, modemChassis, modemSideAccent, modemLedBar, fiberCoil);
  edgePlinthGroup.add(modemGroup);

  nodeGroundPositions['end-user-device'] = new THREE.Vector3(-24.2, 0.04, 1.3);
  nodeGroundPositions['access-point'] = new THREE.Vector3(-21.6, 0.04, -0.15);
  nodeGroundPositions['network-switch'] = new THREE.Vector3(-19.9, 0.04, 2.2);
  nodeGroundPositions['wifi-router'] = new THREE.Vector3(-16.5, 0.04, 2.3);
  nodeGroundPositions['modem-ont'] = new THREE.Vector3(-13.8, 0.04, 2.4);

  createHitProxy('end-user-device', 3.4, 3.2, 3.4, -24.2, 1.7, 1.3, hitMeshes, scene);
  createHitProxy('access-point', 1.8, 1.6, 1.8, -21.6, 2.8, -0.15, hitMeshes, scene);
  createHitProxy('network-switch', 2.0, 2.4, 2.0, -19.9, 1.4, 2.2, hitMeshes, scene);
  createHitProxy('wifi-router', 2.1, 2.8, 2.0, -16.5, 1.5, 2.3, hitMeshes, scene);
  createHitProxy('modem-ont', 2.0, 2.7, 2.0, -13.8, 1.5, 2.4, hitMeshes, scene);

  // =========================================================================
  // 2. ACCESS NETWORK: 5G MACRO TOWER (x = -12.6, z = -3.8) + ISP HQ (x = -10.6, z = 2.6)
  // =========================================================================
  const towerGroup = new THREE.Group();
  towerGroup.position.set(-12.6, 0, -3.8);
  scene.add(towerGroup);
  addContactShadow(towerGroup, textures.contactShadowMap, 3.1, 3.1);

  // Concrete pad + perimeter curb + BTS equipment shelter with AC condenser
  const towerPad = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.5, 0.3, 8), concretePlinthMat);
  towerPad.position.y = 0.15;
  towerPad.receiveShadow = true;
  towerGroup.add(towerPad);

  const shelter = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.22, 1.3), darkSlateMat);
  shelter.position.set(1.25, 0.91, 0.55);
  shelter.castShadow = true;
  towerGroup.add(shelter);

  const shelterRoof = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.1, 1.42), brushedSteelMat);
  shelterRoof.position.set(1.25, 1.56, 0.55);
  const shelterAc = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.58, 0.52), brightAluminumMat);
  shelterAc.position.set(2.15, 0.72, 0.55);
  const shelterLed = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.05), cyanAccentMat);
  shelterLed.position.set(1.25, 1.24, 1.21);
  towerGroup.add(shelterRoof, shelterAc, shelterLed);

  // 4-leg tapered galvanized steel lattice mast
  const legGeom = new THREE.CylinderGeometry(0.055, 0.1, 8.2, 8);
  const legCorners: [number, number][] = [
    [-0.58, -0.58],
    [0.58, -0.58],
    [0.58, 0.58],
    [-0.58, 0.58],
  ];
  legCorners.forEach(([cx, cz]) => {
    const leg = new THREE.Mesh(legGeom, brightAluminumMat);
    leg.position.set(cx * 0.65, 4.35, cz * 0.65);
    leg.rotation.z = cx > 0 ? 0.068 : -0.068;
    leg.rotation.x = cz > 0 ? -0.068 : 0.068;
    leg.castShadow = true;
    towerGroup.add(leg);
  });

  // InstancedMesh for 40 crisp diagonal X-braces across 5 lattice tiers (1 draw call!)
  const braceGeo = new THREE.CylinderGeometry(0.022, 0.022, 1.0, 6);
  const braceCount = 5 * 4 * 2;
  const braceInst = new THREE.InstancedMesh(braceGeo, brushedSteelMat, braceCount);
  const braceDummy = new THREE.Object3D();
  const bStart = new THREE.Vector3();
  const bEnd = new THREE.Vector3();
  const bMid = new THREE.Vector3();
  const bDir = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);
  let bIdx = 0;

  for (let tier = 0; tier < 5; tier++) {
    const y0 = 0.65 + tier * 1.42;
    const y1 = y0 + 1.42;
    const r0 = 0.64 - tier * 0.082;
    const r1 = 0.64 - (tier + 1) * 0.082;
    const corners0 = [
      [-r0, -r0],
      [r0, -r0],
      [r0, r0],
      [-r0, r0],
    ];
    const corners1 = [
      [-r1, -r1],
      [r1, -r1],
      [r1, r1],
      [-r1, r1],
    ];
    for (let face = 0; face < 4; face++) {
      const next = (face + 1) % 4;
      for (let diag = 0; diag < 2; diag++) {
        if (diag === 0) {
          bStart.set(corners0[face][0], y0, corners0[face][1]);
          bEnd.set(corners1[next][0], y1, corners1[next][1]);
        } else {
          bStart.set(corners0[next][0], y0, corners0[next][1]);
          bEnd.set(corners1[face][0], y1, corners1[face][1]);
        }
        bMid.addVectors(bStart, bEnd).multiplyScalar(0.5);
        bDir.subVectors(bEnd, bStart);
        const len = bDir.length();
        braceDummy.position.copy(bMid);
        braceDummy.quaternion.setFromUnitVectors(yAxis, bDir.normalize());
        braceDummy.scale.set(1, len, 1);
        braceDummy.updateMatrix();
        braceInst.setMatrixAt(bIdx++, braceDummy.matrix);
      }
    }
  }
  braceInst.instanceMatrix.needsUpdate = true;
  towerGroup.add(braceInst);

  // Horizontal truss collars + upper maintenance platform & safety rail
  for (let tier = 0; tier < 5; tier++) {
    const y = 1.35 + tier * 1.42;
    const r = 0.85 - tier * 0.11;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(r, 0.036, 6, 4), brightAluminumMat);
    collar.rotation.x = Math.PI / 2;
    collar.rotation.z = Math.PI / 4;
    collar.position.y = y;
    towerGroup.add(collar);
  }

  const antennaPlatform = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 0.82, 0.14, 6),
    brushedSteelMat
  );
  antennaPlatform.position.y = 6.9;
  const safetyRail = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.03, 6, 6), brightAluminumMat);
  safetyRail.rotation.x = Math.PI / 2;
  safetyRail.position.y = 7.32;
  towerGroup.add(antennaPlatform, safetyRail);

  // 3 Massive-MIMO 5G Sector Antenna Radome Panels with rear mounting struts
  const panelGeo = new THREE.BoxGeometry(0.36, 1.42, 0.18);
  const panelMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.38,
    metalness: 0.18,
  });
  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI * 2) / 3;
    const panel = new THREE.Mesh(panelGeo, panelMat);
    panel.position.set(Math.cos(angle) * 0.78, 7.62, Math.sin(angle) * 0.78);
    panel.rotation.y = -angle + Math.PI / 2;
    panel.castShadow = true;
    towerGroup.add(panel);

    const mount = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.45), brushedSteelMat);
    mount.position.set(Math.cos(angle) * 0.52, 7.62, Math.sin(angle) * 0.52);
    mount.rotation.y = -angle + Math.PI / 2;
    towerGroup.add(mount);
  }

  // Microwave backhaul drum dish with feed radome cover
  const dishDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.44, 0.24, 18),
    panelMat
  );
  dishDrum.rotation.x = Math.PI / 2;
  dishDrum.rotation.z = -0.35;
  dishDrum.position.set(0.42, 6.15, 0.56);
  towerGroup.add(dishDrum);

  // Pinnacle lightning rod spire + Blinking Red Aviation Beacon
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.055, 1.25, 8), brightAluminumMat);
  spire.position.y = 8.72;
  towerGroup.add(spire);

  const towerBeaconMat = new THREE.MeshStandardMaterial({
    color: 0xff2e2e,
    emissive: 0xef4444,
    emissiveIntensity: 3.0,
    roughness: 0.15,
  });
  const beaconBulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 16), towerBeaconMat);
  beaconBulb.position.y = 9.35;
  towerGroup.add(beaconBulb);

  const towerBeaconHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.glowSpriteMap,
      color: 0xff3b3b,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  towerBeaconHalo.scale.set(1.9, 1.9, 1);
  towerBeaconHalo.position.y = 9.35;
  towerGroup.add(towerBeaconHalo);

  nodeGroundPositions['tower-5g'] = new THREE.Vector3(-12.6, 0.04, -3.8);
  createHitProxy('tower-5g', 3.6, 9.7, 3.6, -12.6, 4.85, -3.8, hitMeshes, scene);

  // LOCAL ISP OPERATIONS HQ (x = -10.6, z = 2.6) — Architectural Curtain-Wall Telecom Tower
  const ispGroup = new THREE.Group();
  ispGroup.position.set(-10.6, 0, 2.6);
  scene.add(ispGroup);
  addContactShadow(ispGroup, textures.contactShadowMap, 3.8, 3.4);

  const ispBase = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.36, 4.4), concretePlinthMat);
  ispBase.position.y = 0.18;
  ispBase.receiveShadow = true;
  ispGroup.add(ispBase);

  // Main multi-story glass curtain-wall tower using procedural architectural facade & normal map
  const ispFacadeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.glassFacadeMap,
    normalMap: textures.glassFacadeNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    emissive: 0x38bdf8,
    emissiveMap: textures.glassFacadeMap,
    emissiveIntensity: 0.55,
    roughness: 0.22,
    metalness: 0.72,
    envMapIntensity: 0.9,
  });
  const ispMainTower = new THREE.Mesh(new THREE.BoxGeometry(3.5, 5.4, 2.9), ispFacadeMat);
  ispMainTower.position.set(-0.25, 3.06, 0);
  ispMainTower.castShadow = true;
  ispMainTower.receiveShadow = true;
  ispGroup.add(ispMainTower);

  // Vertical architectural corner structural fins
  const cornerFinGeo = new THREE.BoxGeometry(0.18, 5.55, 0.18);
  [
    [-2.0, -1.45],
    [1.5, -1.45],
    [-2.0, 1.45],
    [1.5, 1.45],
  ].forEach(([fx, fz]) => {
    const fin = new THREE.Mesh(cornerFinGeo, brushedSteelMat);
    fin.position.set(fx, 3.1, fz);
    ispGroup.add(fin);
  });

  // Stepped side equipment wing + glass entrance canopy
  const ispWing = new THREE.Mesh(new THREE.BoxGeometry(1.3, 3.3, 2.3), darkSlateMat);
  ispWing.position.set(1.85, 2.0, 0.1);
  ispWing.castShadow = true;
  const ispCanopy = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.9), architecturalGlassMat);
  ispCanopy.position.set(-0.25, 1.28, 1.82);
  ispGroup.add(ispWing, ispCanopy);

  // Rooftop telecom parapet + dual HVAC chillers + backup generator + uplink dish
  const ispCrown = new THREE.Mesh(new THREE.BoxGeometry(3.74, 0.24, 3.14), brushedSteelMat);
  ispCrown.position.set(-0.25, 5.86, 0);
  const ispHvac1 = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.54, 0.88), brightAluminumMat);
  ispHvac1.position.set(-1.1, 6.24, -0.55);
  const ispHvac2 = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.46, 0.78), darkSlateMat);
  ispHvac2.position.set(-1.1, 6.2, 0.55);
  const ispDishMast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 1.45, 8), brightAluminumMat);
  ispDishMast.position.set(0.85, 6.62, 0.4);
  const ispDish = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.14, 0.22, 16), panelMat);
  ispDish.position.set(0.85, 7.05, 0.52);
  ispDish.rotation.x = Math.PI / 2.5;
  ispGroup.add(ispCrown, ispHvac1, ispHvac2, ispDishMast, ispDish);

  nodeGroundPositions['isp-local'] = new THREE.Vector3(-10.6, 0.04, 2.6);
  createHitProxy('isp-local', 5.2, 7.2, 4.6, -10.6, 3.6, 2.6, hitMeshes, scene);

  // =========================================================================
  // 3. DNS RESOLVER NODE (x = -9.5, z = -10.5) — Titanium & Golden Anycast Core
  // =========================================================================
  const dnsGroup = new THREE.Group();
  dnsGroup.position.set(-9.5, 0, -10.5);
  scene.add(dnsGroup);
  addContactShadow(dnsGroup, textures.contactShadowMap, 3.6, 3.6);

  // Two-tier machined hexagonal titanium pedestal
  const dnsPedestal1 = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 3.05, 0.36, 6), concretePlinthMat);
  dnsPedestal1.position.y = 0.18;
  dnsPedestal1.receiveShadow = true;
  dnsGroup.add(dnsPedestal1);

  const dnsPedestal2 = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.45, 0.28, 6), brushedSteelMat);
  dnsPedestal2.position.y = 0.48;
  dnsGroup.add(dnsPedestal2);

  const dnsPedestalRing = new THREE.Mesh(new THREE.TorusGeometry(2.25, 0.065, 10, 6), goldMat);
  dnsPedestalRing.rotation.x = Math.PI / 2;
  dnsPedestalRing.position.y = 0.64;
  dnsGroup.add(dnsPedestalRing);

  // 4 Structural angled resolver pylons with golden optical tips & inner waveguide struts
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + Math.PI / 4;
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.55, 0.3), darkSlateMat);
    pylon.position.set(Math.cos(ang) * 1.85, 1.58, Math.sin(ang) * 1.85);
    pylon.rotation.z = Math.cos(ang) * 0.22;
    pylon.rotation.x = -Math.sin(ang) * 0.22;
    pylon.castShadow = true;
    dnsGroup.add(pylon);

    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), goldMat);
    tip.position.set(Math.cos(ang) * 1.54, 2.86, Math.sin(ang) * 1.54);
    dnsGroup.add(tip);
  }

  // Translucent optical containment collar
  const dnsCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(1.45, 1.58, 0.65, 6, 1, true),
    architecturalGlassMat
  );
  dnsCollar.position.y = 0.96;
  dnsGroup.add(dnsCollar);

  // Levitating faceted golden Anycast crystal
  const dnsCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.18, 1),
    new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xeab308,
      emissiveIntensity: 1.05,
      roughness: 0.14,
      metalness: 0.9,
      flatShading: true,
    })
  );
  dnsCrystal.position.y = 3.2;
  dnsCrystal.castShadow = true;
  dnsGroup.add(dnsCrystal);

  // Twin counter-rotating machined gimbal rings
  const dnsOuterRing = new THREE.Mesh(new THREE.TorusGeometry(1.98, 0.065, 12, 48), goldMat);
  dnsOuterRing.position.y = 3.2;
  dnsGroup.add(dnsOuterRing);

  const dnsInnerRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.52, 0.048, 12, 40),
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.35,
      roughness: 0.18,
      metalness: 0.75,
    })
  );
  dnsInnerRing.position.y = 3.2;
  dnsGroup.add(dnsInnerRing);

  const dnsLight = new THREE.PointLight(0xfacc15, 14, 15, 2);
  dnsLight.position.set(0, 3.6, 0);
  dnsGroup.add(dnsLight);

  nodeGroundPositions['dns-resolver'] = new THREE.Vector3(-9.5, 0.04, -10.5);
  createHitProxy('dns-resolver', 4.8, 5.8, 4.8, -9.5, 2.9, -10.5, hitMeshes, scene);

  // =========================================================================
  // 4. CORE BACKBONE & IXP (x = -2.0, z = 0) + OCEAN TRENCH + SUBSEA + LEO SAT
  // =========================================================================
  const ixpGroup = new THREE.Group();
  ixpGroup.position.set(-2.0, 0, 0);
  scene.add(ixpGroup);
  addContactShadow(ixpGroup, textures.contactShadowMap, 4.6, 4.6);

  // Heavy multi-deck octagonal optical core router chassis
  const ixpBase = new THREE.Mesh(new THREE.CylinderGeometry(3.45, 3.85, 0.5, 12), concretePlinthMat);
  ixpBase.position.y = 0.25;
  ixpBase.receiveShadow = true;
  ixpGroup.add(ixpBase);

  const ixpLowerBody = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.75, 1.55, 12), darkSlateMat);
  ixpLowerBody.position.y = 1.28;
  ixpLowerBody.castShadow = true;
  ixpGroup.add(ixpLowerBody);

  // High-density optical linecard bays inlaid on the IXP core faces
  const linecardMat = new THREE.MeshStandardMaterial({
    map: textures.serverRackFrontMap,
    emissive: 0x22d3ee,
    emissiveMap: textures.serverRackFrontMap,
    emissiveIntensity: 0.35,
    roughness: 0.35,
    metalness: 0.6,
  });
  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI) / 3 + Math.PI / 6;
    const bay = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.12, 0.14), linecardMat);
    bay.position.set(Math.cos(ang) * 2.58, 1.28, Math.sin(ang) * 2.58);
    bay.rotation.y = -ang + Math.PI / 2;
    ixpGroup.add(bay);
  }

  const ixpMidCollar = new THREE.Mesh(new THREE.TorusGeometry(2.62, 0.13, 12, 36), cyanAccentMat);
  ixpMidCollar.rotation.x = Math.PI / 2;
  ixpMidCollar.position.y = 2.08;
  ixpGroup.add(ixpMidCollar);

  const ixpUpperCap = new THREE.Mesh(new THREE.CylinderGeometry(1.92, 2.38, 0.78, 12), brushedSteelMat);
  ixpUpperCap.position.y = 2.58;
  ixpUpperCap.castShadow = true;
  ixpGroup.add(ixpUpperCap);

  // 6 Radial optical switching radiator fins
  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI) / 3;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.5, 1.18), brushedSteelMat);
    fin.position.set(Math.cos(ang) * 2.5, 1.6, Math.sin(ang) * 2.5);
    fin.rotation.y = -ang + Math.PI / 2;
    fin.castShadow = true;
    ixpGroup.add(fin);
  }

  // Spinning optical cross-connect rotor on top
  const ixpRotor = new THREE.Group();
  ixpRotor.position.y = 3.92;
  const ixpRing1 = new THREE.Mesh(new THREE.TorusGeometry(1.58, 0.068, 10, 44), cyanAccentMat);
  ixpRing1.rotation.x = Math.PI / 2;
  const ixpRing2 = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.052, 10, 36), cyanAccentMat);
  ixpRing2.rotation.x = Math.PI / 3;
  ixpRotor.add(ixpRing1, ixpRing2);
  ixpGroup.add(ixpRotor);

  const ixpCoreCylinder = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.62, 2.4, 18),
    new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x0891b2,
      emissiveIntensity: 1.4,
      roughness: 0.16,
      metalness: 0.4,
      envMapIntensity: 0.5,
    })
  );
  ixpCoreCylinder.position.y = 3.7;
  ixpGroup.add(ixpCoreCylinder);

  const ixpLight = new THREE.PointLight(0x22d3ee, 18, 18, 2);
  ixpLight.position.set(0, 4.5, 0);
  ixpGroup.add(ixpLight);

  nodeGroundPositions['ixp-backbone'] = new THREE.Vector3(-2.0, 0.04, 0);
  createHitProxy('ixp-backbone', 6.4, 6.0, 6.4, -2.0, 3.0, 0, hitMeshes, scene);

  // REALISTIC OCEAN CROSS-SECTION BASIN (x = 1.4 to 13.8, z = -11 to +11)
  const oceanGroup = new THREE.Group();
  oceanGroup.position.set(7.6, 0, 0);
  scene.add(oceanGroup);

  // Deep abyssal seabed + stepped continental shelf bathymetry slabs
  const seabedMat = new THREE.MeshStandardMaterial({
    color: 0x021122,
    roughness: 0.92,
    metalness: 0.06,
    envMapIntensity: 0.15,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const seabed = new THREE.Mesh(new THREE.PlaneGeometry(12.6, 22), seabedMat);
  seabed.rotation.x = -Math.PI / 2;
  seabed.position.y = 0.035;
  oceanGroup.add(seabed);

  const shelfMat = new THREE.MeshStandardMaterial({
    color: 0x072540,
    roughness: 0.88,
    metalness: 0.08,
  });
  const westShelf = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.16, 21.8), shelfMat);
  westShelf.position.set(-5.45, 0.08, 0);
  const eastShelf = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.16, 21.8), shelfMat);
  eastShelf.position.set(5.45, 0.08, 0);
  const midRidge = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 18.5), shelfMat);
  midRidge.position.set(0.2, 0.06, 0);
  oceanGroup.add(westShelf, eastShelf, midRidge);

  // Normal-mapped translucent caustic water hovering above the glowing subsea cables
  const oceanMaterial = new THREE.MeshStandardMaterial({
    color: 0x044b78,
    emissive: 0x022640,
    emissiveIntensity: 0.34,
    map: textures.oceanSurfaceMap,
    normalMap: textures.oceanNormalMap,
    normalScale: new THREE.Vector2(0.38, 0.38),
    roughness: 0.24,
    metalness: 0.18,
    envMapIntensity: 0.35,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const oceanSurface = new THREE.Mesh(new THREE.PlaneGeometry(12.6, 22), oceanMaterial);
  oceanSurface.rotation.x = -Math.PI / 2;
  oceanSurface.position.y = 0.72;
  oceanSurface.renderOrder = 2;
  oceanGroup.add(oceanSurface);

  // Armored seawall & coastal rail bordering the ocean channel
  const coastRailGeo = new THREE.BoxGeometry(0.26, 0.28, 22);
  const coastRailMat = new THREE.MeshStandardMaterial({
    color: 0x0e7490,
    emissive: 0x0891b2,
    emissiveIntensity: 0.65,
    roughness: 0.32,
    metalness: 0.55,
  });
  const westRail = new THREE.Mesh(coastRailGeo, coastRailMat);
  westRail.position.set(-6.35, 0.14, 0);
  const eastRail = new THREE.Mesh(coastRailGeo, coastRailMat);
  eastRail.position.set(6.35, 0.14, 0);
  oceanGroup.add(westRail, eastRail);

  // Detailed Coastal Cable Landing Stations (4 armored huts with roof vents & shore conduit pipes)
  const hutBodyGeo = new THREE.BoxGeometry(1.05, 0.78, 1.05);
  const hutRoofGeo = new THREE.BoxGeometry(1.18, 0.1, 1.18);
  const hutVentGeo = new THREE.BoxGeometry(0.36, 0.18, 0.36);
  const landingCoords: [number, number][] = [
    [1.4, 1.4],
    [13.8, 1.4],
    [1.4, -2.5],
    [13.8, -2.5],
  ];
  landingCoords.forEach(([lx, lz]) => {
    const hutGroup = new THREE.Group();
    hutGroup.position.set(lx, 0, lz);
    const body = new THREE.Mesh(hutBodyGeo, darkSlateMat);
    body.position.y = 0.39;
    body.castShadow = true;
    const roof = new THREE.Mesh(hutRoofGeo, brushedSteelMat);
    roof.position.y = 0.82;
    const vent = new THREE.Mesh(hutVentGeo, brightAluminumMat);
    vent.position.set(0.18, 0.96, -0.15);
    const statusBar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.05, 0.05), cyanAccentMat);
    statusBar.position.set(0, 0.62, 0.54);
    hutGroup.add(body, roof, vent, statusBar);
    scene.add(hutGroup);
  });

  // SUBSEA FIBER CABLES (Primary & Backup) built from CatmullRomCurve3 + TubeGeometry
  const primaryCurve = curves['ixp-to-dc-primary'];
  const backupCurve = curves['ixp-to-dc-backup'];

  const primaryCableCoreMat = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.85,
    roughness: 0.18,
    metalness: 0.25,
    envMapIntensity: 0.35,
  });
  const primaryCableSheathMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.6,
    transparent: true,
    opacity: 0.34,
    roughness: 0.12,
    depthWrite: false,
  });

  const primaryCoreMesh = new THREE.Mesh(
    new THREE.TubeGeometry(primaryCurve, 64, 0.125, 10, false),
    primaryCableCoreMat
  );
  const primarySheathMesh = new THREE.Mesh(
    new THREE.TubeGeometry(primaryCurve, 64, 0.25, 10, false),
    primaryCableSheathMat
  );
  scene.add(primaryCoreMesh, primarySheathMesh);

  // Detailed pressurized cylindrical optical repeaters with yellow visibility bands
  const repeaterGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.85, 12);
  const repeaterBandGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.14, 12);
  const placeRepeater = (curve: THREE.CatmullRomCurve3, t: number) => {
    const pt = curve.getPoint(t);
    const tangent = curve.getTangent(t);
    const repGroup = new THREE.Group();
    repGroup.position.copy(pt);
    repGroup.quaternion.setFromUnitVectors(yAxis, tangent);
    const body = new THREE.Mesh(repeaterGeo, brushedSteelMat);
    const band = new THREE.Mesh(repeaterBandGeo, goldMat);
    repGroup.add(body, band);
    scene.add(repGroup);
  };
  [0.32, 0.5, 0.68].forEach((t) => placeRepeater(primaryCurve, t));

  // Severed cable warning marker (hidden until Failover scenario)
  const primaryCableAlertMarker = new THREE.Group();
  const midPrimary = primaryCurve.getPoint(0.5);
  primaryCableAlertMarker.position.set(midPrimary.x, midPrimary.y + 0.45, midPrimary.z);
  const breakRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.82, 0.08, 10, 24),
    new THREE.MeshStandardMaterial({
      color: 0xff3b3b,
      emissive: 0xef4444,
      emissiveIntensity: 2.8,
    })
  );
  breakRing.rotation.x = Math.PI / 2;
  const breakSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.glowSpriteMap,
      color: 0xff2222,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  breakSprite.scale.set(2.8, 2.8, 1);
  primaryCableAlertMarker.add(breakRing, breakSprite);
  primaryCableAlertMarker.visible = false;
  scene.add(primaryCableAlertMarker);

  // Backup Subsea Fiber Cable
  const backupCableCoreMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 0.85,
    roughness: 0.25,
    metalness: 0.3,
  });
  const backupCoreMesh = new THREE.Mesh(
    new THREE.TubeGeometry(backupCurve, 64, 0.095, 10, false),
    backupCableCoreMat
  );
  const backupSheathMesh = new THREE.Mesh(
    new THREE.TubeGeometry(backupCurve, 64, 0.19, 10, false),
    new THREE.MeshStandardMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.22,
      roughness: 0.15,
      depthWrite: false,
    })
  );
  scene.add(backupCoreMesh, backupSheathMesh);
  [0.35, 0.65].forEach((t) => placeRepeater(backupCurve, t));

  nodeGroundPositions['subsea-primary'] = new THREE.Vector3(7.6, 0.08, 2.7);
  nodeGroundPositions['subsea-backup'] = new THREE.Vector3(7.6, 0.08, -4.3);
  createHitProxy('subsea-primary', 11.5, 2.4, 2.8, 7.6, 0.4, 2.5, hitMeshes, scene);
  createHitProxy('subsea-backup', 11.5, 2.4, 2.8, 7.6, 0.4, -4.1, hitMeshes, scene);

  // HIGH-LOD LEO SATELLITE (orbiting overhead around x = 7.5, y = 10.8, z = -1.8)
  const leoBasePos = new THREE.Vector3(7.5, 10.8, -1.8);
  const leoGroup = new THREE.Group();
  leoGroup.position.copy(leoBasePos);
  scene.add(leoGroup);

  // Crinkled Kapton gold MLI thermal foil bus with normal map
  const satBus = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.68, 1.48, 8),
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.24,
      metalness: 0.92,
      normalMap: textures.goldFoilNormal,
      normalScale: new THREE.Vector2(1.4, 1.4),
      envMapIntensity: 1.0,
    })
  );
  satBus.rotation.z = Math.PI / 2;
  leoGroup.add(satBus);

  // White thermal end-caps + dual OISL optical laser communication turrets
  const satCapA = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.66, 0.24, 8), brightAluminumMat);
  satCapA.position.x = 0.86;
  satCapA.rotation.z = Math.PI / 2;
  const satCapB = satCapA.clone();
  satCapB.position.x = -0.86;
  satCapB.rotation.z = -Math.PI / 2;
  const laserTurret1 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.28, 12), brushedSteelMat);
  laserTurret1.position.set(1.06, 0, 0);
  laserTurret1.rotation.z = Math.PI / 2;
  const laserLens = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), cyanAccentMat);
  laserLens.position.set(1.2, 0, 0);
  leoGroup.add(satCapA, satCapB, laserTurret1, laserLens);

  // 4 Articulated Photovoltaic Solar Array Panels with hinge yokes
  const solarMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.solarCellMap,
    roughness: 0.2,
    metalness: 0.68,
    emissive: 0x0c4a6e,
    emissiveIntensity: 0.35,
  });
  const wingGeo = new THREE.BoxGeometry(0.95, 0.055, 1.48);
  [-1.55, -3.12, 1.55, 3.12].forEach((wz) => {
    const wing = new THREE.Mesh(wingGeo, solarMat);
    wing.position.set(0, 0, wz);
    leoGroup.add(wing);
  });
  const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 6.2, 8), brightAluminumMat);
  strut.rotation.x = Math.PI / 2;
  leoGroup.add(strut);

  // Earth-facing parabolic Ka-Band dish with central feed horn
  const satDish = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.14, 0.28, 18),
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.3, metalness: 0.45 })
  );
  satDish.position.set(0, -0.78, 0);
  const satFeedStem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.34, 8), brushedSteelMat);
  satFeedStem.position.set(0, -0.96, 0);
  const satBeacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 12, 12),
    new THREE.MeshStandardMaterial({
      color: 0xfb923c,
      emissive: 0xf97316,
      emissiveIntensity: 2.2,
    })
  );
  satBeacon.position.set(0, -1.12, 0);
  leoGroup.add(satDish, satFeedStem, satBeacon);

  // Dynamic LEO Uplink & Downlink translucent beams
  const leoBeamMat = new THREE.MeshBasicMaterial({
    color: 0xfb923c,
    transparent: true,
    opacity: 0.12,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const leoUplinkBeam = new THREE.Mesh(
    new THREE.TubeGeometry(curves['ixp-to-leo'], 32, 0.06, 8, false),
    leoBeamMat
  );
  const leoDownlinkBeam = new THREE.Mesh(
    new THREE.TubeGeometry(curves['leo-to-dc'], 32, 0.06, 8, false),
    leoBeamMat.clone()
  );
  scene.add(leoUplinkBeam, leoDownlinkBeam);

  nodeGroundPositions['leo-satellite'] = new THREE.Vector3(7.5, 0.08, -1.8);
  createHitProxy('leo-satellite', 3.4, 2.4, 7.2, 0, 0, 0, hitMeshes, leoGroup);

  // =========================================================================
  // 5. HYPERSCALE DATA CENTER & CLOUD CAMPUS (x = +19.5, z = 0)
  // =========================================================================
  const dcGroup = new THREE.Group();
  dcGroup.position.set(19.5, 0, 0);
  scene.add(dcGroup);
  addContactShadow(dcGroup, textures.contactShadowMap, 7.2, 6.8);

  // Elevated Concrete Data Center Campus Plinth + Blue Edge Strip
  const dcPlinth = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.45, 10.2), concretePlinthMat);
  dcPlinth.position.y = 0.225;
  dcPlinth.receiveShadow = true;
  dcPlinth.castShadow = true;
  dcGroup.add(dcPlinth);

  const dcTrimMat = new THREE.MeshStandardMaterial({
    color: 0x3b82f6,
    emissive: 0x2563eb,
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });
  const dcTrim = new THREE.Mesh(new THREE.BoxGeometry(10.52, 0.06, 10.32), dcTrimMat);
  dcTrim.position.y = 0.46;
  dcGroup.add(dcTrim);

  // InstancedMesh for 16 Perimeter Security Bollards around Data Center plinth (1 draw call)
  const bollardGeo = new THREE.CylinderGeometry(0.08, 0.09, 0.56, 8);
  const bollardCoords: [number, number][] = [];
  for (let i = -4.6; i <= 4.6; i += 2.3) {
    bollardCoords.push([i, -4.85], [i, 4.85]);
  }
  for (let j = -2.4; j <= 2.4; j += 2.4) {
    bollardCoords.push([-4.95, j], [4.95, j]);
  }
  const bollardInst = new THREE.InstancedMesh(bollardGeo, brightAluminumMat, bollardCoords.length);
  const bollardDummy = new THREE.Object3D();
  bollardCoords.forEach(([bx, bz], idx) => {
    bollardDummy.position.set(bx, 0.72, bz);
    bollardDummy.updateMatrix();
    bollardInst.setMatrixAt(idx, bollardDummy.matrix);
  });
  bollardInst.instanceMatrix.needsUpdate = true;
  dcGroup.add(bollardInst);

  // 4 Exterior Adiabatic Cooling Chiller Towers with spinning exhaust fans on the +X utility deck
  const chillerHousingGeo = new THREE.BoxGeometry(1.15, 2.2, 1.55);
  const chillerShroudGeo = new THREE.CylinderGeometry(0.46, 0.5, 0.28, 16, 1, true);
  const bladeGeo = new THREE.BoxGeometry(0.76, 0.03, 0.14);
  const chillerZs = [-3.2, -1.1, 1.1, 3.2];
  chillerZs.forEach((cz) => {
    const chGroup = new THREE.Group();
    chGroup.position.set(4.15, 0.45, cz);
    const body = new THREE.Mesh(chillerHousingGeo, brushedSteelMat);
    body.position.y = 1.1;
    body.castShadow = true;
    const shroud = new THREE.Mesh(chillerShroudGeo, darkSlateMat);
    shroud.position.y = 2.34;
    const fanGroup = new THREE.Group();
    fanGroup.position.y = 2.32;
    const blade1 = new THREE.Mesh(bladeGeo, brightAluminumMat);
    const blade2 = new THREE.Mesh(bladeGeo, brightAluminumMat);
    blade2.rotation.y = Math.PI / 2;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 10), cyanAccentMat);
    fanGroup.add(blade1, blade2, hub);
    dcCoolingFans.push(fanGroup);
    chGroup.add(body, shroud, fanGroup);
    dcGroup.add(chGroup);
  });

  // Overhead steel cable gantry & busway power trays connecting server aisles
  const gantryPostGeo = new THREE.BoxGeometry(0.24, 5.25, 0.24);
  const postCoords: [number, number][] = [
    [-4.35, -4.2],
    [3.15, -4.2],
    [-4.35, 4.2],
    [3.15, 4.2],
  ];
  postCoords.forEach(([px, pz]) => {
    const post = new THREE.Mesh(gantryPostGeo, brushedSteelMat);
    post.position.set(px, 3.08, pz);
    post.castShadow = true;
    dcGroup.add(post);
  });
  const roofFrameX1 = new THREE.Mesh(new THREE.BoxGeometry(7.75, 0.2, 0.24), brushedSteelMat);
  roofFrameX1.position.set(-0.6, 5.68, -4.2);
  const roofFrameX2 = roofFrameX1.clone();
  roofFrameX2.position.z = 4.2;
  const roofFrameZ1 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 8.6), brushedSteelMat);
  roofFrameZ1.position.set(-4.35, 5.68, 0);
  const roofFrameZ2 = roofFrameZ1.clone();
  roofFrameZ2.position.x = 3.15;
  // Overhead fiber cable raceways above the two server rows
  const raceway1 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 8.2), cyanAccentMat);
  raceway1.position.set(-2.35, 5.28, 0);
  const raceway2 = raceway1.clone();
  raceway2.position.x = 1.25;
  dcGroup.add(roofFrameX1, roofFrameX2, roofFrameZ1, roofFrameZ2, raceway1, raceway2);

  // Cold-aisle translucent glass containment arch spanning between the two server columns
  const coldAisleRoof = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.08, 7.6),
    architecturalGlassMat
  );
  coldAisleRoof.position.set(-0.55, 4.92, 0);
  dcGroup.add(coldAisleRoof);

  // 6 High-LOD 42U Perforated Server Cabinets using procedural serverRackFrontMap
  const rackSideMat = new THREE.MeshStandardMaterial({
    color: 0x0a0f1c,
    roughness: 0.42,
    metalness: 0.68,
    normalMap: textures.brushedMetalNormal,
    normalScale: new THREE.Vector2(0.5, 0.5),
  });
  const rackDoorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.serverRackFrontMap,
    emissive: 0x22d3ee,
    emissiveMap: textures.serverRackFrontMap,
    emissiveIntensity: 0.38,
    roughness: 0.34,
    metalness: 0.58,
  });
  // BoxGeometry face order: +X, -X, +Y, -Y, +Z, -Z
  const rackMaterials = [
    rackDoorMat,
    rackDoorMat,
    rackSideMat,
    rackSideMat,
    rackDoorMat,
    rackSideMat,
  ];
  const rackGeo = new THREE.BoxGeometry(1.65, 4.35, 1.9);
  const rackTopGeo = new THREE.BoxGeometry(1.76, 0.14, 2.0);
  const rackCoords: [number, number][] = [
    [-2.35, -2.65],
    [-2.35, 0],
    [-2.35, 2.65],
    [1.25, -2.65],
    [1.25, 0],
    [1.25, 2.65],
  ];

  rackCoords.forEach(([rx, rz]) => {
    const rack = new THREE.Mesh(rackGeo, rackMaterials);
    rack.position.set(rx, 2.62, rz);
    rack.castShadow = true;
    rack.receiveShadow = true;
    dcGroup.add(rack);

    const cap = new THREE.Mesh(rackTopGeo, brushedSteelMat);
    cap.position.set(rx, 4.86, rz);
    dcGroup.add(cap);
  });

  // InstancedMesh for 288 crisp blinking green/cyan/amber LEDs across all 6 server racks!
  const ledsPerRack = 48; // 12 server blades x 4 LEDs on -X and +Z faces
  const dcLedCount = rackCoords.length * ledsPerRack;
  const ledGeo = new THREE.BoxGeometry(0.055, 0.085, 0.19);
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const dcLedMesh = new THREE.InstancedMesh(ledGeo, ledMat, dcLedCount);
  dcLedMesh.frustumCulled = false;

  const dcLedPhases = new Float32Array(dcLedCount);
  const dummy = new THREE.Object3D();
  const baseColor = new THREE.Color();
  let ledIdx = 0;

  rackCoords.forEach(([rx, rz], rIndex) => {
    for (let row = 0; row < 12; row++) {
      for (let col = 0; col < 4; col++) {
        const y = 0.85 + row * 0.32;
        if (col < 3) {
          const zOff = (col - 1) * 0.48;
          dummy.position.set(rx - 0.85, y, rz + zOff);
          dummy.rotation.set(0, 0, 0);
        } else {
          // Front aisle indicator LED on +Z face
          dummy.position.set(rx, y, rz + 0.97);
          dummy.rotation.set(0, Math.PI / 2, 0);
        }
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        dcLedMesh.setMatrixAt(ledIdx, dummy.matrix);

        dcLedPhases[ledIdx] = (rIndex * 1.7 + row * 0.65 + col * 2.13) % (Math.PI * 2);
        const mod = (row + col + rIndex) % 3;
        baseColor.setHex(mod === 0 ? 0x22c55e : mod === 1 ? 0x38bdf8 : 0xf59e0b);
        dcLedMesh.setColorAt(ledIdx, baseColor);
        ledIdx++;
      }
    }
  });
  dcLedMesh.instanceMatrix.needsUpdate = true;
  if (dcLedMesh.instanceColor) dcLedMesh.instanceColor.needsUpdate = true;
  dcGroup.add(dcLedMesh);

  // Floating subtle Cloud Compute Halo above Data Center
  const dcHaloRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.95, 0.055, 10, 48),
    new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      emissive: 0x2563eb,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    })
  );
  dcHaloRing.rotation.x = Math.PI / 2;
  dcHaloRing.position.set(-0.5, 6.4, 0);
  dcGroup.add(dcHaloRing);

  const dcLight = new THREE.PointLight(0x3b82f6, 18, 22, 2);
  dcLight.position.set(-0.5, 5.6, 0);
  dcGroup.add(dcLight);

  nodeGroundPositions['data-center'] = new THREE.Vector3(19.5, 0.04, 0);
  createHitProxy('data-center', 10.4, 6.8, 10.2, 19.5, 3.4, 0, hitMeshes, scene);

  // =========================================================================
  // 6. TERRESTRIAL & ACCESS NETWORK CONDUIT TUBES
  // =========================================================================
  const makeStaticConduit = (
    curveKey: string,
    colorHex: number,
    radius = 0.055,
    opacity = 0.55
  ) => {
    const curve = curves[curveKey];
    if (!curve) return;
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 32, radius, 8, false),
      new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 0.75,
        transparent: true,
        opacity,
        roughness: 0.25,
      })
    );
    scene.add(tube);
  };

  makeStaticConduit('device-to-ap', 0x38bdf8, 0.032, 0.42);
  makeStaticConduit('ap-to-switch', 0x22d3ee, 0.048, 0.65);
  makeStaticConduit('switch-to-router', 0x60a5fa, 0.055, 0.72);
  makeStaticConduit('router-to-modem', 0x2dd4bf, 0.055, 0.75);
  makeStaticConduit('modem-to-isp', 0x34d399, 0.062, 0.78);
  makeStaticConduit('device-to-5g', 0xf87171, 0.035, 0.35);
  makeStaticConduit('5g-to-isp', 0x38bdf8, 0.055, 0.6);
  makeStaticConduit('isp-to-dns', 0xfacc15, 0.06, 0.72);
  makeStaticConduit('isp-to-ixp', 0x22d3ee, 0.075, 0.75);

  // =========================================================================
  // 7. AMBIENT DATA DUST / STARFIELD (AdditiveBlending Points)
  // =========================================================================
  const starCount = 260;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const s1 = Math.sin(i * 12.9898) * 43758.5453;
    const s2 = Math.sin(i * 78.233) * 43758.5453;
    const s3 = Math.sin(i * 45.164) * 43758.5453;
    const r1 = s1 - Math.floor(s1);
    const r2 = s2 - Math.floor(s2);
    const r3 = s3 - Math.floor(s3);
    starPositions[i * 3] = (r1 - 0.5) * 95;
    starPositions[i * 3 + 1] = 2 + r2 * 26;
    starPositions[i * 3 + 2] = (r3 - 0.5) * 65;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0x38bdf8,
    size: 0.24,
    map: textures.glowSpriteMap,
    transparent: true,
    opacity: 0.38,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const starField = new THREE.Points(starGeo, starMat);
  scene.add(starField);

  // =========================================================================
  // 8. INTERACTIVE SELECTION RING (moves under selected node)
  // =========================================================================
  const selectionRing = new THREE.Mesh(
    new THREE.RingGeometry(2.6, 2.9, 48),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.position.y = 0.06;
  selectionRing.visible = false;
  scene.add(selectionRing);

  return {
    wifiRings,
    towerBeaconMat,
    towerBeaconHalo,
    dnsCrystal,
    dnsOuterRing,
    dnsInnerRing,
    ixpRotor,
    ixpCoreCylinder,
    oceanMaterial,
    primaryCableCoreMat,
    primaryCableSheathMat,
    primaryCableAlertMarker,
    backupCableCoreMat,
    leoGroup,
    leoBasePos,
    leoUplinkBeam,
    leoDownlinkBeam,
    dcLedMesh,
    dcLedCount,
    dcLedPhases,
    dcHaloRing,
    dcCoolingFans,
    switchPortLeds,
    modemOpticLed,
    apHaloMat,
    selectionRing,
    hitMeshes,
    nodeGroundPositions,
  };
}
