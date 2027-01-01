"""How a path's painted markings and names are worked out from the routes that use it."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1]))
from osm_layers import second_stripe, trail_props  # noqa: E402

ISRAEL = {"colour": "orange", "colour2": "blue", "network": "nwn", "name": "שביל ישראל", "name_en": "Israel Trail"}
LOCAL = {"colour": "red", "colour2": None, "network": "lwn", "name": "נחל כסלון", "name_en": "Nahal Kisalon"}


def test_israel_trail_has_a_second_stripe():
    assert second_stripe({"osmc:symbol": "orange:orange:white_right:blue_stripe"}, "orange") == "blue"


def test_ordinary_trail_has_one_colour():
    assert second_stripe({"osmc:symbol": "blue:white:blue_stripe"}, "blue") is None


def test_long_trail_keeps_the_local_colour_it_shares_a_path_with():
    props = trail_props(None, [LOCAL, ISRAEL])
    assert (props["colour"], props["colour2"], props["also"]) == ("orange", "blue", "red")
    assert props["name"] == "שביל ישראל · נחל כסלון"
    assert props["name_en"] == "Israel Trail · Nahal Kisalon"
    assert props["national"] == 1


def test_local_trail():
    assert trail_props(None, [LOCAL]) == {"colour": "red", "colour2": None, "also": None, "national": None,
                                          "name": "נחל כסלון", "name_en": "Nahal Kisalon"}


def test_painted_path_without_a_route():
    props = trail_props("green", [])
    assert (props["colour"], props["name"]) == ("green", None)
