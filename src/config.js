export const METERS_TO_FEET = 3.28084;
export const MPS_TO_KNOTS = 1.94384;
export const METERS_TO_NM = 0.000539957;

export const AIRCRAFT_CONFIG = {
  maxThrust: 14.8,
  idleThrust: 0.9,
  baseDrag: 0.00275,
  gearDrag: 0.00085,
  flapDrag: [0, 0.00085, 0.0019],
  airbrakeDrag: 0.0036,
  wheelBrakeDecel: 13.5,
  carrierArrestorDecel: 28.0,
  rollRate: 1.85,
  pitchRate: 1.18,
  yawRate: 0.72,
  groundSteerRate: 1.25,
  gravity: 9.81,
  gearHeight: 1.65,
  stallSpeedsMps: [22.5, 18.5, 15.5],
  cruiseSpeedMps: 62,
  maxSpeedMps: 95,
  amphibious: false,
};

/**
 * 7 creative, visually & mechanically distinct aircraft.
 */
export const PLANES = [
  {
    id: 'sunbird',
    name: 'Sunbird 172',
    role: 'Coastal Bush Trainer',
    price: 0,
    engineType: 'prop',
    amphibious: false,
    description:
      'Your uncle’s dependable single-prop island hopper. Forgiving stall speed and rock-steady approaches into tight strips.',
    colors: {
      body: 0xf6f3ea,
      primary: 0xc9353b,
      accent: 0xf4b942,
      dark: 0x1a3047,
    },
    stats: { speedRating: 45, agilityRating: 58, climbRating: 52, shortFieldRating: 85 },
    physics: {
      maxThrust: 14.6,
      baseDrag: 0.00285,
      maxSpeedMps: 76,
      stallSpeedsMps: [21.0, 17.2, 14.2],
      rollRate: 1.75,
      pitchRate: 1.15,
      yawRate: 0.75,
      wheelBrakeDecel: 14.0,
    },
  },
  {
    id: 'biplane',
    name: 'Barnstormer MK-II',
    role: 'Vintage Stunt Biplane',
    price: 140,
    engineType: 'prop',
    amphibious: false,
    description:
      'Double-wing open-cockpit classic with radial nose and interplane struts. Ultra-low stall speed and nimble turns for short mountain strips.',
    colors: {
      body: 0xf2c14e,
      primary: 0xb8332a,
      accent: 0xfff3d1,
      dark: 0x2b2118,
    },
    stats: { speedRating: 52, agilityRating: 94, climbRating: 64, shortFieldRating: 96 },
    physics: {
      maxThrust: 16.0,
      baseDrag: 0.0031,
      maxSpeedMps: 78,
      stallSpeedsMps: [16.5, 13.8, 11.8],
      rollRate: 2.35,
      pitchRate: 1.42,
      yawRate: 0.92,
      wheelBrakeDecel: 15.2,
    },
  },
  {
    id: 'pelican',
    name: 'Pelican Twin-6',
    role: 'All-Weather Twin Commuter',
    price: 220,
    engineType: 'twin',
    amphibious: false,
    description:
      'High-wing twin-prop commuter built for passenger hops to Port Sol City and stormy crosswind runs. Smooth climb and calm stability.',
    colors: {
      body: 0xf2f6f7,
      primary: 0x1f7a8c,
      accent: 0xffb703,
      dark: 0x102a43,
    },
    stats: { speedRating: 66, agilityRating: 55, climbRating: 76, shortFieldRating: 82 },
    physics: {
      maxThrust: 18.6,
      baseDrag: 0.00248,
      maxSpeedMps: 89,
      stallSpeedsMps: [20.2, 16.6, 13.6],
      rollRate: 1.65,
      pitchRate: 1.14,
      yawRate: 0.80,
      wheelBrakeDecel: 15.8,
    },
  },
  {
    id: 'floatplane',
    name: 'Seabreeze Amphibian',
    role: 'Ocean Floatplane',
    price: 310,
    engineType: 'prop',
    amphibious: true,
    description:
      'High-wing bush plane mounted on twin amphibious pontoons—lands safely on BOTH runways and open ocean water! Ideal for Coral Atoll & rescue ops.',
    colors: {
      body: 0xfff8eb,
      primary: 0x0d9488,
      accent: 0xf97316,
      dark: 0x132a3e,
    },
    stats: { speedRating: 62, agilityRating: 66, climbRating: 72, shortFieldRating: 92 },
    physics: {
      maxThrust: 18.0,
      baseDrag: 0.00265,
      maxSpeedMps: 85,
      stallSpeedsMps: [18.2, 15.0, 12.6],
      rollRate: 1.82,
      pitchRate: 1.22,
      yawRate: 0.84,
      wheelBrakeDecel: 15.5,
    },
  },
  {
    id: 'hawk',
    name: 'Canyon Hawk S-2',
    role: 'High-Performance Racer',
    price: 440,
    engineType: 'prop',
    amphibious: false,
    description:
      'Sleek metallic-blue touring sportster with crisp controls and swept tips. Slices across the archipelago in half the time.',
    colors: {
      body: 0xedf4fa,
      primary: 0x1d4ed8,
      accent: 0xf59e0b,
      dark: 0x0f172a,
    },
    stats: { speedRating: 83, agilityRating: 90, climbRating: 84, shortFieldRating: 74 },
    physics: {
      maxThrust: 22.0,
      baseDrag: 0.00222,
      maxSpeedMps: 104,
      stallSpeedsMps: [22.8, 18.8, 15.6],
      rollRate: 2.38,
      pitchRate: 1.44,
      yawRate: 0.88,
      wheelBrakeDecel: 16.4,
    },
  },
  {
    id: 'tanker',
    name: 'Skyfire Tanker C-12',
    role: 'Twin-Boom Firebomber',
    price: 580,
    engineType: 'twin',
    amphibious: false,
    description:
      'Rugged twin-boom aerial firefighter & heavy mountain lifter in rescue-orange livery. Huge wing lift, massive brakes, and steady low-pass handling.',
    colors: {
      body: 0xf7f7f5,
      primary: 0xea580c,
      accent: 0xfacc15,
      dark: 0x1f2937,
    },
    stats: { speedRating: 76, agilityRating: 64, climbRating: 90, shortFieldRating: 90 },
    physics: {
      maxThrust: 24.5,
      baseDrag: 0.00245,
      maxSpeedMps: 98,
      stallSpeedsMps: [18.6, 15.2, 12.6],
      rollRate: 1.72,
      pitchRate: 1.24,
      yawRate: 0.86,
      wheelBrakeDecel: 20.0,
    },
  },
  {
    id: 'viper',
    name: 'Horizon Viper Jet',
    role: 'Twin-Turbofan Express',
    price: 780,
    engineType: 'jet',
    amphibious: false,
    description:
      'Swept-wing twin-tail personal jet with glowing afterburners and carrier-grade airbrakes. Effortless high-altitude climbs and blazing speed.',
    colors: {
      body: 0xdbe3ec,
      primary: 0xb91c1c,
      accent: 0x38bdf8,
      dark: 0x111827,
    },
    stats: { speedRating: 99, agilityRating: 88, climbRating: 98, shortFieldRating: 78 },
    physics: {
      maxThrust: 29.0,
      baseDrag: 0.00192,
      maxSpeedMps: 126,
      stallSpeedsMps: [24.2, 19.8, 16.4],
      rollRate: 2.26,
      pitchRate: 1.38,
      yawRate: 0.85,
      wheelBrakeDecel: 21.0,
    },
  },
];

