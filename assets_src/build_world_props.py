"""Build world prop & landmark models with sand3d and export to public/models/props/<name>.glb.

Coordinate convention:
- sand3d builds in metres with +Z = up, +Y = forward (-Z in Three.js), +X = right.
- Every prop stands with its base at Z = 0 (Y = 0 in Three.js) so placement on terrain/runway is exact.
"""

from pathlib import Path
import math
import sand3d as s3d

OUT_DIR = Path(__file__).resolve().parent.parent / "public" / "models" / "props"


# ---------------------------------------------------------------------------
# 1. Multi-tiered Sculpted Pine Tree (lightweight for InstancedMesh / clones)
# ---------------------------------------------------------------------------

def build_pine_tree():
    trunk = s3d.cone("trunk", d=1.5, h=5.2, d2=0.7)
    s3d.material(trunk, "bark", color="#5c3d28", roughness=0.95)

    # 4 lush, layered foliage cones with slight overhang and richer shade gradient
    tiers = []
    specs = [
        (3.4, 8.8, 5.2, 2.2, "#1f5940"),
        (6.4, 7.2, 4.8, 1.6, "#266b4c"),
        (9.2, 5.4, 4.4, 1.0, "#2d7c58"),
        (11.6, 3.6, 4.2, 0.0, "#368f66"),
    ]
    for i, (z0, d_bot, h, d_top, col) in enumerate(specs):
        c = s3d.at(s3d.cone(f"foliage_{i}", d=d_bot, h=h, d2=d_top), z=z0, rz=i * 22)
        s3d.material(c, "leaf", color=col, roughness=0.86)
        tiers.append(c)

    return s3d.assembly("pine_tree", trunk, *tiers)


# ---------------------------------------------------------------------------
# 2. Sculpted Coastal Sailboat (replaces box + cone sailboats in Sunward Bay)
# ---------------------------------------------------------------------------

def build_sailboat():
    # Curved sailboat hull along Y (-7.5 stern to +7.8 bow)
    hull = s3d.body(
        "hull",
        [(-7.2, 2.6), (-4.0, 4.8), (0.0, 5.4), (4.2, 3.8), (6.6, 1.5), (7.8, 0.1)],
        [(-7.2, 1.5), (-4.0, 1.3), (0.0, 1.25), (4.2, 1.45), (6.6, 1.75), (7.8, 1.95)],
        [(-7.2, 0.1), (-4.0, -0.5), (0.0, -0.7), (4.2, -0.45), (6.6, 0.15), (7.8, 1.1)],
        n=2.4,
    )
    s3d.material(hull, "painted_metal", color="#f8fafc", roughness=0.35)

    # Navy hull sheer stripe
    stripe = s3d.body(
        "hull_stripe",
        [(-7.1, 2.68), (-4.0, 4.88), (0.0, 5.48), (4.2, 3.88), (6.5, 1.58)],
        [(-7.1, 1.12), (-4.0, 0.96), (0.0, 0.92), (4.2, 1.08), (6.5, 1.36)],
        [(-7.1, 0.88), (-4.0, 0.72), (0.0, 0.68), (4.2, 0.84), (6.5, 1.12)],
        n=2.4,
    )
    s3d.material(stripe, "painted_metal", color="#1e3a5f", roughness=0.4)

    # Teak deck & coachroof cabin
    cabin = s3d.at(
        s3d.body(
            "cabin",
            [(-3.2, 2.4), (-1.0, 2.8), (1.8, 2.4), (3.0, 1.2)],
            [(-3.2, 0.85), (-1.0, 0.95), (1.8, 0.85), (3.0, 0.45)],
            [(-3.2, 0.0), (-1.0, 0.0), (1.8, 0.0), (3.0, 0.0)],
            n=2.8,
        ),
        z=1.25,
    )
    s3d.material(cabin, "painted_metal", color="#ffffff", roughness=0.4)

    deck = s3d.at(s3d.box("teak_deck", 2.2, 8.6, 0.14), y=-0.8, z=1.24)
    s3d.material(deck, "oak", color="#9c6b3b")

    # Mast & horizontal boom
    mast = s3d.at(s3d.cylinder("mast", 0.28, 15.5), y=0.6, z=1.4)
    s3d.material(mast, "aluminium", color="#cbd5e1")

    boom = s3d.at(s3d.cylinder("boom", 0.20, 6.2), y=0.4, z=3.4, rx=90)
    s3d.material(boom, "aluminium", color="#cbd5e1")

    # Sculpted curved mainsail & jib sail
    main_prof = s3d.poly([(0.0, 0.0), (-6.0, 0.0), (-2.2, 7.0), (0.0, 13.0)])
    mainsail = s3d.at(s3d.extrude("mainsail", main_prof, 0.12, both=True), x=0.18, y=0.45, z=3.5, rx=90, rz=-90)
    s3d.material(mainsail, "fabric", color="#fff6e0", roughness=0.72)

    jib_prof = s3d.poly([(0.0, 0.0), (5.6, 0.0), (0.0, 11.4)])
    jib = s3d.at(s3d.extrude("jib", jib_prof, 0.10, both=True), x=-0.16, y=0.95, z=3.0, rx=90, rz=-90)
    s3d.material(jib, "fabric", color="#ffd166", roughness=0.72)

    return s3d.assembly("sailboat", hull, stripe, cabin, deck, mast, boom, mainsail, jib)


