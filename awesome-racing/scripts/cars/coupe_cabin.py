# The coupe inside: dash, dials, seats, cage, pedals, and what shares the bay with the engine.
import math
import numpy as np
from coupe_body import (BACK, DOOR, F, GLASS, HUB, LOW, QUART, SCREEN, WIN, X, Z, corner, glass_section, grow, lines, low_section, on_side)
from surf import (A, Geo, both, box, curve, cut, inside, join, lathe, nets, panel, plate, ramp, rmax, rmin, rounded, sd_box, sd_seg, side, smooth, sweep, text, tube, unit)

EYE = A([0.36, -0.18, 1.08])
WHEEL, TILT, RIMR = A([0.36, 0.32, 0.775]), 0.437, 0.18  # steering wheel centre, lean of the column, rim radius


def split(g, pick):
    """divide a mesh by a rule on each triangle's centre: pick(centres) -> index"""
    k = pick(g.P[g.F].mean(1))
    out = []
    for i in range(int(k.max()) + 1):
        f = g.F[k == i]
        if len(f):
            u, inv = np.unique(f, return_inverse=True)
            out.append((Geo(g.P[u], g.N[u], inv.reshape(-1, 3)), i))
    return out


def seat(x):
    def D(P):
        p = P - A([x, 0, 0])
        ax, f, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
        q = np.stack([ax, f, z - 0.16 * (f + 0.2)], -1)
        base = sd_box(q, (0, -0.10, 0.20), (0.235, 0.27, 0.075), 0.05)
        w = 0.235 - 0.05 * smooth(0.70, 0.93, z)
        b = np.stack([ax * 0.235 / w, f + 0.07 * (z - 0.5) + 0.02 * np.cos((z - 0.55) * 7), z], -1)
        back = sd_box(b, (0, -0.415, 0.60), (0.235, 0.05, 0.335), 0.045)
        head = sd_box(p, (0, -0.475, 1.03), (0.125, 0.036, 0.085), 0.034)
        d = rmin(rmin(base, back, 0.05), head, 0.02)
        bol = np.minimum(sd_seg(q, (0.232, -0.30, 0.285), (0.225, 0.12, 0.275), 0.052), sd_seg(b, (0.225, -0.345, 0.40), (0.212, -0.35, 0.76), 0.052))
        d = rmin(d, bol, 0.035)
        # stitched channels across the middle
        mid = smooth(0.165, 0.145, ax)
        ch = 0.0035 * np.abs(np.sin(z * 55)) ** 0.35 * smooth(0.40, 0.46, z) + 0.0035 * np.abs(np.sin(f * 55)) ** 0.35 * smooth(0.36, 0.30, z)
        return d - (ch - 0.0035) * mid
    g = nets(D, (x - 0.31, -0.56, 0.10), (x + 0.31, 0.22, 1.14), 0.0135, 0.2)
    out = [(q, ('leather', 'cloth')[i]) for q, i in split(g, lambda c: ((np.abs(c[:, 0] - x) < 0.155) & (c[:, 1] > -0.44) & (c[:, 2] < 0.94)).astype(int))]
    for s in (-1, 1):
        out.append((tube(A([(x + s * 0.06, -0.462, 0.90), (x + s * 0.06, -0.472, 0.98)]), 0.007, 8), 'chrome'))
        out.append((box((x + s * 0.19, -0.08, 0.232), (0.018, 0.25, 0.012), 0.003), 'metal'))
    return out


