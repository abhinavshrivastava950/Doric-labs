"""Scale from written room sizes when the rooms disagree."""
import numpy as np

from models.parsing import Point2D, Room
from pipeline.ocr import TextItem, classify, parse_size
from pipeline.plan_text import scale_from_room_sizes


def _room(x0, y0, w_px, h_px):
    return Room(id="r", label="", area_m2=0, vertices=[Point2D(x=x0, y=y0), Point2D(x=x0 + w_px, y=y0),
                                                      Point2D(x=x0 + w_px, y=y0 + h_px), Point2D(x=x0, y=y0 + h_px)])


def _label(x, y, name, size):
    t = classify(TextItem(text=name, box=np.array([[x - 20, y - 8], [x + 20, y - 8], [x + 20, y + 8], [x - 20, y + 8]]),
                          confidence=1))
    t.size_m = parse_size(size)
    return t


def test_two_disagreeing_rooms_give_no_scale():
    """100 px/m and 200 px/m: the median sits between them, so nothing agrees."""
    rooms = [_room(0, 0, 366, 335), _room(400, 0, 305, 244)]
    texts = [_label(183, 167, "BED ROOM", "12'0\"X11'0\""), _label(552, 122, "KITCHEN", "5'0\"X4'0\"")]
    assert scale_from_room_sizes(rooms, texts) is None
