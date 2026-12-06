'use client';

import { useMemo } from 'react';
import { BarChart, LineChart, SankeyChart } from '@swiftplot/react';

export type Day = { date: string; revenue: number; orders: number };
export type Flow = { from: string; to: string; orders: number };
type Node = { name: string; value: number; share: number | undefined };

const money = { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 } as const;
const lines = { revenue: 'var(--brand)', previous: 'var(--muted-line)' };
const statuses = { Paid: 'var(--ok)', Failed: 'var(--danger)', Delivered: 'var(--brand)' };
const top = ['Paid', 'Failed'];
const countAndShare = ({ value, share }: Node) =>
  share === undefined ? String(value) : `${value} · ${Math.round(share * 100)}%`;

export function Dashboard({ days, flows, locale }: { days: Day[]; flows: Flow[]; locale: string }) {
  const month = useMemo(() => days.slice(-30), [days]);
  return (
    <div className="dashboard">
      <div className="tile">
        <span>Paid orders</span>
        <LineChart
          className="tile-chart"
          data={month}
          x="date"
          y="orders"
          colors={['var(--brand)']}
          sparkline={{ last: true }}
          locale={locale}
        />
      </div>
      <LineChart
        className="dashboard-chart"
        data={days}
        x="date"
        y={{ field: 'revenue', label: 'Revenue' }}
        compare={{ days: 30 }}
        colors={lines}
        yAxis={{ label: 'Revenue', format: money }}
        locale={locale}
      />
      <BarChart
        className="dashboard-chart"
        data={month}
        x="date"
        y={{ field: 'orders', label: 'Paid orders' }}
        colors={['var(--brand)']}
        text
        yAxis={false}
        grid={false}
        locale={locale}
      />
      <SankeyChart
        className="dashboard-chart"
        data={flows}
        source="from"
        target="to"
        value="orders"
        text={countAndShare}
        order={top}
        colors={statuses}
        locale={locale}
      />
    </div>
  );
}
