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
def mat(name, color, metallic=0.0, rough=0.3, coat=0.0, glass=0.0, sss=0.0, glow=0.0, sheen=0.0, ior=1.45, ramp=None, alpha=1.0, swirl=0.0, fuzz=0.0):
    """ramp = (แกน, [(ตำแหน่ง, สี), ...]) ไล่สีตามพิกัดของวัตถุ swirl ทำให้แถบสีบิดเป็นคลื่น fuzz ทำให้ผิวขรุขระ"""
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
        value = split.outputs[axis]
        if swirl:
            noise = nodes.new("ShaderNodeTexNoise")
            noise.inputs["Scale"].default_value = 1.6 / (hi - lo) * 2
            links.new(coord.outputs["Object"], noise.inputs["Vector"])
            bend = nodes.new("ShaderNodeMath")
            bend.operation = "MULTIPLY_ADD"
            bend.inputs[1].default_value = swirl * (hi - lo)
            # ค่ากลางของ noise คือ 0.5 หักออกเพื่อไม่ให้แถบสีเลื่อน
            shift = nodes.new("ShaderNodeMath")
            shift.inputs[1].default_value = -0.5 * swirl * (hi - lo)
            links.new(value, shift.inputs[0])
            links.new(noise.outputs[0], bend.inputs[0])
            links.new(shift.outputs[0], bend.inputs[2])
            value = bend.outputs[0]
        links.new(value, fit.inputs["Value"])
        links.new(fit.outputs["Result"], r.inputs["Fac"])
        while len(r.color_ramp.elements) < len(stops):
            r.color_ramp.elements.new(0.5)
        for e, (at, c) in zip(r.color_ramp.elements, stops):
            e.position = (at - lo) / (hi - lo)
            e.color = (*c, 1)
        links.new(r.outputs["Color"], b.inputs["Base Color"])
        if glow:
            links.new(r.outputs["Color"], b.inputs["Emission Color"])
    if fuzz:
        noise = nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 26
        noise.inputs["Detail"].default_value = 6
        links.new(nodes.new("ShaderNodeTexCoord").outputs["Object"], noise.inputs["Vector"])
        bump = nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value, bump.inputs["Distance"].default_value = fuzz, 0.05
        links.new(noise.outputs[0], bump.inputs["Height"])
        links.new(bump.outputs["Normal"], b.inputs["Normal"])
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


def heart_at(u, v, thick=0.5):
    """ผิวของหัวใจพองขนาดราว 1 หน่วย"""
    a = u * TAU
    x = 16 * math.sin(a) ** 3 / 17
    z = (13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a) - math.cos(4 * a) + 2) / 17
    s = math.sin(v * math.pi)
    return (x * s, -math.cos(v * math.pi) * thick * (0.86 + 0.14 * s), z * s)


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

    parts = []
    for color, loc, size, shape in [((0.95, 0.01, 0.09), (0, -0.25, 0.75), 0.98, "heart"), ((1.0, 0.18, 0.42), (-0.82, 0.3, 0.12), 0.62, "round"), ((0.42, 0.12, 0.95), (0.82, 0.3, 0.2), 0.62, "round"), ((1.0, 0.55, 0.05), (0.1, 0.75, 1.25), 0.6, "round")]:
        skin = mat("foil", color, metallic=0.55 if shape == "heart" else 0.0, rough=0.16, coat=1, sss=0.0 if shape == "heart" else 0.2)
        e = empty(root, loc)
        if shape == "heart":
            grid("heart", lambda u, v: tuple(c * size for c in heart_at(u, v)), 96, 32, skin, e, wrap=True, subsurf=1)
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


def heart(root):
    pink = mat("heart", (1, 0.03, 0.16), rough=0.12, coat=1, sss=0.15)
    soft = mat("small heart", (1, 0.3, 0.5), rough=0.14, coat=1, sss=0.15)
    parts = []
    for m, loc, size, lean in ((pink, (-0.12, 0, -0.1), 1.35, 0.12), (soft, (1.05, -0.35, 0.95), 0.5, -0.3)):
        e = empty(root, loc, (0, lean, 0))
        grid("heart", lambda u, v, size=size: tuple(c * size for c in heart_at(u, v, 0.55)), 96, 32, m, e, wrap=True, subsurf=1)
        parts.append((e, lean))

    def pose(t):
        root.rotation_euler = (0, 0, 0.45 * math.sin(t * TAU))
        for i, (e, lean) in enumerate(parts):
            e.scale = (1 + 0.05 * math.sin((t * 2 + i * 0.4) * TAU),) * 3
            e.rotation_euler = (0, lean + 0.05 * math.sin((t + i * 0.3) * TAU), 0)

    return pose, 3.5


def donut(root):
    dough = mat("dough", (0.72, 0.34, 0.09), rough=0.5, sss=0.25, fuzz=0.15, ramp=(2, [(-0.5, (0.62, 0.26, 0.06)), (-0.05, (0.9, 0.58, 0.25)), (0.12, (0.72, 0.34, 0.09))]))
    icing = mat("icing", (1, 0.2, 0.42), rough=0.12, coat=1, sss=0.2)
    colors = [mat("sprinkle", c, rough=0.25, coat=0.6) for c in ((1, 1, 1), (1, 0.72, 0.05), (0.1, 0.45, 1), (0.15, 0.8, 0.45), (0.55, 0.2, 0.95))]
    big, small = 0.95, 0.56
    body = empty(root, rot=(0.82, 0, 0))
    grid("dough", lambda u, v: ((big + small * math.cos(v * TAU)) * math.cos(u * TAU), (big + small * math.cos(v * TAU)) * math.sin(u * TAU), small * 0.86 * math.sin(v * TAU)), 96, 32, dough, body, wrap=True)

    def glaze(u, v):
        a = u * TAU
        out = 0.3 + 0.2 * math.sin(a * 5) + 0.1 * math.sin(a * 9 + 1)
        inner = math.pi + 0.1 + 0.12 * math.sin(a * 4)
        b = out + (inner - out) * v
        r = small + 0.07 * math.sin(v * math.pi) ** 0.35
        return ((big + r * math.cos(b)) * math.cos(a), (big + r * math.cos(b)) * math.sin(a), r * 0.9 * math.sin(b))

    grid("icing", glaze, 160, 28, icing, body, wrap=True, solid=0.05, subsurf=1)
    rnd = random.Random(8)
    for i in range(64):
        a, b = i * 2.39996, rnd.uniform(0.75, 2.75)
        r = small + 0.105
        p = Vector(((big + r * math.cos(b)) * math.cos(a), (big + r * math.cos(b)) * math.sin(a), r * 0.9 * math.sin(b)))
        n = Vector((math.cos(b) * math.cos(a), math.cos(b) * math.sin(a), math.sin(b)))
        d = n.cross(Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1)))).normalized()
        o = ball("sprinkle", p, (0.034, 0.034, 0.1), colors[i % 5], body, 12)
        o.rotation_mode = "QUATERNION"
        o.rotation_quaternion = d.to_track_quat("Z", "Y")
    return lambda t: setattr(root, "rotation_euler", (0.1 * math.cos(t * TAU), 0.12 * math.sin(t * TAU), 0.4 * math.sin(t * TAU))), 3.5


def cake(root):
    cream = mat("cream", (1, 0.86, 0.8), rough=0.35, sss=0.25, coat=0.3)
    pink = mat("pink", (1, 0.22, 0.4), rough=0.2, coat=0.8, sss=0.2)
    berry = mat("berry", (0.85, 0.01, 0.03), rough=0.18, coat=1, sss=0.1)
    green = mat("leaf", (0.06, 0.36, 0.05), rough=0.4)
    g = gold()
    lathe("plate", [(0, -1.3), (0.7, -1.3), (1.55, -1.2), (1.6, -1.14), (1.5, -1.12), (0, -1.12)], g, root, steps=0)
    for r, lo, hi in ((1.25, -1.12, -0.22), (0.8, -0.22, 0.5)):
        lathe("tier", [(0, lo), (r, lo), (r, hi - 0.1), (r - 0.03, hi - 0.03), (r - 0.1, hi), (0, hi)], cream, root, steps=0)

        def drip(u, v, r=r, hi=hi):
            long = 0.2 + 0.13 * math.sin(u * TAU * 9) + 0.06 * math.sin(u * TAU * 5 + 1)
            if v < 0.5:
                return ((r - 0.08) * v * 2 * math.cos(u * TAU), (r - 0.08) * v * 2 * math.sin(u * TAU), hi + 0.04)
            k = (v - 0.5) * 2
            s = r - 0.08 + 0.12 * math.sin(min(1, k * 4) * math.pi / 2)
            return (s * math.cos(u * TAU), s * math.sin(u * TAU), hi + 0.04 - max(0, k - 0.1) * (long + 0.12))

        grid("drip", drip, 144, 24, pink, root, wrap=True, solid=0.05, subsurf=1)
        count = round(r * 15)
        for i in range(count):
            a = i / count * TAU
            ball("pearl", (r * 1.02 * math.cos(a), r * 1.02 * math.sin(a), lo + 0.08), 0.1, cream, root, 20)
    for i in range(8):
        a = (i + 0.5) / 8 * TAU
        p = (1.02 * math.cos(a), 1.02 * math.sin(a), -0.05)
        lathe("berry", [(0, -0.12), (0.07, -0.09), (0.15, 0.04), (0.12, 0.14), (0, 0.16)], berry, empty(root, p, (0.3 * math.sin(a), -0.3 * math.cos(a), 0)), seg=24)
        ball("cap", (p[0], p[1], p[2] + 0.16), (0.09, 0.09, 0.03), green, root, 12)
    flames = []
    for i, c in enumerate(((0.1, 0.5, 1), (1, 0.6, 0.02), (0.55, 0.15, 0.95), (0.05, 0.7, 0.45), (1, 0.12, 0.3))):
        a = i / 5 * TAU + 0.3
        x, y = 0.45 * math.cos(a), 0.45 * math.sin(a)
        tube("candle", [(x, y, 0.5), (x, y, 1.0)], 0.055, mat("candle", c, rough=0.25, coat=0.7), root, steps=2)
        f = empty(root, (x, y, 1.03))
        lathe("flame", [(0, 0), (0.065, 0.09), (0.05, 0.19), (0, 0.33)], mat("flame", (1, 0.48, 0.05), glow=1.6, ramp=(2, [(0, (1, 0.7, 0.12)), (0.3, (1, 0.25, 0.01))])), f, seg=24)
        flames.append(f)
    base = empty(None, rot=(0.3, 0, 0))
    root.parent = base

    def pose(t):
        root.rotation_euler = (0, 0, 0.5 * math.sin(t * TAU))
        for i, f in enumerate(flames):
            f.scale = (1, 1, 1 + 0.18 * math.sin((t * 5 + i * 0.37) * TAU))
            f.rotation_euler = (0, 0.12 * math.sin((t * 3 + i * 0.21) * TAU), 0)

    return pose, 3.85