# ---------------------------------------------------------------------------
# 3. Fishing Trawler (Chapter 4 Rescue Vessel)
# ---------------------------------------------------------------------------

def build_trawler():
    hull = s3d.body(
        "hull",
        [(-11.0, 7.2), (-6.0, 8.6), (2.0, 8.8), (7.5, 6.4), (10.5, 2.8), (11.8, 0.3)],
        [(-11.0, 3.8), (-6.0, 3.6), (2.0, 3.8), (7.5, 4.6), (10.5, 5.4), (11.8, 5.8)],
        [(-11.0, 0.4), (-6.0, -0.4), (2.0, -0.6), (7.5, -0.3), (10.5, 0.5), (11.8, 2.4)],
        n=2.8,
    )
    s3d.material(hull, "painted_metal", color="#1e3a5f", roughness=0.62)

    # Red anti-fouling lower hull band
    keel = s3d.body(
        "keel",
        [(-10.8, 7.3), (-6.0, 8.7), (2.0, 8.9), (7.4, 6.5), (10.3, 2.9)],
        [(-10.8, 1.4), (-6.0, 1.2), (2.0, 1.2), (7.4, 1.4), (10.3, 1.8)],
        [(-10.8, 0.3), (-6.0, -0.45), (2.0, -0.65), (7.4, -0.35), (10.3, 0.45)],
        n=2.8,
    )
    s3d.material(keel, "painted_metal", color="#9b2c2c", roughness=0.75)

    # Working deck seated cleanly inside hull gunwales
    deck = s3d.at(s3d.box("deck", 6.4, 16.0, 0.25), y=-1.0, z=3.65)
    s3d.material(deck, "oak", color="#7c5a3a")

    # Multi-tier wheelhouse cabin
    cabin = s3d.at(s3d.box("wheelhouse", 6.2, 7.6, 5.2), y=2.2, z=3.8)
    s3d.material(cabin, "painted_metal", color="#f8fafc", roughness=0.55)

    bridge_roof = s3d.at(s3d.box("bridge_roof", 6.8, 8.2, 0.45), y=2.3, z=9.0)
    s3d.material(bridge_roof, "painted_metal", color="#dc2626", roughness=0.5)

    # Illuminated wheelhouse bridge windows
    win_front = s3d.at(s3d.box("bridge_win_f", 5.2, 0.3, 1.6), y=6.0, z=6.6)
    win_side = s3d.at(s3d.box("bridge_win_s", 6.45, 4.4, 1.6), y=2.6, z=6.6)
    s3d.material(win_front, "glass", color="#ffe099", emission=1.1)
    s3d.material(win_side, "glass", color="#ffe099", emission=1.1)

    # Smokestack funnel + derrick mast
    funnel = s3d.at(s3d.cylinder("funnel", 1.35, 3.6), y=-0.4, z=9.2)
    s3d.material(funnel, "painted_metal", color="#f59e0b", roughness=0.5)

    mast = s3d.at(s3d.cylinder("mast", 0.36, 9.5), y=3.6, z=9.4)
    s3d.material(mast, "steel", color="#cbd5e1")

    boom = s3d.at(s3d.cylinder("derrick_boom", 0.24, 9.0), y=-2.5, z=11.0, rx=72)
    s3d.material(boom, "steel", color="#94a3b8")

    return s3d.assembly("trawler", hull, keel, deck, cabin, bridge_roof, win_front, win_side, funnel, mast, boom)


