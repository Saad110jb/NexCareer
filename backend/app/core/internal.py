from __future__ import annotations

import ipaddress

from fastapi import HTTPException, Request


async def require_internal_network(request: Request) -> None:
    client = request.client
    if client is None:
        raise HTTPException(status_code=404, detail="Not found")
    try:
        address = ipaddress.ip_address(client.host.split("%", 1)[0])
    except ValueError as exc:
        raise HTTPException(status_code=404, detail="Not found") from exc
    if not (address.is_private or address.is_loopback or address.is_link_local):
        raise HTTPException(status_code=404, detail="Not found")
