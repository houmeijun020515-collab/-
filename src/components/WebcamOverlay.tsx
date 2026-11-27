import React from 'react';
import type { GestureType } from '../types/christmas';

interface WebcamOverlayProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  overlayCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  active: boolean;
  handDetected: boolean;
  gesture: GestureType;
}

const GESTURE_LABELS: Record<GestureType, string> = {
  NONE: '移动手掌可调节视角',
  FIST: '握拳 · 合拢圣诞树',
  OPEN_PALM: '张开五指 · 散开旋转',
  PINCH: '捏合抓取 · 放大照片',
};

export const WebcamOverlay: React.FC<WebcamOverlayProps> = ({
  videoRef,
  overlayCanvasRef,
  active,
  handDetected,
  gesture,
}) => {
  return (
    <div
      className={`fixed right-5 bottom-24 z-20 transition-opacity duration-200 ${
        active ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
      }`}
    >
      <div className="w-[188px] rounded-xl overflow-hidden bg-[#0A110F]/95 border border-[#D4AF37]/35 shadow-2xl">
        <div className="relative w-full aspect-[4/3] bg-[#040706]">
          <video
            ref={videoRef}
            playsInline
            muted
            className="w-full h-full object-cover -scale-x-100 opacity-80"
          />
          <canvas
            ref={overlayCanvasRef}
            width={188}
            height={141}
            className="absolute inset-0 w-full h-full pointer-events-none"
          />
        </div>
        <div className="px-2.5 py-1.5 border-t border-[#D4AF37]/20 flex items-center justify-between gap-2 text-[11px]">
          <span className="text-[#F3D682] font-medium truncate">
            {handDetected ? GESTURE_LABELS[gesture] : '请将手掌置于镜头前'}
          </span>
        </div>
      </div>
    </div>
  );
};