# ---------------------------------------------------------------------------
# 4. Charming Coastal Cottage House
# ---------------------------------------------------------------------------

def build_coastal_house():
    plinth = s3d.box("plinth", 11.6, 9.6, 1.0)
    s3d.material(plinth, "rock", color="#7b8794", roughness=0.92)

    walls = s3d.at(s3d.box("walls", 11.0, 9.0, 5.6), z=1.0)
    s3d.material(walls, "concrete", color="#f4efe6", roughness=0.78)

    # Gable roof (pitched prism with overhanging eaves)
    roof_prof = s3d.poly([(-6.4, 0.0), (6.4, 0.0), (0.0, 4.2)])
    roof = s3d.at(s3d.extrude("roof", roof_prof, 10.4, both=True), z=6.5, rx=90)
    s3d.material(roof, "ceramic", color="#c94a3d", roughness=0.68)

    chimney = s3d.at(s3d.box("chimney", 1.3, 1.3, 3.4), x=3.2, y=-1.6, z=8.0)
    s3d.material(chimney, "rock", color="#9b3c32", roughness=0.88)

    # Warm glowing windows with dark shutters/frames
    wins = []
    for wx in [-3.2, 3.2]:
        for wy in [-4.56, 4.56]:
            w = s3d.at(s3d.box(f"win_{wx}_{wy}", 2.0, 0.16, 2.0), x=wx, y=wy, z=2.8)
            s3d.material(w, "glass", color="#ffe099", emission=1.1)
            wins.append(w)

    # Front porch roof & door
    door = s3d.at(s3d.box("door", 1.8, 0.2, 3.2), x=0, y=4.55, z=1.0)
    s3d.material(door, "walnut", color="#5c3d28")

    porch = s3d.at(s3d.box("porch_canopy", 4.2, 2.0, 0.25), x=0, y=5.4, z=4.5, rx=10)
    s3d.material(porch, "painted_metal", color="#334155")

    return s3d.assembly("coastal_house", plinth, walls, roof, chimney, *wins, door, porch)


# ---------------------------------------------------------------------------
# 5. Architectural Arched Aviation Hangar
# ---------------------------------------------------------------------------

def build_hangar():
    plinth = s3d.box("plinth", 38.0, 50.0, 1.0)
    s3d.material(plinth, "concrete", color="#8d99ae", roughness=0.92)

    walls = s3d.at(s3d.box("walls", 34.0, 46.0, 12.6), x=-1.0, z=1.0)
    s3d.material(walls, "concrete", color="#edf2f7", roughness=0.72)

    wainscot = s3d.at(s3d.box("wainscot", 34.5, 46.5, 2.4), x=-1.0, z=1.0)
    s3d.material(wainscot, "painted_metal", color="#1e354d", roughness=0.58)

    # Arched barrel roof via extruded semi-elliptical arch profile
    arch_pts = []
    for i in range(17):
        ang = math.pi * (i / 16.0)
        arch_pts.append((math.cos(ang) * 17.8, math.sin(ang) * 9.8))
    arch_prof = s3d.poly(arch_pts)
    roof = s3d.at(s3d.extrude("arch_roof", arch_prof, 48.0, both=True), x=-1.0, z=13.5, rx=90)
    s3d.material(roof, "painted_metal", color="#c9353b", roughness=0.52, metallic=0.22)

    # External structural steel arch ribs
    ribs = []
    rib_outer = [(math.cos(math.pi * i / 16.0) * 18.2, math.sin(math.pi * i / 16.0) * 10.2) for i in range(17)]
    rib_inner = [(math.cos(math.pi * i / 16.0) * 17.5, math.sin(math.pi * i / 16.0) * 9.5) for i in range(16, -1, -1)]
    rib_prof = s3d.poly(rib_outer + rib_inner)
    for ry_pos in [-22.0, -13.2, -4.4, 4.4, 13.2, 22.0]:
        r = s3d.at(s3d.extrude(f"rib_{ry_pos}", rib_prof, 0.75, both=True), x=-1.0, y=ry_pos, z=13.5, rx=90)
        s3d.material(r, "steel", color="#334155")
        ribs.append(r)

    # Runway-facing recessed dark bay & partially slid-open steel doors (+X side)
    bay = s3d.at(s3d.box("bay_recess", 1.2, 32.0, 10.2), x=15.7, z=1.0)
    s3d.material(bay, "painted_metal", color="#111a24", roughness=0.9)

    doors = []
    for dy in [-12.5, 12.5]:
        d = s3d.at(s3d.box(f"door_{dy}", 0.55, 8.2, 10.2), x=16.25, y=dy, z=1.0)
        s3d.material(d, "steel", color="#64748b")
        doors.append(d)

    # Side clerestory glowing windows
    wins = []
    for wy in [-15, -5, 5, 15]:
        w = s3d.at(s3d.box(f"clerestory_{wy}", 0.3, 6.2, 2.4), x=-18.05, y=wy, z=8.8)
        s3d.material(w, "glass", color="#2a6f97", roughness=0.14)
        wins.append(w)

    return s3d.assembly("hangar", plinth, walls, wainscot, roof, *ribs, bay, *doors, *wins)