export const UPGRADES = [
  {
    id: 'engine',
    name: 'Turbocharger & Tuning',
    short: 'Engine',
    maxLevel: 3,
    costs: [65, 145, 260],
    effectText: '+12% thrust & climb per level',
  },
  {
    id: 'wings',
    name: 'High-Lift Wing Kit',
    short: 'Aero Wings',
    maxLevel: 3,
    costs: [60, 130, 230],
    effectText: '-8% stall speed & smoother glide per level',
  },
  {
    id: 'brakes',
    name: 'Carbon Brakes & Struts',
    short: 'Brakes & Gear',
    maxLevel: 3,
    costs: [55, 120, 210],
    effectText: '+20% braking & softer hard-landing tolerance',
  },
  {
    id: 'avionics',
    name: 'Servo Trim & Stabilizer',
    short: 'Flight Servos',
    maxLevel: 3,
    costs: [55, 125, 220],
    effectText: '+12% control authority & storm steadiness',
  },
];

/**
 * Real Live Internet Radio Stations (with automatic fallback streams + built-in offline synth).
 */
export const RADIO_STATIONS = [
  {
    id: 'lofi',
    name: 'Chillhop Lofi FM',
    genre: 'Live Lo-Fi Beats',
    streams: [
      'https://play.ilovemusic.de/ilm_ilovechillhop/mp3-192/',
      'https://ice2.somafm.com/groovesalad-128-mp3',
    ],
    fallbackSynth: 'sunward',
  },
  {
    id: 'groovesalad',
    name: 'SomaFM Groove Salad',
    genre: 'Live Ambient Chill',
    streams: [
      'https://ice2.somafm.com/groovesalad-128-mp3',
      'https://ice4.somafm.com/groovesalad-128-mp3',
    ],
    fallbackSynth: 'sunward',
  },
  {
    id: 'chillsynth',
    name: 'Nightride Chillsynth',
    genre: 'Live Synthwave',
    streams: [
      'https://stream.nightride.fm/chillsynth.m4a',
      'https://stream.nightride.fm/nightride.m4a',
    ],
    fallbackSynth: 'nightwatch',
  },
  {
    id: 'lush',
    name: 'SomaFM Lush Coast',
    genre: 'Live Mellow Vocals',
    streams: [
      'https://ice2.somafm.com/lush-128-mp3',
      'https://ice4.somafm.com/lush-128-mp3',
    ],
    fallbackSynth: 'horizon',
  },
  {
    id: 'off',
    name: 'Radio Off',
    genre: 'Engine & Wind Only',
    streams: [],
    fallbackSynth: null,
  },
];

