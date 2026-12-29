"""ปั้นและเรนเดอร์ของขวัญ 3 มิติด้วย Blender เป็นเฟรม PNG โปร่งใส

    pip install bpy==5.3.1 pillow      (ต้องใช้ Python 3.13)
    python art/render_gifts.py <โฟลเดอร์ปลายทาง> [ชื่อของขวัญ ...] [--still] [--size 480] [--samples 40]
"""
import argparse
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

FRAMES = 24
TAU = math.tau


# ---------- วัสดุ ----------
def mat(name, color, metallic=0.0, rough=0.3, coat=0.0, glass=0.0, sss=0.0, glow=0.0, sheen=0.0, ior=1.45, ramp=None, alpha=1.0):
    """ramp = (แกน, [(ตำแหน่ง, สี), ...]) ไล่สีตามพิกัดของวัตถุ"""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    b = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metallic
    b.inputs["Roughness"].default_value = rough
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = 0.04
    b.inputs["Transmission Weight"].default_value = glass
    b.inputs["Subsurface Weight"].default_value = sss
    b.inputs["Subsurface Radius"].default_value = (0.3, 0.1, 0.05)
    b.inputs["Sheen Weight"].default_value = sheen
    b.inputs["IOR"].default_value = ior
    b.inputs["Alpha"].default_value = alpha
    if glow:
        b.inputs["Emission Color"].default_value = (*color, 1)
        b.inputs["Emission Strength"].default_value = glow
    if ramp:
        axis, stops = ramp
        coord = nodes.new("ShaderNodeTexCoord")
        split = nodes.new("ShaderNodeSeparateXYZ")
        r = nodes.new("ShaderNodeValToRGB")
        lo, hi = stops[0][0], stops[-1][0]
        fit = nodes.new("ShaderNodeMapRange")
        fit.inputs["From Min"].default_value, fit.inputs["From Max"].default_value = lo, hi
        links.new(coord.outputs["Object"], split.inputs[0])
        links.new(split.outputs[axis], fit.inputs["Value"])
        links.new(fit.outputs["Result"], r.inputs["Fac"])
        while len(r.color_ramp.elements) < len(stops):
            r.color_ramp.elements.new(0.5)
        for e, (at, c) in zip(r.color_ramp.elements, stops):
            e.position = (at - lo) / (hi - lo)
            e.color = (*c, 1)
        links.new(r.outputs["Color"], b.inputs["Base Color"])
        if glow:
            links.new(r.outputs["Color"], b.inputs["Emission Color"])
    return m


gold = lambda: mat("gold", (1.0, 0.65, 0.19), metallic=1, rough=0.19)
chrome = lambda: mat("chrome", (0.9, 0.92, 0.96), metallic=1, rough=0.1)


# ---------- รูปทรง ----------
def add(name, verts, faces, material, parent, smooth=True, subsurf=0, solid=0.0, bevel=0.0):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.validate()
    mesh.materials.append(material)
    if smooth:
        mesh.shade_smooth()
    o = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(o)
    o.parent = parent
    if solid:
        s = o.modifiers.new("solid", "SOLIDIFY")
        s.thickness, s.offset = solid, 0
    if bevel:
        v = o.modifiers.new("bevel", "BEVEL")
        v.width, v.segments, v.limit_method = bevel, 5, "ANGLE"
        o.modifiers.new("normals", "WEIGHTED_NORMAL")
    if subsurf:
        s = o.modifiers.new("sub", "SUBSURF")
        s.levels = s.render_levels = subsurf
    return o


def empty(parent=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    o = bpy.data.objects.new("empty", None)
    bpy.context.collection.objects.link(o)
    o.parent, o.location, o.rotation_euler = parent, loc, rot
    return o


def grid(name, f, nu, nv, material, parent, wrap=False, **kw):
    """พื้นผิวจากฟังก์ชัน f(u, v) โดย u และ v อยู่ใน 0 ถึง 1"""
    cols = nu if wrap else nu + 1
    verts = [f(i / nu, j / nv) for j in range(nv + 1) for i in range(cols)]
    faces = [(j * cols + i, j * cols + (i + 1) % cols, (j + 1) * cols + (i + 1) % cols, (j + 1) * cols + i) for j in range(nv) for i in range(nu)]
    return add(name, verts, faces, material, parent, **kw)


def smooth_path(points, steps):
    """เส้นโค้ง Catmull-Rom ผ่านทุกจุด"""
    p = [Vector(q) for q in points]
    p = [2 * p[0] - p[1], *p, 2 * p[-1] - p[-2]]
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1 : i + 3]
        for s in range(steps):
            t = s / steps
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3))
    return [*out, p[-2]]


