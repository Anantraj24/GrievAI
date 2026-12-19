import io
import os
import uuid
import hashlib
import zipfile
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, Response, UploadFile, File, Form, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.api import deps
from app.core.config import settings
from app.core.rate_limit import enforce_rate_limit
from app.models import Grievance, Evidence, User
from app.schemas.grievance import EvidenceResponse

router = APIRouter()

ALLOWED_MIME_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "application/pdf": ".pdf",
    "application/msword": ".doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
}

ALLOWED_EXTENSIONS_BY_MIME = {
    "image/jpeg": {".jpg", ".jpeg"},
    "image/png": {".png"},
    "image/webp": {".webp"},
    "application/pdf": {".pdf"},
    "application/msword": {".doc"},
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": {".docx"},
}

DANGEROUS_EXTENSIONS = {
    ".exe", ".bat", ".cmd", ".sh", ".py", ".js", ".mjs", ".cjs", ".vbs", ".dll",
    ".php", ".phtml", ".ps1", ".html", ".htm", ".svg", ".xhtml", ".xml", ".jar", ".msi",
}
_DOCX_NESTED_BLOCKED_EXTENSIONS = DANGEROUS_EXTENSIONS - {".xml"}

MAX_FILE_SIZE_BYTES = settings.MAX_UPLOAD_BYTES
UPLOAD_CHUNK_BYTES = 64 * 1024


def _matches_magic_bytes(content_type: str, content: bytes) -> bool:
    if len(content) < 4:
        return False
    if content_type == "application/pdf":
        return content.startswith(b"%PDF-")
    if content_type == "image/png":
        return content.startswith(b"\x89PNG\r\n\x1a\n")
    if content_type == "image/jpeg":
        return content.startswith(b"\xff\xd8\xff")
    if content_type == "image/webp":
        return len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP"
    if content_type == "application/msword":
        return content.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1")
    if content_type == "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
        if not content.startswith((b"PK\x03\x04", b"PK\x05\x06")):
            return False
        # Inspect full zip containers to block nested active payloads / path traversal
        try:
            with zipfile.ZipFile(io.BytesIO(content)) as zf:
                for member in zf.namelist():
                    lowered = member.lower()
                    if ".." in lowered or any(lowered.endswith(ext) for ext in _DOCX_NESTED_BLOCKED_EXTENSIONS):
                        return False
        except zipfile.BadZipFile:
            return False
        return True
    return False


def _resolve_safe_storage_path(storage_key: str) -> str:
    base_dir = os.path.realpath(settings.EVIDENCE_STORAGE_DIR)
    os.makedirs(base_dir, exist_ok=True)
    safe_key = os.path.basename(storage_key or "")
    resolved = os.path.realpath(os.path.join(base_dir, safe_key))
    if os.path.commonpath([base_dir, resolved]) != base_dir or resolved == base_dir:
        raise HTTPException(status_code=400, detail="Invalid storage path.")
    return resolved


def _validate_upload_metadata(file: UploadFile) -> tuple[str, str]:
    """Validate declared MIME type, filename safety, and extension consistency."""
    content_type = (file.content_type or "application/octet-stream").split(";")[0].strip().lower()
    if content_type not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file type '{content_type}'. Allowed types: PDF, PNG, JPG, WEBP, DOC, DOCX.",
        )

    raw_name = os.path.basename(file.filename or "evidence.bin").replace("\x00", "").strip()
    if not raw_name:
        raw_name = f"evidence{ALLOWED_MIME_TYPES[content_type]}"
    raw_name = raw_name[:255]
    lowered_name = raw_name.lower()

    for dangerous in DANGEROUS_EXTENSIONS:
        if dangerous in lowered_name:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Executable or script attachments are strictly prohibited.",
            )

    _, file_ext = os.path.splitext(lowered_name)
    if file_ext not in ALLOWED_EXTENSIONS_BY_MIME[content_type]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File extension does not match declared MIME type.",
        )

    return content_type, raw_name


