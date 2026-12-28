import L from 'leaflet';
import { MapPin } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { BRAND_COLORS } from '@/styles';
import type { GeographicComplaintPoint, HotspotClusterItem } from '@/types';
import { cn } from '@/utils';

const DEFAULT_MAP_CENTER: [number, number] = [33.6844, 73.0479];

const CLUSTER_COLORS = [
  '#16866A', // Emerald Forest
  '#D97706', // Warm Amber
  '#2563EB', // Cobalt Blue
  '#B42334', // Crimson
  '#7C3AED', // Violet
  '#0D9488', // Deep Teal
  '#DB2777', // Berry
] as const;

const NOISE_POINT_COLOR = '#64748B';

export function getClusterColor(clusterId: number): string {
  return CLUSTER_COLORS[Math.abs(clusterId) % CLUSTER_COLORS.length];
}

interface CivicMapProps {
  points?: GeographicComplaintPoint[];
  hotspots?: HotspotClusterItem[];
  noiseComplaintIds?: number[];
  selectedClusterId?: number | null;
  selectedNoiseOnly?: boolean;
  focusedComplaintId?: number | null;
  center?: [number, number];
  zoom?: number;
  heightClassName?: string;
  isDemoPreview?: boolean;
  interactivePicker?: boolean;
  selectedPosition?: { lat: number; lng: number } | null;
  onSelectPosition?: (lat: number, lng: number) => void;
  className?: string;
}

