# Surface tools for building a car out of formulas.
# A shape is a function D(P) that is negative inside. Panels are cut out of its skin along any outline, and every normal
# comes from the formula, not from the triangles, so reflections stay clean however coarse the mesh is.
# Working space: x = car's left, f = forward, z = up, ground at z = 0. `emit` turns it into Blender space.
import bpy, math
import numpy as np
import mathutils
from kit import MAT

A = np.asarray


def unit(a):
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-12)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def ramp(x, r=0.006):
    """max(x, 0) with a soft corner"""
    return 0.5 * (x + np.sqrt(x * x + r * r))


def rmax(a, b, r):
    """intersection with a round edge of radius r"""
    a, b = a + r, b + r
    return np.minimum(np.maximum(a, b), 0) + np.hypot(np.maximum(a, 0), np.maximum(b, 0)) - r


def rmin(a, b, r):
    return -rmax(-a, -b, r)


def grad(D, P, h=2e-4):
    g = np.zeros_like(P)
    for i in range(3):
        e = np.zeros(3)
        e[i] = h
        g[:, i] = D(P + e) - D(P - e)
    return g / (2 * h)


def cast(D, O, d, far=1.6, n=44):
    """first crossing from inside to outside along each ray"""
    t = np.linspace(0, far, n)
    lo, hi = np.zeros(len(O)), np.full(len(O), np.nan)
    open_ = np.ones(len(O), bool)
    for a, b in zip(t[:-1], t[1:]):
        out = D(O + d * b) > 0
        new = open_ & out
        lo[new], hi[new] = a, b
        open_ &= ~out
    bad = np.isnan(hi)
    hi[bad] = lo[bad] = 0
    for _ in range(26):
        m = (lo + hi) / 2
        out = D(O + d * m[:, None]) > 0
        hi = np.where(out, m, hi)
        lo = np.where(out, lo, m)
    P = O + d * ((lo + hi) / 2)[:, None]
    P[bad] = np.nan
    return P


class Geo:
    def __init__(s, P, N, F, uv=None):
        s.P, s.N, s.F, s.uv = A(P, float), A(N, float), A(F, int).reshape(-1, 3), uv

    def mirror(s):
        k = A([-1, 1, 1])
        return Geo(s.P * k, s.N * k, s.F, None if s.uv is None else s.uv.copy())

    def both(s):
        return join([s, s.mirror()])

    def move(s, v):
        return Geo(s.P + A(v), s.N, s.F, s.uv)

    def scale(s, v):
        v = A(v, float) * np.ones(3)
        return Geo(s.P * v, unit(s.N / v), s.F, s.uv)

    def to(s, o, x, y, z):
        """place local axes: x, y, z are where the shape's own axes end up"""
        R = np.stack([A(x, float), A(y, float), A(z, float)])
        return Geo(s.P @ R + A(o), unit(s.N @ np.linalg.inv(R).T), s.F, s.uv)

    def turn(s, axis, ang, at=(0, 0, 0)):
        R = A(mathutils.Matrix.Rotation(ang, 3, mathutils.Vector(axis))).T
        return Geo((s.P - A(at)) @ R + A(at), s.N @ R, s.F, s.uv)


def join(gs):
    gs = [g for g in gs if len(g.F)]
    k, F = 0, []
    for g in gs:
        F.append(g.F + k)
        k += len(g.P)
    uv = None if any(g.uv is None for g in gs) else np.concatenate([g.uv for g in gs])
    return Geo(np.concatenate([g.P for g in gs]), np.concatenate([g.N for g in gs]), np.concatenate(F), uv)


def grid(nu, nv, wrap=False):
    i, j = np.meshgrid(np.arange(nu - (0 if wrap else 1)), np.arange(nv - 1), indexing='ij')
    a, b = i * nv + j, ((i + 1) % nu) * nv + j
    return np.concatenate([np.stack([a, b, b + 1], -1).reshape(-1, 3), np.stack([a, b + 1, a + 1], -1).reshape(-1, 3)])


