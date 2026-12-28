import { Camera, Clock, ScanSearch } from 'lucide-react';
import { Card, ProtectedImage, StatusBadge } from '@/components/common';
import { resolveYoloImageAnalysis } from '@/services/api';
import type { Complaint } from '@/types';
import { formatDisplayDateTime } from '@/utils';

interface YoloImageAnalysisCardProps {
  complaint: Complaint;
  audience?: 'citizen' | 'officer' | 'admin';
}

export function YoloImageAnalysisCard({
  complaint,
  audience = 'citizen',
}: YoloImageAnalysisCardProps) {
  const analysis = resolveYoloImageAnalysis(complaint);
  const detections = analysis.detections ?? [];
  const hasRealDetections =
    analysis.status === 'completed' && analysis.is_placeholder === false;
  const images = complaint.images ?? [];

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-civic-border pb-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-civic-accent/40 bg-civic-accent/15 text-civic-sage">
            <ScanSearch className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-sm font-bold text-civic-text sm:text-base">
              {audience === 'citizen'
                ? 'Photographic Evidence Assessment'
                : 'YOLO Visual Evidence Analysis'}
            </h2>
            <p className="text-[11px] text-civic-muted">
              {audience === 'citizen'
                ? 'Visual review support for submitted photographs'
                : 'Initial model scope: Pothole & Garbage detection with bounding-box overlays'}
            </p>
          </div>
        </div>
        <StatusBadge
          label={
            hasRealDetections
              ? `${detections.length} Detection(s)`
              : 'Image Analysis — Awaiting Model Integration'
          }
          tone={hasRealDetections ? 'success' : 'copper'}
        />
      </div>

      {images.length === 0 ? (
        <div className="flex items-center gap-3 rounded-xl border border-civic-border bg-civic-bg-secondary p-4 text-xs text-civic-muted">
          <Camera className="h-4 w-4 shrink-0 text-civic-sage" aria-hidden="true" />
          <span>No photographs were uploaded with this complaint.</span>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
          {images.map((img) => {
            const imgDetections = hasRealDetections
              ? detections.filter((d) => String(d.image_id) === String(img.id))
              : [];

            return (
              <div
                key={img.id}
                className="overflow-hidden rounded-xl border border-civic-border bg-civic-bg-secondary"
              >
                <div className="relative aspect-[4/3] w-full">
                  <ProtectedImage
                    protectedUrl={img.download_url}
                    alt={img.original_filename}
                    className="h-full w-full"
                  />

                  {/* Render real YOLO bounding boxes ONLY when non-placeholder backend results exist */}
                  {imgDetections.length > 0 && (
                    <svg
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      className="pointer-events-none absolute inset-0 h-full w-full"
                    >
                      {imgDetections.map((det, idx) => (
                        <g key={det.id ?? idx}>
                          <rect
                            x={det.bbox.x * 100}
                            y={det.bbox.y * 100}
                            width={det.bbox.width * 100}
                            height={det.bbox.height * 100}
                            fill="rgba(213, 174, 131, 0.14)"
                            stroke="#D5AE83"
                            strokeWidth="1.5"
                          />
                        </g>
                      ))}
                    </svg>
                  )}
                </div>

                <div className="space-y-1.5 p-2.5 text-[11px]">
                  <p className="truncate font-medium text-civic-text">{img.original_filename}</p>
                  {imgDetections.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {imgDetections.map((det, idx) => (
                        <span
                          key={det.id ?? idx}
                          className="rounded border border-[#b4d64f] bg-[#C9E76A]/35 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#123B32]"
                        >
                          {det.label} ({Math.round(det.confidence * 100)}%)
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="inline-flex items-center gap-1 text-[10px] text-civic-muted">
                      <Clock className="h-3 w-3 text-civic-copper" aria-hidden="true" />
                      {hasRealDetections
                        ? 'No target issues detected'
                        : 'Awaiting model integration'}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!hasRealDetections && (
        <div className="rounded-xl border border-dashed border-civic-border bg-civic-bg p-3.5 text-xs leading-relaxed text-civic-muted">
          <p className="font-semibold text-civic-text">
            Image Analysis — Awaiting Model Integration
          </p>
          <p className="mt-1">
            {audience === 'citizen'
              ? 'Your uploaded photographs are stored securely for officer inspection. Automated photo detection will assist future reviews when connected.'
              : 'Prepared for future YOLO inference (initial scope: pothole and garbage detection). Real bounding boxes, issue labels, and confidence scores will display here once trained weights are connected.'}
          </p>
        </div>
      )}

      {hasRealDetections && analysis.analyzed_at && (
        <p className="text-[11px] text-civic-muted">
          Completed {formatDisplayDateTime(analysis.analyzed_at)}
          {analysis.model_name ? ` (${analysis.model_name})` : ''}
        </p>
      )}
    </Card>
  );
}
