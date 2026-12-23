"""Build all 7 Sunward Wings aircraft using sand3d and export to public/models/<id>.glb.

Clean non-clipping construction rules:
- Fuselage and nose cowling/radome are butt-jointed at their seam station (zero overlap).
- Fuselage cheatline stripes are conformal s3d.body bands hugging the exact fuselage plan + clearance.
- Wings are split into butt-jointed inner + outer tip loft segments (zero overlapping tip bands).
- Ailerons, flaps, spoilers, elevators, and rudders are positioned from exact local chord/thickness
  with a clean hinge gap so they never clip into wings or stabilizers.

Coordinate convention:
- sand3d builds in metres with +Y = nose (forward), -Y = tail (aft), +Z = up, +X = starboard.
- GLB export converts Z-up to glTF Y-up: (+X, +Z, -Y), so in Three.js:
  +X = starboard, +Y = up, -Z = forward (matching AircraftVisual).
"""

from pathlib import Path
import math
import sand3d as s3d

OUT_DIR = Path(__file__).resolve().parent.parent / "public" / "models"

METAL_HEX = "#cbd5e1"
STEEL_HEX = "#475569"
TIRE_HEX = "#181d23"
WOOD_HEX = "#7a4e2a"
GLASS_HEX = "#4ca6d6"
JET_GLASS_HEX = "#67b8e8"
DASH_HEX = "#16202a"

PLANE_PALETTES = {
    "sunbird": {
        "body": "#f6f3ea",
        "primary": "#c9353b",
        "accent": "#f4b942",
        "dark": "#1a3047",
    },
    "biplane": {
        "body": "#f2c14e",
        "primary": "#b8332a",
        "accent": "#fff3d1",
        "dark": "#2b2118",
    },
    "pelican": {
        "body": "#f2f6f7",
        "primary": "#1f7a8c",
        "accent": "#ffb703",
        "dark": "#102a43",
    },
    "floatplane": {
        "body": "#fff8eb",
        "primary": "#0d9488",
        "accent": "#f97316",
        "dark": "#132a3e",
    },
    "hawk": {
        "body": "#edf4fa",
        "primary": "#1d4ed8",
        "accent": "#f59e0b",
        "dark": "#0f172a",
    },
    "tanker": {
        "body": "#f7f7f5",
        "primary": "#ea580c",
        "accent": "#facc15",
        "dark": "#1f2937",
    },
    "viper": {
        "body": "#dbe3ec",
        "primary": "#b91c1c",
        "accent": "#38bdf8",
        "dark": "#111827",
    },
}


# ---------------------------------------------------------------------------
# Conformal livery helper (zero clipping!)
# ---------------------------------------------------------------------------

def make_conformal_stripe(
    name: str,
    fuse_plan: list[tuple[float, float]],
    y_min: float,
    y_max: float,
    z_bot: float,
    z_top: float,
    outset: float = 0.022,
    n: float = 2.4,
):
    """Build a thin conformal shell band hugging the fuselage plan curve without clipping."""
    def interp_w(y_val: float) -> float:
        if y_val <= fuse_plan[0][0]:
            return fuse_plan[0][1]
        if y_val >= fuse_plan[-1][0]:
            return fuse_plan[-1][1]
        for i in range(len(fuse_plan) - 1):
            y0, w0 = fuse_plan[i]
            y1, w1 = fuse_plan[i + 1]
            if y0 <= y_val <= y1:
                t = (y_val - y0) / (y1 - y0) if y1 != y0 else 0.0
                return w0 + (w1 - w0) * t
        return fuse_plan[-1][1]

    ys = [y_min] + [y for (y, _) in fuse_plan if y_min < y < y_max] + [y_max]
    plan = [(y, interp_w(y) + outset * 2.0) for y in ys]
    top = [(y, z_top) for y in ys]
    bot = [(y, z_bot) for y in ys]
    return s3d.body(name, plan, top, bot, n=n)


# ---------------------------------------------------------------------------
# Shared reusable aircraft sub-assemblies
# ---------------------------------------------------------------------------

def make_propeller(name: str, radius: float, pal: dict, blades: int = 2):
    spinner = s3d.at(
        s3d.revolve(
            f"{name}_spinner",
            [(0.0, 0.0), (0.30, 0.0), (0.25, 0.24), (0.14, 0.48), (0.0, 0.62)],
        ),
        rx=-90,
    )
    s3d.material(spinner, "chrome", color=METAL_HEX)
    parts = [spinner]

    for i in range(blades):
        ang = (360.0 / blades) * i
        # Main dark blade stops at 0.84*radius; yellow tip butt-joints from 0.84 to 1.00*radius
        blade = s3d.loft(
            f"{name}_blade_{i}",
            s3d.at(s3d.superellipse(0.11, 0.045, n=2.2), z=0.14, rz=24),
            s3d.at(s3d.superellipse(0.19, 0.036, n=2.2), z=radius * 0.56, rz=16),
            s3d.at(s3d.superellipse(0.14, 0.026, n=2.2), z=radius * 0.84, rz=12),
        )
        s3d.material(blade, "painted_metal", color=pal["dark"], roughness=0.32)

        tip = s3d.loft(
            f"{name}_tip_{i}",
            s3d.at(s3d.superellipse(0.14, 0.026, n=2.2), z=radius * 0.84, rz=12),
            s3d.at(s3d.superellipse(0.09, 0.018, n=2.2), z=radius * 1.00, rz=10),
        )
        s3d.material(tip, "painted_metal", color=pal["accent"], roughness=0.30)

        bgrp = s3d.at(s3d.group(f"{name}_bgrp_{i}", blade, tip), y=0.14, ry=ang)
        parts.append(bgrp)

    return s3d.group(name, *parts)


def make_gear_leg(name: str, wheel_r: float, leg_h: float, pal: dict, spats: bool = False):
    strut = s3d.at(s3d.cylinder(f"{name}_strut", 0.14, leg_h * 0.58), z=-leg_h * 0.58)
    s3d.material(strut, "painted_metal", color=pal["dark"], roughness=0.4)

    piston = s3d.at(s3d.cylinder(f"{name}_piston", 0.10, leg_h * 0.44), z=-leg_h)
    s3d.material(piston, "chrome", color=METAL_HEX)

    tire = s3d.at(
        s3d.cylinder(f"{name}_tire", wheel_r * 2.0, 0.22),
        x=-0.11,
        z=-leg_h,
        ry=90,
    )
    s3d.material(tire, "rubber", color=TIRE_HEX)

    hub = s3d.at(
        s3d.cylinder(f"{name}_hub", wheel_r * 0.90, 0.24),
        x=-0.12,
        z=-leg_h,
        ry=90,
    )
    s3d.material(hub, "chrome", color=METAL_HEX)

    parts = [strut, piston, tire, hub]
    if spats:
        # Wheel fairing sits cleanly over upper wheel half without intersecting hub faces
        spat = s3d.at(
            s3d.body(
                f"{name}_spat",
                [(-0.54, 0.10), (-0.16, 0.36), (0.28, 0.34), (0.50, 0.12)],
                [(-0.54, 0.18), (-0.16, 0.38), (0.28, 0.36), (0.50, 0.14)],
                [(-0.54, -0.02), (-0.16, -0.06), (0.28, -0.06), (0.50, -0.02)],
                n=2.4,
            ),
            z=-leg_h + 0.06,
        )
        s3d.material(spat, "painted_metal", color=pal["primary"], roughness=0.28)
        parts.append(spat)

    return s3d.group(name, *parts)


