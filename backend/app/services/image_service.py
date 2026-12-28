"""Secure validation, storage, retrieval, and cleanup for complaint images."""

import io
import logging
import uuid
from pathlib import Path
from typing import Optional

from fastapi import UploadFile
from PIL import Image, UnidentifiedImageError
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.exceptions import (
    AppException,
    ForbiddenException,
    NotFoundException,
    PayloadTooLargeException,
    UnsupportedMediaTypeException,
)
from app.models.complaint import Complaint
from app.models.complaint_image import ComplaintImage
from app.models.enums import ImagePurpose, UserRole
from app.models.resolution import Resolution
from app.models.user import User
from app.services.storage_service import StorageBackend, get_storage_service

logger = logging.getLogger(__name__)

_FORMAT_TO_MIME: dict[str, str] = {
    "JPEG": "image/jpeg",
    "PNG": "image/png",
    "WEBP": "image/webp",
}

_FORMAT_TO_EXTENSIONS: dict[str, set[str]] = {
    "JPEG": {".jpg", ".jpeg"},
    "PNG": {".png"},
    "WEBP": {".webp"},
}


def _sanitize_and_validate_filename(raw_filename: Optional[str]) -> tuple[str, str]:
    """Validate original filename against traversal attacks and return (safe_name, ext)."""
    if not raw_filename or not raw_filename.strip():
        raise AppException("Uploaded file must have a valid filename.")

    if "\x00" in raw_filename or "/" in raw_filename or "\\" in raw_filename or ".." in raw_filename:
        raise AppException("Invalid filename: path traversal characters are not allowed.")

    safe_name = Path(raw_filename.strip()).name
    extension = Path(safe_name).suffix.lower()

    if extension not in settings.allowed_image_extensions_set:
        raise UnsupportedMediaTypeException(
            f"Unsupported file extension '{extension or 'none'}'. Allowed formats: JPEG, PNG, WEBP."
        )

    return safe_name[:255], extension


def _validate_image_bytes(
    content: bytes,
    extension: str,
    claimed_content_type: Optional[str],
) -> str:
    """Validate non-empty size, file size limit, actual binary image format, and MIME match."""
    if not content:
        raise AppException("Uploaded image file is empty.")

    if len(content) > settings.max_upload_size_bytes:
        raise PayloadTooLargeException(
            f"Image exceeds the maximum allowed size of {settings.MAX_UPLOAD_SIZE_MB} MB."
        )

    try:
        with Image.open(io.BytesIO(content)) as img:
            img.verify()
            detected_format = (img.format or "").upper()
    except (UnidentifiedImageError, OSError, ValueError, SyntaxError) as exc:
        raise UnsupportedMediaTypeException(
            "Uploaded file is not a valid or supported image."
        ) from exc

    canonical_mime = _FORMAT_TO_MIME.get(detected_format)
    if canonical_mime is None:
        raise UnsupportedMediaTypeException(
            f"Unsupported image format '{detected_format}'. Allowed formats: JPEG, PNG, WEBP."
        )

    if extension not in _FORMAT_TO_EXTENSIONS[detected_format]:
        raise UnsupportedMediaTypeException(
            "File extension does not match the actual image content."
        )

    if claimed_content_type:
        normalized_claimed = claimed_content_type.split(";")[0].strip().lower()
        if normalized_claimed and normalized_claimed != "application/octet-stream":
            valid_mimes = {canonical_mime}
            if detected_format == "JPEG":
                valid_mimes.add("image/jpg")
            if normalized_claimed not in valid_mimes:
                raise UnsupportedMediaTypeException(
                    f"Declared Content-Type '{normalized_claimed}' does not match image format '{canonical_mime}'."
                )

    return canonical_mime


def _get_complaint_or_404(db: Session, complaint_id: int) -> Complaint:
    """Fetch complaint by ID or raise NotFoundException."""
    complaint = db.scalar(select(Complaint).where(Complaint.id == complaint_id))
    if complaint is None:
        raise NotFoundException("Complaint not found.")
    return complaint


def _verify_image_read_access(complaint: Complaint, current_user: User) -> None:
    """Allow owning Citizen, same-department Officer, or Admin to view/download complaint images."""
    if current_user.role == UserRole.ADMIN:
        return
    if current_user.role == UserRole.CITIZEN and complaint.citizen_id == current_user.id:
        return
    if (
        current_user.role == UserRole.OFFICER
        and current_user.department_id is not None
        and complaint.department_id == current_user.department_id
    ):
        return
    raise ForbiddenException("You do not have permission to access images for this complaint.")


