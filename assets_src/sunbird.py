"""Sunbird 172 aircraft model built with sand3d and exported to GLB.

Coordinate convention:
- sand3d builds in metres with +Y = nose (forward), -Y = tail (aft), +Z = up, +X = starboard.
- GLB export converts Z-up to glTF Y-up: (+X, +Z, -Y), so in Three.js:
  +X = starboard, +Y = up, -Z = forward (matching plane_game's AircraftVisual).
"""

from pathlib import Path
import math
import sand3d as s3d

s3d.units("m")

BODY_HEX = "#f6f3ea"
PRIMARY_HEX = "#c9353b"
ACCENT_HEX = "#f4b942"
DARK_HEX = "#1a3047"
METAL_HEX = "#cbd5e1"
TIRE_HEX = "#181d23"
GLASS_HEX = "#4ca6d6"


def sunbird():
    fuse = fuselage_part()
    cowl = cowling_part()
    canopy = canopy_part()
    wings = wings_part()
    tail = empennage_part()
    prop = s3d.at(propeller_part(), x=0, y=4.02, z=0.14)
    nose_gear = s3d.at(gear_leg("nose_gear", wheel_r=0.28, leg_h=1.0), x=0, y=2.45, z=-0.37)
    left_gear = s3d.at(gear_leg("left_gear", wheel_r=0.36, leg_h=1.07), x=-2.05, y=0.30, z=-0.22)
    right_gear = s3d.at(gear_leg("right_gear", wheel_r=0.36, leg_h=1.07), x=2.05, y=0.30, z=-0.22)
    pilot = pilot_part()

    return s3d.assembly(
        "sunbird",
        fuse,
        cowl,
        canopy,
        wings,
        tail,
        prop,
        nose_gear,
        left_gear,
        right_gear,
        pilot,
    )


def fuselage_part():
    # Sculpted fuselage along Y (-6.4 tail to +3.1 firewall; cowling extends to +3.96)
    plan = [
        (-6.40, 0.14),
        (-5.40, 0.46),
        (-3.60, 0.90),
        (-1.80, 1.36),
        (-0.30, 1.62),
        (1.30, 1.64),
        (2.55, 1.48),
        (3.15, 1.32),
    ]
    top = [
        (-6.40, 0.24),
        (-5.40, 0.38),
        (-3.60, 0.56),
        (-1.80, 0.78),
        (-0.30, 0.94),
        (1.30, 0.96),
        (2.55, 0.80),
        (3.15, 0.70),
    ]
    bottom = [
        (-6.40, 0.04),
        (-5.40, -0.08),
        (-3.60, -0.26),
        (-1.80, -0.46),
        (-0.30, -0.62),
        (1.30, -0.64),
        (2.55, -0.52),
        (3.15, -0.42),
    ]
    body = s3d.body("fuselage", plan, top, bottom, n=2.4)
    s3d.material(body, "painted_metal", color=BODY_HEX, roughness=0.32, metallic=0.16)

    # Dorsal spine & belly ventral strake for crisp silhouette
    dorsal = s3d.at(
        s3d.box("dorsal_fillet", 0.14, 2.2, 0.28),
        x=0,
        y=-4.3,
        z=0.38,
    )
    s3d.material(dorsal, "painted_metal", color=PRIMARY_HEX, roughness=0.3, metallic=0.2)

    # Cheatline stripes along both flanks
    stripe_l = s3d.at(s3d.box("stripe_l", 0.06, 5.2, 0.14), x=-0.81, y=-0.9, z=0.16)
    stripe_r = s3d.at(s3d.box("stripe_r", 0.06, 5.2, 0.14), x=0.81, y=-0.9, z=0.16)
    s3d.material(stripe_l, "painted_metal", color=PRIMARY_HEX, roughness=0.3)
    s3d.material(stripe_r, "painted_metal", color=PRIMARY_HEX, roughness=0.3)

    gold_l = s3d.at(s3d.box("gold_l", 0.065, 5.0, 0.05), x=-0.815, y=-0.9, z=0.25)
    gold_r = s3d.at(s3d.box("gold_r", 0.065, 5.0, 0.05), x=0.815, y=-0.9, z=0.25)
    s3d.material(gold_l, "painted_metal", color=ACCENT_HEX, roughness=0.32, metallic=0.32)
    s3d.material(gold_r, "painted_metal", color=ACCENT_HEX, roughness=0.32, metallic=0.32)

    return s3d.group("fuselage_group", body, dorsal, stripe_l, stripe_r, gold_l, gold_r)