def bear(root):
    fur = mat("fur", (0.5, 0.21, 0.065), rough=0.9, sheen=0.7, fuzz=0.6)
    light = mat("muzzle", (0.86, 0.6, 0.34), rough=0.9, sheen=0.7, fuzz=0.5)
    black = mat("eye", (0.01, 0.007, 0.006), rough=0.06, coat=1)
    red = mat("bow", (0.85, 0.01, 0.05), rough=0.3, coat=0.5)
    ball("body", (0, 0, -0.62), (0.76, 0.64, 0.8), fur, root)
    ball("belly", (0, -0.3, -0.62), (0.52, 0.4, 0.58), light, root)
    head = empty(root, (0, -0.05, 0.62))
    ball("head", (0, 0, 0), (0.8, 0.7, 0.7), fur, head, 64)
    ball("muzzle", (0, -0.58, -0.17), (0.36, 0.28, 0.27), light, head)
    ball("nose", (0, -0.86, -0.06), (0.13, 0.08, 0.09), black, head)
    tube("smile", [(-0.15, -0.83, -0.24), (-0.07, -0.86, -0.3), (0, -0.87, -0.22), (0.07, -0.86, -0.3), (0.15, -0.83, -0.24)], 0.018, black, head)
    for s in (-1, 1):
        ball("eye", (0.3 * s, -0.61, 0.12), 0.095, black, head, 32)
        ball("glint", (0.3 * s - 0.03, -0.7, 0.16), 0.022, mat("glint", (1, 1, 1), glow=2), head, 12)
        ball("ear", (0.6 * s, 0.02, 0.55), (0.29, 0.18, 0.29), fur, head)
        ball("inner ear", (0.6 * s, -0.12, 0.55), (0.18, 0.09, 0.18), light, head)
        leg = ball("leg", (0.56 * s, -0.55, -1.2), (0.32, 0.5, 0.32), fur, root)
        leg.rotation_euler = (0, 0, 0.35 * s)
        ball("sole", (0.73 * s, -1.0, -1.18), (0.22, 0.09, 0.22), light, root)
        arm = ball("arm", (0.62 * s, -0.42, -0.42), (0.22, 0.5, 0.24), fur, root)
        arm.rotation_euler = (0.35, 0, 0.7 * s)
        o = grid("bow", lambda u, v: tuple(c * 0.24 for c in heart_at(u, v, 0.4)), 48, 16, red, empty(root, (0.21 * s, -0.66, 0.06), (0, s * math.pi / 2, 0)), wrap=True)
        o.rotation_euler = (0, math.pi, 0)
    ball("knot", (0, -0.72, 0.06), 0.09, red, root, 24)
    love = empty(root, (0, -0.98, -0.55), (-0.15, 0, 0))
    grid("love", lambda u, v: tuple(c * 0.5 for c in heart_at(u, v, 0.55)), 80, 28, mat("love", (1, 0.02, 0.12), rough=0.12, coat=1), love, wrap=True, subsurf=1)
    base = empty(None, rot=(0.1, 0, 0))
    root.parent = base
    root.location.z = 0.12

    def pose(t):
        root.rotation_euler = (0, 0, 0.35 * math.sin(t * TAU))
        head.rotation_euler = (0, 0.1 * math.sin(t * TAU), 0)
        love.scale = (1 + 0.06 * math.sin(t * TAU * 2),) * 3

    return pose, 3.6


def ring(root):
    g = gold()
    diamond = mat("diamond", (0.93, 0.98, 1), rough=0.01, metallic=0.8, glow=0.2)
    core = mat("brilliant", (0.93, 0.98, 1), rough=0.0, metallic=0.8, coat=1, glow=0.28)
    torus("band", (0, 0, -0.55), 1.0, 0.13, g, root, (math.pi / 2, 0, 0), 128)
    for i in range(15):
        a = math.pi / 2 + (i - 7) * 0.2
        if abs(i - 7) > 1:
            for y in (-0.07, 0.07):
                d = (math.cos(a), y * 6, math.sin(a))
                gem("pave", (1.12 * math.cos(a), y, -0.55 + 1.12 * math.sin(a)), 0.085, diamond, root, d)
    lathe("cup", [(0.12, 0.5), (0.24, 0.62), (0.44, 0.9), (0.4, 0.92), (0.2, 0.66)], g, root, steps=0, seg=48)
    stone = empty(root, (0, 0, 1.06))
    n = 16
    rings = [(0.36, 0.3, 0.5), (0.52, 0.18, 0.0), (0.66, 0.0, 0.5), (0.64, -0.05, 0.5), (0.36, -0.34, 0.0)]
    v = [(r * math.cos((i + o) / n * TAU), r * math.sin((i + o) / n * TAU), z) for r, z, o in rings for i in range(n)] + [(0, 0, -0.62)]
    f = [tuple(range(n))]
    for k in range(4):
        for i in range(n):
            a, b, c, d = k * n + i, k * n + (i + 1) % n, (k + 1) * n + i, (k + 1) * n + (i + 1) % n
            f += [(a, c, b), (b, c, d)] if rings[k][2] >= rings[k + 1][2] else [(a, c, d), (a, d, b)]
    f += [(4 * n + i, 5 * n, 4 * n + (i + 1) % n) for i in range(n)]
    add("stone", v, f, core, stone, smooth=False)
    for i in range(6):
        a = i / 6 * TAU
        tube("prong", [(0.3 * math.cos(a), 0.3 * math.sin(a), 0.7), (0.6 * math.cos(a), 0.6 * math.sin(a), 0.98), (0.6 * math.cos(a), 0.6 * math.sin(a), 1.16), (0.5 * math.cos(a), 0.5 * math.sin(a), 1.25)], 0.042, g, root)
    base = empty(None, rot=(0.42, 0.12, 0))
    root.parent = base
    root.location.z = 0.05

    def pose(t):
        root.rotation_euler = (0, 0, 0.45 + 0.4 * math.sin(t * TAU))

    return pose, 3.75


def elephant(root):
    g = mat("elephant", (1.0, 0.6, 0.16), metallic=1, rough=0.27)
    ivory = mat("ivory", (1, 0.95, 0.84), rough=0.15, coat=1)
    cloth = mat("cloth", (0.55, 0.004, 0.04), rough=0.6, sheen=0.8)
    trim = gold()
    ruby = mat("ruby", (0.95, 0.005, 0.06), rough=0.02, coat=1, metallic=0.3)
    sapphire = mat("sapphire", (0.02, 0.12, 0.95), rough=0.02, coat=1, metallic=0.3)
    black = mat("eye", (0.01, 0.007, 0.006), rough=0.06, coat=1)
    ball("body", (-0.35, 0, 0), (1.12, 0.78, 0.8), g, root, 64)
    legs = []
    for x in (-0.98, 0.28):
        for y in (-0.42, 0.42):
            e = empty(root, (x, y, -0.3))
            lathe("leg", [(0, 0.2), (0.3, 0.15), (0.31, -0.3), (0.27, -0.7), (0.32, -0.98), (0.3, -1.05), (0, -1.05)], g, e)
            for k in range(3):
                a = (k - 1) * 0.6
                ball("nail", (0.3 * math.cos(a), 0.3 * math.sin(a), -0.97), (0.05, 0.08, 0.08), ivory, e, 16)
            legs.append(e)

    def blanket(u, v):
        a = (u - 0.5) * 2 * 1.55
        x = (v - 0.5) * 1.05
        k = math.sqrt(max(0.05, 1 - (x / 1.12) ** 2)) * 1.05
        return (x - 0.4, 0.78 * k * math.sin(a), 0.8 * k * math.cos(a))

    grid("blanket", blanket, 48, 20, cloth, root, solid=0.05)
    for v in (0, 1):
        tube("hem", [blanket(u / 24, v) for u in range(25)], 0.045, trim, root, steps=3)
    for u in (0, 1):
        tube("hem", [blanket(u, v / 8) for v in range(9)], 0.045, trim, root, steps=3)
        for v in range(1, 8, 2):
            p = blanket(u, v / 8)
            ball("tassel", (p[0], p[1], p[2] - 0.1), (0.05, 0.05, 0.1), trim, root, 16)
    for v in (0.25, 0.5, 0.75):
        for u in (0.12, 0.27):
            p = Vector(blanket(u, v))
            gem("jewel", p * 1.03, 0.1, ruby if u > 0.2 else sapphire, root, (0, p.y, p.z))
    lathe("howdah", [(0.0, 0.8), (0.42, 0.8), (0.46, 0.92), (0.36, 1.0), (0.3, 1.1), (0.15, 1.2), (0.06, 1.42), (0, 1.55)], trim, empty(root, (-0.4, 0, 0)))
    head = empty(root, (0.85, 0, 0.5))
    ball("head", (0, 0, 0), (0.56, 0.52, 0.6), g, head, 64)
    trunk = [(0.4, 0, 0.0), (0.72, 0, -0.28), (0.98, 0, -0.42), (1.25, 0, -0.2), (1.32, 0, 0.18), (1.2, 0, 0.5), (1.3, 0, 0.72)]
    tube("trunk", trunk, lambda t: 0.27 - 0.17 * t, g, head)
    path = smooth_path(trunk, 6)
    for i in range(5, len(path) - 4, 3):
        r = 0.27 - 0.17 * i / (len(path) - 1)
        o = torus("fold", path[i], r * 0.99, 0.016, g, head, seg=32)
        o.rotation_mode = "QUATERNION"
        o.rotation_quaternion = (path[i + 1] - path[i - 1]).to_track_quat("Z", "Y")
    ears = []
    for s in (-1, 1):
        tube("tusk", [(0.36, 0.24 * s, -0.22), (0.68, 0.32 * s, -0.42), (1.0, 0.34 * s, -0.32)], lambda t: 0.085 * (1 - t) ** 0.6 + 0.008, ivory, head)
        ball("eye", (0.42, 0.33 * s, 0.14), 0.062, black, head, 24)
        ear = empty(head, (-0.05, 0.42 * s, 0.12))

        def flap(u, v, s=s):
            a = u * TAU
            r = v * (1 + 0.1 * math.sin(a * 3))
            x, z = -0.42 * r * math.cos(a) - 0.3, 0.62 * r * math.sin(a) - 0.12
            return (x, s * (0.18 + 0.22 * (x * x) + 0.07 * math.sin(v * 7)), z)

        grid("ear", flap, 48, 16, g, ear, wrap=True, solid=0.06, subsurf=1)
        ears.append((ear, s))
    cap = [(0.5, 0, 0.12), (0.42, 0, 0.42), (0.1, 0, 0.62)]
    tube("band", cap, 0.04, trim, head)
    gem("brow", (0.55, 0, 0.2), 0.15, ruby, head, (1, 0, 0.3))
    for s in (-1, 1):
        tube("strap", [(0.5, 0, 0.22), (0.38, 0.3 * s, 0.36), (0.05, 0.45 * s, 0.38)], 0.035, trim, head)
    tube("tail", [(-1.42, 0, 0.1), (-1.62, 0, -0.2), (-1.6, 0, -0.6)], 0.045, g, root)
    ball("tuft", (-1.6, 0, -0.68), (0.07, 0.07, 0.13), trim, root, 16)
    base = empty(None, rot=(0.12, 0, -0.55))
    root.parent = base
    root.location = (-0.45, 0, -0.05)

    def pose(t):
        root.rotation_euler = (0.02 * math.sin(t * TAU), 0, 0.12 * math.sin(t * TAU))
        head.rotation_euler = (0, 0.07 * math.sin(t * TAU), 0)
        for ear, s in ears:
            ear.rotation_euler = (0, 0, s * (0.2 + 0.25 * math.sin(t * TAU * 2)))
        for i, leg in enumerate(legs):
            leg.rotation_euler = (0, 0.12 * math.sin((t + (0.5 if i in (0, 3) else 0)) * TAU), 0)

    return pose, 4.25


