"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@repo/ui/card";
import type { ReactNode } from "react";
import {
	Bar,
	BarChart,
	CartesianGrid,
	Cell,
	Legend,
	Line,
	LineChart,
	Pie,
	PieChart,
	ResponsiveContainer,
	Tooltip,
	XAxis,
	YAxis,
} from "recharts";

/**
 * Categorical hues in fixed order (blue, orange, aqua), each with a stepped dark
 * value. Defined once on the chart wrapper so every chart reads the same roles.
 */
const VIZ_VARS =
	"[--s1:#257de0] dark:[--s1:#338ced] [--s2:#f47230] dark:[--s2:#e76624] [--s3:#00b894] dark:[--s3:#00a888]";
const SERIES = ["var(--s1)", "var(--s2)", "var(--s3)"];
const GRID = "var(--border)";
const AXIS = { fontSize: 12, fill: "var(--muted-foreground)" };

/** Legend text stays in the neutral text colour; the swatch carries the series colour. */
const legendText = (value: string) => (
	<span className="text-foreground/70">{value}</span>
);

const truncate = (v: string) => (v.length > 22 ? `${v.slice(0, 21)}…` : v);

const tooltipStyle = {
	background: "var(--popover)",
	border: "1px solid var(--border)",
	borderRadius: 8,
	fontSize: 12,
	color: "var(--popover-foreground)",
};

/** Card shell for one chart: title, short takeaway and a fixed-height plot area. */
export function ChartCard({
	title,
	takeaway,
	children,
	height = "h-64",
	className,
}: {
	title: string;
	takeaway?: string;
	children: ReactNode;
	height?: string;
	className?: string;
}) {
	return (
		<Card className={className}>
			<CardHeader>
				<CardTitle>{title}</CardTitle>
				{takeaway && (
					<p className="text-muted-foreground text-sm">{takeaway}</p>
				)}
			</CardHeader>
			<CardContent className={`${height} ${VIZ_VARS}`}>
				{children}
			</CardContent>
		</Card>
	);
}

/** Eligible, invited, booked, completed. One hue; the drop between bars is the message. */
export function FunnelChart({
	data,
}: {
	data: { stage: string; value: number }[];
}) {
	return (
		<ResponsiveContainer width="100%" height="100%">
			<BarChart data={data} margin={{ top: 16 }}>
				<CartesianGrid vertical={false} stroke={GRID} />
				<XAxis
					dataKey="stage"
					tick={AXIS}
					axisLine={false}
					tickLine={false}
				/>
				<YAxis
					allowDecimals={false}
					tick={AXIS}
					axisLine={false}
					tickLine={false}
				/>
				<Tooltip
					contentStyle={tooltipStyle}
					cursor={{ fill: "var(--muted)", opacity: 0.4 }}
				/>
				<Bar
					dataKey="value"
					name="Employees"
					fill="var(--s1)"
					radius={[4, 4, 0, 0]}
					maxBarSize={56}
					label={{
						position: "top",
						fontSize: 12,
						fill: "var(--foreground)",
					}}
				/>
			</BarChart>
		</ResponsiveContainer>
	);
}

/** Horizontal stacked bars: completed vs still open, per group. */
export function CompletionBars({
	data,
}: {
	data: { name: string; completed: number; open: number }[];
}) {
	return (
		<ResponsiveContainer width="100%" height="100%">
			<BarChart
				data={data}
				layout="vertical"
				margin={{ left: 0, right: 24, top: 4, bottom: 4 }}
				barCategoryGap="28%"
			>
				<CartesianGrid horizontal={false} stroke={GRID} />
				<XAxis
					type="number"
					allowDecimals={false}
					tick={AXIS}
					axisLine={false}
					tickLine={false}
				/>
				<YAxis
					type="category"
					dataKey="name"
					width={150}
					interval={0}
					tick={AXIS}
					tickFormatter={truncate}
					axisLine={false}
					tickLine={false}
				/>
				<Tooltip
					contentStyle={tooltipStyle}
					cursor={{ fill: "var(--muted)", opacity: 0.4 }}
					formatter={(value: number, name: string) => [value, name]}
					labelFormatter={(label, items) => {
						const total = (items ?? []).reduce(
							(n, i) => n + Number(i.value ?? 0),
							0,
						);
						return `${label} (${total} eligible)`;
					}}
				/>
				<Legend
					iconType="square"
					wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
					formatter={legendText}
				/>
				<Bar
					dataKey="completed"
					name="Completed"
					stackId="a"
					fill="var(--s1)"
					stroke="var(--card)"
					strokeWidth={2}
					maxBarSize={22}
				/>
				<Bar
					dataKey="open"
					name="Still open"
					stackId="a"
					fill="var(--s2)"
					stroke="var(--card)"
					strokeWidth={2}
					maxBarSize={22}
					radius={[0, 4, 4, 0]}
				/>
			</BarChart>
		</ResponsiveContainer>
	);
}