def cowling_part():
    plan = [
        (3.12, 1.32),
        (3.55, 1.12),
        (3.88, 0.82),
        (4.00, 0.56),
    ]
    top = [
        (3.12, 0.70),
        (3.55, 0.62),
        (3.88, 0.48),
        (4.00, 0.38),
    ]
    bottom = [
        (3.12, -0.42),
        (3.55, -0.34),
        (3.88, -0.22),
        (4.00, -0.10),
    ]
    cowl = s3d.body("cowling", plan, top, bottom, n=2.4)
    s3d.material(cowl, "painted_metal", color=PRIMARY_HEX, roughness=0.28, metallic=0.22)

    # Gold collar ring behind cowling
    collar = s3d.at(
        s3d.body(
            "cowl_collar",
            [(3.06, 1.35), (3.16, 1.34)],
            [(3.06, 0.72), (3.16, 0.71)],
            [(3.06, -0.44), (3.16, -0.43)],
            n=2.4,
        )
    )
    s3d.material(collar, "painted_metal", color=ACCENT_HEX, roughness=0.3, metallic=0.35)

    # Twin air intake scoops on lower cowling face
    intake_l = s3d.at(s3d.box("intake_l", 0.22, 0.16, 0.14), x=-0.22, y=3.95, z=0.05)
    intake_r = s3d.at(s3d.box("intake_r", 0.22, 0.16, 0.14), x=0.22, y=3.95, z=0.05)
    s3d.material(intake_l, "painted_metal", color=DARK_HEX, roughness=0.45)
    s3d.material(intake_r, "painted_metal", color=DARK_HEX, roughness=0.45)

    # Exhaust pipes under cowling
    exh_l = s3d.at(s3d.cylinder("exhaust_l", 0.08, 0.42), x=-0.28, y=3.15, z=-0.46, rx=105)
    exh_r = s3d.at(s3d.cylinder("exhaust_r", 0.08, 0.42), x=0.28, y=3.15, z=-0.46, rx=105)
    s3d.material(exh_l, "steel", color="#475569")
    s3d.material(exh_r, "steel", color="#475569")

    return s3d.group("cowling_group", cowl, collar, intake_l, intake_r, exh_l, exh_r)


def canopy_part():
    # Bubble canopy sculpted as a smooth superellipse body
    plan = [
        (-1.45, 0.24),
        (-0.80, 0.94),
        (0.15, 1.24),
        (1.05, 1.18),
        (1.70, 0.86),
        (2.05, 0.34),
    ]
    top = [
        (-1.45, 0.82),
        (-0.80, 1.12),
        (0.15, 1.34),
        (1.05, 1.30),
        (1.70, 1.04),
        (2.05, 0.78),
    ]
    bottom = [
        (-1.45, 0.68),
        (-0.80, 0.72),
        (0.15, 0.72),
        (1.05, 0.72),
        (1.70, 0.72),
        (2.05, 0.68),
    ]
    glass = s3d.body("canopy_glass", plan, top, bottom, n=2.2)
    s3d.material(glass, "glass", color=GLASS_HEX, roughness=0.08, opacity=0.52)

    # Cockpit coaming / dashboard block inside
    dash = s3d.at(s3d.box("dashboard", 1.04, 0.44, 0.34), x=0, y=1.24, z=0.45)
    s3d.material(dash, "plastic", color="#16202a", roughness=0.85)

    return s3d.group("canopy_group", glass, dash)


def pilot_part():
    seat = s3d.at(s3d.box("pilot_seat", 0.50, 0.14, 0.62), x=0, y=-0.30, z=0.35)
    s3d.material(seat, "leather", color=DARK_HEX)

    torso = s3d.at(s3d.box("pilot_torso", 0.44, 0.26, 0.46), x=0, y=-0.06, z=0.42)
    s3d.material(torso, "fabric", color="#334155")

    head = s3d.at(s3d.sphere("pilot_head", 0.34), x=0, y=-0.04, z=0.86)
    s3d.material(head, "plastic", color="#334155", roughness=0.45)

    visor = s3d.at(s3d.box("pilot_visor", 0.26, 0.14, 0.14), x=0, y=0.10, z=0.98)
    s3d.material(visor, "glossy_plastic", color="#0f172a", roughness=0.1)

    return s3d.group("pilot", seat, torso, head, visor)