def make_pilot(pal: dict, z_offset: float = 0.0, vintage: bool = False):
    seat = s3d.at(s3d.box("pilot_seat", 0.48, 0.14, 0.58), x=0, y=-0.30, z=0.34 + z_offset)
    s3d.material(seat, "leather", color=pal["dark"])

    torso = s3d.at(s3d.box("pilot_torso", 0.42, 0.24, 0.42), x=0, y=-0.06, z=0.40 + z_offset)
    s3d.material(torso, "fabric", color="#6b4423" if vintage else "#334155")

    head = s3d.at(s3d.sphere("pilot_head", 0.34), x=0, y=-0.04, z=0.84 + z_offset)
    s3d.material(head, "leather" if vintage else "plastic", color="#6b4423" if vintage else "#334155")

    visor = s3d.at(s3d.box("pilot_visor", 0.24, 0.10, 0.11), x=0, y=0.11, z=0.98 + z_offset)
    s3d.material(visor, "glossy_plastic", color="#0f172a", roughness=0.08)

    return s3d.group("pilot", seat, torso, head, visor)


def make_wing_pair(
    pal: dict,
    span: float,
    root_chord: float,
    tip_chord: float,
    sweep: float,
    dihedral_deg: float,
    root_x: float,
    wing_y_fwd: float,
    wing_z: float,
    thickness: float = 0.22,
    winglets: bool = True,
    winglet_h: float = 0.58,
    tip_bands: bool = True,
    has_spoilers: bool = False,
):
    parts = []
    dihedral_rad = math.radians(dihedral_deg)

    def chord_at(t: float) -> float:
        return root_chord + (tip_chord - root_chord) * t

    def thick_at(t: float) -> float:
        return thickness * (1.0 - 0.42 * t)

    for side_sign, prefix in [(-1, "left_wing"), (1, "right_wing")]:
        wparts = []
        if tip_bands:
            # Butt-jointed inner wing (0..0.78) + outer painted tip (0.78..1.00): ZERO overlap!
            t_split = 0.78
            inner = s3d.loft(
                f"{prefix}_panel",
                s3d.at(s3d.superellipse(thick_at(0.0), chord_at(0.0), n=2.5, taper=0.35), x=0, y=0, z=0, ry=90),
                s3d.at(
                    s3d.superellipse(thick_at(t_split), chord_at(t_split), n=2.5, taper=0.35),
                    x=side_sign * (span * t_split),
                    y=-sweep * t_split,
                    z=0,
                    ry=90,
                ),
            )
            s3d.material(inner, "painted_metal", color=pal["body"], roughness=0.30, metallic=0.18)

            outer = s3d.loft(
                f"{prefix}_tip",
                s3d.at(
                    s3d.superellipse(thick_at(t_split), chord_at(t_split), n=2.5, taper=0.35),
                    x=side_sign * (span * t_split),
                    y=-sweep * t_split,
                    z=0,
                    ry=90,
                ),
                s3d.at(
                    s3d.superellipse(thick_at(1.0), chord_at(1.0), n=2.5, taper=0.35),
                    x=side_sign * span,
                    y=-sweep,
                    z=0,
                    ry=90,
                ),
            )
            s3d.material(outer, "painted_metal", color=pal["primary"], roughness=0.28, metallic=0.22)
            wparts.extend([inner, outer])
        else:
            wing = s3d.loft(
                f"{prefix}_panel",
                s3d.at(s3d.superellipse(thick_at(0.0), chord_at(0.0), n=2.5, taper=0.35), x=0, y=0, z=0, ry=90),
                s3d.at(s3d.superellipse(thick_at(1.0), chord_at(1.0), n=2.5, taper=0.35), x=side_sign * span, y=-sweep, z=0, ry=90),
            )
            s3d.material(wing, "painted_metal", color=pal["body"], roughness=0.30, metallic=0.18)
            wparts.append(wing)

        if winglets:
            wl = s3d.at(
                s3d.loft(
                    f"{prefix}_winglet",
                    s3d.at(s3d.superellipse(0.075, tip_chord * 0.80, n=2.4, taper=0.3), z=0),
                    s3d.at(s3d.superellipse(0.045, tip_chord * 0.40, n=2.4, taper=0.3), y=-0.16, z=winglet_h),
                ),
                x=side_sign * (span + 0.02),
                y=-sweep - 0.04,
                z=0.0,
                ry=side_sign * 16,
            )
            s3d.material(wl, "painted_metal", color=pal["primary"], roughness=0.28, metallic=0.24)
            wparts.append(wl)

        nav_color = "#ff3b3b" if side_sign < 0 else "#3cd070"
        nav = s3d.at(
            s3d.sphere(f"{prefix}_nav", 0.12),
            x=side_sign * (span + 0.07),
            y=-sweep + tip_chord * 0.25,
            z=0.03,
        )
        s3d.material(nav, "glass", color=nav_color, emission=1.6)
        wparts.append(nav)

        holder = s3d.at(
            s3d.group(f"{prefix}_holder", *wparts),
            x=side_sign * root_x,
            y=wing_y_fwd,
            z=wing_z,
            ry=-side_sign * dihedral_deg,
        )
        parts.append(holder)

    # Control surfaces positioned from exact local trailing edge + clean 4cm hinge gap
    t_ail = 0.72
    ail_x = root_x + span * t_ail
    ail_y = wing_y_fwd - sweep * t_ail - chord_at(t_ail) * 0.50 - 0.05
    ail_z = wing_z + math.sin(dihedral_rad) * (span * t_ail)

    for side_sign, cname in [(-1, "left_aileron"), (1, "right_aileron")]:
        m = s3d.at(s3d.box(f"{cname}_mesh", 1.75, 0.32, 0.08), y=-0.16)
        s3d.material(m, "painted_metal", color=pal["primary"], roughness=0.3)
        parts.append(s3d.at(s3d.group(cname, m), x=side_sign * ail_x, y=ail_y, z=ail_z, ry=-side_sign * dihedral_deg))

    t_flap = 0.28
    flap_x = root_x + span * t_flap
    flap_y = wing_y_fwd - sweep * t_flap - chord_at(t_flap) * 0.50 - 0.05
    flap_z = wing_z + math.sin(dihedral_rad) * (span * t_flap)

    for side_sign, cname in [(-1, "left_flap"), (1, "right_flap")]:
        m = s3d.at(s3d.box(f"{cname}_mesh", 1.95, 0.38, 0.09), y=-0.19)
        s3d.material(m, "painted_metal", color=pal["dark"], roughness=0.38)
        parts.append(s3d.at(s3d.group(cname, m), x=side_sign * flap_x, y=flap_y, z=flap_z, ry=-side_sign * dihedral_deg))

    if has_spoilers:
        sp_z = flap_z + thick_at(t_flap) * 0.52 + 0.025
        sp_y = wing_y_fwd - sweep * t_flap - 0.10
        for side_sign, cname in [(-1, "left_spoiler"), (1, "right_spoiler")]:
            m = s3d.at(s3d.box(f"{cname}_mesh", 1.30, 0.34, 0.045), y=-0.17)
            s3d.material(m, "painted_metal", color=pal["primary"], roughness=0.3)
            parts.append(s3d.at(s3d.group(cname, m), x=side_sign * flap_x, y=sp_y, z=sp_z, ry=-side_sign * dihedral_deg))

    return s3d.group("wings", *parts)