# ---------------------------------------------------------------------------
# 6. Sculpted Air Traffic Control Tower
# ---------------------------------------------------------------------------

def build_atc_tower():
    ops_base = s3d.box("ops_base", 20.0, 20.0, 6.5)
    s3d.material(ops_base, "concrete", color="#edf2f7", roughness=0.72)

    base_trim = s3d.at(s3d.box("base_trim", 20.6, 20.6, 1.2), z=6.2)
    s3d.material(base_trim, "painted_metal", color="#1e354d")

    # Tapered octagonal shaft
    with s3d.facets(8):
        shaft = s3d.at(s3d.cone("shaft", d=13.6, h=22.0, d2=10.4), z=6.5)
        s3d.material(shaft, "concrete", color="#e2e8f0", roughness=0.74)

        balcony = s3d.at(s3d.cone("balcony", d=13.2, h=2.2, d2=19.2), z=27.2)
        s3d.material(balcony, "painted_metal", color="#1e354d", roughness=0.55)

        cab = s3d.at(s3d.cone("atc_cab", d=15.2, h=6.4, d2=19.6), z=29.4)
        s3d.material(cab, "glass", color="#2a6f97", roughness=0.12, opacity=0.72)

        cap_lower = s3d.at(s3d.cone("cap_lower", d=20.4, h=1.4, d2=23.2), z=35.8)
        s3d.material(cap_lower, "painted_metal", color="#c9353b", roughness=0.45)

        cap_top = s3d.at(s3d.cone("cap_top", d=19.0, h=1.6, d2=14.4), z=37.2)
        s3d.material(cap_top, "concrete", color="#edf2f7")

    # Vertical glass stairwell strip
    stair = s3d.at(s3d.box("stair_glass", 1.8, 2.4, 19.0), x=5.8, z=7.2)
    s3d.material(stair, "glass", color="#2a6f97", roughness=0.14)

    # Interior console warm glow
    core = s3d.at(s3d.cylinder("inner_core", 9.2, 2.6), z=29.6)
    s3d.material(core, "glass", color="#ffe4a1", emission=1.2)

    # Safety railing ring around balcony
    rail = s3d.at(s3d.torus("balcony_rail", 18.4, 0.35), z=30.4)
    s3d.material(rail, "steel", color="#94a3b8")

    # Rooftop radar mast + rotating radar bar group
    mast = s3d.at(s3d.cone("radar_mast", d=1.3, h=5.2, d2=0.8), z=38.8)
    s3d.material(mast, "steel", color="#cbd5e1")

    radar_bar = s3d.box("radar_bar", 6.8, 0.55, 0.95)
    s3d.material(radar_bar, "painted_metal", color="#f4b942")
    radar_spin = s3d.at(s3d.group("radar_spin", radar_bar), z=43.8)

    return s3d.assembly(
        "atc_tower",
        ops_base, base_trim, shaft, stair, balcony, rail, cab, core, cap_lower, cap_top, mast, radar_spin,
    )


# ---------------------------------------------------------------------------
# 7. Classic Red-and-White Coastal Lighthouse
# ---------------------------------------------------------------------------

