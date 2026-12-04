import { useEffect, useRef } from 'react';

// Shared whiteboard. Strokes use coordinates from 0 to 1, so every screen draws the same picture.
export default function Whiteboard({ strokes, onStroke, color = '#0F4C5C', width = 4, readOnly = false }) {
  const canvasRef = useRef(null);
  const drawing = useRef(null); // current stroke while the pointer is down
  const last = useRef(null);

  // Redraw everything whenever the stroke list or the canvas size changes.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#FCFBF8';
      ctx.fillRect(0, 0, rect.width, rect.height);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const s of strokes) {
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.width;
        ctx.beginPath();
        s.points.forEach(([x, y], i) => {
          const px = x * rect.width;
          const py = y * rect.height;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
      }
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [strokes]);

  function point(e) {
    const rect = canvasRef.current.getBoundingClientRect();
    return [(e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height];
  }

  function down(e) {
    if (readOnly) return;
    canvasRef.current.setPointerCapture(e.pointerId);
    drawing.current = { color, width, points: [point(e)] };
    last.current = drawing.current.points[0];
  }

  function move(e) {
    if (!drawing.current) return;
    const p = point(e);
    drawing.current.points.push(p);
    // Live preview of the stroke being drawn.
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const rect = canvas.getBoundingClientRect();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(last.current[0] * rect.width, last.current[1] * rect.height);
    ctx.lineTo(p[0] * rect.width, p[1] * rect.height);
    ctx.stroke();
    last.current = p;
  }

  function up() {
    if (!drawing.current) return;
    const stroke = drawing.current;
    drawing.current = null;
    if (stroke.points.length > 1) onStroke?.(stroke);
  }

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerLeave={up}
      style={{ width: '100%', height: '100%', display: 'block', touchAction: 'none', cursor: readOnly ? 'default' : 'crosshair' }}
    />
  );
}