def section(w, h, mid, power):
    """หน้าตัดมนของตัวรถ"""
    def at(a):
        c, s = math.cos(a), math.sin(a)
        return math.copysign(abs(c) ** power, c) * w, mid + math.copysign(abs(s) ** power, s) * h

    return at


def curve_of(points):
    path = smooth_path([(x, y, 0) for x, y in points], 16)

    def at(x):
        for a, b in zip(path, path[1:]):
            if a.x <= x <= b.x:
                return a.y + (b.y - a.y) * (x - a.x) / max(1e-6, b.x - a.x)
        return path[0].y if x < path[0].x else path[-1].y

    return at


def car(root):
    red = mat("paint", (0.8, 0.004, 0.012), rough=0.16, coat=1, metallic=0.35)
    black = mat("carbon", (0.012, 0.012, 0.016), rough=0.25, coat=0.8)
    glass = mat("glass", (0.015, 0.025, 0.05), rough=0.03, coat=1, metallic=0.3)
    tyre = mat("tyre", (0.012, 0.012, 0.015), rough=0.55)
    g, c = gold(), chrome()
    lamp = mat("lamp", (0.85, 0.94, 1), glow=6)
    stop = mat("stop", (1, 0.01, 0.01), glow=4)
    body = empty(root)
    top = curve_of([(-2.1, 0.2), (-1.7, 0.3), (-1.0, 0.27), (0, 0.15), (0.9, 0.12), (1.45, 0.08), (2.0, -0.18), (2.2, -0.34)])
    low = curve_of([(-2.1, -0.3), (-1.8, -0.5), (-1.0, -0.56), (1.0, -0.56), (1.8, -0.54), (2.2, -0.46)])
    wide = curve_of([(-2.1, 0.8), (-1.7, 0.95), (-1.1, 1.0), (-0.1, 0.88), (0.6, 0.88), (1.3, 0.96), (1.8, 0.86), (2.2, 0.5)])

    def shell(u, v):
        x = -2.1 + 4.3 * v
        y, z = section(wide(x), (top(x) - low(x)) / 2, (top(x) + low(x)) / 2, 0.55)(u * TAU)
        return (x, y, z)

    grid("shell", shell, 72, 72, red, body, wrap=True, subsurf=1)
    for x in (-2.09, 2.19):
        add("cap", [shell(i / 72, 0 if x < 0 else 1) for i in range(72)], [tuple(range(72))], black, body)
    roof = curve_of([(-1.75, 0.22), (-1.2, 0.44), (-0.55, 0.68), (0.0, 0.7), (0.5, 0.5), (1.15, 0.05)])

    def cabin(u, v, grow=0.0):
        x = -1.75 + 2.9 * v
        w = 0.74 * (1 - 0.35 * abs(v - 0.45) ** 1.5) + grow
        a = u * math.pi
        z = max(0.02, roof(x) + grow)
        return (x, w * math.copysign(abs(math.cos(a)) ** 0.6, math.cos(a)), z * math.sin(a) ** 0.6)

    grid("cabin", cabin, 40, 48, glass, body, subsurf=1)
    grid("roof", lambda u, v: cabin(0.26 + 0.48 * u, 0.02 + 0.6 * v, 0.018), 24, 32, red, body, solid=0.02)
    for s in (0, 1):
        tube("pillar", [cabin(0.24 if s == 0 else 0.76, v / 10, 0.015) for v in range(1, 10)], 0.035, red, body, steps=3)
        tube("arch", [cabin(0.02 if s == 0 else 0.98, v / 12, 0.02) for v in range(1, 12)], 0.02, c, body, steps=3)
    wheels = []
    for x in (-1.28, 1.28):
        for s in (-1, 1):
            y = s * (0.9 if x < 0 else 0.86)
            arch = empty(body, (x, y - s * 0.045, -0.44), (math.pi / 2, 0, 0))
            lathe("well", [(0, -0.09), (0.45, -0.09), (0.45, 0.09), (0, 0.09)], black, arch, steps=0)
            e = empty(root, (x, y, -0.5), (math.pi / 2, 0, 0))
            e.scale = (0.86, 0.86, 0.86)
            torus("tyre", (0, 0, 0), 0.35, 0.115, tyre, e)
            lathe("rim", [(0.3, 0.1), (0.33, 0.1), (0.33, -0.1), (0.3, -0.1)], g, e, steps=0, seg=64)
            lathe("disc", [(0, 0.02), (0.26, 0.02), (0.26, -0.02), (0, -0.02)], c, e, steps=0, seg=48)
            for i in range(10):
                a = i / 10 * TAU
                side = 0.07 * -s
                tube("spoke", [(0.04 * math.cos(a), 0.04 * math.sin(a), side * 1.4), (0.31 * math.cos(a), 0.31 * math.sin(a), side)], 0.022, g, e, steps=1, seg=8)
            ball("cap", (0, 0, -0.1 * s), 0.055, c, e, 20)
            wheels.append(e)
    for s in (-1, 1):
        lamp_at = [(1.72, 0.76 * s, -0.09), (1.92, 0.62 * s, -0.17), (2.05, 0.42 * s, -0.24)]
        tube("lamp", lamp_at, 0.05, lamp, body)
        tube("stop", [(-2.06, 0.72 * s, 0.1), (-2.12, 0.4 * s, 0.12)], 0.045, stop, body)
        slab("intake", [(-0.75, -0.02), (-0.3, -0.12), (-0.25, -0.3), (-0.7, -0.3)], 0.06, black, body, 0.02, 0.93 * s)
        box("skirt", (0, 0.86 * s, -0.55), (1.75, 0.14, 0.09), black, body, 0.03)
        ball("mirror", (0.62, 0.98 * s, 0.32), (0.1, 0.13, 0.07), red, body, 24)
        tube("mirror arm", [(0.62, 0.76 * s, 0.2), (0.62, 0.92 * s, 0.3)], 0.022, black, body, steps=2)
        box("wing post", (-1.82, 0.52 * s, 0.44), (0.16, 0.05, 0.34), black, body, 0.015)
        torus("pipe", (-2.12, 0.3 * s, -0.28), 0.08, 0.025, c, body, (0, math.pi / 2, 0), 32)
    box("wing", (-1.88, 0, 0.64), (0.42, 1.84, 0.06), black, body, 0.025, (0, -0.12, 0))
    box("splitter", (2.02, 0, -0.52), (0.42, 1.5, 0.06), black, body, 0.025)
    box("grille", (2.12, 0, -0.36), (0.12, 0.72, 0.14), black, body, 0.03)
    base = empty(None, rot=(0.24, 0, -0.68))
    root.parent = base
    root.location = (0, 0, 0.05)

    def pose(t):
        for w in wheels:
            w.rotation_euler = Matrix.Rotation(math.pi / 2, 3, "X").to_euler()
            w.rotation_euler.rotate(Matrix.Rotation(t * TAU * 2 / 10 * 3, 3, "Y"))
        body.location.z = 0.012 * math.sin(t * TAU * 3)
        body.rotation_euler = (0, 0.008 * math.sin(t * TAU * 2), 0)

    return pose, 4.75


def yacht(root):
    white = mat("white", (0.95, 0.96, 0.98), rough=0.12, coat=1)
    navy = mat("navy", (0.008, 0.03, 0.16), rough=0.12, coat=1, metallic=0.3)
    glass = mat("glass", (0.02, 0.06, 0.12), rough=0.03, coat=1, metallic=0.4)
    wood = mat("teak", (0.45, 0.19, 0.06), rough=0.45, coat=0.4)
    sea = mat("sea", (0.01, 0.28, 0.5), rough=0.06, coat=1, fuzz=0.25)
    foam = mat("foam", (0.9, 0.97, 1), rough=0.6, sss=0.2)
    g, c = gold(), chrome()
    boat = empty(root)
    half = curve_of([(-2.1, 0.6), (-1, 0.7), (0.2, 0.68), (1.2, 0.46), (1.9, 0.18), (2.3, 0.015)])
    deck = curve_of([(-2.1, 0.0), (-0.5, 0.04), (1, 0.16), (2.3, 0.42)])
    keel = curve_of([(-2.1, -0.62), (0.8, -0.66), (1.5, -0.5), (2.0, -0.1), (2.3, 0.36)])

    def side(x, k):
        s = abs(k)
        return (x, math.copysign(half(x) * s**0.45, k), keel(x) + (deck(x) - keel(x)) * s**1.6)

    grid("hull", lambda u, v: side(-2.1 + 4.4 * v, u * 2 - 1), 48, 64, navy, boat, solid=0.03)
    add("stern", [side(-2.1, i / 24 * 2 - 1) for i in range(25)], [tuple(range(25))], navy, boat, smooth=False)
    grid("deck", lambda u, v: (-2.1 + 4.38 * v, (u * 2 - 1) * half(-2.1 + 4.38 * v) * 0.97, deck(-2.1 + 4.38 * v) - 0.03), 8, 48, wood, boat)
    for s in (-1, 1):
        tube("gunwale", [(x, s * half(x), deck(x)) for x in (-2.1 + 4.4 * i / 20 for i in range(21))], 0.045, white, boat, steps=3)
        tube("stripe", [side(-2.05 + 4.2 * i / 20, s * 0.8) for i in range(21)], 0.02, g, boat, steps=3)
        rail = [(x, s * half(x) * 0.95, deck(x) + 0.24) for x in (0.5 + 1.75 * i / 8 for i in range(9))]
        tube("rail", rail, 0.014, c, boat, steps=3)
        for p in rail[::2]:
            tube("post", [p, (p[0], p[1], p[2] - 0.24)], 0.012, c, boat, steps=1)
    for lo, hi, back, front, w, rake in ((0.02, 0.44, -1.55, 0.95, 1.06, 0.5), (0.44, 0.82, -1.2, 0.35, 0.86, 0.45), (0.82, 1.1, -0.85, -0.05, 0.62, 0.35)):
        h = hi - lo
        slab("cabin", [(back, lo), (front, lo), (front - rake, hi), (back - 0.12, hi)], w, white, boat, 0.06)
        cut = lambda k: front - rake * k
        slab("window", [(back + 0.18, lo + h * 0.3), (cut(0.3) - 0.1, lo + h * 0.3), (cut(0.76) - 0.1, lo + h * 0.76), (back + 0.1, lo + h * 0.76)], w + 0.02, glass, boat, 0.01)
        add("windshield", [(cut(0.28) + 0.012, -w * 0.42, lo + h * 0.28), (cut(0.28) + 0.012, w * 0.42, lo + h * 0.28), (cut(0.8) + 0.012, w * 0.4, lo + h * 0.8), (cut(0.8) + 0.012, -w * 0.4, lo + h * 0.8)], [(0, 1, 2, 3)], glass, boat, solid=0.025)
        box("eave", ((back + front - rake) / 2 - 0.12, 0, hi + 0.01), (front - rake - back + 0.34, w + 0.12, 0.05), white, boat, 0.02)
    tube("mast", [(-0.6, 0, 1.1), (-0.7, 0, 1.55)], 0.035, white, boat, steps=1)
    radar = box("radar", (-0.68, 0, 1.5), (0.1, 0.5, 0.06), white, boat, 0.02)
    ball("dome", (-0.35, 0, 1.2), 0.12, white, boat, 32)
    ball("beacon", (-0.71, 0, 1.6), 0.045, mat("beacon", (1, 0.75, 0.3), glow=4), boat, 16)

    def water(u, v, t=0):
        a, r = u * TAU, v
        x, y = 2.4 * r * math.cos(a), 1.2 * r * math.sin(a)
        return (x, y, -0.36 + 0.035 * math.sin(x * 5 + y * 3) * (1 - r) - 0.12 * r**6)

    grid("sea", water, 96, 24, sea, root, wrap=True)
    rnd = random.Random(3)
    for i in range(70):
        s = rnd.choice((-1, 1))
        k = rnd.random()
        x = 1.75 - 3.9 * k
        ball("foam", (x, s * (min(0.62, half(min(2.2, x))) * 0.93 + 0.05 + rnd.uniform(0, 0.2) * (0.3 + k)), -0.34), (k * 0.08 + 0.05, rnd.uniform(0.03, 0.08), 0.022), foam, root, 12)
    base = empty(None, rot=(0.3, 0, -0.6))
    root.parent = base
    root.location = (-0.12, 0, -0.1)

    def pose(t):
        boat.rotation_euler = (0.035 * math.sin(t * TAU), -0.03 * math.sin(t * TAU + 1), 0)
        boat.location.z = 0.03 * math.sin(t * TAU)
        radar.rotation_euler = (0, 0, t * math.pi)

    return pose, 5.0


