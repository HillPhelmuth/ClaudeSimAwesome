# The eight engines the garage offers, as seen from above with the cover off.
# Frame: x left, f forward, z up; the crank runs along f through the origin.
import math
import numpy as np
from surf import A, box, curve, join, lathe, plate, rounded, text, tube

UP = ((1, 0, 0), (0, 1, 0), (0, 0, 1))
FWD = ((1, 0, 0), (0, 0, 1), (0, 1, 0))  # a lathe's axis pointing along f


def turbo(c, s=1.0, side=1):
    """snail pair on a common shaft along f: cold side in front, hot side behind"""
    c = A(c, float)
    vol = lambda r0, r1, w, o: tube(A([[c[0] + side * s * (r0 + (r1 - r0) * t) * math.cos(6.0 * t), c[1] + o * s, c[2] + s * (r0 + (r1 - r0) * t) * math.sin(6.0 * t)] for t in np.linspace(0, 1, 20)]), s * np.linspace(w * 0.5, w, 20), 9)
    core = lathe([(r * s, z * s) for r, z in ((0.0, -0.03), (0.04, -0.03), (0.034, 0.0), (0.04, 0.03), (0.048, 0.05), (0.04, 0.098), (0.046, 0.10), (0.046, 0.12), (0.040, 0.12), (0.036, 0.08), (0.0, 0.07))], 24).to(c, *FWD)
    return [(vol(0.045, 0.062, 0.030, 0.05), 'metal'), (vol(0.045, 0.060, 0.028, -0.05), 'mech'), (core, 'metal')]


def belts(f, spots):
    """pulleys at the front and the belt round them"""
    o = []
    for x, z, r in spots:
        o.append((lathe([(r * 0.3, 0.004), (r * 0.8, 0.0), (r * 0.86, 0.012), (r, 0.012), (r, -0.012), (r * 0.5, -0.012)], 24).to((x, f, z), *FWD), 'metal'))
    p = []
    m = A([(x, z) for x, z, _ in spots]).mean(0)
    for x, z, r in sorted(spots, key=lambda q: math.atan2(q[1] - m[1], q[0] - m[0])):
        d = A([x, z]) - m
        d = d / max(np.linalg.norm(d), 1e-6)
        for a in (-0.5, 0, 0.5):
            c, s = math.cos(a), math.sin(a)
            p.append((x + r * (d[0] * c - d[1] * s), f, z + r * (d[0] * s + d[1] * c)))
    o.append((tube(A(p), 0.006, 5, closed=True, flat=0.6), 'rubber'))
    return o