def _wing_half(side_sign: int, name_prefix: str):
    # Lofted airfoil-like wing panel from root to tip
    span = 5.8
    root_chord = 1.88
    tip_chord = 1.08
    sweep = 0.22
    dihedral_deg = 2.86  # ~0.05 rad

    # Build wing along +X (or -X), centered in Y around 0.45 (front = +Y, aft = -Y)
    wing = s3d.loft(
        f"{name_prefix}_panel",
        s3d.at(s3d.superellipse(0.22, root_chord, n=2.5, taper=0.35), x=0, y=0, z=0, ry=90),
        s3d.at(s3d.superellipse(0.13, tip_chord, n=2.5, taper=0.35), x=side_sign * span, y=-sweep, z=0, ry=90),
    )
    s3d.material(wing, "painted_metal", color=BODY_HEX, roughness=0.32, metallic=0.16)

    # Red wingtip cap / upturned winglet
    winglet = s3d.at(
        s3d.box(f"{name_prefix}_winglet", 0.10, tip_chord * 0.85, 0.58),
        x=side_sign * (span + 0.04),
        y=-sweep - 0.05,
        z=0.22,
        ry=side_sign * 16,
    )
    s3d.material(winglet, "painted_metal", color=PRIMARY_HEX, roughness=0.3, metallic=0.2)

    # Nav light at wingtip
    nav_color = "#ff3b3b" if side_sign < 0 else "#3cd070"
    nav = s3d.at(
        s3d.sphere(f"{name_prefix}_nav", 0.12),
        x=side_sign * (span + 0.06),
        y=-sweep + 0.14,
        z=0.04,
    )
    s3d.material(nav, "glass", color=nav_color, emission=1.5)

    holder = s3d.group(f"{name_prefix}_holder", wing, winglet, nav)
    return s3d.at(holder, x=side_sign * 0.68, y=0.45, z=-0.14, ry=-side_sign * dihedral_deg)


def wings_part():
    left_w = _wing_half(-1, "left_wing")
    right_w = _wing_half(1, "right_wing")

    # Control surfaces (separate named groups so Three.js can animate them around local X)
    # Trailing edge is at -Y in sand3d (+Z in Three.js)
    dihedral_rad = math.radians(2.86)
    ail_x = 0.68 + 5.8 * 0.72
    ail_y = 0.45 - 1.88 * 0.52 - 0.22 * 0.72
    ail_z = -0.14 + math.sin(dihedral_rad) * (5.8 * 0.72)

    left_aileron = s3d.at(
        s3d.at(s3d.box("left_aileron_mesh", 1.9, 0.36, 0.09), y=-0.18),
        x=-ail_x,
        y=ail_y,
        z=ail_z,
        ry=2.86,
    )
    right_aileron = s3d.at(
        s3d.at(s3d.box("right_aileron_mesh", 1.9, 0.36, 0.09), y=-0.18),
        x=ail_x,
        y=ail_y,
        z=ail_z,
        ry=-2.86,
    )
    # Rename groups for clean lookup in Three.js
    left_aileron_grp = s3d.group("left_aileron", left_aileron)
    right_aileron_grp = s3d.group("right_aileron", right_aileron)
    s3d.material(left_aileron, "painted_metal", color=PRIMARY_HEX, roughness=0.3)
    s3d.material(right_aileron, "painted_metal", color=PRIMARY_HEX, roughness=0.3)

    flap_x = 0.68 + 1.55
    flap_y = 0.45 - 1.88 * 0.54 - 0.22 * 0.22
    flap_z = -0.14 + math.sin(dihedral_rad) * 1.55

    left_flap = s3d.at(
        s3d.at(s3d.box("left_flap_mesh", 2.1, 0.42, 0.10), y=-0.21),
        x=-flap_x,
        y=flap_y,
        z=flap_z,
        ry=2.86,
    )
    right_flap = s3d.at(
        s3d.at(s3d.box("right_flap_mesh", 2.1, 0.42, 0.10), y=-0.21),
        x=flap_x,
        y=flap_y,
        z=flap_z,
        ry=-2.86,
    )
    left_flap_grp = s3d.group("left_flap", left_flap)
    right_flap_grp = s3d.group("right_flap", right_flap)
    s3d.material(left_flap, "painted_metal", color=DARK_HEX, roughness=0.38)
    s3d.material(right_flap, "painted_metal", color=DARK_HEX, roughness=0.38)

    return s3d.group(
        "wings",
        left_w,
        right_w,
        left_aileron_grp,
        right_aileron_grp,
        left_flap_grp,
        right_flap_grp,
    )


