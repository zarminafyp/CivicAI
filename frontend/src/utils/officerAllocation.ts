import type { AuthUser, Complaint, OfficerAnalyticsItem } from '@/types';

export const MAX_ACTIVE_COMPLAINTS_PER_OFFICER = 20;
export const DEFAULT_SERVICE_RADIUS_KM = 15;

export type RegionMatchStatus =
  | 'exact_region_match'
  | 'nearby_coordinates'
  | 'region_validation_pending'
  | 'outside_region';

export interface OfficerAllocationCandidate {
  officer: AuthUser;
  departmentName: string;
  activeCount: number;
  maxCapacity: number;
  remainingCapacity: number;
  isFull: boolean;
  regionLabel: string;
  regionMatchStatus: RegionMatchStatus;
  distanceKm: number | null;
  isEligible: boolean;
  ineligibleReason: string | null;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function evaluateRegionCoverage(
  officer: AuthUser,
  complaint: Complaint,
): {
  status: RegionMatchStatus;
  regionLabel: string;
  distanceKm: number | null;
} {
  const complaintAddress = (complaint.address_text ?? '').trim().toLowerCase();
  const explicitRegions = [
    ...(officer.service_regions ?? []),
    ...(officer.service_region ? [officer.service_region] : []),
  ]
    .map((r) => r.trim())
    .filter(Boolean);

  if (
    typeof officer.service_latitude === 'number' &&
    typeof officer.service_longitude === 'number' &&
    Number.isFinite(complaint.latitude) &&
    Number.isFinite(complaint.longitude)
  ) {
    const distance = haversineKm(
      complaint.latitude,
      complaint.longitude,
      officer.service_latitude,
      officer.service_longitude,
    );
    const radiusKm = officer.service_radius_km ?? DEFAULT_SERVICE_RADIUS_KM;
    return {
      status: distance <= radiusKm ? 'nearby_coordinates' : 'outside_region',
      regionLabel: explicitRegions[0] ?? `${distance.toFixed(1)} km from station`,
      distanceKm: distance,
    };
  }

  if (explicitRegions.length > 0) {
    const matched = explicitRegions.some(
      (reg) =>
        complaintAddress.includes(reg.toLowerCase()) ||
        reg.toLowerCase().includes(complaintAddress),
    );
    return {
      status: matched ? 'exact_region_match' : 'outside_region',
      regionLabel: explicitRegions.join(', '),
      distanceKm: null,
    };
  }

  // Note: Do not assume eligibility merely from a free-text profile address
  return {
    status: 'region_validation_pending',
    regionLabel: officer.address?.trim()
      ? `${officer.address.trim()} (Profile address — GPS/service boundary not configured in backend)`
      : 'Service boundary not configured (eligible within assigned department)',
    distanceKm: null,
  };
}

/**
 * Evaluates officer eligibility for Admin-controlled assignment:
 * 1. Same department as complaint
 * 2. Active & authorized officer account
 * 3. Validated nearby/region coverage (when backend exposes service_region/coords)
 * 4. Strictly fewer than 20 active complaints
 */
export function evaluateOfficerCandidates(
  complaint: Complaint,
  officers: AuthUser[],
  analytics: OfficerAnalyticsItem[],
): OfficerAllocationCandidate[] {
  const analyticsMap = new Map(analytics.map((a) => [String(a.officer_id), a]));

  return officers
    .map((officer): OfficerAllocationCandidate => {
      const stat = analyticsMap.get(String(officer.id));
      const activeCount =
        officer.active_complaints_count ??
        stat?.currently_assigned_complaints ??
        0;
      const maxCapacity = officer.max_active_complaints ?? MAX_ACTIVE_COMPLAINTS_PER_OFFICER;
      const remainingCapacity = Math.max(0, maxCapacity - activeCount);
      const isFull = activeCount >= maxCapacity;

      const deptMatches =
        !complaint.department_id ||
        String(officer.department_id) === String(complaint.department_id);

      const regionEval = evaluateRegionCoverage(officer, complaint);

      let ineligibleReason: string | null = null;
      if (!officer.is_active) {
        ineligibleReason = 'Officer account is inactive';
      } else if (!deptMatches) {
        ineligibleReason = 'Different department';
      } else if (isFull) {
        ineligibleReason = `Capacity FULL (${activeCount}/${maxCapacity} active complaints)`;
      } else if (regionEval.status === 'outside_region') {
        ineligibleReason = 'Outside complaint service region';
      }

      return {
        officer,
        departmentName:
          officer.department?.name ??
          officer.department_name ??
          stat?.department_name ??
          `Dept #${officer.department_id ?? 'N/A'}`,
        activeCount,
        maxCapacity,
        remainingCapacity,
        isFull,
        regionLabel: regionEval.regionLabel,
        regionMatchStatus: regionEval.status,
        distanceKm: regionEval.distanceKm,
        isEligible: ineligibleReason === null,
        ineligibleReason,
      };
    })
    .sort((a, b) => {
      if (a.isEligible !== b.isEligible) return a.isEligible ? -1 : 1;
      if (a.activeCount !== b.activeCount) return a.activeCount - b.activeCount;
      if (a.distanceKm !== null && b.distanceKm !== null) {
        return a.distanceKm - b.distanceKm;
      }
      return a.officer.full_name.localeCompare(b.officer.full_name);
    });
}
