"""File storage abstraction and local filesystem implementation."""

import logging
from abc import ABC, abstractmethod
from pathlib import Path

from app.core.config import settings
from app.core.exceptions import AppException

logger = logging.getLogger(__name__)


class StorageBackend(ABC):
    """Abstract storage interface so local storage can be swapped for cloud storage later."""

    @abstractmethod
    def save_bytes(self, subdir: str, filename: str, content: bytes) -> str:
        """Persist bytes under subdir/filename and return the storage-relative path."""

    @abstractmethod
    def resolve_path(self, relative_path: str) -> Path:
        """Resolve a stored relative path safely inside the storage root."""

    @abstractmethod
    def delete_file(self, relative_path: str) -> None:
        """Delete a stored file if it exists without raising if already absent."""


class LocalStorageService(StorageBackend):
    """Local disk storage backend isolated under the configured UPLOAD_DIR."""

    def __init__(self, base_dir: str | Path | None = None) -> None:
        root = Path(base_dir if base_dir is not None else settings.UPLOAD_DIR)
        self.base_dir = root.resolve()
        self.base_dir.mkdir(parents=True, exist_ok=True)

    def _safe_target(self, relative_path: str) -> Path:
        """Ensure target path stays strictly inside base_dir (prevents path traversal)."""
        candidate = (self.base_dir / relative_path).resolve()
        if not candidate.is_relative_to(self.base_dir):
            raise AppException("Invalid storage path.")
        return candidate

    def save_bytes(self, subdir: str, filename: str, content: bytes) -> str:
        """Write binary content to base_dir/subdir/filename and return relative POSIX path."""
        relative = (Path(subdir) / filename).as_posix()
        target_path = self._safe_target(relative)
        target_path.parent.mkdir(parents=True, exist_ok=True)
        target_path.write_bytes(content)
        return relative

    def resolve_path(self, relative_path: str) -> Path:
        """Return a safe absolute Path for an existing stored file."""
        return self._safe_target(relative_path)

    def delete_file(self, relative_path: str) -> None:
        """Remove a stored file and ignore missing-file errors during cleanup."""
        try:
            target = self._safe_target(relative_path)
            if target.is_file():
                target.unlink()
        except OSError as exc:
            logger.warning("Failed to clean up file '%s': %s", relative_path, exc)


def get_storage_service() -> StorageBackend:
    """Return the configured file storage backend."""
    return LocalStorageService()