def castle(root):
    stone = mat("stone", (0.93, 0.86, 0.84), rough=0.5, coat=0.2)
    roof = mat("roof", (0.2, 0.05, 0.62), rough=0.2, coat=1, metallic=0.35)
    pink = mat("pink roof", (0.95, 0.1, 0.34), rough=0.2, coat=1, metallic=0.3)
    grass = mat("grass", (0.09, 0.42, 0.08), rough=0.8, sheen=0.5, fuzz=0.4)
    rock = mat("rock", (0.3, 0.19, 0.2), rough=0.8, fuzz=0.6)
    door = mat("door", (0.2, 0.07, 0.02), rough=0.5)
    light = mat("window", (1, 0.42, 0.04), glow=1.8)
    g = gold()
    lathe("rock", [(0, -1.75), (0.35, -1.6), (0.8, -1.3), (1.2, -1.12), (1.55, -0.95), (1.62, -0.82)], rock, root)
    lathe("grass", [(1.62, -0.84), (1.6, -0.76), (1.4, -0.72), (0, -0.7)], grass, root, steps=4)
    flags = []

    def tower(x, y, r, lo, hi, tall, m, flag=False):
        e = empty(root, (x, y, 0))
        lathe("tower", [(0, lo), (r * 1.1, lo), (r, lo + 0.12), (r, hi - 0.14), (r * 1.22, hi), (r * 1.22, hi + 0.06), (0, hi + 0.06)], stone, e, steps=0, seg=48)
        lathe("roof", [(r * 1.32, hi + 0.04), (r * 0.95, hi + tall * 0.25), (r * 0.45, hi + tall * 0.62), (0.0, hi + tall)], m, e, steps=8, seg=48)
        torus("eave", (0, 0, hi + 0.05), r * 1.28, 0.03, g, e)
        ball("tip", (0, 0, hi + tall), 0.05, g, e, 20)
        a = math.atan2(y - 3, x)
        for k in (0.35, 0.72):
            z = lo + (hi - lo) * k
            for b in (-math.pi / 2, -math.pi / 2 + 1.0, -math.pi / 2 - 1.0):
                o = ball("window", (r * math.cos(b), r * math.sin(b), z), (0.03, r * 0.22, r * 0.36), light, e, 20)
                o.rotation_euler = (0, 0, b)
        if flag:
            tube("pole", [(0, 0, hi + tall), (0, 0, hi + tall + 0.34)], 0.014, g, e, steps=1)
            f = empty(e, (0, 0, hi + tall + 0.24))
            add("flag", [(0, 0, 0.1), (0.3, 0, 0.0), (0, 0, -0.1)], [(0, 1, 2)], pink if m is roof else roof, f, solid=0.015)
            flags.append(f)

    tower(0, 0.25, 0.42, -0.72, 0.95, 0.85, roof, True)
    tower(-0.52, 0.0, 0.25, -0.72, 0.55, 0.62, pink, True)
    tower(0.52, 0.0, 0.25, -0.72, 0.72, 0.62, pink, True)
    tower(-1.05, -0.45, 0.24, -0.72, 0.12, 0.55, roof)
    tower(1.05, -0.45, 0.24, -0.72, 0.12, 0.55, roof)
    tower(-0.95, 0.65, 0.22, -0.72, 0.3, 0.55, pink)
    tower(0.95, 0.65, 0.22, -0.72, 0.3, 0.55, pink)
    for x, y, w, rot in ((0, -0.62, 2.0, 0), (-1.02, 0.1, 1.0, math.pi / 2), (1.02, 0.1, 1.0, math.pi / 2)):
        e = empty(root, (x, y, -0.45), (0, 0, rot))
        box("wall", (0, 0, 0), (w, 0.16, 0.56), stone, e, 0.02)
        n = round(w / 0.2)
        for i in range(n):
            box("merlon", (-w / 2 + (i + 0.5) * w / n, 0, 0.33), (w / n * 0.55, 0.18, 0.12), stone, e, 0.015)
    arch = lambda r, z: [(-r, -0.72), (r, -0.72)] + [(r * math.cos(a), z + r * math.sin(a)) for a in (math.pi * i / 14 for i in range(15))]
    slab("gate frame", arch(0.3, -0.42), 0.26, g, root, 0.02, -0.63)
    slab("gate", arch(0.23, -0.42), 0.3, door, root, 0.01, -0.64)
    box("keep", (0, 0.1, -0.2), (1.0, 0.6, 1.0), stone, root, 0.03)
    slab("path", [(-0.24, -0.72), (0.24, -0.72), (0.24, -0.69), (-0.24, -0.69)], 0.7, mat("path", (0.85, 0.66, 0.42), rough=0.7), root, 0.005, -1.05)
    rnd = random.Random(5)
    for i in range(16):
        a = i / 16 * TAU + rnd.uniform(-0.1, 0.1)
        if abs(a - 1.5 * math.pi) < 0.3:
            continue
        r = 1.42
        lathe("tree", [(0, 0.34), (0.05, 0.22), (0.12, 0.02), (0, 0)], grass, empty(root, (r * math.cos(a), r * math.sin(a), -0.74)), steps=3, seg=20)
    clouds = []
    puffy = mat("cloud", (1, 0.97, 1), rough=0.8, sss=0.4)
    for s, z in ((-1, -1.0), (1, -1.25)):
        e = empty(root, (1.3 * s, -0.9, z))
        for x, r in ((-0.26, 0.17), (0, 0.25), (0.27, 0.18), (0.1, 0.2)):
            ball("cloud", (x, 0.05 * x, r * 0.4), (r * 1.15, r, r * 0.85), puffy, e, 28)
        clouds.append((e, s))
    base = empty(None, rot=(0.2, 0, 0))
    root.parent = base
    root.location.z = -0.02

    def pose(t):
        root.rotation_euler = (0, 0, 0.42 * math.sin(t * TAU))
        root.location.z = -0.1 + 0.05 * math.sin(t * TAU + 1)
        for i, f in enumerate(flags):
            f.rotation_euler = (0, 0, 0.35 * math.sin((t * 3 + i * 0.3) * TAU))
        for e, s in clouds:
            e.location.x = 1.3 * s + 0.08 * math.sin(t * TAU)

    return pose, 4.6


def jet(root):
    white = mat("white", (0.95, 0.96, 0.98), rough=0.1, coat=1)
    navy = mat("navy", (0.01, 0.025, 0.14), rough=0.12, coat=1, metallic=0.3)
    glass = mat("glass", (0.02, 0.05, 0.1), rough=0.02, coat=1, metallic=0.4)
    g, c = gold(), chrome()
    dark = mat("intake", (0.01, 0.01, 0.012), rough=0.5)
    plane = empty(root)
    axis = empty(plane, rot=(0, math.pi / 2, 0))
    body = [(0.0, 2.35), (0.1, 2.28), (0.24, 2.0), (0.35, 1.5), (0.38, 0.9), (0.38, -0.8), (0.3, -1.5), (0.16, -2.05), (0.05, -2.3), (0, -2.32)]
    lathe("body", body, white, axis)
    path = smooth_path([(z, r, 0) for r, z in body[::-1]], 12)

    def radius(x):
        return next((a.y + (b.y - a.y) * (x - a.x) / max(1e-6, b.x - a.x) for a, b in zip(path, path[1:]) if a.x <= x <= b.x), 0.05)

    for s in (-1, 1):
        for lean, m, w in ((-0.25, g, 0.028), (-0.42, navy, 0.05)):
            tube("stripe", [(x, s * radius(x) * math.cos(lean), radius(x) * math.sin(lean)) for x in (-2.0 + 4.0 * i / 24 for i in range(25))], w, m, plane, steps=2, seg=12)
        for i in range(7):
            x = -0.75 + i * 0.3
            r = radius(x)
            o = ball("window", (x, s * r * 0.965, r * 0.26), (0.075, 0.03, 0.095), glass, plane, 24)
            o.rotation_euler = (0.26 * s, 0, 0)
        o = grid("cockpit", lambda u, v, s=s: (1.55 + 0.42 * v, s * (radius(1.55 + 0.42 * v) + 0.012) * math.cos(0.42 + 0.95 * u), (radius(1.55 + 0.42 * v) + 0.012) * math.sin(0.42 + 0.95 * u)), 12, 12, glass, plane, solid=0.01)

        def surface(outline, thick, m, loc, rot):
            flat = slab("wing", outline if s < 0 else [(x, -z) for x, z in outline][::-1], thick, m, empty(plane, loc, rot), 0.03)
            flat.rotation_euler = (math.pi / 2, 0, 0)
            return flat

        surface([(0.65, 0.2), (-0.1, 1.2), (-0.62, 2.05), (-0.95, 2.05), (-0.75, 1.0), (-0.65, 0.2)], 0.07, white, (0, 0, -0.18), (0.07 * s, 0, 0))
        tip = slab("winglet", [(-0.62, 0.0), (-0.95, 0.0), (-1.12, 0.42), (-0.95, 0.42)], 0.05, navy, plane, 0.015, 2.04 * s)
        tip.location.z = -0.06
        surface([(-1.72, 0.0), (-2.15, 0.75), (-2.38, 0.75), (-2.2, 0.0)], 0.05, white, (0, 0, 0.95), (0, 0, 0))
        e = empty(plane, (-1.05, 0.56 * s, 0.14), (0, math.pi / 2, 0))
        lathe("engine", [(0.17, 0.5), (0.22, 0.52), (0.245, 0.4), (0.24, -0.1), (0.17, -0.5), (0.13, -0.5)], navy, e, seg=48)
        torus("lip", (0, 0, 0.5), 0.2, 0.028, c, e, seg=48)
        lathe("fan", [(0, 0.44), (0.19, 0.36), (0.19, -0.42), (0, -0.44)], dark, e, steps=0, seg=48)
        ball("spinner", (0, 0, 0.42), (0.06, 0.06, 0.1), c, e, 20)
        box("pylon", (-1.05, 0.38 * s, 0.12), (0.5, 0.26, 0.07), white, plane, 0.02)
    slab("tail", [(-1.35, 0.25), (-1.75, 0.95), (-2.28, 0.98), (-2.12, 0.15)], 0.08, navy, plane, 0.03)
    slab("tail stripe", [(-1.55, 0.5), (-1.63, 0.64), (-2.22, 0.64), (-2.2, 0.5)], 0.1, g, plane, 0.01)
    ball("light", (-0.95, -2.06, -0.02), 0.04, mat("port", (1, 0.05, 0.03), glow=5), plane, 12)
    base = empty(None, rot=(0.42, 0.0, -0.72))
    root.parent = base
    root.location = (0.12, 0, 0.08)

    def pose(t):
        plane.rotation_euler = (0.09 * math.sin(t * TAU), -0.1 + 0.03 * math.sin(t * TAU + 1), 0)
        plane.location.z = 0.06 * math.sin(t * TAU + 0.5)

    return pose, 4.75


