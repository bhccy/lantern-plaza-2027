import { useCallback, useRef, useState } from 'react';

interface Props {
  onChange: (x: number, y: number) => void;
}

/** 모바일 가상 조이스틱 — 터치 드래그 비율(0~1)만큼 속도 */
export function Joystick({ onChange }: Props) {
  const baseRef = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const activeId = useRef<number | null>(null);

  const update = useCallback(
    (clientX: number, clientY: number) => {
      const el = baseRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const radius = rect.width / 2;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(1, dist / radius);
      const nx = dist === 0 ? 0 : (dx / dist) * clamped;
      const ny = dist === 0 ? 0 : (dy / dist) * clamped;
      setKnob({ x: nx * radius * 0.55, y: ny * radius * 0.55 });
      onChange(nx, ny);
    },
    [onChange],
  );

  const end = useCallback(() => {
    activeId.current = null;
    setKnob({ x: 0, y: 0 });
    onChange(0, 0);
  }, [onChange]);

  return (
    <div
      ref={baseRef}
      className="joystick"
      role="application"
      aria-label="이동 조이스틱"
      onPointerDown={(e) => {
        activeId.current = e.pointerId;
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        update(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (activeId.current !== e.pointerId) return;
        update(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (activeId.current !== e.pointerId) return;
        end();
      }}
      onPointerCancel={end}
      onPointerLeave={(e) => {
        if (activeId.current === e.pointerId) end();
      }}
    >
      <div className="joystick-ring" />
      <div className="joystick-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  );
}