def lathe(name, profile, material, parent, steps=8, seg=96, **kw):
    """หมุนเส้น (รัศมี, สูง) รอบแกน Z steps=0 คือไม่ทำให้โค้ง"""
    pts = [(max(0.0, q[0]), q[1]) for q in (smooth_path([(r, z, 0) for r, z in profile], steps) if steps else profile)]
    n = len(pts) - 1

    def f(u, v):
        r, z = pts[round(v * n)]
        return (r * math.cos(u * TAU), r * math.sin(u * TAU), z)

    return grid(name, f, seg, n, material, parent, wrap=True, **kw)


def tube(name, points, radius, material, parent, steps=12, seg=16):
    path = smooth_path(points, steps) if steps else [Vector(p) for p in points]
    n = len(path) - 1
    side = None
    rings = []
    for i, p in enumerate(path):
        d = (path[min(n, i + 1)] - path[max(0, i - 1)]).normalized()
        side = (side - d * side.dot(d)).normalized() if side else d.orthogonal().normalized()
        up = d.cross(side)
        r = radius(i / n) if callable(radius) else radius
        rings.append([p + (side * math.cos(k / seg * TAU) + up * math.sin(k / seg * TAU)) * r for k in range(seg)])
    verts = [v for ring in rings for v in ring]
    faces = [(j * seg + i, j * seg + (i + 1) % seg, (j + 1) * seg + (i + 1) % seg, (j + 1) * seg + i) for j in range(n) for i in range(seg)]
    faces += [tuple(range(seg))[::-1], tuple(n * seg + i for i in range(seg))]
    return add(name, verts, faces, material, parent)


