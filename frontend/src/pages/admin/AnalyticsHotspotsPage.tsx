import {
  CheckCircle2,
  Crosshair,
  Info,
  MapPin,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CategoryDistributionChart,
  ComplaintTrendsChart,
  DepartmentPerformanceChart,
} from '@/components/charts';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  InputField,
  LoadingSkeleton,
  StatusBadge,
} from '@/components/common';
import { CivicMap, getClusterColor } from '@/components/maps/CivicMap';
import { KpiStatCard, PageHeader } from '@/components/portal';
import { useAuth } from '@/hooks';
import { analyticsService } from '@/services/api';
import type {
  ApiError,
  CategoryAnalyticsItem,
  ComplaintTrendPoint,
  DashboardOverviewResponse,
  DepartmentAnalyticsItem,
  GeographicComplaintPoint,
  HotspotAnalysisResponse,
  HotspotComplaintItem,
} from '@/types';
import { toAnalyticsDateString } from '@/utils';

const STATUS_DISPLAY_LABELS: Record<string, string> = {
  submitted: 'Submitted',
  under_review: 'Under Review',
  assigned: 'Assigned',
  in_progress: 'In Progress',
  reopened: 'Reopened',
  resolved: 'Resolved',
  closed: 'Closed',
  rejected_by_officer: 'Rejected by Officer',
};

function formatStatusLabel(statusValue: string): string {
  return (
    STATUS_DISPLAY_LABELS[statusValue] ??
    statusValue
      .split('_')
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ')
  );
}

function getDefaultHotspotWindow(): { start: string; end: string } {
  const today = new Date();
  const thirtyDaysAgo = new Date(today);
  thirtyDaysAgo.setDate(today.getDate() - 30);
  return {
    start: toAnalyticsDateString(thirtyDaysAgo),
    end: toAnalyticsDateString(today),
  };
}