def universe(root):
    planet = mat("planet", (0.4, 0.1, 0.9), rough=0.22, coat=1, swirl=0.5, ramp=(2, [(-1.0, (0.03, 0.02, 0.3)), (-0.6, (0.22, 0.03, 0.7)), (-0.25, (0.95, 0.12, 0.55)), (0.0, (1, 0.5, 0.2)), (0.2, (0.95, 0.14, 0.6)), (0.55, (0.12, 0.12, 0.85)), (1.0, (0.02, 0.45, 0.8))]))
    g = gold()
    diamond = mat("diamond", (0.92, 0.97, 1), rough=0.02, metallic=0.75)
    ruby = mat("ruby", (0.95, 0.005, 0.06), rough=0.02, coat=1, metallic=0.3)
    sapphire = mat("sapphire", (0.02, 0.12, 0.95), rough=0.02, coat=1, metallic=0.3)
    star = mat("star", (1, 0.8, 0.35), glow=2.5, metallic=0.4)
    ball("planet", (0, 0, 0), 0.98, planet, root, 96).rotation_euler = (0.2, 0.35, 0)
    tilt = empty(root, rot=(0.36, 0.32, 0))
    spin = empty(tilt)
    rainbow = mat("dust", (1, 0.75, 0.45), rough=0.3, metallic=0.8, alpha=0.75)
    violet = mat("violet dust", (0.65, 0.3, 1), rough=0.25, metallic=0.8, alpha=0.8)
    for lo, hi, m in ((1.22, 1.3, g), (1.34, 1.52, violet), (1.55, 1.6, g), (1.64, 1.84, rainbow), (1.87, 1.94, g)):
        lathe("belt", [(lo, 0.012), (hi, 0.012), (hi, -0.012), (lo, -0.012)], m, tilt, steps=0, seg=160)
    for i in range(24):
        a = i / 24 * TAU
        gem("gem", (1.575 * math.cos(a), 1.575 * math.sin(a), 0.05), 0.075 if i % 2 else 0.1, diamond if i % 2 else (ruby if i % 4 else sapphire), spin, (0, 0, 1))
    orbits = []
    for rot, r, size, m, phase in (((1.25, 0.5, 0), 1.6, 0.17, mat("moon", (0.05, 0.75, 0.85), rough=0.15, coat=1, swirl=0.6, ramp=(2, [(-0.17, (0.01, 0.2, 0.6)), (0, (0.05, 0.85, 0.75)), (0.17, (0.9, 1, 0.95))])), 0.1), ((1.35, -0.75, 0), 1.75, 0.13, g, 0.6)):
        e = empty(root, rot=rot)
        torus("orbit", (0, 0, 0), r, 0.012, g, e, seg=128)
        o = empty(e)
        ball("moon", (r * math.cos(phase * TAU), r * math.sin(phase * TAU), 0), size, m, o, 40)
        orbits.append(o)
    stars = []
    rnd = random.Random(11)
    for i in range(11):
        a = (i + 0.3) / 11 * TAU
        r = rnd.uniform(1.5, 1.95)
        e = empty(root, (r * math.cos(a), rnd.uniform(-0.4, 0.4), r * math.sin(a)))
        size = rnd.uniform(0.09, 0.17)
        outline = [((size if k % 2 == 0 else size * 0.42) * math.sin(k / 10 * TAU), (size if k % 2 == 0 else size * 0.42) * math.cos(k / 10 * TAU)) for k in range(10)]
        slab("star", outline, 0.05, star, e, 0.012)
        stars.append(e)

    def pose(t):
        spin.rotation_euler = (0, 0, t * TAU / 6)
        root.rotation_euler = (0.05 * math.sin(t * TAU), 0.06 * math.cos(t * TAU), 0)
        for i, o in enumerate(orbits):
            o.rotation_euler = (0, 0, t * TAU * (1 if i == 0 else -1))
        for i, s in enumerate(stars):
            s.scale = (1 + 0.35 * math.sin((t + i * 0.27) * TAU),) * 3
            s.rotation_euler = (0, 0.3 * math.sin((t + i * 0.17) * TAU), 0)

    return pose, 4.35


def star_outline(size, inner=0.5, points=5):
    return [((size if k % 2 == 0 else size * inner) * math.sin(k / points * math.pi), (size if k % 2 == 0 else size * inner) * math.cos(k / points * math.pi)) for k in range(points * 2)]


def lollipop(root):
    white = mat("white", (1, 0.96, 0.94), rough=0.12, coat=1, sss=0.2)
    red = mat("candy", (1, 0.05, 0.25), rough=0.1, coat=1, sss=0.2)
    head = empty(root, (0, 0, 0.6), (math.pi / 2, 0, 0))
    for i, m in enumerate((red, white, mat("orange", (1, 0.5, 0.03), rough=0.1, coat=1, sss=0.2))):
        path = []
        for k in range(121):
            r = 0.06 + 0.9 * k / 120
            a = i / 3 * TAU + r / 0.57 * TAU
            path.append((r * math.cos(a), r * math.sin(a), 0))
        tube("swirl", path, lambda t: 0.05 + 0.075 * min(1, t * 5, (1 - t) * 7), m, head, steps=2, seg=20)
    ball("back", (0, 0, 0), (1.0, 1.0, 0.09), white, head, 64)
    tube("stick", [(0, 0, -0.35), (0, 0, -1.2), (0, 0, -2.0)], 0.075, white, root, steps=2)
    for s in (-1, 1):
        o = grid("bow", lambda u, v: tuple(c * 0.27 for c in heart_at(u, v, 0.4)), 48, 16, red, empty(root, (0.26 * s, -0.1, -0.72)), wrap=True)
        o.rotation_euler = (0, -s * math.pi / 2, 0)
    ball("knot", (0, -0.14, -0.72), 0.1, red, root, 24)
    root.location.z = 0.18
    return lambda t: setattr(root, "rotation_euler", (0, 0.1 * math.sin(t * TAU), 0.5 * math.sin(t * TAU))), 3.9


def star(root):
    m = mat("star", (1, 0.6, 0.03), rough=0.12, coat=1, metallic=0.35, sss=0.1)
    black = mat("eye", (0.03, 0.012, 0.01), rough=0.06, coat=1)
    blush = mat("blush", (1, 0.22, 0.2), rough=0.4)
    outline = star_outline(1.45, 0.56)

    def puffy(u, v):
        k = (u % 1) * 10
        i, f = int(k) % 10, k % 1
        a, b = outline[i], outline[(i + 1) % 10]
        s = math.sin(v * math.pi)
        return ((a[0] + (b[0] - a[0]) * f) * s, -math.cos(v * math.pi) * 0.42, (a[1] + (b[1] - a[1]) * f) * s)

    grid("star", puffy, 60, 20, m, root, wrap=True, subsurf=2)
    for s in (-1, 1):
        ball("eye", (0.24 * s, -0.42, 0.1), (0.085, 0.05, 0.13), black, root, 24)
        ball("glint", (0.24 * s - 0.03, -0.465, 0.15), 0.025, mat("glint", (1, 1, 1), glow=2), root, 12)
        ball("blush", (0.45 * s, -0.37, -0.1), (0.1, 0.03, 0.06), blush, root, 20)
    tube("smile", [(-0.12, -0.44, -0.08), (0, -0.46, -0.17), (0.12, -0.44, -0.08)], 0.026, black, root)

    def pose(t):
        root.rotation_euler = (0, 0.12 * math.sin(t * TAU), 0.4 * math.sin(t * TAU))
        root.location.z = -0.05 + 0.06 * math.sin(t * TAU * 2)

    return pose, 3.4


def icecream(root):
    waffle = mat("waffle", (0.85, 0.46, 0.14), rough=0.45, coat=0.3)
    ridge = mat("ridge", (0.68, 0.31, 0.07), rough=0.45, coat=0.3)
    lathe("cone", [(0.02, -1.95), (0.66, 0.0), (0.7, 0.05), (0.6, 0.06), (0, 0.0)], waffle, root, steps=0)
    radius = lambda z: 0.02 + 0.64 * (z + 1.95) / 1.95
    for i in range(10):
        for s in (-1, 1):
            path = []
            for k in range(25):
                z = -1.9 + 1.88 * k / 24
                a = i / 10 * TAU + s * 1.1 * k / 24
                path.append((radius(z) * math.cos(a), radius(z) * math.sin(a), z))
            tube("ridge", path, 0.02, ridge, root, steps=1, seg=8)
    torus("lip", (0, 0, 0.03), 0.68, 0.06, waffle, root)
    for name, color, loc, r in (("strawberry", (1, 0.3, 0.45), (-0.36, 0.05, 0.4), 0.52), ("mint", (0.35, 0.9, 0.68), (0.36, 0.1, 0.42), 0.52), ("vanilla", (1, 0.84, 0.5), (0, -0.08, 1.05), 0.54)):
        m = mat(name, color, rough=0.5, sss=0.25, coat=0.15, fuzz=0.5)
        ball("scoop", loc, r, m, root, 64)
        for i in range(12):
            a = i / 12 * TAU
            ball("skirt", (loc[0] + r * 0.88 * math.cos(a), loc[1] + r * 0.88 * math.sin(a), loc[2] - r * 0.5), (0.15, 0.15, 0.11), m, root, 20)
    choc = mat("chocolate", (0.13, 0.035, 0.01), rough=0.08, coat=1)
    sauce = lambda u, v: tuple((0.56 * math.sin(v * (1.05 + 0.3 * math.sin(u * TAU * 5))) * math.cos(u * TAU), 0.56 * math.sin(v * (1.05 + 0.3 * math.sin(u * TAU * 5))) * math.sin(u * TAU) - 0.08, 1.06 + 0.56 * math.cos(v * (1.05 + 0.3 * math.sin(u * TAU * 5)))))
    grid("sauce", sauce, 96, 20, choc, root, wrap=True, solid=0.05, subsurf=1)
    ball("cherry", (0, -0.08, 1.74), 0.17, mat("cherry", (0.8, 0.005, 0.03), rough=0.08, coat=1), root)
    tube("stem", [(0, -0.08, 1.88), (0.06, -0.08, 2.05), (0.17, -0.08, 2.14)], 0.018, mat("stem", (0.1, 0.3, 0.04)), root)
    stick = mat("wafer", (0.6, 0.27, 0.07), rough=0.5)
    tube("wafer", [(0.35, 0.3, 0.9), (0.62, 0.4, 1.6), (0.72, 0.44, 1.85)], 0.075, stick, root)
    root.location.z = -0.06
    return lambda t: setattr(root, "rotation_euler", (0.12, 0.08 * math.sin(t * TAU), 0.5 * math.sin(t * TAU))), 4.5