/**
 * Seven diverse islands & airfields across the expanded Sunward Archipelago.
 */
export const RUNWAYS = [
  {
    id: 'harbor',
    code: 'KHBF',
    name: 'Harbor Field',
    rwyLabel: '09 / 27',
    x: 0,
    z: 0,
    elevation: 4.5,
    headingDeg: 90,
    length: 840,
    width: 44,
    surface: 'asphalt',
    isCarrier: false,
    biome: 'coastal',
    description: 'Home base of Sunward Air Charter. Wide paved strip, hangars, terminal, ATC tower, and waterfront village.',
  },
  {
    id: 'lighthouse',
    code: 'KLHI',
    name: 'Lighthouse Island',
    rwyLabel: '04 / 22',
    x: 2450,
    z: -1950,
    elevation: 6.5,
    headingDeg: 40,
    length: 620,
    width: 34,
    surface: 'asphalt',
    isCarrier: false,
    biome: 'coastal',
    description: 'Breezy maritime outpost with its red-and-white striped lighthouse, keeper’s cottage, and wooden pier.',
  },
  {
    id: 'mesa',
    code: 'KCMS',
    name: 'Canyon Mesa',
    rwyLabel: '18 / 36',
    x: -2300,
    z: -2450,
    elevation: 102,
    headingDeg: 180,
    length: 700,
    width: 36,
    surface: 'dirt-paved',
    isCarrier: false,
    biome: 'desert',
    description: 'High red-sandstone desert plateau 335 ft above the sea with sheer canyon cliffs and frontier clinic.',
  },
  {
    id: 'city',
    code: 'KPSC',
    name: 'Port Sol City',
    rwyLabel: '14 / 32',
    x: 3650,
    z: 950,
    elevation: 7.0,
    headingDeg: 140,
    length: 860,
    width: 44,
    surface: 'asphalt',
    isCarrier: false,
    biome: 'city',
    description: 'Bustling coastal metropolis with gleaming downtown skyscrapers, suspension bridge, and international shoreline runway.',
  },
  {
    id: 'alpine',
    code: 'KFPA',
    name: 'Frostpeak Alpine',
    rwyLabel: '27 / 09',
    x: -3650,
    z: 450,
    elevation: 68,
    headingDeg: 270,
    length: 640,
    width: 34,
    surface: 'snow-paved',
    isCarrier: false,
    biome: 'alpine',
    description: 'Snow-capped mountain valley airstrip (223 ft MSL) ringed by frosted pines, ski-lodge cabins, and jagged glacial peaks.',
  },
  {
    id: 'atoll',
    code: 'KCAR',
    name: 'Coral Atoll Resort',
    rwyLabel: '12 / 30',
    x: -550,
    z: 3650,
    elevation: 3.5,
    headingDeg: 120,
    length: 600,
    width: 34,
    surface: 'asphalt',
    isCarrier: false,
    biome: 'tropical',
    description: 'Sun-drenched coral ring enclosing a glowing turquoise lagoon, swaying palms, and over-water thatched bungalows.',
  },
  {
    id: 'carrier',
    code: 'CVN-7',
    name: 'USS Horizon',
    rwyLabel: 'DECK 36',
    x: 1550,
    z: 2050,
    elevation: 15,
    headingDeg: 0,
    length: 340,
    width: 42,
    surface: 'carrier',
    isCarrier: true,
    biome: 'ocean',
    description: 'Offshore naval aircraft carrier with arrestor cables, Pri-Fly island tower, and night deck floodlights.',
  },
];