def make_tail(pal: dict, tail_y: float, fin_h: float = 2.0, h_span: float = 1.95, h_sweep: float = 0.30, twin_cant: float = 0.0):
    h_l = s3d.loft(
        "hstab_l",
        s3d.at(s3d.superellipse(0.11, 1.0, n=2.4, taper=0.3), x=-0.22, y=tail_y, z=0.24, ry=90),
        s3d.at(s3d.superellipse(0.07, 0.54, n=2.4, taper=0.3), x=-0.22 - h_span, y=tail_y - h_sweep, z=0.24, ry=90),
    )
    h_r = s3d.transform(s3d.copy(h_l, "hstab_r"), mirror="x")
    s3d.material(h_l, "painted_metal", color=pal["body"], roughness=0.30)
    s3d.material(h_r, "painted_metal", color=pal["body"], roughness=0.30)

    # Elevator sits cleanly behind horizontal stabilizer trailing edge
    elev_mesh = s3d.at(s3d.box("elevator_mesh", h_span * 1.85, 0.34, 0.075), y=-0.17)
    s3d.material(elev_mesh, "painted_metal", color=pal["primary"], roughness=0.3)
    elevator = s3d.at(s3d.group("elevator", elev_mesh), x=0, y=tail_y - 0.56 - h_sweep * 0.45, z=0.24)

    fin_prof = s3d.poly([
        (0.86, 0.0),
        (-1.45, 0.0),
        (-0.70, 0.42),
        (0.08, fin_h),
        (0.74, fin_h),
    ])

    parts = [h_l, h_r, elevator]
    if twin_cant > 0:
        for side_sign, tag in [(-1, "l"), (1, "r")]:
            fin = s3d.extrude(f"vfin_{tag}", fin_prof, 0.12, both=True)
            s3d.material(fin, "painted_metal", color=pal["primary"], roughness=0.28)
            fin_placed = s3d.at(fin, rx=90, rz=-90)

            rud_mesh = s3d.at(s3d.box(f"rudder_{tag}_mesh", 0.10, 0.42, fin_h * 0.86), y=-0.21)
            s3d.material(rud_mesh, "painted_metal", color=pal["body"], roughness=0.3)
            rud = s3d.at(s3d.group(f"rudder_{tag}", rud_mesh), y=-0.92, z=fin_h * 0.48)

            holder = s3d.at(
                s3d.group(f"fin_holder_{tag}", fin_placed, rud),
                x=side_sign * 0.92,
                y=tail_y + 0.35,
                z=0.36,
                ry=side_sign * twin_cant,
            )
            parts.append(holder)
        strobe = s3d.at(s3d.sphere("strobe", 0.12), x=0.92, y=tail_y - 0.15, z=fin_h + 0.42)
    else:
        fin = s3d.at(s3d.extrude("vfin", fin_prof, 0.13, both=True), x=0, y=tail_y + 0.20, z=0.36, rx=90, rz=-90)
        s3d.material(fin, "painted_metal", color=pal["primary"], roughness=0.28)

        rud_mesh = s3d.at(s3d.box("rudder_mesh", 0.11, 0.44, fin_h * 0.86), y=-0.22)
        s3d.material(rud_mesh, "painted_metal", color=pal["body"], roughness=0.3)
        rudder = s3d.at(s3d.group("rudder", rud_mesh), x=0, y=tail_y - 0.72, z=0.36 + fin_h * 0.48)
        parts.extend([fin, rudder])
        strobe = s3d.at(s3d.sphere("strobe", 0.12), x=0, y=tail_y - 0.15, z=fin_h + 0.42)

    s3d.material(strobe, "glass", color="#ffffff", emission=2.0)
    parts.append(strobe)
    return s3d.group("empennage", *parts)


# ---------------------------------------------------------------------------
# 1. Sunbird 172 (Coastal Bush Trainer)
# ---------------------------------------------------------------------------

def build_sunbird():
    pal = PLANE_PALETTES["sunbird"]
    fuse_plan = [(-6.40, 0.14), (-5.40, 0.46), (-3.60, 0.90), (-1.80, 1.36), (-0.30, 1.62), (1.30, 1.64), (2.55, 1.48), (3.06, 1.34)]
    fuse = s3d.body(
        "fuselage",
        fuse_plan,
        [(-6.40, 0.24), (-5.40, 0.38), (-3.60, 0.56), (-1.80, 0.78), (-0.30, 0.94), (1.30, 0.96), (2.55, 0.80), (3.06, 0.71)],
        [(-6.40, 0.04), (-5.40, -0.08), (-3.60, -0.26), (-1.80, -0.46), (-0.30, -0.62), (1.30, -0.64), (2.55, -0.52), (3.06, -0.43)],
        n=2.4,
    )
    s3d.material(fuse, "painted_metal", color=pal["body"], roughness=0.30, metallic=0.16)

    # Butt-jointed gold collar (3.06..3.18) and red cowling (3.18..4.00)
    collar = s3d.body(
        "cowl_collar",
        [(3.06, 1.34), (3.18, 1.30)],
        [(3.06, 0.71), (3.18, 0.69)],
        [(3.06, -0.43), (3.18, -0.41)],
        n=2.4,
    )
    s3d.material(collar, "painted_metal", color=pal["accent"], roughness=0.30, metallic=0.35)

    cowl = s3d.body(
        "cowling",
        [(3.18, 1.30), (3.55, 1.12), (3.88, 0.82), (4.00, 0.56)],
        [(3.18, 0.69), (3.55, 0.62), (3.88, 0.48), (4.00, 0.38)],
        [(3.18, -0.41), (3.55, -0.34), (3.88, -0.22), (4.00, -0.10)],
        n=2.4,
    )
    s3d.material(cowl, "painted_metal", color=pal["primary"], roughness=0.26, metallic=0.22)

    # Conformal cheatline stripes (follow exact fuselage contour — zero clipping!)
    stripe_red = make_conformal_stripe("stripe_red", fuse_plan, -4.6, 3.04, 0.08, 0.22, outset=0.018, n=2.4)
    stripe_gold = make_conformal_stripe("stripe_gold", fuse_plan, -4.4, 3.04, 0.22, 0.28, outset=0.020, n=2.4)
    s3d.material(stripe_red, "painted_metal", color=pal["primary"], roughness=0.28)
    s3d.material(stripe_gold, "painted_metal", color=pal["accent"], roughness=0.30, metallic=0.32)

    intakes = []
    for sx in [-1, 1]:
        inc = s3d.at(s3d.box(f"intake_{sx}", 0.20, 0.14, 0.13), x=sx * 0.22, y=3.96, z=0.05)
        exh = s3d.at(s3d.cylinder(f"exhaust_{sx}", 0.08, 0.38), x=sx * 0.28, y=3.20, z=-0.46, rx=105)
        s3d.material(inc, "painted_metal", color=pal["dark"])
        s3d.material(exh, "steel", color=STEEL_HEX)
        intakes.extend([inc, exh])

    canopy = s3d.body(
        "canopy_glass",
        [(-1.45, 0.24), (-0.80, 0.94), (0.15, 1.24), (1.05, 1.18), (1.70, 0.86), (2.05, 0.34)],
        [(-1.45, 0.82), (-0.80, 1.12), (0.15, 1.34), (1.05, 1.30), (1.70, 1.04), (2.05, 0.78)],
        [(-1.45, 0.68), (-0.80, 0.72), (0.15, 0.72), (1.05, 0.72), (1.70, 0.72), (2.05, 0.68)],
        n=2.2,
    )
    s3d.material(canopy, "glass", color=GLASS_HEX, roughness=0.08, opacity=0.52)

    dash = s3d.at(s3d.box("dashboard", 1.00, 0.42, 0.32), y=1.24, z=0.45)
    s3d.material(dash, "plastic", color=DASH_HEX, roughness=0.85)

    wings = make_wing_pair(pal, span=5.8, root_chord=1.88, tip_chord=1.08, sweep=0.22, dihedral_deg=2.86, root_x=0.68, wing_y_fwd=0.45, wing_z=-0.14)
    tail = make_tail(pal, tail_y=-5.45, fin_h=2.0)
    prop = s3d.at(make_propeller("propeller", 1.34, pal, blades=2), y=4.02, z=0.14)

    nose_gear = s3d.at(make_gear_leg("nose_gear", 0.28, 1.00, pal, spats=True), x=0, y=2.45, z=-0.37)
    left_gear = s3d.at(make_gear_leg("left_gear", 0.36, 1.07, pal, spats=True), x=-2.05, y=0.30, z=-0.22)
    right_gear = s3d.at(make_gear_leg("right_gear", 0.36, 1.07, pal, spats=True), x=2.05, y=0.30, z=-0.22)

    return s3d.assembly(
        "sunbird",
        fuse, collar, cowl, stripe_red, stripe_gold, *intakes, canopy, dash,
        wings, tail, prop, nose_gear, left_gear, right_gear, make_pilot(pal),
    )