def inline(n, name, cover='caliper', twin=False, lean=0.30):
    gap = 0.10
    h = n * gap / 2
    fs = [(i - (n - 1) / 2) * gap for i in range(n)]
    L = lambda g: g.turn((0, 1, 0), lean, (0, 0, 0))
    o = [(L(box((0, 0, 0.06), (0.13, h, 0.14), 0.02)), 'mech'), (L(box((0, 0, 0.225), (0.145, h + 0.015, 0.032), 0.008)), 'metal'), (L(box((0, 0, 0.282), (0.122, h + 0.008, 0.028), 0.02)), cover)]
    for i in range(n + 1):
        o.append((L(box((0, -h + 0.03 + i * (2 * h - 0.06) / n, 0.311), (0.105, 0.005, 0.0035), 0.002)), cover))
    o.append((L(text(name, 0.052, 0.003, 1.1).to((0.0, 0, 0.3155), (0, -1, 0), (-1, 0, 0), (0, 0, 1))), 'chrome'))
    o.append((L(lathe([(0.026, 0), (0.026, 0.016), (0, 0.018)], 18).to((0.055, h - 0.07, 0.308), *UP)), 'plastic'))
    # intake on the left
    o.append((tube(curve([(0.36, -h - 0.04, 0.24), (0.36, 0, 0.24), (0.36, h + 0.02, 0.24)], 14), 0.046, 14), 'metal'))
    for f in fs:
        o.append((tube(curve([(0.36, f, 0.255), (0.30, f, 0.295), (0.22, f, 0.27), (0.17, f, 0.215)], 12), 0.0205, 10), 'metal'))
        o.append((L(tube(curve([(0.0, f, 0.308), (0.05, f, 0.34), (0.14, f - 0.02, 0.30), (0.16, f - 0.05, 0.24)], 9), 0.0045, 6)), cover))
    # exhaust and turbo on the right
    ts = [(-0.30, 0.17, 0.08), (-0.30, -0.13, 0.08)] if twin else [(-0.30, 0.12, 0.08)]
    for i, f in enumerate(fs):
        t = ts[0] if not twin or f > 0 else ts[1]
        k = 0.55
        o.append((tube(curve([(-0.06, f, 0.185), (-0.16, f, 0.17), (-0.225, f * k + t[1] * (1 - k) - 0.02, 0.10), (-0.25, t[1] - 0.04, 0.06)], 12), 0.018, 8), 'mech'))
    for t in ts:
        o += turbo(t, 0.78 if twin else 1.05)
    t = ts[0]
    o.append((tube(curve([(-0.30, t[1] + 0.12, 0.08), (-0.33, 0.36, 0.11), (-0.40, 0.38, 0.14)], 14), 0.040, 12), 'plastic'))
    o.append((tube(curve([(-0.24, t[1] + 0.05, 0.04), (-0.20, 0.33, 0.0), (-0.24, 0.50, -0.03), (-0.28, 0.65, -0.03)], 16), 0.030, 12), 'metal'))
    o.append((tube(curve([(0.30, 0.65, -0.03), (0.34, 0.52, 0.04), (0.40, 0.45, 0.19), (0.38, h + 0.08, 0.24), (0.36, h, 0.24)], 18), 0.032, 12), 'metal'))
    for p in ((-0.235, 0.53, -0.03), (0.385, 0.40, 0.225)):
        o.append((box(p, (0.036, 0.018, 0.036), 0.012), 'rubber'))
    return o + belts(h + 0.035, [(0, 0, 0.075), (0.15, 0.10, 0.032), (-0.12, 0.14, 0.036), (0.03, 0.19, 0.045)])


