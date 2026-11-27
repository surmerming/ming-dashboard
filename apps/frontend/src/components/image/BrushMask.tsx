import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

interface Stroke {
  size: number;
  erase: boolean;
  points: Array<{ x: number; y: number }>;
}

export interface BrushMaskHandle {
  exportMask: () => Promise<Blob | null>;
  hasInk: () => boolean;
  clear: () => void;
}

type Props = {
  src: string;
  defaultSize?: number;
};

export const BrushMask = forwardRef<BrushMaskHandle, Props>(function BrushMask({ src, defaultSize = 26 }, ref) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<Stroke[]>([]);
  const currentRef = useRef<Stroke | null>(null);
  const [brush, setBrush] = useState(defaultSize);
  const [erase, setErase] = useState(false);
  const [strokeCount, setStrokeCount] = useState(0);

  const paintStroke = useCallback((stroke: Stroke) => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    context.save();
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.lineWidth = stroke.size;
    context.globalCompositeOperation = stroke.erase ? 'destination-out' : 'source-over';
    context.strokeStyle = '#ffffff';
    const points = stroke.points;
    if (points.length === 1) {
      context.beginPath();
      context.arc(points[0].x, points[0].y, stroke.size / 2, 0, Math.PI * 2);
      context.fillStyle = '#ffffff';
      context.fill();
    } else {
      context.beginPath();
      context.moveTo(points[0].x, points[0].y);
      for (let index = 1; index < points.length; index += 1) {
        context.lineTo(points[index].x, points[index].y);
      }
      context.stroke();
    }
    context.restore();
  }, []);

  const redrawAll = useCallback(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    strokesRef.current.forEach(paintStroke);
  }, [paintStroke]);

  const setupCanvas = useCallback(() => {
    const img = imgRef.current;
    const canvas = canvasRef.current;
    if (!img || !canvas) return;
    const width = img.naturalWidth;
    const height = img.naturalHeight;
    if (width && height && (canvas.width !== width || canvas.height !== height)) {
      canvas.width = width;
      canvas.height = height;
      strokesRef.current = [];
      setStrokeCount(0);
    }
  }, []);

  useEffect(() => {
    strokesRef.current = [];
    setStrokeCount(0);
    const img = imgRef.current;
    if (img?.complete) setupCanvas();
  }, [src, setupCanvas]);

  useImperativeHandle(
    ref,
    () => ({
      hasInk: () => strokesRef.current.some((stroke) => !stroke.erase) && strokeCount > 0,
      clear: () => {
        strokesRef.current = [];
        setStrokeCount(0);
        redrawAll();
      },
      exportMask: async () => {
        const canvas = canvasRef.current;
        if (!canvas || strokesRef.current.length === 0) return null;
        const output = document.createElement('canvas');
        output.width = canvas.width;
        output.height = canvas.height;
        const context = output.getContext('2d');
        if (!context) return null;
        context.fillStyle = '#000000';
        context.fillRect(0, 0, output.width, output.height);
        context.drawImage(canvas, 0, 0);
        return await new Promise<Blob | null>((resolve) => output.toBlob((blob) => resolve(blob), 'image/png'));
      },
    }),
    [redrawAll, strokeCount],
  );

  const toImagePoint = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scale = canvas.width / rect.width;
    const stroke: Stroke = { size: brush * scale, erase, points: [toImagePoint(event)] };
    currentRef.current = stroke;
    strokesRef.current = [...strokesRef.current, stroke];
    paintStroke(stroke);
    setStrokeCount(strokesRef.current.length);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const stroke = currentRef.current;
    if (!stroke) return;
    const point = toImagePoint(event);
    const last = stroke.points[stroke.points.length - 1];
    if (Math.hypot(point.x - last.x, point.y - last.y) < 1.5) return;
    stroke.points.push(point);
    paintStroke({ ...stroke, points: [last, point] });
  };

  const endStroke = () => {
    currentRef.current = null;
  };

  const undo = () => {
    strokesRef.current = strokesRef.current.slice(0, -1);
    setStrokeCount(strokesRef.current.length);
    redrawAll();
  };

  const clear = () => {
    strokesRef.current = [];
    setStrokeCount(0);
    redrawAll();
  };

  return (
    <div className="img-mask">
      <div className="img-mask-toolbar">
        <div className="img-mask-group">
          <button className={`img-mask-mode${erase ? '' : ' on'}`} onClick={() => setErase(false)}>
            画笔
          </button>
          <button className={`img-mask-mode${erase ? ' on' : ''}`} onClick={() => setErase(true)}>
            橡皮
          </button>
        </div>
        <div className="img-mask-range">
          <span>粗细</span>
          <input type="range" min={6} max={90} value={brush} onChange={(event) => setBrush(Number(event.target.value))} />
          <b>{brush}</b>
        </div>
        <button className="img-mask-btn" onClick={undo} disabled={strokeCount === 0}>
          撤销
        </button>
        <button className="img-mask-btn danger" onClick={clear} disabled={strokeCount === 0}>
          清空
        </button>
      </div>

      <div className="img-mask-stage">
        <div className="img-mask-wrap">
          <img ref={imgRef} src={src} alt="待处理图片" onLoad={setupCanvas} draggable={false} />
          <canvas
            ref={canvasRef}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endStroke}
            onPointerCancel={endStroke}
          />
        </div>
      </div>
      <p className="img-mask-hint">用画笔涂满水印区域（稍微多覆盖 2~3 像素），涂得越准修复越自然</p>
    </div>
  );
});
