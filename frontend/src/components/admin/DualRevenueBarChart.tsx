import React, { useMemo, useState } from 'react';
import {
  buildDualChartSeries,
  type ChartBarDatum,
  type DailyDualPoint,
} from '../../utils/qtvBillingHelpers';

interface DualRevenueBarChartProps {
  series: readonly DailyDualPoint[];
  channel: 'real' | 'demo';
  onChannelChange?: (next: 'real' | 'demo') => void;
  compact?: boolean;
  title?: string;
}

function formatCompactVnd(value: number): string {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}T`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}Tr`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}K`;
  return String(value);
}

function formatFullVnd(value: number): string {
  return Number(value || 0).toLocaleString('vi-VN') + ' ₫';
}

/**
 * Biểu đồ cột SVG/CSS thuần (0 thư viện ngoài) hiển thị chuỗi thời gian Doanh thu Thực vs Hoạt động Demo
 * theo múi giờ Asia/Ho_Chi_Minh, tự động gom ngày/tuần/tháng và bảo đảm tương phản Light/Dark.
 */
export const DualRevenueBarChart: React.FC<DualRevenueBarChartProps> = ({
  series,
  channel,
  onChannelChange,
  compact = false,
  title,
}) => {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const summary = useMemo(() => buildDualChartSeries(series, channel), [series, channel]);
  const activeBar: ChartBarDatum | null = useMemo(() => {
    if (!hoveredKey) return null;
    return summary.bars.find((b) => b.key === hoveredKey) ?? null;
  }, [summary.bars, hoveredKey]);

  const granularityLabel =
    summary.granularity === 'day'
      ? 'Theo ngày'
      : summary.granularity === 'week'
        ? 'Gộp theo tuần (7 ngày)'
        : 'Gộp theo tháng';

  const isReal = channel === 'real';
  const barFill = isReal ? '#10b981' : '#06b6d4';
  const barFillHover = isReal ? '#34d399' : '#22d3ee';
  const svgHeight = compact ? 132 : 176;
  const chartTop = 12;
  const chartBottom = svgHeight - 24;
  const plotHeight = chartBottom - chartTop;
  const barCount = Math.max(1, summary.bars.length);
  const svgWidth = Math.max(460, barCount * 22);
  const slotWidth = svgWidth / barCount;
  const barWidth = Math.max(6, Math.min(28, slotWidth * 0.64));
  const labelStride = barCount <= 12 ? 1 : barCount <= 24 ? 2 : Math.ceil(barCount / 10);

  return (
    <div className="qtv-sys-card-alt rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h5 className="qtv-sys-text-primary font-bold text-xs sm:text-sm">
            {title || (isReal ? 'Biểu đồ Doanh thu Thực thu (Paid · Asia/Ho_Chi_Minh)' : 'Biểu đồ Giá trị & Lượt nâng cấp Demo (Sandbox · Asia/Ho_Chi_Minh)')}
          </h5>
          <p className="qtv-sys-text-muted text-[11px] mt-0.5">
            {granularityLabel} · Tổng kỳ:{' '}
            <strong className="qtv-sys-text-primary">{formatFullVnd(summary.totalAmountVnd)}</strong> ({summary.totalCount} giao dịch hoàn tất · {summary.activeDays} ngày phát sinh)
          </p>
        </div>

        {onChannelChange && (
          <div className="inline-flex rounded-lg border border-[var(--sys-border)] p-0.5 gap-0.5">
            <button
              type="button"
              onClick={() => onChannelChange('demo')}
              className={`qtv-sys-btn rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition ${
                !isReal ? 'bg-indigo-600 text-white' : 'qtv-sys-text-secondary hover:opacity-80'
              }`}
            >
              Hoạt động Demo
            </button>
            <button
              type="button"
              onClick={() => onChannelChange('real')}
              className={`qtv-sys-btn rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition ${
                isReal ? 'bg-emerald-700 text-white' : 'qtv-sys-text-secondary hover:opacity-80'
              }`}
            >
              Doanh thu Thực
            </button>
          </div>
        )}
      </div>

      {/* Interactive readout bar */}
      <div className="min-h-[24px] flex flex-wrap items-center justify-between gap-2 text-[11px] px-2.5 py-1 rounded-lg border border-[var(--sys-border)] qtv-sys-card">
        {activeBar ? (
          <>
            <span className="qtv-sys-text-secondary font-semibold">Mốc: {activeBar.tooltipRange}</span>
            <span className="qtv-sys-text-primary font-bold">
              {formatFullVnd(activeBar.amountVnd)} · {activeBar.count} hoàn tất
              {!isReal && activeBar.pendingCount > 0 ? ` · ${activeBar.pendingCount} chờ quét` : ''}
            </span>
          </>
        ) : (
          <span className="qtv-sys-text-muted">
            Di chuột hoặc chạm vào từng cột để xem chi tiết số tiền và số lượng giao dịch theo mốc thời gian.
          </span>
        )}
      </div>

      {summary.bars.length === 0 ? (
        <div className="py-8 text-center text-xs qtv-sys-text-muted">
          Không có dữ liệu chuỗi thời gian trong khoảng ngày đã chọn.
        </div>
      ) : summary.maxAmountVnd === 0 ? (
        <div className="py-6 px-3 text-center text-xs qtv-sys-text-muted rounded-lg border border-dashed border-[var(--sys-border)]">
          {isReal
            ? 'Chưa phát sinh giao dịch thu tiền thật (Paid) trong kỳ này. Chuyển sang "Hoạt động Demo" để xem lưu lượng nâng VIP mô phỏng.'
            : 'Chưa có lượt nâng cấp VIP Demo hoàn tất trong khoảng thời gian đã chọn.'}
        </div>
      ) : (
        <div className="w-full overflow-x-auto">
          <div className="flex items-stretch gap-2 min-w-[360px]">
            {/* Y-axis ticks */}
            <div
              className="flex flex-col justify-between text-right text-[10px] font-mono qtv-sys-text-muted shrink-0 pr-1 select-none"
              style={{ height: `${chartBottom}px`, paddingTop: `${chartTop - 4}px` }}
            >
              <span>{formatCompactVnd(summary.maxAmountVnd)}</span>
              <span>{formatCompactVnd(Math.round(summary.maxAmountVnd / 2))}</span>
              <span>0</span>
            </div>

            {/* SVG Bar Plot */}
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="w-full h-auto block"
              role="img"
              aria-label={isReal ? 'Biểu đồ cột doanh thu thực' : 'Biểu đồ cột hoạt động thanh toán demo'}
            >
              {/* Horizontal dashed gridlines */}
              {[0, 0.5, 1].map((ratio) => {
                const y = chartTop + plotHeight * ratio;
                return (
                  <line
                    key={ratio}
                    x1={0}
                    x2={svgWidth}
                    y1={y}
                    y2={y}
                    stroke="currentColor"
                    strokeOpacity={0.18}
                    strokeDasharray={ratio === 1 ? undefined : '4 4'}
                  />
                );
              })}

              {/* Bars */}
              {summary.bars.map((bar, idx) => {
                const cx = idx * slotWidth + slotWidth / 2;
                const x = cx - barWidth / 2;
                const barH = bar.heightPct > 0 ? Math.max(3, (bar.heightPct / 100) * plotHeight) : 0;
                const y = chartBottom - barH;
                const isHovered = hoveredKey === bar.key;
                const showLabel = idx % labelStride === 0 || idx === summary.bars.length - 1;

                return (
                  <g
                    key={bar.key}
                    onMouseEnter={() => setHoveredKey(bar.key)}
                    onMouseLeave={() => setHoveredKey((cur) => (cur === bar.key ? null : cur))}
                    onFocus={() => setHoveredKey(bar.key)}
                    onBlur={() => setHoveredKey((cur) => (cur === bar.key ? null : cur))}
                    tabIndex={0}
                    style={{ cursor: 'pointer', outline: 'none' }}
                  >
                    <title>
                      {`${bar.tooltipRange}: ${formatFullVnd(bar.amountVnd)} (${bar.count} hoàn tất${!isReal && bar.pendingCount > 0 ? `, ${bar.pendingCount} chờ` : ''})`}
                    </title>
                    {/* Hover hit area */}
                    <rect
                      x={idx * slotWidth}
                      y={chartTop}
                      width={slotWidth}
                      height={plotHeight}
                      fill={isHovered ? 'currentColor' : 'transparent'}
                      fillOpacity={isHovered ? 0.08 : 0}
                    />
                    {barH > 0 ? (
                      <rect
                        x={x}
                        y={y}
                        width={barWidth}
                        height={barH}
                        rx={3}
                        fill={isHovered ? barFillHover : barFill}
                        fillOpacity={isHovered ? 1 : 0.88}
                      />
                    ) : (
                      <rect
                        x={x}
                        y={chartBottom - 2}
                        width={barWidth}
                        height={2}
                        rx={1}
                        fill="currentColor"
                        fillOpacity={0.22}
                      />
                    )}
                    {showLabel && (
                      <text
                        x={cx}
                        y={svgHeight - 6}
                        textAnchor="middle"
                        fontSize="10"
                        fill="currentColor"
                        fillOpacity={0.72}
                      >
                        {bar.shortLabel}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      )}
    </div>
  );
};