def vee(n, name, cover='caliper', hot=False, stacks=False, gap=0.108):
    """n cylinders in two banks at 90 degrees. hot: turbos between the banks. stacks: open trumpets, else a plenum"""
    m = n // 2
    h = m * gap / 2 + 0.01
    fs = [(i - (m - 1) / 2) * gap for i in range(m)]
    o = [(box((0, 0, 0.0), (0.15, h, 0.10), 0.02), 'mech'), (box((0, 0, -0.10), (0.11, h * 0.96, 0.05), 0.02), 'mech')]
    for s in (1, -1):
        L = lambda g, s=s: g.turn((0, 1, 0), s * 0.72, (0, 0, 0))
        # find which way this helper leans, so both banks end up mirrored
        q = [(box((0, 0, 0.13), (0.075, h, 0.11), 0.012), 'mech'), (box((0, 0, 0.255), (0.098, h + 0.012, 0.030), 0.008), 'metal'), (box((0, 0, 0.306), (0.082, h + 0.004, 0.026), 0.016), cover)]
        for i in range(5):
            q.append((box((-0.052 + i * 0.026, 0, 0.332), (0.004, h * 0.86, 0.0032), 0.002), cover))
        for f in fs:
            q.append((box((0, f, 0.336), (0.020, 0.028, 0.010), 0.004), 'plastic'))
        o += [(L(g), k) for g, k in q]
        a = 0.72
        X = lambda r, off: (s * (r * math.sin(a) + off * math.cos(a)), r * math.cos(a) - off * math.sin(a))
        for i, f in enumerate(fs):
            if hot:  # exhausts inside the vee
                x, z = X(0.25, -0.09)
                o.append((tube(curve([(x, f, z), (s * 0.09, f, 0.27), (s * 0.075, f * 0.4 + 0.02, 0.29)], 9), 0.017, 8), 'mech'))
            else:
                x, z = X(0.25, 0.095)
                o.append((tube(curve([(x, f, z), (x + s * 0.075, f, z - 0.015), (x + s * 0.095, f * 0.7 - 0.04, z - 0.13), (x + s * 0.06, -h * 0.75, z - 0.26)], 13), 0.0185, 8), 'metal'))
        name_at = X(0.334, 0.0)
        t = text(name, 0.034, 0.002, 1.25)
        o.append((t.to((name_at[0] + s * 0.034 * math.cos(a), 0, name_at[1] - 0.034 * math.sin(a) + 0.0035), (0, -s, 0), (-s * math.cos(a), 0, math.sin(a)), (s * math.sin(a), 0, math.cos(a))), 'chrome'))
        if hot:  # charge pipes run outside, up to the intake sides
            x, z = X(0.25, 0.10)
            o.append((tube(curve([(x + s * 0.05, -h, z + 0.02), (x + s * 0.055, 0, z + 0.03), (x + s * 0.05, h, z + 0.02)], 12), 0.036, 12), 'metal'))
            for f in fs:
                o.append((tube(curve([(x - s * 0.01, f, z + 0.0), (x + s * 0.045, f, z + 0.03)], 5), 0.021, 9), 'metal'))
            o.append((tube(curve([(x + s * 0.05, h, z + 0.02), (x + s * 0.06, h + 0.10, z + 0.02), (x + s * 0.12, h + 0.17, z - 0.10)], 12), 0.034, 12), 'plastic'))
    if hot:
        for s in (1, -1):
            o += turbo((s * 0.062, 0.065 if s > 0 else -0.085, 0.325), 0.74, s)
        o.append((tube(curve([(0.05, 0.16, 0.33), (0.06, 0.24, 0.34), (0.14, 0.33, 0.30)], 10), 0.034, 12), 'plastic'))
        o.append((tube(curve([(-0.05, -0.17, 0.33), (-0.03, -0.24, 0.32), (0.0, -0.32, 0.20)], 10), 0.036, 12), 'mech'))
    elif stacks:
        for s in (1, -1):
            for f in fs:
                o.append((lathe([(0.021, -0.13), (0.022, -0.02), (0.026, 0.012), (0.034, 0.022), (0.036, 0.020), (0.030, 0.012), (0.024, -0.02), (0.0, -0.04)], 18).to((s * 0.062, f, 0.375), (1, 0, 0), (0, 1, 0), (0, 0, 1)).turn((0, 1, 0), 0.10 * s, (s * 0.062, f, 0.25)), 'metal'))
        o.append((box((0, 0, 0.225), (0.10, h * 0.98, 0.018), 0.008), 'metal'))
        for s in (1, -1):
            o.append((tube(A([(s * 0.115, -h * 0.95, 0.262), (s * 0.115, h * 0.95, 0.262)]), 0.011, 8), cover))
    else:  # a wide crossover plenum with a runner for each cylinder
        o.append((box((0, 0, 0.375), (0.105, h * 0.94, 0.042), 0.030), 'metal'))
        for i in range(4):
            o.append((box((-0.045 + i * 0.03, 0, 0.4175), (0.005, h * 0.75, 0.0035), 0.002), 'metal'))
        for s in (1, -1):
            for f in fs:
                o.append((tube(curve([(s * 0.06, f, 0.37), (s * 0.13, f, 0.355), (s * 0.135, f, 0.27), (s * 0.115, f, 0.22)], 11), 0.021, 10), 'metal'))
        o.append((lathe([(0.0, 0.0), (0.040, 0.0), (0.040, 0.05), (0.046, 0.052), (0.046, 0.062), (0.036, 0.062), (0.034, 0.02), (0, 0.02)], 22).to((0, h * 0.93, 0.375), *FWD), 'metal'))
        o.append((tube(curve([(0, h * 0.93 + 0.06, 0.375), (0.0, h + 0.13, 0.36), (0.12, h + 0.24, 0.27)], 10), 0.043, 12), 'plastic'))
    return o + belts(h + 0.03, [(0, -0.02, 0.078), (0.15, 0.10, 0.036), (-0.15, 0.10, 0.036), (0, 0.20, 0.045)])


