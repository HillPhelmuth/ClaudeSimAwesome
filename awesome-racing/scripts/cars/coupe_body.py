# The Torvald GT Turbo, outside: an invented front-engine coupe of the late eighties with boxed arches.
# Space: x = left, f = forward, z = up, metres. Front axle f = 1.32, rear axle f = -1.22.
import math
import numpy as np
from surf import (A, Geo, both, box, cast, curve, cut, either, front, grad, inside, join, lathe, panel, plate, ramp, rmax, rounded, side, smooth, sweep, text, top, tube, unit)

HUB = {'F': (0.752, 1.32, 0.318), 'R': (0.742, -1.22, 0.318)}
TYRE, RIM = 0.318, 0.206
X, F, Z = (lambda P: np.abs(P[:, 0])), (lambda P: P[:, 1]), (lambda P: P[:, 2])


# ---- the lower body
def half(f):
    a, b = np.clip((f - 0.9) / 1.2, 0, 1), np.clip((-1.2 - f) / 1.05, 0, 1)
    return 0.825 - 0.055 * a ** 2 - 0.045 * b ** 2


def crease(f):
    return 0.712 + 0.006 * (0.6 - f)


def flank(f, z):
    d = z - crease(f)
    return half(f) - 0.13 * ramp(d) - 0.035 * ramp(-d) - 0.3 * ramp(0.29 - z, 0.02)


def upper(f, x):
    t = np.clip((f - 0.76) / 1.32, 0, 1.2)
    z = 0.925 - 0.195 * t ** 1.4 + 0.012 * smooth(0.76, -1.4, f) - 0.014 * smooth(-1.6, -2.24, f)
    dome = 0.02 * smooth(0.31, 0.27, x) * smooth(1.98, 1.72, f) * smooth(0.7, 0.8, f)
    return z - 0.03 * (x / 0.78) ** 2 + dome


def nose(x, z):
    return 2.085 - 0.085 * (x / 0.78) ** 2.2 - 0.16 * ramp(z - 0.5, 0.02)


def tail(x, z):
    return -2.205 + 0.07 * (x / 0.78) ** 2.2 + 0.14 * ramp(z - 0.6, 0.02)


def LOW(P):
    x, f, z = X(P), F(P), Z(P)
    d = rmax(rmax(x - flank(f, z), f - nose(x, z), 0.085), tail(x, z) - f, 0.065)
    return rmax(rmax(d, z - upper(f, x), 0.028), 0.165 - z, 0.03)


# ---- the glasshouse
def GLASS(P):
    x, f, z = X(P), F(P), Z(P)
    s = x - (0.772 - 0.40 * (z - 0.89) - 0.10 * (z - 0.89) ** 2 - 0.03 * np.clip((f - 0.1) / 0.6, 0, 1) ** 2 - 0.05 * np.clip((-0.6 - f) / 0.8, 0, 1.3) ** 2)
    t = z - (1.338 - 0.028 * np.clip((f + 0.22) / 0.36, 0, 2) ** 2 - 0.034 * np.clip((-0.3 - f) / 0.44, 0, 2) ** 2 - 0.03 * (x / 0.6) ** 2)
    w = (f + 0.10 * (x / 0.75) ** 2 - 0.79) * 0.52 + (z - 0.915) * 0.854
    b = (-1.46 + 0.09 * (x / 0.7) ** 2 - f) * 0.45 + (z - 0.945) * 0.893
    return rmax(rmax(rmax(s, w, 0.07), b, 0.06), t, 0.06)


# ---- ways of looking at a surface: each maps (u, v) to rays that leave the inside of the car
def section(xc, zc, z0):
    """u = f. v 0..1 up the side, 1..2 round the shoulder, 2..3 across the top to the middle"""
    def dom(q):
        f, v = q[:, 0], q[:, 1]
        xs, zs = xc(f), zc(f)
        a = np.clip(v - 1, 0, 1) * math.pi / 2
        z = np.where(v < 1, z0 + (zs - z0) * v, zs)
        x = np.where(v > 2, xs * (3 - v), np.where(v < 1, 0.35 * xs, xs))
        return np.stack([x, f, z], -1), np.stack([np.cos(a), 0 * a, np.sin(a)], -1)
    return dom


def around(xc, fc, s=1):
    """u: 0..1 round the corner from the side, 1..2 across the end to the middle. v = z"""
    def dom(q):
        u, z = q[:, 0], q[:, 1]
        a = np.clip(u, 0, 1) * math.pi / 2
        x = np.where(u > 1, xc * (2 - u), xc)
        return np.stack([x, np.full_like(x, fc), z], -1), np.stack([np.cos(a), s * np.sin(a), 0 * a], -1)
    return dom


def over(fc, zc, s=1, reach=0.0):
    """u = x. v: -1..0 along the top, 0..1 round the edge and down to the end"""
    def dom(q):
        x, v = q[:, 0], q[:, 1]
        a = np.clip(v, 0, 1) * math.pi / 2
        return np.stack([x, fc + s * reach * np.clip(1 + v, 0, 1), np.full_like(x, zc)], -1), np.stack([0 * a, s * np.sin(a), np.cos(a)], -1)
    return dom


def corner(xc, fc, zc, s=1, reach=0.0):
    """u: round the corner seen from above. v: 0..1 from level up over the edge, 1..2 back in along the top"""
    def dom(q):
        a, b = q[:, 0] * math.pi / 2, np.clip(q[:, 1], 0, 1) * math.pi / 2
        r = reach * np.clip(2 - q[:, 1], 0, 1)
        c, n = np.cos(a), s * np.sin(a)
        return np.stack([xc + r * c, fc + r * n, np.full_like(a, zc)], -1), np.stack([c * np.cos(b), n * np.cos(b), np.sin(b)], -1)
    return dom


def lines(*spans):
    """lines(a, (b, n), (c, m)...): from a to b in n steps, on to c in m steps"""
    out = [spans[0]]
    for b, n in spans[1:]:
        out += list(np.linspace(out[-1], b, n + 1)[1:])
    return A(out)


def low_section(f0, f1, step=0.05, z0=0.2):
    zc, xc = (lambda f: upper(f, 0.8) - 0.031), (lambda f: half(f) - 0.054)
    fs = np.linspace(f0, f1, max(2, int(abs(f1 - f0) / step)) + 1)
    mid = np.mean([(crease(f) - z0) / (zc(f) - z0) for f in (f0, f1)])
    vs = np.concatenate([lines(0, (mid - 0.04, 8), (mid + 0.04, 6), (1, 2)), lines(1, (2, 6))[1:], 2 + lines(0, (0.12, 2), (0.5, 4), (0.66, 6), (1, 2))[1:]])
    return section(xc, zc, z0), fs, vs


