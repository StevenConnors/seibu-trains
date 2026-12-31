"""8103F dimensions in metres and formation order."""

PITCH = 20.0
LENGTH = 19.62
GAP = PITCH - LENGTH
HALF_WIDTH = 2.89 / 2
SILL, FLOOR, SHOULDER, ROOF, AC_TOP = 1.045, 1.15, 3.36, 3.665, 4.04
CAB_BLEND = 0.27
DOOR_HALF = 0.655
FORMATION = (
    ("8103", "CP"), ("8203", "VVVF1"), ("8303", "SIV_BT"),
    ("8803", "VVVF2"), ("8903", "SIV_BT"), ("8003", "CP"),
)


def doors(cab):
    return (3.23, 7.67, 12.09, 16.53) if cab else (3.04, 7.55, 12.07, 16.58)


def side_portions(cab):
    start = CAB_BLEND if cab else 0
    stops = doors(cab)
    return [(start, stops[0] - DOOR_HALF),
            *((a + DOOR_HALF, b - DOOR_HALF) for a, b in zip(stops, stops[1:])),
            (stops[-1] + DOOR_HALF, LENGTH)]


def side_checks(cab, index):
    a, b = side_portions(cab)[index]
    left = a + (1.08 if index == 0 and cab else .081 if index == 0 else .042)
    right = b - (.079 if index == 4 else .042)
    return left, right