def durian(root):
    skin = mat("skin", (0.32, 0.42, 0.05), rough=0.4, coat=0.3, sss=0.1)
    tip = mat("spike", (0.5, 0.55, 0.1), rough=0.38, coat=0.35, ramp=(2, [(0, (0.24, 0.34, 0.03)), (0.24, (0.75, 0.68, 0.2))]))
    flesh = mat("flesh", (1, 0.68, 0.12), rough=0.3, coat=0.5, sss=0.35)
    inside = mat("inside", (1, 0.9, 0.68), rough=0.6, sss=0.2)
    twig = mat("twig", (0.3, 0.17, 0.06), rough=0.6)
    size = Vector((1.12, 1.0, 1.25))
    body = empty(root, rot=(0, 0.16, 0))
    front = Vector((0.1, -1, -0.05)).normalized()
    ball("skin", (0, 0, 0), tuple(size), skin, body, 64)
    n = 330
    for i in range(n):
        z = 1 - 2 * (i + 0.5) / n
        a = i * 2.39996
        r = math.sqrt(1 - z * z)
        d = Vector((r * math.cos(a), r * math.sin(a), z))
        # เว้นช่องที่แกะเปลือกไว้
        if (d.x - front.x) ** 2 / 0.27 + (d.z - front.z) ** 2 / 0.55 < 1 and d.y < 0:
            continue
        o = lathe("spike", [(0.12, 0), (0.07, 0.1), (0.0, 0.25)], tip, body, steps=0, seg=6)
        o.location = (d.x * size.x * 0.98, d.y * size.y * 0.98, d.z * size.z * 0.98)
        o.rotation_mode = "QUATERNION"
        o.rotation_quaternion = Vector((d.x / size.x, d.y / size.y, d.z / size.z)).to_track_quat("Z", "Y")
    ball("inside", (0.1, -0.5, -0.05), (0.66, 0.6, 0.96), inside, body, 48)
    for x, z, s in ((0.1, 0.36, 0.36), (0.06, -0.2, 0.4), (0.18, -0.62, 0.26)):
        o = ball("flesh", (x, -0.94, z), (s, 0.26, s * 0.84), flesh, body, 40)
        o.rotation_euler = (0, 0.25, 0)
    tube("twig", [(0, 0, 1.2), (0.02, 0, 1.5), (0.12, 0, 1.72)], lambda t: 0.1 + 0.03 * t, twig, body)
    root.location.z = -0.12
    return lambda t: setattr(root, "rotation_euler", (0, 0.06 * math.sin(t * TAU), 0.3 * math.sin(t * TAU))), 3.6


def giftbox(root):
    paper = mat("paper", (0.36, 0.05, 0.85), rough=0.2, coat=1, metallic=0.2)
    lid = mat("lid", (0.46, 0.09, 0.98), rough=0.18, coat=1, metallic=0.2)
    ribbon = mat("ribbon", (1, 0.62, 0.12), metallic=0.9, rough=0.22)
    dot = mat("dot", (1, 0.75, 0.95), rough=0.2, coat=1)
    box("box", (0, 0, -0.5), (1.7, 1.7, 1.3), paper, root, 0.05)
    for r, z, m in ((0, 0, ribbon),):
        box("ribbon", (0, 0, -0.5), (0.34, 1.74, 1.32), m, root, 0.02)
        box("ribbon", (0, 0, -0.5), (1.74, 0.34, 1.32), m, root, 0.02)
    top = empty(root, (0, 0, 0.25))
    box("lid", (0, 0, 0), (1.9, 1.9, 0.36), lid, top, 0.05)
    box("ribbon", (0, 0, 0), (0.36, 1.94, 0.38), ribbon, top, 0.02)
    box("ribbon", (0, 0, 0), (1.94, 0.36, 0.38), ribbon, top, 0.02)
    for s in (-1, 1):
        for x in (-0.55, 0.55):
            for z in (-0.25, -0.8):
                ball("dot", (x, 0.85 * s, z), (0.11, 0.02, 0.11), dot, root, 20)
                ball("dot", (0.85 * s, x, z), (0.02, 0.11, 0.11), dot, root, 20)
    for i in range(6):
        a = i / 6 * TAU + 0.4
        loop = empty(top, (0, 0, 0.2), (0, 0, a))

        def petal(u, v):
            b = u * math.pi * 1.0
            r = 0.72 * math.sin(b)
            return (r * math.cos(b * 0.62), (v - 0.5) * 0.3 * (0.4 + 0.6 * math.sin(b)), r * math.sin(b * 0.62) * 0.95)

        grid("petal", petal, 32, 6, ribbon, loop, solid=0.02, subsurf=1)
    ball("knot", (0, 0, 0.3), 0.14, ribbon, top, 24)
    base = empty(None, rot=(0.42, 0, 0))
    root.parent = base
    root.location.z = -0.1

    def pose(t):
        root.rotation_euler = (0, 0, 0.6 + 0.3 * math.sin(t * TAU))
        top.location.z = 0.27 + 0.05 * math.sin(t * TAU * 2)
        top.rotation_euler = (0, 0.05 * math.sin(t * TAU * 2 + 1), 0)

    return pose, 3.9


def trophy(root):
    g = gold()
    wood = mat("base", (0.03, 0.012, 0.045), rough=0.15, coat=1)
    ruby = mat("ruby", (0.95, 0.005, 0.06), rough=0.02, coat=1, metallic=0.3)
    lathe("cup", [(0, -0.55), (0.12, -0.55), (0.3, -0.42), (0.62, 0.0), (0.82, 0.55), (0.9, 1.15), (0.97, 1.28), (0.9, 1.3), (0.8, 1.1), (0.7, 0.55), (0, 0.1)], g, root, steps=6)
    lathe("stem", [(0.11, -0.5), (0.1, -0.7), (0.2, -0.8), (0.1, -0.9), (0.14, -1.05), (0.42, -1.2), (0.46, -1.28), (0, -1.28)], g, root, steps=6)
    lathe("base", [(0, -1.75), (0.72, -1.75), (0.72, -1.62), (0.6, -1.56), (0.55, -1.3), (0.5, -1.26), (0, -1.26)], wood, root, steps=0)
    torus("trim", (0, 0, -1.6), 0.66, 0.035, g, root)
    torus("rib", (0, 0, 0.98), 0.9, 0.035, g, root)
    for i in range(14):
        a = i / 14 * TAU
        gem("gem", (0.92 * math.cos(a), 0.92 * math.sin(a), 1.12), 0.07, ruby, root, (math.cos(a), math.sin(a), 0))
    for s in (-1, 1):
        tube("handle", [(0.84 * s, 0, 0.98), (1.18 * s, 0, 1.06), (1.42 * s, 0, 0.72), (1.2 * s, 0, 0.22), (0.86 * s, 0, 0.1), (0.62 * s, 0, 0.0)], 0.08, g, root)
    badge = mat("badge", (1, 0.78, 0.3), metallic=1, rough=0.1)
    for y in (-1, 1):
        e = empty(root, (0, 0.86 * y, 0.52), (0.24 * y, 0, 0))
        slab("star", star_outline(0.4, 0.45), 0.12, badge, e, 0.03)
        slab("plate", [(-0.3, -1.5 - 0.5), (0.3, -1.5 - 0.5), (0.3, -1.36 - 0.5), (-0.3, -1.36 - 0.5)], 0.05, badge, empty(root, (0, 0.6 * y, 0.5)), 0.01)
    base = empty(None, rot=(0.2, 0, 0))
    root.parent = base
    root.location.z = 0.2
    return lambda t: setattr(root, "rotation_euler", (0, 0, 0.55 * math.sin(t * TAU))), 3.75


def chest(root):
    wood = mat("wood", (0.33, 0.11, 0.025), rough=0.4, coat=0.5, fuzz=0.15)
    dark = mat("inside", (0.09, 0.025, 0.01), rough=0.7)
    g = gold()
    coin = mat("coin", (1, 0.62, 0.12), metallic=1, rough=0.16)
    jewels = [mat("jewel", c, rough=0.02, coat=1, metallic=0.3) for c in ((0.95, 0.005, 0.06), (0.02, 0.15, 0.95), (0.01, 0.7, 0.2), (0.6, 0.05, 0.95))]
    diamond = mat("diamond", (0.93, 0.98, 1), rough=0.01, metallic=0.8, glow=0.2)
    pearl = mat("pearl", (0.98, 0.9, 0.84), rough=0.12, coat=1, sss=0.2)
    w, d = 2.3, 1.4
    for y in (-1, 1):
        for k in range(3):
            box("plank", (0, y * (d / 2 - 0.05), -1.05 + k * 0.33), (w, 0.1, 0.31), wood, root, 0.025)
    for x in (-1, 1):
        box("end", (x * (w / 2 - 0.05), 0, -0.72), (0.1, d, 0.98), wood, root, 0.02)
        for s in (-1, 1):
            box("corner", (x * (w / 2 - 0.08), s * (d / 2 - 0.02), -0.72), (0.2, 0.14, 1.02), g, root, 0.025)
        box("strap", (x * 0.5, -d / 2 + 0.01, -0.72), (0.16, 0.1, 1.0), g, root, 0.02)
    box("floor", (0, 0, -1.18), (w - 0.05, d - 0.05, 0.08), dark, root, 0.01)
    box("rim", (0, -d / 2 + 0.02, -0.26), (w + 0.04, 0.12, 0.1), g, root, 0.02)
    lid = empty(root, (0, d / 2 - 0.05, -0.2), (-1.05, 0, 0))

    def arch(u, v, r=1.0, wide=w):
        a = u * math.pi
        return ((v - 0.5) * wide, -d / 2 + 0.05 - (d / 2) * r * math.cos(a), 0.58 * r * math.sin(a))

    grid("lid", arch, 24, 12, wood, lid, solid=0.09)
    for v in (0.03, 0.28, 0.72, 0.97):
        grid("lid strap", lambda u, k, v=v: arch(u, v + (k - 0.5) * 0.07, 1.05), 24, 3, g, lid, solid=0.03)
    for x in (0, 1):
        add("lid end", [arch(i / 24, 0.01 if x == 0 else 0.99) for i in range(25)], [tuple(range(25))], wood, lid, smooth=False, solid=0.06)
    lock = empty(root, (0, -d / 2 - 0.03, -0.42))
    box("lock", (0, 0, 0), (0.34, 0.1, 0.4), g, lock, 0.04)
    ball("key", (0, -0.06, 0.04), (0.055, 0.02, 0.055), dark, lock, 16)
    rnd = random.Random(6)
    ball("hoard", (0, 0, -0.62), (1.08, 0.62, 0.62), coin, root, 48)
    for i in range(230):
        x, y = rnd.uniform(-1.02, 1.02), rnd.uniform(-0.6, 0.6)
        k = 1 - (x / 1.12) ** 2 - (y / 0.75) ** 2
        z = -0.42 + 0.5 * math.sqrt(max(0, k)) + rnd.uniform(-0.03, 0.05)
        o = lathe("coin", [(0, 0.018), (0.1, 0.018), (0.115, 0.03), (0.13, 0.026), (0.13, -0.026), (0, -0.026)], coin, root, steps=0, seg=24)
        o.location, o.rotation_euler = (x, y, z), (rnd.uniform(-0.6, 0.6) - y * 0.6, rnd.uniform(-0.6, 0.6) + x * 0.5, 0)
    for i in range(16):
        x, y = rnd.uniform(-0.85, 0.85), rnd.uniform(-0.55, 0.1)
        z = -0.32 + 0.5 * math.sqrt(max(0, 1 - (x / 1.12) ** 2 - (y / 0.75) ** 2))
        gem("jewel", (x, y, z), rnd.uniform(0.1, 0.16), diamond if i % 4 == 0 else jewels[i % 4], root, (x * 0.5, -0.8, 0.7))
    necklace = [(-0.75 + 1.25 * k / 16, -0.62 - 0.1 * math.sin(k / 16 * math.pi), -0.12 - 0.34 * math.sin(k / 16 * math.pi)) for k in range(17)]
    for q in necklace:
        ball("pearl", q, 0.06, pearl, root, 16)
    base = empty(None, rot=(0.34, 0, 0))
    root.parent = base
    root.location.z = 0.05

    def pose(t):
        root.rotation_euler = (0, 0, 0.32 * math.sin(t * TAU) - 0.15)
        lid.rotation_euler = (-1.05 + 0.07 * math.sin(t * TAU * 2), 0, 0)

    return pose, 3.95


