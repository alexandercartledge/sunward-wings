# Sunward Wings — Coastal Air Charter

A 3D PC flight game built with **Three.js** and **Vite**, designed for **PC gamepads (Web Gamepad API)** and keyboard flight across a coastal archipelago.

## Highlights

- **7 Unlockable 3D Aircraft & Workshop Upgrades** — Progress from the *Sunbird 172* coastal bush trainer to the *Barnstormer MK-II* biplane, *Pelican Twin-6*, amphibious *Seabreeze* floatplane (lands on water), *Canyon Hawk S-2*, *Skyfire Tanker C-12* firebomber, and *Horizon Viper Jet*, with 4 multi-tier workshop upgrade tracks.
- **7 Distinct Islands & Airfields** — Take off and land across *Harbor Field (KHBF)*, *Lighthouse Island (KLHI)*, *Canyon Mesa (KCMS)*, *Port Sol City (KPSC)*, *Frostpeak Alpine (KFPA)*, *Coral Atoll Resort (KCAR)*, and the *USS Horizon (CVN-7)* aircraft carrier.
- **10-Chapter Career Campaign + Free Flight** — Fly mail runs, urgent chilled-medicine deliveries, search-and-rescue passes, aerial wildfire water drops, volcano & coral atoll photo charters, and carrier certification flights, or explore freely with selectable **Clear / Cloudy / Mist / Squall** weather and a dynamic 24-hour sky cycle.
- **Custom Shaders & Atmosphere** — Depth-aware GLSL ocean with animated shoreline surf and grazing-angle wave smoothing, atmospheric scattering sky dome with scrolling cloud layers, GPU-driven slanted storm rain, sheet lightning & rolling thunder, instanced wind-swaying runway grass, and player-following soft shadows.
- **Tactile Game Menu & Full Controller Support** — Navigate the Title Screen, Pilot's Flight Binder (Dispatch, Hangar, Free Flight, Controls), and in-flight controls entirely with a PC controller or keyboard.
- **Airborne Live Lo-Fi Cockpit Radio** — Stays quiet on menus and the runway, smoothly fades in once airborne while gently ducking engine hum, and fades back out on landing approach.

## Getting Started

```bash
npm install
npm run dev
```

Then open the local URL printed by Vite (default `http://localhost:5173/`).

### Production Build

```bash
npm run build
npm run preview
```

## Controls (Quick Reference)

| Action | Controller (Classic Layout) | Keyboard |
| --- | --- | --- |
| Pitch / Roll | Left Stick | `W` `S` `A` `D` or Arrow Keys |
| Throttle Up / Down | `RT` / `LT` Triggers | `Shift` / `Ctrl` |
| Rudder / Ground Steer | Right Stick `←` / `→` | `Q` / `E` |
| Landing Gear | `Y` (Triangle) | `G` |
| Flaps (`0° / 15° / 30°`) | `X` (Square) | `F` |
| Brakes / Airbrake | Hold `B` (Circle) | Hold `Space` |
| Level Assist / Trim | `A` / D-Pad `↑` `↓` | `T` / `[` `]` |
| Cockpit Radio Station | D-Pad `←` | `N` |
| Smoke Trail & Lights | D-Pad `→` | `L` |
| Camera View | View / `R3` | `C` |
| Pause / Flight Binder | Menu | `Esc` / `P` |