# ---------------------------------------------------------------------------
# 2. Barnstormer MK-II (Vintage Stunt Biplane)
# ---------------------------------------------------------------------------

def build_biplane():
    pal = PLANE_PALETTES["biplane"]
    # Fuselage stops cleanly at y = 2.74 where radial engine cowling begins
    fuse_plan = [(-5.80, 0.16), (-4.60, 0.56), (-2.50, 1.08), (-0.40, 1.48), (2.00, 1.52), (2.74, 1.48)]
    fuse = s3d.body(
        "fuselage",
        fuse_plan,
        [(-5.80, 0.28), (-4.60, 0.44), (-2.50, 0.68), (-0.40, 0.90), (2.00, 0.92), (2.74, 0.88)],
        [(-5.80, 0.04), (-4.60, -0.10), (-2.50, -0.32), (-0.40, -0.58), (2.00, -0.60), (2.74, -0.58)],
        n=2.2,
    )
    s3d.material(fuse, "painted_metal", color=pal["body"], roughness=0.34, metallic=0.12)

    # Butt-jointed radial engine firewall & sculpted red nose cowl (2.74..3.44)
    cowl_core = s3d.body(
        "radial_core",
        [(2.74, 1.48), (3.18, 1.32), (3.44, 0.72)],
        [(2.74, 0.88), (3.18, 0.76), (3.44, 0.46)],
        [(2.74, -0.58), (3.18, -0.48), (3.44, -0.18)],
        n=2.0,
    )
    s3d.material(cowl_core, "painted_metal", color=pal["primary"], roughness=0.28, metallic=0.24)

    # 7-cylinder radial engine heads protruding cleanly around nose ring
    cyls = []
    for i in range(7):
        ang_deg = (360.0 / 7.0) * i
        ang_rad = math.radians(ang_deg)
        cyl = s3d.at(
            s3d.cylinder(f"radial_cyl_{i}", 0.22, 0.36),
            x=math.cos(ang_rad) * 0.56,
            y=3.02,
            z=0.14 + math.sin(ang_rad) * 0.56,
            ry=90 - ang_deg,
        )
        s3d.material(cyl, "steel", color=pal["dark"])
        cyls.append(cyl)

    coaming = s3d.at(s3d.torus("cockpit_coaming", 0.92, 0.10), y=0.05, z=0.88)
    s3d.material(coaming, "leather", color=WOOD_HEX)

    windscreen = s3d.at(s3d.box("windscreen", 0.82, 0.05, 0.42), y=0.82, z=1.06, rx=-26)
    s3d.material(windscreen, "glass", color=GLASS_HEX, roughness=0.08, opacity=0.55)

    lower_wings = make_wing_pair(
        pal, span=5.15, root_chord=1.45, tip_chord=1.35, sweep=0.08,
        dihedral_deg=1.7, root_x=0.68, wing_y_fwd=0.45, wing_z=-0.28,
        thickness=0.18, winglets=False, tip_bands=True,
    )

    # Upper wing split into 3 butt-jointed loft sections (left yellow, center red, right yellow — ZERO clipping!)
    uw_l = s3d.at(
        s3d.loft(
            "upper_wing_l",
            s3d.at(s3d.superellipse(0.17, 1.48, n=2.5, taper=0.35), x=-5.45, ry=90),
            s3d.at(s3d.superellipse(0.19, 1.54, n=2.5, taper=0.35), x=-0.95, ry=90),
        ),
        y=0.68,
        z=1.44,
    )
    uw_c = s3d.at(
        s3d.loft(
            "upper_wing_c",
            s3d.at(s3d.superellipse(0.19, 1.54, n=2.5, taper=0.35), x=-0.95, ry=90),
            s3d.at(s3d.superellipse(0.19, 1.54, n=2.5, taper=0.35), x=0.95, ry=90),
        ),
        y=0.68,
        z=1.44,
    )
    uw_r = s3d.at(
        s3d.loft(
            "upper_wing_r",
            s3d.at(s3d.superellipse(0.19, 1.54, n=2.5, taper=0.35), x=0.95, ry=90),
            s3d.at(s3d.superellipse(0.17, 1.48, n=2.5, taper=0.35), x=5.45, ry=90),
        ),
        y=0.68,
        z=1.44,
    )
    s3d.material(uw_l, "painted_metal", color=pal["body"], roughness=0.34)
    s3d.material(uw_c, "painted_metal", color=pal["primary"], roughness=0.30)
    s3d.material(uw_r, "painted_metal", color=pal["body"], roughness=0.34)

    # Interplane & cabane wooden struts
    struts = []
    for sx in [-4.2, -1.1, 1.1, 4.2]:
        is_inner = abs(sx) < 2.0
        h = 0.86 if is_inner else 1.60
        z0 = 0.58 if is_inner else -0.20
        for sy in [0.22, 0.94]:
            st = s3d.at(s3d.cylinder(f"strut_{sx}_{sy}", 0.08, h), x=sx, y=sy, z=z0)
            s3d.material(st, "walnut", color=WOOD_HEX)
            struts.append(st)

    tail = make_tail(pal, tail_y=-4.90, fin_h=1.90, h_span=1.85, h_sweep=0.22)
    prop = s3d.at(make_propeller("propeller", 1.32, pal, blades=2), y=3.48, z=0.14)

    nose_gear = s3d.at(make_gear_leg("nose_gear", 0.26, 1.00, pal, spats=True), x=0, y=2.35, z=-0.38)
    left_gear = s3d.at(make_gear_leg("left_gear", 0.36, 1.07, pal, spats=True), x=-1.95, y=0.45, z=-0.22)
    right_gear = s3d.at(make_gear_leg("right_gear", 0.36, 1.07, pal, spats=True), x=1.95, y=0.45, z=-0.22)

    return s3d.assembly(
        "biplane",
        fuse, cowl_core, *cyls, coaming, windscreen,
        lower_wings, uw_l, uw_c, uw_r, *struts,
        tail, prop, nose_gear, left_gear, right_gear, make_pilot(pal, z_offset=0.04, vintage=True),
    )


