import json
import re
from unittest.mock import Mock

import pytest

from console import tour


@pytest.mark.parametrize("query", [{}, {"tour": "0"}, {"tour": "true"}])
def test_tour_is_off_by_default(monkeypatch, query):
    component = Mock()
    monkeypatch.setattr(tour.st, "query_params", query)
    monkeypatch.setattr(tour, "html", component)
    tour.render_tour()
    component.assert_not_called()


def test_opt_in_mounts_the_six_step_tour(monkeypatch):
    component = Mock()
    monkeypatch.setattr(tour.st, "query_params", {"tour": "1"})
    monkeypatch.setattr(tour, "html", component)
    tour.render_tour()

    component.assert_called_once()
    (markup,), options = component.call_args
    assert options["height"] == 0
    assert "window.parent" in markup
    assert "!host.__tripletPresenterTour" in markup
    source = json.loads(re.search(r"script.textContent = (.+);", markup)[1])
    captions = re.findall(r'^\s+caption: "([^"]+)",$', source, re.MULTILINE)
    assert len(captions) == 6
    assert all(len(caption.split()) <= 14 for caption in captions)
    for key in ("ArrowRight", "PageDown", "ArrowLeft", "PageUp", "Escape", '" "'):
        assert key in source
    for datum in ('capability: "device_physical"', 'device: "z2-wl1"', 'value: "9.5"'):
        assert datum in source
