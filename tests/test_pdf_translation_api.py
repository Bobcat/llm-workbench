from __future__ import annotations

import asyncio
import unittest
from unittest import mock

from app.translation_services import pdf


class PdfTranslationApiTests(unittest.TestCase):
    def test_recent_requests_proxies_the_translation_service_collection(self) -> None:
        payload = {"limit": 15, "requests": [{"request_id": "req_pdf"}]}
        with mock.patch.object(pdf, "_request_json", return_value=payload) as request_json:
            self.assertEqual(pdf.recent_requests(), payload)

        request_json.assert_called_once_with(
            method="GET",
            path="/v1/requests",
            timeout=15.0,
        )

    def test_a_rerender_goes_to_the_pdf_route(self) -> None:
        with mock.patch.object(pdf, "_request_json", return_value={}) as request_json:
            pdf.rerender_request("req_pdf", {"page_scale": 0.9})

        request_json.assert_called_once_with(
            method="POST",
            path="/v1/pdf-requests/req_pdf/rerender",
            payload={"page_scale": 0.9},
            timeout=60.0,
        )

    def test_a_markdown_request_goes_to_the_pdf_markdown_route(self) -> None:
        upload = mock.Mock(filename="paper.pdf", content_type="application/pdf")
        upload.read = mock.AsyncMock(return_value=b"%PDF-1.4")
        with mock.patch.object(pdf, "_submit_document_multipart", return_value={"request_id": "md"}) as submit:
            result = asyncio.run(pdf.submit_markdown_request(request_json='{"request_id": "md"}', document_file=upload))

        self.assertEqual(result, {"request_id": "md"})
        submit.assert_called_once_with(
            path="/v1/pdf-markdown-requests",
            request_json='{"request_id": "md"}',
            filename="paper.pdf",
            content_type="application/pdf",
            document_bytes=b"%PDF-1.4",
            timeout=120.0,
        )
