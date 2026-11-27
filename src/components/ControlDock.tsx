import React from 'react';
import {
  Camera,
  CameraOff,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Hand,
  ImagePlus,
  Music,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { PhotoItem, TreeState } from '../types/christmas';

interface ControlDockProps {
  treeState: TreeState;
  onChangeState: (state: TreeState) => void;
  onUploadPhotos: (files: FileList | null) => void;
  onResetPhotos: () => void;
  photos: PhotoItem[];
  focusedPhotoIndex: number | null;
  onCyclePhoto: (dir: 1 | -1) => void;
  cameraActive: boolean;
  cameraLoading: boolean;
  onToggleCamera: () => void;
  onResetCamera: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  showGestureGuide: boolean;
  onToggleGestureGuide: () => void;
  onSendWish: (wishText: string) => void;
  musicPlaying: boolean;
  musicAwaitingGesture: boolean;
  musicIsCustom: boolean;
  musicTrackLabel: string;
  onToggleMusic: () => void;
  onUploadMusicFile: (file: File) => void;
  onSetMusicUrl: (url: string) => void;
  onResetMusic: () => void;
}

export const ControlDock: React.FC<ControlDockProps> = ({
  treeState,
  onChangeState,
  onUploadPhotos,
  onResetPhotos,
  photos,
  focusedPhotoIndex,
  onCyclePhoto,
  cameraActive,
  cameraLoading,
  onToggleCamera,
  onResetCamera,
  collapsed,
  onToggleCollapse,
  showGestureGuide,
  onToggleGestureGuide,
  onSendWish,
  musicPlaying,
  musicAwaitingGesture,
  musicIsCustom,
  musicTrackLabel,
  onToggleMusic,
  onUploadMusicFile,
  onSetMusicUrl,
  onResetMusic,
}) => {
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const musicFileInputRef = React.useRef<HTMLInputElement>(null);
  const [wishText, setWishText] = React.useState('');
  const [showMusicPanel, setShowMusicPanel] = React.useState(false);
  const [streamUrlInput, setStreamUrlInput] = React.useState('');
  const hasUserPhotos = photos.some((p) => p.isUserUploaded);
  const focusedPhoto =
    focusedPhotoIndex !== null && photos[focusedPhotoIndex] ? photos[focusedPhotoIndex] : null;

  const handleWishSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = wishText.trim();
    if (!trimmed) return;
    onSendWish(trimmed);
    setWishText('');
  };

  const handleStreamUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = streamUrlInput.trim();
    if (!trimmed) return;
    onSetMusicUrl(trimmed);
  };

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2.5 w-[min(940px,94vw)] pointer-events-none">
      {/* Focused Photo Caption & Quick Navigation Bar */}
      {treeState === 'PHOTO_FOCUS' && focusedPhoto && !collapsed && (
        <div className="pointer-events-auto flex items-center gap-3 px-4 py-2 rounded-xl bg-[#0B1210]/92 border border-[#D4AF37]/35 shadow-2xl">
          <button
            type="button"
            onClick={() => onCyclePhoto(-1)}
            className="p-1.5 rounded-lg text-[#E6C25A] hover:bg-[#D4AF37]/15 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
            aria-label="上一张照片"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2 text-xs sm:text-sm text-[#F7EFE0] whitespace-nowrap">
            <span className="font-display text-base font-semibold text-[#F4D374] truncate max-w-[200px] sm:max-w-[300px]">
              {focusedPhoto.title}
            </span>
            <span aria-hidden="true" className="text-[#D4AF37]/50">
              ·
            </span>
            <span className="text-[#C8C0B0] tabular-nums">
              {(focusedPhotoIndex ?? 0) + 1} / {photos.length}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onCyclePhoto(1)}
            className="p-1.5 rounded-lg text-[#E6C25A] hover:bg-[#D4AF37]/15 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
            aria-label="下一张照片"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <div className="h-4 w-px bg-[#D4AF37]/25" />

          <button
            type="button"
            onClick={() => onChangeState('SCATTERED')}
            className="px-2.5 py-1 text-xs font-medium rounded-lg text-[#F7EFE0] bg-[#1B4332]/80 hover:bg-[#235741] border border-[#3E7B5D]/40 transition-colors whitespace-nowrap shrink-0"
          >
            返回散开态
          </button>
        </div>
      )}

      {/* Custom Music Upload & Streaming URL Popover */}
      {showMusicPanel && !collapsed && (
        <div className="pointer-events-auto w-full max-w-[540px] rounded-xl bg-[#0A110F]/95 border border-[#D4AF37]/30 px-4 py-3.5 shadow-2xl flex flex-col gap-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Music className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
              <span className="text-[#F4D374] font-medium shrink-0">背景音乐设置</span>
              <span className="text-[#B8B0A0] truncate">· {musicTrackLabel}</span>
            </div>
            {musicIsCustom && (
              <button
                type="button"
                onClick={onResetMusic}
                className="px-2 py-1 rounded-lg bg-[#151E1B] text-[#CFC7B8] hover:text-[#F4D374] border border-white/10 transition-colors whitespace-nowrap shrink-0"
              >
                恢复默认音乐
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={musicFileInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onUploadMusicFile(file);
                }
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => musicFileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1B4332] text-[#F7E7B4] hover:bg-[#235741] border border-[#D4AF37]/40 transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>上传本地音频</span>
            </button>

            <form
              onSubmit={handleStreamUrlSubmit}
              className="flex-1 min-w-[220px] flex items-center gap-1.5 rounded-lg bg-[#050807] border border-white/12 focus-within:border-[#D4AF37]/60 px-2.5 py-1"
            >
              <input
                type="url"
                value={streamUrlInput}
                onChange={(e) => setStreamUrlInput(e.target.value)}
                placeholder="粘贴流媒体音频直链 (https://...)"
                aria-label="流媒体音频链接"
                className="flex-1 bg-transparent text-xs text-[#F4EFE6] placeholder:text-[#8B8579] focus:outline-none min-w-0"
              />
              <button
                type="submit"
                disabled={!streamUrlInput.trim()}
                className="px-2 py-0.5 rounded text-[11px] font-medium text-[#F4D374] hover:bg-[#D4AF37]/15 disabled:opacity-40 disabled:cursor-default transition-colors shrink-0"
              >
                播放
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Compact Gesture Reference Popover */}
      {showGestureGuide && !collapsed && (
        <div className="pointer-events-auto w-full max-w-[680px] rounded-xl bg-[#0A110F]/95 border border-[#D4AF37]/30 px-5 py-3.5 shadow-2xl">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="flex flex-col gap-1">
              <span className="text-[#F4D374] font-medium">握拳 · 合拢态</span>
              <span className="text-[#B8B0A0] leading-relaxed">
                五指收拢握拳，所有元素聚拢成圣诞树圆锥体
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-[#6EE7B7] font-medium">五指张开 · 散开态</span>
              <span className="text-[#B8B0A0] leading-relaxed">
                完全张开手掌，粒子、糖果棍与照片云漫天散落
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-[#F4D374] font-medium">手部移动 · 旋转视角</span>
              <span className="text-[#B8B0A0] leading-relaxed">
                散开态下左右/上下移动手掌，丝滑旋转观察角度
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-[#FCA5A5] font-medium">捏合抓取 · 放大照片</span>
              <span className="text-[#B8B0A0] leading-relaxed">
                拇指与食指捏合，自动抓取光标附近照片并放大
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Collapse / Expand Handle */}
      <button
        type="button"
        onClick={onToggleCollapse}
        className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg bg-[#0A110F]/90 border border-b-0 border-[#D4AF37]/25 text-[11px] font-medium text-[#D8CEBE] hover:text-[#F7E5A8] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
        title="按 H 键快速切换隐藏/显示控制栏"
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>展开控制栏</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>隐藏控制栏</span>
          </>
        )}
      </button>

      {/* Unified Bottom Control Dock */}
      {!collapsed && (
        <div className="pointer-events-auto w-full rounded-2xl bg-[#0A110F]/92 border border-[#D4AF37]/30 px-3 sm:px-4 py-2.5 shadow-[0_18px_50px_rgba(0,0,0,0.75)] flex flex-wrap items-center justify-between gap-2.5">
          {/* State Segmented Control */}
          <div
            className="flex items-center gap-1 p-1 rounded-xl bg-[#050807] border border-white/8"
            role="group"
            aria-label="圣诞树形态切换"
          >
            <button
              type="button"
              onClick={() => onChangeState('CONVERGED')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                treeState === 'CONVERGED'
                  ? 'bg-[#1B4332] text-[#F7E7B4] border border-[#D4AF37]/45'
                  : 'text-[#B5AEA0] hover:text-[#F4EFE6]'
              }`}
            >
              合拢态
            </button>
            <button
              type="button"
              onClick={() => onChangeState('SCATTERED')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                treeState === 'SCATTERED'
                  ? 'bg-[#1B4332] text-[#F7E7B4] border border-[#D4AF37]/45'
                  : 'text-[#B5AEA0] hover:text-[#F4EFE6]'
              }`}
            >
              散开态
            </button>
            <button
              type="button"
              onClick={() => onChangeState('PHOTO_FOCUS')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                treeState === 'PHOTO_FOCUS'
                  ? 'bg-[#8F1627] text-[#FFF3D6] border border-[#F1CA64]/50'
                  : 'text-[#B5AEA0] hover:text-[#F4EFE6]'
              }`}
            >
              照片放大
            </button>
          </div>

          {/* Photo Upload & Camera Gesture Controls */}
          <div className="flex items-center gap-2 flex-wrap">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                onUploadPhotos(e.target.files);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-xl bg-[#D4AF37] text-[#141006] hover:bg-[#E7C65E] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5DA84]"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              <span>上传照片</span>
              <span className="opacity-75 tabular-nums">({photos.length})</span>
            </button>

            {hasUserPhotos && (
              <button
                type="button"
                onClick={onResetPhotos}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-xl bg-[#151E1B] text-[#CFC7B8] hover:text-[#F87171] border border-white/10 transition-colors whitespace-nowrap shrink-0"
                title="恢复默认艺术画作"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">恢复默认</span>
              </button>
            )}

            <button
              type="button"
              onClick={onToggleCamera}
              disabled={cameraLoading}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] ${
                cameraActive
                  ? 'bg-[#1D4A37] text-[#E9FFF3] border-[#4CD495]/45 hover:bg-[#245942]'
                  : 'bg-[#141C19] text-[#EAE2D3] border-[#D4AF37]/30 hover:border-[#D4AF37]/65'
              } ${cameraLoading ? 'opacity-60 cursor-wait' : ''}`}
            >
              {cameraActive ? (
                <>
                  <CameraOff className="w-3.5 h-3.5 text-[#6EE7B7]" />
                  <span>关闭手势摄像头</span>
                </>
              ) : (
                <>
                  <Camera className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>{cameraLoading ? '正在加载模型…' : '开启手势识别'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleGestureGuide}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
                showGestureGuide
                  ? 'bg-[#261E0D] text-[#F5D67B] border-[#D4AF37]/50'
                  : 'bg-[#141C19] text-[#B8B0A0] border-white/10 hover:text-[#F4EFE6]'
              }`}
              title="查看手势动作说明"
            >
              <Hand className="w-3.5 h-3.5" />
              <span className="hidden md:inline">手势说明</span>
            </button>

            <button
              type="button"
              onClick={onResetCamera}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-xl bg-[#141C19] text-[#B8B0A0] border border-white/10 hover:text-[#F4EFE6] transition-colors whitespace-nowrap shrink-0"
              title="重置 3D 观察视角"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={onToggleMusic}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] ${
                musicPlaying
                  ? 'bg-[#1D4A37]/80 text-[#E9FFF3] border-[#4CD495]/40 hover:bg-[#245942]'
                  : musicAwaitingGesture
                    ? 'bg-[#261E0D] text-[#F5D67B] border-[#D4AF37]/50 hover:border-[#D4AF37]/80'
                    : 'bg-[#141C19] text-[#B8B0A0] border-white/10 hover:text-[#F4EFE6]'
              }`}
              title={
                musicPlaying
                  ? '关闭背景音乐'
                  : musicAwaitingGesture
                    ? '点击开启循环圣诞音乐'
                    : '开启循环圣诞音乐'
              }
              aria-label={musicPlaying ? '关闭背景音乐' : '开启循环圣诞音乐'}
            >
              {musicPlaying ? (
                <Volume2 className="w-3.5 h-3.5 text-[#6EE7B7]" />
              ) : musicAwaitingGesture ? (
                <Volume2 className="w-3.5 h-3.5 text-[#F5D67B] animate-pulse" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowMusicPanel((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
                showMusicPanel || musicIsCustom
                  ? 'bg-[#261E0D] text-[#F5D67B] border-[#D4AF37]/50'
                  : 'bg-[#141C19] text-[#B8B0A0] border-white/10 hover:text-[#F4EFE6]'
              }`}
              title="上传音频或设置流媒体音乐链接"
            >
              <Music className="w-3.5 h-3.5" />
              <span className="hidden md:inline">换音乐</span>
            </button>

            <span className="hidden lg:inline-flex items-center gap-1 text-[11px] text-[#9E9689] pl-1 whitespace-nowrap">
              <Sparkles className="w-3 h-3 text-[#D4AF37]" />
              <span>拖拽旋转 · 点击照片放大</span>
            </span>
          </div>
        </div>
      )}

      {/* Make a Wish Input Bar with Inner Plain-Text 'send' Button */}
      <form
        onSubmit={handleWishSubmit}
        className="pointer-events-auto w-full max-w-[460px] flex items-center rounded-xl bg-[#09100E]/92 border border-[#FF9EB5]/35 focus-within:border-[#FFAE99]/80 px-4 py-2 shadow-[0_12px_36px_rgba(0,0,0,0.65)] transition-colors"
      >
        <input
          type="text"
          value={wishText}
          onChange={(e) => setWishText(e.target.value)}
          placeholder="Make a Wish..."
          maxLength={80}
          aria-label="Make a Wish"
          className="flex-1 bg-transparent text-sm text-[#FFF2F5] placeholder:text-[#C5B3BA]/65 focus:outline-none min-w-0"
        />
        <button
          type="submit"
          disabled={!wishText.trim()}
          className="ml-2 px-1.5 py-0.5 text-xs font-medium tracking-wider lowercase text-[#FF9EB5] hover:text-white disabled:text-[#8E7F85]/50 disabled:cursor-default transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#FFAE99]"
        >
          send
        </button>
      </form>
    </div>
  );
};