# ---- outlines
def rounded(pts, r=0.02, n=7):
    """polygon with round corners; a point may carry its own radius as a third number"""
    out, m = [], len(pts)
    for i in range(m):
        p = A(pts[i][:2], float)
        q = pts[i][2] if len(pts[i]) > 2 else r
        a, b = A(pts[i - 1][:2], float) - p, A(pts[(i + 1) % m][:2], float) - p
        la, lb = np.linalg.norm(a), np.linalg.norm(b)
        a, b = a / la, b / lb
        half = math.acos(np.clip(a @ b, -1, 1)) / 2
        if q < 1e-5 or half > 1.55:
            out.append(p)
            continue
        t = min(q / math.tan(half), la * 0.49, lb * 0.49)
        q = t * math.tan(half)
        c = p + unit(a + b) * (q / math.sin(half))
        u, v = p + a * t - c, p + b * t - c
        an = math.acos(np.clip(unit(u) @ unit(v), -1, 1))
        for k in range(n + 1):
            w = k / n
            out.append(c + (math.sin((1 - w) * an) * u + math.sin(w * an) * v) / math.sin(an))
    return A(out)


def inside(Q, poly):
    """signed distance from 2D points to a closed polygon, negative inside"""
    d, s = np.full(len(Q), 1e9), np.zeros(len(Q), bool)
    for a, b in zip(poly, np.roll(poly, -1, 0)):
        e, w = b - a, Q - a
        t = np.clip((w @ e) / max(e @ e, 1e-12), 0, 1)
        d = np.minimum(d, np.sum((w - t[:, None] * e) ** 2, -1))
        c = (a[1] > Q[:, 1]) != (b[1] > Q[:, 1])
        with np.errstate(divide='ignore', invalid='ignore'):
            s ^= c & (Q[:, 0] < (b[0] - a[0]) * (Q[:, 1] - a[1]) / (b[1] - a[1]) + a[0])
    return np.where(s, -1, 1) * np.sqrt(d)


def side(poly):
    return lambda P: inside(P[:, 1:3], poly)


def top(poly):
    return lambda P: inside(np.stack([np.abs(P[:, 0]), P[:, 1]], -1), poly)


def front(poly):
    return lambda P: inside(np.stack([np.abs(P[:, 0]), P[:, 2]], -1), poly)


def both(*r):
    return lambda P: np.max([k(P) for k in r], 0)


def cut(a, *r):
    return lambda P: np.max([a(P)] + [-k(P) for k in r], 0)


def either(*r):
    return lambda P: np.min([k(P) for k in r], 0)