def build_lighthouse():
    with s3d.facets(8):
        plinth = s3d.cone("plinth", d=19.2, h=5.5, d2=16.4)
        s3d.material(plinth, "rock", color="#7b8794", roughness=0.92)

    # 6 tapered alternating red & white masonry bands
    bands = []
    for i in range(6):
        d_bot = 14.4 - i * 1.24
        d_top = 14.4 - (i + 1) * 1.24
        seg = s3d.at(s3d.cone(f"band_{i}", d=d_bot, h=6.8, d2=d_top), z=5.5 + i * 6.8)
        s3d.material(seg, "painted_metal", color="#f7f9fb" if i % 2 == 0 else "#d13b40", roughness=0.62)
        bands.append(seg)

    # Iron gallery deck & handrail
    gallery = s3d.at(s3d.cone("gallery", d=8.2, h=1.8, d2=11.4), z=46.0)
    s3d.material(gallery, "steel", color="#1e293b")

    rail = s3d.at(s3d.torus("gallery_rail", 10.8, 0.32), z=48.8)
    s3d.material(rail, "steel", color="#1e293b")

    # Glowing lantern room + mullions
    lantern = s3d.at(s3d.cylinder("lantern", 7.4, 5.4), z=47.8)
    s3d.material(lantern, "glass", color="#fff3b0", emission=2.2)

    mullions = []
    for i in range(8):
        ang = (i / 8.0) * math.pi * 2.0
        m = s3d.at(s3d.box(f"mullion_{i}", 0.28, 0.28, 5.6), x=math.cos(ang) * 3.8, y=math.sin(ang) * 3.8, z=47.7)
        s3d.material(m, "steel", color="#1e293b")
        mullions.append(m)

    # Domed red cupola roof & lightning spire
    dome = s3d.at(s3d.dome("cupola", 8.4, 4.2), z=53.1)
    s3d.material(dome, "painted_metal", color="#d13b40", roughness=0.55)

    spire = s3d.at(s3d.cone("spire", d=0.55, h=4.4, d2=0.14), z=57.1)
    s3d.material(spire, "steel", color="#1e293b")

    return s3d.assembly("lighthouse", plinth, *bands, gallery, rail, lantern, *mullions, dome, spire)


# ---------------------------------------------------------------------------
# 8. Modern Coastal Skyscraper (Port Sol City Skyline)
# ---------------------------------------------------------------------------

def build_city_tower():
    # Stepped art-deco/modern curtain-wall tower (normalized to ~40m height, scalable in world.js)
    podium = s3d.box("podium", 16.0, 16.0, 8.0)
    s3d.material(podium, "concrete", color="#cbd5e1", roughness=0.65)

    mid = s3d.at(s3d.box("mid_tower", 13.0, 13.0, 22.0), z=8.0)
    s3d.material(mid, "glass", color="#2a6f97", roughness=0.15, metallic=0.65)

    # Vertical structural mullions on mid tower
    mullions = []
    for side in [-6.55, 6.55]:
        for offset in [-4.0, 0.0, 4.0]:
            m1 = s3d.at(s3d.box(f"mx_{side}_{offset}", 0.45, 0.55, 22.2), x=side, y=offset, z=8.0)
            m2 = s3d.at(s3d.box(f"my_{side}_{offset}", 0.55, 0.45, 22.2), x=offset, y=side, z=8.0)
            s3d.material(m1, "concrete", color="#e2e8f0")
            s3d.material(m2, "concrete", color="#e2e8f0")
            mullions.extend([m1, m2])

    crown = s3d.at(s3d.box("crown", 9.6, 9.6, 8.0), z=30.0)
    s3d.material(crown, "glass", color="#38bdf8", roughness=0.12, metallic=0.72)

    cap = s3d.at(s3d.box("roof_cap", 10.2, 10.2, 1.0), z=38.0)
    s3d.material(cap, "painted_metal", color="#1e354d")

    spire = s3d.at(s3d.cone("spire", d=0.9, h=7.0, d2=0.15), z=39.0)
    s3d.material(spire, "chrome", color="#cbd5e1")

    return s3d.assembly("city_tower", podium, mid, *mullions, crown, cap, spire)


BUILDERS = {
    "pine_tree": (build_pine_tree, 8),
    "sailboat": (build_sailboat, 14),
    "trawler": (build_trawler, 14),
    "coastal_house": (build_coastal_house, 12),
    "hangar": (build_hangar, 16),
    "atc_tower": (build_atc_tower, 16),
    "lighthouse": (build_lighthouse, 16),
    "city_tower": (build_city_tower, 12),
}


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for prop_id, (fn, n_facets) in BUILDERS.items():
        s3d.empty_scene()
        s3d.units("m")
        s3d.facets(n_facets, smooth=True)
        model = fn()
        out_path = OUT_DIR / f"{prop_id}.glb"
        s3d.export(model, str(out_path))
        print(f"[OK] {prop_id}: {out_path.name} ({out_path.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
