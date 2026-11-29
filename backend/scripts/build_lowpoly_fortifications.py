"""Project the Low Poly buildings and camps into reusable, palette-aware SVGs."""

from math import cos, radians, sin, sqrt, tau

from build_lowpoly_sprites import A, B, C, INK, LIGHT, Art, polygon


AZIMUTH, ELEVATION = radians(31), radians(36)
ACROSS = (cos(AZIMUTH), -sin(AZIMUTH), 0)
GROUND = (sin(AZIMUTH), cos(AZIMUTH), 0)
DOWN = (GROUND[0] * sin(ELEVATION), GROUND[1] * sin(ELEVATION), -cos(ELEVATION))
TOWARD = (GROUND[0] * cos(ELEVATION), GROUND[1] * cos(ELEVATION), sin(ELEVATION))
SUN = (-0.67, 0.4, 0.63)


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def normal(vertices):
    a, b, c = vertices[:3]
    x, y, z = (q - p for p, q in zip(a, b))
    i, j, k = (q - p for p, q in zip(a, c))
    return (y * k - z * j, z * i - x * k, x * j - y * i)


def rectangle(x, y, width, length, z):
    u, v = width / 2, length / 2
    return [(x - u, y - v, z), (x + u, y - v, z), (x + u, y + v, z), (x - u, y + v, z)]


def octagon(x, y, radius, z):
    return [(x + cos(tau * i / 8) * radius, y + sin(tau * i / 8) * radius, z) for i in range(8)]


def overlap(subject, clip):
    """Clip two convex screen polygons. Visible faces have the same winding."""
    for (ax, ay), (bx, by) in zip(clip, clip[1:] + clip[:1]):
        result = []
        if not subject:
            break
        for (px, py), (qx, qy) in zip(subject[-1:] + subject[:-1], subject):
            p = (bx - ax) * (py - ay) - (by - ay) * (px - ax)
            q = (bx - ax) * (qy - ay) - (by - ay) * (qx - ax)
            if (p < 0) != (q < 0):
                f = p / (p - q)
                result.append((px + (qx - px) * f, py + (qy - py) * f))
            if q >= 0:
                result.append((qx, qy))
        subject = result
    return subject