# ---------------------------------------------------------------------------
# 3. Pelican Twin-6 (All-Weather Twin Commuter)
# ---------------------------------------------------------------------------

def build_pelican():
    pal = PLANE_PALETTES["pelican"]
    # Butt-jointed at y = 3.60 where radome begins
    fuse_plan = [(-6.70, 0.18), (-5.30, 0.64), (-3.10, 1.34), (-1.30, 1.94), (1.70, 1.98), (3.10, 1.66), (3.60, 1.32)]
    fuse = s3d.body(
        "fuselage",
        fuse_plan,
        [(-6.70, 0.32), (-5.30, 0.56), (-3.10, 0.88), (-1.30, 1.18), (1.70, 1.20), (3.10, 0.98), (3.60, 0.78)],
        [(-6.70, 0.04), (-5.30, -0.16), (-3.10, -0.50), (-1.30, -0.78), (1.70, -0.80), (3.10, -0.66), (3.60, -0.50)],
        n=2.8,
    )
    s3d.material(fuse, "painted_metal", color=pal["body"], roughness=0.28, metallic=0.18)

    radome = s3d.body(
        "radome",
        [(3.60, 1.32), (4.05, 0.82), (4.32, 0.18)],
        [(3.60, 0.78), (4.05, 0.50), (4.32, 0.18)],
        [(3.60, -0.50), (4.05, -0.26), (4.32, -0.02)],
        n=2.4,
    )
    s3d.material(radome, "painted_metal", color=pal["primary"], roughness=0.26)

    # Conformal cheatline stripes (no clipping!)
    stripe_teal = make_conformal_stripe("stripe_teal", fuse_plan, -4.8, 3.58, -0.04, 0.14, outset=0.018, n=2.8)
    stripe_gold = make_conformal_stripe("stripe_gold", fuse_plan, -4.6, 3.58, 0.14, 0.21, outset=0.020, n=2.8)
    s3d.material(stripe_teal, "painted_metal", color=pal["primary"])
    s3d.material(stripe_gold, "painted_metal", color=pal["accent"])

    # Cabin side windows seated along the straight mid-cabin (-1.2..+1.6)
    windows = []
    for sx in [-1, 1]:
        for wy in [-1.1, -0.25, 0.60, 1.40]:
            win = s3d.at(s3d.box(f"win_{sx}_{wy}", 0.06, 0.52, 0.42), x=sx * 0.99, y=wy, z=0.46)
            s3d.material(win, "glass", color="#1d4d73", roughness=0.08)
            windows.append(win)

    canopy = s3d.body(
        "canopy_glass",
        [(1.20, 1.66), (2.15, 1.56), (2.95, 1.24), (3.45, 0.70)],
        [(1.20, 1.24), (2.15, 1.22), (2.95, 0.98), (3.45, 0.66)],
        [(1.20, 0.76), (2.15, 0.74), (2.95, 0.66), (3.45, 0.56)],
        n=2.6,
    )
    s3d.material(canopy, "glass", color=GLASS_HEX, roughness=0.08, opacity=0.56)

    wings = make_wing_pair(
        pal, span=6.5, root_chord=2.10, tip_chord=1.12, sweep=0.20,
        dihedral_deg=2.2, root_x=0.45, wing_y_fwd=0.45, wing_z=0.96,
        thickness=0.24, winglets=True, winglet_h=0.64,
    )

    nacelles = []
    for side_sign, tag in [(-1, "l"), (1, "r")]:
        nx = side_sign * 2.55
        nac = s3d.at(
            s3d.body(
                f"nacelle_{tag}",
                [(-1.25, 0.36), (-0.40, 0.84), (0.85, 0.82), (1.22, 0.60)],
                [(-1.25, 0.24), (-0.40, 0.44), (0.85, 0.42), (1.22, 0.30)],
                [(-1.25, -0.18), (-0.40, -0.42), (0.85, -0.40), (1.22, -0.28)],
                n=2.4,
            ),
            x=nx,
            y=1.15,
            z=0.80,
        )
        s3d.material(nac, "painted_metal", color=pal["primary"], roughness=0.28)
        prop = s3d.at(make_propeller(f"propeller_{tag}", 1.12, pal, blades=3), x=nx, y=2.40, z=0.80)
        nacelles.extend([nac, prop])

    tail = make_tail(pal, tail_y=-5.60, fin_h=2.30, h_span=2.10)
    nose_gear = s3d.at(make_gear_leg("nose_gear", 0.28, 1.00, pal), x=0, y=2.65, z=-0.42)
    left_gear = s3d.at(make_gear_leg("left_gear", 0.38, 1.08, pal), x=-2.25, y=0.25, z=-0.22)
    right_gear = s3d.at(make_gear_leg("right_gear", 0.38, 1.08, pal), x=2.25, y=0.25, z=-0.22)

    return s3d.assembly(
        "pelican",
        fuse, radome, stripe_teal, stripe_gold, *windows, canopy, wings, *nacelles, tail,
        nose_gear, left_gear, right_gear, make_pilot(pal, z_offset=0.14),
    )


# ---------------------------------------------------------------------------
# 4. Seabreeze Amphibian (Ocean Floatplane)
# ---------------------------------------------------------------------------

