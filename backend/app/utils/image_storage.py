"""Safe image upload validation, EXIF stripping, UUID naming, and local/GCS storage."""

import io
import re
import uuid
from pathlib import Path

from fastapi import HTTPException, UploadFile, status
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy.orm import Session

from app.config import settings
from app.database import SessionLocal
from app.models.item import StoredImage

ALLOWED_FORMATS = {
    "JPEG": "jpg",
    "PNG": "png",
    "WEBP": "webp",
}
MIME_BY_EXT = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
MAX_IMAGE_DIMENSION = 8000
SAFE_FILENAME_RE = re.compile(r"^[a-f0-9]{32}\.(jpg|png|webp)$")

_gcs_client = None


def _get_gcs_bucket():
    """Return configured Google Cloud Storage bucket when GCS_BUCKET is enabled."""
    global _gcs_client
    bucket_name = settings.GCS_BUCKET.strip()
    if not bucket_name:
        return None
    if _gcs_client is None:
        from google.cloud import storage

        _gcs_client = storage.Client()
    return _gcs_client.bucket(bucket_name)


def _gcs_blob_name(filename: str) -> str:
    return f"uploads/{filename}"


def _sanitize_image_bytes(raw_bytes: bytes) -> tuple[str, bytes]:
    """Verify binary image payload, strip EXIF/GPS metadata, and return (ext, clean_bytes)."""
    with Image.open(io.BytesIO(raw_bytes)) as img:
        img.verify()
    with Image.open(io.BytesIO(raw_bytes)) as img:
        detected_format = (img.format or "").upper()
        if detected_format not in ALLOWED_FORMATS:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Unsupported image binary format. Accepted: JPG, PNG, WEBP.",
            )
        if img.width > MAX_IMAGE_DIMENSION or img.height > MAX_IMAGE_DIMENSION:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Image dimensions exceed maximum allowed ({MAX_IMAGE_DIMENSION}x{MAX_IMAGE_DIMENSION}).",
            )

        clean_img = ImageOps.exif_transpose(img)
        if detected_format == "JPEG" and clean_img.mode not in ("RGB", "L"):
            clean_img = clean_img.convert("RGB")
        elif detected_format in ("PNG", "WEBP") and clean_img.mode == "P":
            clean_img = clean_img.convert("RGBA")

        stripped = Image.new(clean_img.mode, clean_img.size)
        stripped.paste(clean_img)

        ext = ALLOWED_FORMATS[detected_format]
        out_buf = io.BytesIO()
        save_kwargs = {"format": detected_format}
        if detected_format == "JPEG":
            save_kwargs["quality"] = 90
        stripped.save(out_buf, **save_kwargs)
        return ext, out_buf.getvalue()


def _store_image_payload(
    filename: str, ext: str, payload_bytes: bytes, db: Session | None = None
) -> None:
    """Persist sanitized image bytes to GCS, or DB + local UPLOAD_DIR cache."""
    bucket = _get_gcs_bucket()
    if bucket is not None:
        blob = bucket.blob(_gcs_blob_name(filename))
        content_type = MIME_BY_EXT.get(f".{ext}", "application/octet-stream")
        blob.upload_from_string(payload_bytes, content_type=content_type)
        return

    mime = MIME_BY_EXT.get(f".{ext}", "application/octet-stream")
    if db is not None:
        db.merge(StoredImage(filename=filename, mime_type=mime, data=payload_bytes))
        db.flush()

    try:
        settings.upload_path.mkdir(parents=True, exist_ok=True)
        dest = (settings.upload_path / filename).resolve()
        if dest.parent != settings.upload_path.resolve():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid storage destination.",
            )
        dest.write_bytes(payload_bytes)
    except OSError:
        if db is None:
            raise


async def validate_and_save_image(
    file: UploadFile, db: Session | None = None
) -> str:
    """Validate image file size, extension, and binary content, strip EXIF, and persist safely.

    Stores objects in Google Cloud Storage when GCS_BUCKET is set, or database + UPLOAD_DIR.
    Returns the generated UUID filename.
    """
    original_ext = Path(file.filename or "").suffix.lower()
    if original_ext and original_ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported image format. Accepted formats: JPG, JPEG, PNG, WEBP.",
        )

    raw_bytes = await file.read(settings.MAX_UPLOAD_BYTES + 1)
    if not raw_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded image file is empty.",
        )
    if len(raw_bytes) > settings.MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail="Image exceeds the 5 MB maximum file size.",
        )

    try:
        ext, payload_bytes = _sanitize_image_bytes(raw_bytes)
        filename = f"{uuid.uuid4().hex}.{ext}"
        _store_image_payload(filename, ext, payload_bytes, db=db)
        return filename
    except HTTPException:
        raise
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or corrupted image file.",
        ) from exc


def delete_stored_image(filename: str | None, db: Session | None = None) -> None:
    """Safely remove a stored image from GCS, local disk, and database."""
    if not filename or not SAFE_FILENAME_RE.match(filename):
        return
    bucket = _get_gcs_bucket()
    if bucket is not None:
        blob = bucket.blob(_gcs_blob_name(filename))
        if blob.exists():
            blob.delete()
        return

    target = (settings.upload_path / filename).resolve()
    upload_root = settings.upload_path.resolve()
    if target.parent == upload_root and target.exists() and target.is_file():
        target.unlink(missing_ok=True)

    if db is not None:
        deleted = (
            db.query(StoredImage)
            .filter(StoredImage.filename == filename)
            .delete(synchronize_session=False)
        )
        if deleted:
            db.commit()


def resolve_safe_image_path(filename: str) -> Path | None:
    """Resolve an uploaded item image path safely on local disk, preventing traversal."""
    if not SAFE_FILENAME_RE.match(filename):
        return None
    upload_root = settings.upload_path.resolve()
    candidate = (upload_root / filename).resolve()
    if candidate.parent != upload_root or not candidate.is_file():
        return None
    return candidate


def _read_db_image_bytes(filename: str, db: Session | None) -> tuple[bytes, str] | None:
    """Fetch persisted image bytes from StoredImage when local disk cache misses."""
    if db is not None:
        row = db.query(StoredImage).filter(StoredImage.filename == filename).first()
        return (bytes(row.data), row.mime_type) if row else None
    with SessionLocal() as session:
        row = session.query(StoredImage).filter(StoredImage.filename == filename).first()
        return (bytes(row.data), row.mime_type) if row else None


def read_stored_image_bytes(
    filename: str, db: Session | None = None
) -> tuple[bytes, str] | None:
    """Load validated image bytes and MIME type from GCS, local disk, or DB fallback."""
    if not SAFE_FILENAME_RE.match(filename):
        return None
    ext = Path(filename).suffix.lower()
    mime = MIME_BY_EXT.get(ext)
    if not mime:
        return None

    bucket = _get_gcs_bucket()
    if bucket is not None:
        blob = bucket.blob(_gcs_blob_name(filename))
        if not blob.exists():
            return None
        return blob.download_as_bytes(), mime

    safe_path = resolve_safe_image_path(filename)
    if safe_path:
        return safe_path.read_bytes(), mime

    return _read_db_image_bytes(filename, db)


def build_image_url(filename: str | None) -> str | None:
    """Return the public API URL for a stored image filename."""
    if not filename:
        return None
    return f"/api/uploads/{filename}"