def dash():
    out = []
    n = A([0, -math.cos(0.36), math.sin(0.36)])  # the dials face the driver's eyes
    up = A([0, math.sin(0.36), math.cos(0.36)])
    cc = A([0.36, 0.525, 0.812])

    def D(P):
        x, f, z = P[:, 0], P[:, 1], P[:, 2]
        a = np.abs(x)
        # long pad: top falls gently towards the driver, front face leans away below
        front_ = 0.40 + 0.05 * smooth(0.10, 0.32, a) + 0.20 * np.clip(0.80 - z, 0, 1)
        pad = rmax(rmax(front_ - f, z - (0.872 + 0.05 * (f - 0.45)), 0.03), np.maximum(a - 0.735, np.maximum(0.62 - z, f - 0.86)), 0.02)
        d = pad
        # hood over the dials
        q = P - cc
        u, v, w = q[:, 0], q @ up, q @ n
        hood = rmax(rmax(np.abs(u) - 0.205, np.abs(v - 0.005) - 0.108 + 0.25 * ramp(np.abs(u) - 0.15, 0.03), 0.045), np.maximum(w - 0.075 - 0.25 * (v - 0.02), -0.25 - w), 0.012)
        d = rmin(d, hood, 0.03)
        # centre stack, turned a little towards the driver
        c = math.cos(0.16)
        s = math.sin(0.16)
        qx, qf = c * x - s * (f - 0.45), s * x + c * (f - 0.45)
        stack = rmax(rmax(np.abs(qx) - 0.135, -0.055 + 0.22 * (0.80 - z) * 0 - qf - 0.03 * smooth(0.86, 0.6, z), 0.02), np.maximum(np.maximum(z - 0.862, 0.40 - z), qf - 0.3), 0.015)
        d = rmin(d, stack, 0.02)
        # scoop out the space the dials sit in
        well = np.maximum(rmax(np.abs(u) - 0.182, np.abs(v) - 0.088, 0.02), np.maximum(-w - 0.004, w - 0.4))
        d = np.maximum(d, -well)
        # glovebox lid and its seam
        lid = np.abs(np.maximum(np.abs(x + 0.42) - 0.20, np.abs(z - 0.725) - 0.055)) - 0.002
        return d + 0.004 * smooth(0.0025, 0.0, lid)
    out.append((nets(D, (-0.76, 0.28, 0.40), (0.76, 0.86, 0.98), 0.0125, 0.26), 'grain'))
    # the dial face itself. u runs left to right for the driver, v down
    w_, h_ = 0.176, 0.088
    P = A([cc + A([s * w_, 0, 0]) + up * (t * h_) + n * 0.002 for t in (1, -1) for s in (1, -1)])
    out_c = [(Geo(P, np.tile(n, (4, 1)), [(0, 1, 3), (0, 3, 2)], A([(0, 1), (1, 1), (0, 0), (1, 0)], float)), 'display')]
    # rows of warning lamps and switches either side of the hood
    stack = lambda dx, z, o=0.0: A([math.cos(0.16) * dx - 0.0, 0.45 - 0.058 - math.sin(0.16) * dx - 0.03 * float(smooth(0.86, 0.6, A([z]))[0]) - o, z])
    sx, sn = A([math.cos(0.16), -math.sin(0.16), 0]), A([-math.sin(0.16), -math.cos(0.16), 0])
    put = lambda g, c: g.to(c, sx, (0, 0, 1), sn)
    for z, dx in ((0.815, 0.062), (0.815, -0.062)):  # air vents
        c = stack(dx, z)
        out.append((put(box((0, 0, 0.002), (0.055, 0.030, 0.004), 0.003), c), 'plastic'))
        for i in range(5):
            out.append((put(box((0, -0.021 + i * 0.0105, 0.007), (0.049, 0.0016, 0.004), 0.001), c), 'metal'))
    c = stack(0, 0.735)  # radio
    out += [(put(box((0, 0, 0.002), (0.098, 0.028, 0.006), 0.003), c), 'plastic'), (put(box((0.012, 0.006, 0.0085), (0.05, 0.010, 0.001), 0.0005), c), 'rubber'), (put(box((0.0, -0.014, 0.0085), (0.055, 0.0045, 0.002), 0.001), c), 'metal')]
    for dx in (-0.08, 0.08):
        out.append((put(lathe([(0.0105, 0), (0.0105, 0.016), (0.009, 0.018), (0, 0.018)], 18).move((dx, 0, 0.006)), c), 'metal'))
    for i in range(3):  # heater knobs
        out.append((put(lathe([(0.021, 0), (0.021, 0.004), (0.0165, 0.006), (0.0155, 0.02), (0.013, 0.022), (0, 0.022)], 22), stack(-0.065 + i * 0.065, 0.66)), 'plastic'))
        out.append((put(box((0, 0.009, 0.0225), (0.0012, 0.006, 0.0006), 0.0004), stack(-0.065 + i * 0.065, 0.66)), 'reverse'))
    for i in range(4):  # rocker switches, one of them red
        out.append((put(box((0, 0, 0.003), (0.0155, 0.010, 0.006), 0.002), stack(-0.063 + i * 0.042, 0.605)), 'caliper' if i == 3 else 'plastic'))
    # boost gauge pod on top of the dash, facing the driver
    bp = A([0.085, 0.47, 0.905])
    bn = unit(EYE - bp)
    bx = unit(np.cross(bn, A([0, 0, 1.0])))
    out.append((lathe([(0.0, -0.045), (0.022, -0.04), (0.031, -0.02), (0.032, 0.006), (0.029, 0.007), (0.028, 0.0), (0.0, 0.0)], 28).to(bp, bx, np.cross(bx, bn), bn), 'plastic'))
    out.append((box((0.085, 0.485, 0.878), (0.012, 0.02, 0.012), 0.004), 'plastic'))
    # end vents
    for s in (-1, 1):
        c = A([s * 0.655, 0.442, 0.815])
        out.append((box(c, (0.052, 0.008, 0.027), 0.004), 'plastic'))
        for i in range(4):
            out.append((box(c + A([0, -0.009, -0.017 + i * 0.0113]), (0.046, 0.004, 0.0016), 0.001), 'metal'))
    # tunnel, armrest console, boot and lever
    tun = lambda P: rmin(sd_box(P, (0, -0.12, 0.30), (0.115, 0.62, 0.125 ), 0.035), sd_box(P - np.stack([0 * P[:, 0], 0 * P[:, 0], 0.25 * np.clip(P[:, 1] - 0.10, 0, 1) ** 1.3], -1), (0, 0.26, 0.39), (0.10, 0.22, 0.05), 0.025), 0.02)
    out.append((nets(tun, (-0.15, -0.78, 0.22), (0.15, 0.52, 0.56), 0.0165, 0.4), 'grain'))
    L = A([0.03, 0.20, 0.52])
    out.append((lathe([(0.055, 0.0), (0.050, 0.012), (0.040, 0.022), (0.034, 0.038), (0.024, 0.048), (0.017, 0.062), (0.012, 0.075)], 22, 60).to((0.02, 0.215, 0.432), (1, 0, 0), (0, 1, 0), (0, 0, 1)), 'leather'))
    out.append((tube(A([(0.02, 0.215, 0.48), (0.026, 0.207, 0.50), L]), 0.0055, 8), 'chrome'))
    out.append((nets(lambda P: np.linalg.norm((P - L) / A([1, 1, 1.12]), axis=-1) - 0.0245, L - 0.035, L + 0.035, 0.007, 0.8), 'grain'))
    out.append((tube(A([(-0.055, -0.20, 0.43), (-0.055, -0.10, 0.455), (-0.055, 0.02, 0.500)]), A([0.013, 0.011, 0.014]), 10), 'leather'))
    out.append((lathe([(0.007, 0), (0.007, 0.012), (0, 0.013)], 12).to((-0.055, 0.019, 0.500), (1, 0, 0), unit(A([0, -0.4, 1])), unit(A([0, 1, 0.4]))), 'caliper'))
    return out, out_c


