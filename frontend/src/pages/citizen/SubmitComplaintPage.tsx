import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  ImagePlus,
  Loader2,
  LocateFixed,
  MapPin,
  Search,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { type ChangeEvent, type DragEvent, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ComplaintAIPanel } from '@/components/ai';
import {
  Button,
  Card,
  InputField,
  Modal,
  SelectField,
  StatusBadge,
  TextareaField,
} from '@/components/common';
import { CivicMap } from '@/components/maps';
import { PageHeader } from '@/components/portal';
import {
  PAKISTAN_OVERVIEW_CENTER,
  PAKISTAN_OVERVIEW_ZOOM,
  PAKISTAN_PROVINCES,
} from '@/data/pakistanLocations';
import { useAuth } from '@/hooks';
import {
  complaintService,
  IMAGE_UPLOAD_RULES,
  validateComplaintImages,
} from '@/services/api';
import type {
  ApiError,
  Complaint,
  ComplaintClassifyPreviewResponse,
  LocationSuggestion,
} from '@/types';
import { formatFileSize } from '@/utils';

const STEPS = [
  { num: 1, title: 'Details', icon: FileText },
  { num: 2, title: 'Location', icon: MapPin },
  { num: 3, title: 'Photos', icon: Camera },
  { num: 4, title: 'Review & Submit', icon: ClipboardCheck },
] as const;

const SEEDED_FALLBACK_CATEGORIES = [
  { value: '1', label: 'Roads' },
  { value: '2', label: 'Garbage' },
  { value: '3', label: 'Water' },
  { value: '4', label: 'Sewerage' },
  { value: '5', label: 'Streetlights' },
  { value: '6', label: 'Electricity' },
  { value: '7', label: 'Public Safety' },
  { value: '8', label: 'Other' },
];

interface SelectedImagePreview {
  file: File;
  previewUrl: string;
}