# ---- panels
def panel(D, patches, region, gap=0.002, edge=0.0025, depth=0.014, lift=0.0):
    """Cut `region` out of the skin of D. patches: [(domain, us, vs)], domain(uv) -> ray origins and directions.
    The rim rolls inwards and runs `depth` deep, so gaps between panels look like real shut lines."""
    out = []
    E = (lambda P: D(P) - lift) if lift else D
    R = lambda P: region(P) + gap + edge
    for dom, us, vs in patches:
        us, vs = A(us, float), A(vs, float)
        uv = np.stack(np.meshgrid(us, vs, indexing='ij'), -1).reshape(-1, 2)
        ev = lambda q: cast(E, *dom(q))
        P = ev(uv)
        F = grid(len(us), len(vs))
        F = F[~np.isnan(P[F]).any((1, 2))]
        r = np.where(np.isnan(P[:, 0]), 1.0, R(np.nan_to_num(P)))
        r = np.where(np.abs(r) < 1e-7, 1e-7, r)
        s = r[F] < 0
        c = s.sum(1)
        keep = [F[c == 3]]
        X = F[(c == 1) | (c == 2)]
        if len(X):
            # turn each cut triangle so its odd corner comes first
            sx = r[X] < 0
            odd = np.where(sx.sum(1) == 1, np.argmax(sx, 1), np.argmin(sx, 1))
            k = np.arange(len(X))
            a, b, d = X[k, odd], X[k, (odd + 1) % 3], X[k, (odd + 2) % 3]
            e = np.concatenate([np.stack([a, b], -1), np.stack([a, d], -1)])
            es, inv = np.unique(np.sort(e, 1), axis=0, return_inverse=True)
            inv = inv.reshape(-1)
            i_, o_ = np.where(r[es[:, 0]] < 0, es[:, 0], es[:, 1]), np.where(r[es[:, 0]] < 0, es[:, 1], es[:, 0])
            lo, hi = np.zeros(len(es)), np.ones(len(es))
            for _ in range(13):
                m = (lo + hi) / 2
                q = ev(uv[i_] * (1 - m[:, None]) + uv[o_] * m[:, None])
                neg = R(np.nan_to_num(q)) < 0
                lo, hi = np.where(neg, m, lo), np.where(neg, hi, m)
            q = ev(uv[i_] * (1 - lo[:, None]) + uv[o_] * lo[:, None])
            n0 = len(P)
            P = np.concatenate([P, q])
            ab, ad = n0 + inv[:len(X)], n0 + inv[len(X):]
            one = r[a] < 0
            uv = np.concatenate([uv, uv[i_] * (1 - lo[:, None]) + uv[o_] * lo[:, None]])
            # triangles that own a piece of the outline: (from, to, inner corner). Split them where the outline bends.
            rim, done = np.stack([ab, ad, np.where(one, a, d)], -1), []
            keep = [keep[0], np.stack([ab, b, d], -1)[~one]]
            rim = rim[rim[:, 0] != rim[:, 1]]
            for _ in range(5):
                if not len(rim):
                    break
                m = (uv[rim[:, 0]] + uv[rim[:, 1]]) / 2
                L = np.linalg.norm(uv[rim[:, 0]] - uv[rim[:, 1]], axis=-1)
                P0 = ev(m)
                f = lambda w: R(np.nan_to_num(ev(w)))
                w, h = m.copy(), 1e-4
                for _ in range(4):
                    v0 = f(w)
                    g = np.stack([f(w + A([h, 0])) - v0, f(w + A([0, h])) - v0], -1) / h
                    st = -v0[:, None] * g / np.maximum(np.sum(g * g, -1, keepdims=True), 1e-9)
                    w = w + st * np.minimum(1, 0.4 * L / np.maximum(np.linalg.norm(st, axis=-1), 1e-12))[:, None]
                P1 = ev(w)
                size = np.linalg.norm(P[rim[:, 0]] - P[rim[:, 1]], axis=-1)
                off = np.linalg.norm(np.nan_to_num(P1 - P0), axis=-1)
                go = (np.abs(f(w)) < 2e-4) & (off > np.maximum(0.0006, 0.009 * size)) & (size > 0.0015) & ~np.isnan(P1[:, 0])
                done.append(rim[~go])
                k = len(P) + np.arange(go.sum())
                P, uv = np.concatenate([P, P1[go]]), np.concatenate([uv, w[go]])
                q = rim[go]
                rim = np.concatenate([np.stack([q[:, 0], k, q[:, 2]], -1), np.stack([k, q[:, 1], q[:, 2]], -1)])
            rim = np.concatenate(done + [rim])
            keep.append(rim)
            seg = rim[:, :2]
        F = np.concatenate(keep)
        if not len(F):
            continue
        used, F2 = np.unique(F, return_inverse=True)
        Pu = P[used]
        out.append(Geo(Pu, unit(grad(E, Pu)), F2.reshape(-1, 3)))
        if len(X) and len(seg) and depth > 0:
            v, s2 = np.unique(seg, return_inverse=True)
            s2 = s2.reshape(-1, 2)
            B = P[v]
            n = unit(grad(E, B))
            g = grad(region, B)
            g = unit(g - np.sum(g * n, -1, keepdims=True) * n)
            c4 = math.sqrt(0.5)
            rings = [(B, n), (B + (g * c4 - n * (1 - c4)) * edge, unit(n + g)), (B + (g - n) * edge, g), (B + g * edge - n * (edge + depth), g)]
            m = len(v)
            Fr = []
            for k in range(3):
                x, y = s2[:, 0] + k * m, s2[:, 1] + k * m
                Fr += [np.stack([x, y, y + m], -1), np.stack([x, y + m, x + m], -1)]
            out.append(Geo(np.concatenate([p for p, _ in rings]), np.concatenate([q for _, q in rings]), np.concatenate(Fr)))
    return join(out)