export function CivicMap({
  points = [],
  hotspots = [],
  noiseComplaintIds = [],
  selectedClusterId = null,
  selectedNoiseOnly = false,
  focusedComplaintId = null,
  center = DEFAULT_MAP_CENTER,
  zoom = 12,
  heightClassName = 'h-[380px]',
  isDemoPreview = false,
  interactivePicker = false,
  selectedPosition = null,
  onSelectPosition,
  className,
}: CivicMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const markersByIdRef = useRef<Map<number, L.CircleMarker>>(new Map());
  const centerLat = center[0];
  const centerLng = center[1];

  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return;

    const map = L.map(container, {
      center: [centerLat, centerLng],
      zoom,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    layerGroupRef.current = layerGroup;

    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapInstanceRef.current = null;
      layerGroupRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    map.setView([centerLat, centerLng], zoom);
  }, [centerLat, centerLng, zoom]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !interactivePicker || !onSelectPosition) return;

    const handleClick = (e: L.LeafletMouseEvent) => {
      onSelectPosition(
        Number(e.latlng.lat.toFixed(6)),
        Number(e.latlng.lng.toFixed(6)),
      );
    };

    map.on('click', handleClick);
    return () => {
      map.off('click', handleClick);
    };
  }, [interactivePicker, onSelectPosition]);

  useEffect(() => {
    const layerGroup = layerGroupRef.current;
    if (!layerGroup) return;

    layerGroup.clearLayers();
    markersByIdRef.current.clear();

    const clusterByComplaintId = new Map<number, { clusterId: number; color: string }>();
    const noiseSet = new Set<number>(noiseComplaintIds);
    const hasClusterContext = hotspots.length > 0 || noiseComplaintIds.length > 0;
    const isFilteredView = selectedClusterId !== null || selectedNoiseOnly;

    hotspots.forEach((cluster) => {
      const clusterColor = getClusterColor(cluster.cluster_id);
      const isSelectedCluster = selectedClusterId === cluster.cluster_id;
      const isDimmedCircle = isFilteredView && !isSelectedCluster;

      cluster.complaint_ids.forEach((cid) => {
        clusterByComplaintId.set(cid, {
          clusterId: cluster.cluster_id,
          color: clusterColor,
        });
      });

      const circle = L.circle([cluster.center_latitude, cluster.center_longitude], {
        radius: Math.max(cluster.radius_km * 1000, 180),
        color: clusterColor,
        fillColor: clusterColor,
        fillOpacity: isDimmedCircle ? 0.04 : isSelectedCluster ? 0.25 : 0.2,
        opacity: isDimmedCircle ? 0.2 : 0.95,
        weight: isSelectedCluster ? 3 : isDimmedCircle ? 1 : 2.5,
      });

      const cats = cluster.category_distribution
        .map((c) => `${c.category_name}: ${c.count}`)
        .join(', ');

      circle.bindPopup(
        `<div style="font-family: Inter, sans-serif; min-width: 200px; color: #273A35;">
          <div style="font-size: 11px; font-weight: 700; color: ${clusterColor}; text-transform: uppercase;">Cluster #${cluster.cluster_id} (${cluster.hotspot_id}) &bull; ${cluster.complaint_count} complaints</div>
          <div style="font-size: 12px; color: #556A63; margin-top: 4px;">Radius: ${cluster.radius_km.toFixed(2)} km</div>
          <div style="font-size: 12px; color: #273A35; margin-top: 4px;">${cats || 'No category mix'}</div>
        </div>`,
      );
      circle.addTo(layerGroup);
    });

    const visibleBoundsPoints: L.LatLngTuple[] = [];

    points.forEach((pt) => {
      const numericId = Number(pt.complaint_id ?? pt.id ?? -1);
      const clusterInfo = Number.isFinite(numericId)
        ? clusterByComplaintId.get(numericId)
        : undefined;
      const isNoise = !clusterInfo && hasClusterContext && noiseSet.has(numericId);

      const isActiveInFilter = !isFilteredView
        ? true
        : selectedNoiseOnly
          ? isNoise
          : clusterInfo?.clusterId === selectedClusterId;
      const isFocused = focusedComplaintId !== null && numericId === focusedComplaintId;

      if (isActiveInFilter) {
        visibleBoundsPoints.push([pt.latitude, pt.longitude]);
      }

      const color = clusterInfo
        ? clusterInfo.color
        : isNoise
          ? NOISE_POINT_COLOR
          : pt.priority === 'critical' || pt.priority === 'high'
            ? BRAND_COLORS.copper
            : BRAND_COLORS.primaryAccent;

      const marker = L.circleMarker([pt.latitude, pt.longitude], {
        radius: isFocused
          ? 11
          : !isActiveInFilter
            ? 5.5
            : isNoise
              ? selectedNoiseOnly
                ? 9.5
                : 7.5
              : isFilteredView
                ? 10
                : 8.5,
        fillColor: color,
        color: isFocused
          ? '#123B32'
          : isNoise
            ? '#18241F'
            : BRAND_COLORS.mainBg,
        weight: isFocused ? 3.5 : isNoise ? 2.2 : 2.5,
        dashArray: isNoise ? '3 3' : undefined,
        opacity: isActiveInFilter || isFocused ? 1 : 0.22,
        fillOpacity: isFocused
          ? 1
          : !isActiveInFilter
            ? 0.14
            : isNoise
              ? selectedNoiseOnly
                ? 0.92
                : 0.78
              : 0.95,
      });

      const code = pt.tracking_id ?? pt.reference_code ?? `#${pt.complaint_id ?? pt.id ?? ''}`;
      const badgeText = pt.is_demo ? 'Sample Coordinate' : pt.status;
      const categoryLabel = pt.category_name ?? 'Uncategorized';
      const submittedLine = pt.created_at
        ? `<div style="font-size: 11px; color: #556A63; margin-top: 2px;">Submitted: ${new Date(pt.created_at).toLocaleDateString()}</div>`
        : '';
      const descLine = pt.short_description
        ? `<div style="font-size: 11.5px; color: #273A35; margin-top: 4px; line-height: 1.35;">${pt.short_description}</div>`
        : '';
      const clusterTag = clusterInfo
        ? `<div style="font-size: 11px; font-weight: 700; color: ${clusterInfo.color}; margin-top: 4px;">DBSCAN: Cluster #${clusterInfo.clusterId}</div>`
        : isNoise
          ? `<div style="font-size: 11px; font-weight: 700; color: #475569; margin-top: 4px;">DBSCAN: Noise / Outlier (unclustered)</div>`
          : '';
      marker.bindPopup(
        `<div style="font-family: Inter, sans-serif; min-width: 210px; max-width: 260px; color: #273A35;">
          <div style="font-size: 11px; font-weight: 700; color: #147D64; text-transform: uppercase;">${code} &bull; ${badgeText}</div>
          <div style="font-size: 13px; font-weight: 700; margin-top: 3px;">${pt.title ?? categoryLabel}</div>
          <div style="font-size: 12px; color: #556A63; margin-top: 2px;">Category: ${categoryLabel}</div>
          ${submittedLine}
          <div style="font-size: 11px; font-family: monospace; color: #556A63; margin-top: 2px;">${pt.latitude.toFixed(4)}, ${pt.longitude.toFixed(4)}</div>
          ${descLine}
          ${clusterTag}
        </div>`,
        {
          autoPanPaddingTopLeft: L.point(54, 18),
          autoPanPaddingBottomRight: L.point(20, 20),
        },
      );
      if (Number.isFinite(numericId) && numericId > 0) {
        markersByIdRef.current.set(numericId, marker);
      }
      marker.addTo(layerGroup);
    });

    if (selectedPosition) {
      if (interactivePicker && onSelectPosition) {
        const pinIcon = L.divIcon({
          className: 'civic-map-pin-icon',
          html: `<div style="width:26px;height:26px;display:flex;align-items:center;justify-content:center;transform:translate(-50%,-100%);filter:drop-shadow(0 3px 6px rgba(18,59,50,0.45));">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="${BRAND_COLORS.copper}" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"></path>
              <circle cx="12" cy="10" r="3" fill="#FFFFFF"></circle>
            </svg>
          </div>`,
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        });
        const draggableMarker = L.marker([selectedPosition.lat, selectedPosition.lng], {
          icon: pinIcon,
          draggable: true,
        }).bindPopup('Selected Incident Pin (drag or click map to adjust)');
        draggableMarker.on('dragend', () => {
          const pos = draggableMarker.getLatLng();
          onSelectPosition(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
        });
        draggableMarker.addTo(layerGroup);
      } else {
        L.circleMarker([selectedPosition.lat, selectedPosition.lng], {
          radius: 10,
          fillColor: BRAND_COLORS.copper,
          color: BRAND_COLORS.mainText,
          weight: 3,
          opacity: 1,
          fillOpacity: 0.95,
        })
          .bindPopup('Selected Incident Coordinates')
          .addTo(layerGroup);
      }
    }

    const map = mapInstanceRef.current;
    if (map && !interactivePicker && focusedComplaintId !== null) {
      const targetMarker = markersByIdRef.current.get(focusedComplaintId);
      if (targetMarker) {
        map.setView(targetMarker.getLatLng(), Math.max(map.getZoom(), 15), {
          animate: false,
        });
        targetMarker.openPopup();
        return;
      }
    }

    if (map && !interactivePicker && hasClusterContext) {
      const pointsToFit =
        visibleBoundsPoints.length > 0
          ? visibleBoundsPoints
          : points.map((pt) => [pt.latitude, pt.longitude] as L.LatLngTuple);

      if (pointsToFit.length === 1) {
        map.setView(pointsToFit[0], 14, { animate: true });
      } else if (pointsToFit.length > 1) {
        const bounds = L.latLngBounds(pointsToFit);
        if (!isFilteredView) {
          hotspots.forEach((cluster) => {
            bounds.extend([cluster.center_latitude, cluster.center_longitude]);
          });
        }
        if (bounds.isValid()) {
          map.fitBounds(bounds, {
            padding: [42, 42],
            maxZoom: isFilteredView ? 15 : 13,
          });
        }
      }
    }
  }, [
    focusedComplaintId,
    hotspots,
    interactivePicker,
    noiseComplaintIds,
    onSelectPosition,
    points,
    selectedClusterId,
    selectedNoiseOnly,
    selectedPosition,
  ]);

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl border border-civic-border bg-civic-bg-secondary shadow-sm',
        className,
      )}
    >
      {isDemoPreview && (
        <div className="pointer-events-none absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 rounded-full border border-civic-border bg-civic-surface/95 px-3 py-1 text-[11px] font-semibold text-civic-text shadow-sm backdrop-blur">
          <MapPin className="h-3.5 w-3.5 text-civic-copper" aria-hidden="true" />
          Sample Geographic Preview
        </div>
      )}
      {interactivePicker && (
        <div className="pointer-events-none absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 rounded-full border border-civic-accent/40 bg-civic-surface/95 px-3 py-1 text-[11px] font-semibold text-civic-sage shadow-sm backdrop-blur">
          <MapPin className="h-3.5 w-3.5 text-civic-copper" aria-hidden="true" />
          Click map or drag pin to set spot
        </div>
      )}
      <div
        ref={mapContainerRef}
        className={cn('w-full', heightClassName)}
      />
    </div>
  );
}