def rotary(n=4, name='13R4'):
    """four stubby housings on one shaft, open trumpets one side, bare pipes the other"""
    t = np.linspace(0, 2 * math.pi, 64, endpoint=False)
    e, R = 0.0165, 0.128
    shape = np.stack([(R + 0.022) * np.cos(t) + e * np.cos(3 * t), (R + 0.022) * np.sin(t) + e * np.sin(3 * t)], -1)
    pitch, o = 0.128, []
    h = n * pitch / 2
    disc = lambda f0, w, k, m: o.append((join([plate(shape * k, w / 2, 0.004).to((0, f0, 0.10), (1, 0, 0), (0, 0, 1), (0, d, 0)) for d in (1, -1)]), m))
    for i in range(n):
        f = (i - (n - 1) / 2) * pitch
        disc(f, 0.078, 1.0, 'caliper')
        disc(f + pitch / 2, 0.046, 1.045, 'metal')
        o.append((lathe([(0.023, 0), (0.024, 0.13), (0.028, 0.165), (0.037, 0.178), (0.039, 0.176), (0.032, 0.163), (0.026, 0.12), (0, 0.10)], 18).to((0.135, f, 0.13), (0, 1, 0), (-0.50, 0, 0.866), (0.866, 0, 0.50)), 'metal'))
        o.append((tube(curve([(-0.14, f, 0.08), (-0.22, f, 0.09), (-0.30, f * 0.6 - 0.06, 0.05), (-0.33, -h * 0.9, -0.02)], 13), 0.023, 9), 'metal'))
        for z in (0.045, 0.155):  # leading and trailing plugs
            o.append((tube(curve([(-0.13, f, z + 0.02), (-0.17, f + 0.01, z + 0.09), (-0.10, f + 0.03, 0.29), (0.0, 0.02 + f * 0.7, 0.285)], 10), 0.0042, 6), 'plastic'))
        for a in range(8):
            q = a * math.pi / 4 + 0.39
            o.append((lathe([(0.006, 0), (0.006, 0.008), (0, 0.008)], 6).to((0.136 * math.cos(q), f + pitch / 2 + 0.024, 0.10 + 0.136 * math.sin(q)), *FWD), 'chrome'))
    disc(-h - 0.012, 0.03, 1.05, 'metal')
    o.append((box((0, 0, 0.275), (0.05, h * 0.75, 0.020), 0.008), 'plastic'))
    o.append((text(name, 0.05, 0.002, 1.2).to((0, 0, 0.2955), (0, -1, 0), (-1, 0, 0), (0, 0, 1)), 'chrome'))
    o.append((tube(A([(0.235, -h, 0.215), (0.235, h, 0.215)]), 0.011, 8), 'metal'))
    return o + belts(h + 0.05, [(0, 0.10, 0.07), (0.13, 0.20, 0.036), (-0.12, 0.22, 0.034)])


KINDS = {
    'v8tt': lambda: vee(8, 'CORVANE V8', hot=True), 'v10': lambda: vee(10, 'CORVANE V10', 'caliper', gap=0.10), 'v6tt': lambda: vee(6, 'CORVANE V6', 'rimdark', hot=True, gap=0.112), 'v12': lambda: vee(12, 'CORVANE V12', 'caliper', stacks=True, gap=0.094),
    'i5t': lambda: inline(5, 'TORVALD 20V'), 'i6tt': lambda: inline(6, 'TORVALD 24V', 'rimdark', twin=True), 'v8na': lambda: vee(8, 'TORVALD 5.0', 'chrome'), 'rotary': lambda: rotary(),
}


def engine(kind, at):
    return [(g.move(at), m) for g, m in KINDS[kind]()]
