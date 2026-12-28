# Remaining Issues & Future Model Readiness Notes

1. **XGBoost Priority Prediction & YOLO Image Detection (By Design — Not Integrated)**:
   - Backend remains configured with `AI_PRIORITY_MODE=placeholder` and `AI_IMAGE_MODE=placeholder`.
   - Frontend preserves honest `"Not Integrated"` / `"Awaiting Model Integration"` badges and read-only contract placeholders (`PriorityIntelligenceCard`, `YoloImageAnalysisCard`) without fabricating scores.
2. **Client Route Note**:
   - The active UI route for filing complaints is `/#/citizen/complaints/new` (rather than `/#/citizen/submit`).
3. **Minor Cosmetic Polish Items (Non-Blocking)**:
   - Citizen evidence upload and Officer formal resolution sections currently show developer-facing endpoint hints (`POST /api/v1/...`) in card subtitles.
   - Inside `DepartmentWorkflowTracker`, step `05 Awaiting Officer Action` uses static onboarding copy alongside the live `ComplaintTimeline` milestone tracker.
4. **Lint Warnings**:
   - `oxlint` reports `28` pre-existing / non-blocking React hook & fast-refresh warnings (`0` errors).