def sweep(fn, us, vs, wrap=False, out=None):
    """mesh of fn(u, v) -> points; normals from the formula. `out`: a point or function saying which way is outside"""
    us, vs = A(us, float), A(vs, float)
    q = np.stack(np.meshgrid(us, vs, indexing='ij'), -1).reshape(-1, 2)
    P = fn(q[:, 0], q[:, 1])
    h = 1e-4
    du = fn(q[:, 0] + h, q[:, 1]) - fn(q[:, 0] - h, q[:, 1])
    dv = fn(q[:, 0], q[:, 1] + h) - fn(q[:, 0], q[:, 1] - h)
    N = unit(np.cross(du, dv))
    if out is not None:
        w = out(P) if callable(out) else P - A(out)
        N = N * np.where(np.sum(N * w, -1) < 0, -1, 1)[:, None]
    return Geo(P, N, grid(len(us), len(vs), wrap), None)


# ---- simple solids, each in its own local frame
def box(c, h, r=0.004):
    """box with round edges. c: centre, h: half sizes"""
    c, h = A(c, float), A(h, float) * np.ones(3)
    r = min(r, h.min() * 0.95)
    P, N, F, k = [], [], [], 0
    for ax in range(3):
        a, b = (ax + 1) % 3, (ax + 2) % 3
        for s in (-1, 1):
            la, lb = A([-h[a], -h[a] + r, h[a] - r, h[a]]), A([-h[b], -h[b] + r, h[b] - r, h[b]])
            q = np.zeros((16, 3))
            q[:, a], q[:, b], q[:, ax] = np.repeat(la, 4), np.tile(lb, 4), s * h[ax]
            core = np.clip(q, -(h - r), h - r)
            n = unit(q - core)
            P.append(core + n * r + c)
            N.append(n)
            F.append(grid(4, 4) + k)
            k += 16
    return Geo(np.concatenate(P), np.concatenate(N), np.concatenate(F))


def lathe(prof, n=32, crease=35, a0=0.0, a1=2 * math.pi):
    """spin [(radius, height)] round the local z axis"""
    prof = A(prof, float)
    an = np.linspace(a0, a1, n + 1)
    d = np.diff(prof, axis=0)
    nn = unit(np.stack([d[:, 1], -d[:, 0]], -1))
    gs = []
    for i in range(len(d)):
        ends = []
        for j, o in ((0, i - 1), (1, i + 1)):
            m = nn[i]
            if 0 <= o < len(d) and nn[i] @ nn[o] > math.cos(math.radians(crease)):
                m = unit(nn[i] + nn[o])
            ends.append(m)
        P = np.concatenate([np.stack([prof[i + j, 0] * np.cos(an), prof[i + j, 0] * np.sin(an), np.full(n + 1, prof[i + j, 1])], -1) for j in (0, 1)])
        N = np.concatenate([np.stack([ends[j][0] * np.cos(an), ends[j][0] * np.sin(an), np.full(n + 1, ends[j][1])], -1) for j in (0, 1)])
        k = np.arange(n)
        F = np.concatenate([np.stack([k, k + 1, k + n + 2], -1), np.stack([k, k + n + 2, k + n + 1], -1)])
        gs.append(Geo(P, N, F, np.stack([np.tile(an / (2 * math.pi), 2), np.repeat([i, i + 1], n + 1) / len(d)], -1)))
    return join(gs)


def curve(pts, n=40):
    """smooth line through points"""
    p = A(pts, float)
    p = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]])
    out = []
    m = len(p) - 3
    for t in np.linspace(0, m, n):
        i = min(int(t), m - 1)
        w = t - i
        a, b, c, d = p[i:i + 4]
        out.append(0.5 * ((2 * b) + (c - a) * w + (2 * a - 5 * b + 4 * c - d) * w * w + (3 * b - a - 3 * c + d) * w ** 3))
    return A(out)


