"""Proxy for translation-services' check of the formula gate by a person (its design, decision 31).

A completed PDF-to-Markdown request becomes a review set upstream; the view shows each item's
crop beside what the download shows of it, and sends a person's verdict back. The sets and the
verdicts stay in translation-services' testset: this side holds none of them.
"""

from __future__ import annotations

from urllib import parse

from fastapi import APIRouter
from fastapi.responses import Response

from app.translation_services.proxy import _request_binary, _request_json

router = APIRouter(prefix="/formula-review", tags=["formula-review"])

_seg = lambda value: parse.quote(str(value), safe="")


@router.get("/sets")
def review_sets() -> dict:
    return _request_json(method="GET", path="/v1/formula-review/sets", timeout=15.0)


@router.post("/sets")
def build_set(body: dict | None = None) -> dict:
    # Cutting the crops of a long document takes seconds, not milliseconds.
    return _request_json(method="POST", path="/v1/formula-review/sets", payload=dict(body or {}), timeout=120.0)


@router.get("/sets/{set_id}")
def review_set(set_id: str) -> dict:
    return _request_json(method="GET", path=f"/v1/formula-review/sets/{_seg(set_id)}", timeout=15.0)


@router.get("/sets/{set_id}/crops/{item_id}")
def crop(set_id: str, item_id: str) -> Response:
    payload, media_type = _request_binary(
        path=f"/v1/formula-review/sets/{_seg(set_id)}/crops/{_seg(item_id)}", timeout=15.0
    )
    return Response(content=payload, media_type=media_type)


@router.put("/sets/{set_id}/items/{item_id}/verdict")
def judge(set_id: str, item_id: str, body: dict | None = None) -> dict:
    return _request_json(
        method="PUT",
        path=f"/v1/formula-review/sets/{_seg(set_id)}/items/{_seg(item_id)}/verdict",
        payload=dict(body or {}),
        timeout=15.0,
    )
