function degreesToCardinal(deg: number): string {
  const dirs = ["N", "NE", "L", "SE", "S", "SO", "O", "NO"];
  return dirs[Math.round(deg / 45) % 8];
}

export function WindCompassCard({
  windSpeed,
  windDirection,
}: {
  windSpeed: number;
  windDirection: number;
}) {
  return (
    <div className="px-5 mt-5">
      <div className="glass rounded-3xl p-4 flex flex-col items-center text-center">
        <p className="text-xs font-semibold text-white/65 uppercase tracking-wide mb-3">Vento</p>

        <svg viewBox="0 0 80 80" className="w-20 h-20" aria-hidden="true">
          <circle cx="40" cy="40" r="36" fill="none" stroke="currentColor" strokeOpacity="0.15" strokeWidth="1.5" />
          <text x="40" y="14" textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor" fillOpacity="0.75">N</text>
          <text x="40" y="72" textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor" fillOpacity="0.75">S</text>
          <text x="10" y="43" textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor" fillOpacity="0.75">O</text>
          <text x="70" y="43" textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor" fillOpacity="0.75">L</text>
          <g transform={`rotate(${windDirection}, 40, 40)`} className="text-sky-300">
            {/* A agulha balança em torno da direção real. */}
            <g className="sway">
              <line x1="40" y1="40" x2="40" y2="12" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
              <polygon points="40,8 35,18 45,18" fill="currentColor" />
            </g>
          </g>
          <circle cx="40" cy="40" r="3" fill="currentColor" />
        </svg>

        <p className="text-2xl font-thin mt-2">
          {Math.round(windSpeed)} <span className="text-sm text-white/65">km/h</span>
        </p>
        <p className="text-xs text-white/60">
          Direção {degreesToCardinal(windDirection)} ({Math.round(windDirection)}°)
        </p>
      </div>
    </div>
  );
}