def ufo(root):
    c = mat("hull", (0.7, 0.74, 0.85), metallic=1, rough=0.17)
    purple = mat("belt", (0.32, 0.03, 0.75), rough=0.15, coat=1, metallic=0.4)
    glass = mat("dome", (0.6, 0.95, 1), rough=0.02, coat=1, alpha=0.24)
    green = mat("alien", (0.2, 0.85, 0.12), rough=0.3, coat=0.6, sss=0.2)
    black = mat("eye", (0.005, 0.005, 0.01), rough=0.04, coat=1)
    ship = empty(root)
    hull = empty(ship)
    lathe("hull", [(0, -0.42), (0.55, -0.4), (0.95, -0.24), (1.75, 0.0), (1.8, 0.05), (1.7, 0.1), (1.0, 0.3), (0.75, 0.36), (0, 0.36)], c, hull, steps=8)
    torus("rim", (0, 0, 0.05), 1.76, 0.07, purple, hull, seg=128)
    torus("collar", (0, 0, 0.36), 0.77, 0.06, gold(), hull)
    lights = []
    for i in range(12):
        a = i / 12 * TAU
        colors = ((1, 0.12, 0.35), (1, 0.6, 0.05), (0.05, 0.75, 1))
        lights.append(ball("light", (1.38 * math.cos(a), 1.38 * math.sin(a), 0.22), 0.09, mat("light", colors[i % 3], glow=2.5), hull, 20))
    lathe("dome", [(0.75, 0.36), (0.74, 0.62), (0.58, 0.95), (0.3, 1.13), (0, 1.18)], glass, ship)
    e = empty(ship, (0, -0.05, 0.6))
    ball("body", (0, 0, -0.14), (0.22, 0.18, 0.24), green, e, 32)
    ball("head", (0, 0, 0.2), (0.33, 0.28, 0.27), green, e, 48)
    for s in (-1, 1):
        o = ball("eye", (0.14 * s, -0.24, 0.2), (0.085, 0.05, 0.12), black, e, 24)
        o.rotation_euler = (0, 0.35 * s, 0)
        ball("glint", (0.14 * s - 0.02, -0.29, 0.25), 0.02, mat("glint", (1, 1, 1), glow=2), e, 10)
    tube("smile", [(-0.07, -0.265, 0.05), (0, -0.27, 0.02), (0.07, -0.265, 0.05)], 0.012, black, e)
    lathe("emitter", [(0.42, -0.4), (0.4, -0.5), (0.3, -0.52), (0, -0.52)], purple, ship, steps=0)
    beams = []
    for r, a, k in ((0.95, 0.16, 2.0), (0.62, 0.24, 2.6)):
        b = mat("beam", (0.35, 1, 0.75), rough=1, glow=k * 0.35, alpha=a)
        o = lathe("beam", [(0.34 * r, -0.52), (r, -1.75)], b, empty(ship), steps=0)
        beams.append(o)
    love = empty(ship, (0, 0, -1.2))
    grid("love", lambda u, v: tuple(q * 0.3 for q in heart_at(u, v, 0.55)), 64, 24, mat("love", (1, 0.02, 0.14), rough=0.12, coat=1, glow=0.8), love, wrap=True, subsurf=1)
    base = empty(None, rot=(0.3, 0, 0))
    root.parent = base
    root.location.z = 0.3

    def pose(t):
        hull.rotation_euler = (0, 0, t * TAU / 4)
        ship.rotation_euler = (0, 0.09 * math.sin(t * TAU), 0)
        ship.location.z = 0.05 * math.sin(t * TAU * 2)
        love.rotation_euler = (0, 0, 0.7 * math.sin(t * TAU))
        love.location.z = -1.2 + 0.1 * math.sin(t * TAU)
        for o in beams:
            o.scale = (1 + 0.05 * math.sin(t * TAU * 3),) * 2 + (1,)

    return pose, 3.95


def helicopter(root):
    body = mat("body", (0.01, 0.42, 0.5), rough=0.14, coat=1, metallic=0.3)
    white = mat("white", (0.95, 0.96, 0.98), rough=0.12, coat=1)
    glass = mat("glass", (0.015, 0.04, 0.08), rough=0.02, coat=1, metallic=0.4)
    dark = mat("blade", (0.03, 0.03, 0.04), rough=0.3, coat=0.5)
    g, c = gold(), chrome()
    craft = empty(root)
    axis = empty(craft, rot=(0, math.pi / 2, 0))
    ball("cabin", (0.35, 0, 0), (1.12, 0.66, 0.68), body, craft, 72)
    # กระจกหน้าเป็นเปลือกบาง ๆ นอกห้องโดยสาร
    def pane(u, v):
        a, b = (u - 0.5) * 2.5, -0.35 + 1.2 * v
        return (0.35 + 1.135 * math.cos(a) * math.cos(b), 0.675 * math.sin(a) * math.cos(b), 0.695 * math.sin(b))

    grid("glass", pane, 48, 24, glass, craft)
    tube("pillar", [pane(0.5, v / 8) for v in range(9)], 0.022, body, craft, steps=2)
    lathe("boom", [(0.4, -0.4), (0.22, -1.1), (0.12, -2.0), (0.09, -2.35), (0, -2.38)], body, empty(axis, (-0.12, 0, 0)))
    for s in (-1, 1):
        tube("stripe", [(-0.1, 0.585 * s, -0.22), (-0.45, 0.45 * s, -0.12), (-1.1, 0.23 * s, 0.05), (-2.2, 0.11 * s, 0.1)], 0.03, g, craft)
        tube("skid", [(-0.75, 0.5 * s, -0.95), (0.3, 0.5 * s, -0.97), (1.05, 0.5 * s, -0.95), (1.3, 0.5 * s, -0.8)], 0.05, c, craft)
        for x in (-0.25, 0.75):
            tube("strut", [(x, 0.3 * s, -0.5), (x, 0.46 * s, -0.75), (x, 0.5 * s, -0.95)], 0.035, c, craft)
    box("engine", (-0.05, 0, 0.7), (1.0, 0.5, 0.3), white, craft, 0.1)
    slab("fin", [(-2.05, 0.1), (-2.3, 0.75), (-2.6, 0.78), (-2.45, 0.05), (-2.6, -0.35), (-2.4, -0.35)], 0.07, white, craft, 0.02)
    box("tail plane", (-1.75, 0, 0.14), (0.3, 0.95, 0.05), white, craft, 0.02)
    tube("mast", [(0, 0, 0.8), (0, 0, 1.1)], 0.06, c, craft, steps=1)
    rotor = empty(craft, (0, 0, 1.12))
    ball("hub", (0, 0, 0), (0.16, 0.16, 0.08), c, rotor, 24)
    for i in range(4):
        e = empty(rotor, rot=(0.05, 0, i / 4 * TAU))
        box("blade", (1.1, 0, 0), (2.0, 0.16, 0.025), dark, e, 0.01)
        box("tip", (2.0, 0, 0), (0.2, 0.165, 0.03), g, e, 0.01)
    lathe("disc", [(0.2, 0), (2.1, 0)], mat("blur", (0.8, 0.9, 1), rough=0.4, alpha=0.1), rotor, steps=0)
    tail = empty(craft, (-2.42, -0.12, 0.3))
    for i in range(4):
        box("blade", (0.17, 0, 0), (0.34, 0.02, 0.07), dark, empty(tail, rot=(0, i / 4 * TAU, 0)), 0.005)
    ball("cap", (0, 0, 0), 0.05, c, tail, 16)
    ball("light", (0.55, 0, -0.7), 0.07, mat("lamp", (1, 0.9, 0.6), glow=6), craft, 16)
    base = empty(None, rot=(0.3, 0, -0.62))
    root.parent = base
    root.location = (0.18, 0, -0.1)

    def pose(t):
        # ใบพัดสี่ใบ หมุนหนึ่งในสี่รอบก็วนต่อกันพอดี หมุนเกินนั้นเพื่อให้ดูเร็ว
        rotor.rotation_euler = (0, 0, t * TAU * 1.25)
        tail.rotation_euler = (0, t * TAU * 2.25, 0)
        craft.rotation_euler = (0.04 * math.sin(t * TAU), 0.07 + 0.03 * math.sin(t * TAU + 1), 0)
        craft.location.z = 0.05 * math.sin(t * TAU)

    return pose, 4.9