async def upload_complaint_images(
    db: Session,
    complaint_id: int,
    citizen: User,
    files: list[UploadFile],
    storage: Optional[StorageBackend] = None,
) -> list[ComplaintImage]:
    """Validate ownership, limits, and file content, then persist images atomically."""
    if not files:
        raise AppException("At least one image file must be provided.")

    complaint = _get_complaint_or_404(db, complaint_id)
    if complaint.citizen_id != citizen.id:
        raise ForbiddenException("You can only upload images to your own complaints.")

    existing_count = int(
        db.scalar(
            select(func.count())
            .select_from(ComplaintImage)
            .where(
                ComplaintImage.complaint_id == complaint.id,
                ComplaintImage.image_purpose == ImagePurpose.COMPLAINT_EVIDENCE,
            )
        )
        or 0
    )

    if existing_count + len(files) > settings.MAX_IMAGES_PER_COMPLAINT:
        raise AppException(
            f"Maximum of {settings.MAX_IMAGES_PER_COMPLAINT} images allowed per complaint."
        )

    storage_backend = storage or get_storage_service()

    # Validate all uploaded files before writing to disk or database
    prepared_files: list[tuple[str, str, str, bytes]] = []
    for upload in files:
        safe_name, extension = _sanitize_and_validate_filename(upload.filename)
        content = await upload.read()
        canonical_mime = _validate_image_bytes(content, extension, upload.content_type)
        stored_filename = f"{uuid.uuid4().hex}{extension}"
        prepared_files.append((safe_name, stored_filename, canonical_mime, content))

    saved_paths: list[str] = []
    created_records: list[ComplaintImage] = []

    try:
        subdir = f"complaints/{complaint.id}"
        for safe_name, stored_filename, canonical_mime, content in prepared_files:
            relative_path = storage_backend.save_bytes(subdir, stored_filename, content)
            saved_paths.append(relative_path)

            image_record = ComplaintImage(
                complaint_id=complaint.id,
                uploaded_by_id=citizen.id,
                image_purpose=ImagePurpose.COMPLAINT_EVIDENCE,
                original_filename=safe_name,
                stored_filename=stored_filename,
                file_path=relative_path,
                content_type=canonical_mime,
                file_size_bytes=len(content),
            )
            db.add(image_record)
            created_records.append(image_record)

        db.commit()
        for record in created_records:
            db.refresh(record)
    except Exception:
        db.rollback()
        for path in saved_paths:
            storage_backend.delete_file(path)
        raise

    logger.info(
        "Uploaded %d image(s) for complaint_id=%s by user_id=%s",
        len(created_records),
        complaint.id,
        citizen.id,
    )
    return created_records


def list_complaint_images(
    db: Session,
    complaint_id: int,
    current_user: User,
) -> list[ComplaintImage]:
    """List metadata for citizen-submitted evidence images on an accessible complaint."""
    complaint = _get_complaint_or_404(db, complaint_id)
    _verify_image_read_access(complaint, current_user)

    stmt = (
        select(ComplaintImage)
        .where(
            ComplaintImage.complaint_id == complaint.id,
            ComplaintImage.image_purpose == ImagePurpose.COMPLAINT_EVIDENCE,
        )
        .order_by(ComplaintImage.id)
    )
    return list(db.scalars(stmt).all())


def get_complaint_image_file(
    db: Session,
    complaint_id: int,
    image_id: int,
    current_user: User,
    storage: Optional[StorageBackend] = None,
) -> tuple[Path, str, str]:
    """Verify ownership/admin access and return (resolved_path, content_type, original_filename)."""
    complaint = _get_complaint_or_404(db, complaint_id)
    _verify_image_read_access(complaint, current_user)

    image_record = db.scalar(
        select(ComplaintImage).where(
            ComplaintImage.id == image_id,
            ComplaintImage.complaint_id == complaint.id,
        )
    )
    if image_record is None:
        raise NotFoundException("Complaint image not found.")

    storage_backend = storage or get_storage_service()
    file_path = storage_backend.resolve_path(image_record.file_path)
    if not file_path.is_file():
        logger.error("Stored image file missing on disk for image_id=%s", image_record.id)
        raise NotFoundException("Stored image file is unavailable.")

    return file_path, image_record.content_type, image_record.original_filename


def _get_resolution_for_complaint_or_404(
    db: Session,
    complaint_id: int,
    resolution_id: int,
) -> tuple[Complaint, Resolution]:
    """Fetch complaint and matching resolution, raising 404 if either is missing or mismatched."""
    complaint = _get_complaint_or_404(db, complaint_id)
    resolution = db.scalar(
        select(Resolution).where(
            Resolution.id == resolution_id,
            Resolution.complaint_id == complaint.id,
        )
    )
    if resolution is None:
        raise NotFoundException("Resolution not found for this complaint.")
    return complaint, resolution