def ball(name, loc, scale, material, parent, seg=48):
    s = scale if isinstance(scale, tuple) else (scale,) * 3

    def f(u, v):
        a, b = u * TAU, v * math.pi
        return (math.sin(b) * math.cos(a) * s[0], math.sin(b) * math.sin(a) * s[1], -math.cos(b) * s[2])

    o = grid(name, f, seg, seg // 2, material, parent, wrap=True)
    o.location = loc
    return o


def torus(name, loc, big, small, material, parent, rot=(0, 0, 0), seg=72):
    def f(u, v):
        a, b = u * TAU, v * TAU
        r = big + small * math.cos(b)
        return (r * math.cos(a), r * math.sin(a), small * math.sin(b))

    o = grid(name, f, seg, 20, material, parent, wrap=True)
    o.location, o.rotation_euler = loc, rot
    return o


def box(name, loc, size, material, parent, bevel=0.05, rot=(0, 0, 0)):
    x, y, z = (s / 2 for s in size)
    v = [(i, j, k) for i in (-x, x) for j in (-y, y) for k in (-z, z)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    o = add(name, v, f, material, parent, bevel=bevel)
    o.location, o.rotation_euler = loc, rot
    return o


def slab(name, outline, width, material, parent, bevel=0.05, y=0.0):
    """ดันรูปด้านข้าง (x, z) ให้หนาตามแกน Y"""
    n = len(outline)
    v = [(x, y - width / 2, z) for x, z in outline] + [(x, y + width / 2, z) for x, z in outline]
    f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
    return add(name, v, f, material, parent, bevel=bevel)


def gem(name, loc, size, material, parent, outward, sides=8):
    """เพชรเจียระไน หน้าโต๊ะหันไปทาง outward"""
    rings = [(0.55, 0.38), (1.0, 0.0), (0.0, -0.7)]
    v = [(r * math.cos((i + (k % 2) / 2) / sides * TAU) * size, r * math.sin((i + (k % 2) / 2) / sides * TAU) * size, z * size) for k, (r, z) in enumerate(rings[:2]) for i in range(sides)]
    v.append((0, 0, rings[2][1] * size))
    f = [tuple(range(sides))]
    for i in range(sides):
        j = (i + 1) % sides
        f += [(i, sides + i, j), (j, sides + i, sides + j), (sides + i, 2 * sides, sides + j)]
    o = add(name, v, f, material, parent, smooth=False)
    o.location = loc
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Vector(outward).to_track_quat("Z", "Y")
    return o


def leaf(parent, material, loc, rot, length=1.0, width=0.38, bend=0.35):
    def f(u, v):
        w = width * math.sin(math.pi * min(1, v * 0.98 + 0.01)) ** 0.8 * (1 - 0.35 * v)
        x = (u - 0.5) * 2 * w
        ripple = 0.025 * math.sin(v * 40) * abs(u - 0.5) * 2
        return (x, v * length, abs(x) * 0.45 - bend * v * v + ripple)

    o = grid("leaf", f, 12, 28, material, parent, solid=0.02, subsurf=1)
    o.location, o.rotation_euler = loc, rot
    return o


# ---------- ของขวัญ แต่ละฟังก์ชันคืน (ฟังก์ชันขยับตามเวลา 0-1, ความสูงของภาพ) ----------
def rose(root):
    red = mat("petal", (0.5, 0.002, 0.014), rough=0.42, sss=0.05, sheen=0.12, coat=0.2)
    green = mat("stem", (0.03, 0.2, 0.035), rough=0.35, coat=0.3)
    head = empty(root, (0, 0, 0.45), (0.62, 0.1, 0))
    rnd = random.Random(4)
    layers = [(3, 0.12, 1.02, 0.0, 1.5), (3, 0.22, 1.06, 0.02, 1.3), (4, 0.34, 1.06, 0.06, 1.05), (5, 0.47, 1.0, 0.14, 0.9), (5, 0.6, 0.92, 0.27, 0.86), (6, 0.7, 0.76, 0.44, 0.74)]
    for k, (count, radius, height, open_, half) in enumerate(layers):
        for i in range(count):
            at = (i + 0.5 * (k % 2) + rnd.uniform(-0.06, 0.06)) / count * TAU
            tall = height * rnd.uniform(0.95, 1.05)

            def f(u, v, at=at, tall=tall, radius=radius, open_=open_, half=half):
                s = u * 2 - 1
                r = radius * math.sin(min(1, v * 1.25) * math.pi / 2) ** 0.7 * (1 + 0.16 * s) + open_ * v**3.5
                z = tall * v * (1 - 0.2 * abs(s) ** 2.6) - open_ * 0.75 * max(0, v - 0.55) ** 1.5
                a = at + s * half * (0.55 + 0.45 * math.sin(v * math.pi * 0.62))
                return (r * math.cos(a), r * math.sin(a), z - 0.35)

            grid("petal", f, 14, 14, red, head, solid=0.022, subsurf=1)
    for i in range(5):
        a = i / 5 * TAU + 0.3
        leaf(head, green, (0.12 * math.cos(a), 0.12 * math.sin(a), -0.36), (-0.35, 0, a - math.pi / 2), 0.62, 0.13, 0.12)
    ball("hip", (0, 0, -0.38), (0.17, 0.17, 0.14), green, head)
    tube("stem", [(0, 0.15, 0.2), (0.03, 0.2, -0.5), (0.0, 0.1, -1.1), (-0.12, 0.0, -1.75)], lambda t: 0.055 + 0.015 * t, green, root)
    leaf(root, green, (0.02, 0.15, -0.72), (0.5, 0.25, -1.25), 0.95, 0.3)
    leaf(root, green, (0.0, 0.1, -1.05), (0.45, -0.25, 1.2), 0.85, 0.28)
    root.location.z = 0.3
    return lambda t: setattr(root, "rotation_euler", (0, 0.05 * math.sin(t * TAU), 0.38 * math.sin(t * TAU))), 3.55


def coffee(root):
    cup = mat("cup", (0.97, 0.99, 1), rough=0.03, glass=1, ior=1.12)
    drink = mat("drink", (0.3, 0.1, 0.03), rough=0.25, coat=0.6, sss=0.1, ramp=(2, [(-1.1, (0.75, 0.42, 0.2)), (-0.5, (0.5, 0.2, 0.07)), (0.1, (0.17, 0.05, 0.015)), (0.55, (0.09, 0.022, 0.008))]))
    cream = mat("cream", (0.95, 0.86, 0.72), rough=0.4, sss=0.3)
    syrup = mat("syrup", (0.28, 0.07, 0.01), rough=0.08, coat=1)
    ice = mat("ice", (0.85, 0.94, 1), rough=0.08, coat=1, sss=0.2)
    straw = mat("straw", (0.05, 0.5, 0.32), rough=0.2, coat=1)
    lathe("drink", [(0, -1.13), (0.52, -1.13), (0.55, -1.1), (0.76, 0.55), (0, 0.55)], drink, root, steps=0)
    lathe("cup", [(0, -1.24), (0.57, -1.24), (0.61, -1.2), (0.85, 0.72), (0.88, 0.76), (0.85, 0.8), (0.81, 0.74), (0.57, -1.16), (0, -1.16)], cup, root, steps=0)
    torus("rim", (0, 0, 0.77), 0.86, 0.045, mat("rim", (1, 1, 1), rough=0.1, coat=1), root)
    rnd = random.Random(2)
    for i in range(5):
        a = i / 5 * TAU + 0.4
        box("ice", (0.55 * math.cos(a), 0.55 * math.sin(a), 0.62), (0.34, 0.34, 0.34), ice, root, 0.07, tuple(rnd.uniform(0, 1.5) for _ in range(3)))
    turns = 3.4
    swirl = [((0.52 * (1 - t) ** 0.8) * math.cos(t * turns * TAU), (0.52 * (1 - t) ** 0.8) * math.sin(t * turns * TAU), 0.82 + 0.72 * t) for t in (i / 70 for i in range(71))]
    tube("cream", swirl, lambda t: 0.235 * (1 - t) ** 0.55 + 0.012, cream, root, steps=3, seg=20)
    ball("core", (0, 0, 0.85), (0.45, 0.45, 0.35), cream, root)
    for i in range(6):
        a = i / 6 * TAU
        tube("syrup", [(0.03 * math.cos(a), 0.03 * math.sin(a), 1.58), (0.29 * math.cos(a), 0.29 * math.sin(a), 1.39), (0.48 * math.cos(a), 0.48 * math.sin(a), 1.21), (0.68 * math.cos(a), 0.68 * math.sin(a), 0.99 - 0.06 * (i % 2))], lambda t: 0.045 + 0.03 * t**3, syrup, root)
    tube("straw", [(0.2, 0.25, 0.6), (0.42, 0.33, 1.35), (0.62, 0.4, 2.0)], 0.075, straw, root)
    label = mat("label", (0.02, 0.32, 0.2), rough=0.3, coat=0.7)
    lathe("sleeve", [(0.688, -0.62), (0.695, -0.62), (0.775, 0.02), (0.768, 0.02)], label, root, steps=0)
    root.location.z = -0.2
    return lambda t: setattr(root, "rotation_euler", (0, 0.07 * math.sin(t * TAU), 0.5 * math.sin(t * TAU))), 3.55


def mango(root):
    skin = mat("skin", (1, 0.45, 0.02), rough=0.26, sss=0.2, coat=0.55, ramp=(0, [(-1.2, (1.0, 0.5, 0.015)), (0.1, (1.0, 0.36, 0.01)), (0.75, (0.85, 0.1, 0.015)), (1.15, (0.55, 0.03, 0.02))]))
    green = mat("leaf", (0.05, 0.33, 0.03), rough=0.3, coat=0.5)
    twig = mat("twig", (0.16, 0.07, 0.025), rough=0.6)
    body = empty(root, rot=(0, -0.55, 0))

    def surface(u, v):
        a, b = u * TAU, v * math.pi
        x, y, z = -math.cos(b), math.sin(b) * math.cos(a), math.sin(b) * math.sin(a)
        fat = 1 + 0.14 * x
        return (x * 1.28, y * 0.82 * fat, z * 0.98 * fat - 0.22 * x * x + 0.1 * x)

    grid("skin", surface, 64, 40, skin, body, wrap=True, subsurf=1)
    tube("twig", [(1.2, 0, -0.1), (1.42, 0, 0.0), (1.58, 0, 0.16)], 0.055, twig, body)
    leaf(body, green, (1.34, -0.12, 0.05), (1.35, -0.62, 0), 1.35, 0.3, 0.25)
    leaf(body, green, (1.36, -0.16, 0.05), (1.7, 2.75, 0), 1.0, 0.26, 0.1)
    root.location = (-0.2, 0, -0.22)
    return lambda t: setattr(root, "rotation_euler", (0, 0.08 * math.sin(t * TAU), 0.4 * math.sin(t * TAU))), 3.7


def balloon(root):
    ribbon = mat("ribbon", (1, 0.75, 0.3), metallic=1, rough=0.25)
    anchor = (0, 0, -1.75)

    def heart(u, v):
        a = u * TAU
        x = 16 * math.sin(a) ** 3 / 17
        z = (13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a) - math.cos(4 * a) + 2) / 17
        s = math.sin(v * math.pi)
        return (x * s, -math.cos(v * math.pi) * 0.5 * (0.86 + 0.14 * s), z * s)

    parts = []
    for color, loc, size, shape in [((0.95, 0.01, 0.09), (0, -0.25, 0.75), 0.98, "heart"), ((1.0, 0.18, 0.42), (-0.82, 0.3, 0.12), 0.62, "round"), ((0.42, 0.12, 0.95), (0.82, 0.3, 0.2), 0.62, "round"), ((1.0, 0.55, 0.05), (0.1, 0.75, 1.25), 0.6, "round")]:
        skin = mat("foil", color, metallic=0.55 if shape == "heart" else 0.0, rough=0.16, coat=1, sss=0.0 if shape == "heart" else 0.2)
        e = empty(root, loc)
        if shape == "heart":
            grid("heart", lambda u, v: tuple(c * size for c in heart(u, v)), 96, 32, skin, e, wrap=True, subsurf=1)
            base = -1.02 * size
        else:
            lathe("round", [(0, 1.0 * size), (0.55 * size, 0.86 * size), (0.92 * size, 0.38 * size), (0.94 * size, -0.12 * size), (0.62 * size, -0.72 * size), (0.2 * size, -1.12 * size), (0.05, -1.2 * size)], skin, e)
            base = -1.2 * size
        lathe("knot", [(0.03, base + 0.02), (0.05, base - 0.03), (0.09, base - 0.1), (0.0, base - 0.09)], skin, e, steps=4, seg=32)
        top = Vector((loc[0], loc[1], loc[2] + base - 0.08))
        mid = (top + Vector(anchor)) / 2 + Vector((0.08, 0, 0))
        tube("string", [top, mid, anchor], 0.014, ribbon, root)
        parts.append((e, Vector(loc)))
    for s in (-1, 1):
        torus("bow", (0.17 * s, 0, -1.62), 0.14, 0.035, ribbon, root, (1.4, 0, 0.5 * s))
    tube("tail", [(0, 0, -1.65), (-0.1, 0, -1.85), (-0.05, 0, -2.0)], 0.03, ribbon, root)
    ball("tie", (0, 0, -1.63), 0.07, ribbon, root)

    def pose(t):
        root.rotation_euler = (0, 0.03 * math.sin(t * TAU), 0.35 * math.sin(t * TAU))
        for i, (e, loc) in enumerate(parts):
            e.location = loc + Vector((0, 0, 0.05 * math.sin((t + i * 0.23) * TAU)))
            e.rotation_euler = (0, 0.06 * math.sin((t + i * 0.31) * TAU), 0)

    return pose, 4.05


def mic(root):
    g = gold()
    dark = mat("grip", (0.025, 0.012, 0.05), rough=0.28, coat=1)
    core = mat("foam", (0.12, 0.045, 0.01), metallic=0.6, rough=0.55)
    ruby = mat("ruby", (0.9, 0.01, 0.12), rough=0.02, coat=1, metallic=0.25)
    diamond = mat("diamond", (0.92, 0.97, 1), rough=0.02, metallic=0.75)
    tilt = empty(root, rot=(0.25, 0.6, 0))
    axis = empty(tilt)
    ball("core", (0, 0, 1.05), 0.62, core, axis, 64)
    cage = ball("cage", (0, 0, 1.05), 0.67, g, axis, 40)
    w = cage.modifiers.new("wire", "WIREFRAME")
    w.thickness, w.use_even_offset = 0.04, False
    torus("belt", (0, 0, 1.05), 0.675, 0.075, g, axis)
    lathe("neck", [(0.34, 0.6), (0.47, 0.55), (0.5, 0.45), (0.47, 0.34), (0.38, 0.28)], g, axis, steps=6)
    lathe("grip", [(0.37, 0.3), (0.35, -0.2), (0.29, -1.0), (0.26, -1.5)], dark, axis)
    for z, r in ((0.26, 0.385), (-1.06, 0.3)):
        torus("ring", (0, 0, z), r, 0.045, g, axis)
    lathe("end", [(0.27, -1.45), (0.3, -1.52), (0.29, -1.68), (0.18, -1.76), (0, -1.77)], g, axis, steps=6)
    for i in range(12):
        a = i / 12 * TAU
        d = (math.cos(a), math.sin(a), 0)
        gem("gem", (0.5 * d[0], 0.5 * d[1], 0.45), 0.09, diamond if i % 2 else ruby, axis, d)
    box("switch", (0, -0.35, -0.2), (0.13, 0.08, 0.3), g, axis, 0.03)

    def pose(t):
        root.rotation_euler = (0, 0.06 * math.sin(t * TAU), 0.55 * math.sin(t * TAU))

    root.location = (-0.15, 0, -0.1)
    return pose, 3.7


def crown(root):
    g = gold()
    velvet = mat("velvet", (0.4, 0.004, 0.03), rough=0.75, sheen=1)
    ruby = mat("ruby", (0.95, 0.005, 0.06), rough=0.02, coat=1, metallic=0.3)
    sapphire = mat("sapphire", (0.02, 0.12, 0.95), rough=0.02, coat=1, metallic=0.3)
    diamond = mat("diamond", (0.92, 0.97, 1), rough=0.02, metallic=0.75)
    pearl = mat("pearl", (0.98, 0.9, 0.84), rough=0.12, coat=1, sss=0.2)
    peaks = 8
    radius = lambda z: 1.0 + 0.2 * (z + 0.6)

    def top(u):
        s = abs((u * peaks) % 1 - 0.5) * 2
        tall = 1.45 if int(u * peaks) % 2 == 0 else 1.1
        return 0.28 + (tall - 0.28) * (1 - s) ** 1.25

    def wall(u, v):
        z = -0.6 + v * top(u % 1)
        r = radius(z)
        return (r * math.cos(u * TAU), r * math.sin(u * TAU), z)

    grid("wall", wall, 256, 24, g, root, wrap=True, solid=0.07, bevel=0.018)
    for z in (-0.6, -0.24):
        torus("band", (0, 0, z), radius(z) + 0.02, 0.062, g, root, seg=128)
    lathe("cap", [(0, 0.3), (0.5, 0.26), (0.88, 0.02), (0.95, -0.35), (0.9, -0.55)], velvet, root)
    for i in range(peaks):
        u = (i + 0.5) / peaks
        a = u * TAU
        z = -0.6 + top(u)
        r = radius(z)
        big = i % 2 == 0
        ball("tip", (r * math.cos(a), r * math.sin(a), z + 0.06), 0.13 if big else 0.1, pearl if big else g, root, 32)
        out = (math.cos(a), math.sin(a), -0.15)
        z = 0.12 if big else 0.0
        r = radius(z) + 0.03
        gem("jewel", (r * math.cos(a), r * math.sin(a), z), 0.19 if big else 0.12, ruby if big else diamond, root, out)
        r = radius(-0.42) + 0.04
        for k, m in ((0, sapphire if big else ruby), (0.5, diamond)):
            b = (i + 0.5 + k) / peaks * TAU
            gem("inlay", (r * math.cos(b), r * math.sin(b), -0.42), 0.125 if k == 0 else 0.085, m, root, (math.cos(b), math.sin(b), -0.15))
    base = empty(None, rot=(0.2, 0, 0))
    root.parent = base
    root.location.z = 0.02
    # สมมาตรทุกหนึ่งในสี่รอบ หมุนแค่นั้นก็วนต่อกันได้พอดี
    return lambda t: setattr(root, "rotation_euler", (0, 0, t * TAU / 4)), 3.1


def tuktuk(root):
    blue = mat("blue", (0.01, 0.09, 0.62), rough=0.16, coat=1, metallic=0.25)
    yellow = mat("yellow", (1, 0.5, 0.01), rough=0.2, coat=1)
    red = mat("seat", (0.62, 0.008, 0.02), rough=0.35, coat=0.4)
    c, g = chrome(), gold()
    tyre = mat("tyre", (0.012, 0.012, 0.015), rough=0.55)
    glass = mat("glass", (0.75, 0.92, 1), rough=0.02, coat=1, alpha=0.3)
    lamp = mat("lamp", (1, 0.88, 0.55), glow=5)
    stop = mat("stop", (1, 0.02, 0.01), glow=2.5)
    body = empty(root)

    def wheel(x, y, r=0.42):
        e = empty(root, (x, y, -0.85), (math.pi / 2, 0, 0))
        torus("tyre", (0, 0, 0), r - 0.12, 0.13, tyre, e)
        for s in (-1, 1):
            lathe("hub", [(0, 0.1 * s), (0.1, 0.1 * s), (0.13, 0.05 * s), (0.27, 0.04 * s), (0.31, 0.08 * s)], c, e, steps=0, seg=64)
        for i in range(5):
            a = i / 5 * TAU
            for s in (-1, 1):
                ball("bolt", (0.2 * math.cos(a), 0.2 * math.sin(a), 0.07 * s), 0.035, g, e, 16)
        return e

    wheels = [wheel(1.35, 0), wheel(-0.95, -0.66), wheel(-0.95, 0.66)]
    box("floor", (-0.1, 0, -0.62), (2.6, 1.24, 0.16), blue, body, 0.06)
    slab("nose", [(0.72, -0.62), (1.02, -0.62), (1.12, -0.42), (1.55, -0.36), (1.66, -0.2), (1.52, 0.12), (1.22, 0.28), (1.02, 0.28)], 0.98, blue, body, 0.13)
    slab("nose stripe", [(0.8, -0.3), (1.2, -0.28), (1.64, -0.23), (1.66, -0.13), (1.2, -0.17), (0.8, -0.19)], 1.02, yellow, body, 0.02)
    fender = [(1.35 + 0.52 * math.cos(a), -0.85 + 0.52 * math.sin(a)) for a in (math.pi * (0.08 + 0.8 * i / 16) for i in range(17))]
    fender += [(1.35 + 0.46 * math.cos(a), -0.85 + 0.46 * math.sin(a)) for a in (math.pi * (0.88 - 0.8 * i / 16) for i in range(17))]
    slab("front fender", fender, 0.36, yellow, body, 0.02)
    for y in (-0.6, 0.6):
        side = [(-1.72, -0.6), (-1.44, -0.6)] + [(-0.95 + 0.49 * math.cos(a), -0.85 + 0.49 * math.sin(a)) for a in (math.pi * (0.84 - 0.68 * i / 14) for i in range(15))] + [(-0.45, -0.66), (0.22, -0.66), (0.22, -0.2), (-0.1, -0.02), (-1.74, 0.08)]
        slab("side", side, 0.1, blue, body, 0.035, y)
        slab("side stripe", [(-1.7, -0.14), (-0.12, -0.21), (0.17, -0.33), (0.17, -0.42), (-0.12, -0.3), (-1.7, -0.23)], 0.13, yellow, body, 0.01, y)
        tube("rail", [(-1.7, y, 0.16), (-0.9, y, 0.16), (-0.12, y, 0.08), (0.2, y, -0.12)], 0.035, c, body)
        for x, lean in ((-1.62, 0.0), (-0.1, 0.02)):
            tube("post", [(x, y, 0.0), (x + lean, y, 0.6), (x + lean, y * 0.98, 1.2)], 0.038, c, body)
        tube("front post", [(1.08, y * 0.76, 0.2), (0.9, y * 0.85, 0.75), (0.74, y * 0.95, 1.2)], 0.042, c, body)
        ball("signal", (1.5, y * 0.72, 0.02), (0.08, 0.08, 0.08), mat("amber", (1, 0.3, 0.01), glow=2), body, 24)
        ball("stop", (-1.77, y * 0.82, -0.18), (0.05, 0.1, 0.1), stop, body, 24)
    box("back", (-1.72, 0, -0.26), (0.1, 1.24, 0.72), blue, body, 0.04)
    box("bench", (-1.12, 0, -0.14), (0.72, 1.06, 0.24), red, body, 0.1)
    box("bench back", (-1.5, 0, 0.22), (0.2, 1.06, 0.62), red, body, 0.09, (0, -0.15, 0))
    box("driver", (0.24, 0, -0.18), (0.44, 0.6, 0.22), red, body, 0.09)
    box("driver back", (0.02, 0, 0.12), (0.14, 0.56, 0.42), red, body, 0.06, (0, -0.12, 0))

    def roof(u, v):
        x, y = u * 2 - 1, v * 2 - 1
        drop = 0.16 * abs(y) ** 3.2 + 0.1 * abs(x) ** 4
        return (-0.42 + x * 1.42, y * 0.74, 1.36 - drop)

    grid("roof", roof, 32, 20, yellow, body, solid=0.07, subsurf=1)
    edge = [(-0.42 + 1.42 * x, 0.745 * y, 1.36 - 0.16 * abs(y) ** 3.2 - 0.1 * abs(x) ** 4 - 0.035) for x, y in [(1, k / 8) for k in range(-8, 9)] + [(1 - k / 12, 1) for k in range(1, 25)] + [(-1, 1 - k / 8) for k in range(1, 17)] + [(-1 + k / 12, -1) for k in range(1, 25)]]
    tube("trim", edge, 0.045, blue, body, steps=0)
    pane = [(1.05, -0.44, 0.28), (1.05, 0.44, 0.28), (0.78, 0.53, 1.12), (0.78, -0.53, 1.12)]
    add("windshield", pane, [(0, 1, 2, 3)], glass, body, solid=0.02)
    tube("wiper frame", [pane[0], pane[1]], 0.03, c, body, steps=0)
    torus("lamp ring", (1.58, 0, -0.02), 0.17, 0.045, c, body, (0, math.pi / 2, 0))
    ball("lamp", (1.57, 0, -0.02), (0.08, 0.16, 0.16), lamp, body)
    tube("bumper", [(1.35, -0.5, -0.4), (1.7, -0.34, -0.42), (1.78, 0, -0.42), (1.7, 0.34, -0.42), (1.35, 0.5, -0.4)], 0.05, c, body)
    tube("handle", [(0.76, -0.34, 0.42), (0.92, -0.12, 0.36), (0.92, 0.12, 0.36), (0.76, 0.34, 0.42)], 0.032, c, body)
    box("sign", (0.55, 0, 1.4), (0.18, 0.62, 0.18), mat("sign", (1, 0.85, 0.4), glow=2), body, 0.05)
    flag = [red, mat("white", (0.95, 0.95, 0.95), rough=0.4), blue]
    for i in range(9):
        x = -1.55 + i * 0.26
        add("flag", [(x - 0.1, -0.76, 1.17), (x + 0.1, -0.76, 1.17), (x, -0.78, 0.98)], [(0, 1, 2)], flag[i % 3], body, solid=0.012)
    base = empty(None, rot=(0.16, 0, -0.62))
    root.parent = base
    root.location = (0.05, 0, -0.12)

    def pose(t):
        for w in wheels:
            w.rotation_euler = Matrix.Rotation(math.pi / 2, 3, "X").to_euler()
            w.rotation_euler.rotate(Matrix.Rotation(t * TAU * 2 / 5, 3, "Y"))
        body.location.z = 0.025 * math.sin(t * TAU * 3)
        body.rotation_euler = (0.018 * math.sin(t * TAU * 2), 0.012 * math.sin(t * TAU * 3 + 1), 0)

    return pose, 3.95


def rocket(root):
    white = mat("white", (0.93, 0.94, 0.97), rough=0.14, coat=1)
    red = mat("red", (0.85, 0.015, 0.03), rough=0.15, coat=1, metallic=0.15)
    g, c = gold(), chrome()
    glass = mat("porthole", (0.02, 0.3, 0.85), rough=0.03, coat=1, metallic=0.4)
    body = [(0.0, 1.95), (0.17, 1.72), (0.42, 1.2), (0.6, 0.55), (0.64, 0.0), (0.56, -0.6), (0.4, -1.0)]
    curve = smooth_path([(r, z, 0) for r, z in body], 12)
    width = lambda z: next(p[0] for p in curve if p[1] <= z)
    cut = min(range(len(curve)), key=lambda i: abs(curve[i][1] - 1.12))
    lathe("nose", [(p[0], p[1]) for p in curve[: cut + 1]], red, root, steps=0)
    lathe("hull", [(p[0], p[1]) for p in curve[cut:]], white, root, steps=0)
    for z in (1.12, -0.62):
        torus("ring", (0, 0, z), width(z), 0.05, g, root)
    torus("tail", (0, 0, -1.0), 0.4, 0.06, c, root)
    lathe("nozzle", [(0.28, -1.0), (0.26, -1.08), (0.38, -1.3), (0.35, -1.31), (0.2, -1.08)], c, root, steps=4)
    for i in range(3):
        a = i / 3 * TAU
        fin = empty(root, rot=(0, 0, a))
        slab("fin", [(0.5, -0.25), (0.72, -0.4), (1.05, -0.85), (1.12, -1.32), (0.98, -1.36), (0.72, -1.08), (0.4, -0.98)], 0.13, red, fin, 0.06)
        side = empty(root, rot=(0, 0, a + math.pi / 3))
        for z, r in ((0.62, 0.23), (0.02, 0.15)):
            x = width(z)
            ball("glass", (x - 0.03, 0, z), (0.09, r, r), glass, side)
            torus("frame", (x + 0.005, 0, z), r, 0.05, g, side, (0, math.pi / 2 - (0.16 if z > 0.3 else 0), 0))
    outer = mat("flame", (1, 0.3, 0.02), rough=1, glow=1.0, ramp=(2, [(-1.0, (0.9, 0.03, 0.0)), (-0.4, (1, 0.16, 0.0)), (0.0, (1, 0.4, 0.01))]))
    inner = mat("core", (1, 0.72, 0.12), rough=1, glow=1.6)
    flames = [empty(root, (0, 0, -1.24)), empty(root, (0, 0, -1.24))]
    lathe("flame", [(0.28, 0.02), (0.37, -0.22), (0.27, -0.6), (0.1, -0.95), (0, -1.1)], outer, flames[0])
    lathe("core", [(0.18, 0.03), (0.22, -0.14), (0.13, -0.42), (0, -0.66)], inner, flames[1])
    tilt = empty(None, rot=(0.12, 0.2, 0))
    root.parent = tilt
    root.location.z = 0.12

    def pose(t):
        # ครีบสามใบ หมุนหนึ่งในสามรอบก็วนต่อกันพอดี
        root.rotation_euler = (0, 0, t * TAU / 3 - math.pi / 2 - math.pi / 3)
        for i, f in enumerate(flames):
            f.scale = (1 + 0.05 * math.sin(t * TAU * 4 + i), 1 + 0.05 * math.sin(t * TAU * 4 + i), 1 + 0.16 * math.sin(t * TAU * (5 + i)))

    return pose, 4.4


GIFTS = {f.__name__: f for f in (rose, coffee, mango, balloon, mic, crown, tuktuk, rocket)}


def studio(size, samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces, scene.cycles.transmission_bounces = 8, 8
    scene.cycles.sample_clamp_indirect = 4
    scene.render.film_transparent = True
    scene.cycles.film_transparent_glass = True
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.use_persistent_data = True
    scene.view_settings.view_transform = "Khronos PBR Neutral"

    # สตูดิโอมืดที่มีแผ่นไฟ จึงเห็นแสงสะท้อนเป็นแถบบนทองและผิวมัน
    world = bpy.data.worlds.new("world")
    scene.world = world
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value, bg.inputs[1].default_value = (0.62, 0.66, 0.85, 1), 0.45

    def area(loc, energy, size_, color=(1, 1, 1)):
        light = bpy.data.lights.new("area", "AREA")
        light.energy, light.size, light.color = energy, size_, color
        o = bpy.data.objects.new("area", light)
        scene.collection.objects.link(o)
        o.location = loc
        o.rotation_euler = (-Vector(loc)).to_track_quat("-Z", "Y").to_euler()

    area((-3.5, -4.5, 5), 470, 2.2, (1, 0.95, 0.88))
    area((5, -3, 1.5), 200, 2.5, (0.8, 0.88, 1))
    area((0, 5, 4), 560, 2.5, (1, 0.72, 0.85))
    area((-5, 2, 0), 260, 1.6, (0.65, 0.75, 1))
    area((0, -5, -4), 60, 4)
    return scene


def camera(scene, height):
    data = bpy.data.cameras.new("cam")
    data.lens = 85
    o = bpy.data.objects.new("cam", data)
    scene.collection.objects.link(o)
    o.location = (0, -height / 2 / math.tan(data.angle / 2), 0)
    o.rotation_euler = (math.pi / 2, 0, 0)
    scene.camera = o


def main():
    p = argparse.ArgumentParser()
    p.add_argument("out", type=Path)
    p.add_argument("gifts", nargs="*")
    p.add_argument("--still", action="store_true", help="เรนเดอร์เฟรมเดียว")
    p.add_argument("--size", type=int, default=480)
    p.add_argument("--samples", type=int, default=40)
    a = p.parse_args()
    for name in a.gifts or GIFTS:
        scene = studio(a.size, a.samples)
        pose, height = GIFTS[name](empty())
        camera(scene, height)
        for i in range(1 if a.still else FRAMES):
            pose(i / FRAMES)
            scene.render.filepath = str(a.out / name / f"{i:02}.png")
            bpy.ops.render.render(write_still=True)
        print("เสร็จ", name, file=sys.stderr)


main()