export function AnalyticsHotspotsPage() {
  const { backendConfigured } = useAuth();

  const [startDate, setStartDate] = useState(() => getDefaultHotspotWindow().start);
  const [endDate, setEndDate] = useState(() => getDefaultHotspotWindow().end);
  const [epsKm, setEpsKm] = useState('0.5');
  const [minSamples, setMinSamples] = useState('3');
  const requestSeqRef = useRef(0);

  const [overview, setOverview] = useState<DashboardOverviewResponse | null>(null);
  const [trends, setTrends] = useState<ComplaintTrendPoint[]>([]);
  const [categories, setCategories] = useState<CategoryAnalyticsItem[]>([]);
  const [departments, setDepartments] = useState<DepartmentAnalyticsItem[]>([]);
  const [geoPoints, setGeoPoints] = useState<GeographicComplaintPoint[]>([]);
  const [hotspotResult, setHotspotResult] = useState<HotspotAnalysisResponse | null>(null);
  const [selectedClusterId, setSelectedClusterId] = useState<number | null>(null);
  const [selectedNoiseOnly, setSelectedNoiseOnly] = useState(false);
  const [focusedComplaintId, setFocusedComplaintId] = useState<number | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  const clearMapSelection = useCallback(() => {
    setSelectedClusterId(null);
    setSelectedNoiseOnly(false);
    setFocusedComplaintId(null);
  }, []);

  const loadAnalytics = useCallback(async () => {
    if (!backendConfigured) {
      setLoading(false);
      setError({
        status: 0,
        code: 'BACKEND_UNAVAILABLE',
        message:
          'DBSCAN hotspot clustering and analytics load from /api/v1/admin/analytics/hotspots once VITE_API_BASE_URL is configured.',
        isBackendUnavailable: true,
      });
      return;
    }

    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError(null);
    clearMapSelection();
    const range = { start_date: startDate, end_date: endDate };

    try {
      const [ov, tr, cat, dept, geo, hs] = await Promise.all([
        analyticsService.getOverview(range),
        analyticsService.getComplaintTrends({ ...range, interval: 'day' }),
        analyticsService.getCategoryDistribution(range),
        analyticsService.getDepartmentPerformance(range),
        analyticsService.getGeographicLocations({ ...range, limit: 250 }),
        analyticsService.getHotspots({
          ...range,
          eps_km: Number(epsKm) || 0.5,
          min_samples: Number(minSamples) || 3,
        }),
      ]);
      if (seq !== requestSeqRef.current) return;
      setOverview(ov);
      setTrends(tr);
      setCategories(cat);
      setDepartments(dept);
      setGeoPoints(geo.points);
      setHotspotResult(hs);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setError(err as ApiError);
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [backendConfigured, clearMapSelection, endDate, epsKm, minSamples, startDate]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const activeMapPoints = useMemo<GeographicComplaintPoint[]>(() => {
    if (!hotspotResult) return geoPoints;
    const hasDetailedPayload =
      hotspotResult.hotspots.some((h) => h.complaints !== undefined) ||
      hotspotResult.noise_complaints !== undefined;
    if (!hasDetailedPayload) {
      return geoPoints;
    }
    const items: HotspotComplaintItem[] = [
      ...hotspotResult.hotspots.flatMap((h) => h.complaints ?? []),
      ...(hotspotResult.noise_complaints ?? []),
    ];
    return items.map((item) => ({
      id: item.complaint_id,
      complaint_id: item.complaint_id,
      tracking_id: item.tracking_id,
      title: `${item.category_name} Report`,
      short_description: item.short_description,
      created_at: item.created_at,
      category_name: item.category_name,
      status: formatStatusLabel(item.status),
      priority: null,
      latitude: item.latitude,
      longitude: item.longitude,
    }));
  }, [geoPoints, hotspotResult]);

  const selectedCluster = useMemo(
    () =>
      selectedClusterId !== null
        ? hotspotResult?.hotspots.find((h) => h.cluster_id === selectedClusterId) ?? null
        : null,
    [hotspotResult, selectedClusterId],
  );

  const selectedComplaints = useMemo<HotspotComplaintItem[]>(() => {
    if (selectedCluster) {
      return selectedCluster.complaints ?? [];
    }
    if (selectedNoiseOnly) {
      return hotspotResult?.noise_complaints ?? [];
    }
    return [];
  }, [hotspotResult, selectedCluster, selectedNoiseOnly]);

  const hasSelection = selectedCluster !== null || selectedNoiseOnly;

  const mapCenter: [number, number] =
    hotspotResult && hotspotResult.hotspots.length > 0
      ? [
          hotspotResult.hotspots[0].center_latitude,
          hotspotResult.hotspots[0].center_longitude,
        ]
      : activeMapPoints.length > 0
        ? [activeMapPoints[0].latitude, activeMapPoints[0].longitude]
        : [33.6844, 73.0479];

  return (
    <div>
      <PageHeader
        title="DBSCAN Geographic Hotspot Analytics"
        description="Haversine density clustering across validated complaint coordinates (excludes Citizen PII)."
        breadcrumbs={[
          { label: 'Admin', to: '/admin/dashboard' },
          { label: 'Hotspot Analytics' },
        ]}
      />

      <Card className="mb-6">
        <div className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <InputField
            id="analytics-start"
            label="Start Date"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
          <InputField
            id="analytics-end"
            label="End Date"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
          <InputField
            id="dbscan-eps"
            label="Radius eps_km (0.1–100)"
            type="number"
            step="0.1"
            min="0.1"
            max="100"
            value={epsKm}
            onChange={(e) => setEpsKm(e.target.value)}
          />
          <InputField
            id="dbscan-min"
            label="Min Samples (2–1000)"
            type="number"
            min="2"
            max="1000"
            value={minSamples}
            onChange={(e) => setMinSamples(e.target.value)}
          />
          <div className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-1">
            <Button
              variant="copper"
              className="flex-1 whitespace-nowrap"
              onClick={loadAnalytics}
              leftIcon={<RefreshCw className="h-4 w-4 shrink-0" />}
            >
              Run Query
            </Button>
            <Button
              variant="outline"
              size="md"
              title="Reset default 30-day window and DBSCAN parameters"
              onClick={() => {
                const win = getDefaultHotspotWindow();
                setStartDate(win.start);
                setEndDate(win.end);
                setEpsKm('0.5');
                setMinSamples('3');
              }}
              leftIcon={<RotateCcw className="h-3.5 w-3.5 shrink-0" />}
            >
              Reset
            </Button>
          </div>
        </div>
      </Card>

      {loading ? (
        <LoadingSkeleton variant="table" count={5} />
      ) : error ? (
        <ErrorState
          message={error.message}
          isBackendUnavailable={error.isBackendUnavailable}
          onRetry={loadAnalytics}
        />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiStatCard
              label="Active Unresolved Complaints"
              value={hotspotResult?.total_matching_complaints ?? overview?.total_complaints}
              icon={<MapPin className="h-5 w-5" />}
              accent="accent"
            />
            <KpiStatCard
              label="Hotspot Clusters"
              value={hotspotResult?.cluster_count}
              icon={<ShieldAlert className="h-5 w-5" />}
              accent="copper"
            />
            <KpiStatCard
              label="Clustered Complaints"
              value={hotspotResult?.clustered_complaint_count}
              icon={<CheckCircle2 className="h-5 w-5" />}
              accent="sage"
            />
            <KpiStatCard
              label="Isolated / Noise Points"
              value={hotspotResult?.noise_count}
              icon={<MapPin className="h-5 w-5" />}
              accent="neutral"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-8">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-civic-text">
                    DBSCAN Geographic Cluster Map
                  </h2>
                  <p className="text-xs text-civic-muted">
                    Clusters form when &ge; {hotspotResult?.min_samples ?? minSamples} unresolved complaints fall within {hotspotResult?.eps_km ?? epsKm} km ({hotspotResult?.distance_metric ?? 'haversine'} metric &bull; {hotspotResult?.total_valid_complaints ?? 0} valid unresolved, {hotspotResult?.excluded_invalid_count ?? 0} invalid coords, {hotspotResult?.excluded_resolved_count ?? 0} resolved/terminal excluded).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge
                    label={`eps=${hotspotResult?.eps_km ?? epsKm} km | min=${hotspotResult?.min_samples ?? minSamples}`}
                    tone="sage"
                  />
                  <StatusBadge
                    label={`${hotspotResult?.cluster_count ?? 0} Active Clusters`}
                    tone={hotspotResult && hotspotResult.cluster_count > 0 ? 'copper' : 'sage'}
                  />
                  {hasSelection && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={clearMapSelection}
                      leftIcon={<X className="h-3.5 w-3.5" />}
                    >
                      Show All Clusters
                    </Button>
                  )}
                </div>
              </div>
              <CivicMap
                center={mapCenter}
                points={activeMapPoints}
                hotspots={hotspotResult?.hotspots ?? []}
                noiseComplaintIds={hotspotResult?.noise_complaint_ids ?? []}
                selectedClusterId={selectedClusterId}
                selectedNoiseOnly={selectedNoiseOnly}
                focusedComplaintId={focusedComplaintId}
                heightClassName="h-[380px]"
              />
              {hotspotResult && (
                <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-civic-border bg-civic-bg-secondary px-3.5 py-2.5 text-[11px] text-civic-muted">
                  <span className="font-semibold text-civic-text">Map Legend:</span>
                  {hotspotResult.hotspots.map((cluster) => (
                    <span key={cluster.hotspot_id} className="inline-flex items-center gap-1.5">
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: getClusterColor(cluster.cluster_id) }}
                      />
                      <span className="font-mono text-civic-text">
                        Cluster #{cluster.cluster_id} ({cluster.complaint_count})
                      </span>
                    </span>
                  ))}
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-2.5 rounded-full border border-dashed border-[#18241F] bg-[#64748B]" />
                    <span className="font-mono text-civic-muted">
                      Noise / Outlier ({hotspotResult.noise_count})
                    </span>
                  </span>
                </div>
              )}
            </Card>

            <Card className="lg:col-span-4">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-civic-text">
                    Cluster Breakdown
                  </h2>
                  <p className="text-[11px] text-civic-muted">
                    Select any cluster or Noise group to inspect points
                  </p>
                </div>
                {hasSelection && (
                  <button
                    type="button"
                    onClick={clearMapSelection}
                    className="rounded-lg border border-civic-border px-2.5 py-1 text-[11px] font-semibold text-civic-sage transition hover:border-civic-accent hover:bg-civic-bg-secondary"
                  >
                    Show All
                  </button>
                )}
              </div>
              {!hotspotResult || (hotspotResult.hotspots.length === 0 && hotspotResult.noise_count === 0) ? (
                <EmptyState
                  title="0 Unresolved Geo Complaints"
                  description="No unresolved complaints with valid coordinates matched the current filters."
                />
              ) : (
                <div className="max-h-[380px] space-y-3 overflow-y-auto pr-1">
                  {hotspotResult.hotspots.length === 0 && (
                    <div className="rounded-xl border border-civic-border bg-civic-bg-secondary/60 p-3 text-xs text-civic-muted">
                      <p className="font-semibold text-civic-text">0 Hotspot Clusters Detected</p>
                      <p className="mt-0.5 text-[11px]">
                        Fewer than {hotspotResult.min_samples} unresolved complaints share proximity within {hotspotResult.eps_km} km. Select Noise below to view isolated reports.
                      </p>
                    </div>
                  )}
                  {hotspotResult.hotspots.map((cluster) => {
                    const clusterColor = getClusterColor(cluster.cluster_id);
                    const isSelected = selectedClusterId === cluster.cluster_id;
                    return (
                      <button
                        type="button"
                        key={cluster.hotspot_id}
                        aria-pressed={isSelected}
                        onClick={() => {
                          if (isSelected) {
                            clearMapSelection();
                          } else {
                            setSelectedClusterId(cluster.cluster_id);
                            setSelectedNoiseOnly(false);
                            setFocusedComplaintId(null);
                          }
                        }}
                        className={`w-full rounded-xl border p-3.5 text-left text-xs transition ${
                          isSelected
                            ? 'border-civic-accent bg-civic-accent/10 ring-2 ring-civic-accent/25'
                            : 'border-civic-border bg-civic-bg-secondary hover:border-civic-accent/60 hover:bg-civic-card'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2 font-mono font-bold text-civic-text">
                            <span
                              className="inline-block h-3 w-3 rounded-full"
                              style={{ backgroundColor: clusterColor }}
                            />
                            Cluster #{cluster.cluster_id}
                            {isSelected && (
                              <span className="rounded-full bg-civic-accent px-2 py-0.5 text-[10px] font-semibold text-white">
                                Selected
                              </span>
                            )}
                          </span>
                          <StatusBadge label={`${cluster.complaint_count} reports`} tone="copper" />
                        </div>
                        <p className="mt-1 font-mono text-[11px] text-civic-muted">
                          ID: {cluster.hotspot_id} &bull; Center: {cluster.center_latitude.toFixed(4)}, {cluster.center_longitude.toFixed(4)} (r={cluster.radius_km.toFixed(2)} km)
                        </p>
                        <p className="mt-1 font-mono text-[10px] text-civic-sage">
                          Complaint IDs: [{cluster.complaint_ids.join(', ')}]
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {cluster.category_distribution.map((cd) => (
                            <span
                              key={cd.category_id}
                              className="rounded-md border border-civic-border bg-civic-card px-2 py-0.5 text-[10px] text-civic-text"
                            >
                              {cd.category_name}: {cd.count}
                            </span>
                          ))}
                        </div>
                      </button>
                    );
                  })}
                  {hotspotResult.noise_complaint_ids.length > 0 && (
                    <button
                      type="button"
                      aria-pressed={selectedNoiseOnly}
                      onClick={() => {
                        if (selectedNoiseOnly) {
                          clearMapSelection();
                        } else {
                          setSelectedClusterId(null);
                          setSelectedNoiseOnly(true);
                          setFocusedComplaintId(null);
                        }
                      }}
                      className={`w-full rounded-xl border border-dashed p-3 text-left text-xs transition ${
                        selectedNoiseOnly
                          ? 'border-civic-accent bg-civic-accent/10 ring-2 ring-civic-accent/25'
                          : 'border-civic-border bg-civic-bg-secondary/70 hover:border-civic-accent/60 hover:bg-civic-card'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 font-semibold text-civic-text">
                          <span className="inline-block h-2.5 w-2.5 rounded-full border border-dashed border-[#18241F] bg-[#64748B]" />
                          Noise / Outlier Points ({hotspotResult.noise_count})
                          {selectedNoiseOnly && (
                            <span className="rounded-full bg-civic-accent px-2 py-0.5 text-[10px] font-semibold text-white">
                              Selected
                            </span>
                          )}
                        </span>
                        <StatusBadge label="Unclustered (-1)" tone="neutral" />
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-civic-muted">
                        Complaint IDs: [{hotspotResult.noise_complaint_ids.join(', ')}]
                      </p>
                      <p className="mt-1 text-[11px] text-civic-muted">
                        Fewer than {hotspotResult.min_samples} unresolved complaints within {hotspotResult.eps_km} km radius — not assigned to any DBSCAN cluster.
                      </p>
                    </button>
                  )}
                </div>
              )}
            </Card>
          </div>

          {hasSelection && hotspotResult && (
            <Card>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-civic-border pb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedCluster ? (
                      <>
                        <span
                          className="inline-block h-3.5 w-3.5 rounded-full"
                          style={{ backgroundColor: getClusterColor(selectedCluster.cluster_id) }}
                        />
                        <h3 className="font-display text-base font-bold text-civic-text">
                          Cluster #{selectedCluster.cluster_id} Unresolved Complaints ({selectedComplaints.length})
                        </h3>
                        <StatusBadge label={selectedCluster.hotspot_id} tone="sage" />
                      </>
                    ) : (
                      <>
                        <span className="inline-block h-3.5 w-3.5 rounded-full border border-dashed border-[#18241F] bg-[#64748B]" />
                        <h3 className="font-display text-base font-bold text-civic-text">
                          Noise / Outlier Unresolved Complaints ({selectedComplaints.length})
                        </h3>
                        <StatusBadge label="Not Assigned to Any Cluster" tone="neutral" />
                      </>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-civic-muted">
                    {selectedCluster
                      ? `Center: ${selectedCluster.center_latitude.toFixed(4)}, ${selectedCluster.center_longitude.toFixed(4)} • Radius: ${selectedCluster.radius_km.toFixed(2)} km • Click a complaint below to focus and open its map marker.`
                      : `Isolated complaints with fewer than ${hotspotResult.min_samples} neighbors within ${hotspotResult.eps_km} km (label -1). Click any item to focus its map marker.`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {focusedComplaintId !== null && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setFocusedComplaintId(null)}
                      leftIcon={<Crosshair className="h-3.5 w-3.5" />}
                    >
                      Back to Full {selectedCluster ? `Cluster #${selectedCluster.cluster_id}` : 'Noise View'}
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={clearMapSelection}
                    leftIcon={<X className="h-3.5 w-3.5" />}
                  >
                    Return to All Clusters
                  </Button>
                </div>
              </div>

              {selectedComplaints.length === 0 ? (
                <EmptyState
                  title="No Unresolved Complaints in Selection"
                  description="All records matching this selection were filtered out or resolved."
                />
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {selectedComplaints.map((complaint) => {
                    const isFocused = focusedComplaintId === complaint.complaint_id;
                    return (
                      <button
                        type="button"
                        key={complaint.complaint_id}
                        aria-pressed={isFocused}
                        onClick={() => setFocusedComplaintId(complaint.complaint_id)}
                        className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition ${
                          isFocused
                            ? 'border-civic-accent bg-civic-accent/10 ring-2 ring-civic-accent/30'
                            : 'border-civic-border bg-civic-bg-secondary hover:border-civic-accent/60 hover:bg-civic-card'
                        }`}
                      >
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-civic-sage">
                              {complaint.tracking_id} (#{complaint.complaint_id})
                            </span>
                            <div className="flex items-center gap-1.5">
                              <StatusBadge label={complaint.category_name} tone="sage" />
                              <StatusBadge label={formatStatusLabel(complaint.status)} tone="copper" />
                            </div>
                          </div>
                          <p className="mt-2 text-xs leading-relaxed text-civic-text">
                            {complaint.short_description || 'No description summary provided.'}
                          </p>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-civic-border/70 pt-2 text-[11px] text-civic-muted">
                          <span>Submitted: {new Date(complaint.created_at).toLocaleString()}</span>
                          <span className="font-mono">
                            Loc: {complaint.latitude.toFixed(5)}, {complaint.longitude.toFixed(5)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </Card>
          )}

          {hotspotResult && (
            <Card>
              <div className="flex items-start gap-3">
                <Info className="mt-0.5 h-5 w-5 shrink-0 text-civic-sage" />
                <div className="space-y-1.5 text-xs leading-relaxed text-civic-muted">
                  <p className="font-display text-sm font-bold text-civic-text">
                    How DBSCAN Hotspot Clustering Works ({hotspotResult.algorithm} &bull; {hotspotResult.distance_metric})
                  </p>
                  <p>
                    Coordinates are converted to radians and clustered using great-circle <strong className="text-civic-text">Haversine distance</strong> with configured{' '}
                    <code className="font-mono text-civic-sage">eps_km = {hotspotResult.eps_km}</code> km and{' '}
                    <code className="font-mono text-civic-sage">min_samples = {hotspotResult.min_samples}</code>. Any complaint with at least {hotspotResult.min_samples} complaints inside its {hotspotResult.eps_km} km radius becomes a core point, and density-reachable neighbors form the same cluster; isolated complaints are labeled as <code className="font-mono text-civic-copper-light">Noise (-1)</code>.
                  </p>
                  <p>
                    <strong className="text-civic-text">Active Unresolved Filter:</strong> Only unresolved statuses (
                    {(hotspotResult.eligible_statuses ?? ['submitted', 'under_review', 'assigned', 'in_progress', 'reopened'])
                      .map(formatStatusLabel)
                      .join(', ')}
                    ) are included in DBSCAN clustering. Terminal statuses (
                    {(hotspotResult.excluded_statuses ?? ['resolved', 'closed', 'rejected_by_officer'])
                      .map(formatStatusLabel)
                      .join(', ')}
                    ) remain preserved in the database and are excluded before analysis ({hotspotResult.excluded_resolved_count ?? 0} currently excluded in this date window).
                  </p>
                </div>
              </div>
            </Card>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <h2 className="mb-4 font-display text-base font-bold text-civic-text">
                Complaint Trends
              </h2>
              <ComplaintTrendsChart data={trends} />
            </Card>
            <Card>
              <h2 className="mb-4 font-display text-base font-bold text-civic-text">
                Category Distribution
              </h2>
              <CategoryDistributionChart data={categories} />
            </Card>
          </div>

          <Card>
            <h2 className="mb-4 font-display text-base font-bold text-civic-text">
              Department SLA &amp; Resolution Throughput
            </h2>
            <DepartmentPerformanceChart data={departments} />
          </Card>
        </div>
      )}
    </div>
  );
}