def steering():
    """wheel in its own frame, then leaned with the column"""
    n, up = A([0, -math.cos(TILT), math.sin(TILT)]), A([0, math.sin(TILT), math.cos(TILT)])
    g = []
    an = np.linspace(0, 2 * math.pi, 56, endpoint=False)
    g.append((tube(np.stack([np.cos(an) * RIMR, np.sin(an) * RIMR, 0 * an], -1), 0.0148, 12, closed=True, up=(0, 0, 1)), 'leather'))
    for a in (math.pi / 2,):  # red stripe marks straight ahead
        m = np.linspace(a - 0.05, a + 0.05, 5)
        g.append((tube(np.stack([np.cos(m) * RIMR, np.sin(m) * RIMR, 0 * m], -1), 0.0153, 12, up=(0, 0, 1)), 'caliper'))
    for a in (0.0, math.pi, -math.pi / 2):
        poly = rounded([(0.035, -0.024), (0.172, -0.015), (0.172, 0.015), (0.035, 0.024)], 0.004)
        holes = [A([[c + r * math.cos(t), r * math.sin(t)] for t in np.linspace(0, 2 * math.pi, 14, endpoint=False)]) for c, r in ((0.085, 0.0095), (0.115, 0.008), (0.141, 0.0065))]
        s = plate(poly, 0.0045, 0.001, holes)
        s = Geo(s.P + np.c_[0 * s.P[:, 0], 0 * s.P[:, 0], -0.036 * smooth(0.165, 0.05, s.P[:, 0])], s.N, s.F).turn((0, 0, 1), a)
        g.append((s, 'metal'))
    g.append((lathe([(0.060, -0.045), (0.060, -0.030), (0.056, -0.022), (0.047, -0.014), (0.024, -0.010), (0, -0.009)], 32).move((0, 0, 0)), 'grain'))
    g.append((lathe([(0.031, -0.0125), (0.031, -0.0085), (0.029, -0.0075), (0, -0.0075)], 26), 'caliper'))
    g.append((text('T', 0.034, 0.0014).scale((1, 1, 1)).move((0, 0, -0.0075)), 'chrome'))
    g.append((lathe([(0.026, -0.21), (0.026, -0.043), (0.0, -0.043)], 20), 'plastic'))
    # local x is the driver's right
    return [(q.to(WHEEL, (-1, 0, 0), up, n), m) for q, m in g]