async def _read_bounded_upload(file: UploadFile) -> bytes:
    """Stream upload in bounded chunks to prevent memory exhaustion DoS."""
    chunks = []
    file_size = 0
    while True:
        chunk = await file.read(UPLOAD_CHUNK_BYTES)
        if not chunk:
            break
        file_size += len(chunk)
        if file_size > MAX_FILE_SIZE_BYTES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"File exceeds maximum allowed size of 10 MB ({file_size / (1024 * 1024):.1f} MB).",
            )
        chunks.append(chunk)

    content = b"".join(chunks)
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )
    return content


@router.post(
    "/grievances/{id}/evidence",
    response_model=EvidenceResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_rate_limit("evidence_upload", limit=30, window_seconds=60))],
)
async def upload_evidence(
    id: uuid.UUID,
    file: UploadFile = File(...),
    is_resolution: bool = Form(False),
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_active_user),
) -> Any:
    """
    Upload and attach evidence to a grievance with object-level auth, MIME/extension
    consistency, magic-byte inspection, and streaming size enforcement.
    """
    grievance = db.query(Grievance).filter(Grievance.id == id).first()
    if not grievance:
        raise HTTPException(status_code=404, detail="Grievance not found.")

    deps.assert_grievance_access(
        grievance,
        current_user,
        student_detail="Unauthorized to attach files to this grievance.",
    )

    content_type, raw_name = _validate_upload_metadata(file)
    content = await _read_bounded_upload(file)
    file_size = len(content)

    if not _matches_magic_bytes(content_type, content):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File binary signature does not match the declared file type.",
        )

    # Compute SHA256
    checksum = hashlib.sha256(content).hexdigest()

    # Save file strictly inside storage directory with server-generated UUID filename
    ext = ALLOWED_MIME_TYPES[content_type]
    storage_key = f"{uuid.uuid4()}{ext}"
    file_path = _resolve_safe_storage_path(storage_key)

    try:
        with open(file_path, "wb") as f:
            f.write(content)

        evidence = Evidence(
            grievance_id=grievance.id,
            uploader_id=current_user.id,
            original_filename=raw_name,
            mime_type=content_type,
            file_size_bytes=file_size,
            storage_key=storage_key,
            checksum_sha256=checksum,
            is_resolution_evidence=is_resolution,
        )
        db.add(evidence)
        db.commit()
        db.refresh(evidence)
    except Exception:
        if os.path.exists(file_path):
            os.remove(file_path)
        raise

    return EvidenceResponse(
        id=evidence.id,
        original_filename=evidence.original_filename,
        mime_type=evidence.mime_type,
        file_size_bytes=evidence.file_size_bytes,
        storage_key=evidence.storage_key,
        is_resolution_evidence=evidence.is_resolution_evidence,
        created_at=evidence.created_at,
    )


@router.get("/grievances/{id}/evidence/{evidence_id}")
def download_evidence(
    id: uuid.UUID,
    evidence_id: uuid.UUID,
    response: Response,
    db: Session = Depends(deps.get_db),
    current_user: User = Depends(deps.get_current_active_user),
) -> Any:
    """
    Secure file download endpoint with object-level authorization and forced attachment headers.
    """
    evidence = db.query(Evidence).filter(
        Evidence.id == evidence_id,
        Evidence.grievance_id == id,
    ).first()
    if not evidence:
        raise HTTPException(status_code=404, detail="Evidence record not found.")

    deps.assert_grievance_access(
        evidence.grievance,
        current_user,
        student_detail="Unauthorized to download this evidence.",
    )

    file_path = _resolve_safe_storage_path(evidence.storage_key)
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="File not found in storage volume.")

    headers = {
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
    }
    return FileResponse(
        path=file_path,
        media_type=evidence.mime_type,
        filename=os.path.basename(evidence.original_filename),
        content_disposition_type="attachment",
        headers=headers,
    )
