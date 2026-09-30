from __future__ import annotations

import hmac
import os

from fastapi import Header, HTTPException

INTERNAL_KEY = os.getenv("AI_INTERNAL_KEY", "change-me")


async def verify_internal_key(x_internal_key: str = Header(...)) -> None:
    if not hmac.compare_digest(x_internal_key, INTERNAL_KEY):
        raise HTTPException(status_code=403, detail="Invalid internal key.")