def pedal(x, w, h, z, metal='metal'):
    pad = box((x, 0.735, z), (w, 0.005, h), 0.003)
    ribs = [box((x, 0.7285, z - h * 0.7 + i * h * 0.35), (w * 0.82, 0.003, 0.0028), 0.0015) for i in range(5)]
    arm = tube(curve([(x, 0.80, 0.53), (x, 0.785, 0.44), (x, 0.745, z + h * 0.4)], 10), 0.0075, 8, flat=0.6)
    return [(pad.turn((1, 0, 0), 0.22, (x, 0.735, z)), metal), (join([r.turn((1, 0, 0), 0.22, (x, 0.735, z)) for r in ribs]), 'rubber'), (arm, 'plastic')]


def door_card():
    """inside of the left door"""
    D_ = side(DOOR)
    inner = lambda P: LOW(P) + 0.055 - 0.018 * smooth(0.40, 0.44, Z(P)) * smooth(0.70, 0.66, Z(P)) * smooth(-0.44, -0.40, F(P)) * smooth(0.55, 0.5, F(P))
    dom = low_section(-0.56, 0.70, 0.05)
    main = both(D_, lambda P: Z(P) - 0.90, lambda P: 0.68 - X(P))
    pad = side(rounded([(0.46, 0.50), (0.46, 0.735), (-0.40, 0.755), (-0.40, 0.50)], 0.03))
    out = [(panel(inner, [dom], cut(main, pad), gap=0.006, depth=0.0), 'grain'), (panel(inner, [dom], pad, gap=0.001, depth=0.004), 'cloth')]
    out.append((nets(lambda P: rmax(sd_box(P, (0.725, 0.06, 0.575), (0.045, 0.24, 0.028), 0.022), 0 * P[:, 0] - 1, 0.01), (0.66, -0.20, 0.53), (0.79, 0.32, 0.62), 0.0125, 0.5), 'leather'))
    out.append((tube(curve([(0.735, 0.30, 0.60), (0.690, 0.28, 0.635), (0.690, 0.18, 0.635), (0.735, 0.15, 0.60)], 14), 0.0085, 8), 'leather'))
    # window winder, lock pull, speaker
    out.append((lathe([(0.021, 0), (0.019, 0.010), (0.0, 0.013)], 18).to((0.748, 0.36, 0.49), (0, 1, 0), (0, 0, 1), (-1, 0, 0)), 'plastic'))
    out.append((tube(A([(0.738, 0.36, 0.49), (0.730, 0.31, 0.47), (0.728, 0.278, 0.455)]), 0.006, 8), 'chrome'))
    out.append((lathe([(0.0095, 0), (0.0095, 0.022), (0.006, 0.026), (0, 0.026)], 12).to((0.732, 0.275, 0.454), (0, 1, 0), (0, 0, 1), (-1, 0, 0)), 'plastic'))
    out.append((box((0.752, 0.42, 0.70), (0.006, 0.045, 0.014), 0.004), 'chrome'))
    sp = A([0.760, 0.50, 0.36])
    out.append((lathe([(0.075, 0), (0.075, 0.008), (0.070, 0.011), (0.066, 0.008), (0.03, 0.003), (0, 0.002)], 30).to(sp, (0, 1, 0), (0, 0, 1), (-1, 0, 0)), 'plastic'))
    # inside of the window frame
    gs = [glass_section(-0.56, 0.72, 0.05)]
    so = lambda P: np.maximum(D_(P), 0.5 - X(P))
    out.append((panel(lambda P: GLASS(P) + 0.0295, gs, cut(both(so, lambda P: 0.888 - Z(P)), grow(side(WIN), 0.0)), gap=0.001, depth=0.0), 'plastic'))
    out.append((box((0.742, 0.05, 0.893), (0.034, 0.56, 0.008), 0.004), 'grain'))
    return out


