import { useEffect, useRef } from 'react';

// Animated dynamic background: floating colour particles joined by lines, with a soft drifting glow.
// Pauses when the visitor prefers reduced motion.
export default function SiteBackground() {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const colors = ['124,58,237', '8,117,209', '232,80,162', '34,211,238', '245,158,11'];
    let w = 0;
    let h = 0;
    let raf = 0;
    let dots = [];

    function build() {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
      const count = Math.min(90, Math.floor((w * h) / 16000));
      dots = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.6,
        vy: (Math.random() - 0.5) * 0.6,
        r: 1.5 + Math.random() * 2.5,
        c: colors[Math.floor(Math.random() * colors.length)],
      }));
    }

    function draw() {
      ctx.clearRect(0, 0, w, h);
      for (const d of dots) {
        d.x += d.vx;
        d.y += d.vy;
        if (d.x < 0 || d.x > w) d.vx *= -1;
        if (d.y < 0 || d.y > h) d.vy *= -1;
      }
      for (let i = 0; i < dots.length; i += 1) {
        for (let j = i + 1; j < dots.length; j += 1) {
          const a = dots[i];
          const b = dots[j];
          const dist = Math.hypot(a.x - b.x, a.y - b.y);
          if (dist < 140) {
            ctx.strokeStyle = `rgba(${a.c},${(1 - dist / 140) * 0.25})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }
      for (const d of dots) {
        ctx.fillStyle = `rgba(${d.c},0.7)`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    }

    build();
    if (reduce) draw(); // draw once, do not animate
    else raf = requestAnimationFrame(draw);
    const onResize = () => { cancelAnimationFrame(raf); build(); if (reduce) draw(); else raf = requestAnimationFrame(draw); };
    window.addEventListener('resize', onResize);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', onResize); };
  }, []);

  return (
    <div className="site-bg" aria-hidden="true">
      <div className="site-bg-glow g1" />
      <div className="site-bg-glow g2" />
      <div className="site-bg-glow g3" />
      <canvas ref={ref} className="site-bg-canvas" />
    </div>
  );
}