def tube(path, r=0.01, n=8, closed=False, flat=1.0, up=None):
    """round bar along a path; `r` may vary along it"""
    p = A(path, float)
    m = len(p)
    t = unit(np.roll(p, -1, 0) - np.roll(p, 1, 0)) if closed else unit(np.gradient(p, axis=0))
    u = A(up, float) if up is not None else (A([0, 0, 1.0]) if abs(t[0][2]) < 0.9 else A([1.0, 0, 0]))
    fr = []
    for i in range(m):
        u = unit(u - (u @ t[i]) * t[i]) if up is None else unit(A(up, float) - (A(up, float) @ t[i]) * t[i])
        fr.append(u)
    fr = A(fr)
    s = np.cross(t, fr)
    a = np.linspace(0, 2 * math.pi, n, endpoint=False)
    r = np.ones(m) * r
    P = (p[:, None] + r[:, None, None] * (np.cos(a)[None, :, None] * fr[:, None] * flat + np.sin(a)[None, :, None] * s[:, None])).reshape(-1, 3)
    N = unit((np.cos(a)[None, :, None] * fr[:, None] / flat + np.sin(a)[None, :, None] * s[:, None]).reshape(-1, 3))
    F = []
    for i in range(m if closed else m - 1):
        for j in range(n):
            x, y = i * n + j, i * n + (j + 1) % n
            X, Y = ((i + 1) % m) * n + j, ((i + 1) % m) * n + (j + 1) % n
            F += [(x, y, Y), (x, Y, X)]
    g = Geo(P, N, F)
    if closed:
        return g
    caps = []
    for i, k in ((0, -1), (m - 1, 1)):
        q = P[i * n:i * n + n]
        caps.append(Geo(np.concatenate([[p[i]], q]), np.tile(t[i] * k, (n + 1, 1)), [(0, 1 + j, 1 + (j + 1) % n) for j in range(n)]))
    return join([g] + caps)


def plate(poly, h=0.004, bevel=0.0, holes=(), fill=0.0):
    """flat shape cut from sheet: local xy outline, thickness h along z, front face at z = h with a chamfer.
    `fill`: spacing of extra points inside the face, for plates that get bent afterwards"""
    loops = [A(poly, float)] + [A(q, float) for q in holes]
    area = lambda q: 0.5 * np.sum(q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1])
    gs, ins = [], []
    for k, q in enumerate(loops):
        if (area(q) < 0) != (k > 0):
            q = q[::-1]
        d = unit(np.roll(q, -1, 0) - q)
        n = np.stack([d[:, 1], -d[:, 0]], -1)
        vn = unit(n + np.roll(n, 1, 0))
        sc = 1 / np.maximum(np.sum(vn * n, -1), 0.5)
        i_ = q - vn * (bevel * sc)[:, None]
        ins.append(i_)
        m = len(q)
        a, b = np.arange(m), (np.arange(m) + 1) % m
        for (p0, z0), (p1, z1), nz in (((q, 0), (q, h - bevel), 0.0), ((q, h - bevel), (i_, h), 1.0)):
            if z1 - z0 < 1e-7:
                continue
            Pq = np.concatenate([np.c_[p0[a], np.full(m, z0)], np.c_[p0[b], np.full(m, z0)], np.c_[p1[b], np.full(m, z1)], np.c_[p1[a], np.full(m, z1)]])
            sharp = np.sum(n * np.roll(n, 1, 0), -1) < 0.8
            na, nb = np.where(sharp[:, None], n, vn), np.where(np.roll(sharp, -1)[:, None], n, np.roll(vn, -1, 0))
            Nq = unit(np.concatenate([np.c_[x, np.full(m, nz)] for x in (na, nb, nb, na)]))
            gs.append(Geo(Pq, Nq, np.concatenate([np.stack([a, a + m, a + 2 * m], -1), np.stack([a, a + 2 * m, a + 3 * m], -1)])))
    if len(ins) == 1 and not fill:
        v = ins[0]
        tri = mathutils.geometry.tessellate_polygon([[mathutils.Vector((x, y, 0)) for x, y in v]])
    else:  # holes: triangulate everything, then drop what lies outside the outline or in a hole
        depth = lambda p: np.max([inside(p, ins[0])] + [-inside(p, q) for q in ins[1:]], 0)
        v, e, k = np.concatenate(ins), [], 0
        for q in ins:
            e += [(k + i, k + (i + 1) % len(q)) for i in range(len(q))]
            k += len(q)
        if fill:
            lo, hi = v.min(0), v.max(0)
            g = np.stack(np.meshgrid(np.arange(lo[0], hi[0], fill), np.arange(lo[1], hi[1], fill)), -1).reshape(-1, 2)
            v = np.concatenate([v, g[depth(g) < -fill * 0.35]])
        co, _, tri, *_ = mathutils.geometry.delaunay_2d_cdt([mathutils.Vector(p) for p in v], e, [], 0, 1e-7)
        v, tri = A([tuple(p) for p in co]), np.array([list(t) for t in tri])
        tri = tri[depth(v[tri].mean(1)) < 0]
    gs.append(Geo(np.c_[v, np.full(len(v), h)], np.tile([0, 0, 1.0], (len(v), 1)), tri))
    return join(gs)


