import { useCallback, useEffect, useRef, useState } from 'react';

type Props = {
  before: string;
  after: string;
  beforeLabel?: string;
  afterLabel?: string;
  afterBackground?: 'plain' | 'checker';
  afterBgColor?: string;
};

export function ImageCompare({
  before,
  after,
  beforeLabel = '原图',
  afterLabel = '处理后',
  afterBackground = 'plain',
  afterBgColor,
}: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const [position, setPosition] = useState(52);

  const updateFromClientX = useCallback((clientX: number) => {
    const rect = boxRef.current?.getBoundingClientRect();
    if (!rect) return;
    const ratio = ((clientX - rect.left) / rect.width) * 100;
    setPosition(Math.min(100, Math.max(0, ratio)));
  }, []);

  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      if (draggingRef.current) updateFromClientX(event.clientX);
    };
    const onUp = () => {
      draggingRef.current = false;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [updateFromClientX]);

  return (
    <div className="img-compare">
      <div
        ref={boxRef}
        className="img-compare-box"
        onPointerDown={(event) => {
          draggingRef.current = true;
          updateFromClientX(event.clientX);
        }}
      >
        <img src={before} alt={beforeLabel} draggable={false} />
        <div
          className={`img-compare-after${afterBackground === 'checker' ? ' checker' : ''}`}
          style={{
            clipPath: `inset(0 0 0 ${position}%)`,
            backgroundColor: afterBackground === 'plain' ? (afterBgColor ?? '#ffffff') : undefined,
          }}
        >
          <img src={after} alt={afterLabel} draggable={false} />
        </div>

        <div className="img-compare-line" style={{ left: `${position}%` }}>
          <span />
          <b>⇄</b>
        </div>

        <span className="img-compare-label before">{beforeLabel}</span>
        <span className="img-compare-label after">{afterLabel}</span>
      </div>
      <p className="img-compare-hint">拖动中间的滑块对比前后效果</p>
    </div>
  );
}