def build_floatplane():
    pal = PLANE_PALETTES["floatplane"]
    # Butt-jointed at y = 3.16 where cowling begins
    fuse_plan = [(-6.60, 0.16), (-5.20, 0.60), (-3.00, 1.24), (-1.20, 1.76), (1.70, 1.80), (3.16, 1.48)]
    fuse = s3d.body(
        "fuselage",
        fuse_plan,
        [(-6.60, 0.30), (-5.20, 0.50), (-3.00, 0.80), (-1.20, 1.10), (1.70, 1.12), (3.16, 0.88)],
        [(-6.60, 0.04), (-5.20, -0.14), (-3.00, -0.44), (-1.20, -0.70), (1.70, -0.72), (3.16, -0.54)],
        n=2.6,
    )
    s3d.material(fuse, "painted_metal", color=pal["body"], roughness=0.30)

    cowl = s3d.body(
        "cowling",
        [(3.16, 1.48), (3.75, 1.12), (4.24, 0.56)],
        [(3.16, 0.88), (3.75, 0.68), (4.24, 0.42)],
        [(3.16, -0.54), (3.75, -0.36), (4.24, -0.12)],
        n=2.4,
    )
    s3d.material(cowl, "painted_metal", color=pal["primary"], roughness=0.28)

    stripe_teal = make_conformal_stripe("stripe_teal", fuse_plan, -4.6, 3.14, -0.02, 0.14, outset=0.018, n=2.6)
    stripe_org = make_conformal_stripe("stripe_org", fuse_plan, -4.4, 3.14, 0.14, 0.21, outset=0.020, n=2.6)
    s3d.material(stripe_teal, "painted_metal", color=pal["primary"])
    s3d.material(stripe_org, "painted_metal", color=pal["accent"])

    windows = []
    for sx in [-1, 1]:
        for wy in [-0.9, 0.0, 0.9]:
            win = s3d.at(s3d.box(f"win_{sx}_{wy}", 0.06, 0.54, 0.42), x=sx * 0.90, y=wy, z=0.46)
            s3d.material(win, "glass", color="#1d4d73", roughness=0.08)
            windows.append(win)

    canopy = s3d.body(
        "canopy_glass",
        [(1.10, 1.54), (2.05, 1.44), (2.85, 1.12), (3.30, 0.64)],
        [(1.10, 1.16), (2.05, 1.14), (2.85, 0.92), (3.30, 0.64)],
        [(1.10, 0.72), (2.05, 0.70), (2.85, 0.62), (3.30, 0.52)],
        n=2.4,
    )
    s3d.material(canopy, "glass", color=GLASS_HEX, roughness=0.08, opacity=0.55)

    wings = make_wing_pair(
        pal, span=6.1, root_chord=1.92, tip_chord=1.12, sweep=0.18,
        dihedral_deg=2.4, root_x=0.45, wing_y_fwd=0.45, wing_z=0.92,
        thickness=0.22, winglets=True, winglet_h=0.56,
    )

    struts = []
    for sx in [-1, 1]:
        vs = s3d.at(s3d.cylinder(f"wing_strut_{sx}", 0.08, 3.0), x=sx * 0.82, y=0.35, z=-0.42, ry=sx * 54)
        s3d.material(vs, "chrome", color=METAL_HEX)
        struts.append(vs)

    # Twin sculpted amphibious pontoons with conformal orange waterlines (zero clipping!)
    pontoons = []
    p_plan = [(-2.40, 0.24), (-1.40, 0.64), (0.60, 0.72), (2.20, 0.66), (3.15, 0.36), (3.65, 0.06)]
    for side_sign, tag in [(-1, "l"), (1, "r")]:
        px = side_sign * 1.55
        hull = s3d.body(
            f"pontoon_{tag}",
            p_plan,
            [(-2.40, 0.16), (-1.40, 0.26), (0.60, 0.28), (2.20, 0.28), (3.15, 0.26), (3.65, 0.20)],
            [(-2.40, -0.12), (-1.40, -0.22), (0.60, -0.32), (2.20, -0.30), (3.15, -0.14), (3.65, 0.08)],
            n=2.8,
        )
        s3d.material(hull, "painted_metal", color=pal["body"], roughness=0.28)

        pstripe = make_conformal_stripe(f"pstripe_{tag}", p_plan, -2.1, 3.05, 0.02, 0.11, outset=0.015, n=2.8)
        s3d.material(pstripe, "painted_metal", color=pal["accent"])

        pstruts = []
        for sy in [-1.1, 1.2]:
            ps = s3d.at(s3d.cylinder(f"pstrut_{tag}_{sy}", 0.09, 1.55), x=-side_sign * 0.12, y=sy, z=0.10, ry=-side_sign * 30)
            s3d.material(ps, "chrome", color=METAL_HEX)
            pstruts.append(ps)

        pgrp = s3d.at(s3d.group(f"pontoon_grp_{tag}", hull, pstripe, *pstruts), x=px, y=0.45, z=-1.22)
        pontoons.append(pgrp)

    tail = make_tail(pal, tail_y=-5.45, fin_h=2.25)
    prop = s3d.at(make_propeller("propeller", 1.34, pal, blades=3), y=4.28, z=0.16)

    gears = [
        s3d.at(make_gear_leg("nose_gear_l", 0.20, 0.36, pal), x=-1.55, y=2.10, z=-1.32),
        s3d.at(make_gear_leg("nose_gear_r", 0.20, 0.36, pal), x=1.55, y=2.10, z=-1.32),
        s3d.at(make_gear_leg("left_gear", 0.22, 0.36, pal), x=-1.55, y=-0.40, z=-1.32),
        s3d.at(make_gear_leg("right_gear", 0.22, 0.36, pal), x=1.55, y=-0.40, z=-1.32),
    ]

    return s3d.assembly(
        "floatplane",
        fuse, cowl, stripe_teal, stripe_org, *windows, canopy, wings, *struts, *pontoons, tail, prop, *gears,
        make_pilot(pal, z_offset=0.12),
    )


# ---------------------------------------------------------------------------
# 5. Canyon Hawk S-2 (High-Performance Racer)
# ---------------------------------------------------------------------------

