import { useRef } from 'react';

// 3D card: tilts toward the pointer. Pure CSS transform, no libraries.
export default function Tilt({ children, className = '', strength = 12 }) {
  const ref = useRef(null);

  function move(e) {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty('--rx', `${(-py * strength).toFixed(2)}deg`);
    el.style.setProperty('--ry', `${(px * strength).toFixed(2)}deg`);
  }

  function reset() {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
  }

  return (
    <div ref={ref} className={`tilt3d ${className}`} onMouseMove={move} onMouseLeave={reset}>
      {children}
    </div>
  );
}