FC, XC = 1.915, 0.685
ZC = float(upper(A([FC]), A([0.8]))[0]) - 0.031
BC, XB = -2.03, 0.70
ZB = float(upper(A([BC]), A([0.8]))[0]) - 0.031


def front_patches(z0):
    zs, xs = lines(z0, (ZC, 6)), lines(0, (1, 8), (1.12, 2), (2, 10))
    return [(around(XC, FC), xs, zs), (over(FC, ZC, 1, 0.062), XC * (2 - lines(1, (1.12, 2), (2, 10))), lines(-1, (0, 2), (1, 7))), (corner(XC, FC, ZC, 1, 0.062), lines(0, (1, 8)), lines(0, (1, 7), (2, 2)))]


def back_patches(z0):
    zs, xs = lines(z0, (ZB, 8)), lines(0, (1, 8), (1.12, 2), (2, 10))
    return [(around(XB, BC, -1), xs, zs), (over(BC, ZB, -1, 0.05), XB * (2 - lines(1, (1.12, 2), (2, 10))), lines(-1, (0, 2), (1, 7))), (corner(XB, BC, ZB, -1, 0.05), lines(0, (1, 8)), lines(0, (1, 7), (2, 2)))]


def glass_section(f0, f1, step=0.045):
    z0 = 0.86

    def dom(q):
        f, v = q[:, 0], q[:, 1]
        a = np.clip(v - 0.4, 0, 1) * math.pi / 2
        # low rows leave level; higher ones fan round to the roof, which is met from the middle
        h = np.interp(f, [-1.5, -0.8, 0.1, 0.8], [0.90, 1.16, 1.18, 0.88])
        z = np.where(v < 0.4, z0 + (h - z0) * v / 0.4, h)
        x = np.where(v > 1.4, 0.40 * (2.4 - v), 0.40)
        return np.stack([x * np.where(v < 0.4, 0.5, 1), f, z], -1), np.stack([np.cos(a), 0 * a, np.sin(a)], -1)
    return dom, np.linspace(f0, f1, int(abs(f1 - f0) / step) + 1), lines(0, (0.4, 6), (1.4, 18), (2.4, 7))


# ---- outlines, seen from the side (f, z), from above (x, f) and from the front (x, z)
HOODX = lambda f: 0.655 + 0.045 * smooth(2.0, 0.8, f)
SCREEN = rounded([(-0.7, 0.70, 0.03), (0, 0.815, 1), (0.7, 0.70, 0.03), (0.545, 0.185, 0.05), (0, 0.205, 1), (-0.545, 0.185, 0.05)], 0.03)
BACK = rounded([(-0.62, -1.375, 0.04), (0, -1.475, 1), (0.62, -1.375, 0.04), (0.52, -0.815, 0.06), (0, -0.80, 1), (-0.52, -0.815, 0.06)], 0.04)
DOOR_TOP = [(0.665, 0.86), (0.60, 0.925), (0.045, 1.272, 0.05), (-0.44, 1.284, 0.03), (-0.515, 0.90), (-0.515, 0.86)]
DOOR_LOW = [(0.665, 0.885), (0.665, 0.24, 0.03), (-0.455, 0.24, 0.09), (-0.515, 0.42, 0.1), (-0.515, 0.885)]
DOOR = rounded([(0.665, 0.885), (0.60, 0.925), (0.045, 1.272, 0.05), (-0.44, 1.284, 0.03), (-0.515, 0.90), (-0.515, 0.42, 0.1), (-0.455, 0.24, 0.09), (0.665, 0.24, 0.03)], 0.004)
WIN = rounded([(0.485, 0.925, 0.02), (0.035, 1.232, 0.05), (-0.41, 1.245, 0.025), (-0.475, 0.925, 0.015)], 0.02)
QUART = rounded([(-0.565, 0.925, 0.02), (-0.505, 1.245, 0.03), (-0.715, 1.232, 0.05), (-1.02, 0.95, 0.03), (-1.0, 0.925, 0.015)], 0.02)
grow = lambda r, d: (lambda P: r(P) - d)


def flare_out(hub):
    f, z = hub
    return rounded([(f + 0.468, 0.17), (f + 0.456, 0.50, 0.05), (f + 0.345, 0.738, 0.05), (f - 0.345, 0.744, 0.05), (f - 0.456, 0.50, 0.05), (f - 0.468, 0.17)], 0.03)


def flare(k, face, mat='paint'):
    """boxed arch: a flat face standing off the body, its edges folded back to meet it"""
    _, f0, z0 = HUB[k]
    outer = flare_out((f0, z0))
    bottom = 0.185

    def ray(poly, an):
        d = np.stack([np.cos(an), np.sin(an)], -1)
        best = np.full(len(an), 0.0)
        for a, b in zip(poly - A([f0, z0]), np.roll(poly, -1, 0) - A([f0, z0])):
            e = b - a
            det = d[:, 0] * -e[1] + d[:, 1] * e[0]
            with np.errstate(divide='ignore', invalid='ignore'):
                t = (a[0] * -e[1] + a[1] * e[0]) / det
                s = (d[:, 0] * a[1] - d[:, 1] * a[0]) / det
            ok = (s >= -1e-9) & (s <= 1 + 1e-9) & (t > 0) & (np.abs(det) > 1e-12)
            best = np.where(ok & (t > best), t, best)
        return best[:, None] * d + A([f0, z0])

    ra, rb = 0.362, 0.357
    lim = lambda r: math.asin((bottom - z0) / r)
    oa = math.atan2(bottom - z0, 0.4675)
    ts = np.linspace(0, 1, 73)

    def inner(t, grow_=0.0):
        a0 = lim(ra)
        an = a0 + (math.pi - 2 * a0) * t
        c, s = np.cos(an), np.sin(an)
        r = (np.abs(c / (ra + grow_)) ** 2.35 + np.abs(s / (rb + grow_)) ** 2.35) ** (-1 / 2.35)
        r = np.where(s < 0, np.minimum(r, (bottom - z0) / np.minimum(s, -1e-6)), r)
        return np.stack([f0 + c * r, z0 + s * r], -1)

    # rows: v 0 where the fold leaves the body, 1 at the lip, 2 at the inside edge of the return
    vs = A([0, 0.1, 0.2, 0.3, 0.36, 0.41, 0.46, 0.51, 0.56, 0.62, 0.72, 0.82, 0.9, 0.95, 0.985, 1.0])

    def fn(t, v):
        o = ray(outer, oa + (math.pi - 2 * oa) * t)
        i = inner(t)
        q = o * (1 - v)[:, None] + i * v[:, None]
        dist = np.linalg.norm(q - o, axis=-1)
        base = flank(q[:, 0], q[:, 1])
        up = base - 0.004 + dist * 1.45
        lvl = face - 0.10 * ramp(q[:, 1] - 0.66, 0.02)
        x = up - ramp(up - lvl, 0.012)
        lip = np.clip((v - 0.93) / 0.07, 0, 1)
        return np.stack([x - 0.007 * lip ** 2.2, q[:, 0], q[:, 1]], -1)

    def back(t, v):
        i = inner(t)
        x = fn(t, np.ones_like(t))[:, 0]
        return np.stack([x - 0.045 * v, i[:, 0], i[:, 1]], -1)

    skin = sweep(fn, ts, vs, out=lambda P: np.tile([1.0, 0, 0], (len(P), 1)))
    lip = sweep(back, ts, [0, 0.15, 1], out=lambda P: np.stack([0 * P[:, 0], f0 - P[:, 1], z0 - P[:, 2]], -1))
    # close the bottom ends
    ends = []
    for t in (0.0, 1.0):
        v = np.linspace(0, 1, 12)
        p = fn(np.full(12, t), v)
        q = p.copy()
        q[:, 0] = 0.76
        ends.append(Geo(np.concatenate([p, q]), np.tile([0, 0, -1.0], (24, 1)), [(i, i + 1, i + 13) for i in range(11)] + [(i, i + 13, i + 12) for i in range(11)]))
    return [(join([skin] + ends), mat), (lip, 'plastic')]


