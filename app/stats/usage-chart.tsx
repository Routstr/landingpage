import { useState } from "react";
import { formatCompactCount } from "@/lib/number-format";
import { DAY_MS, type StatsDay } from "@/lib/stats-reports";

const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const exact = new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 });

export const count = (value: number) => value < 1 ? exact.format(value) : formatCompactCount(value);
export const share = (part: number, total: number) => {
  if (!total) return "—";
  const ratio = 100 * part / total;
  return ratio > 0 && ratio < 1 ? "<1%" : Math.round(ratio) + "%";
};

/** The last day of a daily chart is yesterday, and while fewer nodes have reported it than the day
    before, it is still filling in. */
const soFar = (reporting: number[], index: number, periods: StatsDay[]) =>
  index === periods.length - 1 && index > 0 && !periods[index].period_end && reporting[index] < reporting[index - 1];

function date(period: StatsDay) {
  const start = shortDate.format(Date.parse(period.timestamp));
  if (!period.period_end) return start;
  const end = shortDate.format(Date.parse(period.period_end) - DAY_MS);
  return start === end ? start : start + " – " + end;
}

type Series = { name: string; color: string; values: number[]; total: number; rest?: boolean };
type ChartProps = {
  periods: StatsDay[];
  reporting: number[];
  heights: number[];
  total: number;
  series: Series[];
  unit: string;
  selected: string | null;
  onPick: (name: string) => void;
};

/** Scrubbing changes just the readout, never the bars or the rankings. */
function Reader({ periods, reporting, heights, total, series, unit, selected, onPick }: ChartProps) {
  const [over, setOver] = useState<number | null>(null);
  const last = periods.length - 1;
  const index = Math.min(over ?? last, last);
  const value = over === null ? total : heights[index];
  const missing = over !== null && !reporting[index];
  const title = over === null ? "Period total" : date(periods[index]);
  const reporters = reporting[index];
  const sources = `${reporters} ${reporters === 1 ? "node" : "nodes"} reported${soFar(reporting, index, periods) ? " so far" : ""}`;
  const detail = !reporters ? "No reports" : `${exact.format(heights[index])} ${unit}, ${sources}`;
  return (
    <>
      <div className="st-reader">
        {over !== null && (
          <span className="st-cursor" style={{ left: (index / periods.length) * 100 + "%", width: 100 / periods.length + "%" }} />
        )}
        <input type="range" aria-label={`Inspect ${unit} by date`} aria-valuetext={`${date(periods[index])} UTC, ${detail}`}
          min={0} max={last} value={index}
          onChange={(event) => setOver(event.currentTarget.valueAsNumber)}
          onPointerMove={(event) => {
            if (event.pointerType !== "mouse" || event.buttons) return;
            const { left, width } = event.currentTarget.getBoundingClientRect();
            setOver(Math.min(last, Math.max(0, Math.floor((event.clientX - left) * periods.length / width))));
          }}
          onPointerLeave={(event) => {
            if (event.pointerType === "mouse" && !event.currentTarget.matches(":focus-visible")) setOver(null);
          }}
          onFocus={() => setOver(index)} onBlur={() => setOver(null)}
          onKeyDown={(event) => { if (event.key === "Escape") setOver(null); }}
        />
      </div>
      <div className="st-breakdown">
        <div className="st-caption">
          <strong>{title}</strong>
          <span title={missing ? undefined : exact.format(value)}>{missing ? "No reports" : `${count(value)} ${unit}`}</span>
        </div>
        {series.map(({ name, color, values, total, rest }) => {
          const amount = over === null ? total : values[index];
          const label = <><span className="st-chip" style={{ background: color }} /><span>{name}</span>
            <b>{missing ? "—" : count(amount)}</b><span>{missing ? "—" : share(amount, value)}</span></>;
          const hint = missing ? name : `${name} · ${exact.format(amount)} ${unit}`;
          return rest ? <div key="rest" className="st-part" title={hint}>{label}</div>
            : <button key={"part:" + name} className="st-part" title={hint} type="button" aria-pressed={selected === name}
                onClick={() => onPick(name)}>{label}</button>;
        })}
        <span className="st-hint">{over === null ? "Select a name to highlight it." :
          missing ? "Missing reports are not counted as zero." : `${sources} · UTC`}</span>
      </div>
    </>
  );
}

export function UsageChart(props: ChartProps) {
  const { heights, periods, series } = props;
  const max = Math.max(...heights) || 1;
  const pow = 10 ** Math.floor(Math.log10(max));
  const step = [0.25, 0.5, 1, 2, 2.5, 5].map((m) => m * pow).find((size) => max / size <= 4) ?? pow;
  const lines: number[] = [];
  for (let line = step; line < max; line += step) lines.push(line);
  const top = Math.max((lines.at(-1) ?? 0) + step * 0.35, max * 1.06);
  const ticks = [0, Math.round((periods.length - 1) / 3), Math.round((periods.length - 1) * 2 / 3), periods.length - 1];
  return (
    <div className="st-chart">
      <div className="st-plot" aria-hidden="true">
        {lines.map((line) => <div key={line} className="st-line" style={{ bottom: 100 * line / top + "%" }}><span>{count(line)}</span></div>)}
        {heights.map((height, index) => (
          <div key={periods[index].timestamp} className="st-slot" data-missing={!props.reporting[index] || undefined}
            data-sofar={soFar(props.reporting, index, periods) || undefined}>
            <div className="st-bar" style={{ height: 100 * height / top + "%" }}>
              {series.map(({ name, color, values, rest }) => values[index] > 0 &&
                <i key={rest ? "rest" : "part:" + name} style={{ flex: values[index], background: color }} />)}
            </div>
          </div>
        ))}
        <div className="st-days">
          {ticks.map((i) => <span key={i}>{i === periods.length - 1 && !periods[i].period_end ? "Yesterday" : shortDate.format(Date.parse(periods[i].timestamp))}</span>)}
        </div>
      </div>
      <Reader {...props} />
    </div>
  );
}