/** Cumulative bookings across the check-up window. */
export function BookingsLine({
	data,
}: {
	data: { date: string; cumulative: number; count: number }[];
}) {
	return (
		<ResponsiveContainer width="100%" height="100%">
			<LineChart data={data} margin={{ top: 8, right: 16 }}>
				<CartesianGrid vertical={false} stroke={GRID} />
				<XAxis
					dataKey="date"
					tick={AXIS}
					axisLine={false}
					tickLine={false}
					tickFormatter={(d: string) => d.slice(5)}
					minTickGap={24}
				/>
				<YAxis
					allowDecimals={false}
					tick={AXIS}
					axisLine={false}
					tickLine={false}
				/>
				<Tooltip contentStyle={tooltipStyle} />
				<Line
					type="monotone"
					dataKey="cumulative"
					name="Total bookings"
					stroke="var(--s1)"
					strokeWidth={2}
					dot={false}
					activeDot={{ r: 5, stroke: "var(--card)", strokeWidth: 2 }}
				/>
			</LineChart>
		</ResponsiveContainer>
	);
}

/** Invites and nudges sent per day. */
export function OutreachBars({
	data,
}: {
	data: { date: string; invites: number; nudges: number }[];
}) {
	return (
		<ResponsiveContainer width="100%" height="100%">
			<BarChart data={data} margin={{ top: 8, right: 16 }}>
				<CartesianGrid vertical={false} stroke={GRID} />
				<XAxis
					dataKey="date"
					tick={AXIS}
					axisLine={false}
					tickLine={false}
					tickFormatter={(d: string) => d.slice(5)}
					minTickGap={24}
				/>
				<YAxis
					allowDecimals={false}
					tick={AXIS}
					axisLine={false}
					tickLine={false}
				/>
				<Tooltip
					contentStyle={tooltipStyle}
					cursor={{ fill: "var(--muted)", opacity: 0.4 }}
				/>
				<Legend
					iconType="square"
					wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
					formatter={legendText}
				/>
				<Bar
					dataKey="invites"
					name="Invites"
					stackId="a"
					fill="var(--s1)"
					stroke="var(--card)"
					strokeWidth={2}
				/>
				<Bar
					dataKey="nudges"
					name="Nudges"
					stackId="a"
					fill="var(--s2)"
					stroke="var(--card)"
					strokeWidth={2}
					radius={[4, 4, 0, 0]}
				/>
			</BarChart>
		</ResponsiveContainer>
	);
}

/** Share of a few categories (4 or fewer). Always paired with a labelled legend. */
export function ShareDonut({
	data,
	solid = false,
}: {
	data: { name: string; value: number }[];
	/** Full pie instead of a ring. */
	solid?: boolean;
}) {
	const total = data.reduce((n, d) => n + d.value, 0);
	return (
		<div className="flex h-full items-center gap-4">
			<div className="h-full min-h-0 flex-1">
				<ResponsiveContainer width="100%" height="100%">
					<PieChart>
						<Pie
							data={data}
							dataKey="value"
							nameKey="name"
							innerRadius={solid ? 0 : "55%"}
							outerRadius="90%"
							stroke="var(--card)"
							strokeWidth={2}
						>
							{data.map((d, i) => (
								<Cell
									key={d.name}
									fill={SERIES[i % SERIES.length]}
								/>
							))}
						</Pie>
						<Tooltip contentStyle={tooltipStyle} />
					</PieChart>
				</ResponsiveContainer>
			</div>
			<ul className="space-y-1.5 text-sm">
				{data.map((d, i) => (
					<li key={d.name} className="flex items-center gap-2">
						<span
							className="size-2.5 rounded-sm"
							style={{ background: SERIES[i % SERIES.length] }}
						/>
						<span>{d.name}</span>
						<span className="text-muted-foreground">
							{d.value} (
							{total ? Math.round((d.value / total) * 100) : 0}%)
						</span>
					</li>
				))}
			</ul>
		</div>
	);
}

