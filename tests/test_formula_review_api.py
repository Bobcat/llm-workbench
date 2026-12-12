from __future__ import annotations

import unittest
from unittest import mock

from app.translation_services import formula_review


class FormulaReviewApiTests(unittest.TestCase):
    """The Formula review view's calls go to translation-services' review sets unchanged."""

    def test_a_set_is_made_from_a_markdown_request(self) -> None:
        with mock.patch.object(formula_review, "_request_json", return_value={"id": "s"}) as request_json:
            self.assertEqual(formula_review.build_set({"request_id": "md"}), {"id": "s"})

        request_json.assert_called_once_with(
            method="POST", path="/v1/formula-review/sets", payload={"request_id": "md"}, timeout=120.0
        )

    def test_a_verdict_goes_to_its_item_with_the_names_quoted(self) -> None:
        with mock.patch.object(formula_review, "_request_json", return_value={}) as request_json:
            formula_review.judge("a/b", "p001 x", {"verdict": "right"})

        request_json.assert_called_once_with(
            method="PUT",
            path="/v1/formula-review/sets/a%2Fb/items/p001%20x/verdict",
            payload={"verdict": "right"},
            timeout=15.0,
        )

    def test_a_crop_comes_back_as_its_image(self) -> None:
        with mock.patch.object(formula_review, "_request_binary", return_value=(b"png", "image/png")) as request_binary:
            response = formula_review.crop("s", "p001-inline-1-M1")

        self.assertEqual((response.body, response.media_type), (b"png", "image/png"))
        request_binary.assert_called_once_with(
            path="/v1/formula-review/sets/s/crops/p001-inline-1-M1", timeout=15.0
        )


if __name__ == "__main__":
    unittest.main()
