import React, { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, Move } from 'lucide-react';
import type {
  PageElement,
  PhotoAsset,
  PhotoBoxElement,
  RectInches,
  TextBoxElement,
} from '../uiTypes';
import { resolveCoverFontStack } from '../lib/coverStudioEngine';
import { useDevLayoutPrefs } from '../lib/devLayoutPrefs';

export interface CoverManualFrontPanelProps {
  elements: PageElement[];
  trimWidthIn: number;
  trimHeightIn: number;
  widthPx: number;
  heightPx: number;
  backgroundColor: string;
  textColor: string;
  photoMap: Map<string, PhotoAsset>;
  interactive?: boolean;
  selectedElementId?: string | null;
  onSelectElement?: (id: string | null) => void;
  onUpdateElement?: (
    elementId: string,
    patch: Partial<PhotoBoxElement> | Partial<TextBoxElement>
  ) => void;
  onDropPhoto?: (elementId: string, photoId: string) => void;
  /** When true, renders transparently over an underlying Studio or backdrop cover with pointer-events pass-through outside elements */
  overlayMode?: boolean;
  testId?: string;
}

type CornerHandle = 'nw' | 'ne' | 'sw' | 'se';

export const CoverManualFrontPanel: React.FC<CoverManualFrontPanelProps> = ({
  elements,
  trimWidthIn,
  trimHeightIn,
  widthPx,
  heightPx,
  backgroundColor,
  textColor,
  photoMap,
  interactive = true,
  selectedElementId = null,
  onSelectElement,
  onUpdateElement,
  onDropPhoto,
  overlayMode = false,
  testId,
}) => {
  const [hoverBoxId, setHoverBoxId] = useState<string | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [devLayoutPrefs] = useDevLayoutPrefs();
  const isSingleClickMode = devLayoutPrefs.textBoxEditMode === 'single-click';
  const wasTextSelectedBeforeDownRef = useRef<string | null>(null);
  const dragMovedRef = useRef(false);
  const ppiX = widthPx / trimWidthIn;
  const ppiY = heightPx / trimHeightIn;
  const ppi = Math.min(ppiX, ppiY);

  useEffect(() => {
    if (editingTextId && selectedElementId !== editingTextId) {
      setEditingTextId(null);
    }
  }, [selectedElementId, editingTextId]);

  const dragRef = useRef<{
    elementId: string;
    kind: 'move' | 'resize';
    corner?: CornerHandle;
    startClientX: number;
    startClientY: number;
    startRect: RectInches;
  } | null>(null);

  const startPointerAction = (
    e: React.PointerEvent,
    el: PageElement,
    kind: 'move' | 'resize',
    corner?: CornerHandle
  ) => {
    if (!interactive || !onUpdateElement) return;
    if (el.locked) return;
    e.stopPropagation();
    e.preventDefault();
    onSelectElement?.(el.id);

    dragRef.current = {
      elementId: el.id,
      kind,
      corner,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startRect: { ...el.rect },
    };

    const onMove = (ev: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const dxPx = ev.clientX - drag.startClientX;
      const dyPx = ev.clientY - drag.startClientY;
      if (Math.hypot(dxPx, dyPx) > 4) {
        dragMovedRef.current = true;
      }
      const dxIn = dxPx / ppiX;
      const dyIn = dyPx / ppiY;
      const r = drag.startRect;
      let next: RectInches = { ...r };

      if (drag.kind === 'move') {
        next = {
          ...r,
          x: Number(Math.max(-0.25, Math.min(trimWidthIn - 0.3, r.x + dxIn)).toFixed(3)),
          y: Number(Math.max(-0.25, Math.min(trimHeightIn - 0.3, r.y + dyIn)).toFixed(3)),
        };
      } else if (drag.kind === 'resize' && drag.corner) {
        const minW = 0.45;
        const minH = el.type === 'text' ? 0.3 : 0.45;
        let { x, y, width, height } = r;
        if (drag.corner.includes('e')) {
          width = Math.max(minW, r.width + dxIn);
        }
        if (drag.corner.includes('s')) {
          height = Math.max(minH, r.height + dyIn);
        }
        if (drag.corner.includes('w')) {
          const nw = Math.max(minW, r.width - dxIn);
          x = r.x + (r.width - nw);
          width = nw;
        }
        if (drag.corner.includes('n')) {
          const nh = Math.max(minH, r.height - dyIn);
          y = r.y + (r.height - nh);
          height = nh;
        }
        next = {
          x: Number(x.toFixed(3)),
          y: Number(y.toFixed(3)),
          width: Number(width.toFixed(3)),
          height: Number(height.toFixed(3)),
        };
      }

      onUpdateElement(drag.elementId, { rect: next });
    };

    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div
      data-testid={testId ?? (interactive ? 'cover-manual-front-panel' : 'cover-manual-preview')}
      onClick={(e) => {
        if (!interactive || overlayMode) return;
        if (e.target === e.currentTarget) {
          setEditingTextId(null);
          onSelectElement?.(null);
        }
      }}
      className={`${overlayMode ? 'absolute inset-0 pointer-events-none z-25' : 'relative'} overflow-hidden select-none`}
      style={{
        width: widthPx,
        height: heightPx,
        backgroundColor: overlayMode ? 'transparent' : backgroundColor,
        color: textColor,
      }}
    >
      {!overlayMode && elements.length === 0 && interactive && (
        <div className="absolute inset-4 border border-dashed border-white/30 rounded flex flex-col items-center justify-center text-center px-4 pointer-events-none">
          <span className="text-xs font-medium opacity-80">Manual Cover Canvas</span>
          <span className="text-[10px] opacity-60 mt-0.5">
            Pick a Cover Template in Layout or add Photo / Text boxes above
          </span>
        </div>
      )}

      {elements.map((el) => {
        const left = el.rect.x * ppiX;
        const top = el.rect.y * ppiY;
        const w = el.rect.width * ppiX;
        const h = el.rect.height * ppiY;
        const isSelected = interactive && selectedElementId === el.id;

        if (el.type === 'photo') {
          const photo = el.photoId ? photoMap.get(el.photoId) ?? null : null;
          const borderPx = Math.max(0, (el.borderWidthIn || 0) * ppi);
          const radiusPx = Math.max(0, (el.cornerRadiusIn || 0) * ppi);
          return (
            <div
              key={el.id}
              data-testid={`cover-photo-box-${el.id}`}
              onClick={(e) => {
                if (!interactive) return;
                e.stopPropagation();
                setEditingTextId(null);
                onSelectElement?.(el.id);
              }}
              onPointerDown={(e) => startPointerAction(e, el, 'move')}
              onDragOver={(e) => {
                if (!interactive) return;
                e.preventDefault();
                e.stopPropagation();
                setHoverBoxId(el.id);
              }}
              onDragLeave={() => setHoverBoxId(null)}
              onDrop={(e) => {
                if (!interactive) return;
                e.preventDefault();
                e.stopPropagation();
                setHoverBoxId(null);
                const pid =
                  e.dataTransfer.getData('application/x-luster-photo-id') ||
                  e.dataTransfer.getData('text/plain');
                if (pid && photoMap.has(pid)) {
                  onDropPhoto?.(el.id, pid);
                }
              }}
              style={{
                left,
                top,
                width: w,
                height: h,
                border: borderPx > 0 ? `${borderPx}px solid ${el.borderColor || '#FFFFFF'}` : undefined,
                borderRadius: radiusPx > 0 ? `${radiusPx}px` : undefined,
              }}
              className={`absolute overflow-hidden ${overlayMode ? 'pointer-events-auto' : ''} ${
                interactive ? 'cursor-move' : ''
              } ${
                hoverBoxId === el.id
                  ? 'ring-2 ring-amber-400'
                  : isSelected
                  ? 'ring-2 ring-amber-500 z-20'
                  : 'z-10'
              }`}
            >
              {photo ? (
                <img
                  src={photo.previewSrc || photo.src}
                  alt={photo.filename}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className="w-full h-full object-cover pointer-events-none"
                  style={{
                    objectPosition: `${50 + (el.panX || 0)}% ${50 + (el.panY || 0)}%`,
                    transform:
                      el.zoom !== 1 || el.rotation !== 0
                        ? `scale(${el.zoom || 1}) rotate(${el.rotation || 0}deg)`
                        : undefined,
                  }}
                />
              ) : (
                <div className="w-full h-full bg-white/10 border border-dashed border-white/35 flex flex-col items-center justify-center gap-1 text-white/75 pointer-events-none">
                  <ImageIcon className="w-4 h-4 opacity-70" />
                  {interactive && <span className="text-[10px]">Drop photo here</span>}
                </div>
              )}

              {isSelected &&
                (['nw', 'ne', 'sw', 'se'] as CornerHandle[]).map((corner) => (
                  <div
                    key={corner}
                    onClick={(e) => e.stopPropagation()}
                    onPointerDown={(e) => startPointerAction(e, el, 'resize', corner)}
                    className={`absolute w-2.5 h-2.5 bg-white border-2 border-amber-600 rounded-[2px] z-30 ${
                      corner === 'nw'
                        ? 'top-0 left-0 cursor-nwse-resize'
                        : corner === 'ne'
                        ? 'top-0 right-0 cursor-nesw-resize'
                        : corner === 'sw'
                        ? 'bottom-0 left-0 cursor-nesw-resize'
                        : 'bottom-0 right-0 cursor-nwse-resize'
                    }`}
                  />
                ))}
            </div>
          );
        }

        // Text Box Element
        const fontPx = Math.max(7, (el.fontSizePt / 72) * ppi);
        const isEditing = interactive && editingTextId === el.id;
        const showPlaceholder = interactive && !el.content && Boolean(el.placeholder);
        const bgOpacity = el.backgroundOpacity ?? 0;
        const padPx = Math.max(2, (el.paddingIn ?? 0.06) * ppi);
        const fontCss = resolveCoverFontStack(el.fontFamily, 'Georgia, serif');

        return (
          <div
            key={el.id}
            data-testid={`cover-text-box-${el.id}`}
            data-editing={isEditing ? 'true' : 'false'}
            onPointerDown={(e) => {
              if (!interactive || isEditing) {
                if (interactive) e.stopPropagation();
                return;
              }
              wasTextSelectedBeforeDownRef.current = isSelected ? el.id : null;
              dragMovedRef.current = false;
              // In single-click-to-type mode, never initiate move on an unselected click to avoid accidental drags
              if (isSingleClickMode && !isSelected) {
                e.stopPropagation();
                return;
              }
              startPointerAction(e, el, 'move');
            }}
            onClick={(e) => {
              if (!interactive) return;
              e.stopPropagation();
              const wasMoved = dragMovedRef.current;
              dragMovedRef.current = false;
              const wasAlreadySelected = wasTextSelectedBeforeDownRef.current === el.id;
              wasTextSelectedBeforeDownRef.current = null;
              onSelectElement?.(el.id);
              if (wasMoved || el.locked) return;
              if (isSingleClickMode || wasAlreadySelected) {
                setEditingTextId(el.id);
              }
            }}
            style={{
              left,
              top,
              width: w,
              height: h,
              padding: `${padPx}px`,
              backgroundColor:
                el.backgroundColor && bgOpacity > 0
                  ? `${el.backgroundColor}${Math.round(bgOpacity * 255)
                      .toString(16)
                      .padStart(2, '0')}`
                  : undefined,
            }}
            className={`absolute flex items-center ${overlayMode ? 'pointer-events-auto' : ''} ${
              interactive
                ? isEditing
                  ? 'cursor-text'
                  : isSelected && !el.locked
                  ? 'cursor-move'
                  : isSingleClickMode
                  ? 'cursor-text'
                  : 'cursor-pointer'
                : ''
            } ${isSelected ? 'ring-2 ring-amber-500 z-30' : 'z-20'}`}
          >
            {isEditing ? (
              <textarea
                autoFocus
                aria-label="Cover text box editor"
                value={el.content}
                placeholder={el.placeholder}
                onBlur={() => setEditingTextId(null)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    setEditingTextId(null);
                  }
                }}
                onChange={(e) => onUpdateElement?.(el.id, { content: e.target.value })}
                className="w-full h-full bg-transparent resize-none outline-none leading-tight"
                style={{
                  fontFamily: fontCss,
                  fontSize: `${fontPx}px`,
                  fontWeight: el.bold ? 700 : 400,
                  fontStyle: el.italic ? 'italic' : 'normal',
                  textDecoration: el.underline ? 'underline' : 'none',
                  textAlign: el.align,
                  color: el.color || textColor,
                }}
              />
            ) : (
              <div
                className="w-full leading-tight break-words whitespace-pre-wrap"
                style={{
                  fontFamily: fontCss,
                  fontSize: `${fontPx}px`,
                  fontWeight: el.bold ? 700 : 400,
                  fontStyle: el.italic ? 'italic' : 'normal',
                  textDecoration: el.underline ? 'underline' : 'none',
                  textAlign: el.align,
                  color: el.color || textColor,
                  opacity: showPlaceholder ? 0.5 : 1,
                }}
              >
                {el.content || (showPlaceholder ? el.placeholder : '')}
              </div>
            )}

            {isSelected && !isEditing && !el.locked && (
              <div
                data-testid="cover-textbox-click-to-type-tip"
                className="absolute bottom-1 right-1 z-30 max-w-[calc(100%-8px)] truncate px-1.5 py-0.5 rounded bg-amber-900/85 text-amber-50 text-[9px] font-medium tracking-wide pointer-events-none select-none shadow-xs"
              >
                {isSingleClickMode ? 'Click to type' : 'Click again to type'}
              </div>
            )}

            {isSelected && isEditing && isSingleClickMode && !el.locked && (
              <button
                type="button"
                data-testid="cover-textbox-switch-move-resize"
                aria-label="Switch to move and resize controls"
                title="Switch to move & resize controls (or press Esc)"
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setEditingTextId(null);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  setEditingTextId(null);
                }}
                className="absolute -top-6 right-0 z-50 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-700 hover:bg-amber-800 text-white text-[10px] font-medium shadow-sm cursor-pointer"
              >
                <Move className="w-3 h-3" />
                Move / Resize
              </button>
            )}

            {isSelected && !isEditing && !el.locked && (
              <>
                <div
                  aria-hidden="true"
                  onPointerDown={(e) => {
                    wasTextSelectedBeforeDownRef.current = null;
                    dragMovedRef.current = false;
                    startPointerAction(e, el, 'move');
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute -top-1 left-2 right-2 h-2 z-35 cursor-move"
                />
                <div
                  aria-hidden="true"
                  onPointerDown={(e) => {
                    wasTextSelectedBeforeDownRef.current = null;
                    dragMovedRef.current = false;
                    startPointerAction(e, el, 'move');
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute -bottom-1 left-2 right-2 h-2 z-35 cursor-move"
                />
                <div
                  aria-hidden="true"
                  onPointerDown={(e) => {
                    wasTextSelectedBeforeDownRef.current = null;
                    dragMovedRef.current = false;
                    startPointerAction(e, el, 'move');
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute top-2 bottom-2 -left-1 w-2 z-35 cursor-move"
                />
                <div
                  aria-hidden="true"
                  onPointerDown={(e) => {
                    wasTextSelectedBeforeDownRef.current = null;
                    dragMovedRef.current = false;
                    startPointerAction(e, el, 'move');
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute top-2 bottom-2 -right-1 w-2 z-35 cursor-move"
                />
                {(['nw', 'ne', 'sw', 'se'] as CornerHandle[]).map((corner) => (
                  <div
                    key={corner}
                    onPointerDown={(e) => {
                      wasTextSelectedBeforeDownRef.current = null;
                      dragMovedRef.current = false;
                      startPointerAction(e, el, 'resize', corner);
                    }}
                    onClick={(e) => e.stopPropagation()}
                    className={`absolute w-3 h-3 bg-white border-2 border-amber-600 rounded-full z-40 shadow-xs hover:scale-125 transition-transform ${
                      corner === 'nw'
                        ? '-top-1 -left-1 cursor-nwse-resize'
                        : corner === 'ne'
                        ? '-top-1 -right-1 cursor-nesw-resize'
                        : corner === 'sw'
                        ? '-bottom-1 -left-1 cursor-nesw-resize'
                        : '-bottom-1 -right-1 cursor-nwse-resize'
                    }`}
                  />
                ))}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
};