def text(s, size, depth=0.002, spacing=1.0):
    """letters as a thin raised badge in the local xy plane, centred"""
    c = bpy.data.curves.new('t', 'FONT')
    c.body, c.size, c.extrude, c.align_x, c.align_y, c.space_character, c.resolution_u = s, size, depth / 2, 'CENTER', 'CENTER', spacing, 2
    o = bpy.data.objects.new('t', c)
    bpy.context.scene.collection.objects.link(o)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    P, N, F = [], [], []
    for f in me.polygons:
        k = len(P)
        for i in f.vertices:
            P.append(tuple(me.vertices[i].co))
            N.append(tuple(f.normal))
        F += [(k, k + i, k + i + 1) for i in range(1, len(f.vertices) - 1)]
    bpy.data.objects.remove(o)
    return Geo(P, N, F).move((0, 0, depth / 2))


def nets(D, lo, hi, h=0.012, ratio=1.0, fix=4):
    """skin of a soft shape, thinned to `ratio` of its triangles, normals exact"""
    lo, hi = A(lo, float), A(hi, float)
    n = np.maximum(np.ceil((hi - lo) / h).astype(int), 1) + 1
    ax = [lo[i] + np.arange(n[i]) * h for i in range(3)]
    G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    S = np.concatenate([D(G[i:i + 400000]) for i in range(0, len(G), 400000)]).reshape(n)
    s = S < 0
    acc, cnt = np.zeros(tuple(n - 1) + (3,)), np.zeros(tuple(n - 1))
    edges = []
    for a in range(3):
        sl0, sl1 = [slice(None)] * 3, [slice(None)] * 3
        sl0[a], sl1[a] = slice(0, -1), slice(1, None)
        I = np.argwhere(s[tuple(sl0)] != s[tuple(sl1)])
        J = I.copy()
        J[:, a] += 1
        v0, v1 = S[tuple(I.T)], S[tuple(J.T)]
        p = I.astype(float)
        p[:, a] += v0 / (v0 - v1)
        b, c = (a + 1) % 3, (a + 2) % 3
        for db in (0, -1):
            for dc in (0, -1):
                K = I.copy()
                K[:, b] += db
                K[:, c] += dc
                ok = ((K >= 0) & (K < n - 1)).all(1)
                np.add.at(acc, tuple(K[ok].T), p[ok])
                np.add.at(cnt, tuple(K[ok].T), 1)
        ok = (I[:, b] > 0) & (I[:, c] > 0) & (I[:, b] < n[b] - 1) & (I[:, c] < n[c] - 1)
        edges.append((a, I[ok]))
    idx = -np.ones(tuple(n - 1), int)
    m = cnt > 0
    idx[m] = np.arange(m.sum())
    P = acc[m] / cnt[m][:, None] * h + lo
    for _ in range(fix):
        g = grad(D, P)
        P = P - np.clip(D(P) / np.maximum(np.sum(g * g, -1), 0.2), -h, h)[:, None] * g
    F = []
    for a, I in edges:
        b, c = (a + 1) % 3, (a + 2) % 3
        q = []
        for db, dc in ((0, 0), (-1, 0), (-1, -1), (0, -1)):
            K = I.copy()
            K[:, b] += db
            K[:, c] += dc
            q.append(idx[tuple(K.T)])
        q = np.stack(q, -1)
        F += [q[:, [0, 1, 2]], q[:, [0, 2, 3]]]
    F = np.concatenate(F)
    if ratio < 1:
        P, F = thin(P, F, ratio)
        for _ in range(2):
            g = grad(D, P)
            P = P - np.clip(D(P) / np.maximum(np.sum(g * g, -1), 0.2), -h, h)[:, None] * g * 0.7
    return Geo(P, unit(grad(D, P)), F)


