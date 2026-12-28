"""Application configuration loaded from environment variables."""

import math
from functools import lru_cache
from typing import List, Literal, Optional

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_INSECURE_DEFAULT_SECRET_KEY = "replace-this-with-a-strong-random-secret-key-in-env"


class Settings(BaseSettings):
    """Centralized application settings backed by `.env`."""

    APP_NAME: str = "AI-Powered Citizen Complaint Management System"
    APP_VERSION: str = "0.1.0"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True
    API_V1_PREFIX: str = "/api/v1"

    HOST: str = "127.0.0.1"
    PORT: int = 8000

    SECRET_KEY: str = _INSECURE_DEFAULT_SECRET_KEY
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60

    ALLOWED_ORIGINS: str = "http://localhost:3000,http://localhost:5173"

    DATABASE_URL: str = "postgresql+psycopg://postgres:postgres@localhost:5432/complaint_db"
    TEST_DATABASE_URL: str = (
        "postgresql+psycopg://postgres:postgres@localhost:5432/complaint_test_db"
    )
    AUTOMATED_TEST_DATABASE_URL: Optional[str] = None

    SEED_ADMIN_FULL_NAME: str = "System Administrator"
    SEED_ADMIN_EMAIL: str = "admin@smartcomplaints.org"
    SEED_ADMIN_PASSWORD: str = ""
    SEED_ADMIN_PHONE: str = "+92-300-0000000"

    UPLOAD_DIR: str = "uploads"
    MAX_UPLOAD_SIZE_MB: int = 5
    MAX_IMAGES_PER_COMPLAINT: int = 5
    MAX_IMAGES_PER_RESOLUTION: int = 5
    ALLOWED_IMAGE_EXTENSIONS: str = ".jpg,.jpeg,.png,.webp"
    LOG_LEVEL: str = "INFO"

    AI_TEXT_MODE: Literal["placeholder", "real", "off"] = "placeholder"
    AI_TEXT_MODEL_PATH: str = ""
    # Initial configurable operational cutoff; raw softmax probabilities are not calibrated.
    AI_TEXT_CONFIDENCE_THRESHOLD: float = 0.60
    AI_TEXT_MAX_LENGTH: int = 128
    AI_DUPLICATE_MODE: Literal["placeholder", "real", "off"] = "placeholder"
    AI_DUPLICATE_MODEL_PATH: str = ""
    # Initial primary threshold from results_v2_1/model_config.json (validation-calibrated = 0.51)
    AI_DUPLICATE_THRESHOLD: float = 0.51
    AI_DUPLICATE_MAX_LENGTH: int = 192
    # Maximum allowed day difference for two explicit incident_dates before date-conflict safety triggers
    AI_DUPLICATE_DATE_CONFLICT_DAYS: int = 0
    AI_DUPLICATE_SAME_CATEGORY_ONLY: bool = True
    AI_DUPLICATE_LOOKBACK_DAYS: int = 90
    AI_DUPLICATE_MAX_CANDIDATES: int = 100
    AI_DUPLICATE_TOP_K: int = 5
    AI_DUPLICATE_MAX_DISTANCE_KM: Optional[float] = None
    AI_IMAGE_MODE: str = "placeholder"
    AI_PRIORITY_MODE: str = "placeholder"
    AI_HOTSPOT_MODE: str = "placeholder"

    # Geographic DBSCAN hotspot clustering configuration
    HOTSPOT_DBSCAN_EPS_KM: float = 0.5
    HOTSPOT_DBSCAN_MIN_SAMPLES: int = 3
    HOTSPOT_MAX_POINTS: int = 5000
    HOTSPOT_CACHE_TTL_SECONDS: int = 60

    # OpenStreetMap Nominatim geocoding proxy configuration (Pakistan-scoped)
    GEOCODING_ENABLED: bool = True
    GEOCODING_PROVIDER_URL: str = "https://nominatim.openstreetmap.org"
    GEOCODING_USER_AGENT: str = "CivicAI-SCMS/1.0 (Pakistan Citizen Complaint Portal)"
    GEOCODING_COUNTRY_CODE: str = "pk"
    GEOCODING_TIMEOUT_SECONDS: float = 10.0
    GEOCODING_MIN_INTERVAL_SECONDS: float = 1.0
    GEOCODING_CACHE_TTL_SECONDS: int = 3600

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    @field_validator("AI_TEXT_MODE", mode="before")
    @classmethod
    def normalize_ai_text_mode(cls, value: object) -> str:
        """Normalize AI_TEXT_MODE strings before Literal validation."""
        if not isinstance(value, str):
            raise ValueError("AI_TEXT_MODE must be a string ('placeholder', 'real', or 'off').")
        return value.strip().lower()

    @field_validator("AI_TEXT_CONFIDENCE_THRESHOLD")
    @classmethod
    def validate_ai_text_confidence_threshold(cls, value: float) -> float:
        """Ensure configurable confidence cutoff stays within finite [0.0, 1.0]."""
        if not math.isfinite(value) or value < 0.0 or value > 1.0:
            raise ValueError("AI_TEXT_CONFIDENCE_THRESHOLD must be a finite number in [0.0, 1.0].")
        return float(value)

    @field_validator("AI_TEXT_MAX_LENGTH")
    @classmethod
    def validate_ai_text_max_length(cls, value: int) -> int:
        """Ensure tokenization max_length fits within XLM-RoBERTa positional embeddings."""
        if value < 16 or value > 512:
            raise ValueError("AI_TEXT_MAX_LENGTH must be between 16 and 512.")
        return int(value)

    @field_validator("AI_DUPLICATE_MODE", mode="before")
    @classmethod
    def normalize_ai_duplicate_mode(cls, value: object) -> str:
        """Normalize AI_DUPLICATE_MODE strings before Literal validation."""
        if not isinstance(value, str):
            raise ValueError("AI_DUPLICATE_MODE must be a string ('placeholder', 'real', or 'off').")
        return value.strip().lower()

    @field_validator("AI_DUPLICATE_THRESHOLD")
    @classmethod
    def validate_ai_duplicate_threshold(cls, value: float) -> float:
        """Ensure duplicate cosine threshold stays within finite [-1.0, 1.0]."""
        if not math.isfinite(value) or value < -1.0 or value > 1.0:
            raise ValueError("AI_DUPLICATE_THRESHOLD must be a finite number in [-1.0, 1.0].")
        return float(value)

    @field_validator("AI_DUPLICATE_MAX_LENGTH")
    @classmethod
    def validate_ai_duplicate_max_length(cls, value: int) -> int:
        """Ensure tokenization max_length fits within E5 positional embeddings."""
        if value < 16 or value > 512:
            raise ValueError("AI_DUPLICATE_MAX_LENGTH must be between 16 and 512.")
        return int(value)

    @field_validator("AI_DUPLICATE_DATE_CONFLICT_DAYS")
    @classmethod
    def validate_ai_duplicate_date_conflict_days(cls, value: int) -> int:
        """Ensure non-negative bounded day tolerance for explicit incident date matching."""
        if value < 0 or value > 365:
            raise ValueError("AI_DUPLICATE_DATE_CONFLICT_DAYS must be between 0 and 365.")
        return int(value)

    @field_validator("AI_DUPLICATE_LOOKBACK_DAYS")
    @classmethod
    def validate_ai_duplicate_lookback_days(cls, value: int) -> int:
        """Ensure bounded candidate lookback window."""
        if value < 1 or value > 3650:
            raise ValueError("AI_DUPLICATE_LOOKBACK_DAYS must be between 1 and 3650.")
        return int(value)

    @field_validator("AI_DUPLICATE_MAX_CANDIDATES")
    @classmethod
    def validate_ai_duplicate_max_candidates(cls, value: int) -> int:
        """Ensure bounded candidate retrieval cap."""
        if value < 1 or value > 2000:
            raise ValueError("AI_DUPLICATE_MAX_CANDIDATES must be between 1 and 2000.")
        return int(value)

    @field_validator("AI_DUPLICATE_TOP_K")
    @classmethod
    def validate_ai_duplicate_top_k(cls, value: int) -> int:
        """Ensure bounded persisted top-K duplicate suggestions."""
        if value < 1 or value > 50:
            raise ValueError("AI_DUPLICATE_TOP_K must be between 1 and 50.")
        return int(value)

    @field_validator("AI_DUPLICATE_MAX_DISTANCE_KM")
    @classmethod
    def validate_ai_duplicate_max_distance_km(cls, value: Optional[float]) -> Optional[float]:
        """Ensure optional GPS distance filter is positive and finite when provided."""
        if value is None:
            return None
        if not math.isfinite(value) or value <= 0.0 or value > 500.0:
            raise ValueError("AI_DUPLICATE_MAX_DISTANCE_KM must be finite and in (0.0, 500.0].")
        return float(value)

    @field_validator("HOTSPOT_DBSCAN_EPS_KM")
    @classmethod
    def validate_hotspot_eps_km(cls, value: float) -> float:
        """Ensure DBSCAN haversine radius in kilometres is finite and within (0.0, 100.0]."""
        if not math.isfinite(value) or value <= 0.0 or value > 100.0:
            raise ValueError("HOTSPOT_DBSCAN_EPS_KM must be finite and in (0.0, 100.0].")
        return float(value)

    @field_validator("HOTSPOT_DBSCAN_MIN_SAMPLES")
    @classmethod
    def validate_hotspot_min_samples(cls, value: int) -> int:
        """Ensure DBSCAN minimum cluster size is at least 2 and bounded."""
        if value < 2 or value > 1000:
            raise ValueError("HOTSPOT_DBSCAN_MIN_SAMPLES must be between 2 and 1000.")
        return int(value)

    @field_validator("HOTSPOT_MAX_POINTS")
    @classmethod
    def validate_hotspot_max_points(cls, value: int) -> int:
        """Ensure hotspot analysis point cap stays bounded."""
        if value < 10 or value > 50000:
            raise ValueError("HOTSPOT_MAX_POINTS must be between 10 and 50000.")
        return int(value)

    @field_validator("HOTSPOT_CACHE_TTL_SECONDS")
    @classmethod
    def validate_hotspot_cache_ttl(cls, value: int) -> int:
        """Ensure hotspot response cache TTL is non-negative and bounded."""
        if value < 0 or value > 3600:
            raise ValueError("HOTSPOT_CACHE_TTL_SECONDS must be between 0 and 3600.")
        return int(value)

    @model_validator(mode="after")
    def validate_production_secret_key(self) -> "Settings":
        """Reject placeholder or empty SECRET_KEY outside local development."""
        if self.ENVIRONMENT.strip().lower() != "development":
            cleaned = self.SECRET_KEY.strip()
            if (
                not cleaned
                or cleaned == _INSECURE_DEFAULT_SECRET_KEY
                or len(cleaned) < 32
            ):
                raise ValueError(
                    "SECRET_KEY must be configured with a strong non-default secret "
                    "(at least 32 characters) when ENVIRONMENT is not 'development'."
                )
        return self

    @property
    def allowed_origins_list(self) -> List[str]:
        """Return comma-separated CORS origins as a cleaned list of strings."""
        return [origin.strip() for origin in self.ALLOWED_ORIGINS.split(",") if origin.strip()]

    @property
    def max_upload_size_bytes(self) -> int:
        """Return maximum allowed upload size in bytes."""
        return self.MAX_UPLOAD_SIZE_MB * 1024 * 1024

    @property
    def allowed_image_extensions_set(self) -> set[str]:
        """Return normalized allowed lowercase image extensions."""
        return {
            ext.strip().lower()
            for ext in self.ALLOWED_IMAGE_EXTENSIONS.split(",")
            if ext.strip()
        }


@lru_cache
def get_settings() -> Settings:
    """Return a cached Settings instance."""
    return Settings()


settings = get_settings()
