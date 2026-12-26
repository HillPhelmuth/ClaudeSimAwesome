# Splitters, skirts, wings, canards and diffusers, fitted to any car through a few numbers.
import math
import numpy as np
from surf import A, box, join, plate, rounded, sweep, tube, unit


def splitter(edge, half, z, reach, back=0.22, t=0.007, mat='rubber'):
    """flat blade under the nose. edge(x) -> forward limit of the bodywork at that x"""
    x = np.linspace(-half, half, 49)
    f = edge(np.abs(x)) + reach * (1 - 0.35 * np.abs(x / half) ** 6)
    poly = np.concatenate([np.c_[x, f], np.c_[x[::-1], np.full(49, f.min() - back)]])
    up = plate(poly, t, 0.002)
    dn = plate(poly, 0.001, 0.0)
    out = [(up.to((0, 0, z), (1, 0, 0), (0, 1, 0), (0, 0, 1)), mat), (dn.to((0, 0, z), (1, 0, 0), (0, 1, 0), (0, 0, -1)), mat)]
    return out


def fence(poly, x, t=0.006, mat='carbon'):
    """upright plate drawn in the side view (f, z), both sides of the car"""
    q = rounded(poly, 0.012)
    g = join([plate(q, t / 2, 0.0008).to((x, 0, 0), (0, 1, 0), (0, 0, 1), (s, 0, 0)) for s in (1, -1)])
    return [(g.both(), mat)]


def foil(half, chord, at, angle, thick=0.12, camber=0.07, mat='carbon', droop=0.0, n=25):
    """upside-down wing across the car; `at` = (f, z) of its middle"""
    c, s = math.cos(angle), math.sin(angle)

    def fn(u, v):
        x = u * half
        w = np.abs(np.mod(v, 2) - 1)  # 0..1 along the chord, over the top then back underneath
        side = np.where(np.mod(v, 2) < 1, 1.0, -1.0)
        k = (1 - np.cos(w * math.pi)) / 2
        th = 5 * thick * (0.2969 * np.sqrt(k + 1e-9) - 0.126 * k - 0.3516 * k ** 2 + 0.2843 * k ** 3 - 0.1036 * k ** 4)
        y = -camber * 4 * k * (1 - k) + side * th
        a, b = (0.5 - k) * chord, y * chord
        return np.stack([x, at[0] + a * c + b * s, at[1] - a * s + b * c - droop * np.abs(u) ** 2.5], -1)
    from surf import Geo
    vs = np.concatenate([np.linspace(0.001, 0.999, 13), np.linspace(1.001, 1.999, 13)])
    return [(sweep(fn, np.linspace(-1, 1, n), vs, out=lambda P: P - np.c_[P[:, 0], np.full(len(P), at[0]), at[1] - droop * np.abs(P[:, 0] / half) ** 2.5 - camber * chord * 0.7]), mat)]


def ends(half, at, chord, h, angle=0.0, mat='carbon', low=0.35):
    f, z = at
    return fence([(f + chord * 0.62, z + h * 0.35), (f + chord * 0.45, z - h * low), (f - chord * 0.60, z - h * low), (f - chord * 0.70, z + h * 0.55), (f - chord * 0.30, z + h * 0.6)], half + 0.003, mat=mat)


def struts(x, foot, head, w=0.075, t=0.010, mat='carbon'):
    """pair of uprights leaning from the boot to the wing, (f, z) at both ends"""
    (f0, z0), (f1, z1) = foot, head
    return fence([(f0 + w * 0.8, z0), (f0 - w * 0.9, z0), (f1 - w * 0.35, z1), (f1 + w * 0.45, z1)], x, t, mat)


def swan(x, foot, head, mat='carbon'):
    """hooks that hold the wing from above"""
    (f0, z0), (f1, z1) = foot, head
    p = rounded([(f0 + 0.07, z0), (f0 - 0.06, z0), (f0 - 0.03, z1 - 0.02), (f1 - 0.05, z1 + 0.012), (f1 - 0.05, z1 + 0.055), (f0 + 0.015, z1 + 0.065)], 0.02)
    g = join([plate(p, 0.005, 0.001).to((x, 0, 0), (0, 1, 0), (0, 0, 1), (s, 0, 0)) for s in (1, -1)])
    return [(g.both(), mat)]


def canard(x, f, z, span, chord, rise, mat='carbon', sweepback=0.3):
    """small blade on the corner of the nose"""
    def fn(u, v):
        return np.stack([x + span * u * (1 - 0.15 * v), f - chord * v - sweepback * chord * u, z + rise * v ** 1.5 + 0.018 * u ** 6], -1)
    g = sweep(fn, np.linspace(0, 1, 9), np.linspace(0, 1, 11), out=lambda P: np.tile([0, 0, 1.0], (len(P), 1)))
    return [(g.both(), mat)]


def skirt(x, f0, f1, z, w=0.05, lip=0.03, mat='rubber'):
    """blade along the sill with a small upturned end"""
    fs = np.linspace(f0, f1, 25)

    def fn(u, v):
        t = (u - f0) / (f1 - f0)
        off = np.interp(v, [0, 1, 2, 3], [-w, 0, 0, -w])
        k = 1 - 0.5 * np.clip((t - 0.9) / 0.1, 0, 1) ** 2
        return np.stack([x + np.where(off < 0, off, 0) + 0 * u + (k - 1) * w, u, z + np.interp(v, [0, 1, 2, 3], [0.007, 0.007, 0, 0]) + lip * np.clip((0.12 - t) / 0.12, 0, 1) ** 2], -1)
    g = sweep(fn, fs, A([0, 0.98, 1.0, 2.0, 2.02, 3]), out=lambda P: np.c_[np.full(len(P), 0.2), 0 * P[:, 0], P[:, 2] - z - 0.0035])
    return [(g.both(), mat)]


def diffuser(half, f0, f1, z0, z1, n=5, mat='carbon'):
    """ramp under the tail with upright strakes"""
    ramp = sweep(lambda u, v: np.stack([half * u, f0 + (f1 - f0) * v, z0 + (z1 - z0) * v ** 1.4], -1), np.linspace(-1, 1, 9), np.linspace(0, 1, 7), out=lambda P: np.tile([0, 0, -1.0], (len(P), 1)))
    out = [(ramp, mat)]
    for i in range(n):
        x = half * (2 * i / (n - 1) - 1)
        q = rounded([(f0, z0 + 0.004), (f0 - 0.02, z0 - 0.022), (f1 - 0.015, z0 + 0.012), (f1, z1)], 0.006)
        out.append((join([plate(q, 0.003, 0.0006).to((x, 0, 0), (0, 1, 0), (0, 0, 1), (s, 0, 0)) for s in (1, -1)]), mat))
    return out


def pins(spots, mat='metal'):
    from surf import lathe
    return [(join([lathe([(0.021, 0), (0.019, 0.003), (0.006, 0.0035), (0.006, 0.013), (0, 0.014)], 16).move(p) for p in spots]), mat)]


def stays(points, mat='metal'):
    return [(join([tube(A(p), 0.0035, 6) for p in points]).both(), mat)]
