import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { buildIBookModel, IBookRig } from '../ibook/buildIBook';
import { CameraPresetId, clampLidAngle, dampValue } from '../ibook/kinematics';
import { createContactShadowTexture } from '../ibook/textures';

export interface IBookViewportProps {
  targetLidAngle: number;
  targetHandleOpen: boolean;
  targetTrayOpen: boolean;
  showOutlineDebug: boolean;
  cameraPreset: CameraPresetId;
  cameraPresetSeq: number;
  onLidAngleChange: (angleDeg: number) => void;
  onDisplayAngleUpdate: (angleDeg: number) => void;
  onHandleProgressUpdate?: (progress: number) => void;
}

interface CameraPreset {
  position: THREE.Vector3;
  target: THREE.Vector3;
  flipForUnderside?: boolean;
  orthographic?: boolean;
  orthoHalfHeight?: number;
  minPolarAngle?: number;
}

const CAMERA_PRESETS: Record<CameraPresetId, CameraPreset> = {
  hero: {
    position: new THREE.Vector3(42, 28, 48),
    target: new THREE.Vector3(0, 9.5, -1),
  },
  front: {
    position: new THREE.Vector3(0, 23, 56),
    target: new THREE.Vector3(0, 11.5, -1),
  },
  ports: {
    position: new THREE.Vector3(-34, 5.2, -1.5),
    target: new THREE.Vector3(-15, 1.6, -1.5),
  },
  rear: {
    position: new THREE.Vector3(-26, 20, -48),
    target: new THREE.Vector3(0, 6.5, -6),
  },
  lid: {
    position: new THREE.Vector3(0, 42, 22),
    target: new THREE.Vector3(0, 2.5, 0),
  },
  underside: {
    position: new THREE.Vector3(0, 24, 46),
    target: new THREE.Vector3(0, 15.5, 0),
    flipForUnderside: true,
  },
  orthoTop: {
    position: new THREE.Vector3(0, 75, 0.45),
    target: new THREE.Vector3(0, 2.3, 0),
    orthographic: true,
    orthoHalfHeight: 19.5,
    minPolarAngle: 0.002,
  },
  orthoFront: {
    position: new THREE.Vector3(0, 7.5, 65),
    target: new THREE.Vector3(0, 6.5, 0),
    orthographic: true,
    orthoHalfHeight: 15.5,
  },
  orthoSide: {
    position: new THREE.Vector3(-65, 5.5, 0),
    target: new THREE.Vector3(0, 5.0, 0),
    orthographic: true,
    orthoHalfHeight: 14.0,
  },
};

const _raycaster = new THREE.Raycaster();
const _pointer = new THREE.Vector2();

