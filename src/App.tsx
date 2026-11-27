import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChristmasTreeEngine } from './three/ChristmasTreeEngine';
import { createDefaultHolidayPhotos } from './three/proceduralAssets';
import { HandGestureController } from './vision/HandGestureController';
import { ControlDock } from './components/ControlDock';
import { WebcamOverlay } from './components/WebcamOverlay';
import { ChristmasMusicPlayer, type MusicStateSnapshot } from './audio/christmasMusic';
import type { GestureType, HandTrackingUpdate, PhotoItem, TreeState } from './types/christmas';

const STATE_TEXT: Record<TreeState, string> = {
  CONVERGED: '合拢态',
  SCATTERED: '散开态',
  PHOTO_FOCUS: '照片放大态',
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<ChristmasTreeEngine | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const gestureCtrlRef = useRef<HandGestureController | null>(null);

  const [photos, setPhotos] = useState<PhotoItem[]>(() => createDefaultHolidayPhotos());
  const [treeState, setTreeState] = useState<TreeState>('CONVERGED');
  const treeStateRef = useRef<TreeState>('CONVERGED');

  const [focusedPhotoIndex, setFocusedPhotoIndex] = useState<number | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showGestureGuide, setShowGestureGuide] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);

  // Camera & MediaPipe gesture state
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [handDetected, setHandDetected] = useState(false);
  const [currentGesture, setCurrentGesture] = useState<GestureType>('NONE');
  const [handPointer, setHandPointer] = useState<{ x: number; y: number }>({ x: 0.5, y: 0.5 });
  const [noticeMessage, setNoticeMessage] = useState<string>('');
  const [musicState, setMusicState] = useState<MusicStateSnapshot>({
    playing: false,
    awaitingGesture: false,
    isCustom: false,
    trackLabel: '内置圣诞八音盒',
  });

  const musicPlayerRef = useRef<ChristmasMusicPlayer | null>(null);
  const lastTriggeredGestureRef = useRef<GestureType>('NONE');
  const userUploadedUrlsRef = useRef<string[]>([]);

  const applyTreeState = useCallback((next: TreeState, photoIdx?: number) => {
    treeStateRef.current = next;
    setTreeState(next);
    engineRef.current?.setState(next, photoIdx);
  }, []);

  // Initialize Three.js WebGL Engine once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new ChristmasTreeEngine(mount, {
      onPhotoFocused: (idx) => {
        setFocusedPhotoIndex(idx);
        if (idx !== null) {
          treeStateRef.current = 'PHOTO_FOCUS';
          setTreeState('PHOTO_FOCUS');
        } else if (treeStateRef.current === 'PHOTO_FOCUS') {
          treeStateRef.current = 'SCATTERED';
          setTreeState('SCATTERED');
        }
      },
      onWebGLContextError: (msg) => {
        setNoticeMessage(msg);
      },
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Sync Photo Cloud whenever photos array changes
  useEffect(() => {
    engineRef.current?.setPhotos(photos);
  }, [photos]);

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      userUploadedUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  // Auto-start & loop festive Christmas music (unlocks on first interaction if browser blocks autoplay)
  useEffect(() => {
    const player = new ChristmasMusicPlayer(
      (snapshot) => {
        setMusicState(snapshot);
      },
      (errMsg) => {
        setNoticeMessage(errMsg);
        window.setTimeout(() => setNoticeMessage(''), 4200);
      },
    );
    musicPlayerRef.current = player;
    player.start();

    return () => {
      player.dispose();
      musicPlayerRef.current = null;
    };
  }, []);

  // Keyboard shortcuts (H to collapse/expand HUD, 1/2/3 for states, ArrowLeft/Right in focus)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === '1') {
        applyTreeState('CONVERGED');
      } else if (e.key === '2') {
        applyTreeState('SCATTERED');
      } else if (e.key === '3') {
        applyTreeState('PHOTO_FOCUS');
      } else if (e.key === 'Escape' && treeStateRef.current === 'PHOTO_FOCUS') {
        applyTreeState('SCATTERED');
      } else if (e.key === 'ArrowRight' && treeStateRef.current === 'PHOTO_FOCUS') {
        engineRef.current?.cycleFocusedPhoto(1);
      } else if (e.key === 'ArrowLeft' && treeStateRef.current === 'PHOTO_FOCUS') {
        engineRef.current?.cycleFocusedPhoto(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [applyTreeState]);

  // Handle MediaPipe hand updates
  const handleHandUpdate = useCallback(
    (update: HandTrackingUpdate) => {
      setHandDetected(update.detected);
      setCurrentGesture(update.gesture);
      setHandPointer({ x: update.pointerX, y: update.pointerY });

      if (!update.detected) {
        lastTriggeredGestureRef.current = 'NONE';
        return;
      }

      // Rotate camera smoothly with hand movement when scattered (or open palm)
      if (
        (treeStateRef.current === 'SCATTERED' || update.gesture === 'OPEN_PALM') &&
        update.gesture !== 'PINCH' &&
        (Math.abs(update.deltaX) > 0.0015 || Math.abs(update.deltaY) > 0.0015)
      ) {
        engineRef.current?.applyHandRotation(update.deltaX, update.deltaY);
      }

      // Trigger state transitions on gesture change
      if (update.gesture !== lastTriggeredGestureRef.current) {
        if (update.gesture === 'FIST') {
          applyTreeState('CONVERGED');
          lastTriggeredGestureRef.current = 'FIST';
        } else if (update.gesture === 'OPEN_PALM') {
          applyTreeState('SCATTERED');
          lastTriggeredGestureRef.current = 'OPEN_PALM';
        } else if (update.gesture === 'PINCH') {
          engineRef.current?.focusClosestPhotoToViewportPoint(update.pointerX, update.pointerY);
          treeStateRef.current = 'PHOTO_FOCUS';
          setTreeState('PHOTO_FOCUS');
          lastTriggeredGestureRef.current = 'PINCH';
        } else {
          lastTriggeredGestureRef.current = 'NONE';
        }
      }
    },
    [applyTreeState],
  );

  // Toggle MediaPipe Webcam Gesture Tracking
  const handleToggleCamera = useCallback(async () => {
    if (cameraActive) {
      gestureCtrlRef.current?.stop();
      setCameraActive(false);
      setHandDetected(false);
      setCurrentGesture('NONE');
      return;
    }

    const videoEl = videoRef.current;
    if (!videoEl) return;

    setNoticeMessage('');
    setCameraLoading(true);

    if (!gestureCtrlRef.current) {
      gestureCtrlRef.current = new HandGestureController(
        videoEl,
        handleHandUpdate,
        (errMsg) => {
          setNoticeMessage(errMsg);
          setCameraActive(false);
          setCameraLoading(false);
        },
      );
    }
    gestureCtrlRef.current.setOverlayCanvas(overlayCanvasRef.current);

    await gestureCtrlRef.current.start();
    if (videoEl.srcObject) {
      setCameraActive(true);
    }
    setCameraLoading(false);
  }, [cameraActive, handleHandUpdate]);

  // Cleanup MediaPipe on unmount
  useEffect(() => {
    return () => {
      gestureCtrlRef.current?.dispose();
      gestureCtrlRef.current = null;
    };
  }, []);

  // Process uploaded image files (from file input or drag & drop)
  const handleUploadPhotos = useCallback((files: FileList | null) => {
    if (!files || files.length === 0) return;
    const validFiles = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (validFiles.length === 0) return;

    Promise.all(
      validFiles.map(
        (file, idx) =>
          new Promise<PhotoItem>((resolve) => {
            const url = URL.createObjectURL(file);
            userUploadedUrlsRef.current.push(url);
            const img = new Image();
            img.onload = () => {
              const aspectRatio = img.naturalWidth && img.naturalHeight
                ? img.naturalWidth / img.naturalHeight
                : 0.85;
              const cleanName = file.name.replace(/\.[^/.]+$/, '') || `记忆照片 ${idx + 1}`;
              resolve({
                id: `user-${Date.now()}-${idx}`,
                title: cleanName,
                url,
                isUserUploaded: true,
                aspectRatio,
              });
            };
            img.onerror = () => {
              resolve({
                id: `user-${Date.now()}-${idx}`,
                title: file.name,
                url,
                isUserUploaded: true,
                aspectRatio: 0.85,
              });
            };
            img.src = url;
          }),
      ),
    ).then((loadedItems) => {
      setPhotos((prev) => {
        const existingUser = prev.filter((p) => p.isUserUploaded);
        return [...existingUser, ...loadedItems];
      });
      setNoticeMessage(`已将 ${loadedItems.length} 张照片融入圣诞树照片云`);
      window.setTimeout(() => setNoticeMessage(''), 3200);
    });
  }, []);

  const handleResetPhotos = useCallback(() => {
    userUploadedUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    userUploadedUrlsRef.current = [];
    setPhotos(createDefaultHolidayPhotos());
    if (treeStateRef.current === 'PHOTO_FOCUS') {
      applyTreeState('CONVERGED');
    }
  }, [applyTreeState]);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragOver(false);
      handleUploadPhotos(e.dataTransfer.files);
    },
    [handleUploadPhotos],
  );

  const handleSendWish = useCallback((wishText: string) => {
    engineRef.current?.sendWish();
    window.setTimeout(() => {
      setNoticeMessage(`✦ 愿望「${wishText}」已被圣诞树接收`);
      window.setTimeout(() => setNoticeMessage(''), 2800);
    }, 2350);
  }, []);

  return (
    <div
      className="relative w-screen h-screen overflow-hidden bg-[#050807] select-none"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
    >
      {/* Isolated Full-Viewport WebGL Container */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {/* Minimal Editorial Top Header (Zero viewport occlusion) */}
      <header className="fixed top-5 left-6 right-6 z-10 flex items-baseline justify-between gap-6 pointer-events-none">
        <div className="flex flex-col gap-0.5">
          <h1 className="font-display text-xl sm:text-3xl font-semibold tracking-wide text-[#F7E5A8] whitespace-nowrap">
            Mayes &amp; June&apos;s Christmas tree
          </h1>
          <div className="flex items-center gap-2 text-xs text-[#BFB6A4]">
            <span>{STATE_TEXT[treeState]}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{photos.length} 张记忆照片</span>
            {cameraActive && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#6EE7B7]">
                  {handDetected ? '手势追踪已锁定' : '等待手掌入镜'}
                </span>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hand Cursor Reticle when Camera & Hand Detected */}
      {cameraActive && handDetected && (
        <div
          className="fixed z-15 pointer-events-none -translate-x-1/2 -translate-y-1/2 transition-transform duration-75"
          style={{
            left: `${handPointer.x * 100}%`,
            top: `${handPointer.y * 100}%`,
          }}
        >
          <div
            className={`w-8 h-8 rounded-full border-2 flex items-center justify-center ${
              currentGesture === 'PINCH'
                ? 'border-[#F7DF8E] scale-75 bg-[#D4AF37]/25'
                : currentGesture === 'FIST'
                  ? 'border-[#E63956] scale-90 bg-[#E63956]/15'
                  : 'border-[#6EE7B7]/80 bg-[#6EE7B7]/10'
            }`}
          >
            <div className="w-1.5 h-1.5 rounded-full bg-[#FFF4C8]" />
          </div>
        </div>
      )}

      {/* Drag & Drop Photo Overlay */}
      {isDragOver && (
        <div className="fixed inset-4 z-30 rounded-2xl border-2 border-dashed border-[#D4AF37] bg-[#070E0C]/85 flex items-center justify-center pointer-events-none">
          <div className="text-center">
            <p className="font-display text-2xl text-[#F7E5A8]">松手即可上传照片</p>
            <p className="text-sm text-[#C8C0B0] mt-1">照片将自动镶嵌于 3D 圣诞树照片云中</p>
          </div>
        </div>
      )}

      {/* Subtle Toast Notice for Errors or Upload Feedback */}
      {noticeMessage && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-xl bg-[#0B1210]/95 border border-[#D4AF37]/40 text-xs sm:text-sm text-[#F7E7B4] shadow-xl">
          {noticeMessage}
        </div>
      )}

      {/* Webcam & Hand Skeleton PiP */}
      <WebcamOverlay
        videoRef={videoRef}
        overlayCanvasRef={overlayCanvasRef}
        active={cameraActive}
        handDetected={handDetected}
        gesture={currentGesture}
      />

      {/* Unified Collapsible Bottom Control Dock */}
      <ControlDock
        treeState={treeState}
        onChangeState={(s) => applyTreeState(s)}
        onUploadPhotos={handleUploadPhotos}
        onResetPhotos={handleResetPhotos}
        photos={photos}
        focusedPhotoIndex={focusedPhotoIndex}
        onCyclePhoto={(dir) => engineRef.current?.cycleFocusedPhoto(dir)}
        cameraActive={cameraActive}
        cameraLoading={cameraLoading}
        onToggleCamera={handleToggleCamera}
        onResetCamera={() => engineRef.current?.resetCamera()}
        collapsed={dockCollapsed}
        onToggleCollapse={() => setDockCollapsed((v) => !v)}
        showGestureGuide={showGestureGuide}
        onToggleGestureGuide={() => setShowGestureGuide((v) => !v)}
        onSendWish={handleSendWish}
        musicPlaying={musicState.playing}
        musicAwaitingGesture={musicState.awaitingGesture}
        musicIsCustom={musicState.isCustom}
        musicTrackLabel={musicState.trackLabel}
        onToggleMusic={() => musicPlayerRef.current?.toggle()}
        onUploadMusicFile={(file) => {
          void musicPlayerRef.current?.setCustomFile(file);
        }}
        onSetMusicUrl={(url) => {
          void musicPlayerRef.current?.setCustomUrl(url);
        }}
        onResetMusic={() => musicPlayerRef.current?.resetToDefault()}
      />
    </div>
  );
}
