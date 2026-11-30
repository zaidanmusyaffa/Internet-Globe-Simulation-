import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  applyClampedPan,
  computeScreenSpacePanDelta,
  hasActiveMoveInput,
  type CameraNavMode,
  type MoveInputState,
  type PanBounds,
} from '../sim/cameraNavigation';

// Pre-allocated scratch vectors for zero per-frame allocations
const _basisRight = new THREE.Vector3();
const _basisUp = new THREE.Vector3();
const _basisZ = new THREE.Vector3();

/**
 * Configures OrbitControls mouse & touch bindings for either:
 * - 'orbit': Left drag / 1-finger rotates, Right drag / 2-finger pans & zooms
 * - 'move':  Left drag / 1-finger pans up/down/left/right in screen space, Right drag rotates
 */
export function applyControlsNavMode(
  controls: OrbitControls,
  mode: CameraNavMode,
  domElement?: HTMLCanvasElement
): void {
  controls.enablePan = true;
  controls.screenSpacePanning = true;
  controls.panSpeed = mode === 'move' ? 1.15 : 0.85;

  if (mode === 'move') {
    controls.mouseButtons = {
      LEFT: THREE.MOUSE.PAN,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.ROTATE,
    };
    controls.touches = {
      ONE: THREE.TOUCH.PAN,
      TWO: THREE.TOUCH.DOLLY_ROTATE,
    };
    if (domElement) {
      domElement.style.cursor = 'move';
      domElement.setAttribute('data-nav-mode', 'move');
    }
  } else {
    controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN,
    };
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    if (domElement) {
      domElement.style.cursor = 'grab';
      domElement.setAttribute('data-nav-mode', 'orbit');
    }
  }
}

/**
 * Applies smooth screen-space directional movement (from D-Pad or WASD/Arrow keys)
 * inside a Three.js tick loop. Returns true if movement occurred this frame.
 */
export function stepCameraMovePan(
  camera: THREE.PerspectiveCamera,
  controls: OrbitControls,
  input: MoveInputState,
  bounds: PanBounds,
  rawDt: number,
  speedMultiplier = 0.68
): boolean {
  if (!hasActiveMoveInput(input)) {
    return false;
  }

  camera.updateMatrixWorld();
  camera.matrixWorld.extractBasis(_basisRight, _basisUp, _basisZ);

  const dist = camera.position.distanceTo(controls.target);
  const delta = computeScreenSpacePanDelta(
    input,
    { right: _basisRight, up: _basisUp },
    dist,
    rawDt,
    speedMultiplier
  );

  if (delta.x === 0 && delta.y === 0 && delta.z === 0) {
    return false;
  }

  const { nextCamera, nextTarget } = applyClampedPan(
    camera.position,
    controls.target,
    delta,
    bounds
  );
  camera.position.set(nextCamera.x, nextCamera.y, nextCamera.z);
  controls.target.set(nextTarget.x, nextTarget.y, nextTarget.z);
  return true;
}

/**
 * Updates non-visual debug attribute on canvas for deterministic browser verification.
 */
export function syncCameraOffsetAttr(
  domElement: HTMLCanvasElement,
  target: THREE.Vector3
): void {
  const attrVal = `${target.x.toFixed(1)},${target.y.toFixed(1)},${target.z.toFixed(1)}`;
  if (domElement.getAttribute('data-cam-target') !== attrVal) {
    domElement.setAttribute('data-cam-target', attrVal);
  }
}
