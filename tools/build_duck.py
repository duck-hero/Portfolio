"""Sculpts Duck Hero from signed distance fields and exports public/models/duck.glb.

Run:  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/build_duck.py -- [--preview out.png]
Blender axes: Z up, the duck faces -Y. Feet at z=0, crest tip at about z=2.8.
Arms are modelled straight out (T-pose); src/three/Duck.tsx skins and poses them.
"""
import bpy, sys, os, math
import numpy as np
import openvdb as vdb
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []

# ---------- SDF helpers (P is a tuple of x, y, z arrays) ----------
def length(*a): return np.sqrt(sum(v * v for v in a))
def ell(P, c, r):
    x, y, z = ((P[i] - c[i]) for i in range(3))
    k0 = length(x / r[0], y / r[1], z / r[2])
    k1 = length(x / r[0] ** 2, y / r[1] ** 2, z / r[2] ** 2)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-6)
def cone(P, a, b, ra, rb):
    """Capsule whose radius goes from ra to rb."""
    pa = [P[i] - a[i] for i in range(3)]; ba = [b[i] - a[i] for i in range(3)]
    h = np.clip(sum(p * q for p, q in zip(pa, ba)) / sum(q * q for q in ba), 0, 1)
    return length(*[p - q * h for p, q in zip(pa, ba)]) - (ra + (rb - ra) * h)
def box(P, c, h, r):
    q = [np.abs(P[i] - c[i]) - (h[i] - r) for i in range(3)]
    return length(*[np.maximum(v, 0) for v in q]) + np.minimum(np.maximum.reduce(q), 0) - r
def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25
def smax(a, b, k): return -smin(-a, -b, k)
def chain(P, pts, k=0.04):
    d = None
    for (a, ra), (b, rb) in zip(pts[:-1], pts[1:]):
        c = cone(P, a, b, ra, rb); d = c if d is None else smin(d, c, k)
    return d
def horn(P, pts, k=0.02, n=4):
    """Curved tapering feather: resamples control points so no joint shows."""
    q = [np.array([*a, r], float) for a, r in pts]; q = [2 * q[0] - q[1]] + q + [2 * q[-1] - q[-2]]; s = []
    for i in range(1, len(q) - 2):
        a, b, c, d = q[i - 1:i + 3]
        for t in np.linspace(0, 1, n, endpoint=False):
            s.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    s.append(q[-2]); return chain(P, [((v[0], v[1], v[2]), max(v[3], .004)) for v in s], k)
