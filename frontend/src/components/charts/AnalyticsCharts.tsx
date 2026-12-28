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
} from 'recharts';
import { EmptyState } from '@/components/common';
import { BRAND_COLORS, CHART_PALETTE } from '@/styles';
import type {
  CategoryAnalyticsItem,
  ComplaintTrendPoint,
  DepartmentAnalyticsItem,
  PriorityCountItem,
} from '@/types';

const TOOLTIP_STYLE = {
  backgroundColor: BRAND_COLORS.surface,
  borderColor: BRAND_COLORS.border,
  borderRadius: '12px',
  color: BRAND_COLORS.mainText,
  fontSize: '12px',
};

const AXIS_TICK = { fill: BRAND_COLORS.secondaryText, fontSize: 10 };

export function ComplaintTrendsChart({ data }: { data: ComplaintTrendPoint[] }) {
  if (data.length === 0) {
    return (
      <EmptyState
        title="No Trend Data Available"
        description="Complaint lifecycle trends render once analytics data is returned by the backend."
      />
    );
  }

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={BRAND_COLORS.border} vertical={false} />
          <XAxis dataKey="period" tick={AXIS_TICK} stroke={BRAND_COLORS.border} />
          <YAxis tick={AXIS_TICK} stroke={BRAND_COLORS.border} allowDecimals={false} />
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          <Legend wrapperStyle={{ fontSize: 11, color: BRAND_COLORS.secondaryText }} />
          <Line
            type="monotone"
            dataKey="submitted_count"
            name="Submitted"
            stroke={BRAND_COLORS.copper}
            strokeWidth={2.5}
            dot={{ r: 3.5, fill: BRAND_COLORS.copper }}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="resolved_count"
            name="Resolved"
            stroke={BRAND_COLORS.primaryAccent}
            strokeWidth={2.5}
            dot={{ r: 3.5, fill: BRAND_COLORS.primaryAccent }}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="reopened_count"
            name="Reopened"
            stroke={BRAND_COLORS.burgundy}
            strokeWidth={2}
            dot={{ r: 3, fill: BRAND_COLORS.burgundy }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CategoryDistributionChart({ data }: { data: CategoryAnalyticsItem[] }) {
  if (data.length === 0) {
    return (
      <EmptyState
        title="No Category Distribution Data"
        description="Category volume breakdowns appear once records are retrieved from the backend."
      />
    );
  }

  const chartData = data.map((item) => ({
    ...item,
    resolved_count: item.status_distribution?.resolved ?? 0,
  }));

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={BRAND_COLORS.border} vertical={false} />
          <XAxis dataKey="category_name" interval={0} tick={AXIS_TICK} stroke={BRAND_COLORS.border} />
          <YAxis tick={AXIS_TICK} stroke={BRAND_COLORS.border} allowDecimals={false} />
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          <Bar
            dataKey="total_complaints"
            name="Complaints"
            fill={BRAND_COLORS.primaryAccent}
            radius={[6, 6, 0, 0]}
            isAnimationActive={false}
          />
          <Bar
            dataKey="resolved_count"
            name="Resolved"
            fill={BRAND_COLORS.copper}
            radius={[6, 6, 0, 0]}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function PriorityDistributionChart({ data }: { data: PriorityCountItem[] }) {
  if (data.length === 0) {
    return (
      <EmptyState
        title="No Priority Breakdown Available"
        description="Priority severity totals populate from backend analytics."
      />
    );
  }

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="count"
            nameKey="priority"
            cx="50%"
            cy="50%"
            innerRadius={52}
            outerRadius={84}
            paddingAngle={3}
            isAnimationActive={false}
          >
            {data.map((entry, idx) => (
              <Cell key={entry.priority} fill={CHART_PALETTE[idx % CHART_PALETTE.length]} />
            ))}
          </Pie>
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          <Legend wrapperStyle={{ fontSize: 11, color: BRAND_COLORS.secondaryText }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DepartmentPerformanceChart({ data }: { data: DepartmentAnalyticsItem[] }) {
  if (data.length === 0) {
    return (
      <EmptyState
        title="No Department Metrics Available"
        description="Department resolution statistics render when backend analytics are active."
      />
    );
  }

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={BRAND_COLORS.border} vertical={false} />
          <XAxis dataKey="department_code" tick={AXIS_TICK} stroke={BRAND_COLORS.border} />
          <YAxis tick={AXIS_TICK} stroke={BRAND_COLORS.border} allowDecimals={false} />
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          <Legend wrapperStyle={{ fontSize: 11, color: BRAND_COLORS.secondaryText }} />
          <Bar
            dataKey="total_complaints"
            name="Total"
            fill={BRAND_COLORS.secondaryAccent}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          />
          <Bar
            dataKey="resolved_complaints"
            name="Resolved"
            fill={BRAND_COLORS.primaryAccent}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          />
          <Bar
            dataKey="overdue_complaints"
            name="Overdue"
            fill={BRAND_COLORS.copper}
            radius={[4, 4, 0, 0]}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