def island(root):
    sand = mat("sand", (0.95, 0.76, 0.45), rough=0.8, fuzz=0.2)
    grass = mat("grass", (0.1, 0.45, 0.07), rough=0.7, sheen=0.4, fuzz=0.4)
    sea = mat("sea", (0.0, 0.42, 0.55), rough=0.05, coat=1, fuzz=0.2, sss=0.1)
    deep = mat("deep", (0.0, 0.15, 0.4), rough=0.08, coat=1)
    trunk = mat("trunk", (0.42, 0.22, 0.09), rough=0.6)
    palm = mat("palm", (0.04, 0.42, 0.07), rough=0.35, coat=0.4)
    wood = mat("wood", (0.5, 0.24, 0.08), rough=0.5)
    straw = mat("straw", (0.88, 0.56, 0.16), rough=0.8, fuzz=0.5)
    nut = mat("coconut", (0.2, 0.09, 0.03), rough=0.5)
    rock = mat("rock", (0.35, 0.33, 0.38), rough=0.7, fuzz=0.5)
    foam = mat("foam", (0.95, 0.99, 1), rough=0.5)
    lathe("deep", [(0, -1.55), (0.7, -1.4), (1.5, -1.05), (1.98, -0.74), (2.02, -0.66)], deep, root)
    lathe("sea", [(2.02, -0.67), (1.98, -0.62), (0, -0.62)], sea, root, steps=0)
    grid("sand", lambda u, v: ((1.5 + 0.12 * math.sin(u * TAU * 3)) * v * math.cos(u * TAU), (1.32 + 0.1 * math.cos(u * TAU * 2)) * v * math.sin(u * TAU), -0.68 + 0.4 * (1 - v**2.4)), 72, 20, sand, root, wrap=True)
    foam_line = [((1.44 + 0.12 * math.sin(u * TAU * 3)) * math.cos(u * TAU), (1.26 + 0.1 * math.cos(u * TAU * 2)) * math.sin(u * TAU), -0.61) for u in (i / 72 for i in range(73))]
    tube("foam", foam_line, 0.045, foam, root, steps=1)
    ball("hill", (0.1, 0.4, -0.4), (0.95, 0.62, 0.42), grass, root, 48)
    crowns = []
    for x, y, bend, tall in ((-0.72, 0.1, -0.42, 1.75), (0.98, 0.35, 0.4, 1.4), (-0.35, 0.6, 0.1, 2.0)):
        top = (x + bend, y, -0.35 + tall)
        tube("trunk", [(x, y, -0.45), (x + bend * 0.25, y, -0.35 + tall * 0.4), (x + bend * 0.65, y, -0.35 + tall * 0.78), top], lambda t: 0.1 - 0.045 * t, trunk, root)
        e = empty(root, top)
        for i in range(9):
            a = i / 9 * TAU
            leaf(e, palm, (0, 0, 0), (0.35 if i % 2 else 0.05, 0, a), 0.92, 0.17, 0.6)
        for i in range(3):
            a = i / 3 * TAU
            ball("coconut", (0.09 * math.cos(a), 0.09 * math.sin(a), -0.09), 0.085, nut, e, 20)
        crowns.append(e)
    hut = empty(root, (0.32, -0.12, -0.18))
    for x in (-0.34, 0.34):
        for y in (-0.26, 0.26):
            tube("post", [(x, y, -0.25), (x, y, 0.42)], 0.035, wood, hut, steps=1)
    box("floor", (0, 0, -0.08), (0.88, 0.7, 0.06), wood, hut, 0.015)
    box("wall", (0, 0.24, 0.16), (0.72, 0.05, 0.46), straw, hut, 0.01)
    lathe("roof", [(0.66, 0.36), (0.42, 0.58), (0.18, 0.84), (0, 0.98)], straw, hut, steps=4, seg=32)
    lathe("eave", [(0.68, 0.33), (0.66, 0.38), (0.4, 0.4)], wood, hut, steps=0, seg=32)
    box("chair", (-0.32, -0.78, -0.36), (0.2, 0.46, 0.05), foam, root, 0.02, (0.25, 0, 0.35))
    pole = (-0.55, -0.72, 0)
    tube("pole", [(pole[0], pole[1], -0.4), (pole[0] - 0.05, pole[1], 0.28)], 0.02, foam, root, steps=1)
    red = mat("red", (0.95, 0.04, 0.07), rough=0.3, coat=0.4)
    for i in range(8):
        a, b = i / 8 * TAU, (i + 1) / 8 * TAU
        grid("umbrella", lambda u, v, a=a, b=b: (pole[0] - 0.05 + 0.42 * v * math.cos(a + (b - a) * u), pole[1] + 0.42 * v * math.sin(a + (b - a) * u), 0.3 - 0.17 * v * v), 4, 8, red if i % 2 else foam, root, solid=0.012)
    for x, y, r in ((1.2, -0.55, 0.16), (1.36, -0.35, 0.11), (-1.35, 0.1, 0.13)):
        ball("rock", (x, y, -0.58), (r * 1.2, r, r * 0.8), rock, root, 16)
    boat = empty(root, (0.55, -1.38, -0.56))
    slab("boat", [(-0.36, 0.1), (-0.28, -0.06), (0.24, -0.06), (0.42, 0.12)], 0.2, wood, boat, 0.04)
    tube("mast", [(0.02, 0, 0.0), (0.02, 0, 0.62)], 0.015, wood, boat, steps=1)
    add("sail", [(0.04, 0, 0.6), (0.04, 0, 0.16), (0.36, 0, 0.18)], [(0, 1, 2)], foam, boat, solid=0.012)
    add("jib", [(0.0, 0, 0.56), (0.0, 0, 0.16), (-0.27, 0, 0.18)], [(0, 1, 2)], red, boat, solid=0.012)
    sun = mat("sun", (1, 0.6, 0.08), glow=1.5)
    ball("sun", (1.35, 0.9, 1.3), 0.26, sun, root, 32)
    base = empty(None, rot=(0.38, 0, 0))
    root.parent = base
    root.location.z = -0.02

    def pose(t):
        root.rotation_euler = (0, 0, 0.3 * math.sin(t * TAU))
        for i, e in enumerate(crowns):
            e.rotation_euler = (0.06 * math.sin((t + i * 0.3) * TAU), 0.07 * math.sin((t + i * 0.2) * TAU), 0)
        boat.rotation_euler = (0.1 * math.sin(t * TAU * 2), 0.06 * math.sin(t * TAU), 0)

    return pose, 4.6


def throne(root):
    g = gold()
    velvet = mat("velvet", (0.5, 0.004, 0.035), rough=0.6, sheen=1, coat=0.15)
    marble = mat("marble", (0.93, 0.92, 0.95), rough=0.12, coat=1)
    ruby = mat("ruby", (0.95, 0.005, 0.06), rough=0.02, coat=1, metallic=0.3)
    sapphire = mat("sapphire", (0.02, 0.12, 0.95), rough=0.02, coat=1, metallic=0.3)
    diamond = mat("diamond", (0.93, 0.98, 1), rough=0.01, metallic=0.8, glow=0.2)
    for r, z in ((1.6, -1.86), (1.32, -1.66)):
        lathe("step", [(0, z - 0.1), (r, z - 0.1), (r, z + 0.08), (r - 0.04, z + 0.1), (0, z + 0.1)], marble, root, steps=0)
        torus("trim", (0, 0, z + 0.06), r, 0.035, g, root, seg=128)
    slab("carpet", [(-0.42, -1.55), (0.42, -1.55), (0.42, -1.53), (-0.42, -1.53)], 1.3, velvet, root, 0.005, -0.62)
    box("seat", (0, 0, -0.85), (1.5, 1.2, 0.28), g, root, 0.06)
    box("cushion", (0, -0.06, -0.62), (1.22, 1.06, 0.28), velvet, root, 0.12)
    back = [(-0.72, -0.8), (0.72, -0.8), (0.84, 0.75)] + [(0.84 * math.cos(a), 0.75 + 0.85 * math.sin(a)) for a in (math.pi * i / 20 for i in range(1, 20))] + [(-0.84, 0.75)]
    slab("back", back, 0.2, g, root, 0.06, 0.52)
    inner = [(x * 0.78, -0.55 + (z + 0.8) * 0.84) for x, z in back]
    slab("pad", inner, 0.2, velvet, root, 0.07, 0.4)
    for i in range(3):
        for k in range(4):
            x = (i - 1) * 0.36 + (0.18 if k % 2 else 0)
            if abs(x) < 0.5:
                ball("button", (x, 0.29, -0.2 + k * 0.36), 0.04, g, root, 16)
    for s in (-1, 1):
        for y in (-0.5, 0.5):
            lathe("leg", [(0.1, -0.7), (0.15, -0.95), (0.08, -1.2), (0.13, -1.42), (0.16, -1.56), (0, -1.56)], g, empty(root, (0.64 * s, y, 0)), seg=40)
        tube("arm", [(0.76 * s, 0.45, 0.05), (0.84 * s, 0.0, 0.02), (0.84 * s, -0.5, 0.0), (0.84 * s, -0.68, -0.12), (0.84 * s, -0.58, -0.22)], 0.1, g, root)
        tube("arm pad", [(0.8 * s, 0.3, 0.11), (0.84 * s, -0.05, 0.1), (0.84 * s, -0.4, 0.08)], 0.09, velvet, root)
        tube("support", [(0.84 * s, -0.5, 0.0), (0.76 * s, -0.4, -0.35), (0.7 * s, -0.5, -0.75)], 0.07, g, root)
        gem("arm gem", (0.84 * s, -0.79, -0.1), 0.1, sapphire, root, (0, -1, 0))
        tube("side", [(0.88 * s, 0.5, -0.7), (0.98 * s, 0.5, 0.1), (0.95 * s, 0.5, 0.85)], 0.085, g, root)
        ball("finial", (0.95 * s, 0.5, 1.0), 0.15, g, root, 32)
        gem("side gem", (0.96 * s, 0.38, 0.86), 0.09, ruby, root, (0, -1, 0.1))
        wing = [(0.5, 1.45), (0.95, 1.55), (1.3, 1.95), (1.12, 1.62), (1.24, 1.55), (1.0, 1.38), (1.08, 1.28), (0.75, 1.2)]
        slab("wing", [(x * s, z) for x, z in wing][:: -1 if s < 0 else 1], 0.08, g, root, 0.02, 0.5)
    e = empty(root, (0, 0.46, 1.72))
    for i in range(5):
        x = (i - 2) * 0.2
        h = 0.52 - 0.1 * abs(i - 2)
        slab("crown", [(x - 0.12, -0.05), (x + 0.12, -0.05), (x, h)], 0.12, g, e, 0.02)
        ball("pearl", (x, 0, h), 0.055, diamond, e, 16)
    box("crown band", (0, 0, -0.02), (1.06, 0.2, 0.14), g, e, 0.03)
    gem("star", (0, -0.13, 0.1), 0.16, ruby, e, (0, -1, 0.1))
    for i in range(9):
        a = math.pi * (i + 0.5) / 9
        gem("back gem", (0.75 * math.cos(a), 0.41, 0.75 + 0.76 * math.sin(a)), 0.065, diamond if i % 2 else sapphire, root, (0, -1, 0))
    stars = []
    glow = mat("spark", (1, 0.8, 0.35), glow=2.5, metallic=0.4)
    rnd = random.Random(9)
    for i in range(8):
        a = -0.35 + i / 7 * (math.pi + 0.7)
        e = empty(root, (1.6 * math.cos(a), 0.2, 0.55 + 1.35 * math.sin(a)))
        slab("spark", star_outline(rnd.uniform(0.09, 0.15), 0.3, 4), 0.04, glow, e, 0.008)
        stars.append(e)
    base = empty(None, rot=(0.24, 0, 0))
    root.parent = base
    root.location.z = -0.08

    def pose(t):
        root.rotation_euler = (0, 0, 0.4 * math.sin(t * TAU))
        for i, s in enumerate(stars):
            s.scale = (1 + 0.45 * math.sin((t + i * 0.27) * TAU),) * 3

    return pose, 5.0


GIFTS = {f.__name__: f for f in (rose, coffee, mango, balloon, mic, crown, tuktuk, rocket, heart, donut, cake, bear, ring, elephant, car, yacht, castle, jet, universe, lollipop, star, icecream, durian, giftbox, trophy, chest, ufo, helicopter, island, throne)}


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
