import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { dimensions, layerPose, type Layer, type Project } from './model';
import { hitTest, renderProject, type ImageCache } from './renderer';

interface Props {
  project: Project;
  time: number;
  images: ImageCache;
  imageVersion?: number;
  selected?: string | null;
  thumbnail?: boolean;
  onSelect?: (id: string | null) => void;
  onChange?: (patch: Partial<Layer>, record: boolean) => void;
  onPause?: () => void;
  onError?: (message: string) => void;
}

export function CanvasPreview({ project, time, images, imageVersion, selected, thumbnail, onSelect, onChange, onPause, onError }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ id: string; x: number; y: number; originX: number; originY: number; moved: boolean } | null>(null);
  const size = dimensions(project.ratio, thumbnail ? 480 : 1080);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    try {
      renderProject(ctx, project, time, images);
      const layer = project.layers.find(l => l.id === selected && l.visible);
      if (layer && !thumbnail) {
        const pose = layerPose(layer, time, project.duration);
        ctx.save();
        ctx.translate(pose.x * canvas.width, pose.y * canvas.height);
        ctx.rotate(pose.rotation * Math.PI / 180);
        const w = layer.width * canvas.width * pose.scale;
        const h = layer.height * canvas.height * pose.scale;
        ctx.strokeStyle = '#52704e';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 5]);
        ctx.strokeRect(-w / 2 - 5, -h / 2 - 5, w + 10, h + 10);
        ctx.setLineDash([]);
        for (const x of [-w / 2 - 5, w / 2 + 5]) for (const y of [-h / 2 - 5, h / 2 + 5]) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x - 4, y - 4, 8, 8);
          ctx.strokeRect(x - 4, y - 4, 8, 8);
        }
        ctx.restore();
      }
    } catch (error) {
      onError?.(error instanceof Error ? error.message : 'The canvas could not be rendered.');
    }
  }, [project, time, images, imageVersion, selected, thumbnail, onError]);

  function point(event: PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height };
  }

  function pointerDown(event: PointerEvent<HTMLCanvasElement>) {
    if (thumbnail || !onSelect) return;
    const p = point(event);
    const layer = [...project.layers].reverse().find(l => hitTest(l, project, time, p.x, p.y, size.width / size.height));
    onPause?.();
    onSelect(layer?.id ?? null);
    event.currentTarget.focus();
    if (layer) {
      drag.current = { id: layer.id, x: layer.x, y: layer.y, originX: p.x, originY: p.y, moved: false };
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  }

  function pointerMove(event: PointerEvent<HTMLCanvasElement>) {
    if (!drag.current || !onChange) return;
    const p = point(event);
    const current = drag.current;
    const dx = p.x - current.originX;
    const dy = p.y - current.originY;
    if (!current.moved && Math.abs(dx) + Math.abs(dy) < 0.002) return;
    onChange({
      x: Math.max(-0.5, Math.min(1.5, current.x + dx)),
      y: Math.max(-0.5, Math.min(1.5, current.y + dy)),
    }, !current.moved);
    current.moved = true;
  }

  function keyDown(event: KeyboardEvent<HTMLCanvasElement>) {
    const layer = project.layers.find(l => l.id === selected);
    if (!layer || !onChange) return;
    const step = event.shiftKey ? 0.01 : 0.002;
    const movements: Record<string, Partial<Layer>> = {
      ArrowLeft: { x: Math.max(-0.5, layer.x - step) }, ArrowRight: { x: Math.min(1.5, layer.x + step) },
      ArrowUp: { y: Math.max(-0.5, layer.y - step) }, ArrowDown: { y: Math.min(1.5, layer.y + step) },
    };
    if (movements[event.key]) {
      event.preventDefault();
      onPause?.();
      onChange(movements[event.key], true);
    }
  }

  return <canvas
    ref={ref} width={size.width} height={size.height}
    className={thumbnail ? 'thumbnail-canvas' : 'composition-canvas'}
    aria-label={thumbnail ? `${project.name} scene preview` : 'Composition preview. Click a layer to select it, drag to position, or use arrow keys to nudge.'}
    tabIndex={thumbnail ? undefined : 0}
    onPointerDown={pointerDown} onPointerMove={pointerMove}
    onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
    onKeyDown={keyDown}
  />;
}
