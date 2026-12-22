interface BarData {
  label: string;
  value: number | null;
  isSecondary?: boolean; // ex: comparação do ano passado, cor diferente
  unavailable?: boolean;
}

export function SimpleBarChart({
  data,
  unit,
  height = 140,
  maxOverride,
  decimals = 1,
  selectedIndex,
  onBarClick,
}: {
  data: BarData[];
  unit: string;
  height?: number;
  // Permite duas instâncias do gráfico (ex: dois períodos comparados)
  // usarem exatamente a mesma escala vertical, para que as barras sejam
  // comparáveis visualmente entre os dois gráficos.
  maxOverride?: number;
  // Casas decimais do número em cima da barra (chuva/UV: 1; AQI: 0).
  decimals?: number;
  selectedIndex?: number | null;
  onBarClick?: (index: number) => void;
}) {
  const values = data.map((d) => d.value ?? 0);
  const max = Math.max(1, maxOverride ?? Math.max(...values));
  // Muitas barras => cada uma precisa de largura mínima suficiente para
  // o rótulo rotacionado não se sobrepor ao vizinho.
  const dense = data.length > 10;
  const itemWidth = dense ? 34 : undefined;

  return (
    <div className="w-full overflow-x-auto pb-1">
      <div
        className="flex items-end gap-1"
        style={{ height: height + (dense ? 34 : 14), minWidth: dense ? data.length * itemWidth! : "100%" }}
      >
        {data.map((d, i) => {
          const pct = d.value != null ? Math.max(2, (d.value / max) * 100) : 0;
          const clickable = !!onBarClick && !d.unavailable;
          const selected = selectedIndex === i;
          const Wrapper = clickable ? "button" : "div";
          return (
            <Wrapper
              key={i}
              type={clickable ? "button" : undefined}
              onClick={clickable ? () => onBarClick!(i) : undefined}
              className={`flex flex-col items-center justify-end shrink-0 ${dense ? "" : "flex-1 min-w-0"} ${
                clickable ? "cursor-pointer" : ""
              } ${selected ? "opacity-100" : clickable ? "opacity-90 hover:opacity-100" : ""}`}
              style={{ width: dense ? itemWidth : undefined, height: "100%" }}
            >
              <div className="flex-1 w-full flex flex-col items-center justify-end" style={{ minWidth: 8 }}>
                {d.unavailable ? (
                  <div className="w-full h-1 rounded-full bg-white/10 mb-2" />
                ) : (
                  <>
                    {d.value != null && d.value > 0 && (
                      <span className="text-xs text-white/65 mb-0.5 whitespace-nowrap">
                        {d.value.toFixed(decimals)}
                      </span>
                    )}
                    <div
                      className={`grow-y w-full max-w-[26px] rounded-t-md transition-all ${
                        d.isSecondary ? "bg-white/25" : "bg-gradient-to-t from-sky-500 to-sky-300"
                      } ${selected ? "ring-2 ring-white" : ""}`}
                      style={{ height: `${pct}%` }}
                      title={d.value != null ? `${d.label}: ${d.value}${unit}` : `${d.label}: sem dado`}
                    />
                  </>
                )}
              </div>
              <span
                className={`text-xs mt-1.5 whitespace-nowrap ${selected ? "text-white font-semibold" : "text-white/65"}`}
                style={
                  dense
                    ? { transform: "rotate(-55deg)", transformOrigin: "top right", marginTop: 6 }
                    : undefined
                }
              >
                {d.label}
              </span>
            </Wrapper>
          );
        })}
      </div>
    </div>
  );
}