class Mesh:
    def __init__(self):
        self.faces = []

    def face(self, vertices, material, *, lit=False, shade=0):
        direction = normal(vertices)
        facing = dot(direction, TOWARD)
        if facing < 0.00001:
            return
        screen = [(dot(p, ACROSS), dot(p, DOWN)) for p in vertices]
        plane = (dot(direction, vertices[0]) / facing, dot(direction, ACROSS) / facing, dot(direction, DOWN) / facing)
        illum = dot(direction, SUN) / sqrt(dot(direction, direction))
        # A fixed directional ramp gives coplanar faces the same shade.
        light = round((illum * 0.40 - 0.08 + shade) * 20) / 20
        self.faces.append((screen, plane, material, light, lit))

    def tier(self, bottom, top, material, *, shade=0):
        for i, a in enumerate(bottom):
            j = (i + 1) % len(bottom)
            self.face([a, bottom[j], top[j], top[i]], material, shade=shade)
        self.face(top, material, shade=shade)

    def block(self, x, y, z, width, length, height, material=A, *, top=1, shade=0):
        self.tier(rectangle(x, y, width, length, z),
                  rectangle(x, y, width * top, length * top, z + height), material, shade=shade)

    def column(self, x, y, z, radius, height, material=A, *, top=1, shade=0):
        self.tier(octagon(x, y, radius, z), octagon(x, y, radius * top, z + height), material, shade=shade)

    def aperture(self, x, y, z, width, height, *, lit=False, material=INK):
        # Front is positive y. This bevel remains square in world space.
        self.face([(x + width / 2, y, z), (x - width / 2, y, z),
                   (x - width / 2, y, z + height), (x + width / 2, y, z + height)], material, lit=lit)

    def side_window(self, x, y, z, width, height):
        self.face([(x, y - width / 2, z), (x, y + width / 2, z),
                   (x, y + width / 2, z + height), (x, y - width / 2, z + height)], INK, lit=True)

    def banner(self, x, y, z, width, length):
        self.face([(x + width / 2, y, z + length * .13), (x, y, z),
                   (x - width / 2, y, z + length * .13), (x - width / 2, y, z + length),
                   (x + width / 2, y, z + length)], C, shade=.08)
        self.aperture(x, y + .025, z + length * .44, width * .28, length * .23, material="#eec86a")

    def render(self, anchor=(0, 0, 0)):
        faces = self.faces
        xs, ys = zip(*(p for screen, *_ in faces for p in screen))
        left, right, top, bottom = min(xs) - .10, max(xs) + .10, min(ys) - .10, max(ys) + .10
        width, height = right - left, bottom - top
        ax = (dot(anchor, ACROSS) - left) / width
        ay = (dot(anchor, DOWN) - top) / height
        art = Art(round(width * 100), round(height * 100), (ax, ay))

        def depth(plane, x, y):
            c, a, b = plane
            return c - a * x - b * y

        extents = []
        means = []
        for screen, plane, *_ in faces:
            x, y = zip(*screen)
            extents.append((min(x), max(x), min(y), max(y)))
            means.append(sum(depth(plane, *p) for p in screen) / len(screen))

        # Order overlapping faces by their depth at the overlap, so windows and narrow beams
        # stay on their own walls even when a larger face has a nearer center.
        behind = [set() for _ in faces]
        for i, (l1, r1, t1, b1) in enumerate(extents):
            for j in range(i):
                l2, r2, t2, b2 = extents[j]
                if min(r1, r2) - max(l1, l2) < 1e-5 or min(b1, b2) - max(t1, t2) < 1e-5:
                    continue
                common = overlap(faces[i][0], faces[j][0])
                if len(common) < 3:
                    continue
                x, y = (sum(v) / len(v) for v in zip(*common))
                distance = depth(faces[i][1], x, y) - depth(faces[j][1], x, y)
                if abs(distance) > .00001:
                    near, far = (i, j) if distance > 0 else (j, i)
                    behind[near].add(far)
        ordered = sorted(range(len(faces)), key=means.__getitem__)
        remaining = set(ordered)
        while remaining:
            index = next((i for i in ordered if i in remaining and not behind[i] & remaining),
                         next(i for i in ordered if i in remaining))
            remaining.remove(index)
            screen, _, material, light, lit = faces[index]
            points = [((x - left) * 100, (y - top) * 100) for x, y in screen]
            art.face(points, material, light)
            if lit:
                art.night.append(polygon(points, LIGHT, .78))
        return art.svg()


def steps(mesh, x, y, width, height, count):
    for i in range(count):
        mesh.block(x, y + i * .12, 0, width + i * .025, .15, height * (1 - i / count),
                   shade=.025 * (i % 2))


def curtain(mesh, x, y, along, length, height, crest=True):
    width, depth = (length, .36) if along == "x" else (.36, length)
    mesh.block(x, y, 0, width * 1.02, depth * 1.24, height * .2, top=.94, shade=-.10)
    mesh.block(x, y, height * .19, width, depth, height * .64, top=.91)
    mesh.block(x, y, height * .82, width * 1.07, depth * 1.2, height * .1, shade=.12)
    if crest:
        count = max(2, round(length / .35))
        for i in range(count):
            t = (i + .5) * length / count - length / 2
            dx, dy = (t, 0) if along == "x" else (0, t)
            mesh.block(x + dx, y + dy, height * .9, .17, .17, height * .22, top=.92)


def pennant(mesh, x, y, z, size):
    mesh.block(x, y, z, .02, .02, size * 1.08, "#614a38")
    mesh.face([(x, y + .014, z + size * .58), (x, y + .014, z + size),
               (x + size * .52, y + .059, z + size * .72)], C, shade=.12)