def build_hawk():
    pal = PLANE_PALETTES["hawk"]
    # Butt-jointed at y = 2.55 where racing blue nose cowling begins
    fuse_plan = [(-6.35, 0.12), (-5.20, 0.42), (-3.30, 0.84), (-1.40, 1.30), (0.60, 1.50), (2.20, 1.36), (2.55, 1.28)]
    fuse = s3d.body(
        "fuselage",
        fuse_plan,
        [(-6.35, 0.22), (-5.20, 0.36), (-3.30, 0.56), (-1.40, 0.78), (0.60, 0.86), (2.20, 0.74), (2.55, 0.70)],
        [(-6.35, 0.04), (-5.20, -0.06), (-3.30, -0.24), (-1.40, -0.44), (0.60, -0.54), (2.20, -0.48), (2.55, -0.44)],
        n=2.2,
    )
    s3d.material(fuse, "painted_metal", color=pal["body"], roughness=0.22, metallic=0.34)

    cowl = s3d.body(
        "cowling",
        [(2.55, 1.28), (3.35, 0.98), (3.98, 0.48)],
        [(2.55, 0.70), (3.35, 0.56), (3.98, 0.36)],
        [(2.55, -0.44), (3.35, -0.34), (3.98, -0.14)],
        n=2.2,
    )
    s3d.material(cowl, "painted_metal", color=pal["primary"], roughness=0.20, metallic=0.45)

    stripe_blue = make_conformal_stripe("stripe_blue", fuse_plan, -4.6, 2.53, 0.06, 0.20, outset=0.018, n=2.2)
    stripe_gold = make_conformal_stripe("stripe_gold", fuse_plan, -4.4, 2.53, 0.20, 0.26, outset=0.020, n=2.2)
    s3d.material(stripe_blue, "painted_metal", color=pal["primary"], metallic=0.40)
    s3d.material(stripe_gold, "painted_metal", color=pal["accent"], metallic=0.45)

    canopy = s3d.body(
        "canopy_glass",
        [(-1.60, 0.18), (-0.70, 0.84), (0.30, 1.12), (1.15, 1.02), (1.85, 0.58), (2.20, 0.18)],
        [(-1.60, 0.76), (-0.70, 1.08), (0.30, 1.32), (1.15, 1.24), (1.85, 0.94), (2.20, 0.70)],
        [(-1.60, 0.62), (-0.70, 0.66), (0.30, 0.68), (1.15, 0.68), (1.85, 0.64), (2.20, 0.60)],
        n=2.0,
    )
    s3d.material(canopy, "glass", color=JET_GLASS_HEX, roughness=0.06, opacity=0.50)

    wings = make_wing_pair(
        pal, span=5.2, root_chord=1.84, tip_chord=0.96, sweep=0.50,
        dihedral_deg=2.8, root_x=0.64, wing_y_fwd=0.45, wing_z=-0.16,
        thickness=0.19, winglets=True, winglet_h=0.68, has_spoilers=True,
    )
    tail = make_tail(pal, tail_y=-5.40, fin_h=1.95, h_span=1.85, h_sweep=0.38)
    prop = s3d.at(make_propeller("propeller", 1.34, pal, blades=3), y=4.02, z=0.12)

    nose_gear = s3d.at(make_gear_leg("nose_gear", 0.26, 1.00, pal, spats=True), x=0, y=2.45, z=-0.37)
    left_gear = s3d.at(make_gear_leg("left_gear", 0.34, 1.07, pal, spats=True), x=-2.00, y=0.30, z=-0.22)
    right_gear = s3d.at(make_gear_leg("right_gear", 0.34, 1.07, pal, spats=True), x=2.00, y=0.30, z=-0.22)

    return s3d.assembly(
        "hawk",
        fuse, cowl, stripe_blue, stripe_gold, canopy, wings, tail, prop,
        nose_gear, left_gear, right_gear, make_pilot(pal),
    )


# ---------------------------------------------------------------------------
# 6. Skyfire Tanker C-12 (Twin-Boom Firebomber)
# ---------------------------------------------------------------------------

def build_tanker():
    pal = PLANE_PALETTES["tanker"]
    fuse_plan = [(-3.40, 0.24), (-2.40, 1.32), (-1.20, 2.12), (1.80, 2.16), (3.10, 1.76), (3.90, 0.92), (4.22, 0.26)]
    fuse = s3d.body(
        "fuselage",
        fuse_plan,
        [(-3.40, 0.48), (-2.40, 0.96), (-1.20, 1.24), (1.80, 1.26), (3.10, 1.04), (3.90, 0.62), (4.22, 0.28)],
        [(-3.40, 0.10), (-2.40, -0.44), (-1.20, -0.86), (1.80, -0.88), (3.10, -0.70), (3.90, -0.34), (4.22, -0.04)],
        n=2.8,
    )
    s3d.material(fuse, "painted_metal", color=pal["body"], roughness=0.32)

    stripe_org = make_conformal_stripe("stripe_org", fuse_plan, -2.2, 3.2, 0.0, 0.20, outset=0.018, n=2.8)
    s3d.material(stripe_org, "painted_metal", color=pal["primary"])

    tank_pod = s3d.at(
        s3d.body(
            "drop_tank",
            [(-1.90, 0.42), (-1.20, 1.24), (1.20, 1.24), (1.90, 0.46)],
            [(-1.90, 0.14), (-1.20, 0.24), (1.20, 0.24), (1.90, 0.14)],
            [(-1.90, -0.14), (-1.20, -0.30), (1.20, -0.30), (1.90, -0.14)],
            n=2.6,
        ),
        y=0.15,
        z=-0.96,
    )
    s3d.material(tank_pod, "painted_metal", color=pal["primary"], roughness=0.28)

    canopy = s3d.body(
        "canopy_glass",
        [(1.25, 1.72), (2.25, 1.62), (3.05, 1.26), (3.55, 0.72)],
        [(1.25, 1.28), (2.25, 1.26), (3.05, 1.00), (3.55, 0.68)],
        [(1.25, 0.80), (2.25, 0.78), (3.05, 0.68), (3.55, 0.56)],
        n=2.8,
    )
    s3d.material(canopy, "glass", color=GLASS_HEX, roughness=0.08, opacity=0.56)

    wings = make_wing_pair(
        pal, span=6.5, root_chord=2.12, tip_chord=1.18, sweep=0.18,
        dihedral_deg=1.8, root_x=0.45, wing_y_fwd=0.45, wing_z=0.94,
        thickness=0.25, winglets=True, winglet_h=0.62,
    )

    booms_and_tail = []
    fin_prof = s3d.poly([(0.82, 0.0), (-1.35, 0.0), (-0.65, 0.40), (0.08, 2.15), (0.72, 2.15)])

    for side_sign, tag in [(-1, "l"), (1, "r")]:
        bx = side_sign * 2.55
        # Nacelle from y=0.0..2.42, boom butt-jointed behind it from y=-5.90..0.0
        nac = s3d.at(
            s3d.body(
                f"nacelle_{tag}",
                [(0.0, 0.68), (0.85, 0.88), (2.05, 0.86), (2.42, 0.62)],
                [(0.0, 0.36), (0.85, 0.46), (2.05, 0.44), (2.42, 0.30)],
                [(0.0, -0.30), (0.85, -0.44), (2.05, -0.42), (2.42, -0.28)],
                n=2.4,
            ),
            x=bx,
            y=0.0,
            z=0.80,
        )
        s3d.material(nac, "painted_metal", color=pal["primary"], roughness=0.28)

        prop = s3d.at(make_propeller(f"propeller_{tag}", 1.14, pal, blades=3), x=bx, y=2.46, z=0.80)

        boom = s3d.at(
            s3d.body(
                f"boom_{tag}",
                [(-5.90, 0.38), (-3.00, 0.56), (0.0, 0.68)],
                [(-5.90, 0.24), (-3.00, 0.32), (0.0, 0.36)],
                [(-5.90, -0.14), (-3.00, -0.24), (0.0, -0.30)],
                n=2.4,
            ),
            x=bx,
            y=0.0,
            z=0.80,
        )
        s3d.material(boom, "painted_metal", color=pal["body"], roughness=0.32)

        fin = s3d.at(s3d.extrude(f"vfin_{tag}", fin_prof, 0.13, both=True), x=bx, y=-5.50, z=0.88, rx=90, rz=-90)
        s3d.material(fin, "painted_metal", color=pal["primary"], roughness=0.28)

        rud_mesh = s3d.at(s3d.box(f"rudder_{tag}_mesh", 0.11, 0.44, 1.90), y=-0.22)
        s3d.material(rud_mesh, "painted_metal", color=pal["body"])
        rud = s3d.at(s3d.group(f"rudder_{tag}", rud_mesh), x=bx, y=-6.42, z=1.90)

        booms_and_tail.extend([nac, prop, boom, fin, rud])

    bridge = s3d.at(s3d.box("bridge_stab", 5.2, 1.0, 0.15), x=0, y=-5.95, z=2.78)
    s3d.material(bridge, "painted_metal", color=pal["body"])

    elev_mesh = s3d.at(s3d.box("elevator_mesh", 4.7, 0.38, 0.085), y=-0.19)
    s3d.material(elev_mesh, "painted_metal", color=pal["primary"])
    elevator = s3d.at(s3d.group("elevator", elev_mesh), x=0, y=-6.50, z=2.78)

    strobe = s3d.at(s3d.sphere("strobe", 0.12), x=2.55, y=-5.60, z=3.12)
    s3d.material(strobe, "glass", color="#ffffff", emission=2.0)

    nose_gear = s3d.at(make_gear_leg("nose_gear", 0.28, 1.00, pal), x=0, y=2.55, z=-0.42)
    left_gear = s3d.at(make_gear_leg("left_gear", 0.38, 1.08, pal), x=-2.25, y=0.20, z=-0.22)
    right_gear = s3d.at(make_gear_leg("right_gear", 0.38, 1.08, pal), x=2.25, y=0.20, z=-0.22)

    return s3d.assembly(
        "tanker",
        fuse, stripe_org, tank_pod, canopy, wings, *booms_and_tail, bridge, elevator, strobe,
        nose_gear, left_gear, right_gear, make_pilot(pal, z_offset=0.14),
    )


