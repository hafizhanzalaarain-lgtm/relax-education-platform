// Let's English LMS logo: four tilted colour tiles with L, E, t, S and a small apostrophe.
// Pure SVG, so it stays sharp at any size and needs no image file.
export default function Logo({ size = 40, title = "Let's English LMS" }) {
  const tile = (x, y, color, letter, rotate) => (
    <g transform={`rotate(${rotate} ${x + 22} ${y + 22})`}>
      <rect x={x} y={y} width="44" height="44" rx="9" fill={color} />
      <text
        x={x + 22}
        y={y + 33}
        textAnchor="middle"
        fontFamily="Arial Black, Arial, sans-serif"
        fontWeight="900"
        fontSize="36"
        fill="#F7F7F5"
        style={{ fontStyle: letter === 'E' || letter === 'S' ? 'italic' : 'normal' }}
      >
        {letter}
      </text>
    </g>
  );

  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={title}>
      <title>{title}</title>
      {tile(4, 4, '#E0722B', 'L', -6)}
      {tile(52, 2, '#7DBE3F', 'E', 6)}
      {tile(2, 52, '#E4DE1F', 't', 4)}
      {tile(52, 52, '#1E9AC4', 'S', -5)}
      <path d="M50 46 L60 46 L56 56 Z" fill="#F7F7F5" />
    </svg>
  );
}