def bastion(mesh, x, y, radius, height, *, roof=False):
    mesh.column(x, y, 0, radius * 1.16, height * .23, top=.87, shade=-.08)
    mesh.column(x, y, height * .22, radius, height * .60, top=.92)
    mesh.column(x, y, height * .37, radius * .99, height * .046, top=.97, shade=.045)
    mesh.column(x, y, height * .80, radius * .92, height * .12, top=1.16, shade=.08)
    mesh.column(x, y, height * .92, radius * 1.07, height * .10, shade=.07)
    if roof:
        mesh.column(x, y, height, radius * .88, height * .63, B, top=.025, shade=.06)
        pennant(mesh, x, y, height * 1.61, height * .26)
    else:
        for i in range(8):
            angle = (i + .5) * tau / 8
            mesh.block(x + cos(angle) * radius * .82, y + sin(angle) * radius * .82, height,
                       radius * .28, radius * .28, height * .19, top=.85)
    mesh.aperture(x, y + radius * .95 + .01, height * .46, radius * .27, height * .21, lit=True)
    mesh.side_window(x + radius * .97, y, height * .53, radius * .19, height * .17)


def gable_roof(mesh, x, y, z, width, length, height, *, roof=B):
    a, b, c, d = rectangle(x, y, width, length, z)
    rear, front = (x, y - length / 2, z + height), (x, y + length / 2, z + height)
    mesh.face([a, b, rear], A)
    mesh.face([b, c, front, rear], roof)
    mesh.face([c, d, front], A, shade=.04)
    mesh.face([d, a, rear, front], roof)
    mesh.block(x, y, z + height, .045, length * 1.04, .047, roof, shade=.14)


def hall(mesh, x, y, width, length, height, *, roof=B):
    mesh.block(x, y, 0, width + .05, length + .07, .12, shade=-.06)
    mesh.block(x, y, .12, width, length, height - .12)
    mesh.block(x, y, height, width + .18, length + .18, height * .64, roof, top=.22, shade=.05)
    mesh.aperture(x, y + length / 2 + .009, .11, width * .16, height * .44)
    for offset in (-.31, .31):
        mesh.aperture(x + width * offset, y + length / 2 + .012, height * .55, width * .12,
                      height * .23, lit=True)
    mesh.side_window(x + width / 2 + .008, y + length * .19, height * .38, length * .16, height * .31)


def townhouse(mesh, x, y, width, length, height, *, roof=B, chimney=True):
    mesh.block(x, y, 0, width, length, height)
    gable_roof(mesh, x, y, height, width + .105, length + .12, width * .49, roof=roof)
    mesh.block(x, y, height * .74, width * 1.027, length * 1.035, .04, "#79513e")
    front = y + length / 2 + .014
    mesh.aperture(x, front, .018, width * .29, height * .43)
    for j in (-1, 1):
        mesh.block(x + j * width * .41, front, height * .12, .037, .038, height * .59, "#79513e")
        mesh.aperture(x + j * width * .28, front + .03, height * .44, width * .12, height * .18, lit=True)
    mesh.side_window(x + width / 2 + .01, y, height * .36, length * .19, height * .22)
    if chimney:
        mesh.block(x - width * .24, y - length * .27, height + width * .1, width * .135, .12, width * .41, A, shade=-.06)