/** Two bars: minutes of effort per employee, before and after. */
export function EffortBars({
	before,
	after,
}: {
	before: number;
	after: number;
}) {
	return (
		<ResponsiveContainer width="100%" height="100%">
			<BarChart
				data={[
					{ name: "Today", minutes: before },
					{ name: "With the new process", minutes: after },
				]}
				margin={{ top: 16 }}
			>
				<CartesianGrid vertical={false} stroke={GRID} />
				<XAxis
					dataKey="name"
					tick={AXIS}
					axisLine={false}
					tickLine={false}
				/>
				<YAxis
					tick={AXIS}
					axisLine={false}
					tickLine={false}
					unit=" min"
				/>
				<Tooltip
					contentStyle={tooltipStyle}
					cursor={{ fill: "var(--muted)", opacity: 0.4 }}
				/>
				<Bar
					dataKey="minutes"
					name="Minutes per employee"
					radius={[4, 4, 0, 0]}
					maxBarSize={72}
					label={{
						position: "top",
						fontSize: 12,
						fill: "var(--foreground)",
					}}
				>
					<Cell fill="var(--s2)" />
					<Cell fill="var(--s1)" />
				</Bar>
			</BarChart>
		</ResponsiveContainer>
	);
}

/** Centre x date grid. Colour = share of seats booked (one hue, light to dark). */
export function SlotHeatmap({
	data,
}: {
	data: {
		centre: string;
		city: string;
		date: string;
		capacity: number;
		booked: number;
	}[];
}) {
	const dates = [...new Set(data.map((d) => d.date))].sort().slice(0, 14);
	const centres = [...new Set(data.map((d) => d.centre))];
	const cell = new Map(data.map((d) => [`${d.centre}|${d.date}`, d]));
	return (
		<div className="h-full overflow-auto">
			<div className="min-w-max text-xs">
				<div className="flex">
					<div className="w-56 shrink-0" />
					{dates.map((d) => (
						<div
							key={d}
							className="w-10 shrink-0 text-center text-muted-foreground"
						>
							{d.slice(8)}
						</div>
					))}
				</div>
				{centres.map((c) => (
					<div key={c} className="flex items-center">
						<div className="w-56 shrink-0 truncate pr-2" title={c}>
							{c}
						</div>
						{dates.map((d) => {
							const v = cell.get(`${c}|${d}`);
							const pct =
								v && v.capacity ? v.booked / v.capacity : 0;
							return (
								<div
									key={d}
									title={
										v
											? `${c}, ${d}: ${v.booked} of ${v.capacity} seats booked (${Math.round(pct * 100)}%)`
											: `${c}, ${d}: no slots`
									}
									className="m-px h-6 w-9 shrink-0 rounded-sm bg-muted"
									style={
										v
											? {
													background: `color-mix(in srgb, var(--s1) ${Math.round(10 + pct * 90)}%, transparent)`,
												}
											: undefined
									}
								/>
							);
						})}
					</div>
				))}
				<div className="mt-3 flex items-center gap-2 text-muted-foreground">
					<span>Fewer seats booked</span>
					{[0, 0.25, 0.5, 0.75, 1].map((p) => (
						<span
							key={p}
							className="h-3 w-6 rounded-sm"
							style={{
								background: `color-mix(in srgb, var(--s1) ${Math.round(10 + p * 90)}%, transparent)`,
							}}
						/>
					))}
					<span>More seats booked</span>
					<span className="ml-2">
						Days shown are days of the month.
					</span>
				</div>
			</div>
		</div>
	);
}