def sym(items):
    return [(g.both(), m) for g, m in items]


def mirrored(items):
    return [(g.mirror(), m) for g, m in items]


def frame_strip(D, loop, w=0.012, h=0.004, mat='rubber'):
    """rubber seal lying on a surface along a 3D loop"""
    n = unit(grad(D, loop))
    return _seal(loop, n, w, h)


def _seal(p, n, w, h):
    t = unit(np.roll(p, -1, 0) - np.roll(p, 1, 0))
    s = np.cross(t, n)
    prof = [(-0.5, -0.6, (-1, 0.2)), (-0.42, 0.7, (-0.7, 0.7)), (0, 1, (0, 1)), (0.42, 0.7, (0.7, 0.7)), (0.5, -0.6, (1, 0.2))]
    m, P, N = len(p), [], []
    for a, b, (ns, nn) in prof:
        P.append(p + s * (a * w) + n * (b * h))
        N.append(unit(s * ns + n * nn))
    k = len(prof)
    P, N = np.stack(P, 1).reshape(-1, 3), np.stack(N, 1).reshape(-1, 3)
    F_ = []
    for i in range(m):
        for j in range(k - 1):
            a, b = i * k + j, ((i + 1) % m) * k + j
            F_ += [(a, b, b + 1), (a, b + 1, a + 1)]
    return Geo(P, N, F_)


def on_side(D, poly, x0=0.3):
    P = cast(D, np.c_[np.full(len(poly), x0), poly], np.tile([1.0, 0, 0], (len(poly), 1)))
    return P


def on_top(D, poly, z0=0.86):
    return cast(D, np.c_[poly, np.full(len(poly), z0)], np.tile([0, 0, 1.0], (len(poly), 1)))


def even(poly, step=0.03):
    """points spaced evenly round a loop"""
    q = np.concatenate([poly, poly[:1]])
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=-1))]
    s = np.linspace(0, d[-1], max(8, int(d[-1] / step)), endpoint=False)
    return np.stack([np.interp(s, d, q[:, 0]), np.interp(s, d, q[:, 1])], -1)


def bumper_f(P):
    """front bumper and air dam as one body"""
    x, f, z = X(P), F(P), Z(P)
    s = x - (half(f) + 0.013 - 0.3 * ramp(0.27 - z, 0.02))
    e = f - (2.145 - 0.095 * (x / 0.8) ** 2.2 - 0.30 * ramp(0.33 - z, 0.02) - 0.05 * ramp(z - 0.40, 0.01))
    return rmax(rmax(rmax(s, e, 0.09), z - 0.538, 0.02), 0.185 - z, 0.012)


def bumper_r(P):
    x, f, z = X(P), F(P), Z(P)
    s = x - (half(f) + 0.013 - 0.25 * ramp(0.30 - z, 0.02))
    e = (-2.275 + 0.08 * (x / 0.8) ** 2.2 + 0.35 * ramp(0.34 - z, 0.02)) - f
    return rmax(rmax(rmax(s, e, 0.08), z - 0.575, 0.02), 0.225 - z, 0.012)


def lamp_unit(c, r, d=0.05):
    """round headlamp facing forward: bowl, bulb shield, bright ring. Local z is forward"""
    k = 40
    bowl = lathe([(r * 0.97, 0.0), (r * 0.9, -d * 0.35), (r * 0.7, -d * 0.72), (r * 0.42, -d * 0.95), (r * 0.16, -d)], k)
    ring = lathe([(r * 0.95, -0.004), (r * 0.97, 0.004), (r * 1.03, 0.007), (r * 1.1, 0.003), (r * 1.13, -0.012)], k)
    cap = lathe([(r * 0.30, -d * 0.5), (r * 0.30, -d * 0.38), (r * 0.25, -d * 0.28), (0, -d * 0.24)], 24)
    bulb = lathe([(r * 0.62, -d * 0.76), (r * 0.44, -d * 0.93), (r * 0.17, -d * 0.985)], k)
    ax = (A(c, float), (-1, 0, 0), (0, 0, 1), (0, 1, 0))
    return [(bowl.to(*ax), 'chrome'), (ring.to(*ax), 'plastic'), (cap.to(*ax), 'chrome'), (bulb.move((0, 0, 0.0015)).to(*ax), 'headlight')], lathe([(r * 0.99, -0.001), (r * 0.8, 0.008), (r * 0.45, 0.014), (0, 0.0165)], k).to(*ax)