export function SubmitComplaintPage() {
  const { backendConfigured } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);

  // Screen 1: Complaint Details & Issue Category (NO department dropdown)
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [incidentDate, setIncidentDate] = useState('');
  const [categories, setCategories] = useState<Array<{ value: string; label: string }>>(
    backendConfigured ? [] : SEEDED_FALLBACK_CATEGORIES,
  );
  const [categoryId, setCategoryId] = useState('');
  const [categoryEditedManually, setCategoryEditedManually] = useState(false);
  const categoryEditedManuallyRef = useRef(false);
  const [aiPreview, setAiPreview] = useState<ComplaintClassifyPreviewResponse | null>(null);
  const [aiPreviewLoading, setAiPreviewLoading] = useState(false);
  const [aiPreviewError, setAiPreviewError] = useState<string | null>(null);
  const previewSeqRef = useRef(0);
  const [categoryLoadError, setCategoryLoadError] = useState<string | null>(null);

  // Screen 2: Location across Pakistan (explicit confirmation required)
  const [addressText, setAddressText] = useState('');
  const [addressEditedManually, setAddressEditedManually] = useState(false);
  const addressEditedManuallyRef = useRef(false);
  const [coordinates, setCoordinates] = useState<{ lat: number; lng: number } | null>(null);
  const [mapCenter, setMapCenter] = useState<[number, number]>(PAKISTAN_OVERVIEW_CENTER);
  const [mapZoom, setMapZoom] = useState<number>(PAKISTAN_OVERVIEW_ZOOM);
  const [locationConfirmed, setLocationConfirmed] = useState(false);
  const [locationSource, setLocationSource] = useState<
    'search' | 'map' | 'gps' | 'manual' | null
  >(null);
  const [selectedProvinceId, setSelectedProvinceId] = useState('');
  const [selectedCityName, setSelectedCityName] = useState('');
  const [locationSearchQuery, setLocationSearchQuery] = useState('');
  const [locationSearchResults, setLocationSearchResults] = useState<LocationSuggestion[]>([]);
  const [locationSearchLoading, setLocationSearchLoading] = useState(false);
  const [locationSearchMessage, setLocationSearchMessage] = useState<string | null>(null);
  const [locationSearchUnavailable, setLocationSearchUnavailable] = useState(false);
  const [searchRetryTick, setSearchRetryTick] = useState(0);
  const [locationSearchOpen, setLocationSearchOpen] = useState(false);
  const searchSeqRef = useRef(0);
  const [reverseLoading, setReverseLoading] = useState(false);
  const [reverseSuggestedAddress, setReverseSuggestedAddress] = useState<string | null>(null);
  const [reverseMessage, setReverseMessage] = useState<string | null>(null);
  const reverseAbortRef = useRef<AbortController | null>(null);
  const reverseTimerRef = useRef<number | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [locatingGps, setLocatingGps] = useState(false);

  // Screen 3: Photo Evidence
  const [images, setImages] = useState<SelectedImagePreview[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);

  // Screen 4: Submission & Interactive Success Modal
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitTimedOut, setSubmitTimedOut] = useState(false);
  const [uploadWarning, setUploadWarning] = useState<string | null>(null);
  const [createdComplaint, setCreatedComplaint] = useState<Complaint | null>(null);
  const [successModalOpen, setSuccessModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitInFlightRef = useRef(false);

  useEffect(() => {
    if (!backendConfigured) return;
    setCategoryLoadError(null);
    complaintService
      .listCategories()
      .then((cats) => {
        if (cats.length > 0) {
          // Keep category labels strictly citizen-facing without internal department codes
          setCategories(
            cats.map((c) => ({
              value: String(c.id),
              label: c.name,
            })),
          );
        }
      })
      .catch((err: ApiError) => {
        setCategories([]);
        setCategoryLoadError(err?.message || 'Unable to load complaint categories from backend.');
      });
  }, [backendConfigured]);

  useEffect(() => {
    if (!backendConfigured) return;

    const cleanTitle = title.trim();
    const cleanDescription = description.trim();
    if (cleanTitle.length < 5 || cleanDescription.length < 10) {
      previewSeqRef.current += 1;
      return;
    }

    const requestSeq = ++previewSeqRef.current;
    const controller = new AbortController();

    const timer = window.setTimeout(() => {
      setAiPreviewLoading(true);
      setAiPreviewError(null);

      complaintService
        .previewCategoryClassification(
          { title: cleanTitle, description: cleanDescription },
          { signal: controller.signal },
        )
        .then((res) => {
          if (controller.signal.aborted || previewSeqRef.current !== requestSeq) {
            return;
          }
          setAiPreview(res);

          if (res.available && res.predicted_category_id != null) {
            setAiPreviewError(null);
            if (!categoryEditedManuallyRef.current) {
              setCategoryId(String(res.predicted_category_id));
              setErrors((prev) => {
                if (!prev.categoryId) return prev;
                const next = { ...prev };
                delete next.categoryId;
                return next;
              });
            }
          } else if (res.message) {
            setAiPreviewError(res.message);
          }
        })
        .catch((err: ApiError & { code?: string; name?: string }) => {
          if (
            controller.signal.aborted ||
            previewSeqRef.current !== requestSeq ||
            err?.name === 'AbortError' ||
            err?.name === 'CanceledError' ||
            err?.code === 'ERR_CANCELED'
          ) {
            return;
          }
          setAiPreview(null);
          setAiPreviewError(
            'Automatic category suggestion is temporarily unavailable. You can select the issue category manually.',
          );
        })
        .finally(() => {
          if (!controller.signal.aborted && previewSeqRef.current === requestSeq) {
            setAiPreviewLoading(false);
          }
        });
    }, 650);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
      setAiPreviewLoading(false);
    };
  }, [backendConfigured, description, title]);

  useEffect(() => {
    if (!backendConfigured || !locationSearchOpen) return;

    const cleanQuery = locationSearchQuery.trim();
    if (cleanQuery.length < 2) {
      searchSeqRef.current += 1;
      return;
    }

    const seq = ++searchSeqRef.current;
    const controller = new AbortController();

    const activeProvinceObj = selectedProvinceId
      ? PAKISTAN_PROVINCES.find((p) => p.id === selectedProvinceId)
      : undefined;
    const activeCityObj = selectedCityName
      ? PAKISTAN_PROVINCES.flatMap((p) => p.cities).find((c) => c.name === selectedCityName)
      : undefined;

    const timer = window.setTimeout(() => {
      setLocationSearchLoading(true);
      setLocationSearchMessage(null);
      setLocationSearchUnavailable(false);

      complaintService
        .searchLocations(cleanQuery, {
          limit: 6,
          city: activeCityObj?.name,
          province: activeProvinceObj?.name,
          lat: activeCityObj?.latitude,
          lng: activeCityObj?.longitude,
          signal: controller.signal,
        })
        .then((res) => {
          if (controller.signal.aborted || searchSeqRef.current !== seq) return;
          setLocationSearchResults(res.items);
          setLocationSearchUnavailable(!res.available);
          setLocationSearchMessage(res.message ?? null);
        })
        .catch((err: ApiError & { code?: string; name?: string }) => {
          if (
            controller.signal.aborted ||
            searchSeqRef.current !== seq ||
            err?.name === 'AbortError' ||
            err?.name === 'CanceledError' ||
            err?.code === 'ERR_CANCELED'
          ) {
            return;
          }
          setLocationSearchResults([]);
          setLocationSearchUnavailable(true);
          setLocationSearchMessage(
            'Location search is temporarily unavailable. Retry search or click on the map to pin your exact spot.',
          );
        })
        .finally(() => {
          if (!controller.signal.aborted && searchSeqRef.current === seq) {
            setLocationSearchLoading(false);
          }
        });
    }, 800);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    backendConfigured,
    locationSearchOpen,
    locationSearchQuery,
    searchRetryTick,
    selectedCityName,
    selectedProvinceId,
  ]);

  useEffect(() => {
    return () => {
      if (reverseTimerRef.current !== null) {
        window.clearTimeout(reverseTimerRef.current);
      }
      reverseAbortRef.current?.abort();
      images.forEach((img) => URL.revokeObjectURL(img.previewUrl));
    };
  }, [images]);

  const appendFiles = (incoming: File[]) => {
    setImageError(null);
    if (incoming.length === 0) return;

    const combined = [...images.map((i) => i.file), ...incoming];
    const validationErr = validateComplaintImages(combined);
    if (validationErr) {
      setImageError(validationErr);
      return;
    }

    const nextPreviews = incoming.map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
    }));
    setImages((prev) => [...prev, ...nextPreviews]);
  };

  const handleImageInput = (e: ChangeEvent<HTMLInputElement>) => {
    appendFiles(Array.from(e.target.files ?? []));
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    appendFiles(Array.from(e.dataTransfer.files ?? []));
  };

  const removeImage = (index: number) => {
    setImages((prev) => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== index);
    });
    setImageError(null);
  };

  const triggerReverseGeocode = (lat: number, lng: number) => {
    if (reverseTimerRef.current !== null) {
      window.clearTimeout(reverseTimerRef.current);
    }
    reverseAbortRef.current?.abort();
    setReverseMessage(null);
    setReverseSuggestedAddress(null);

    if (!backendConfigured) return;

    const controller = new AbortController();
    reverseAbortRef.current = controller;
    setReverseLoading(true);

    reverseTimerRef.current = window.setTimeout(() => {
      complaintService
        .reverseGeocode(lat, lng, { signal: controller.signal })
        .then((res) => {
          if (controller.signal.aborted) return;
          if (res.available && res.suggested_address) {
            setReverseSuggestedAddress(res.suggested_address);
            if (!addressEditedManuallyRef.current || !addressText.trim()) {
              setAddressText(res.suggested_address);
              setErrors((prev) => {
                if (!prev.addressText) return prev;
                const next = { ...prev };
                delete next.addressText;
                return next;
              });
            }
            setReverseMessage(null);
          } else {
            setReverseMessage(
              res.message || 'Map pin captured. Enter or refine your street / landmark below.',
            );
          }
        })
        .catch((err: ApiError & { code?: string; name?: string }) => {
          if (
            controller.signal.aborted ||
            err?.name === 'AbortError' ||
            err?.name === 'CanceledError' ||
            err?.code === 'ERR_CANCELED'
          ) {
            return;
          }
          setReverseMessage('Pin saved. Enter your street address or landmark manually below.');
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setReverseLoading(false);
          }
        });
    }, 400);
  };

  const applyConfirmedPin = (
    lat: number,
    lng: number,
    source: 'map' | 'gps' | 'search' | 'manual',
    nextZoom?: number,
  ) => {
    setCoordinates({ lat, lng });
    setMapCenter([lat, lng]);
    if (nextZoom !== undefined) {
      setMapZoom(nextZoom);
    }
    setLocationConfirmed(true);
    setLocationSource(source);
    setErrors((prev) => {
      if (!prev.latitude && !prev.longitude && !prev.locationConfirm) return prev;
      const next = { ...prev };
      delete next.latitude;
      delete next.longitude;
      delete next.locationConfirm;
      return next;
    });
  };

  const handleSelectSearchSuggestion = (item: LocationSuggestion) => {
    applyConfirmedPin(item.latitude, item.longitude, 'search', 15);
    setLocationSearchOpen(false);
    setLocationSearchUnavailable(false);
    setLocationSearchQuery(item.short_label);
    setReverseSuggestedAddress(item.short_label);
    setReverseMessage(null);
    addressEditedManuallyRef.current = false;
    setAddressEditedManually(false);
    setAddressText(item.short_label);
    setErrors((prev) => {
      if (!prev.addressText) return prev;
      const next = { ...prev };
      delete next.addressText;
      return next;
    });
  };

  const handleMapPinSelect = (lat: number, lng: number) => {
    applyConfirmedPin(lat, lng, 'map', Math.max(mapZoom, 14));
    triggerReverseGeocode(lat, lng);
  };

  const handleDetectGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Location detection is unavailable in this browser. Search or click the map to place a pin.');
      return;
    }
    setLocatingGps(true);
    setGpsStatus(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        applyConfirmedPin(lat, lng, 'gps', 15);
        setGpsStatus('Current GPS location captured and pinned on map.');
        setLocatingGps(false);
        triggerReverseGeocode(lat, lng);
      },
      () => {
        setGpsStatus('Location permission declined or unavailable. Search a Pakistani place or click the map.');
        setLocatingGps(false);
      },
      { timeout: 10000 },
    );
  };

  const todayUtc = new Date().toISOString().split('T')[0];

  const validateCurrentStep = (targetStep: number): boolean => {
    const nextErrors: Record<string, string> = {};
    if (step === 1 && targetStep > 1) {
      if (title.trim().length < 5) {
        nextErrors.title = 'Complaint title must be at least 5 characters.';
      }
      if (description.trim().length < 10) {
        nextErrors.description = 'Description must be at least 10 characters.';
      }
      if (!categoryId) {
        nextErrors.categoryId = 'Please choose the issue category that best matches your report.';
      }
      if (incidentDate && incidentDate > todayUtc) {
        nextErrors.incidentDate = 'Incident date cannot be in the future.';
      }
    }
    if (step === 2 && targetStep > 2) {
      if (addressText.trim().length < 3) {
        nextErrors.addressText = 'Please enter a street address or neighborhood landmark.';
      }
      if (!coordinates) {
        nextErrors.locationConfirm =
          'Please select a complaint location using address search, map pin click/drag, or GPS.';
      } else {
        if (!Number.isFinite(coordinates.lat) || coordinates.lat < -90 || coordinates.lat > 90) {
          nextErrors.latitude = 'Latitude must be between -90 and 90.';
        }
        if (!Number.isFinite(coordinates.lng) || coordinates.lng < -180 || coordinates.lng > 180) {
          nextErrors.longitude = 'Longitude must be between -180 and 180.';
        }
        if (coordinates.lat === 0 && coordinates.lng === 0) {
          nextErrors.locationConfirm = 'Coordinates (0, 0) are invalid. Pin your location in Pakistan.';
        } else if (!locationConfirmed) {
          nextErrors.locationConfirm =
            'Please confirm the exact complaint location by clicking/dragging on the map, selecting a search result, or clicking "Confirm Coordinates".';
        }
      }
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const goToStep = (targetStep: number) => {
    if (isSubmitting || targetStep < 1 || targetStep > 4) return;
    if (targetStep > step && !validateCurrentStep(targetStep)) return;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setStep(targetStep);
  };

  const handleFinalSubmit = async () => {
    if (submitInFlightRef.current || isSubmitting || !coordinates || !locationConfirmed) return;
    submitInFlightRef.current = true;
    setSubmitError(null);
    setSubmitTimedOut(false);
    setUploadWarning(null);
    setUploadProgress(0);
    setIsSubmitting(true);

    try {
      const created = await complaintService.createComplaint({
        title: title.trim(),
        description: description.trim(),
        category_id: Number(categoryId),
        latitude: coordinates.lat,
        longitude: coordinates.lng,
        address_text: addressText.trim() || null,
        incident_date: incidentDate || null,
      });

      if (images.length > 0) {
        try {
          await complaintService.uploadComplaintImages(
            created.id,
            images.map((i) => i.file),
            (pct) => setUploadProgress(pct),
          );
        } catch (uploadErr) {
          const errObj = uploadErr as ApiError;
          setUploadWarning(
            errObj?.message ||
              'Your complaint was submitted, though image upload encountered an issue. You can review your complaint details for status.',
          );
        }
      }

      setCreatedComplaint(created);
      setSuccessModalOpen(true);
    } catch (err) {
      const apiErr = err as ApiError;
      setSubmitTimedOut(Boolean(apiErr?.isTimeout));
      setSubmitError(
        apiErr?.message ||
          'Unable to submit your complaint right now. Please confirm connection to the CivicAI server.',
      );
    } finally {
      submitInFlightRef.current = false;
      setIsSubmitting(false);
    }
  };

  const selectedCategoryLabel =
    categories.find((c) => c.value === categoryId)?.label ?? 'Not selected';

  return (
    <div>
      <PageHeader
        title="Report a Civic Issue"
        description="Provide issue details, pin the affected location, and attach photos. Our system automatically identifies the responsible department."
        breadcrumbs={[
          { label: 'Dashboard', to: '/citizen/dashboard' },
          { label: 'Report a Civic Issue' },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          {/* 4-Screen Step Progress */}
          <div className="grid grid-cols-4 gap-2">
            {STEPS.map((s) => {
              const Icon = s.icon;
              const isActive = step === s.num;
              const isDone = step > s.num;
              return (
                <button
                  key={s.num}
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => goToStep(s.num)}
                  className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border p-2.5 text-center transition-colors disabled:cursor-not-allowed disabled:opacity-60 sm:flex-row sm:justify-center sm:text-left ${
                    isActive
                      ? 'border-civic-copper bg-civic-elevated text-civic-text'
                      : isDone
                        ? 'border-civic-accent/50 bg-civic-card text-civic-sage'
                        : 'border-civic-border bg-civic-bg-secondary text-civic-muted'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="text-[11px] font-bold">
                    {s.num}. <span className="hidden sm:inline">{s.title}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <Card className="space-y-5">
            {submitError && (
              <div
                role="alert"
                className="flex flex-col gap-2.5 rounded-xl border border-[#B42334]/35 bg-[#FEECEE] p-4 text-xs text-[#991B2B]"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{submitError}</span>
                </div>
                {submitTimedOut && (
                  <div className="pl-6">
                    <Link
                      to="/citizen/complaints"
                      className="inline-flex items-center gap-1.5 font-semibold text-[#123B32] underline underline-offset-2 hover:text-[#16866A]"
                    >
                      Check My Complaints before retrying
                    </Link>
                  </div>
                )}
              </div>
            )}

            {/* SCREEN 1: COMPLAINT DETAILS */}
            {step === 1 && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-civic-border pb-3">
                  <h2 className="font-display text-base font-bold text-civic-text">
                    Screen 1: Complaint Details
                  </h2>
                  <StatusBadge label="English / Urdu / Roman Urdu" tone="sage" />
                </div>

                <InputField
                  id="complaint-title"
                  label="Complaint Title"
                  placeholder="e.g. Deep pothole on Main Market Road"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  error={errors.title}
                />

                <TextareaField
                  id="complaint-description"
                  label="Detailed Description"
                  placeholder="Describe the civic issue, exact spot, and how it affects residents..."
                  rows={5}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  error={errors.description}
                />

                {categoryLoadError && (
                  <div className="rounded-xl border border-[#B42334]/35 bg-[#FEECEE] p-3 text-xs text-[#991B2B]">
                    {categoryLoadError}
                  </div>
                )}

                {backendConfigured && title.trim().length >= 5 && description.trim().length >= 10 && (
                  <div
                    data-testid="ai-category-suggestion-box"
                    className="rounded-xl border border-civic-accent/35 bg-civic-surface p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-civic-sage">
                        <Sparkles className="h-3.5 w-3.5 text-civic-copper" aria-hidden="true" />
                        AI Suggested Category
                      </span>
                      {aiPreviewLoading ? (
                        <span className="inline-flex items-center gap-1.5 font-medium text-civic-muted">
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-civic-sage" />
                          Analyzing title &amp; description...
                        </span>
                      ) : aiPreview?.available && aiPreview.predicted_category ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge label={aiPreview.predicted_category} tone="success" />
                          {typeof aiPreview.confidence_score === 'number' && (
                            <span className="font-mono font-bold text-civic-copper-light">
                              {(aiPreview.confidence_score * 100).toFixed(1)}% confidence
                            </span>
                          )}
                        </div>
                      ) : (
                        <StatusBadge label="Manual Selection Ready" tone="champagne" />
                      )}
                    </div>

                    {!aiPreviewLoading && aiPreview?.available && aiPreview.predicted_category ? (
                      <div className="mt-2 space-y-1.5 text-civic-muted">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p>
                            {categoryEditedManually &&
                            String(aiPreview.predicted_category_id) !== categoryId ? (
                              <>
                                Keeping your manual selection (
                                <strong className="text-civic-text">{selectedCategoryLabel}</strong>
                                ). Suggested category was{' '}
                                <strong className="text-civic-sage">{aiPreview.predicted_category}</strong>.
                              </>
                            ) : (
                              <>
                                Preselected in Issue Category based on your description. You can change it manually below at any time.
                              </>
                            )}
                          </p>
                          {categoryEditedManually &&
                            String(aiPreview.predicted_category_id) !== categoryId &&
                            aiPreview.predicted_category_id != null && (
                              <button
                                type="button"
                                onClick={() => {
                                  categoryEditedManuallyRef.current = false;
                                  setCategoryEditedManually(false);
                                  setCategoryId(String(aiPreview.predicted_category_id));
                                }}
                                className="shrink-0 cursor-pointer font-semibold text-civic-sage underline underline-offset-2 hover:text-civic-text"
                              >
                                Use AI suggestion
                              </button>
                            )}
                        </div>
                        {aiPreview.top_predictions.length > 1 && (
                          <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                            <span>Other possibilities:</span>
                            {aiPreview.top_predictions.slice(1, 3).map((tp) => (
                              <span
                                key={tp.label}
                                className="rounded-md border border-civic-border bg-civic-card px-2 py-0.5 font-mono text-civic-text"
                              >
                                {tp.label} ({(tp.probability * 100).toFixed(0)}%)
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : !aiPreviewLoading && aiPreviewError ? (
                      <p className="mt-1.5 text-civic-muted">{aiPreviewError}</p>
                    ) : !aiPreviewLoading ? (
                      <p className="mt-1.5 text-civic-muted">
                        Choose the category that best describes your issue below.
                      </p>
                    ) : null}
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <SelectField
                    id="complaint-category"
                    label="Issue Category"
                    required
                    placeholder="Select issue category..."
                    options={categories}
                    value={categoryId}
                    onChange={(e) => {
                      categoryEditedManuallyRef.current = true;
                      setCategoryEditedManually(true);
                      setCategoryId(e.target.value);
                    }}
                    error={errors.categoryId}
                    hint="No department selection needed — the responsible department is routed from your confirmed category."
                  />

                  <InputField
                    id="complaint-incident-date"
                    label="Incident Date (Optional)"
                    type="date"
                    max={todayUtc}
                    value={incidentDate}
                    onChange={(e) => setIncidentDate(e.target.value)}
                    error={errors.incidentDate}
                    hint="Helps distinguish new reports from earlier events."
                  />
                </div>
              </div>
            )}

            {/* SCREEN 2: LOCATION ACROSS PAKISTAN */}
            {step === 2 && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-civic-border pb-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-civic-text">
                      Screen 2: Affected Location (All of Pakistan)
                    </h2>
                    <p className="text-[11px] text-civic-muted">
                      Search any Pakistani area or landmark, jump by province &amp; city, or drop/drag the map pin.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    isLoading={locatingGps}
                    onClick={handleDetectGps}
                    leftIcon={<LocateFixed className="h-3.5 w-3.5 text-civic-copper" />}
                  >
                    Use Current Location
                  </Button>
                </div>

                {gpsStatus && (
                  <p className="rounded-xl border border-civic-border bg-civic-bg-secondary px-3 py-2 text-xs text-civic-sage">
                    {gpsStatus}
                  </p>
                )}

                {/* Searchable Address / Landmark Autocomplete */}
                <div className="relative space-y-1.5">
                  <label
                    htmlFor="complaint-location-search"
                    className="block text-xs font-semibold uppercase tracking-wider text-civic-sage"
                  >
                    Search Pakistani Location / Landmark
                  </label>
                  <div className="relative flex items-center">
                    <Search
                      className="pointer-events-none absolute left-3 h-4 w-4 text-civic-muted"
                      aria-hidden="true"
                    />
                    <input
                      id="complaint-location-search"
                      type="text"
                      value={locationSearchQuery}
                      onFocus={() => setLocationSearchOpen(true)}
                      onChange={(e) => {
                        setLocationSearchQuery(e.target.value);
                        setLocationSearchOpen(true);
                      }}
                      placeholder="e.g. Gulberg III Lahore, Saddar Karachi, Satellite Town Sargodha, Quetta..."
                      className="w-full rounded-xl border border-civic-border bg-civic-surface py-2.5 pr-9 pl-9 text-sm text-civic-text placeholder:text-civic-muted/70 focus:border-civic-accent focus:outline-none"
                    />
                    {locationSearchLoading ? (
                      <Loader2 className="absolute right-3 h-4 w-4 animate-spin text-civic-sage" />
                    ) : (
                      locationSearchQuery && (
                        <button
                          type="button"
                          onClick={() => {
                            setLocationSearchQuery('');
                            setLocationSearchResults([]);
                            setLocationSearchMessage(null);
                            setLocationSearchUnavailable(false);
                            setLocationSearchOpen(false);
                          }}
                          aria-label="Clear location search"
                          className="absolute right-2.5 cursor-pointer rounded p-1 text-civic-muted hover:text-civic-text"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )
                    )}
                  </div>

                  {locationSearchOpen && locationSearchQuery.trim().length >= 2 && (
                    <div
                      data-testid="location-search-results"
                      className="z-30 mt-1 max-h-60 overflow-y-auto rounded-xl border border-civic-border bg-white shadow-lg"
                    >
                      {locationSearchLoading && locationSearchResults.length === 0 ? (
                        <div className="flex items-center gap-2 px-3.5 py-3 text-xs text-civic-muted">
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-civic-sage" />
                          Searching locations across Pakistan...
                        </div>
                      ) : locationSearchResults.length > 0 ? (
                        <ul className="divide-y divide-civic-border">
                          {locationSearchResults.map((item, idx) => (
                            <li key={`${item.latitude}-${item.longitude}-${idx}`}>
                              <button
                                type="button"
                                onClick={() => handleSelectSearchSuggestion(item)}
                                className="flex w-full cursor-pointer items-start justify-between gap-3 px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-civic-bg-secondary"
                              >
                                <div className="min-w-0">
                                  <p className="font-semibold text-civic-text">{item.short_label}</p>
                                  <p className="truncate text-[11px] text-civic-muted">
                                    {item.display_name}
                                  </p>
                                </div>
                                <span className="shrink-0 font-mono text-[10px] text-civic-sage">
                                  {item.latitude.toFixed(4)}, {item.longitude.toFixed(4)}
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : locationSearchMessage ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3 text-xs text-civic-muted">
                          <span>{locationSearchMessage}</span>
                          {locationSearchUnavailable && (
                            <button
                              type="button"
                              onClick={() => setSearchRetryTick((n) => n + 1)}
                              className="shrink-0 cursor-pointer rounded-md border border-civic-border bg-civic-bg-secondary px-2.5 py-1 font-semibold text-civic-sage hover:text-civic-text"
                            >
                              Retry Search
                            </button>
                          )}
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>

                {/* Optional Province & City Quick-Select Controls */}
                <div className="grid gap-3 rounded-xl border border-civic-border bg-civic-bg-secondary p-3.5 sm:grid-cols-2">
                  <SelectField
                    id="complaint-province"
                    label="Province / Territory (Optional Quick Jump)"
                    placeholder="All of Pakistan..."
                    options={PAKISTAN_PROVINCES.map((p) => ({ value: p.id, label: p.name }))}
                    value={selectedProvinceId}
                    onChange={(e) => {
                      const nextProvinceId = e.target.value;
                      setSelectedProvinceId(nextProvinceId);
                      setSelectedCityName('');
                      if (!nextProvinceId) {
                        setMapCenter(PAKISTAN_OVERVIEW_CENTER);
                        setMapZoom(PAKISTAN_OVERVIEW_ZOOM);
                      }
                    }}
                  />
                  <SelectField
                    id="complaint-city"
                    label="City (Optional Quick Jump)"
                    placeholder={selectedProvinceId ? 'Choose city to zoom map...' : 'Select province or city...'}
                    options={
                      (selectedProvinceId
                        ? PAKISTAN_PROVINCES.find((p) => p.id === selectedProvinceId)?.cities ?? []
                        : PAKISTAN_PROVINCES.flatMap((p) => p.cities)
                      ).map((c) => ({ value: c.name, label: c.name }))
                    }
                    value={selectedCityName}
                    onChange={(e) => {
                      const cityName = e.target.value;
                      setSelectedCityName(cityName);
                      if (!cityName) return;
                      const cityObj = PAKISTAN_PROVINCES.flatMap((p) => p.cities).find(
                        (c) => c.name === cityName,
                      );
                      if (cityObj) {
                        setMapCenter([cityObj.latitude, cityObj.longitude]);
                        setMapZoom(12);
                        setCoordinates({ lat: cityObj.latitude, lng: cityObj.longitude });
                        // Require explicit confirmation before allowing submission
                        setLocationConfirmed(false);
                        setLocationSource(null);
                      }
                    }}
                  />
                </div>

                <CivicMap
                  interactivePicker
                  center={mapCenter}
                  zoom={mapZoom}
                  selectedPosition={coordinates}
                  onSelectPosition={handleMapPinSelect}
                  heightClassName="h-[290px]"
                />

                {/* Explicit Confirmation Status Bar */}
                <div
                  data-testid="location-confirmation-banner"
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs ${
                    locationConfirmed && coordinates
                      ? 'border-civic-accent/40 bg-civic-surface text-civic-sage'
                      : 'border-civic-copper/45 bg-civic-copper/10 text-civic-text'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <MapPin
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        locationConfirmed ? 'text-civic-sage' : 'text-civic-copper'
                      }`}
                    />
                    <div>
                      {locationConfirmed && coordinates ? (
                        <p>
                          <strong>Location Confirmed</strong> ({locationSource ?? 'verified'}):{' '}
                          <code className="font-mono">
                            {coordinates.lat.toFixed(6)}, {coordinates.lng.toFixed(6)}
                          </code>
                        </p>
                      ) : coordinates ? (
                        <p>
                          Map centered at{' '}
                          <code className="font-mono">
                            {coordinates.lat.toFixed(4)}, {coordinates.lng.toFixed(4)}
                          </code>
                          {selectedCityName ? ` (${selectedCityName})` : ''} &mdash; click/drag your
                          exact street pin on the map, search a landmark, or confirm coordinates.
                        </p>
                      ) : (
                        <p>
                          <strong>Location Not Yet Pinned</strong> &mdash; search a Pakistani address,
                          pick a city &amp; click the map, or capture your GPS before continuing.
                        </p>
                      )}
                    </div>
                  </div>
                  {coordinates && !locationConfirmed && (
                    <Button
                      type="button"
                      size="sm"
                      variant="copper"
                      onClick={() => {
                        applyConfirmedPin(coordinates.lat, coordinates.lng, 'manual', Math.max(mapZoom, 13));
                        triggerReverseGeocode(coordinates.lat, coordinates.lng);
                      }}
                    >
                      Confirm Coordinates
                    </Button>
                  )}
                </div>

                {errors.locationConfirm && (
                  <p role="alert" className="text-xs font-medium text-[#B42334]">
                    {errors.locationConfirm}
                  </p>
                )}

                {reverseLoading && (
                  <p className="flex items-center gap-1.5 text-xs text-civic-muted">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-civic-sage" />
                    Looking up street address from OpenStreetMap for this pin...
                  </p>
                )}

                {!reverseLoading &&
                  reverseSuggestedAddress &&
                  addressEditedManually &&
                  reverseSuggestedAddress !== addressText.trim() && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-civic-border bg-civic-bg-secondary px-3 py-2 text-xs text-civic-muted">
                      <span>
                        Suggested address from pinned coordinates:{' '}
                        <strong className="text-civic-text">{reverseSuggestedAddress}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          addressEditedManuallyRef.current = false;
                          setAddressEditedManually(false);
                          setAddressText(reverseSuggestedAddress);
                        }}
                        className="shrink-0 cursor-pointer font-semibold text-civic-sage underline underline-offset-2 hover:text-civic-text"
                      >
                        Apply Suggested Address
                      </button>
                    </div>
                  )}

                {!reverseLoading && reverseMessage && (
                  <p className="text-xs text-civic-muted">{reverseMessage}</p>
                )}

                <InputField
                  id="complaint-location"
                  label="Street Address / Landmark"
                  placeholder="e.g. Street 4, Block B, Gulberg III, Lahore"
                  required
                  value={addressText}
                  onChange={(e) => {
                    addressEditedManuallyRef.current = true;
                    setAddressEditedManually(true);
                    setAddressText(e.target.value);
                  }}
                  error={errors.addressText}
                  hint="Suggested automatically from your search or map pin — always editable manually."
                />

                <div className="grid gap-4 sm:grid-cols-2">
                  <InputField
                    id="complaint-lat"
                    label="Latitude (Auto-Synced)"
                    type="text"
                    readOnly
                    placeholder="Select location or drop map pin"
                    value={coordinates ? coordinates.lat.toFixed(6) : ''}
                    className="bg-civic-bg-secondary/70 font-mono text-civic-sage cursor-not-allowed"
                    error={errors.latitude}
                    hint="Automatically populated from selected search result, GPS, or draggable map pin."
                  />
                  <InputField
                    id="complaint-lng"
                    label="Longitude (Auto-Synced)"
                    type="text"
                    readOnly
                    placeholder="Select location or drop map pin"
                    value={coordinates ? coordinates.lng.toFixed(6) : ''}
                    className="bg-civic-bg-secondary/70 font-mono text-civic-sage cursor-not-allowed"
                    error={errors.longitude}
                    hint="Synchronized automatically with map marker."
                  />
                </div>
              </div>
            )}

            {/* SCREEN 3: PHOTOGRAPHIC EVIDENCE */}
            {step === 3 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-civic-border pb-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-civic-text">
                      Screen 3: Upload Photographic Evidence ({images.length}/
                      {IMAGE_UPLOAD_RULES.maxFiles})
                    </h2>
                    <p className="text-xs text-civic-muted">
                      Maximum {IMAGE_UPLOAD_RULES.maxFiles} photos &bull; 5 MB per photo &bull;{' '}
                      {IMAGE_UPLOAD_RULES.allowedExtensionsLabel}
                    </p>
                  </div>
                </div>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-7 text-center transition-colors ${
                    isDragging
                      ? 'border-civic-copper bg-civic-copper/10'
                      : 'border-civic-border bg-civic-bg-secondary hover:border-civic-accent'
                  }`}
                >
                  <ImagePlus className="h-8 w-8 text-civic-sage" aria-hidden="true" />
                  <p className="mt-2.5 text-sm font-semibold text-civic-text">
                    Drag and drop photographs here, or browse files
                  </p>
                  <p className="mt-1 text-xs text-civic-muted">
                    Attach clear photos of potholes, damaged roads, garbage accumulation, water leakage, or sewerage problems.
                  </p>
                  <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-civic-accent bg-civic-accent/15 px-4 py-2 text-xs font-semibold text-civic-text transition-colors hover:bg-civic-accent/25">
                    <span>Browse Images</span>
                    <input
                      type="file"
                      accept=".jpeg,.jpg,.png,.webp,image/jpeg,image/png,image/webp"
                      multiple
                      onChange={handleImageInput}
                      className="sr-only"
                    />
                  </label>
                </div>

                {imageError && (
                  <p role="alert" className="text-xs font-medium text-[#B42334]">
                    {imageError}
                  </p>
                )}

                {images.length > 0 && (
                  <div className="grid gap-3 sm:grid-cols-3 md:grid-cols-5">
                    {images.map((item, idx) => (
                      <div
                        key={`${item.file.name}-${idx}`}
                        className="overflow-hidden rounded-xl border border-civic-border bg-civic-bg-secondary"
                      >
                        <img
                          src={item.previewUrl}
                          alt={`Evidence preview ${idx + 1}`}
                          className="aspect-square w-full object-cover"
                        />
                        <div className="flex items-center justify-between gap-1 px-2 py-1.5 text-[11px]">
                          <span className="truncate font-mono text-civic-muted">
                            {formatFileSize(item.file.size)}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeImage(idx)}
                            aria-label={`Remove image ${item.file.name}`}
                            className="cursor-pointer rounded p-1 text-[#B42334] hover:bg-[#FEECEE]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* SCREEN 4: REVIEW AND SUBMIT */}
            {step === 4 && (
              <div className="space-y-4">
                <div className="border-b border-civic-border pb-3">
                  <h2 className="font-display text-base font-bold text-civic-text">
                    Screen 4: Review and Submit
                  </h2>
                  <p className="text-xs text-civic-muted">
                    Confirm all details below. Department assignment happens automatically after your complaint is registered.
                  </p>
                </div>

                <dl className="grid gap-3 rounded-xl border border-civic-border bg-civic-bg-secondary p-4 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-civic-muted">Title</dt>
                    <dd className="mt-0.5 font-semibold text-civic-text">{title}</dd>
                  </div>
                  <div>
                    <dt className="text-civic-muted">Issue Category</dt>
                    <dd className="mt-0.5 font-semibold text-civic-sage">{selectedCategoryLabel}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-civic-muted">Description</dt>
                    <dd className="mt-0.5 leading-relaxed text-civic-text">{description}</dd>
                  </div>
                  <div>
                    <dt className="text-civic-muted">Incident Date</dt>
                    <dd className="mt-0.5 font-mono text-civic-text">{incidentDate || 'Not specified'}</dd>
                  </div>
                  <div>
                    <dt className="text-civic-muted">Location &amp; Coordinates</dt>
                    <dd className="mt-0.5 text-civic-text">
                      {addressText} ({coordinates?.lat}, {coordinates?.lng})
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-civic-muted">Photographic Evidence</dt>
                    <dd className="mt-0.5 font-semibold text-civic-copper-light">
                      {images.length} photograph{images.length === 1 ? '' : 's'} attached
                    </dd>
                    {images.length > 0 && (
                      <div className="mt-2 grid grid-cols-5 gap-2">
                        {images.map((img, idx) => (
                          <img
                            key={`${img.file.name}-rev-${idx}`}
                            src={img.previewUrl}
                            alt={`Selected evidence ${idx + 1}`}
                            className="aspect-square w-full rounded-lg border border-civic-border object-cover"
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </dl>

                {isSubmitting && (
                  <div className="rounded-xl border border-civic-accent/40 bg-civic-accent/10 p-3.5 text-xs leading-relaxed text-civic-sage">
                    Saving your complaint and running XLM-R classification &amp; E5 v2.1 duplicate detection. First submission after backend startup loads AI models into memory and may take 25–45 seconds — please wait without refreshing or clicking again.
                  </div>
                )}

                {uploadProgress > 0 && isSubmitting && (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs text-civic-sage">
                      <span>Uploading photographs...</span>
                      <span>{uploadProgress}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-civic-bg-secondary">
                      <div
                        className="h-full bg-civic-copper transition-all"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Step Navigation Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-civic-border pt-4">
              {step > 1 ? (
                <Button
                  key="step-prev"
                  type="button"
                  variant="outline"
                  disabled={isSubmitting}
                  onClick={() => setStep((s) => Math.max(1, s - 1))}
                  leftIcon={<ArrowLeft className="h-4 w-4" />}
                >
                  Previous
                </Button>
              ) : (
                <Link to="/citizen/dashboard">
                  <Button key="step-cancel" variant="ghost">Cancel</Button>
                </Link>
              )}

              {step < 4 ? (
                <Button
                  key="step-next"
                  type="button"
                  variant="primary"
                  onClick={() => goToStep(step + 1)}
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                >
                  Next Step
                </Button>
              ) : (
                <Button
                  key="step-submit"
                  type="button"
                  variant="copper"
                  size="lg"
                  isLoading={isSubmitting}
                  disabled={isSubmitting}
                  onClick={handleFinalSubmit}
                  rightIcon={<Send className="h-4 w-4" />}
                >
                  {isSubmitting ? 'Submitting & Running AI...' : 'Submit Complaint'}
                </Button>
              )}
            </div>
          </Card>
        </div>

        <div className="space-y-5 lg:col-span-4">
          <ComplaintAIPanel context="submission" />

          <Card>
            <div className="flex items-center gap-2 text-civic-sage">
              <Sparkles className="h-4 w-4 text-civic-copper" aria-hidden="true" />
              <h3 className="font-display text-sm font-bold text-civic-text">
                Automatic Department Routing
              </h3>
            </div>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-civic-muted">
              <li>1. Describe your civic problem and pin the exact affected area.</li>
              <li>2. Attach clear photos to help field teams prepare equipment.</li>
              <li>3. No department selection needed — the platform identifies the responsible municipal department after submission.</li>
            </ul>
          </Card>
        </div>
      </div>

      {/* Interactive Submission Success Popup Modal */}
      <Modal
        isOpen={successModalOpen && Boolean(createdComplaint)}
        onClose={() => {
          setSuccessModalOpen(false);
          if (createdComplaint) {
            navigate(`/citizen/complaints/${createdComplaint.id}`);
          }
        }}
        title="Submission Confirmed"
        size="md"
      >
        {createdComplaint && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="space-y-5 text-center"
          >
            <motion.div
              initial={{ scale: 0.7, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 18 }}
              className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-civic-teal/50 bg-civic-teal/20 text-civic-sage"
            >
              <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
            </motion.div>

            <div>
              <h4 className="font-display text-xl font-bold text-civic-text">
                Your Complaint Has Been Submitted!
              </h4>
              <p className="mt-1.5 text-sm text-civic-muted">
                Your civic issue has been successfully registered.
              </p>
            </div>

            <div className="rounded-xl border border-civic-border bg-civic-bg-secondary p-4 text-left text-xs space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-civic-muted">Complaint Reference:</span>
                <code className="rounded bg-civic-card px-2.5 py-1 font-mono text-sm font-bold text-civic-copper-light">
                  {createdComplaint.tracking_id}
                </code>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-civic-border pt-2.5">
                <span className="inline-flex items-center gap-1.5 text-civic-muted">
                  <Building2 className="h-3.5 w-3.5 text-civic-sage" aria-hidden="true" />
                  Department Assignment:
                </span>
                <StatusBadge
                  label={createdComplaint.department?.name ?? 'Processing'}
                  tone={createdComplaint.department?.name ? 'success' : 'copper'}
                  dot
                />
              </div>
            </div>

            <p className="text-xs leading-relaxed text-civic-muted">
              Our intelligent complaint management system will review your report and identify the appropriate department.
            </p>

            {uploadWarning && (
              <div className="rounded-xl border border-civic-copper/40 bg-civic-copper/15 p-3 text-left text-xs text-civic-copper-light">
                {uploadWarning}
              </div>
            )}

            <div className="flex flex-col justify-center gap-3 pt-1 sm:flex-row">
              <Button
                type="button"
                variant="copper"
                onClick={() => navigate(`/citizen/complaints/${createdComplaint.id}`)}
                rightIcon={<ArrowRight className="h-4 w-4" />}
              >
                View Your Complaint
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate('/citizen/dashboard')}
              >
                Return to Dashboard
              </Button>
            </div>
          </motion.div>
        )}
      </Modal>
    </div>
  );
}