def empennage_part():
    tail_y = -5.45

    # Horizontal stabilizers
    h_l = s3d.loft(
        "hstab_l",
        s3d.at(s3d.superellipse(0.11, 1.0, n=2.4, taper=0.3), x=-0.22, y=tail_y, z=0.24, ry=90),
        s3d.at(s3d.superellipse(0.07, 0.54, n=2.4, taper=0.3), x=-2.17, y=tail_y - 0.30, z=0.24, ry=90),
    )
    h_r = s3d.transform(s3d.copy(h_l, "hstab_r"), mirror="x")
    s3d.material(h_l, "painted_metal", color=BODY_HEX, roughness=0.32)
    s3d.material(h_r, "painted_metal", color=BODY_HEX, roughness=0.32)

    # Elevator
    elev_mesh = s3d.at(s3d.box("elevator_mesh", 3.8, 0.38, 0.085), y=-0.19)
    s3d.material(elev_mesh, "painted_metal", color=PRIMARY_HEX, roughness=0.3)
    elevator = s3d.at(s3d.group("elevator", elev_mesh), x=0, y=tail_y - 0.62, z=0.28)

    # Vertical fin
    fin_prof = s3d.poly([
        (0.86, 0.0),
        (-1.50, 0.0),
        (-0.75, 0.42),
        (0.08, 2.00),
        (0.74, 2.00),
    ])
    fin = s3d.at(
        s3d.extrude("vfin", fin_prof, 0.13, both=True),
        x=0,
        y=tail_y + 0.20,
        z=0.38,
        rx=90,
        rz=-90,
    )
    s3d.material(fin, "painted_metal", color=PRIMARY_HEX, roughness=0.3)

    # Rudder
    rud_mesh = s3d.at(s3d.box("rudder_mesh", 0.11, 0.48, 1.80), y=-0.24)
    s3d.material(rud_mesh, "painted_metal", color=BODY_HEX, roughness=0.32)
    rudder = s3d.at(s3d.group("rudder", rud_mesh), x=0, y=tail_y - 0.72, z=1.34)

    # Tail strobe beacon
    strobe = s3d.at(s3d.sphere("strobe", 0.12), x=0, y=tail_y - 0.15, z=2.42)
    s3d.material(strobe, "glass", color="#ffffff", emission=2.0)

    return s3d.group("empennage", h_l, h_r, elevator, fin, rudder, strobe)


def propeller_part():
    # Spinner along +Y (nose)
    spinner = s3d.at(
        s3d.revolve("spinner", [(0.0, 0.0), (0.32, 0.0), (0.26, 0.28), (0.14, 0.54), (0.0, 0.68)]),
        rx=-90,
    )
    s3d.material(spinner, "chrome", color=METAL_HEX)

    # Two twisted blades along +Z / -Z
    blade_1 = s3d.at(
        s3d.box("blade_1", 0.18, 0.04, 1.30),
        x=0,
        y=0.14,
        z=0.65,
        rz=18,
    )
    blade_2 = s3d.at(
        s3d.box("blade_2", 0.18, 0.04, 1.30),
        x=0,
        y=0.14,
        z=-0.65,
        rz=-18,
    )
    s3d.material(blade_1, "painted_metal", color=DARK_HEX, roughness=0.35)
    s3d.material(blade_2, "painted_metal", color=DARK_HEX, roughness=0.35)

    tip_1 = s3d.at(s3d.box("tip_1", 0.185, 0.045, 0.18), x=0, y=0.14, z=1.24, rz=18)
    tip_2 = s3d.at(s3d.box("tip_2", 0.185, 0.045, 0.18), x=0, y=0.14, z=-1.24, rz=-18)
    s3d.material(tip_1, "painted_metal", color=ACCENT_HEX)
    s3d.material(tip_2, "painted_metal", color=ACCENT_HEX)

    return s3d.group("propeller", spinner, blade_1, blade_2, tip_1, tip_2)


def gear_leg(name: str, wheel_r: float, leg_h: float):
    strut = s3d.at(s3d.cylinder(f"{name}_strut", 0.15, leg_h * 0.62), z=-leg_h * 0.62)
    s3d.material(strut, "painted_metal", color=DARK_HEX)

    piston = s3d.at(s3d.cylinder(f"{name}_piston", 0.11, leg_h * 0.45), z=-leg_h)
    s3d.material(piston, "chrome", color=METAL_HEX)

    tire = s3d.at(
        s3d.cylinder(f"{name}_tire", wheel_r * 2, 0.22),
        x=-0.11,
        z=-leg_h,
        ry=90,
    )
    s3d.material(tire, "rubber", color=TIRE_HEX)

    hub = s3d.at(
        s3d.cylinder(f"{name}_hub", wheel_r * 1.0, 0.24),
        x=-0.12,
        z=-leg_h,
        ry=90,
    )
    s3d.material(hub, "chrome", color=METAL_HEX)

    return s3d.group(name, strut, piston, tire, hub)


if __name__ == "__main__":
    out_path = Path(__file__).resolve().parent.parent / "public" / "models" / "sunbird.glb"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    model = sunbird()
    s3d.export(model, str(out_path))
    print(f"Exported {out_path} ({out_path.stat().st_size} bytes)")