# ---------------------------------------------------------------------------
# 7. Horizon Viper Jet (Twin-Turbofan Express)
# ---------------------------------------------------------------------------

def build_viper():
    pal = PLANE_PALETTES["viper"]
    # Butt-jointed at y = 3.65 where crimson nose cone begins
    fuse_plan = [(-6.10, 0.34), (-4.50, 0.84), (-1.60, 1.44), (0.80, 1.62), (2.50, 1.34), (3.65, 0.88)]
    fuse = s3d.body(
        "fuselage",
        fuse_plan,
        [(-6.10, 0.32), (-4.50, 0.56), (-1.60, 0.84), (0.80, 0.92), (2.50, 0.78), (3.65, 0.52)],
        [(-6.10, -0.04), (-4.50, -0.26), (-1.60, -0.54), (0.80, -0.62), (2.50, -0.52), (3.65, -0.32)],
        n=2.2,
    )
    s3d.material(fuse, "painted_metal", color=pal["body"], roughness=0.20, metallic=0.42)

    nose = s3d.body(
        "nose_cone",
        [(3.65, 0.88), (4.55, 0.36), (5.02, 0.04)],
        [(3.65, 0.52), (4.55, 0.26), (5.02, 0.14)],
        [(3.65, -0.32), (4.55, -0.08), (5.02, 0.10)],
        n=2.2,
    )
    s3d.material(nose, "painted_metal", color=pal["primary"], roughness=0.22, metallic=0.38)

    # Conformal crimson & cyan jet livery stripes (zero clipping!)
    stripe_red = make_conformal_stripe("stripe_red", fuse_plan, -4.4, 3.63, 0.06, 0.19, outset=0.018, n=2.2)
    stripe_cyan = make_conformal_stripe("stripe_cyan", fuse_plan, -4.2, 3.63, 0.19, 0.25, outset=0.020, n=2.2)
    s3d.material(stripe_red, "painted_metal", color=pal["primary"], metallic=0.38)
    s3d.material(stripe_cyan, "painted_metal", color=pal["accent"], emission=0.35)

    canopy = s3d.body(
        "canopy_glass",
        [(-1.20, 0.22), (-0.20, 0.94), (0.85, 1.18), (1.85, 1.06), (2.65, 0.62), (3.10, 0.18)],
        [(-1.20, 0.84), (-0.20, 1.14), (0.85, 1.30), (1.85, 1.24), (2.65, 0.94), (3.10, 0.68)],
        [(-1.20, 0.68), (-0.20, 0.72), (0.85, 0.74), (1.85, 0.72), (2.65, 0.66), (3.10, 0.58)],
        n=2.0,
    )
    s3d.material(canopy, "glass", color=JET_GLASS_HEX, roughness=0.05, opacity=0.52)

    wings = make_wing_pair(
        pal, span=5.4, root_chord=2.40, tip_chord=0.92, sweep=1.55,
        dihedral_deg=1.2, root_x=0.68, wing_y_fwd=0.45, wing_z=-0.12,
        thickness=0.18, winglets=True, winglet_h=0.80, has_spoilers=True,
    )

    engines = []
    for side_sign, tag in [(-1, "l"), (1, "r")]:
        ex = side_sign * 1.18
        pod = s3d.at(s3d.cylinder(f"jet_pod_{tag}", 0.88, 2.60), x=ex, y=-1.65, z=0.44, rx=90)
        s3d.material(pod, "painted_metal", color=pal["dark"], roughness=0.30, metallic=0.45)

        lip = s3d.at(s3d.torus(f"intake_lip_{tag}", 0.88, 0.11), x=ex, y=-1.64, z=0.44, rx=90)
        s3d.material(lip, "chrome", color=METAL_HEX)

        nozzle = s3d.at(s3d.cone(f"nozzle_{tag}", 0.80, 0.55, d2=0.58), x=ex, y=-4.25, z=0.44, rx=90)
        s3d.material(nozzle, "steel", color=STEEL_HEX)

        pylon = s3d.at(s3d.box(f"pylon_{tag}", 0.56, 1.25, 0.12), x=side_sign * 0.80, y=-2.85, z=0.38)
        s3d.material(pylon, "painted_metal", color=pal["primary"])

        engines.extend([pod, lip, nozzle, pylon])

    tail = make_tail(pal, tail_y=-5.45, fin_h=2.0, h_span=2.15, h_sweep=0.50, twin_cant=13.0)

    nose_gear = s3d.at(make_gear_leg("nose_gear", 0.26, 1.00, pal), x=0, y=2.55, z=-0.38)
    left_gear = s3d.at(make_gear_leg("left_gear", 0.34, 1.07, pal), x=-2.05, y=0.20, z=-0.22)
    right_gear = s3d.at(make_gear_leg("right_gear", 0.34, 1.07, pal), x=2.05, y=0.20, z=-0.22)

    return s3d.assembly(
        "viper",
        fuse, nose, stripe_red, stripe_cyan, canopy, wings, *engines, tail,
        nose_gear, left_gear, right_gear, make_pilot(pal),
    )


BUILDERS = {
    "sunbird": build_sunbird,
    "biplane": build_biplane,
    "pelican": build_pelican,
    "floatplane": build_floatplane,
    "hawk": build_hawk,
    "tanker": build_tanker,
    "viper": build_viper,
}


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for plane_id, fn in BUILDERS.items():
        s3d.empty_scene()
        s3d.units("m")
        s3d.facets(20, smooth=True)
        model = fn()
        out_path = OUT_DIR / f"{plane_id}.glb"
        s3d.export(model, str(out_path))
        print(f"[OK] {plane_id}: {out_path.name} ({out_path.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