def donjon(mesh, x, y, width, length, height, *, crested=False):
    mesh.block(x, y, 0, width * 1.13, length * 1.16, height * .22, top=.90, shade=-.10)
    mesh.block(x, y, height * .20, width, length, height * .65)
    mesh.block(x, y, height * .84, width * 1.04, length * 1.04, height * .12, top=1.13, shade=.10)
    mesh.block(x, y, height * .94, width * 1.18, length * 1.18, height * .06, shade=.08)
    for offset in (-.42, .42):
        mesh.block(x + width * offset, y + length * .48, 0, width * .16, length * .32, height * .87, top=.73)
        mesh.block(x + width * offset, y + length * .48, height * .62, width * .165, length * .286, height * .052,
                   top=.92, shade=.11)
    mesh.block(x, y, height * .32, width * 1.027, length * 1.026, height * .042, shade=.055)
    for offset in (-.22, .22):
        mesh.side_window(x + width / 2 + .018, y + length * offset, height * .56, length * .12, height * .16)
    face = y + length / 2 + .012
    mesh.aperture(x, face, 0, width * .25, height * .28)
    for j in (-1, 1):
        mesh.aperture(x + width * j * .27, face, height * .67, .12, height * .13, lit=True)
    mesh.banner(x, face + .014, height * .39, width * .16, height * .32)
    if crested:
        for t in (-.44, -.22, 0, .22, .44):
            mesh.block(x + t * width, y + length * .45, height, .13, .17, height * .11)
        mesh.block(x - width * .16, y - length * .08, height, width * .62, length * .66, height * .31, B, top=.54)
    else:
        mesh.block(x, y, height, width * 1.04, length * 1.04, height * .42, B, top=.37, shade=.07)
    steps(mesh, x, face + .04, width * .34, .15, 3)


def portcullis(mesh, x, y, z, width, height):
    mesh.aperture(x, y, z, width, height, material="#49393b")
    for i in range(-2, 3):
        mesh.aperture(x + width * i * .18, y + .016, z, width * .056, height, material="#9b765a")
    for ratio in (.31, .68):
        mesh.aperture(x, y + .031, z + height * ratio, width, height * .07, material="#9b765a")


def camp_tent(mesh, x, y, width, length, height, color):
    ridge = [(x, y - length * .45, height), (x, y + length * .45, height)]
    a, b, c, d = rectangle(x, y, width, length, .025)
    mesh.face([a, b, ridge[0]], color, shade=-.12)
    mesh.face([b, c, ridge[1], ridge[0]], color)
    mesh.face([d, a, ridge[0], ridge[1]], color)
    mesh.face([c, d, ridge[1]], color, shade=.11)
    v = y + length * .501
    gap = width * .22
    mesh.face([(x + gap, v, .025), (x - gap, v, .025), (x, v - length * .026, height * .76)], B, shade=-.16)
    mesh.face([(x + gap, v + .013, .027), (x + gap * .62, v + .017, .027),
               (x, v - length * .026 + .015, height * .76)], color, shade=.27)
    seamY = y + length * .24
    mesh.face([(x + width * .501, seamY - .022, .025), (x + width * .501, seamY + .004, .025),
               (x + .006, seamY + .009, height - .005), (x + .006, seamY - .016, height - .005)],
              color, shade=.10)
    mesh.block(x, y + length * .48, 0, .024, .024, height * 1.04, "#776049")
    for u in (-1, 1):
        mesh.block(x + width * u * .61, y + length * .51, 0, .038, .038, .10, "#8d6746", top=.53)


def campsite(mesh):
    camp_tent(mesh, -.44, -.22, .83, .72, .71, A)
    camp_tent(mesh, .57, -.37, .59, .63, .49, "#668aa1")
    camp_tent(mesh, -.73, .45, .54, .60, .43, "#b56c46")
    for x, y, width, length, height in ((.74, .22, .25, .20, .19), (.8, .43, .25, .18, .12),
                                        (-.43, .81, .20, .13, .095)):
        mesh.block(x, y, 0, width, length, height, B, shade=.13)
        for j in (-1, 1):
            mesh.block(x + j * width * .32, y, height * .96, .028, length * 1.02, .023, "#ac9368")
    mesh.column(.93, .09, 0, .095, .17, "#946745", top=.92)
    mesh.column(.93, .09, .029, .099, .022, "#525048")
    mesh.column(.93, .09, .126, .097, .022, "#525048")
    x, y = .24, .70
    for i in range(7):
        v = i * tau / 7
        mesh.column(x + cos(v) * .14, y + sin(v) * .13, 0, .046, .055, "#9d9b7f", top=.56)
    for offset in (-.048, .048):
        mesh.block(x, y + offset, 0, .20, .038, .06, "#4a3831", top=.77)
    return (x, y, .045)