def thin(P, F, ratio):
    me = bpy.data.meshes.new('thin')
    # give Blender consistent faces first
    me.from_pydata([tuple(p) for p in P], [], [tuple(int(i) for i in f) for f in F])
    o = bpy.data.objects.new('thin', me)
    bpy.context.scene.collection.objects.link(o)
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    d = o.modifiers.new('d', 'DECIMATE')
    d.ratio = ratio
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    P2 = A([tuple(v.co) for v in e.vertices])
    F2 = A([tuple(p.vertices)[:3] for p in e.polygons] + [(p.vertices[0], p.vertices[2], p.vertices[3]) for p in e.polygons if len(p.vertices) == 4])
    bpy.data.objects.remove(o)
    return P2, F2


# ---- soft shapes for `nets`
def sd_box(P, c, h, r):
    q = np.abs(P - A(c)) - (A(h) - r)
    return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r


def sd_seg(P, a, b, r):
    a, b = A(a, float), A(b, float)
    e = b - a
    t = np.clip((P - a) @ e / (e @ e), 0, 1)
    return np.linalg.norm(P - a - t[:, None] * e, axis=-1) - r


# size in metres of one repeat of each surface texture
TILE = {'grain': (0.017, 200, 400), 'mat': (0.3, 2, 3), 'leather': (0.32, 6, 6), 'rib': (0.02, 100, 100), 'mech': (0.6, 1, 1), 'cloth': (0.22, 8, 8), 'cage': (0.6, 1, 1)}


def emit(name, items, scales=None):
    """items: [(Geo, material name)] -> one Blender object, ready for kit's baking, detail levels and export"""
    P, N, U, M, F, k = [], [], [], [], [], 0
    for g, mat in items:
        if not len(g.F):
            continue
        uv, p, n, f = g.uv, g.P, g.N, g.F
        if uv is None or mat in TILE:
            t = TILE.get(mat, (1, 1, 1))
            su, sv = (scales or {}).get(mat, t[1:])
            fn = np.abs(n[f].sum(1))
            ax = np.argmax(fn, 1)
            key = f * 3 + ax[:, None]
            ks, inv = np.unique(key, return_inverse=True)
            v, a = ks // 3, ks % 3
            p, n, f = p[v], n[v], inv.reshape(-1, 3)
            uv = np.where((a == 0)[:, None], p[:, [1, 2]], np.where((a == 1)[:, None], p[:, [0, 2]], p[:, [0, 1]])) / t[0] / A([su, sv])
        P.append(p)
        N.append(n)
        U.append(uv)
        M.append(np.full(len(p), float(MAT[mat])))
        F.append(f + k)
        k += len(p)
    P, N, U, M, F = (np.concatenate(x) for x in (P, N, U, M, F))
    flip = A([1, -1, 1])
    P, N = P * flip, unit(np.nan_to_num(N) * flip + 1e-9)
    e1, e2 = P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]
    cr = np.cross(e1, e2)
    F = F[np.linalg.norm(cr, axis=-1) > 1e-11]
    cr = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    w = np.sum(cr * N[F].sum(1), -1) < 0
    F[w] = F[w][:, [0, 2, 1]]
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(P))
    me.vertices.foreach_set('co', P.astype(np.float32).ravel())
    me.loops.add(len(F) * 3)
    me.loops.foreach_set('vertex_index', F.astype(np.int32).ravel())
    me.polygons.add(len(F))
    me.polygons.foreach_set('loop_start', np.arange(0, len(F) * 3, 3, dtype=np.int32))
    me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
    me.update(calc_edges=True)
    lay = me.uv_layers.new(name='UVMap')
    lay.data.foreach_set('uv', U[F.ravel()].astype(np.float32).ravel())
    a = me.attributes.new('_mat', 'FLOAT', 'POINT')
    a.data.foreach_set('value', M.astype(np.float32))
    me.normals_split_custom_set_from_vertices([tuple(q) for q in N])
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o