def build():
    """every outside part: {group: [(Geo, material)]}"""
    G = {k: [] for k in ('body', 'body_glass', 'hood', 'rear', 'rear_glass', 'doorL', 'doorL_glass', 'kitstock')}
    body = G['body']
    door, win, quart = side(DOOR), side(WIN), side(QUART)
    outF, outR = (side(flare_out(HUB[k][1:])) for k in 'FR')
    arches = either(grow(outF, -0.02), grow(outR, -0.02))
    above = lambda z: (lambda P: z - P[:, 2])
    below = lambda z: (lambda P: P[:, 2] - z)
    ahead = lambda f: (lambda P: f - P[:, 1])
    behind = lambda f: (lambda P: P[:, 1] - f)
    hood = lambda P: np.max([X(P) - HOODX(F(P)), 0.80 - F(P) + 0.10 * (X(P) / 0.75) ** 2 - 0.045, 0.683 - 0.03 * (X(P) / 0.78) ** 2 - Z(P)], 0)
    trunk = lambda P: np.max([X(P) - 0.655, F(P) + 1.475 - 0.10 * (X(P) / 0.7) ** 2, 0.838 - Z(P)], 0)
    outer = lambda P: 0.715 - X(P)

    # front wing: side skin, shoulder and a strip of the top
    wing = cut(both(ahead(0.665), behind(1.83), above(0.21), lambda P: np.where(Z(P) > 0.86, 0.66 - X(P), -1)), arches, hood)
    body.append((panel(LOW, [low_section(0.6, 1.86)], wing).both(), 'paint'))
    # rear quarter, running into the tail
    tailskin = lambda P: np.maximum(0.55 - Z(P), 0.0 * Z(P) - 1)
    lampband = front(rounded([(-0.5, 0.648), (0.785, 0.648, 0.012), (0.785, 0.806, 0.012), (-0.5, 0.806)], 0.004))
    band = lambda P: np.maximum(lampband(P), F(P) + 1.985)
    flap = side(rounded([(-1.66, 0.755), (-1.80, 0.755), (-1.80, 0.835), (-1.66, 0.835)], 0.014))
    quarter = cut(both(behind(-0.38), above(0.21), either(outer, behind(-1.37))), arches, trunk, band, door)
    qs = [low_section(BC, -0.36)]
    body.append((panel(LOW, qs, quarter), 'paint'))
    body.append((panel(LOW, qs, cut(quarter, flap)).mirror(), 'paint'))
    body.append((panel(LOW, [low_section(-1.84, -1.62, 0.03)], flap).mirror(), 'paint'))
    body.append((panel(LOW, back_patches(0.5), cut(both(tailskin, behind(BC + 1e-4)), trunk, band)).both(), 'paint'))
    # nose around the grille
    grille = front(rounded([(-0.5, 0.552), (0.628, 0.552, 0.012), (0.628, 0.76, 0.0), (-0.5, 0.76)], 0.004))
    blink = lambda P: np.max([inside(np.stack([X(P) * 0 + F(P), Z(P)], -1), rounded([(1.885, 0.560), (2.2, 0.560), (2.2, 0.664), (1.885, 0.664)], 0.01)), 0.652 - X(P)], 0)
    nosecut = cut(both(ahead(1.83), above(0.49)), hood, grille, blink)
    body.append((panel(LOW, front_patches(0.48) + [low_section(1.80, FC, 0.03, 0.48)], nosecut).both(), 'paint'))
    body.append((panel(LOW, front_patches(0.5) + [low_section(1.86, FC, 0.02, 0.5)], blink, gap=0.003, lift=-0.003).both(), 'signal'))
    body += sym(flare('F', 0.884)) + sym(flare('R', 0.888))

    # bonnet with two louvred vents
    vent = top(rounded([(0.36, 1.02), (0.56, 1.02), (0.545, 1.36), (0.36, 1.36)], 0.018))
    hd = panel(LOW, [low_section(0.68, FC, 0.05, 0.5), (over(FC, ZC, 1, 0.062), XC * (2 - lines(1, (1.12, 2), (2, 10))), lines(-1, (0, 2), (1, 7)))], cut(hood, vent)).both()
    G['hood'].append((hd, 'paint'))
    for i in range(7):
        f0 = 1.04 + i * 0.048
        def slat(u, v, f0=f0):
            x = 0.363 + 0.192 * u
            f = f0 + v * 0.052
            return np.stack([x, f, upper(f, x) - 0.018 + 0.021 * v ** 1.5], -1)
        G['hood'].append((sweep(slat, np.linspace(0, 1, 7), np.linspace(0, 1, 5), out=lambda P: np.tile([0, 0, 1.0], (len(P), 1))).both(), 'plastic'))
    G['hood'].append((panel(lambda P: LOW(P) + 0.03, [low_section(0.72, 1.86, 0.08, 0.5)], both(lambda P: X(P) - 0.6, ahead(0.84), behind(1.84), above(0.62)), depth=0).both(), 'mech'))

    # boot lid with its rubber lip, and the tail
    G['rear'].append((panel(LOW, [low_section(BC, -1.36, 0.05, 0.5)] + back_patches(0.6), trunk).both(), 'paint'))
    def lip(u, v):
        x = 0.625 * u
        a = v * math.pi
        f0 = -2.10 + 0.055 * np.abs(u) ** 2.4
        r = 0.036 * (1 - 0.5 * np.abs(u) ** 6)
        return np.stack([x, f0 - 0.022 + np.cos(a) * 0.055, upper(f0 + np.cos(a) * 0.05, np.abs(x)) - 0.006 + np.sin(a) ** 0.8 * r + 0.018 * (1 - np.cos(a)) * 0.5], -1)
    G['kitstock'].append((sweep(lip, np.linspace(-1, 1, 41), np.linspace(0.001, 0.999, 13), out=lambda P: np.tile([0, 0, 1.0], (len(P), 1))), 'plastic'))

    # lamp band: ribbed lenses either side of a dark panel that carries the name
    def ribs(P):
        return LOW(P) + 0.006 + 0.0035 * np.abs(((P[:, 2] - 0.648) / 0.0132) % 1 * 2 - 1)
    zr = np.arange(0.642, 0.8135, 0.0066)
    bandp = [(around(XB, BC, -1), lines(0, (1, 8), (2, 10)), zr)]
    X01 = lambda a, b: (lambda P: np.maximum(a - X(P), X(P) - b))
    inner_ = grow(band, -0.004)
    for a, b, m in ((0.60, 0.9, 'signal'), (0.375, 0.60, 'brakelight'), (0.315, 0.375, 'reverse')):
        body.append((panel(ribs, bandp, both(inner_, X01(a, b)), gap=0.0012, edge=0.001, depth=0.012).both(), m))
    mid = panel(lambda P: LOW(P) + 0.007, bandp, both(inner_, lambda P: X(P) - 0.315), gap=0.001, edge=0.001)
    body.append((mid.both(), 'plastic'))
    fb = float(tail(A([0.0]), A([0.727]))[0])
    body.append((text('TORVALD', 0.074, 0.004, 1.35).to((0, fb + 0.009, 0.727), (-1, 0, 0), (0, 0.14, 0.99), (0, -0.99, 0.14)), 'chrome'))

    # bumpers, each a painted shell over a black rubbing strip
    zc = lines(0.18, (0.24, 6), (0.36, 6), (0.52, 6))
    fb_ = [(around(0.70, 1.975), lines(0, (1, 9), (1.1, 1), (2, 10)), zc), (section(lambda f: half(f) - 0.012, lambda f: 0 * f + 0.517, 0.18), np.linspace(1.70, 1.975, 8), np.concatenate([lines(0, (1, 14)), lines(1, (2, 6))[1:], [2.12, 2.6, 3]])), (over(1.975, 0.517, 1, 0.068), np.linspace(0, 0.70, 12), lines(-1, (0, 2), (1, 6))), (corner(0.70, 1.975, 0.517, 1, 0.068), lines(0, (1, 9)), lines(0, (1, 6), (2, 2)))]
    mouth = front(rounded([(-0.5, 0.245), (0.40, 0.245, 0.02), (0.40, 0.385, 0.02), (-0.5, 0.385)], 0.004))
    duct = front(rounded([(0.47, 0.245), (0.665, 0.245), (0.665, 0.385), (0.47, 0.385)], 0.02))
    ahead2 = lambda P: 1.9 - F(P)
    body.append((panel(bumper_f, fb_, cut(both(ahead(1.80), lambda P: 0.19 - Z(P)), both(mouth, ahead2), both(duct, ahead2)), depth=0.03).both(), 'paint'))
    strip = lambda D: (lambda P: D(P) - 0.012 * np.clip((0.022 - np.abs(Z(P) - 0.455)) / 0.006, 0, 1) ** 0.5)
    zs_ = lines(0.430, (0.44, 4), (0.47, 3), (0.48, 4))
    body.append((panel(strip(bumper_f), [(around(0.70, 1.975), lines(0, (1, 10), (2, 12)), zs_), (section(lambda f: 0 * f + 0.70, lambda f: 0 * f + 0.48, 0.43), np.linspace(1.70, 1.975, 8), lines(0, (0.2, 4), (0.8, 3), (1, 4)))], both(ahead(1.80), lambda P: np.abs(Z(P) - 0.455) - 0.026), depth=0).both(), 'plastic'))
    # behind the openings: mesh, intercooler, fog lamps, tow eye
    body.append((box((0, 1.985, 0.315), (0.42, 0.004, 0.085), 0.002), 'plastic'))
    core = [box((0, 1.998, 0.252 + i * 0.0115), (0.395, 0.007, 0.0022), 0.001) for i in range(12)]
    body.append((join(core), 'metal'))
    for i in range(3):
        body.append((box((0, 2.055 - 0.06 * abs(0.28 - 0.245 - i * 0.035) , 0.280 + i * 0.035), (0.40, 0.006, 0.0035), 0.002), 'plastic'))
    un, lens = lamp_unit((0.565, 2.015, 0.315), 0.052, 0.045)
    body += sym(un)
    G['body_glass'].append((lens.both(), 'glass'))
    body.append((box((0.57, 1.955, 0.315), (0.115, 0.004, 0.08), 0.002).both(), 'plastic'))
    eye = tube(A([[0.0, 0.026 * math.cos(a), 0.034 * math.sin(a)] for a in np.linspace(0, 2 * math.pi, 28, endpoint=False)]), 0.0065, 8, closed=True, up=(1, 0, 0))
    body.append((eye.move((-0.29, 2.10, 0.238)), 'caliper'))
    # chin spoiler
    def chin(u, v):
        x = 0.80 * u
        prof = A([(0, 0.0), (0.030, 0.0), (0.034, -0.004), (0.030, -0.009), (-0.08, -0.012)])
        k = v * 4
        off, dz = np.interp(k, range(5), prof[:, 0]), np.interp(k, range(5), prof[:, 1])
        f0 = 2.095 - 0.095 * np.abs(x / 0.8) ** 2.2 - 0.17 * smooth(0.86, 1.0, np.abs(u))
        return np.stack([x * (1 + 0.0 * v), f0 + off, 0.192 + dz], -1)
    G['kitstock'].append((sweep(chin, np.linspace(-1, 1, 49), A([0, 0.24, 0.26, 0.49, 0.51, 0.74, 0.76, 1]), out=lambda P: np.stack([0 * P[:, 0], P[:, 1] - 2.08 + 0.095 * np.abs(P[:, 0] / 0.8) ** 2.2, (P[:, 2] - 0.186) * 6], -1)), 'plastic'))

    rb = [(around(0.715, -2.12, -1), lines(0, (1, 9), (1.1, 1), (2, 10)), lines(0.22, (0.27, 4), (0.36, 6), (0.555, 7))), (section(lambda f: half(f) - 0.012, lambda f: 0 * f + 0.554, 0.22), np.linspace(-2.12, -1.64, 11), np.concatenate([lines(0, (1, 14)), lines(1, (2, 6))[1:], [2.12, 2.6, 3]])), (over(-2.12, 0.554, -1, 0.062), np.linspace(0, 0.715, 12), lines(-1, (0, 2), (1, 6))), (corner(0.715, -2.12, 0.554, -1, 0.062), lines(0, (1, 9)), lines(0, (1, 6), (2, 2)))]
    platebox = front(rounded([(-0.5, 0.355), (0.275, 0.355), (0.275, 0.51), (-0.5, 0.51)], 0.012))
    recess = both(platebox, behind(-2.1))
    pipehole = lambda P: np.maximum(np.maximum(np.abs(P[:, 0] - 0.45) - 0.085, Z(P) - 0.30), F(P) + 1.9)
    rbs = both(behind(-1.70), above(0.23))
    for g in (panel(bumper_r, rb, cut(rbs, recess, pipehole), depth=0.03), panel(bumper_r, rb, cut(rbs, recess), depth=0.03).mirror()):
        body.append((g, 'paint'))
    body.append((panel(strip(bumper_r), [(around(0.715, -2.12, -1), lines(0, (1, 10), (2, 12)), zs_), (section(lambda f: 0 * f + 0.715, lambda f: 0 * f + 0.48, 0.43), np.linspace(-2.12, -1.64, 11), lines(0, (0.2, 4), (0.8, 3), (1, 4)))], cut(both(behind(-1.70), lambda P: np.abs(Z(P) - 0.455) - 0.026), recess), depth=0).both(), 'plastic'))
    body.append((box((0, -2.236, 0.4325), (0.285, 0.004, 0.09), 0.002), 'plastic'))
    body.append((box((0, -2.243, 0.4325), (0.258, 0.002, 0.057), 0.001), 'plate'))
    body.append((text('TGT 287', 0.098, 0.0015, 1.1).to((0, -2.2455, 0.4325), (-1, 0, 0), (0, 0, 1), (0, -1, 0)), 'plastic'))
    body.append((join([box((x, -2.262, 0.528), (0.03, 0.012, 0.007), 0.003) for x in (-0.12, 0.12)]), 'plastic'))
    body.append((panel(bumper_r, rb, both(front(rounded([(0.55, 0.36), (0.68, 0.36), (0.68, 0.395), (0.55, 0.395)], 0.006)), behind(-2.0)), gap=0, lift=0.002, depth=0.003).both(), 'brakelight'))
    # twin tailpipes on the left
    for x in (0.405, 0.495):
        pipe = lathe([(0.030, -0.25), (0.036, -0.12), (0.036, 0.0), (0.0335, 0.004), (0.031, 0.0), (0.030, -0.16)], 28)
        body.append((pipe.to((x, -2.335, 0.258), (1, 0, 0), (0, 0, 1), (0, -1, 0)), 'chrome'))
        body.append((lathe([(0.0, 0.0), (0.0305, 0.0)], 20).to((x, -2.19, 0.258), (1, 0, 0), (0, 0, 1), (0, -1, 0)), 'plastic'))

    # headlamps and grille
    fz = lambda x, z: float(nose(A([abs(x)]), A([z]))[0])
    body.append((sweep(lambda u, v: np.stack([0.645 * u, nose(np.abs(0.645 * u), 0 * u + 0.62) - 0.075 + 0 * v, 0.535 + 0.17 * v], -1), np.linspace(-1, 1, 21), [0, 1], out=lambda P: np.tile([0, 1.0, 0], (len(P), 1))), 'plastic'))
    body.append((sweep(lambda u, v: np.stack([0.645 * u, nose(np.abs(0.645 * u), 0 * u + 0.55) - 0.085 * v, 0.553 + 0 * v], -1), np.linspace(-1, 1, 21), [0, 1], out=lambda P: np.tile([0, 0, 1.0], (len(P), 1))), 'plastic'))
    for x, r in ((0.545, 0.0585), (0.405, 0.0585)):
        un, lens = lamp_unit((x, fz(x, 0.618) - 0.018, 0.6145), r)
        body += sym(un)
        G['body_glass'].append((lens.both(), 'glass'))
    for i in range(8):
        z = 0.566 + i * 0.0145
        body.append((sweep(lambda u, v, z=z: np.stack([0.325 * u, nose(np.abs(0.325 * u), 0 * u + z) - 0.012 - 0.022 * v, z + 0.0035 * (1 - v)], -1), np.linspace(-1, 1, 15), [0, 1], out=lambda P: np.tile([0, 0.3, 1.0], (len(P), 1))), 'plastic'))
        body.append((sweep(lambda u, v, z=z: np.stack([0.325 * u, nose(np.abs(0.325 * u), 0 * u + z) - 0.012, z - 0.003 + 0.0065 * v], -1), np.linspace(-1, 1, 15), [0, 1], out=lambda P: np.tile([0, 1.0, 0], (len(P), 1))), 'plastic'))
    body.append((join([box((x, fz(x, 0.61) - 0.03, 0.617), (0.004, 0.02, 0.06), 0.002) for x in (-0.33, 0.33)]), 'plastic'))
    # a thin red line round the grille and the maker's badge
    gl = even(rounded([(-0.322, 0.561), (0.322, 0.561), (0.322, 0.673), (-0.322, 0.673)], 0.006), 0.02)
    gl3 = np.stack([gl[:, 0], nose(np.abs(gl[:, 0]), gl[:, 1]) - 0.008, gl[:, 1]], -1)
    body.append((tube(gl3, 0.0024, 6, closed=True, up=(0.3, 1, 0.2)), 'caliper'))
    body.append((text('GT', 0.055, 0.004, 1.05).to((-0.235, fz(0.235, 0.617) - 0.006, 0.617), (1, 0, 0), (0, -0.16, 1), (0, 1, 0.16)), 'chrome'))
    body.append((text('TURBO', 0.024, 0.003, 1.15).to((-0.235, fz(0.235, 0.587) - 0.006, 0.582), (1, 0, 0), (0, -0.16, 1), (0, 1, 0.16)), 'caliper'))

    # sills: a black skirt between the arches
    def sill(P):
        return rmax(rmax(X(P) - (0.852 - 0.25 * ramp(0.21 - Z(P), 0.01)), Z(P) - 0.272, 0.012), 0.165 - Z(P), 0.015)
    body.append((panel(sill, [(section(lambda f: 0 * f + 0.8, lambda f: 0 * f + 0.25, 0.17), np.linspace(-0.76, 0.86, 28), np.concatenate([lines(0, (1, 8)), lines(1, (2, 6))[1:], [2.05, 2.12]]))], lambda P: np.maximum(np.abs(F(P) - 0.05) - 0.80, 0.70 - X(P)), gap=0).both(), 'plastic'))
    # rubbing strip along the doors, then the badge behind the front wheel
    def mould(P):
        return LOW(P) - 0.011 * np.clip((0.021 - np.abs(Z(P) - 0.475)) / 0.007, 0, 1) ** 0.5
    ms = [(section(lambda f: 0 * f + 0.6, lambda f: 0 * f + 0.51, 0.44), np.linspace(-0.76, 0.87, 24), lines(0.1, (0.3, 4), (0.7, 3), (0.9, 4)))]
    band_ = lambda P: np.abs(Z(P) - 0.475) - 0.0225
    body.append((panel(mould, ms, cut(both(band_, lambda P: np.abs(F(P) - 0.05) - 0.79), side(DOOR)), gap=0.0, depth=0).both(), 'plastic'))
    dstrip = panel(mould, ms, both(band_, side(DOOR)), gap=0.003, depth=0.006)
    G['doorL'].append((dstrip, 'plastic'))

    # the glasshouse: painted roof and pillars
    gs = [glass_section(-1.47, 0.80)]
    wsr, bkr = lambda P: inside(P[:, :2], SCREEN), lambda P: np.maximum(inside(P[:, :2], BACK), F(P) + 0.7)
    side_only = lambda r: (lambda P: np.maximum(r(P), 0.5 - X(P)))
    G['body'].append((panel(GLASS, gs, cut(above(0.885), grow(wsr, 0.012), grow(bkr, 0.012), side_only(door), side_only(grow(quart, 0.012))), gap=0.001, depth=0.028).both(), 'paint'))
    G['body_glass'].append((panel(GLASS, gs, wsr, gap=0, lift=-0.004, depth=0).both(), 'glass'))
    G['body_glass'].append((panel(GLASS, gs, bkr, gap=0, lift=-0.004, depth=0).both(), 'glass'))
    G['body_glass'].append((panel(GLASS, gs, side_only(quart), gap=0, lift=-0.004, depth=0).both(), 'glass'))
    # rubber round every pane
    ring = lambda p: _seal(p, unit(grad(GLASS, p)), 0.032, 0.0035)
    body.append((ring(on_top(GLASS, even(SCREEN))), 'rubber'))
    body.append((ring(on_top(GLASS, even(BACK))), 'rubber'))
    body.append((ring(on_side(GLASS, even(QUART))).both(), 'rubber'))
    # heater lines in the back window
    for i in range(11):
        f = -0.88 - i * 0.045
        x = np.linspace(-0.50, 0.50, 19) * (1 + 0.012 * i)
        p = cast(lambda P: GLASS(P) + 0.0062, np.c_[x, np.full(19, f), np.full(19, 0.88)], np.tile([0, 0, 1.0], (19, 1)))
        body.append((tube(p, 0.0011, 3), 'caliper'))
    # rain gutter above the doors
    gut = A([(0.60, 0.94), (0.40, 1.071), (0.20, 1.20), (0.10, 1.262), (0.03, 1.289), (-0.10, 1.2955), (-0.30, 1.297), (-0.50, 1.294), (-0.66, 1.278), (-0.80, 1.20), (-0.98, 1.06), (-1.11, 0.955)])
    p = on_side(GLASS, curve(np.c_[gut, 0 * gut[:, 0]], 60)[:, :2])
    body.append((tube(p + unit(grad(GLASS, p)) * 0.003, 0.0055, 6).both(), 'plastic'))
    # cowl grille under the wipers, and the strip where roof meets body at the back
    cow = panel(lambda P: LOW(P) + 0.010, [low_section(0.60, 0.92, 0.02, 0.6)], lambda P: np.max([F(P) - 0.838 + 0.10 * (X(P) / 0.75) ** 2, 0.62 - F(P), X(P) - 0.70, 0.86 - Z(P)], 0), gap=0, depth=0)
    body.append((cow.both(), 'plastic'))
    shelf = panel(LOW, [low_section(-1.5, 0.70, 0.05, 0.6)], cut(both(above(0.86), lambda P: 0.60 - X(P), lambda P: X(P) - 0.722, behind(0.665), ahead(-1.42)), side(DOOR)), gap=0, depth=0)
    body.append((shelf.both(), 'plastic'))
    body.append((panel(lambda P: LOW(P) + 0.004, [low_section(-1.52, -1.25, 0.03, 0.6)], both(lambda P: X(P) - 0.72, behind(-1.25), ahead(-1.50), above(0.86)), gap=0, depth=0).both(), 'plastic'))

    # doors: skin, window frame, glass, handle, mirror
    D_ = G['doorL']
    doorlow = both(side(rounded([(0.665, 1.0), (0.665, 0.24, 0.03), (-0.455, 0.24, 0.09), (-0.515, 0.42, 0.1), (-0.515, 1.0)], 0.004)), lambda P: np.where(Z(P) > 0.86, 0.742 - X(P), -1))
    handle = side(rounded([(-0.255, 0.742), (-0.445, 0.742), (-0.445, 0.782), (-0.255, 0.782)], 0.008))
    D_.append((panel(LOW, [low_section(-0.56, 0.70)], cut(doorlow, handle)), 'paint'))
    D_.append((panel(lambda P: LOW(P) + 0.022, [low_section(-0.47, -0.23, 0.03)], grow(handle, 0.01), gap=0, depth=0), 'plastic'))
    p = on_side(LOW, np.c_[np.linspace(-0.262, -0.438, 15), np.full(15, 0.766)])
    D_.append((tube(p + A([0.0, 0, 0]) + np.c_[0.004 + 0.008 * np.sin(np.linspace(0, math.pi, 15)) ** 0.5, 0 * p[:, 0], 0 * p[:, 0]], 0.0105, 8, flat=0.8), 'plastic'))
    D_.append((panel(GLASS, gs, cut(both(side_only(door), above(0.893)), grow(win, 0.010)), gap=0.002, depth=0.026), 'plastic'))
    D_.append((_seal(on_side(GLASS, even(WIN)), unit(grad(GLASS, on_side(GLASS, even(WIN)))), 0.030, 0.0025), 'rubber'))
    G['doorL_glass'].append((panel(GLASS, gs, side_only(win), gap=0, lift=-0.005, depth=0), 'glass'))
    # belt moulding
    bm = np.linspace(0.64, -0.505, 40)
    q = np.stack([np.full(40, 0.0), bm, np.full(40, 0.906)], -1)
    q[:, 0] = cast(GLASS, np.c_[np.full(40, 0.3), bm, np.full(40, 0.906)], np.tile([1.0, 0, 0], (40, 1)))[:, 0] + 0.004
    D_.append((tube(q, 0.011, 6, flat=1.0), 'rubber'))
    bm = np.linspace(-0.53, -1.03, 20)
    q = cast(GLASS, np.c_[np.full(20, 0.3), bm, np.full(20, 0.908)], np.tile([1.0, 0, 0], (20, 1))) + A([0.003, 0, 0])
    body.append((tube(q, 0.010, 6).both(), 'rubber'))
    # box mirror on a short foot
    mc = A([0.905, 0.505, 0.972])
    shell = lambda P: rmax(np.max([np.abs(P[:, 0] - mc[0]) - 0.092, np.abs(P[:, 2] - mc[2]) - 0.056 + 0.12 * np.clip(P[:, 1] - 0.50, 0, 1) ** 1.0], 0), (P[:, 1] - 0.565) + 1.6 * np.clip(np.hypot(np.abs(P[:, 0] - mc[0]) / 0.092, (P[:, 2] - mc[2]) / 0.056) - 0.5, 0, 1) ** 2 * 0.045, 0.014)
    from surf import nets, sd_box
    cup = lambda P: np.maximum(rmax(shell(P), 0.462 - P[:, 1], 0.004), -np.maximum(np.maximum(np.abs(P[:, 0] - mc[0]) - 0.083, np.abs(P[:, 2] - mc[2]) - 0.047), P[:, 1] - 0.476))
    D_.append((nets(cup, (0.79, 0.44, 0.89), (1.02, 0.60, 1.06), 0.006, 0.35), 'paint'))
    g = box((mc[0], 0.4695, mc[2]), (0.0825, 0.0015, 0.0465), 0.0008)
    D_.append((g.turn((0, 0, 1), -0.02, mc), 'mirror'))
    D_.append((nets(lambda P: rmax(sd_box(P, (0.80, 0.53, 0.925), (0.075, 0.030, 0.014), 0.010), 0.0 * P[:, 0] - 1, 0.001), (0.70, 0.48, 0.89), (0.90, 0.58, 0.96), 0.007, 0.5), 'plastic'))
    # sail panel in front of the window
    D_.append((panel(GLASS, gs, both(side(rounded([(0.60, 0.905), (0.40, 1.03), (0.40, 0.905)], 0.01)), lambda P: 0.5 - X(P)), gap=0, lift=0.004, depth=0.004), 'plastic'))
    for k in ('doorL', 'doorL_glass'):
        G[k.replace('L', 'R')] = mirrored(G[k])

    # side repeaters, fuel flap, badges, roof aerial
    p0 = on_side(LOW, A([[0.745, 0.60]]))[0]
    body.append((box(p0 + A([0.002, 0, 0]), (0.006, 0.028, 0.011), 0.004).both(), 'signal'))
    b0, b1 = on_side(LOW, A([[0.735, 0.665]]))[0], text('TURBO', 0.036, 0.003, 1.15)
    body.append((b1.to(b0 - A([0.001, 0, 0]), (0, -1, 0), (0, 0, 1), (1, 0, 0)), 'chrome'))
    body.append((b1.to(b0 * A([-1, 1, 1]) + A([0.001, 0, 0]), (0, 1, 0), (0, 0, 1), (-1, 0, 0)), 'chrome'))
    roof = cast(GLASS, A([[0.0, -0.62, 1.1]]), A([[0, 0, 1.0]]))[0]
    body.append((tube(A([roof - A([0, 0, 0.004]), roof + A([0, -0.012, 0.012]), roof + A([0, -0.17, 0.215])]), A([0.009, 0.006, 0.0014]), 7), 'plastic'))
    return G