export function IBookViewport({
  targetLidAngle,
  targetHandleOpen,
  targetTrayOpen,
  showOutlineDebug,
  cameraPreset,
  cameraPresetSeq,
  onLidAngleChange,
  onDisplayAngleUpdate,
  onHandleProgressUpdate,
}: IBookViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  // Refs to keep React state decoupled from the WebGL mount lifecycle
  const targetAngleRef = useRef(targetLidAngle);
  const targetHandleRef = useRef(targetHandleOpen ? 1 : 0);
  const targetTrayRef = useRef(targetTrayOpen ? 1 : 0);
  const showOutlineRef = useRef(showOutlineDebug);
  const onLidAngleChangeRef = useRef(onLidAngleChange);
  const onDisplayAngleUpdateRef = useRef(onDisplayAngleUpdate);
  const onHandleProgressUpdateRef = useRef(onHandleProgressUpdate);

  const triggerCameraPresetRef = useRef<((preset: CameraPresetId) => void) | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    targetAngleRef.current = clampLidAngle(targetLidAngle);
    requestRenderRef.current?.();
  }, [targetLidAngle]);

  useEffect(() => {
    targetHandleRef.current = targetHandleOpen ? 1 : 0;
    requestRenderRef.current?.();
  }, [targetHandleOpen]);

  useEffect(() => {
    targetTrayRef.current = targetTrayOpen ? 1 : 0;
    requestRenderRef.current?.();
  }, [targetTrayOpen]);

  useEffect(() => {
    showOutlineRef.current = showOutlineDebug;
    requestRenderRef.current?.();
  }, [showOutlineDebug]);

  useEffect(() => {
    onLidAngleChangeRef.current = onLidAngleChange;
  }, [onLidAngleChange]);

  useEffect(() => {
    onDisplayAngleUpdateRef.current = onDisplayAngleUpdate;
  }, [onDisplayAngleUpdate]);

  useEffect(() => {
    onHandleProgressUpdateRef.current = onHandleProgressUpdate;
  }, [onHandleProgressUpdate]);

  useEffect(() => {
    if (cameraPresetSeq > 0) {
      triggerCameraPresetRef.current?.(cameraPreset);
    }
  }, [cameraPreset, cameraPresetSeq]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Detect software WebGL (SwiftShader / llvmpipe / WARP) from GPU renderer string
    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.88;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('data-testid', 'ibook-canvas');
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
      requestRenderRef.current?.();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    const bgColor = new THREE.Color('#cfd5de');
    scene.background = bgColor;
    scene.fog = new THREE.Fog('#cfd5de', 95, 240);

    // Studio Environment Map (RoomEnvironment) on every device for physically accurate plastics & metals
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const aspect = width / height;

    const perspCamera = new THREE.PerspectiveCamera(36, aspect, 0.5, 450);
    perspCamera.position.copy(CAMERA_PRESETS.hero.position);

    let activeOrthoHalfHeight = 19.5;
    const orthoCamera = new THREE.OrthographicCamera(
      -activeOrthoHalfHeight * aspect,
      activeOrthoHalfHeight * aspect,
      activeOrthoHalfHeight,
      -activeOrthoHalfHeight,
      0.5,
      450,
    );
    orthoCamera.position.copy(CAMERA_PRESETS.orthoTop.position);

    let activeCamera: THREE.PerspectiveCamera | THREE.OrthographicCamera = perspCamera;

    const updateOrthoFrustum = (w: number, h: number) => {
      const a = w / Math.max(1, h);
      orthoCamera.left = -activeOrthoHalfHeight * a;
      orthoCamera.right = activeOrthoHalfHeight * a;
      orthoCamera.top = activeOrthoHalfHeight;
      orthoCamera.bottom = -activeOrthoHalfHeight;
      orthoCamera.updateProjectionMatrix();
    };

    const controls = new OrbitControls(activeCamera as THREE.Camera, renderer.domElement);
    controls.target.copy(CAMERA_PRESETS.hero.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 18;
    controls.maxDistance = 115;
    controls.minZoom = 0.45;
    controls.maxZoom = 4.0;
    // Prevent camera from ever going beneath the studio floor
    controls.minPolarAngle = 0.08;
    controls.maxPolarAngle = Math.PI * 0.488;
    controls.enablePan = true;
    controls.update();

    // Studio 3-point + softbox lighting rig (calibrated so frosted white never blows out)
    const hemiLight = new THREE.HemisphereLight(0xdce6fa, 0xbec4ce, 0.44);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e6, 1.24);
    keyLight.position.set(28, 48, 34);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 10;
    keyLight.shadow.camera.far = 120;
    const d = 28;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xffdfc0, 0.85);
    rimLight.position.set(-32, 26, -34);
    scene.add(rimLight);

    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softboxTop = new THREE.RectAreaLight(0xffffff, 1.6, 34, 24);
      softboxTop.position.set(0, 44, 8);
      softboxTop.lookAt(0, 4, 0);
      scene.add(softboxTop);

      const softboxSide = new THREE.RectAreaLight(0xfff0e0, 1.1, 22, 18);
      softboxSide.position.set(-34, 16, 12);
      softboxSide.lookAt(0, 6, 0);
      scene.add(softboxSide);
    }

    // Studio floor with subtle reflection & radial contact shadow
    const floorGeo = new THREE.CircleGeometry(140, 64);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#c4cbd6'),
      roughness: 0.54,
      metalness: 0.02,
      clearcoat: 0.14,
      clearcoatRoughness: 0.38,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.name = 'StudioFloor';
    floorMesh.position.y = 0;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const contactShadowTex = createContactShadowTexture();
    const shadowPlaneGeo = new THREE.PlaneGeometry(44, 38);
    shadowPlaneGeo.rotateX(-Math.PI / 2);
    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    });
    const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    shadowPlane.position.y = 0.015;
    scene.add(shadowPlane);

    // Build the Tangerine iBook G3 Clamshell
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const rig: IBookRig = buildIBookModel(maxAniso, isSoftwareGl);
    scene.add(rig.root);

    // Pre-compile shaders on real GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, activeCamera);
    }

    // Kinematic animation state
    let currentLidAngle = targetAngleRef.current;
    let currentHandleProgress = targetHandleRef.current;
    let handleVelocity = 0;
    let currentTrayProgress = targetTrayRef.current;
    let currentUndersideFlip = 0;
    let targetUndersideFlip = 0;
    let lastHudPublishAngle = -999;
    let lastPublishedHandleProgress = -1;

    // Camera transition state
    let camTransitionActive = false;
    const camTargetPos = new THREE.Vector3();
    const camTargetLook = new THREE.Vector3();

    // Raycast layer 1 for lid drag
    _raycaster.layers.set(1);

    // On-demand + software-WebGL afterDraw render scheduler
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        renderDirty = false;
        const dt = Math.min(0.35, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        let animating = false;

        // 1. Lid hinge damping
        if (Math.abs(currentLidAngle - targetAngleRef.current) > 0.04) {
          currentLidAngle = dampValue(currentLidAngle, targetAngleRef.current, 11, dt);
          animating = true;
        } else {
          currentLidAngle = targetAngleRef.current;
        }
        rig.setLidAngle(currentLidAngle);

        if (Math.abs(currentLidAngle - lastHudPublishAngle) >= 0.35) {
          lastHudPublishAngle = currentLidAngle;
          onDisplayAngleUpdateRef.current(Math.round(currentLidAngle));
        }

        // 2. Carrying handle sub-stepped spring-damper (crisp slight overshoot on lift, zero-clip clamp on stow)
        const targetH = targetHandleRef.current;
        if (Math.abs(targetH - currentHandleProgress) > 0.002 || Math.abs(handleVelocity) > 0.01) {
          const steps = Math.max(1, Math.ceil(dt / 0.016));
          const subDt = dt / steps;
          const stiffness = 140;
          const damping = 16.0;
          for (let s = 0; s < steps; s++) {
            const accel = (targetH - currentHandleProgress) * stiffness - handleVelocity * damping;
            handleVelocity += accel * subDt;
            currentHandleProgress += handleVelocity * subDt;
            if (targetH === 0 && currentHandleProgress <= 0) {
              currentHandleProgress = 0;
              handleVelocity = 0;
              break;
            }
          }
          if (Math.abs(targetH - currentHandleProgress) <= 0.002 && Math.abs(handleVelocity) <= 0.01) {
            currentHandleProgress = targetH;
            handleVelocity = 0;
          } else {
            animating = true;
          }
        } else {
          currentHandleProgress = targetH;
          handleVelocity = 0;
        }
        rig.setHandleProgress(currentHandleProgress);

        if (
          Math.abs(currentHandleProgress - lastPublishedHandleProgress) >= 0.015 ||
          (currentHandleProgress === targetH && lastPublishedHandleProgress !== targetH)
        ) {
          lastPublishedHandleProgress = currentHandleProgress;
          onHandleProgressUpdateRef.current?.(currentHandleProgress);
        }

        // 3. Optical CD-ROM tray slide damping
        if (Math.abs(currentTrayProgress - targetTrayRef.current) > 0.004) {
          currentTrayProgress = dampValue(currentTrayProgress, targetTrayRef.current, 9, dt);
          animating = true;
        } else {
          currentTrayProgress = targetTrayRef.current;
        }
        rig.setTrayProgress(currentTrayProgress);

        // Debug perimeter outline visibility
        rig.setDebugOutlineVisible(showOutlineRef.current);

        // 4. Underside inspection tilt (tilts iBook cleanly up above floor without camera crossing y=0)
        if (Math.abs(currentUndersideFlip - targetUndersideFlip) > 0.004) {
          currentUndersideFlip = dampValue(currentUndersideFlip, targetUndersideFlip, 8, dt);
          animating = true;
        } else {
          currentUndersideFlip = targetUndersideFlip;
        }
        rig.root.rotation.x = -currentUndersideFlip * (Math.PI * 0.56);
        rig.root.position.y = currentUndersideFlip * 15.2;
        shadowPlane.material.opacity = 0.85 * (1 - currentUndersideFlip * 0.55);

        // 5. Camera preset damping
        if (camTransitionActive) {
          const factor = 1 - Math.exp(-7.5 * dt);
          activeCamera.position.lerp(camTargetPos, factor);
          controls.target.lerp(camTargetLook, factor);
          if (
            activeCamera.position.distanceToSquared(camTargetPos) < 0.02 &&
            controls.target.distanceToSquared(camTargetLook) < 0.01
          ) {
            activeCamera.position.copy(camTargetPos);
            controls.target.copy(camTargetLook);
            camTransitionActive = false;
          } else {
            animating = true;
          }
        }

        const controlsMoved = controls.update();
        if (controlsMoved && !isSoftwareGl) {
          animating = true;
        }

        renderer.render(scene, activeCamera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || animating) {
            requestRender();
          }
        };

        if (isSoftwareGl) {
          afterDraw(done);
        } else {
          done();
        }
      });
    }

    requestRenderRef.current = requestRender;

    triggerCameraPresetRef.current = (presetId: CameraPresetId) => {
      const preset = CAMERA_PRESETS[presetId];
      const useOrtho = Boolean(preset.orthographic);
      const nextCam = useOrtho ? orthoCamera : perspCamera;

      if (useOrtho) {
        activeOrthoHalfHeight = preset.orthoHalfHeight ?? 18.0;
        const w = container.clientWidth || window.innerWidth;
        const h = container.clientHeight || window.innerHeight;
        orthoCamera.zoom = 1;
        updateOrthoFrustum(w, h);
      }

      if (nextCam !== activeCamera) {
        nextCam.position.copy(preset.position);
        controls.target.copy(preset.target);
        activeCamera = nextCam;
        controls.object = activeCamera;
      }

      controls.minPolarAngle = preset.minPolarAngle ?? 0.08;
      camTargetPos.copy(preset.position);
      camTargetLook.copy(preset.target);
      targetUndersideFlip = preset.flipForUnderside ? 1 : 0;
      camTransitionActive = !useOrtho;
      if (useOrtho) {
        activeCamera.position.copy(preset.position);
        controls.target.copy(preset.target);
      }
      controls.update();
      requestRender();
    };

    // Cancel camera preset lerp if user starts manual orbit
    const onControlsStart = () => {
      camTransitionActive = false;
    };
    const onControlsChange = () => {
      requestRender();
    };
    controls.addEventListener('start', onControlsStart);
    controls.addEventListener('change', onControlsChange);

    // Pointer interaction for dragging the iBook Lid directly
    let draggingLid = false;
    let dragStartY = 0;
    let dragStartAngle = 0;

    const updatePointerNdc = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 || targetUndersideFlip > 0.1) return;
      updatePointerNdc(e);
      _raycaster.setFromCamera(_pointer, activeCamera);
      const hits = _raycaster.intersectObject(rig.lidHitProxy, false);
      if (hits.length > 0) {
        draggingLid = true;
        dragStartY = e.clientY;
        dragStartAngle = targetAngleRef.current;
        controls.enabled = false;
        renderer.domElement.style.cursor = 'grabbing';
        renderer.domElement.setPointerCapture(e.pointerId);
      }
    };

    let lastHoverCheck = 0;
    const onPointerMove = (e: PointerEvent) => {
      if (draggingLid) {
        const dy = e.clientY - dragStartY;
        const nextAngle = clampLidAngle(dragStartAngle - dy * 0.45);
        if (nextAngle === 0 || (currentHandleProgress <= 0.015 && targetHandleRef.current === 0)) {
          targetAngleRef.current = nextAngle;
        }
        onLidAngleChangeRef.current(Math.round(nextAngle));
        requestRender();
        return;
      }

      const now = performance.now();
      if (now - lastHoverCheck < 60) return;
      lastHoverCheck = now;

      if (targetUndersideFlip > 0.1) {
        renderer.domElement.style.cursor = 'grab';
        return;
      }

      updatePointerNdc(e);
      _raycaster.setFromCamera(_pointer, activeCamera);
      const hits = _raycaster.intersectObject(rig.lidHitProxy, false);
      renderer.domElement.style.cursor = hits.length > 0 ? 'ns-resize' : 'grab';
    };

    const endDrag = (e: PointerEvent) => {
      if (!draggingLid) return;
      draggingLid = false;
      controls.enabled = true;
      renderer.domElement.style.cursor = 'grab';
      try {
        renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if not captured
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', endDrag);
    renderer.domElement.addEventListener('pointercancel', endDrag);

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      perspCamera.aspect = w / h;
      perspCamera.updateProjectionMatrix();
      updateOrthoFrustum(w, h);
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', onResize);

    // Expose read-only inspection helper for verification & future LCD integration
    (window as unknown as Record<string, unknown>).__IBOOK_MODEL__ = {
      getLcdMesh: () => rig.lcdMesh,
      getLidPivot: () => rig.lidPivot,
      getHierarchyNames: () => {
        const names: string[] = [];
        rig.root.traverse((o) => {
          if (o.name) names.push(o.name);
        });
        return names;
      },
      getCameraDistance: () => activeCamera.position.distanceTo(controls.target),
      getCameraMode: () => (activeCamera === orthoCamera ? 'orthographic' : 'perspective'),
      getLidRotationX: () => rig.lidPivot.rotation.x,
      getHandleRotationX: () => rig.lidPivot.getObjectByName('CarryHandlePivot')?.rotation.x ?? 0,
      getHandleProgress: () => currentHandleProgress,
    };

    // Initial paint
    requestRender();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('start', onControlsStart);
      controls.removeEventListener('change', onControlsChange);
      controls.dispose();

      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', endDrag);
      renderer.domElement.removeEventListener('pointercancel', endDrag);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      rig.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      shadowPlaneGeo.dispose();
      shadowPlaneMat.dispose();
      contactShadowTex.dispose();
      envTex.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-full">
      <div ref={mountRef} className="w-full h-full" />
      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#eaecef] text-slate-800 p-6">
          <div className="max-w-sm text-center">
            <h2 className="font-display text-lg font-semibold">3D Context Paused</h2>
            <p className="mt-2 text-sm text-slate-600">
              WebGL context was interrupted. Reload the page to restore the Tangerine iBook G3 studio view.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