def geometric_sprites():
    result = {}
    mesh = Mesh()
    # A long entrance court and an offset octagonal stronghold above it.
    curtain(mesh, 0, -.92, "x", 3.12, .61)
    for x in (-1.49, 1.49):
        curtain(mesh, x, -.23, "y", 1.58, .61)
    for x in (-.93, .99):
        curtain(mesh, x, .60, "x", 1.15, .63)
    bastion(mesh, -1.41, .60, .38, .85, roof=True)
    bastion(mesh, 1.42, .60, .39, .80)
    bastion(mesh, -1.39, -.89, .37, .96)
    bastion(mesh, 1.40, -.86, .39, .92, roof=True)
    donjon(mesh, -.43, -.57, 1.27, .77, 1.42)
    hall(mesh, .76, -.16, .68, 1.05, .63)
    mesh.block(.035, .64, 0, .85, .67, .85, top=.94)
    mesh.block(.035, .64, .83, .96, .74, .091, shade=.15)
    mesh.block(.035, .64, .92, .95, .72, .36, B, top=.25)
    for x in (-.28, .35):
        mesh.block(x, .95, 0, .082, .16, .70, top=.8, shade=.09)
    portcullis(mesh, .035, .984, .055, .49, .58)
    steps(mesh, .035, 1.02, .55, .13, 3)
    result["citadel"] = mesh.render((0, .88, 0))

    mesh = Mesh()
    donjon(mesh, 0, 0, 1.2, 1.05, 1.78, crested=True)
    result["keep-1"] = mesh.render((0, .54, 0))

    mesh = Mesh()
    bastion(mesh, -.28, -.30, .52, 1.38, roof=True)
    hall(mesh, .41, .12, .74, .78, .76)
    mesh.block(-.50, .31, 0, .58, .51, .61, top=.83)
    result["keep-2"] = mesh.render((0, .48, 0))

    mesh = Mesh()
    bastion(mesh, 0, 0, .44, 1.02)
    result["castle-tower"] = mesh.render()

    mesh = Mesh()
    for x in (-.39, .39):
        mesh.block(x, 0, 0, .29, .54, .91, top=.81)
        mesh.block(x, 0, .86, .35, .58, .16, shade=.11)
        mesh.block(x, 0, 1.02, .34, .54, .16, B, top=.59)
        mesh.aperture(x, .247, .53, .061, .19, lit=True)
    mesh.block(0, 0, .65, .57, .39, .29, shade=.02)
    mesh.block(0, 0, .92, .67, .46, .10, shade=.14)
    portcullis(mesh, 0, .117, 0, .51, .65)
    result["castle-gate"] = mesh.render()

    mesh = Mesh()
    anchor = campsite(mesh)
    result["camp"] = mesh.render(anchor)

    mesh = Mesh()
    townhouse(mesh, 0, 0, .94, .82, .61)
    mesh.block(-.53, .14, 0, .31, .55, .36, top=.89)
    mesh.block(-.53, .14, .36, .37, .63, .14, B, top=.67)
    result["house-1"] = mesh.render((0, .31, 0))

    mesh = Mesh()
    townhouse(mesh, -.23, -.08, .74, .84, 1.01)
    hall(mesh, .34, .05, .46, .76, .67, roof="#8a6c57")
    result["townhouse-1"] = mesh.render((0, .38, 0))

    mesh = Mesh()
    hall(mesh, -.14, .03, .86, .63, .71)
    townhouse(mesh, .51, -.26, .48, .94, .92, roof="#557684", chimney=False)
    steps(mesh, -.14, .39, .31, .11, 2)
    result["townhouse-2"] = mesh.render((0, .36, 0))

    mesh = Mesh()
    townhouse(mesh, -.24, 0, .85, 1.07, .55)
    hall(mesh, .47, -.07, .48, .49, .43, roof="#a87950")
    for x in (.31, .53):
        mesh.block(x, .46, 0, .15, .20, .12, "#c6a152", top=.77, shade=.10)
    result["farmhouse"] = mesh.render((0, .46, 0))
    return result
