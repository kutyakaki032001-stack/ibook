import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { IBookViewport } from './components/IBookViewport';
import { CameraPresetId, clampLidAngle } from './ibook/kinematics';

const CAMERA_VIEWS: Array<{ id: CameraPresetId; label: string }> = [
  { id: 'hero', label: 'Hero' },
  { id: 'front', label: 'Front' },
  { id: 'ports', label: 'Ports' },
  { id: 'rear', label: 'Rear' },
  { id: 'lid', label: 'Top Lid' },
  { id: 'underside', label: 'Underside' },
  { id: 'orthoTop', label: 'Ortho Top' },
  { id: 'orthoFront', label: 'Ortho Front' },
  { id: 'orthoSide', label: 'Ortho Side' },
];

type PendingSequence =
  | { type: 'none' }
  | { type: 'liftAfterClose' }
  | { type: 'openAfterStow'; angle: number };

export default function App() {
  const [targetLidAngle, setTargetLidAngle] = useState<number>(105);
  const [displayAngle, setDisplayAngle] = useState<number>(105);
  const [handleOpen, setHandleOpen] = useState<boolean>(false);
  const [handleProgress, setHandleProgress] = useState<number>(0);
  const [trayOpen, setTrayOpen] = useState<boolean>(false);
  const [showOutline, setShowOutline] = useState<boolean>(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('hero');
  const [cameraPresetSeq, setCameraPresetSeq] = useState<number>(0);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);

  const targetLidAngleRef = useRef(targetLidAngle);
  const displayAngleRef = useRef(displayAngle);
  const handleOpenRef = useRef(handleOpen);
  const handleProgressRef = useRef(handleProgress);
  const pendingSequenceRef = useRef<PendingSequence>({ type: 'none' });

  targetLidAngleRef.current = targetLidAngle;
  handleOpenRef.current = handleOpen;

  const isOpen = targetLidAngle > 15;

  const requestLidAngle = useCallback((nextAngle: number) => {
    const clamped = clampLidAngle(nextAngle);
    if (clamped > 0 && (handleOpenRef.current || handleProgressRef.current > 0.015)) {
      pendingSequenceRef.current = { type: 'openAfterStow', angle: clamped };
      setHandleOpen(false);
      setTargetLidAngle(0);
      return;
    }
    if (clamped > 0 || pendingSequenceRef.current.type === 'openAfterStow') {
      pendingSequenceRef.current = { type: 'none' };
    }
    setTargetLidAngle(clamped);
  }, []);

  const handleToggleOpenClose = useCallback(() => {
    const next = targetLidAngleRef.current > 15 ? 0 : 108;
    requestLidAngle(next);
  }, [requestLidAngle]);

  const handleToggleHandle = useCallback(() => {
    if (!handleOpenRef.current) {
      if (displayAngleRef.current > 0.5 || targetLidAngleRef.current > 0) {
        pendingSequenceRef.current = { type: 'liftAfterClose' };
        setTargetLidAngle(0);
      } else {
        pendingSequenceRef.current = { type: 'none' };
        setHandleOpen(true);
      }
    } else {
      pendingSequenceRef.current = { type: 'none' };
      setHandleOpen(false);
    }
  }, []);

  const handleDisplayAngleUpdate = useCallback((deg: number) => {
    displayAngleRef.current = deg;
    setDisplayAngle(deg);
    if (deg <= 0 && pendingSequenceRef.current.type === 'liftAfterClose') {
      pendingSequenceRef.current = { type: 'none' };
      setHandleOpen(true);
    }
  }, []);

  const handleProgressUpdate = useCallback((progress: number) => {
    handleProgressRef.current = progress;
    setHandleProgress(progress);
    if (progress <= 0.01 && pendingSequenceRef.current.type === 'openAfterStow') {
      const nextAngle = pendingSequenceRef.current.angle;
      pendingSequenceRef.current = { type: 'none' };
      setTargetLidAngle(nextAngle);
    }
  }, []);

  const handleSelectCamera = useCallback((id: CameraPresetId) => {
    setCameraPreset(id);
    setCameraPresetSeq((s) => s + 1);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <main
      className="relative w-full h-full overflow-hidden bg-[#eaecef]"
      data-lid-angle={displayAngle}
      data-handle-open={handleOpen ? 'true' : 'false'}
      data-handle-progress={handleProgress.toFixed(2)}
      data-tray-open={trayOpen ? 'true' : 'false'}
      data-outline-debug={showOutline ? 'true' : 'false'}
      data-camera-preset={cameraPreset}
    >
      {/* Full-Viewport 3D Studio Canvas */}
      <IBookViewport
        targetLidAngle={targetLidAngle}
        targetHandleOpen={handleOpen}
        targetTrayOpen={trayOpen}
        showOutlineDebug={showOutline}
        cameraPreset={cameraPreset}
        cameraPresetSeq={cameraPresetSeq}
        onLidAngleChange={requestLidAngle}
        onDisplayAngleUpdate={handleDisplayAngleUpdate}
        onHandleProgressUpdate={handleProgressUpdate}
      />

      {/* Minimal Top-Left Header */}
      <header className="pointer-events-none fixed top-5 left-6 z-10 max-w-md">
        <h1 className="font-display text-lg font-semibold tracking-tight text-slate-900">
          Apple iBook G3 Clamshell
        </h1>
        <p className="mt-0.5 text-xs text-slate-600">
          Tangerine · 1999 M2453 · 34 × 29 × 4.6 cm · Drag lid or orbit view
        </p>
      </header>

      {/* Collapsible Unified Bottom Control Dock */}
      <div
        className={`fixed bottom-5 left-1/2 z-20 -translate-x-1/2 w-[min(1080px,95vw)] transition-transform duration-300 ease-out ${
          dockCollapsed ? 'translate-y-[calc(100%+20px)]' : 'translate-y-0'
        }`}
      >
        {/* Collapse / Expand Tab */}
        <div className="flex justify-center mb-1.5">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            aria-expanded={!dockCollapsed}
            aria-label={dockCollapsed ? 'Show Controls' : 'Hide Controls'}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg bg-[rgba(255,255,255,0.92)] border border-slate-200/90 text-xs font-medium text-slate-700 hover:text-slate-900 shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Show Controls</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Hide Controls</span>
              </>
            )}
          </button>
        </div>

        {/* Main Dock Panel */}
        <div className="rounded-xl bg-[rgba(255,255,255,0.94)] border border-slate-200/90 shadow-lg px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
          {/* Primary Clamshell Mechanical Controls */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleOpenClose}
              className="px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 active:bg-orange-700 text-white text-xs font-semibold tracking-tight transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              {isOpen ? 'Close Lid' : 'Open Lid'}
            </button>

            <div className="flex items-center gap-2 pl-1">
              <label
                htmlFor="lid-angle-slider"
                className="text-xs font-medium text-slate-600 whitespace-nowrap"
              >
                Lid Angle
              </label>
              <input
                id="lid-angle-slider"
                type="range"
                min={0}
                max={125}
                step={1}
                value={targetLidAngle}
                onChange={(e) => requestLidAngle(Number(e.target.value))}
                className="ibook-slider w-20 sm:w-24"
              />
              <span className="text-xs font-semibold text-slate-900 tabular-nums w-9 text-right">
                {displayAngle}°
              </span>
            </div>

            <button
              type="button"
              onClick={handleToggleHandle}
              aria-pressed={handleOpen}
              className={`px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                handleOpen
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200/70'
              }`}
            >
              {handleOpen ? 'Stow Handle' : 'Lift Handle'}
            </button>

            <button
              type="button"
              onClick={() => setTrayOpen((v) => !v)}
              aria-pressed={trayOpen}
              className={`px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                trayOpen
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200/70'
              }`}
            >
              {trayOpen ? 'Close Tray' : 'Eject Tray'}
            </button>

            <button
              type="button"
              onClick={() => setShowOutline((v) => !v)}
              aria-pressed={showOutline}
              className={`px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showOutline
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200/70'
              }`}
            >
              Outline
            </button>
          </div>

          {/* Camera Inspection Presets */}
          <div
            className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 overflow-x-auto max-w-full"
            role="group"
            aria-label="Camera Presets"
          >
            {CAMERA_VIEWS.map((view) => {
              const active = cameraPreset === view.id;
              return (
                <button
                  key={view.id}
                  type="button"
                  onClick={() => handleSelectCamera(view.id)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {view.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </main>
  );
}