def cabin():
    out, cluster = dash()
    for x in (0.36, -0.36):
        out += seat(x)
    # carpets, toe board, sills and rear deck
    prof = curve([(0.80, 0.60), (0.79, 0.44), (0.70, 0.27), (0.60, 0.225), (0.2, 0.222), (-0.2, 0.222), (-0.62, 0.222)], 26)
    def floor(u, v):
        k = v * (len(prof) - 1)
        return np.stack([0.76 * u, np.interp(k, range(len(prof)), prof[:, 0]), np.interp(k, range(len(prof)), prof[:, 1])], -1)
    out.append((sweep(floor, np.linspace(-1, 1, 13), np.linspace(0, 1, 26), out=(0, 0, 0.8)), 'mat'))
    out[-1] = (Geo(out[-1][0].P, np.where((np.sum(out[-1][0].N * (A([0, 0.0, 0.7]) - out[-1][0].P), -1) < 0)[:, None], -out[-1][0].N, out[-1][0].N), out[-1][0].F), 'mat')
    for a in ([(-0.62, 0.222), (-0.66, 0.45), (-0.70, 0.47), (-1.38, 0.50), (-1.44, 0.60), (-1.44, 0.90)],):
        q = A(a)
        s = lambda u, v: np.stack([0.76 * u, np.interp(v, range(len(q)), q[:, 0]), np.interp(v, range(len(q)), q[:, 1])], -1)
        g = sweep(s, np.linspace(-1, 1, 9), A([0, 0.95, 1.05, 1.95, 2.05, 2.95, 3.1, 3.95, 4.1, 5]))
        w = np.sum(g.N * (A([0, -0.6, 0.95]) - g.P), -1) < 0
        out.append((Geo(g.P, np.where(w[:, None], -g.N, g.N), g.F), 'mat'))
    for s in (1, -1):
        out.append((box((s * 0.745, 0.05, 0.25), (0.045, 0.62, 0.045), 0.012), 'grain'))
    rear = panel(lambda P: LOW(P) + 0.055, [low_section(-1.45, -0.46, 0.06)], lambda P: np.max([F(P) + 0.50, -1.44 - F(P), 0.22 - Z(P), Z(P) - 0.905, 0.60 - X(P)], 0), gap=0, depth=0)
    out.append((rear.both(), 'grain'))
    # parcel shelf with speakers
    out.append((box((0, -1.23, 0.878), (0.70, 0.215, 0.010), 0.006), 'cloth'))
    for s in (1, -1):
        out.append((lathe([(0.085, 0), (0.083, 0.010), (0.076, 0.012), (0.03, 0.006), (0, 0.004)], 26).to((s * 0.42, -1.22, 0.888), (1, 0, 0), (0, 1, 0), (0, 0, 1)), 'plastic'))
    # lining of the roof and pillars
    wsr, bkr = (lambda P: inside(P[:, :2], SCREEN)), (lambda P: np.maximum(inside(P[:, :2], BACK), F(P) + 0.7))
    so = lambda r: (lambda P: np.maximum(r(P), 0.5 - X(P)))
    lin = panel(lambda P: GLASS(P) + 0.034, [glass_section(-1.47, 0.76, 0.05)], cut(lambda P: 0.885 - Z(P), grow(wsr, 0.002), grow(bkr, 0.002), so(grow(side(DOOR), -0.007)), so(grow(side(QUART), 0.0))), gap=0.0, depth=0.0).both()
    out += [(g, ('grain', 'cloth')[i]) for g, i in split(lin, lambda c: ((c[:, 2] > 1.24) & (np.abs(c[:, 0]) < 0.56)).astype(int))]
    # moulded foot of the windscreen pillar
    foot = on_side(lambda P: GLASS(P) + 0.040, A([(f, 0.925 + (0.60 - f) * 0.625 + 0.014) for f in np.linspace(0.70, 0.40, 14)]))
    out.append((tube(foot, np.linspace(0.031, 0.020, 14), 10).both(), 'grain'))
    # sun visors, roof lamp, mirror
    for s in (1, -1):
        out.append((nets(lambda P, s=s: sd_box(P @ A([[1, 0, 0], [0, 0.985, 0.17], [0, -0.17, 0.985]]).T, A([s * 0.30, 0.055, 1.279]) @ A([[1, 0, 0], [0, 0.985, 0.17], [0, -0.17, 0.985]]).T, (0.17, 0.065, 0.008), 0.008), (s * 0.30 - 0.19, -0.03, 1.24), (s * 0.30 + 0.19, 0.14, 1.32), 0.01, 0.25), 'cloth'))
    m = A([0.0, 0.165, 1.205])
    mn = unit(unit(EYE - m) + unit(A([0.0, -1.0, 0.02])))
    mx = unit(np.cross(mn, A([0, 0, 1.0])))
    mu = np.cross(mx, mn)
    out.append((box((0, 0, -0.012), (0.118, 0.031, 0.013), 0.010).to(m, mx, mu, mn), 'plastic'))
    out.append((plate(rounded([(-0.112, -0.026), (0.112, -0.026), (0.112, 0.026), (-0.112, 0.026)], 0.012), 0.0015).to(m, mx, mu, mn), 'mirror'))
    out.append((tube(A([m + A([0, 0.02, 0.01]), m + A([0, 0.04, 0.04]), (0, 0.20, 1.262)]), 0.007, 8), 'plastic'))
    # half cage: hoop, brace, harness bar, rear stays
    hoop = curve([(0.70, -0.62, 0.24), (0.70, -0.62, 0.60), (0.685, -0.62, 0.90), (0.60, -0.62, 1.12), (0.535, -0.62, 1.235), (0.44, -0.62, 1.27), (0, -0.62, 1.28), (-0.44, -0.62, 1.27), (-0.535, -0.62, 1.235), (-0.60, -0.62, 1.12), (-0.685, -0.62, 0.90), (-0.70, -0.62, 0.60), (-0.70, -0.62, 0.24)], 60)
    out.append((tube(hoop, 0.021, 10), 'cage'))
    out.append((tube(A([(-0.685, -0.62, 0.86), (0.685, -0.62, 0.86)]), 0.019, 10), 'cage'))
    out.append((tube(A([(0.52, -0.625, 1.24), (-0.69, -0.625, 0.50)]), 0.019, 10), 'cage'))
    for s in (1, -1):
        out.append((tube(A([(s * 0.53, -0.63, 1.235), (s * 0.50, -1.36, 0.52)]), 0.019, 10), 'cage'))
        out.append((lathe([(0.05, 0), (0.05, 0.005), (0, 0.005)], 18).to((s * 0.50, -1.36, 0.505), (1, 0, 0), (0, 1, 0), (0, 0, 1)), 'cage'))
    # extinguisher behind the passenger, clutch and footrest
    out.append((lathe([(0, -0.17), (0.04, -0.165), (0.052, -0.14), (0.052, 0.12), (0.035, 0.155), (0.014, 0.165), (0.014, 0.19), (0, 0.19)], 24).to((-0.36, -0.86, 0.53), (0, 1, 0), (0, 0, 1), (1, 0, 0)), 'caliper'))
    out += pedal(0.505, 0.029, 0.034, 0.345)
    out.append((box((0.625, 0.70, 0.31), (0.032, 0.012, 0.075), 0.004).turn((1, 0, 0), 0.4, (0.625, 0.70, 0.31)), 'metal'))
    # stalks behind the wheel
    n, up = A([0, -math.cos(TILT), math.sin(TILT)]), A([0, math.sin(TILT), math.cos(TILT)])
    for s in (1, -1):
        b = WHEEL - n * 0.075
        out.append((tube(A([b + A([s * 0.025, 0, 0]), b + A([s * 0.10, 0, 0]) + up * 0.012, b + A([s * 0.155, 0, 0]) + up * 0.018 + n * 0.012]), A([0.006, 0.005, 0.0085]), 8), 'plastic'))
    out.append((nets(lambda P: rmax(sd_box((P - (WHEEL - n * 0.115)) @ np.stack([A([1.0, 0, 0]), up, n], 1), (0, 0, 0), (0.042, 0.045, 0.075), 0.018), 0 * P[:, 0] - 1, 0.01), WHEEL - n * 0.115 - 0.12, WHEEL - n * 0.115 + 0.12, 0.0125, 0.5), 'grain'))
    return out, cluster


