import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { ArrowUpRight, Flame, RefreshCw, Users } from 'lucide-react';
import type {
  FloorZone,
  OrderRecord,
  PaymentRecord,
  RestaurantConfig,
  TableRecord,
  TableStatus,
} from '../../types';

interface TableOccupancyHeatmapProps {
  restaurant: RestaurantConfig;
  tables: TableRecord[];
  orders: OrderRecord[];
  payments: PaymentRecord[];
  onNavigateFloor?: () => void;
}

type HeatmapMetric = 'occupancy' | 'turnover';

interface TableHeatDatum {
  table: TableRecord;
  turns: number;
  activeOrders: number;
  occupancyPct: number;
  avgTurnMins: number;
  revenue: number;
  revenuePerSeat: number;
  statusLabel: string;
}

const ZONES: ('All' | FloorZone)[] = ['All', 'Main Hall', 'Patio', 'VIP'];

const STATUS_LABELS: Record<TableStatus, string> = {
  free: 'Free',
  occupied: 'Occupied',
  needs_help: 'Needs Help',
  waiter_here: 'Waiter Here',
};

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export const TableOccupancyHeatmap: React.FC<TableOccupancyHeatmapProps> = ({
  restaurant,
  tables,
  orders,
  payments,
  onNavigateFloor,
}) => {
  const [metric, setMetric] = useState<HeatmapMetric>('occupancy');
  const [zoneFilter, setZoneFilter] = useState<'All' | FloorZone>('All');
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [hoveredDatum, setHoveredDatum] = useState<{
    datum: TableHeatDatum;
    xPct: number;
    yPct: number;
  } | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);

  // Compute real per-table occupancy & turnover metrics from live tables, orders, and payments
  const heatData = useMemo<TableHeatDatum[]>(() => {
    const now = Date.now();
    return tables.map((table) => {
      const tableOrders = orders.filter((o) => o.tableId === table.id);
      const tablePayments = payments.filter((p) => p.tableId === table.id);

      const paidOrderIds = new Set(tablePayments.map((p) => p.orderId));
      const completedTurns = tableOrders.filter(
        (o) => o.status === 'paid' || paidOrderIds.has(o.id)
      ).length;
      const activeOrders = tableOrders.filter((o) => o.status !== 'paid').length;
      const isCurrentlySeated = table.status !== 'free';

      // Total shift turns = completed checkouts + active seated turn
      const turns = Math.max(
        completedTurns + (activeOrders > 0 || isCurrentlySeated ? 1 : 0),
        tablePayments.length
      );

      // Compute average turn / dwell duration in minutes from real timestamps
      const durations = tableOrders.map((o) => {
        const end = o.status === 'paid' ? o.updatedAtMs : now;
        return clamp(Math.round((end - o.createdAtMs) / 60000), 6, 120);
      });
      const avgTurnMins =
        durations.length > 0
          ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
          : isCurrentlySeated
            ? 24
            : 0;

      // Real table revenue across payments & active orders
      const settledRev = tablePayments.reduce((s, p) => s + p.amount, 0);
      const openRev = tableOrders
        .filter((o) => o.status !== 'paid')
        .reduce((s, o) => s + o.subtotal, 0);
      const revenue = settledRev + openRev;
      const revenuePerSeat = Math.round(revenue / Math.max(1, table.seats));

      // Occupancy rate (0-100%) grounded in live seating status, active tickets, and shift turns
      const liveOccupancyBoost =
        table.status === 'needs_help'
          ? 48
          : table.status === 'waiter_here'
            ? 44
            : table.status === 'occupied'
              ? 40
              : 0;
      const turnoverUtilization = Math.min(48, turns * 18);
      const activeTicketBoost = Math.min(12, activeOrders * 8);
      const occupancyPct = clamp(
        liveOccupancyBoost + turnoverUtilization + activeTicketBoost,
        0,
        100
      );

      return {
        table,
        turns,
        activeOrders,
        occupancyPct,
        avgTurnMins,
        revenue,
        revenuePerSeat,
        statusLabel: STATUS_LABELS[table.status],
      };
    });
  }, [tables, orders, payments]);

  const filteredData = useMemo(
    () =>
      zoneFilter === 'All'
        ? heatData
        : heatData.filter((d) => d.table.zone === zoneFilter),
    [heatData, zoneFilter]
  );

  const selectedDatum = useMemo(() => {
    if (selectedTableId) {
      const found = filteredData.find((d) => d.table.id === selectedTableId);
      if (found) return found;
    }
    // Default to highest-intensity table in view so detail strip is always rich
    return [...filteredData].sort((a, b) =>
      metric === 'occupancy' ? b.occupancyPct - a.occupancyPct : b.turns - a.turns
    )[0] ?? null;
  }, [filteredData, selectedTableId, metric]);

  // Aggregate floor-wide & per-zone metrics
  const summary = useMemo(() => {
    const count = Math.max(1, filteredData.length);
    const avgOccupancy = Math.round(
      filteredData.reduce((s, d) => s + d.occupancyPct, 0) / count
    );
    const totalTurns = filteredData.reduce((s, d) => s + d.turns, 0);
    const seatedCount = filteredData.filter((d) => d.table.status !== 'free').length;
    const activeDurations = filteredData.filter((d) => d.avgTurnMins > 0);
    const avgTurnMins =
      activeDurations.length > 0
        ? Math.round(
            activeDurations.reduce((s, d) => s + d.avgTurnMins, 0) /
              activeDurations.length
          )
        : 0;

    const zoneStats = (['Main Hall', 'Patio', 'VIP'] as FloorZone[]).map((z) => {
      const zRows = heatData.filter((d) => d.table.zone === z);
      const zOcc =
        zRows.length > 0
          ? Math.round(zRows.reduce((s, d) => s + d.occupancyPct, 0) / zRows.length)
          : 0;
      const zTurns = zRows.reduce((s, d) => s + d.turns, 0);
      const zRev = zRows.reduce((s, d) => s + d.revenue, 0);
      const zSeats = Math.max(1, zRows.reduce((s, d) => s + d.table.seats, 0));
      return {
        zone: z,
        tablesCount: zRows.length,
        avgOccupancy: zOcc,
        totalTurns: zTurns,
        revPerSeat: Math.round(zRev / zSeats),
      };
    });

    const hottestZone =
      [...zoneStats].sort((a, b) => b.avgOccupancy - a.avgOccupancy)[0]?.zone ??
      'Main Hall';

    return {
      avgOccupancy,
      totalTurns,
      seatedCount,
      avgTurnMins,
      zoneStats,
      hottestZone,
    };
  }, [filteredData, heatData]);

  // Render D3 Floor-Map Heatmap (contours, zones, tables, legend)
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const width = 800;
    const height = 430;
    const padX = 48;
    const padY = 44;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const xScale = d3.scaleLinear().domain([0, 100]).range([padX, width - padX]);
    const yScale = d3.scaleLinear().domain([0, 100]).range([padY, height - 66]);

    const maxTurns = Math.max(3, d3.max(heatData, (d) => d.turns) ?? 3);

    // Warm hospitality thermal ramp: alabaster -> honey amber -> spiced terracotta -> deep burgundy
    const colorInterpolator = d3.interpolateRgbBasis([
      '#F3EFE8',
      '#F4D29C',
      '#E28C43',
      '#B53F32',
      '#7D1D34',
    ]);

    const colorScale =
      metric === 'occupancy'
        ? d3.scaleSequential(colorInterpolator).domain([0, 100])
        : d3.scaleSequential(colorInterpolator).domain([0, maxTurns]);

    const getVal = (d: TableHeatDatum) =>
      metric === 'occupancy' ? d.occupancyPct : d.turns;

    const getNorm = (d: TableHeatDatum) =>
      metric === 'occupancy'
        ? d.occupancyPct / 100
        : d.turns / Math.max(1, maxTurns);

    // Defs: subtle floor dot pattern + continuous legend gradient + contour blur filter
    const defs = svg.append('defs');

    const dotPattern = defs
      .append('pattern')
      .attr('id', 'floor-grid-dots')
      .attr('width', 22)
      .attr('height', 22)
      .attr('patternUnits', 'userSpaceOnUse');
    dotPattern
      .append('circle')
      .attr('cx', 2)
      .attr('cy', 2)
      .attr('r', 1)
      .attr('fill', '#DDD7CE');

    const grad = defs
      .append('linearGradient')
      .attr('id', 'heatmap-legend-grad')
      .attr('x1', '0%')
      .attr('x2', '100%');
    [0, 0.25, 0.5, 0.75, 1].forEach((stop) => {
      grad
        .append('stop')
        .attr('offset', `${stop * 100}%`)
        .attr('stop-color', colorInterpolator(stop));
    });

    // Architectural canvas backdrop
    svg
      .append('rect')
      .attr('x', 0)
      .attr('y', 0)
      .attr('width', width)
      .attr('height', height - 48)
      .attr('rx', 14)
      .attr('fill', '#FAF8F5')
      .attr('stroke', '#E6E1DA')
      .attr('stroke-width', 1);

    svg
      .append('rect')
      .attr('x', 1)
      .attr('y', 1)
      .attr('width', width - 2)
      .attr('height', height - 50)
      .attr('rx', 13)
      .attr('fill', 'url(#floor-grid-dots)');

    // Subtle zone partitions (Main Hall upper band, Patio lower-left, VIP lower-right)
    const zoneBoxes: {
      zone: FloorZone;
      x: number;
      y: number;
      w: number;
      h: number;
    }[] = [
      { zone: 'Main Hall', x: 18, y: 16, w: width - 36, h: 175 },
      { zone: 'Patio', x: 18, y: 202, w: width * 0.54 - 24, h: 164 },
      { zone: 'VIP', x: width * 0.54 + 4, y: 202, w: width * 0.46 - 22, h: 164 },
    ];

    const zoneGroup = svg.append('g').attr('class', 'zone-regions');
    zoneBoxes.forEach((zb) => {
      const dimmed = zoneFilter !== 'All' && zoneFilter !== zb.zone;
      zoneGroup
        .append('rect')
        .attr('x', zb.x)
        .attr('y', zb.y)
        .attr('width', zb.w)
        .attr('height', zb.h)
        .attr('rx', 12)
        .attr('fill', dimmed ? 'rgba(246,245,243,0.65)' : 'rgba(255,255,255,0.45)')
        .attr('stroke', '#E6E1DA')
        .attr('stroke-dasharray', '4,4')
        .attr('stroke-width', 1);

      zoneGroup
        .append('text')
        .attr('x', zb.x + 12)
        .attr('y', zb.y + 18)
        .attr('fill', dimmed ? '#B9B2A8' : '#78716C')
        .attr('font-size', 11)
        .attr('font-weight', 600)
        .text(zb.zone);
    });

    // D3 Contour Density thermal overlay across active floor points
    if (filteredData.length > 0) {
      const weightedPoints: TableHeatDatum[] = [];
      filteredData.forEach((d) => {
        const weight = Math.max(1, Math.round(getNorm(d) * 8));
        for (let i = 0; i < weight; i += 1) {
          weightedPoints.push(d);
        }
      });

      const contours = d3
        .contourDensity<TableHeatDatum>()
        .x((d) => xScale(d.table.posX))
        .y((d) => yScale(d.table.posY))
        .size([width, height - 48])
        .bandwidth(54)
        .thresholds(6)(weightedPoints);

      const maxDensity = d3.max(contours, (c) => c.value) ?? 1;
      const contourGroup = svg
        .append('g')
        .attr('class', 'thermal-contours')
        .attr('pointer-events', 'none');

      contourGroup
        .selectAll('path')
        .data(contours)
        .join('path')
        .attr('d', d3.geoPath())
        .attr('fill', (c) => colorInterpolator(clamp((c.value / maxDensity) * 0.9, 0.15, 0.95)))
        .attr('fill-opacity', (c) => 0.06 + (c.value / maxDensity) * 0.14)
        .attr('stroke', 'none');
    }

    // D3 Table Nodes at exact floor-map coordinates
    const nodesGroup = svg.append('g').attr('class', 'table-nodes');

    const nodeGroups = nodesGroup
      .selectAll<SVGGElement, TableHeatDatum>('g.table-node')
      .data(filteredData, (d) => d.table.id)
      .join('g')
      .attr('class', 'table-node')
      .attr(
        'transform',
        (d) => `translate(${xScale(d.table.posX)}, ${yScale(d.table.posY)})`
      )
      .style('cursor', 'pointer')
      .attr('tabindex', 0)
      .attr('role', 'button')
      .attr(
        'aria-label',
        (d) =>
          `${d.table.label}, ${d.statusLabel}, ${d.occupancyPct}% occupancy, ${d.turns} turns`
      );

    nodeGroups.each(function (d) {
      const g = d3.select(this);
      const fill = colorScale(getVal(d));
      const norm = getNorm(d);
      const darkText = norm < 0.56;
      const textFill = darkText ? '#171514' : '#FFFFFF';
      const subTextFill = darkText ? '#57524D' : 'rgba(255,255,255,0.88)';
      const isSelected = selectedDatum?.table.id === d.table.id;
      const strokeColor =
        d.table.status === 'needs_help'
          ? '#B91C1C'
          : isSelected
            ? '#171514'
            : darkText
              ? '#CFC8BE'
              : 'rgba(255,255,255,0.45)';

      // Geometry scales softly with seat capacity while respecting table shape
      const seatScale = 1 + Math.min(0.22, Math.max(0, (d.table.seats - 2) * 0.035));

      if (d.table.shape === 'round') {
        const r = Math.round(35 * seatScale);
        g.append('circle')
          .attr('r', r)
          .attr('fill', fill)
          .attr('stroke', strokeColor)
          .attr('stroke-width', isSelected || d.table.status === 'needs_help' ? 2.5 : 1.5);
      } else if (d.table.shape === 'rect') {
        const w = Math.round(104 * seatScale);
        const h = Math.round(62 * seatScale);
        g.append('rect')
          .attr('x', -w / 2)
          .attr('y', -h / 2)
          .attr('width', w)
          .attr('height', h)
          .attr('rx', 14)
          .attr('fill', fill)
          .attr('stroke', strokeColor)
          .attr('stroke-width', isSelected || d.table.status === 'needs_help' ? 2.5 : 1.5);
      } else {
        const s = Math.round(70 * seatScale);
        g.append('rect')
          .attr('x', -s / 2)
          .attr('y', -s / 2)
          .attr('width', s)
          .attr('height', s)
          .attr('rx', 14)
          .attr('fill', fill)
          .attr('stroke', strokeColor)
          .attr('stroke-width', isSelected || d.table.status === 'needs_help' ? 2.5 : 1.5);
      }

      // Table code
      g.append('text')
        .attr('y', -9)
        .attr('text-anchor', 'middle')
        .attr('fill', textFill)
        .attr('font-size', 13)
        .attr('font-weight', 700)
        .text(d.table.tableNumber.replace('T0', 'T'));

      // Primary metric readout (tabular monospace)
      g.append('text')
        .attr('y', 9)
        .attr('text-anchor', 'middle')
        .attr('fill', textFill)
        .attr('font-size', 13)
        .attr('font-weight', 700)
        .attr('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
        .text(metric === 'occupancy' ? `${d.occupancyPct}%` : `${d.turns}x`);

      // Explicit status text (never hue-only signaling)
      g.append('text')
        .attr('y', 23)
        .attr('text-anchor', 'middle')
        .attr('fill', subTextFill)
        .attr('font-size', 9.5)
        .attr('font-weight', 600)
        .text(d.statusLabel);
    });

    // Interactive hover, focus, and click handlers
    nodeGroups
      .on('mouseenter', function (_event, d) {
        d3.select(this)
          .transition()
          .duration(150)
          .attr(
            'transform',
            `translate(${xScale(d.table.posX)}, ${yScale(d.table.posY)}) scale(1.06)`
          );
        setHoveredDatum({
          datum: d,
          xPct: clamp(d.table.posX, 18, 82),
          yPct: clamp(d.table.posY, 16, 78),
        });
      })
      .on('mouseleave', function (_event, d) {
        d3.select(this)
          .transition()
          .duration(150)
          .attr(
            'transform',
            `translate(${xScale(d.table.posX)}, ${yScale(d.table.posY)}) scale(1)`
          );
        setHoveredDatum(null);
      })
      .on('click', (_event, d) => {
        setSelectedTableId(d.table.id);
      })
      .on('keydown', (event: KeyboardEvent, d) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          setSelectedTableId(d.table.id);
        }
      });

    // D3 Continuous Heatmap Legend Bar at bottom
    const legendWidth = 220;
    const legendX = width - legendWidth - 20;
    const legendY = height - 30;

    const legendGroup = svg.append('g').attr('class', 'heatmap-legend');
    legendGroup
      .append('text')
      .attr('x', 20)
      .attr('y', legendY + 11)
      .attr('fill', '#67625D')
      .attr('font-size', 11)
      .text(
        metric === 'occupancy'
          ? 'Hover or select any table to inspect live seat utilization, dwell time, and turnover.'
          : 'Color intensity maps total dining turns completed and active per table this shift.'
      );

    legendGroup
      .append('rect')
      .attr('x', legendX)
      .attr('y', legendY)
      .attr('width', legendWidth)
      .attr('height', 10)
      .attr('rx', 5)
      .attr('fill', 'url(#heatmap-legend-grad)')
      .attr('stroke', '#E6E1DA')
      .attr('stroke-width', 1);

    const legendTicks =
      metric === 'occupancy'
        ? [
            { pos: 0, label: '0%' },
            { pos: 0.5, label: '50%' },
            { pos: 1, label: '100%' },
          ]
        : [
            { pos: 0, label: '0 turns' },
            { pos: 0.5, label: `${Math.round(maxTurns / 2)} turns` },
            { pos: 1, label: `${maxTurns}+ turns` },
          ];

    legendTicks.forEach((tk) => {
      legendGroup
        .append('text')
        .attr('x', legendX + tk.pos * legendWidth)
        .attr('y', legendY + 24)
        .attr(
          'text-anchor',
          tk.pos === 0 ? 'start' : tk.pos === 1 ? 'end' : 'middle'
        )
        .attr('fill', '#78716C')
        .attr('font-size', 10)
        .attr('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
        .text(tk.label);
    });
  }, [filteredData, heatData, metric, zoneFilter, selectedDatum]);

  if (tables.length === 0) {
    return (
      <section className="bg-white border border-[#E6E1DA] rounded-2xl p-6 text-center space-y-2">
        <h2 className="text-base font-bold text-[#171514]">Table Occupancy Heatmap</h2>
        <p className="text-sm text-[#67625D]">
          Add tables in Tables &amp; QR to visualize real-time floor occupancy and turnover.
        </p>
      </section>
    );
  }

  return (
    <section className="bg-white border border-[#E6E1DA] rounded-2xl p-5 sm:p-6 space-y-5">
      {/* Header & Interactive Mode/Zone Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-[#F0ECE6] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-[#67625D]">
            <span className="font-semibold text-[var(--brand-accent)]">Live Floor Analytics</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {summary.seatedCount}/{filteredData.length} seated
            </span>
            <span aria-hidden="true">·</span>
            <span>Peak zone: {summary.hottestZone}</span>
          </div>
          <h2 className="text-lg font-bold text-[#171514]">Table Occupancy Heatmap</h2>
        </div>

        <div className="flex items-center flex-wrap gap-2.5">
          {/* Metric Segmented Switcher */}
          <div
            className="inline-flex items-center gap-1 bg-[#F6F5F3] p-1 rounded-xl"
            role="group"
            aria-label="Heatmap metric"
          >
            <button
              type="button"
              onClick={() => setMetric('occupancy')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors min-h-[34px] ${
                metric === 'occupancy'
                  ? 'bg-[#171514] text-white'
                  : 'text-[#67625D] hover:text-[#171514]'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              Occupancy Rate
            </button>
            <button
              type="button"
              onClick={() => setMetric('turnover')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors min-h-[34px] ${
                metric === 'turnover'
                  ? 'bg-[#171514] text-white'
                  : 'text-[#67625D] hover:text-[#171514]'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Table Turnover
            </button>
          </div>

          {/* Zone Filter Buttons */}
          <div
            className="inline-flex items-center gap-1 bg-[#F6F5F3] p-1 rounded-xl"
            role="group"
            aria-label="Floor zone filter"
          >
            {ZONES.map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZoneFilter(z)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors min-h-[34px] ${
                  zoneFilter === z
                    ? 'bg-white text-[#171514] shadow-xs'
                    : 'text-[#67625D] hover:text-[#171514]'
                }`}
              >
                {z}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Split: 8-col D3 Spatial Heatmap + 4-col Table Inspector & Zone Summary */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left 8 cols: D3 SVG Floor-Map Canvas */}
        <div className="xl:col-span-8 relative">
          <svg
            ref={svgRef}
            viewBox="0 0 800 430"
            className="w-full h-auto block select-none"
            role="img"
            aria-label="Interactive D3 Table Occupancy and Turnover Floor Map Heatmap"
          />

          {/* Floating Interactive Hover Tooltip */}
          {hoveredDatum && (
            <div
              className="pointer-events-none absolute z-20 w-56 rounded-xl bg-[#171514] text-white px-3.5 py-3 shadow-lg text-xs space-y-1.5"
              style={{
                left: `${hoveredDatum.xPct}%`,
                top: `${Math.max(4, hoveredDatum.yPct - 4)}%`,
                transform: 'translate(-50%, -100%)',
              }}
            >
              <div className="flex items-center justify-between gap-2 border-b border-white/15 pb-1.5">
                <span className="font-bold">
                  {hoveredDatum.datum.table.label}
                </span>
                <span className="font-mono text-[11px] text-[#F4D29C]">
                  {hoveredDatum.datum.statusLabel}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono tabular-nums text-[11px]">
                <span className="text-white/70">Occupancy</span>
                <span className="text-right font-semibold">
                  {hoveredDatum.datum.occupancyPct}%
                </span>
                <span className="text-white/70">Turnover</span>
                <span className="text-right font-semibold">
                  {hoveredDatum.datum.turns} turns
                </span>
                <span className="text-white/70">Avg dwell</span>
                <span className="text-right font-semibold">
                  {hoveredDatum.datum.avgTurnMins > 0
                    ? `${hoveredDatum.datum.avgTurnMins} min`
                    : '—'}
                </span>
                <span className="text-white/70">Rev / seat</span>
                <span className="text-right font-semibold">
                  {restaurant.currencySymbol}
                  {hoveredDatum.datum.revenuePerSeat.toLocaleString('en-IN')}
                </span>
              </div>
              <p className="text-[10px] text-white/65 pt-0.5">
                {hoveredDatum.datum.table.zone} · Server:{' '}
                {hoveredDatum.datum.table.assignedWaiter}
              </p>
            </div>
          )}
        </div>

        {/* Right 4 cols: Summary Metrics, Selected Table Inspector & Zone Comparison */}
        <div className="xl:col-span-4 space-y-5">
          {/* Top Floor KPI Row (hairline divided, unboxed) */}
          <div className="grid grid-cols-3 gap-3 pb-4 border-b border-[#F0ECE6]">
            <div>
              <p className="text-[11px] text-[#78716C]">Avg Occupancy</p>
              <p className="text-xl font-bold font-mono tabular-nums text-[#171514] mt-0.5">
                {summary.avgOccupancy}%
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#78716C]">Total Turns</p>
              <p className="text-xl font-bold font-mono tabular-nums text-[#171514] mt-0.5">
                {summary.totalTurns}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-[#78716C]">Avg Dwell</p>
              <p className="text-xl font-bold font-mono tabular-nums text-[#171514] mt-0.5">
                {summary.avgTurnMins > 0 ? `${summary.avgTurnMins}m` : '—'}
              </p>
            </div>
          </div>

          {/* Selected Table Inspector */}
          {selectedDatum && (
            <div className="space-y-3 pb-4 border-b border-[#F0ECE6]">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs text-[#78716C]">
                    Selected table · {selectedDatum.table.zone}
                  </p>
                  <h3 className="text-base font-bold text-[#171514]">
                    {selectedDatum.table.label}
                  </h3>
                </div>
                <span className="text-xs font-semibold text-[var(--brand-accent)]">
                  {selectedDatum.statusLabel}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#67625D]">Occupancy</span>
                  <span className="font-mono font-bold tabular-nums text-[#171514]">
                    {selectedDatum.occupancyPct}%
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#67625D]">Turnover</span>
                  <span className="font-mono font-bold tabular-nums text-[#171514]">
                    {selectedDatum.turns} turns
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#67625D]">Capacity</span>
                  <span className="font-mono font-semibold tabular-nums text-[#171514] inline-flex items-center gap-1">
                    <Users className="w-3 h-3 text-[#78716C]" />
                    {selectedDatum.table.seats}p
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#67625D]">Rev / seat</span>
                  <span className="font-mono font-semibold tabular-nums text-[#171514]">
                    {restaurant.currencySymbol}
                    {selectedDatum.revenuePerSeat.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1 text-xs">
                <span className="text-[#78716C]">
                  Waiter: <strong className="text-[#171514]">{selectedDatum.table.assignedWaiter}</strong>
                </span>
                {onNavigateFloor && (
                  <button
                    type="button"
                    onClick={onNavigateFloor}
                    className="inline-flex items-center gap-1 font-semibold text-[var(--brand-accent)] hover:underline whitespace-nowrap"
                  >
                    Manage on Floor
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Zone Occupancy & Turnover Comparison Table */}
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-[#57524D]">
              Occupancy &amp; turnover by zone
            </p>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#EAE5DF] text-[#78716C]">
                  <th className="py-1.5 font-medium">Zone</th>
                  <th className="py-1.5 font-medium text-right">Occ.</th>
                  <th className="py-1.5 font-medium text-right">Turns</th>
                  <th className="py-1.5 font-medium text-right">Rev/Seat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4F1EC] font-mono tabular-nums">
                {summary.zoneStats.map((z) => (
                  <tr
                    key={z.zone}
                    onClick={() =>
                      setZoneFilter((prev) => (prev === z.zone ? 'All' : z.zone))
                    }
                    className="hover:bg-[#FAF8F5] cursor-pointer transition-colors"
                  >
                    <td className="py-2 font-sans font-semibold text-[#171514]">
                      {z.zone}{' '}
                      <span className="font-mono font-normal text-[11px] text-[#78716C]">
                        ({z.tablesCount})
                      </span>
                    </td>
                    <td className="py-2 text-right font-semibold text-[#171514]">
                      {z.avgOccupancy}%
                    </td>
                    <td className="py-2 text-right text-[#57524D]">{z.totalTurns}</td>
                    <td className="py-2 text-right text-[#57524D]">
                      {restaurant.currencySymbol}
                      {z.revPerSeat.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
};