async def upload_resolution_images(
    db: Session,
    complaint_id: int,
    resolution_id: int,
    officer: User,
    files: list[UploadFile],
    storage: Optional[StorageBackend] = None,
) -> list[ComplaintImage]:
    """Validate officer ownership and independent resolution image limit, then store evidence."""
    if not files:
        raise AppException("At least one image file must be provided.")

    complaint, resolution = _get_resolution_for_complaint_or_404(
        db, complaint_id, resolution_id
    )

    if officer.department_id is None or complaint.department_id != officer.department_id:
        raise ForbiddenException(
            "You can only upload resolution evidence for complaints in your department."
        )
    if resolution.officer_id != officer.id:
        raise ForbiddenException(
            "Only the officer who submitted this resolution can upload evidence to it."
        )

    existing_count = int(
        db.scalar(
            select(func.count())
            .select_from(ComplaintImage)
            .where(
                ComplaintImage.resolution_id == resolution.id,
                ComplaintImage.image_purpose == ImagePurpose.RESOLUTION_EVIDENCE,
            )
        )
        or 0
    )

    if existing_count + len(files) > settings.MAX_IMAGES_PER_RESOLUTION:
        raise AppException(
            f"Maximum of {settings.MAX_IMAGES_PER_RESOLUTION} evidence images allowed per resolution."
        )

    storage_backend = storage or get_storage_service()

    prepared_files: list[tuple[str, str, str, bytes]] = []
    for upload in files:
        safe_name, extension = _sanitize_and_validate_filename(upload.filename)
        content = await upload.read()
        canonical_mime = _validate_image_bytes(content, extension, upload.content_type)
        stored_filename = f"{uuid.uuid4().hex}{extension}"
        prepared_files.append((safe_name, stored_filename, canonical_mime, content))

    saved_paths: list[str] = []
    created_records: list[ComplaintImage] = []

    try:
        subdir = f"complaints/{complaint.id}/resolutions/{resolution.id}"
        for safe_name, stored_filename, canonical_mime, content in prepared_files:
            relative_path = storage_backend.save_bytes(subdir, stored_filename, content)
            saved_paths.append(relative_path)

            image_record = ComplaintImage(
                complaint_id=complaint.id,
                resolution_id=resolution.id,
                uploaded_by_id=officer.id,
                image_purpose=ImagePurpose.RESOLUTION_EVIDENCE,
                original_filename=safe_name,
                stored_filename=stored_filename,
                file_path=relative_path,
                content_type=canonical_mime,
                file_size_bytes=len(content),
            )
            db.add(image_record)
            created_records.append(image_record)

        db.commit()
        for record in created_records:
            db.refresh(record)
    except Exception:
        db.rollback()
        for path in saved_paths:
            storage_backend.delete_file(path)
        raise

    logger.info(
        "Uploaded %d resolution evidence image(s) for resolution_id=%s by officer_id=%s",
        len(created_records),
        resolution.id,
        officer.id,
    )
    return created_records


def list_resolution_images(
    db: Session,
    complaint_id: int,
    resolution_id: int,
    current_user: User,
) -> list[ComplaintImage]:
    """List resolution evidence metadata for complaint owner, same-dept officer, or admin."""
    complaint, resolution = _get_resolution_for_complaint_or_404(
        db, complaint_id, resolution_id
    )
    _verify_image_read_access(complaint, current_user)

    stmt = (
        select(ComplaintImage)
        .where(
            ComplaintImage.complaint_id == complaint.id,
            ComplaintImage.resolution_id == resolution.id,
            ComplaintImage.image_purpose == ImagePurpose.RESOLUTION_EVIDENCE,
        )
        .order_by(ComplaintImage.id)
    )
    return list(db.scalars(stmt).all())


def get_resolution_image_file(
    db: Session,
    complaint_id: int,
    resolution_id: int,
    image_id: int,
    current_user: User,
    storage: Optional[StorageBackend] = None,
) -> tuple[Path, str, str]:
    """Verify read access and return (resolved_path, content_type, original_filename) for resolution evidence."""
    complaint, resolution = _get_resolution_for_complaint_or_404(
        db, complaint_id, resolution_id
    )
    _verify_image_read_access(complaint, current_user)

    image_record = db.scalar(
        select(ComplaintImage).where(
            ComplaintImage.id == image_id,
            ComplaintImage.complaint_id == complaint.id,
            ComplaintImage.resolution_id == resolution.id,
            ComplaintImage.image_purpose == ImagePurpose.RESOLUTION_EVIDENCE,
        )
    )
    if image_record is None:
        raise NotFoundException("Resolution evidence image not found.")

    storage_backend = storage or get_storage_service()
    file_path = storage_backend.resolve_path(image_record.file_path)
    if not file_path.is_file():
        logger.error("Stored resolution image missing on disk for image_id=%s", image_record.id)
        raise NotFoundException("Stored image file is unavailable.")

    return file_path, image_record.content_type, image_record.original_filename
