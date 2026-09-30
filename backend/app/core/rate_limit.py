"""
NexCareer — Rate limiting (Section 14).

Uses slowapi with Redis backend (falls back to in-memory in dev).
"""
from __future__ import annotations

from slowapi import Limiter
from slowapi.util import get_remote_address

limiter = Limiter(
    key_func=get_remote_address,
    default_limits=["200/minute"],
    storage_uri=None,  # Set to Redis URI at startup
)