def poly2(u, v, pts):
    """Exact signed distance to a 2D polygon."""
    d = np.full(u.shape, 1e9); s = np.ones(u.shape); n = len(pts)
    for i in range(n):
        ax, ay = pts[i]; bx, by = pts[i - 1]
        ex, ey = bx - ax, by - ay; wx, wy = u - ax, v - ay
        t = np.clip((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1)
        d = np.minimum(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2)
        c1, c2, c3 = v >= ay, v < by, ex * wy > ey * wx
        s = np.where((c1 & c2 & c3) | (~c1 & ~c2 & ~c3), -s, s)
    return s * np.sqrt(d)
def spline(pts, n=10):
    """Closed Catmull-Rom so drawn outlines come out round."""
    out = []; m = len(pts); p = [np.array(q, float) for q in pts]
    for i in range(m):
        a, b, c, d = p[i - 1], p[i], p[(i + 1) % m], p[(i + 2) % m]
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    return out
def mx(P): return (np.abs(P[0]), P[1], P[2])

# ---------- Body parts ----------
def head(P):
    M = mx(P)
    d = ell(P, (0, 0.02, 2.02), (0.445, 0.45, 0.46))
    d = smin(d, ell(P, (0, 0.03, 1.78), (0.535, 0.49, 0.37)), 0.22)
    d = smin(d, ell(M, (0.30, -0.18, 1.70), (0.24, 0.24, 0.20)), 0.14)          # cheeks
    d = smin(d, ell(P, (0, 0.02, 1.47), (0.24, 0.24, 0.16)), 0.10)               # neck
    F = (P[0] * 1.35, P[1], P[2])                                                # feathers are flat sideways
    d = smin(d, horn(F, [((.02, .06, 2.32), .24), ((.03, .13, 2.52), .185), ((.02, .10, 2.70), .125), ((-.02, -.02, 2.83), .065), ((-.05, -.19, 2.86), .006)]), 0.12)
    d = smin(d, horn(F, [((-.05, -.10, 2.36), .15), ((-.09, -.17, 2.50), .10), ((-.13, -.27, 2.585), .050), ((-.16, -.39, 2.58), .005)]), 0.09)
    d = smin(d, horn(F, [((.05, .27, 2.26), .16), ((.08, .39, 2.42), .10), ((.10, .43, 2.55), .052), ((.11, .39, 2.67), .005)]), 0.10)
    d = smin(d, horn(M, [((.38, .22, 1.88), .12), ((.50, .35, 1.89), .068), ((.58, .50, 1.97), .005)]), 0.09)
    d = smin(d, horn(M, [((.38, .22, 1.70), .13), ((.50, .37, 1.68), .072), ((.59, .54, 1.73), .005)]), 0.09)
    d = smin(d, horn(M, [((.14, .36, 1.62), .12), ((.17, .50, 1.58), .065), ((.20, .65, 1.63), .005)]), 0.09)
    g = np.sin(P[0] * 62 + np.sin(P[2] * 9) * 1.6) * np.exp(-((P[2] - 2.27) / .13) ** 2) * (P[1] < .2)
    return d + g * 0.0035                                                         # combed grooves on the forehead
def brows(P):
    M = mx(P)
    o = spline([(.075, 1.985), (.10, 2.055), (.20, 2.115), (.31, 2.215), (.40, 2.33), (.415, 2.20), (.36, 2.09), (.26, 2.005), (.15, 1.955)])
    return smax(smax(poly2(M[0], M[2], o), np.abs(head(P)) - 0.05, 0.05), P[1] + 0.02, 0.02)
def glasses(P):
    u = np.arctan2(np.abs(P[0]), -(P[1] - 0.06)) * 0.50
    o = spline([(-.10, 1.905), (.0, 1.90), (.10, 1.905), (.22, 1.95), (.37, 2.015), (.545, 2.10), (.60, 1.985), (.565, 1.845), (.47, 1.735), (.33, 1.695), (.20, 1.715), (.11, 1.79), (.0, 1.825), (-.11, 1.79)])
    s = ell(P, (0, 0.06, 1.86), (0.560, 0.585, 0.70))
    return smax(smax(poly2(u, P[2], o), np.abs(s) - 0.032, 0.035), P[1] - 0.10, 0.02)
def bill_top(P):
    M = mx(P)
    B = (P[0], P[1], P[2] - 0.055 * np.clip((-P[1] - 0.66) / .3, 0, 1) ** 2)       # tip curls up
    d = ell(P, (0, -0.44, 1.67), (0.34, 0.21, 0.14))
    d = smin(d, ell(B, (0, -0.69, 1.612), (0.300, 0.275, 0.084)), 0.12)
    d = smin(d, cone(P, (0, -0.43, 1.775), (0, -0.78, 1.65), 0.115, 0.065), 0.10)
    d = smin(d, horn(M, [((.17, -.60, 1.600), .070), ((.30, -.47, 1.625), .078), ((.385, -.35, 1.69), .070), ((.43, -.26, 1.77), .035)]), 0.06)
    return smax(d, -ell(M, (0.080, -0.690, 1.752), (0.027, 0.046, 0.032)), 0.02)
def bill_low(P):
    B = (P[0], P[1], P[2] - 0.04 * np.clip((-P[1] - 0.6) / .3, 0, 1) ** 2)
    d = ell(B, (0, -0.60, 1.530), (0.225, 0.235, 0.062))
    return smin(d, ell(P, (0, -0.42, 1.545), (0.29, 0.19, 0.095)), 0.09)
def torso_raw(P):
    M = mx(P)
    d = ell(P, (0, 0.02, 1.17), (0.40, 0.285, 0.28))
    d = smin(d, ell(P, (0, 0.02, 0.88), (0.325, 0.275, 0.26)), 0.16)
    d = smin(d, ell(M, (0.27, 0.02, 1.27), (0.165, 0.175, 0.15)), 0.10)
    return d
def torso(P):
    M = mx(P); raw = torso_raw(P); d = raw
    def plate(o, h, k, top=0.0):
        return smax(smax(poly2(M[0], P[2], o), raw - h, k), P[1] + 0.02, 0.02)
    pec = [(.012, 1.285), (.10, 1.325), (.24, 1.325), (.325, 1.25), (.315, 1.135), (.22, 1.075), (.10, 1.065), (.012, 1.085)]
    d = smin(d, plate(pec, 0.034, 0.055), 0.012)
    for z, w, t in ((1.045, .175, .076), (0.950, .160, .074), (0.858, .142, .070)):
        o = [(.010, z - .030), (w, z + .012), (w - .012, z - t + .014), (.010, z - t - .026)]
        d = smin(d, plate(o, 0.026, 0.036), 0.008)
    for z0, x0, x1 in ((1.03, .222, .300), (.94, .205, .285), (.85, .188, .275)):       # flank plates
        o = [(x0, z0 + .012), (x1, z0 + .040), (x1, z0 - .030), (x0 - .008, z0 - .058)]
        d = smin(d, plate(o, 0.020, 0.030), 0.008)
    spine = horn(P, [((0, .33, 1.30), .018), ((0, .325, 1.10), .018), ((0, .32, .90), .018), ((0, .32, .76), .018)])
    d = smax(d, -spine, 0.03)
    r = length(P[1], P[2] - 1.24)                                                          # sleeve
    d = smin(d, smax(np.abs(r - .150) - .021, np.abs(np.abs(P[0]) - .345) - .095, .018), 0.03)
    d = smax(d, -smax(r - .131, .33 - np.abs(P[0]), .01), 0.012)
    d = smax(d, -(cone(P, (0, 0.0, 1.38), (0, 0.0, 1.7), 0.20, 0.24)), 0.03)
    return smax(d, 0.735 - P[2], 0.02)
def shorts(P):
    M = mx(P)
    d = ell(P, (0, 0.03, 0.66), (0.345, 0.30, 0.20))
    d = smin(d, cone(M, (0.165, 0.01, 0.60), (0.18, 0.0, 0.46), 0.165, 0.150), 0.09)
    d = smax(d, 0.415 - P[2], 0.03)
    return smax(d, P[2] - 0.80, 0.03)
def belt(P):
    M = mx(P)
    q = ell(P, (0, 0.025, 0.755), (0.352, 0.302, 0.60))
    d = smax(np.abs(q) - 0.032, np.abs(P[2] - 0.745) - 0.055, 0.025)
    d = smin(d, box(M, (0.215, -0.265, 0.735), (0.072, 0.055, 0.070), 0.022), 0.008)
    return smin(d, box(M, (0.352, -0.03, 0.735), (0.045, 0.075, 0.075), 0.022), 0.008)
def buckle(P):
    d = box(P, (0, -0.305, 0.745), (0.092, 0.034, 0.074), 0.024)
    return smax(d, -box(P, (0, -0.345, 0.745), (0.055, 0.022, 0.038), 0.014), 0.012)
def collar(P):
    a = np.arctan2(P[0], -P[1])
    drop = 0.055 * np.exp(-(a / .55) ** 2)
    R = length(P[0] / 1.10, P[1] - 0.015)
    ring = length(R - 0.262 - 0.012 * np.sin(a * 9), (P[2] - (1.395 - drop)) * 0.92) - 0.070
    d = smin(ring, ell(P, (0, -0.275, 1.305), (0.075, 0.05, 0.085)), 0.05)
    return smin(d, ell(mx(P), (0.20, 0.13, 1.375), (0.15, 0.13, 0.075)), 0.08)
def leg(P):   return cone(P, (0.178, 0.0, 0.52), (0.180, 0.0, 0.20), 0.110, 0.096)
def boot(P):
    d = ell(P, (0.19, -0.13, 0.135), (0.158, 0.235, 0.125))
    d = smin(d, cone(P, (0.183, 0.03, 0.13), (0.182, 0.0, 0.245), 0.130, 0.122), 0.08)
    cuff = length(length(P[0] - 0.181, P[1]) - 0.118, (P[2] - 0.285)) - 0.040
    d = smax(d, -cone(P, (0.181, 0, 0.30), (0.181, 0, 0.6), 0.09, 0.1), 0.02)
    return smax(smin(d, cuff, 0.018), 0.045 - P[2], 0.02)
def sole(P):
    q = np.minimum(length((P[0] - 0.19) / 0.178, (P[1] + 0.13) / 0.257) - 1, length((P[0] - 0.184) / 0.150, (P[1] - 0.03) / 0.150) - 1) * 0.17
    s = smin(q, length(P[0] - 0.187, P[1] + 0.03) - 0.150, 0.06)
    return smax(s, np.abs(P[2] - 0.035) - 0.035, 0.02)
def arm(P):
    d = horn(P, [((.27, 0, 1.24), .128), ((.46, 0, 1.24), .132), ((.66, 0, 1.24), .118), ((.84, 0, 1.24), .130), ((.98, 0, 1.24), .122), ((1.08, 0, 1.24), .108)], 0.05)
    d = smin(d, ell(P, (1.165, -0.005, 1.24), (0.160, 0.158, 0.112)), 0.06)       # palm, faces down (-z)
    for y, l, r in ((-0.104, .185, .063), (0.0, .225, .067), (0.102, .175, .061)):
        d = smin(d, horn(P, [((1.19, y * .95, 1.248), r), ((1.22 + l * .5, y * 1.2, 1.242), r), ((1.22 + l, y * 1.36, 1.215), r * .80)]), 0.026)
    d = smin(d, horn(P, [((1.09, -.085, 1.23), .072), ((1.155, -.205, 1.212), .066), ((1.215, -.285, 1.20), .050)]), 0.040)
    d = smin(d, horn(P, [((.66, .07, 1.24), .075), ((.665, .160, 1.25), .042), ((.64, .235, 1.275), .005)]), 0.05)            # elbow feathers
    return smin(d, horn(P, [((.79, .07, 1.23), .072), ((.795, .165, 1.225), .038), ((.775, .235, 1.24), .005)]), 0.05)

C = {"yellow": (1.0, .66, .03), "orange": (1.0, .27, .02), "glass": (.01, .012, .018), "teal": (.01, .32, .36), "tealdark": (.008, .20, .25),
     "black": (.016, .017, .022), "gold": (1.0, .55, .03), "red": (.60, .012, .03)}
#        name        fn        material   voxel  bounds (min, max)                                 triangles
PARTS = [("Head",    head,     "yellow",  .0115, ((-.74, -.60, 1.28), (.74, .80, 2.98)),          15000),
         ("Brows",   brows,    "orange",  .0070, ((-.50, -.58, 1.90), (.50, .06, 2.40)),           2600),
         ("Glasses", glasses,  "glass",   .0070, ((-.66, -.64, 1.62), (.66, .18, 2.18)),           6000),
         ("BillTop", bill_top, "orange",  .0085, ((-.52, -1.06, 1.46), (.52, -.12, 2.00)),         6000),
         ("BillLow", bill_low, "orange",  .0090, ((-.38, -.92, 1.40), (.38, -.16, 1.68)),          2200),
         ("Torso",   torso,    "teal",    .0085, ((-.52, -.40, .68), (.52, .40, 1.50)),           12000),
         ("Shorts",  shorts,   "tealdark",.0110, ((-.44, -.36, .36), (.44, .42, .84)),             3600),
         ("Belt",    belt,     "black",   .0080, ((-.46, -.40, .62), (.46, .40, .86)),             5200),
         ("Buckle",  buckle,   "gold",    .0055, ((-.13, -.37, .64), (.13, -.24, .85)),            1400),
         ("Collar",  collar,   "red",     .0095, ((-.46, -.42, 1.16), (.46, .42, 1.52)),           4600),
         ("Leg",     leg,      "yellow",  .0110, ((.02, -.16, .06), (.34, .16, .68)),               700),
         ("Boot",    boot,     "red",     .0085, ((-.02, -.42, .0), (.40, .20, .37)),              3600),
         ("Sole",    sole,     "black",   .0075, ((-.04, -.44, -.03), (.42, .24, .11)),            1300),
         ("Arm",     arm,      "yellow",  .0085, ((.10, -.38, 1.04), (1.56, .30, 1.44)),           9000)]

# ---------- Banh mi op la, the prop for the Perfect Breakfast project ----------
def loaf(P):
    d = ell(P, (0, 0, 0), (.86, .30, .235))
    d = smin(d, ell(P, (0, 0, .02), (.70, .315, .20)), .1)
    for i in range(-2, 3):
        a = (i * .25 - .10, -.13, .26 - abs(i) * .022); b = (i * .25 + .12, .13, .26 - abs(i) * .022)
        d = smax(d, -cone(P, a, b, .042, .042), .045)
    return d
def rot(P, a, y0, z0):
    c, s_ = math.cos(a), math.sin(a); y, z = P[1] - y0, P[2] - z0
    return (P[0], c * y + s_ * z + y0, -s_ * y + c * z + z0)
def bun_top(P):
    Q = rot((P[0], P[1], P[2] - .075), .34, .28, 0); return smax(loaf(Q), .015 - Q[2], .035)
def bun_low(P): return smax(loaf(P), P[2] + .030, .035)
def lettuce(P):
    w = .034 * np.sin(P[0] * 19) + .022 * np.sin(P[0] * 33 + P[1] * 12)
    e = np.maximum(np.abs(P[0]) / .80, np.abs(P[1] + .10) / .30)
    q = ell((P[0], P[1] + .10, P[2]), (0, 0, 0), (.84, .33 + .0, 1.0))
    return smax(q, np.abs(P[2] - .012 - w * np.clip(-P[1] * 3.2, 0, 1)) - .018, .02)
def ham(P):
    d = None
    for i in range(4):
        c = ell(P, (-.50 + i * .33, -.10 - .02 * (i % 2), .065 + .012 * (i % 2)), (.215, .245, .030)); d = c if d is None else np.minimum(d, c)
    return d
def egg(P):
    z = P[2] + np.clip(-P[1] - .22, 0, 1) * .75
    d = ell((P[0], P[1], z), (.02, -.20, .118), (.27, .22, .034))
    return smin(d, ell((P[0], P[1], z), (.21, -.25, .116), (.15, .15, .030)), .06)
def yolk(P): return ell(P, (.03, -.245, .135), (.115, .110, .085))
def chili(P): return smin(horn(P, [((-.60, -.24, .10), .030), ((-.46, -.32, .12), .034), ((-.32, -.31, .13), .024), ((-.24, -.27, .15), .004)]), horn(P, [((.42, -.27, .11), .028), ((.54, -.32, .12), .032), ((.66, -.27, .12), .004)]), .01)
def carrot(P):
    d = None
    for i, (x, y, a) in enumerate(((-.66, -.18, .2), (-.52, -.21, -.3), (-.20, -.30, .15), (.40, -.22, -.2), (.60, -.18, .35))):
        c = cone(P, (x - .12, y - a * .2, .085), (x + .12, y + a * .2, .10), .021, .021); d = c if d is None else np.minimum(d, c)
    return d
C.update(crust=(.78, .36, .08), lettuce=(.16, .50, .05), ham=(.90, .30, .28), eggwhite=(.95, .93, .86), yolk=(1.0, .50, .02), chili=(.72, .02, .02), carrot=(1.0, .33, .03))
BM = [("BunTop", bun_top, "crust", .0105, ((-.98, -.42, -.12), (.98, .46, .62)), 9000), ("BunLow", bun_low, "crust", .0115, ((-.98, -.42, -.34), (.98, .42, .06)), 4000),
      ("Lettuce", lettuce, "lettuce", .0090, ((-.92, -.50, -.10), (.92, .30, .13)), 7000), ("Ham", ham, "ham", .0095, ((-.80, -.44, .0), (.80, .22, .15)), 3000),
      ("Egg", egg, "eggwhite", .0090, ((-.34, -.50, -.16), (.44, .10, .20)), 2600), ("Yolk", yolk, "yolk", .0090, ((-.12, -.40, .02), (.18, -.10, .25)), 900),
      ("Chili", chili, "chili", .0080, ((-.68, -.40, .02), (.72, -.16, .20)), 1400), ("Carrot", carrot, "carrot", .0080, ((-.86, -.36, .02), (.80, -.08, .16)), 1600)]
SET = ARGS[ARGS.index("--set") + 1] if "--set" in ARGS else "duck"

def material(name):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = (*C[name], 1)
    b.inputs["Roughness"].default_value = {"glass": .08, "gold": .25, "teal": .38, "red": .42}.get(name, .5)
    m.diffuse_color = (*C[name], 1)
    return m

def trilinear(g, q):
    q = np.clip(q, 0, np.array(g.shape) - 1.001); i = q.astype(int); f = q - i; out = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = np.where(a, f[:, 0], 1 - f[:, 0]) * np.where(b, f[:, 1], 1 - f[:, 1]) * np.where(c, f[:, 2], 1 - f[:, 2])
                out = out + w * g[i[:, 0] + a, i[:, 1] + b, i[:, 2] + c]
    return out

def build(name, fn, mat, h, bounds, tris):
    lo = np.array(bounds[0]); n = np.ceil((np.array(bounds[1]) - lo) / h).astype(int) + 1
    ax = [np.arange(n[i], dtype=np.float64) * h + lo[i] for i in range(3)]
    f = fn(np.meshgrid(*ax, indexing="ij"))
    edge = min(f[0].min(), f[-1].min(), f[:, 0].min(), f[:, -1].min(), f[:, :, 0].min(), f[:, :, -1].min())
    if edge < 0: print("WARN open at bounds:", name, round(float(edge), 3))
    g = vdb.FloatGrid(background=1.0); g.copyFromArray(np.clip(f / h, -4, 4).astype(np.float32))
    pts, quads = g.convertToQuads(isovalue=0.0)
    me = bpy.data.meshes.new(name); me.from_pydata((pts * h + lo).tolist(), [], quads[:, ::-1].tolist()); me.update()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    cur = len(quads) * 2
    if cur > tris:
        m = ob.modifiers.new("d", "DECIMATE"); m.ratio = tris / cur
        me2 = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        ob.modifiers.clear(); ob.data = me2; bpy.data.meshes.remove(me); me = me2; me.name = name
    # normals straight from the field, so the low-poly mesh still shades like the sculpt
    co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get("co", co); q = (co.reshape(-1, 3) - lo) / h
    N = np.stack([trilinear(a, q) for a in np.gradient(f)], 1); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    fn_ = np.empty(len(me.vertices) * 3); me.vertices.foreach_get("normal", fn_); flip = (N * fn_.reshape(-1, 3)).sum(1).mean() < 0
    if flip: me.flip_normals()
    me.shade_smooth(); me.normals_split_custom_set_from_vertices(N.tolist())
    me.materials.append(material(mat))
    print(f"{name}: {len(me.polygons)} faces")
    return ob

bpy.ops.wm.read_factory_settings(use_empty=True)
only = ARGS[ARGS.index("--only") + 1].split(",") if "--only" in ARGS else None
obs = {p[0]: build(*p) for p in {"duck": PARTS, "banhmi": BM}[SET] if not only or p[0] in only}

out = os.path.join(ROOT, "public", "models", SET + ".glb")
if "--no-export" not in ARGS:
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_yup=True, export_apply=False, export_materials="PLACEHOLDER", export_texcoords=False, export_animations=False)
    print("GLB", os.path.getsize(out) // 1024, "KB")

# ---------- Turntable preview ----------
if "--preview" in ARGS:
    sc = bpy.context.scene
    for n in ("Leg", "Boot", "Sole", "Arm"):
        if n in obs:
            c = obs[n].copy(); sc.collection.objects.link(c); c.scale.x = -1
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.55, .62, .72, 1); w.node_tree.nodes["Background"].inputs[1].default_value = .55
    for loc, e, s in (((-3, -4, 5), 420, 2.5), ((4, -2, 2.5), 160, 3), ((1.5, 4, 4), 380, 2)):
        l = bpy.data.lights.new("l", "AREA"); l.energy = e; l.size = s; o = bpy.data.objects.new("l", l); o.location = loc
        o.rotation_euler = (Vector((0, 0, 1.4)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler(); sc.collection.objects.link(o)
    cam = bpy.data.cameras.new("c"); cam.lens = 70; co = bpy.data.objects.new("c", cam); sc.collection.objects.link(co); sc.camera = co
    sc.render.engine = "BLENDER_EEVEE"; sc.view_settings.view_transform = "Standard"; sc.eevee.taa_render_samples = 16
    sc.render.resolution_x = 620; sc.render.resolution_y = 760
    base = ARGS[ARGS.index("--preview") + 1]
    tgt, dist = Vector((0, 0, 1.42)), 7.6
    if SET == "banhmi": tgt, dist = Vector((0, 0, .1)), 5.6
    if "--close" in ARGS: tgt, dist = Vector((0, -.1, 1.98)), 3.9
    for i, a in enumerate((0, 38, 90, 180)):
        r = math.radians(a); co.location = tgt + Vector((-math.sin(r) * dist, -math.cos(r) * dist, .35)); co.rotation_euler = (tgt - co.location).to_track_quat("-Z", "Y").to_euler()
        sc.render.filepath = f"{base}_{i}.png"; bpy.ops.render.render(write_still=True)
