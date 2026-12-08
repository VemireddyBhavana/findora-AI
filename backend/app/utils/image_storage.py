"""Safe image upload validation, EXIF stripping, UUID naming, and local storage."""

import io
import re
import uuid
from pathlib import Path
from typing import Optional

from fastapi import HTTPException, UploadFile, status
from PIL import Image, ImageOps, UnidentifiedImageError

from app.config import settings

ALLOWED_FORMATS = {
    "JPEG": "jpg",
    "PNG": "png",
    "WEBP": "webp",
}
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
MAX_IMAGE_DIMENSION = 8000
SAFE_FILENAME_RE = re.compile(r"^[a-f0-9]{32}\.(jpg|png|webp)$")


async def validate_and_save_image(file: UploadFile) -> str:
    """Validate image file size, extension, and binary content, strip EXIF, and store locally.

    Returns the generated UUID filename (relative to UPLOAD_DIR).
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

            # Transpose per EXIF orientation before creating a clean copy without EXIF/GPS metadata.
            clean_img = ImageOps.exif_transpose(img)
            if detected_format == "JPEG" and clean_img.mode not in ("RGB", "L"):
                clean_img = clean_img.convert("RGB")
            elif detected_format in ("PNG", "WEBP") and clean_img.mode == "P":
                clean_img = clean_img.convert("RGBA")

            stripped = Image.new(clean_img.mode, clean_img.size)
            stripped.paste(clean_img)

            ext = ALLOWED_FORMATS[detected_format]
            filename = f"{uuid.uuid4().hex}.{ext}"
            settings.upload_path.mkdir(parents=True, exist_ok=True)
            dest = (settings.upload_path / filename).resolve()
            if dest.parent != settings.upload_path.resolve():
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Invalid storage destination.",
                )

            save_kwargs = {"format": detected_format}
            if detected_format == "JPEG":
                save_kwargs["quality"] = 90
            stripped.save(dest, **save_kwargs)
            return filename
    except HTTPException:
        raise
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or corrupted image file.",
        ) from exc


def delete_stored_image(filename: Optional[str]) -> None:
    """Safely remove a stored image file by validated UUID filename."""
    if not filename or not SAFE_FILENAME_RE.match(filename):
        return
    target = (settings.upload_path / filename).resolve()
    upload_root = settings.upload_path.resolve()
    if target.parent == upload_root and target.exists() and target.is_file():
        target.unlink(missing_ok=True)


def resolve_safe_image_path(filename: str) -> Optional[Path]:
    """Resolve an uploaded item image path safely, preventing traversal."""
    if not SAFE_FILENAME_RE.match(filename):
        return None
    upload_root = settings.upload_path.resolve()
    candidate = (upload_root / filename).resolve()
    if candidate.parent != upload_root or not candidate.is_file():
        return None
    return candidate


def build_image_url(filename: Optional[str]) -> Optional[str]:
    """Return the public API URL for a stored image filename."""
    if not filename:
        return None
    return f"/api/uploads/{filename}"