// Special story landmark coordinates
export const RESCUE_BOAT_POS = { x: -1250, y: 1.5, z: 1280 };
export const WILDFIRE_POS = { x: -580, y: 84, z: -760 };
export const VOLCANO_POS = { x: -2100, y: 215, z: 1750 };

/**
 * 10-Chapter Coastal Bush-Pilot Career Story with diverse mission mechanics!
 */
export const MISSIONS = [
  {
    id: 'ch1-morning-mail',
    number: 1,
    chapter: 'Chapter 1',
    title: 'Morning Mail to the Point',
    client: 'Marta · Lighthouse Keeper',
    reward: 90,
    timeOfDay: 7.4,
    weather: 'clear',
    timeLimitSec: null,
    route: 'Harbor Field → Lighthouse Island',
    briefing:
      'Your uncle left you the keys to Sunward Air Charter. Marta at Lighthouse Point hasn’t seen mail or fresh coffee beans since Tuesday. Take off from Harbor Field, fly northeast across Sunward Bay, and bring her crate in safely.',
    radioIntro:
      '“Morning, kid! Marta here at Lighthouse Point. Bring those mail sacks over whenever you’re airborne—strip’s clear and the kettle’s on!”',
    radioComplete:
      '“Touchdown! Fresh coffee at last—here’s $90 for your trouble. Stand by, Doc Reyes up on Canyon Mesa is trying to raise you.”',
    startRunway: 'harbor',
    legs: [
      { type: 'land_stop', runwayId: 'lighthouse', label: 'Deliver mail to Lighthouse Island (KLHI)' },
    ],
  },
  {
    id: 'ch2-mesa-medicine',
    number: 2,
    chapter: 'Chapter 2',
    title: 'Chilled Medicine for Canyon Mesa',
    client: 'Dr. Reyes · Mesa Clinic',
    reward: 135,
    timeOfDay: 12.2,
    weather: 'clear',
    timeLimitSec: 215,
    route: 'Lighthouse Island → Canyon Mesa',
    briefing:
      'A hiker on Canyon Mesa needs chilled insulin fast. Depart Lighthouse Island, climb above 450 ft to clear the sandstone cliffs, and land smoothly on Canyon Mesa Strip before the cold-pack warms.',
    radioIntro:
      '“Sunward Charter, this is Dr. Reyes at Canyon Mesa Clinic. We’ve got a patient waiting on that cold-pack—climb high over the cliff wall and bring it straight in!”',
    radioComplete:
      '“Made it with time to spare! The clinic owes you big—wiring $135 now. Looks like Port Sol City has a commuter charter waiting.”',
    startRunway: 'lighthouse',
    legs: [
      { type: 'land_stop', runwayId: 'mesa', label: 'Deliver medicine to Canyon Mesa (KCMS)' },
    ],
  },
  {
    id: 'ch3-city-commuter',
    number: 3,
    chapter: 'Chapter 3',
    title: 'Skyline Express to Port Sol',
    client: 'Mayor Vega · Port Sol City',
    reward: 165,
    timeOfDay: 14.5,
    weather: 'clear',
    timeLimitSec: null,
    route: 'Canyon Mesa → Port Sol City',
    briefing:
      'A geologist at Canyon Mesa needs an express charter over to Port Sol City—the bustling skyscraper skyline on the eastern shore. Fly across the archipelago, skirt the suspension bridge, and touch down on Port Sol Runway 14.',
    radioIntro:
      '“Port Sol Approach to Sunward Charter: welcome to the big city! Watch the downtown towers on your left and line up cleanly for Runway 14.”',
    radioComplete:
      '“Smooth arrival right beside the skyline! $165 fare deposited. Heads up—a coastal rain squall is rolling in from the west.”',
    startRunway: 'mesa',
    legs: [
      { type: 'land_stop', runwayId: 'city', label: 'Land at Port Sol City (KPSC)' },
    ],
  },
  {
    id: 'ch4-squall-transponder',
    number: 4,
    chapter: 'Chapter 4',
    title: 'Radar Parts Through the Squall',
    client: 'Chief Torres · Harbor Tower',
    reward: 190,
    timeOfDay: 15.8,
    weather: 'rain',
    timeLimitSec: null,
    route: 'Port Sol City → Harbor Field',
    briefing:
      'A heavy rain squall knocked out Harbor Tower’s backup radar dish. Haul replacement avionics from Port Sol City back home to Harbor Field through driving rain and crosswinds, following the PAPI lights in.',
    radioIntro:
      '“Harbor Tower to Sunward Charter: visibility’s dropping in the squall. Keep a bit of extra speed on approach and trust the PAPI lights!”',
    radioComplete:
      '“Back in one piece! Tower radar’s coming online—$190 wired. Hold tight, Coast Guard just caught a distress flare at sunset.”',
    startRunway: 'city',
    legs: [
      { type: 'land_stop', runwayId: 'harbor', label: 'Deliver radar parts to Harbor Field (KHBF)' },
    ],
  },
  {
    id: 'ch5-sunset-rescue',
    number: 5,
    chapter: 'Chapter 5',
    title: 'Distress Flare at Sunset',
    client: 'Coast Guard · Sunward Bay',
    reward: 225,
    timeOfDay: 18.2,
    weather: 'cloudy',
    timeLimitSec: null,
    route: 'Harbor Field → Stranded Trawler → Harbor Field',
    briefing:
      'A fishing trawler lost engine power southwest of Harbor Bay and fired a red flare. Depart Harbor Field, pass low (< 600 ft) over the boat to deploy a tracking buoy, then return safely before nightfall.',
    radioIntro:
      '“Coast Guard Dispatch: red flare sighted southwest near the volcano! Pass low over the trawler to drop the beacon buoy, then head home.”',
    radioComplete:
      '“Buoy signal locked—rescue cutter is on its way! $225 rescue bonus paid. Get ready, Forestry just reported smoke on North Ridge!”',
    startRunway: 'harbor',
    legs: [
      {
        type: 'flyover',
        x: RESCUE_BOAT_POS.x,
        y: 65,
        z: RESCUE_BOAT_POS.z,
        radius: 260,
        maxAltFeet: 600,
        label: 'Fly low (< 600 ft) over the stranded trawler to drop rescue buoy',
        markerLabel: 'SOS Flare · Trawler',
        completeRadio: '“Buoy away! Signal confirmed—great pass! Return to Harbor Field and land safely.”',
      },
      { type: 'land_stop', runwayId: 'harbor', label: 'Return and land at Harbor Field (KHBF)' },
    ],
  },
  {
    id: 'ch6-wildfire-bomber',
    number: 6,
    chapter: 'Chapter 6',
    title: 'Wildfire Water Drop',
    client: 'Ranger Cole · Forestry Service',
    reward: 270,
    timeOfDay: 16.4,
    weather: 'cloudy',
    timeLimitSec: null,
    route: 'Harbor Field → 2 Fire Passes on North Ridge → Harbor Field',
    briefing:
      'Lightning sparked a brushfire on the pine ridge northwest of Harbor Field! Your plane is loaded with fire-retardant water. Make TWO low passes (< 550 ft) directly over the burning ridge to douse the flames, then land back at Harbor Field.',
    radioIntro:
      '“Ranger Cole on Fire Tac-1: smoke column’s right behind Harbor Island! Drop below 550 ft and hit the flames with two clean retardant passes!”',
    radioComplete:
      '“Fire’s out—you saved the whole timber ridge! Forestry’s sending $270 right away. Fancy a tropical trip next?”',
    startRunway: 'harbor',
    legs: [
      {
        type: 'water_drop',
        x: WILDFIRE_POS.x,
        y: WILDFIRE_POS.y + 40,
        z: WILDFIRE_POS.z,
        radius: 210,
        maxAltFeet: 580,
        label: 'Water Drop 1/2: Fly low (< 580 ft) over the North Ridge wildfire',
        markerLabel: 'Wildfire · Pass 1/2',
        completeRadio: '“Direct hit! Flames knocked back halfway—circle around for one more retardant pass!”',
      },
      {
        type: 'water_drop',
        x: WILDFIRE_POS.x,
        y: WILDFIRE_POS.y + 40,
        z: WILDFIRE_POS.z,
        radius: 210,
        maxAltFeet: 580,
        label: 'Water Drop 2/2: Swing back over the ridge to extinguish the fire',
        markerLabel: 'Wildfire · Pass 2/2',
        completeRadio: '“Bullseye! Blaze is completely out! Great flying—cleared to land back at Harbor Field.”',
      },
      { type: 'land_stop', runwayId: 'harbor', label: 'Return and land at Harbor Field (KHBF)' },
    ],
  },
  {
    id: 'ch7-volcano-coral-photo',
    number: 7,
    chapter: 'Chapter 7',
    title: 'Volcano & Coral Atoll Photo Charter',
    client: 'Elena · Travel Magazine',
    reward: 295,
    timeOfDay: 10.8,
    weather: 'clear',
    timeLimitSec: null,
    route: 'Harbor Field → Volcano Caldera → Coral Atoll Resort',
    briefing:
      'Travel photographer Elena booked a scenic tour! Depart Harbor Field, swing right past the smoking southwest Volcano Caldera (< 1,400 ft) for her cover shot, then fly south to land at the turquoise Coral Atoll Resort.',
    radioIntro:
      '“Elena in the passenger seat! Take us right by the volcanic crater for the magazine cover, then let’s head down to Coral Atoll Resort!”',
    radioComplete:
      '“Those shots of the crater and turquoise lagoon are incredible! Here’s $295—enjoy the palm breeze before your mountain call.”',
    startRunway: 'harbor',
    legs: [
      {
        type: 'photo_pass',
        x: VOLCANO_POS.x,
        y: VOLCANO_POS.y + 80,
        z: VOLCANO_POS.z,
        radius: 360,
        maxAltFeet: 1500,
        label: 'Fly past the smoking Volcano Caldera (< 1,500 ft) for aerial photos',
        markerLabel: 'Photo Target · Volcano',
        completeRadio: '“Got the cover shot! Stunning view—now point us southeast toward Coral Atoll Resort!”',
      },
      { type: 'land_stop', runwayId: 'atoll', label: 'Land at Coral Atoll Resort (KCAR)' },
    ],
  },
  {
    id: 'ch8-alpine-relief',
    number: 8,
    chapter: 'Chapter 8',
    title: 'Alpine Avalanche Relief',
    client: 'Warden Novak · Frostpeak Lodge',
    reward: 340,
    timeOfDay: 13.5,
    weather: 'mist',
    timeLimitSec: null,
    route: 'Coral Atoll → Frostpeak Alpine',
    briefing:
      'Heavy snow closed the mountain road to Frostpeak Alpine Lodge in the far west. Depart sunny Coral Atoll, climb northwest into the misty snowy peaks, and bring emergency supplies smoothly onto the elevated Frostpeak strip.',
    radioIntro:
      '“Frostpeak Lodge to Sunward Charter: mountain mist is hugging the valley. Climb high over the outer peaks and line up cleanly with Runway 27!”',
    radioComplete:
      '“Warm blankets and radios unloaded—you’re a lifesaver! $340 transferred. Navy Air Boss just sent a midnight request from Port Sol.”',
    startRunway: 'atoll',
    legs: [
      { type: 'land_stop', runwayId: 'alpine', label: 'Deliver relief supplies to Frostpeak Alpine (KFPA)' },
    ],
  },
  {
    id: 'ch9-night-carrier',
    number: 9,
    chapter: 'Chapter 9',
    title: 'Midnight Express to USS Horizon',
    client: 'Air Boss · USS Horizon',
    reward: 390,
    timeOfDay: 22.8,
    weather: 'clear',
    timeLimitSec: null,
    route: 'Port Sol City (Night) → USS Horizon',
    briefing:
      'Take off from neon-lit Port Sol City under a starry midnight sky, turn southwest out over the dark ocean toward USS Horizon’s glowing floodlights, deploy full 30° flaps and gear, and catch the arrestor wire on Deck 36.',
    radioIntro:
      '“Horizon Air Boss to Sunward Charter: depart past the Port Sol skyline and follow our deck floodlights in. Call the ball and catch the wire!”',
    radioComplete:
      '“Three-wire night catch! Best civilian stick on the coast—$390 wired. Get some shut-eye, tomorrow’s the Archipelago Sky Festival!”',
    startRunway: 'city',
    legs: [
      { type: 'land_stop', runwayId: 'carrier', label: 'Stick a night landing on USS Horizon (CVN-7)' },
    ],
  },
  {
    id: 'ch10-sky-festival-finale',
    number: 10,
    chapter: 'Chapter 10',
    title: 'Archipelago Sky Festival Finale',
    client: 'Inspector Lin · Aviation Board',
    reward: 520,
    timeOfDay: 6.3,
    weather: 'clear',
    timeLimitSec: null,
    route: 'USS Horizon → Port Sol Flyby → Coral Atoll → Frostpeak Alpine',
    briefing:
      'Grand certification finale! Launch off USS Horizon at golden sunrise, perform a celebratory low skyline flyby past Port Sol City, touch down at Coral Atoll Resort, and bring Inspector Lin home to Frostpeak Alpine!',
    radioIntro:
      '“Inspector Lin aboard! Launch off the carrier, give Port Sol City a sunrise flyby salute, touch down at Coral Atoll, then climb up to Frostpeak!”',
    radioComplete:
      '“Legend of the archipelago! Sunward Air Charter is officially certified across every island—$520 grand prize awarded!”',
    startRunway: 'carrier',
    legs: [
      {
        type: 'photo_pass',
        x: 3560,
        y: 130,
        z: 1020,
        radius: 380,
        maxAltFeet: 950,
        label: 'Perform a sunrise festival flyby over Port Sol City (< 950 ft)',
        markerLabel: 'Festival Flyby · Port Sol',
        completeRadio: '“The whole waterfront is cheering! Now swing southwest for a touch-and-go at Coral Atoll!”',
      },
      {
        type: 'touchdown',
        runwayId: 'atoll',
        label: 'Touch down at Coral Atoll Resort (KCAR)',
        completeRadio: '“Textbook tropical touchdown! Now power up for the final leg to Frostpeak Alpine!”',
      },
      {
        type: 'land_stop',
        runwayId: 'alpine',
        label: 'Deliver Inspector Lin to Frostpeak Alpine (KFPA)',
      },
    ],
  },
];

export const DEFAULT_SETTINGS = {
  layout: 'classic',
  invertPitch: true,
  deadzone: 0.1,
  sensitivity: 1.0,
  autoCoord: true,
  muted: false,
  radioStation: 'lofi',
  autoNextMission: true,
  timeCycleFreeFlight: true,
  freeFlightWeather: 'clear',
  graphicsQuality: 'balanced',
};

export function getRunwayById(id) {
  return RUNWAYS.find((r) => r.id === id) || RUNWAYS[0];
}

export function getPlaneById(id) {
  return PLANES.find((p) => p.id === id) || PLANES[0];
}

export function getRunwaySpawn(runway) {
  const rad = (runway.headingDeg * Math.PI) / 180;
  const fwdX = Math.sin(rad);
  const fwdZ = -Math.cos(rad);
  const backDist = runway.length * 0.42;
  return {
    x: runway.x - fwdX * backDist,
    y: runway.elevation + AIRCRAFT_CONFIG.gearHeight,
    z: runway.z - fwdZ * backDist,
    headingDeg: runway.headingDeg,
  };
}