def bay():
    """what surrounds the engine; the engines themselves are in engines.py"""
    o = []
    o.append((box((-0.45, 1.70, 0.52), (0.12, 0.13, 0.085), 0.02), 'plastic'))
    # radiator with a red top hose, battery, brake servo, tower brace, coil packs
    o.append((box((0, 1.86, 0.50), (0.32, 0.028, 0.15), 0.006), 'rib'))
    o.append((box((0, 1.86, 0.655), (0.33, 0.034, 0.016), 0.008), 'plastic'))
    o.append((tube(curve([(0.18, 1.84, 0.63), (0.16, 1.74, 0.645), (0.08, 1.64, 0.62), (0.04, 1.57, 0.59)], 14), 0.021, 10), 'caliper'))
    o.append((box((0.50, 1.02, 0.62), (0.085, 0.12, 0.09), 0.008), 'plastic'))
    for s in (-1, 1):
        o.append((lathe([(0.009, 0), (0.009, 0.016), (0, 0.016)], 10).to((0.50 + s * 0.05, 1.02, 0.71), (1, 0, 0), (0, 1, 0), (0, 0, 1)), 'metal'))
    o.append((lathe([(0.0, -0.05), (0.09, -0.045), (0.115, -0.01), (0.115, 0.01), (0.085, 0.05), (0.03, 0.06), (0.026, 0.15), (0, 0.15)], 26).to((0.33, 0.86, 0.68), (1, 0, 0), (0, 0, 1), (0, 1, 0)), 'plastic'))
    for s in (-1, 1):
        o.append((lathe([(0.115, -0.1), (0.105, 0), (0.095, 0.012), (0.05, 0.016), (0.02, 0.022), (0, 0.022)], 24).to((s * 0.55, HUB['F'][1], 0.735), (1, 0, 0), (0, 1, 0), (0, 0, 1)), 'mech'))
    o.append((tube(A([(-0.55, 1.32, 0.765), (0.55, 1.32, 0.765)]), 0.014, 10), 'cage'))
    # inner wings
    for s in (-1, 1):
        o.append((box((s * 0.615, 1.32, 0.60), (0.012, 0.54, 0.13), 0.004), 'mech'))
    return o
