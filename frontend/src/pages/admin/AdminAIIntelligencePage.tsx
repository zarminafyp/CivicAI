import { Brain, CheckCircle2, CopyCheck, Cpu, Eye, Gauge, MapPinned } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PLANNED_AI_CAPABILITIES, PlannedAIModuleCard } from '@/components/ai';
import { CategoryDistributionChart, PriorityDistributionChart } from '@/components/charts';
import { Button, Card, ErrorState, LoadingSkeleton, StatusBadge } from '@/components/common';
import { KpiStatCard, PageHeader } from '@/components/portal';
import { getClusterColor } from '@/components/maps/CivicMap';
import { useAuth } from '@/hooks';
import { AI_MODEL_INTEGRATION_CONTRACTS, adminService, analyticsService } from '@/services/api';
import type {
  AIAnalyticsOverviewResponse,
  ApiError,
  CategoryAnalyticsItem,
  Complaint,
  DuplicateAnalyticsResponse,
  GlobalDuplicateQueueItem,
  HotspotAnalysisResponse,
  PriorityAnalyticsResponse,
} from '@/types';
import { formatAnalyticsNumber } from '@/utils';

export function AdminAIIntelligencePage() {
  const { backendConfigured } = useAuth();
  const [aiOverview, setAiOverview] = useState<AIAnalyticsOverviewResponse | null>(null);
  const [dupAnalytics, setDupAnalytics] = useState<DuplicateAnalyticsResponse | null>(null);
  const [priorityStats, setPriorityStats] = useState<PriorityAnalyticsResponse | null>(null);
  const [categories, setCategories] = useState<CategoryAnalyticsItem[]>([]);
  const [hotspotSummary, setHotspotSummary] = useState<HotspotAnalysisResponse | null>(null);
  const [recentComplaints, setRecentComplaints] = useState<Complaint[]>([]);
  const [duplicateItems, setDuplicateItems] = useState<GlobalDuplicateQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  const loadAiCenter = useCallback(async () => {
    if (!backendConfigured) {
      setLoading(false);
      setError({
        status: 0,
        code: 'BACKEND_UNAVAILABLE',
        message:
          'Admin AI telemetry reads /admin/analytics/ai, /duplicates, /priorities, /categories, and /hotspots once VITE_API_BASE_URL is configured.',
        isBackendUnavailable: true,
      });
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [aiRes, dupRes, prio, cats, hotspots, complaintsRes, globalDups] = await Promise.all([
        analyticsService.getAiAnalytics(),
        analyticsService.getDuplicateAnalytics(),
        analyticsService.getPriorityDistribution(),
        analyticsService.getCategoryDistribution(),
        analyticsService.getHotspots({ eps_km: 0.5, min_samples: 3 }),
        adminService.listAllComplaints({ skip: 0, limit: 15 }),
        adminService.listGlobalDuplicates({ skip: 0, limit: 10 }),
      ]);
      setAiOverview(aiRes);
      setDupAnalytics(dupRes);
      setPriorityStats(prio);
      setCategories(cats);
      setHotspotSummary(hotspots);
      setRecentComplaints(complaintsRes.items);
      setDuplicateItems(globalDups.items);
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setLoading(false);
    }
  }, [backendConfigured]);

  useEffect(() => {
    void loadAiCenter();
  }, [loadAiCenter]);

  return (
    <div>
      <PageHeader
        title="Admin AI Intelligence Center"
        description="Verified telemetry from GET /admin/analytics/ai and /admin/analytics/duplicates alongside integration contracts for XGBoost and YOLO."
        breadcrumbs={[
          { label: 'Admin', to: '/admin/dashboard' },
          { label: 'AI Intelligence Center' },
        ]}
        actions={
          <>
            <Link to="/admin/duplicates">
              <Button variant="outline" leftIcon={<CopyCheck className="h-4 w-4 text-civic-copper" />}>
                Duplicate Review
              </Button>
            </Link>
            <Link to="/admin/analytics">
              <Button variant="copper" leftIcon={<MapPinned className="h-4 w-4" />}>
                Hotspot Map
              </Button>
            </Link>
          </>
        }
      />

      {/* Live Backend Model Telemetry (or fallback metadata cards when offline) */}
      {aiOverview ? (
        <div className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
          {aiOverview.models.map((m) => {
            const isIntegrated = m.integration_status === 'integrated';
            return (
              <Card key={m.model_key} className="flex flex-col justify-between space-y-3 overflow-hidden">
                <div>
                  <div className="flex flex-col items-start gap-1.5">
                    <StatusBadge
                      label={isIntegrated ? 'Integrated' : 'Not Integrated'}
                      tone={isIntegrated ? 'success' : 'copper'}
                      className="shrink-0"
                    />
                    <span className="w-full break-words font-mono text-[10.5px] font-bold tracking-tight text-civic-copper-light">
                      {m.model_key.toUpperCase()}
                    </span>
                  </div>
                  <h3 className="mt-2 font-display text-sm font-bold text-civic-text">
                    {m.display_name}
                  </h3>
                  <p className="mt-1 break-words text-[11px] text-civic-muted">
                    Mode: <code className="font-mono text-civic-sage">{m.runtime_mode}</code>
                    {m.model_version ? ` • ${m.model_version}` : ''}
                  </p>
                </div>

                <div className="space-y-1.5 rounded-xl border border-civic-border bg-civic-bg-secondary p-2.5 text-[11px] text-civic-muted">
                  <div className="flex items-center justify-between gap-2">
                    <span>Recorded Runs:</span>
                    <strong className="shrink-0 font-mono text-civic-text">{m.total_recorded_runs}</strong>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>Real / Placeholder:</span>
                    <strong className="shrink-0 whitespace-nowrap font-mono text-civic-sage">
                      {m.real_runs} / {m.placeholder_runs}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span>Avg Inference:</span>
                    <strong className="shrink-0 whitespace-nowrap font-mono text-civic-text">
                      {formatAnalyticsNumber(m.average_inference_ms, ' ms')}
                    </strong>
                  </div>
                  <p className="pt-1 text-[10px] leading-snug text-civic-muted/90">{m.notes}</p>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <div className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
          {PLANNED_AI_CAPABILITIES.map((cap) => (
            <PlannedAIModuleCard key={cap.id} capability={cap} />
          ))}
        </div>
      )}

      {/* Live Telemetry Section */}
      {loading ? (
        <LoadingSkeleton variant="card" count={4} />
      ) : error ? (
        <ErrorState
          message={error.message}
          isBackendUnavailable={error.isBackendUnavailable}
          onRetry={loadAiCenter}
        />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiStatCard
              label="Total Evaluated Cases"
              value={aiOverview?.total_complaints ?? priorityStats?.total_complaints}
              icon={<Brain className="h-5 w-5" />}
              accent="accent"
              helper={`XLM-R Suggestions: ${aiOverview?.complaints_with_ai_suggested_category ?? 0}`}
            />
            <KpiStatCard
              label="AI Priority Predictions"
              value={aiOverview?.complaints_with_ai_suggested_priority ?? priorityStats?.ai_suggested_total}
              icon={<Gauge className="h-5 w-5" />}
              accent="copper"
              helper="0 while XGBoost is Not Integrated"
            />
            <KpiStatCard
              label="Admin Priority Overrides"
              value={priorityStats?.admin_overridden_count}
              icon={<CheckCircle2 className="h-5 w-5" />}
              accent="sage"
              helper={
                priorityStats ? `${priorityStats.override_percentage}% of total` : undefined
              }
            />
            <KpiStatCard
              label="DBSCAN Hotspot Clusters"
              value={hotspotSummary?.cluster_count}
              icon={<MapPinned className="h-5 w-5" />}
              accent="copper"
              helper={
                hotspotSummary
                  ? `${hotspotSummary.clustered_complaint_count} clustered complaints`
                  : undefined
              }
            />
          </div>

          {dupAnalytics && (
            <Card className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-civic-text">
                  E5 v2.1 Duplicate Detection &amp; Date-Conflict Audit Stats
                </h2>
                <StatusBadge label="GET /admin/analytics/duplicates" tone="sage" />
              </div>
              <div className="grid gap-3 text-xs sm:grid-cols-3 lg:grid-cols-6">
                <div className="rounded-xl border border-civic-border bg-civic-bg-secondary p-3">
                  <p className="text-civic-muted">Flagged Matches</p>
                  <p className="mt-1 font-display text-lg font-bold text-civic-text">
                    {dupAnalytics.flagged_count}
                  </p>
                </div>
                <div className="rounded-xl border border-civic-border bg-civic-bg-secondary p-3">
                  <p className="text-civic-muted">Confirmed</p>
                  <p className="mt-1 font-display text-lg font-bold text-civic-sage">
                    {dupAnalytics.confirmed_duplicate_count}
                  </p>
                </div>
                <div className="rounded-xl border border-civic-border bg-civic-bg-secondary p-3">
                  <p className="text-civic-muted">Dismissed</p>
                  <p className="mt-1 font-display text-lg font-bold text-civic-text">
                    {dupAnalytics.dismissed_count}
                  </p>
                </div>
                <div className="rounded-xl border border-civic-border bg-civic-bg-secondary p-3">
                  <p className="text-civic-muted">Missing Date</p>
                  <p className="mt-1 font-display text-lg font-bold text-civic-copper-light">
                    {dupAnalytics.uncertain_date_matches_count}
                  </p>
                </div>
                <div className="rounded-xl border border-civic-border bg-civic-bg-secondary p-3">
                  <p className="text-civic-muted">Date Suppressed</p>
                  <p className="mt-1 font-display text-lg font-bold text-civic-text">
                    {dupAnalytics.date_conflicts_suppressed_count}
                  </p>
                </div>
                <div className="rounded-xl border border-civic-border bg-civic-bg-secondary p-3">
                  <p className="text-civic-muted">Avg Similarity</p>
                  <p className="mt-1 font-display text-lg font-bold text-civic-sage">
                    {typeof dupAnalytics.average_similarity_score === 'number'
                      ? `${(dupAnalytics.average_similarity_score * 100).toFixed(1)}%`
                      : 'N/A'}
                  </p>
                </div>
              </div>
            </Card>
          )}

          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-civic-text">
                  Category Volume (XLM-R Target Domains)
                </h2>
                <StatusBadge label="Live Categories" tone="success" />
              </div>
              <CategoryDistributionChart data={categories} />
            </Card>

            <Card className="lg:col-span-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-civic-text">
                  Final Priority Mix
                </h2>
                <StatusBadge label="XGBoost Not Integrated" tone="copper" />
              </div>
              <PriorityDistributionChart
                data={priorityStats?.final_priority_distribution ?? []}
              />
            </Card>
          </div>

          {/* Live XLM-RoBERTa Classification Results */}
          <Card>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-civic-border pb-3">
              <div>
                <h2 className="font-display text-base font-bold text-civic-text">
                  XLM-RoBERTa Live Classification Output
                </h2>
                <p className="text-xs text-civic-muted">
                  Real multilingual predictions (EN / Urdu / Roman Urdu) stored in{' '}
                  <code className="font-mono text-civic-sage">ai_analyses</code>. Predictions &ge; 60% populate{' '}
                  <code className="font-mono text-civic-sage">ai_suggested_category_id</code>; low-confidence predictions preserve citizen selection without auto-overwriting.
                </p>
              </div>
              <StatusBadge label="Threshold: 60.0%" tone="sage" />
            </div>

            {recentComplaints.length === 0 ? (
              <p className="text-xs text-civic-muted">No complaints recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-civic-border text-[11px] uppercase tracking-wider text-civic-muted">
                      <th className="py-2 pr-3">Tracking ID</th>
                      <th className="py-2 pr-3">Original Complaint</th>
                      <th className="py-2 pr-3">Citizen Category / Dept</th>
                      <th className="py-2 pr-3">XLM-R Predicted</th>
                      <th className="py-2 pr-3">Confidence</th>
                      <th className="py-2 pr-3">Threshold (&ge;0.60)</th>
                      <th className="py-2">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-civic-border/60">
                    {recentComplaints.map((c) => {
                      const ai = c.ai_text_analysis;
                      const confPct =
                        typeof ai?.confidence_score === 'number'
                          ? `${(ai.confidence_score * 100).toFixed(1)}%`
                          : 'N/A';
                      const above = ai?.above_threshold === true;
                      return (
                        <tr key={c.id} className="hover:bg-civic-bg-secondary/60">
                          <td className="py-2.5 pr-3 font-mono font-bold text-civic-copper-light">
                            {c.tracking_id}
                          </td>
                          <td className="max-w-[260px] py-2.5 pr-3">
                            <p className="truncate font-semibold text-civic-text">{c.title}</p>
                            <p className="truncate text-[11px] text-civic-muted">{c.description}</p>
                          </td>
                          <td className="py-2.5 pr-3 text-civic-muted">
                            <span className="font-semibold text-civic-text">
                              {c.category?.name ?? `#${c.category_id}`}
                            </span>
                            {c.department?.code ? ` (${c.department.code})` : ''}
                          </td>
                          <td className="py-2.5 pr-3 font-semibold text-civic-sage">
                            {ai?.predicted_label ?? 'Unavailable'}
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-civic-text">
                            {confPct}
                            {typeof ai?.inference_ms === 'number' && (
                              <span className="block text-[10px] text-civic-muted">
                                {ai.inference_ms.toFixed(0)} ms
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 pr-3">
                            <StatusBadge
                              label={above ? 'Above (Stored)' : 'Low Conf / Withheld'}
                              tone={above ? 'success' : 'copper'}
                            />
                          </td>
                          <td className="py-2.5">
                            <Link
                              to={`/admin/complaints/${c.id}`}
                              className="font-semibold text-civic-sage hover:underline"
                            >
                              Inspect / Correct
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* Live E5 Duplicate Pairs & DBSCAN Hotspot Summary */}
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-civic-border pb-3">
                <div>
                  <h2 className="font-display text-base font-bold text-civic-text">
                    E5 v2.1 Semantic Duplicate Candidates
                  </h2>
                  <p className="text-xs text-civic-muted">
                    768-d L2-normalized embeddings with symmetric cosine similarity (&ge; 0.51 threshold). Human review only &mdash; never auto-merges.
                  </p>
                </div>
                <Link
                  to="/admin/duplicates"
                  className="text-xs font-semibold text-civic-sage hover:underline"
                >
                  Open Review Queue
                </Link>
              </div>

              {duplicateItems.length === 0 ? (
                <p className="text-xs text-civic-muted">
                  No flagged duplicate pairs in the queue yet. Submit a semantically similar complaint on the same incident date to see E5 flag it for review.
                </p>
              ) : (
                <div className="space-y-3">
                  {duplicateItems.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-civic-border bg-civic-bg-secondary p-3.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge duplicateStatus={item.review_status} />
                          <span className="font-mono font-bold text-civic-sage">
                            Cosine {item.similarity_score.toFixed(4)} ({(item.similarity_score * 100).toFixed(1)}%)
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-civic-muted">
                          {item.date_assessment.date_safety_decision}
                        </span>
                      </div>
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        <div>
                          <p className="font-mono text-[11px] text-civic-copper-light">
                            {item.complaint_tracking_id}
                          </p>
                          <p className="font-semibold text-civic-text">{item.complaint_title}</p>
                        </div>
                        <div>
                          <p className="font-mono text-[11px] text-civic-copper-light">
                            {item.matched_complaint_tracking_id}
                          </p>
                          <p className="font-semibold text-civic-text">
                            {item.matched_complaint_title}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="lg:col-span-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-civic-border pb-3">
                <div>
                  <h2 className="font-display text-base font-bold text-civic-text">
                    DBSCAN Geographic Clusters
                  </h2>
                  <p className="text-xs text-civic-muted">
                    Haversine radius{' '}
                    <code className="font-mono text-civic-sage">
                      eps={hotspotSummary?.eps_km ?? 0.5} km
                    </code>{' '}
                    &bull;{' '}
                    <code className="font-mono text-civic-sage">
                      min_samples={hotspotSummary?.min_samples ?? 3}
                    </code>
                  </p>
                </div>
                <Link
                  to="/admin/analytics"
                  className="text-xs font-semibold text-civic-sage hover:underline"
                >
                  View Cluster Map
                </Link>
              </div>

              {!hotspotSummary || hotspotSummary.hotspots.length === 0 ? (
                <p className="text-xs text-civic-muted">
                  No clusters formed under current DBSCAN parameters.
                </p>
              ) : (
                <div className="space-y-2.5 text-xs">
                  {hotspotSummary.hotspots.map((cluster) => (
                    <div
                      key={cluster.hotspot_id}
                      className="rounded-xl border border-civic-border bg-civic-bg-secondary p-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-2 font-mono font-bold text-civic-text">
                          <span
                            className="inline-block h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: getClusterColor(cluster.cluster_id) }}
                          />
                          Cluster #{cluster.cluster_id}
                        </span>
                        <StatusBadge label={`${cluster.complaint_count} complaints`} tone="copper" />
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-civic-muted">
                        Radius {cluster.radius_km.toFixed(2)} km &bull; IDs [{cluster.complaint_ids.join(', ')}]
                      </p>
                    </div>
                  ))}
                  <div className="rounded-xl border border-dashed border-civic-border bg-civic-bg-secondary/70 p-3">
                    <p className="font-semibold text-civic-text">
                      Noise / Outliers: {hotspotSummary.noise_count}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-civic-muted">
                      IDs: [{hotspotSummary.noise_complaint_ids.join(', ')}]
                    </p>
                  </div>
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* Honest Model Status Legend */}
      <Card className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Cpu className="h-5 w-5 text-civic-sage" />
            <div>
              <p className="font-display text-sm font-bold text-civic-text">
                Verification Policy
              </p>
              <p className="text-xs text-civic-muted">
                {aiOverview?.notice ??
                  'XGBoost Priority and YOLO Image Detection remain strictly marked Not Integrated until trained weights and backend inference endpoints are deployed.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Eye className="h-4 w-4 text-civic-copper" />
            <span className="text-xs font-semibold text-civic-copper-light">
              No synthetic AI scores fabricated
            </span>
          </div>
        </div>
      </Card>

      {/* Integration-Ready Model Contracts (XGBoost + Area Recurrence/SHAP & YOLO Pothole/Garbage) */}
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        <Card className="space-y-2.5">
          <StatusBadge label="Department Routing Adapter" tone="accent" />
          <h3 className="font-display text-sm font-bold text-civic-text">
            Automated Department Mapping
          </h3>
          <p className="text-xs leading-relaxed text-civic-muted">
            {AI_MODEL_INTEGRATION_CONTRACTS.departmentRouting.description}
          </p>
          <p className="font-mono text-[10px] text-civic-sage">
            {AI_MODEL_INTEGRATION_CONTRACTS.departmentRouting.expectedFields.join(' • ')}
          </p>
        </Card>

        <Card className="space-y-2.5">
          <StatusBadge label="XGBoost + SHAP Ready" tone="copper" />
          <h3 className="font-display text-sm font-bold text-civic-text">
            Priority &amp; Area Recurrence
          </h3>
          <p className="text-xs leading-relaxed text-civic-muted">
            {AI_MODEL_INTEGRATION_CONTRACTS.xgboostPriority.description}
          </p>
          <p className="font-mono text-[10px] text-civic-sage">
            {AI_MODEL_INTEGRATION_CONTRACTS.xgboostPriority.expectedFields.join(' • ')}
          </p>
        </Card>

        <Card className="space-y-2.5">
          <StatusBadge label="YOLO Scope: Pothole & Garbage" tone="copper" />
          <h3 className="font-display text-sm font-bold text-civic-text">
            Visual Detection Bounding Boxes
          </h3>
          <p className="text-xs leading-relaxed text-civic-muted">
            {AI_MODEL_INTEGRATION_CONTRACTS.yoloVision.description}
          </p>
          <p className="font-mono text-[10px] text-civic-sage">
            {AI_MODEL_INTEGRATION_CONTRACTS.yoloVision.expectedFields.join(' • ')}
          </p>
        </Card>
      </div>
    </div>
  );
}