# ---- inner structure: arch liners, floor, engine bay walls, so nothing is see-through
def under():
    out = []
    for k in 'FR':
        x0, f0, z0 = HUB[k]
        def liner(t, v, f0=f0, z0=z0):
            an = -0.33 + (math.pi + 0.66) * t
            r, x = np.interp(v, [0, 1, 2], [0.366, 0.425, 0.425]), np.interp(v, [0, 1, 2], [0.836, 0.79, 0.525])
            return np.stack([x, f0 + np.cos(an) * r, z0 + np.sin(an) * r], -1)
        out.append((sweep(liner, np.linspace(0, 1, 25), [0, 0.98, 1.02, 2], out=lambda P, f0=f0, z0=z0: np.stack([0 * P[:, 0], f0 - P[:, 1], z0 - P[:, 2]], -1)).both(), 'mat'))
        def wall(t, v, f0=f0, z0=z0):
            an = -0.33 + (math.pi + 0.66) * t
            return np.stack([np.full_like(t, 0.525), f0 + np.cos(an) * 0.425 * v, z0 + np.sin(an) * 0.425 * v], -1)
        out.append((sweep(wall, np.linspace(0, 1, 25), [0.0, 0.5, 1.0], out=lambda P: np.tile([1.0, 0, 0], (len(P), 1))).both(), 'mat'))
    # floor with a tunnel
    fl = lambda u, v: np.stack([0.80 * u, v, 0.172 + 0.0 * u], -1)
    out.append((sweep(fl, np.linspace(-1, 1, 9), np.linspace(-0.76, 0.86, 9), out=lambda P: np.tile([0, 0, -1.0], (len(P), 1))), 'plastic'))
    for a, b, w in ((0.86, 2.02, 0.52), (-2.2, -0.76, 0.52)):
        out.append((sweep(lambda u, v, w=w: np.stack([w * u, v, 0.19 + 0 * u], -1), np.linspace(-1, 1, 5), np.linspace(a, b, 7), out=lambda P: np.tile([0, 0, -1.0], (len(P), 1))), 'plastic'))
    for a, b in ((1.76, 2.02), (-2.2, -1.64)):
        out.append((sweep(lambda u, v: np.stack([0.5 + 0.28 * u, v, 0.195 + 0 * u], -1), [0, 1], [a, b], out=lambda P: np.tile([0, 0, -1.0], (len(P), 1))).both(), 'plastic'))
    # side of the shell behind the wings and quarters
    inner = lambda P: LOW(P) + 0.035
    arch = either(*[(lambda P, f=HUB[k][1], z=HUB[k][2]: np.hypot(F(P) - f, Z(P) - z) - 0.425) for k in 'FR'])
    sides = [low_section(-2.05, 1.86, 0.08, 0.2)]
    out.append((panel(inner, sides, cut(both(lambda P: 0.2 - Z(P), lambda P: 0.66 - X(P)), arch, side(DOOR)), gap=0, depth=0).both(), 'plastic'))
    # bay: firewall, front panel, boot floor
    out.append((sweep(lambda u, v: np.stack([0.76 * u, 0.80 + 0 * u, 0.19 + 0.70 * v], -1), np.linspace(-1, 1, 7), np.linspace(0, 1, 5), out=lambda P: np.tile([0, 1.0, 0], (len(P), 1))), 'mech'))
    out.append((sweep(lambda u, v: np.stack([0.72 * u, 1.93 + 0 * u, 0.40 + 0.255 * v], -1), np.linspace(-1, 1, 5), [0, 1], out=lambda P: np.tile([0, -1.0, 0], (len(P), 1))), 'plastic'))
    out.append((sweep(lambda u, v: np.stack([0.70 * u, -1.42 - 0.62 * v, 0.50 + 0 * u], -1), np.linspace(-1, 1, 5), [0, 0.5, 1], out=lambda P: np.tile([0, 0, 1.0], (len(P), 1))), 'mat'))
    out.append((sweep(lambda u, v: np.stack([0.72 * u, -2.09 + 0 * u, 0.40 + 0.46 * v], -1), np.linspace(-1, 1, 5), [0, 1], out=lambda P: np.tile([0, 1.0, 0], (len(P), 1))), 'plastic'))
    # exhaust and prop shaft
    out.append((tube(curve([(0.12, 0.9, 0.26), (0.10, 0.2, 0.215), (0.12, -0.7, 0.215), (0.20, -1.0, 0.24), (0.32, -1.5, 0.25), (0.42, -1.75, 0.255)], 30), 0.031, 10), 'metal'))
    out.append((lathe([(0.0, -0.2), (0.075, -0.2), (0.09, -0.18), (0.09, 0.18), (0.075, 0.2), (0.0, 0.2)], 20).to((0.45, -1.93, 0.262), (0, 1, 0), (0, 0, 1), (1, 0, 0)), 'metal'))
    return out
