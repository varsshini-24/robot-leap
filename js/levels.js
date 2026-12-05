/* ==========================================================================
   Robot Leap (G0045) - Level Definitions & Endless Mode Generator
   Logical Canvas Size: 960 x 540
   All coordinates are editable right here for quick tuning.
   ========================================================================== */

(function (global) {
  "use strict";

  const STAGE_WIDTH = 960;
  const STAGE_HEIGHT = 540;

  /**
   * Five handcrafted campaign chambers.
   * Each level fits within a single 960x540 screen.
   */
  const CAMPAIGN_LEVELS = [
    // ----------------------------------------------------------------------
    // LEVEL 1: Training Bay
    // Teaches low, medium, and high charge jumps in a safe practice bay.
    // ----------------------------------------------------------------------
    {
      id: 1,
      name: "1. Training Bay",
      subtitle: "Charge-Jump Calibration",
      description: "Practice low, medium, and high jump charges.",
      spawn: { x: 64, y: 424 },
      showTutorialHint: true,
      labels: [
        { x: 114, y: 446, text: "SAFE ZONE" },
        { x: 315, y: 426, text: "LOW" },
        { x: 485, y: 396, text: "MED" },
        { x: 295, y: 170, text: "BONUS" },
        { x: 612, y: 166, text: "HIGH" }
      ],
      platforms: [
        // Safe practice starting bay
        { x: 24, y: 460, w: 180, h: 28 },
        // Low-charge hop
        { x: 260, y: 440, w: 110, h: 24 },
        // Low-to-medium jump
        { x: 425, y: 410, w: 120, h: 24 },
        // Medium jump
        { x: 675, y: 385, w: 130, h: 24 },
        // Mid-air turnback ledge
        { x: 425, y: 280, w: 110, h: 24 },
        // Optional higher bonus platform (high charge)
        { x: 240, y: 185, w: 110, h: 22 },
        // Step toward exit (high enough to leave P4 -> P5 arc completely clear)
        { x: 565, y: 180, w: 95, h: 24 },
        // Clearly visible exit platform
        { x: 785, y: 155, w: 140, h: 28 }
      ],
      movingPlatforms: [],
      patrolHazards: [],
      switchHazards: [],
      batteries: [
        { id: "l1_b1", x: 315, y: 406 },
        { id: "l1_b2", x: 715, y: 350 },
        { id: "l1_b3", x: 295, y: 150 } // Optional high-platform battery
      ],
      exit: { x: 862, y: 103, w: 38, h: 52 }
    },

    // ----------------------------------------------------------------------
    // LEVEL 2: Conveyor Room
    // Introduces a moving shuttle platform and a patrolling spark drone,
    // with safe observation spots before each timing section.
    // ----------------------------------------------------------------------
    {
      id: 2,
      name: "2. Conveyor Room",
      subtitle: "Moving Shuttle & Patrol Drone",
      description: "Time your jumps with moving platforms and patrols.",
      spawn: { x: 56, y: 428 },
      showTutorialHint: false,
      labels: [
        { x: 268, y: 402, text: "OBSERVE" },
        { x: 820, y: 231, text: "OBSERVE" }
      ],
      platforms: [
        // Start platform
        { x: 24, y: 464, w: 115, h: 26 },
        // Safe observation deck before moving shuttle
        { x: 195, y: 415, w: 145, h: 26 },
        // Bonus high perch reachable by timing shuttle release
        { x: 520, y: 255, w: 95, h: 20 },
        // Landing deck after shuttle
        { x: 745, y: 345, w: 185, h: 26 },
        // Safe observation perch before patrolling drone (clear of shuttle landing arc)
        { x: 765, y: 245, w: 110, h: 24 },
        // Wide conveyor bridge patrolled by hazard
        { x: 365, y: 225, w: 320, h: 24 },
        // Exit platform (upper left)
        { x: 108, y: 145, w: 155, h: 28 }
      ],
      movingPlatforms: [
        {
          x: 390,
          y: 375,
          w: 105,
          h: 20,
          xMin: 390,
          xMax: 575,
          speed: 92,
          pauseTime: 0.4
        }
      ],
      patrolHazards: [
        {
          x: 410,
          y: 199,
          w: 30,
          h: 26,
          xMin: 400,
          xMax: 615,
          speed: 110
        }
      ],
      switchHazards: [],
      batteries: [
        { id: "l2_b1", x: 567, y: 220 }, // Reward for timing jump off moving platform
        { id: "l2_b2", x: 525, y: 162 }, // Above patrol path
        { id: "l2_b3", x: 825, y: 310 }
      ],
      exit: { x: 145, y: 93, w: 38, h: 52 }
    },

    // ----------------------------------------------------------------------
    // LEVEL 3: Core Chamber
    // Combines varied heights, a switching hazard with warning cue,
    // a safe observation perch before the hazard, a halfway checkpoint,
    // and a final long jump.
    // ----------------------------------------------------------------------
    {
      id: 3,
      name: "3. Core Chamber",
      subtitle: "Pulse Emitter & Final Leap",
      description: "Read hazard warnings, rest halfway, and clear the long gap.",
      spawn: { x: 54, y: 434 },
      showTutorialHint: false,
      labels: [
        { x: 395, y: 344, text: "OBSERVE" },
        { x: 768, y: 270, text: "SAFE REST" },
        { x: 240, y: 166, text: "LONG JUMP" }
      ],
      platforms: [
        // Start platform
        { x: 24, y: 470, w: 120, h: 26 },
        // Low-mid step
        { x: 195, y: 400, w: 95, h: 24 },
        // Safe observation perch before the switching hazard
        { x: 345, y: 305, w: 100, h: 24 },
        // Platform holding the switching plasma emitter
        { x: 500, y: 365, w: 135, h: 24 },
        // Halfway safe resting platform (acts as respawn checkpoint)
        { x: 695, y: 295, w: 145, h: 26, isCheckpoint: true },
        // Upper right step
        { x: 515, y: 190, w: 110, h: 24 },
        // Launch pad for the final long jump
        { x: 310, y: 180, w: 110, h: 24 },
        // Final exit platform across the wide gap
        { x: 35, y: 165, w: 120, h: 28 }
      ],
      movingPlatforms: [],
      patrolHazards: [],
      switchHazards: [
        {
          x: 525,
          y: 343,
          w: 85,
          h: 22,
          offDuration: 1.6,
          warnDuration: 0.9,
          onDuration: 1.3
        }
      ],
      batteries: [
        { id: "l3_b1", x: 395, y: 270 },
        { id: "l3_b2", x: 570, y: 155 },
        { id: "l3_b3", x: 365, y: 145 }
      ],
      exit: { x: 68, y: 113, w: 38, h: 52 }
    },

    // ----------------------------------------------------------------------
    // LEVEL 4: Assembly Line
    // Practice boarding a moving shuttle safely, then combine shuttle timing
    // with a patrolling drone, with a halfway checkpoint and optional side battery.
    // ----------------------------------------------------------------------
    {
      id: 4,
      name: "4. Assembly Line",
      subtitle: "Shuttles & Factory Drone",
      description: "Practice shuttle boarding, then time crossings past a drone.",
      spawn: { x: 54, y: 429 },
      showTutorialHint: false,
      labels: [
        { x: 250, y: 401, text: "BOARD HERE" },
        { x: 880, y: 246, text: "BONUS" }
      ],
      platforms: [
        // Start platform
        { x: 24, y: 465, w: 120, h: 26 },
        // Safe practice ledge for boarding the first shuttle
        { x: 190, y: 415, w: 120, h: 24 },
        // Halfway checkpoint platform (clear sky overhead)
        { x: 660, y: 345, w: 140, h: 26, isCheckpoint: true },
        // Optional side platform holding bonus battery
        { x: 830, y: 260, w: 100, h: 22 },
        // Upper factory bridge patrolled by spark drone
        { x: 185, y: 205, w: 265, h: 24 },
        // Exit platform (upper left)
        { x: 30, y: 140, w: 110, h: 28 }
      ],
      movingPlatforms: [
        // Practice shuttle (no drone nearby)
        {
          x: 360,
          y: 380,
          w: 100,
          h: 20,
          xMin: 360,
          xMax: 485,
          speed: 88,
          pauseTime: 0.4
        },
        // Upper shuttle feeding into the patrolled factory bridge (stays clear of checkpoint)
        {
          x: 550,
          y: 250,
          w: 95,
          h: 20,
          xMin: 485,
          xMax: 550,
          speed: 90,
          pauseTime: 0.4
        }
      ],
      patrolHazards: [
        {
          x: 245,
          y: 179,
          w: 30,
          h: 26,
          xMin: 225,
          xMax: 385,
          speed: 112
        }
      ],
      switchHazards: [],
      batteries: [
        { id: "l4_b1", x: 730, y: 310 },
        { id: "l4_b2", x: 880, y: 225 }, // Optional battery on side platform
        { id: "l4_b3", x: 318, y: 145 }
      ],
      exit: { x: 56, y: 88, w: 38, h: 52 }
    },

    // ----------------------------------------------------------------------
    // LEVEL 5: Launch Bay
    // Hangar finale: short jump under a low beam, checkpoint, moving-platform
    // crossing, and a final charged leap to the escape hatch.
    // ----------------------------------------------------------------------
    {
      id: 5,
      name: "5. Launch Bay",
      subtitle: "Low Beam & Escape Hatch",
      description: "Hop under the gantry beam, cross the shuttle, and reach the hatch.",
      spawn: { x: 54, y: 419 },
      showTutorialHint: false,
      labels: [
        { x: 197, y: 303, text: "LOW BEAM" },
        { x: 180, y: 438, text: "SHORT HOP" },
        { x: 205, y: 152, text: "FINAL LEAP" }
      ],
      platforms: [
        // Start platform
        { x: 24, y: 455, w: 120, h: 26 },
        // Solid low overhead beam (encourages a controlled short jump underneath)
        { x: 135, y: 315, w: 125, h: 32 },
        // Landing platform after passing under the low beam
        { x: 210, y: 455, w: 130, h: 26 },
        // Step up toward checkpoint
        { x: 415, y: 385, w: 110, h: 24 },
        // Checkpoint before final crossing sequence
        { x: 615, y: 315, w: 140, h: 26, isCheckpoint: true },
        // Final launch deck before the charged leap
        { x: 270, y: 195, w: 95, h: 24 },
        // Escape hatch platform
        { x: 30, y: 165, w: 105, h: 28 }
      ],
      movingPlatforms: [
        {
          x: 505,
          y: 245,
          w: 100,
          h: 20,
          xMin: 405,
          xMax: 505,
          speed: 96,
          pauseTime: 0.38
        }
      ],
      patrolHazards: [],
      switchHazards: [],
      batteries: [
        { id: "l5_b1", x: 275, y: 420 },
        { id: "l5_b2", x: 462, y: 185 },
        { id: "l5_b3", x: 318, y: 160 }
      ],
      exit: { x: 52, y: 113, w: 42, h: 52 }
    },

    // ----------------------------------------------------------------------
    // LEVEL 6: Rooftop Relay
    // Exterior continuation beyond Level 5's escape hatch: rainy skyline,
    // blinking relay antennas, a short jump under an overhang, and a final
    // full-charge jump across a wide rooftop gap.
    // ----------------------------------------------------------------------
    {
      id: 6,
      name: "6. Rooftop Relay",
      subtitle: "Overhang & Wide Rooftop Gap",
      description: "Slip under the rooftop overhang, then unleash a full-charge leap.",
      spawn: { x: 54, y: 419 },
      showTutorialHint: false,
      labels: [
        { x: 203, y: 306, text: "OVERHANG" },
        { x: 175, y: 438, text: "SHORT HOP" },
        { x: 740, y: 315, text: "FULL CHARGE" }
      ],
      platforms: [
        // Start rooftop outside the escape hatch
        { x: 24, y: 455, w: 120, h: 26 },
        // Low overhead duct overhang (short hop passes cleanly underneath)
        { x: 138, y: 318, w: 130, h: 30 },
        // Post-overhang roof deck
        { x: 205, y: 455, w: 130, h: 26 },
        // Mid relay roof step
        { x: 380, y: 375, w: 105, h: 24 },
        // Checkpoint & launch roof before the wide gap
        { x: 520, y: 285, w: 120, h: 24, isCheckpoint: true },
        // Far relay tower roof across the wide full-charge gap
        { x: 840, y: 270, w: 100, h: 28 }
      ],
      movingPlatforms: [],
      patrolHazards: [],
      switchHazards: [],
      batteries: [
        { id: "l6_b1", x: 270, y: 420 },
        { id: "l6_b2", x: 432, y: 340 },
        { id: "l6_b3", x: 740, y: 195 }
      ],
      exit: { x: 874, y: 218, w: 38, h: 52 }
    },

    // ----------------------------------------------------------------------
    // LEVEL 7: Sky Freight
    // Suspended cargo yard: board a predictable vertical freight lift from a
    // safe ledge, hop onto the cargo deck, grab an optional side battery, and
    // cross from the checkpoint to the far cargo tower.
    // ----------------------------------------------------------------------
    {
      id: 7,
      name: "7. Sky Freight",
      subtitle: "Vertical Lift & Cargo Yard",
      description: "Ride the vertical lift to the cargo deck, then clear the final crossing.",
      spawn: { x: 55, y: 424 },
      showTutorialHint: false,
      labels: [
        { x: 268, y: 192, text: "CARGO LIFT" },
        { x: 438, y: 211, text: "CARGO DECK" },
        { x: 617, y: 176, text: "BONUS" },
        { x: 755, y: 300, text: "FINAL CROSSING" }
      ],
      platforms: [
        // Safe boarding ledge next to the vertical lift
        { x: 24, y: 460, w: 150, h: 26 },
        // Upper cargo deck reachable from the top of the lift cycle
        { x: 365, y: 225, w: 145, h: 26 },
        // Optional side cargo perch holding a bonus battery
        { x: 565, y: 140, w: 105, h: 22 },
        // Checkpoint before the final crossing
        { x: 525, y: 345, w: 165, h: 26, isCheckpoint: true },
        // Exit cargo tower
        { x: 820, y: 245, w: 115, h: 28 }
      ],
      movingPlatforms: [
        // Predictable vertical freight lift pausing cleanly at top and bottom
        {
          x: 220,
          y: 440,
          w: 96,
          h: 20,
          yMin: 215,
          yMax: 440,
          speed: 78,
          pauseTime: 0.75
        }
      ],
      patrolHazards: [],
      switchHazards: [],
      batteries: [
        { id: "l7_b1", x: 438, y: 190 },
        { id: "l7_b2", x: 617, y: 105 }, // Optional battery on side platform
        { id: "l7_b3", x: 755, y: 185 }
      ],
      exit: { x: 862, y: 193, w: 38, h: 52 }
    },

    // ----------------------------------------------------------------------
    // LEVEL 8: Extraction Point
    // Shuttle landing pad finale: checkpoint before the final sequence,
    // combining a moving platform, a timed hazard, and a final charged jump
    // onto the extraction shuttle pad.
    // ----------------------------------------------------------------------
    {
      id: 8,
      name: "8. Extraction Point",
      subtitle: "Shuttle Landing Pad",
      description: "Cross the shuttle and timed hazard, then leap into the extraction ship.",
      spawn: { x: 54, y: 434 },
      showTutorialHint: false,
      labels: [
        { x: 840, y: 306, text: "WATCH CYCLE" },
        { x: 438, y: 206, text: "FULL CHARGE" }
      ],
      platforms: [
        // Start pad
        { x: 24, y: 470, w: 115, h: 26 },
        // Warm-up step
        { x: 185, y: 415, w: 95, h: 24 },
        // Checkpoint before the final extraction sequence
        { x: 330, y: 375, w: 135, h: 26, isCheckpoint: true },
        // Timed hazard deck
        { x: 765, y: 265, w: 150, h: 24 },
        // Upper launch ledge for the final charged jump to the shuttle
        { x: 525, y: 185, w: 115, h: 24 },
        // Shuttle landing pad (upper left)
        { x: 45, y: 175, w: 305, h: 30 }
      ],
      movingPlatforms: [
        {
          x: 515,
          y: 315,
          w: 95,
          h: 20,
          xMin: 510,
          xMax: 615,
          speed: 95,
          pauseTime: 0.4
        }
      ],
      patrolHazards: [],
      switchHazards: [
        {
          x: 802,
          y: 243,
          w: 76,
          h: 22,
          offDuration: 1.5,
          warnDuration: 0.85,
          onDuration: 1.25
        }
      ],
      batteries: [
        { id: "l8_b1", x: 232, y: 380 },
        { id: "l8_b2", x: 840, y: 210 },
        { id: "l8_b3", x: 438, y: 115 }
      ],
      exit: { x: 102, y: 118, w: 66, h: 57 }
    },

    // ----------------------------------------------------------------------
    // LEVEL 9: Orbital Dock
    // Continuation inside an orbital cargo bay overlooking Earth:
    // safe boarding ledge, predictable vertical cargo lift, optional side
    // battery, checkpoint before the final crossing, and airlock exit.
    // ----------------------------------------------------------------------
    {
      id: 9,
      name: "9. Orbital Dock",
      subtitle: "Orbital Cargo Bay",
      description: "Ride the orbital cargo lift and cross the bay above Earth.",
      spawn: { x: 54, y: 419 },
      showTutorialHint: false,
      labels: [
        { x: 245, y: 391, text: "BOARD LIFT" },
        { x: 230, y: 190, text: "BONUS" },
        { x: 403, y: 162, text: "CARGO LIFT" },
        { x: 728, y: 280, text: "FINAL CROSSING" }
      ],
      platforms: [
        // Arrival deck beside docked shuttle airlock
        { x: 24, y: 455, w: 120, h: 26 },
        // Safe boarding ledge facing the vertical cargo lift
        { x: 185, y: 405, w: 120, h: 24 },
        // Optional side cargo platform holding bonus battery
        { x: 175, y: 155, w: 110, h: 22 },
        // Checkpoint before the final orbital bay crossing
        { x: 505, y: 265, w: 135, h: 26, isCheckpoint: true },
        // Airlock exit deck across the bay gap
        { x: 815, y: 245, w: 115, h: 28 }
      ],
      movingPlatforms: [
        // Predictable vertical cargo lift pausing cleanly at top and bottom
        {
          x: 355,
          y: 390,
          w: 96,
          h: 20,
          yMin: 185,
          yMax: 390,
          speed: 76,
          pauseTime: 0.75
        }
      ],
      patrolHazards: [],
      switchHazards: [],
      batteries: [
        { id: "l9_b1", x: 230, y: 120 }, // Optional side battery
        { id: "l9_b2", x: 572, y: 230 },
        { id: "l9_b3", x: 728, y: 160 }
      ],
      exit: { x: 865, y: 193, w: 38, h: 52 }
    },

    // ----------------------------------------------------------------------
    // LEVEL 10: Beacon Station
    // Exterior station finale: moving platform, safe ledge to watch the
    // timed hazard cycle, checkpoint before the final sequence, and a
    // full-charge jump to the rescue beacon.
    // ----------------------------------------------------------------------
    {
      id: 10,
      name: "10. Beacon Station",
      subtitle: "Outer Station Rescue Beacon",
      description: "Cross the exterior array, time the hazard, and fire the rescue beacon.",
      spawn: { x: 54, y: 429 },
      showTutorialHint: false,
      labels: [
        { x: 487, y: 396, text: "OBSERVE" },
        { x: 663, y: 348, text: "WATCH CYCLE" },
        { x: 440, y: 215, text: "FULL CHARGE" }
      ],
      platforms: [
        // Exterior catwalk start
        { x: 24, y: 465, w: 115, h: 26 },
        // Safe observation ledge before the timed hazard
        { x: 430, y: 365, w: 115, h: 24 },
        // Timed hazard deck
        { x: 590, y: 315, w: 145, h: 24 },
        // Checkpoint before the final sequence
        { x: 785, y: 255, w: 140, h: 26, isCheckpoint: true },
        // Upper launch deck for final full-charge jump
        { x: 530, y: 195, w: 115, h: 24 },
        // Rescue beacon station platform
        { x: 45, y: 185, w: 305, h: 30 }
      ],
      movingPlatforms: [
        {
          x: 180,
          y: 410,
          w: 95,
          h: 20,
          xMin: 175,
          xMax: 295,
          speed: 92,
          pauseTime: 0.4
        }
      ],
      patrolHazards: [],
      switchHazards: [
        {
          x: 625,
          y: 293,
          w: 76,
          h: 22,
          offDuration: 1.5,
          warnDuration: 0.85,
          onDuration: 1.25
        }
      ],
      batteries: [
        { id: "l10_b1", x: 487, y: 330 },
        { id: "l10_b2", x: 663, y: 260 },
        { id: "l10_b3", x: 440, y: 120 }
      ],
      exit: { x: 96, y: 113, w: 48, h: 72 }
    }
  ];

  /**
   * Tested single-screen room templates for Endless Mode.
   * Each template is guaranteed beatable; difficulty scales gaps/timing gently
   * within strict bounds as roomNumber increases.
   */
  const ENDLESS_TEMPLATES = [
    // Template A: Ascending Staircase with Patrol Bridge
    function buildTemplateA(roomNum, diff) {
      const gapBoost = Math.round(diff * 18);
      const patrolSpeed = Math.round(95 + diff * 50);
      return {
        spawn: { x: 54, y: 428 },
        platforms: [
          { x: 24, y: 464, w: 130, h: 26 },
          { x: 210 + gapBoost, y: 405, w: 115, h: 24 },
          { x: 390 + gapBoost, y: 340, w: 120, h: 24 },
          { x: 560, y: 260, w: 230, h: 24 },
          { x: 815, y: 175, w: 120, h: 28 }
        ],
        movingPlatforms: [],
        patrolHazards: [
          {
            x: 610,
            y: 234,
            w: 30,
            h: 26,
            xMin: 595,
            xMax: 730,
            speed: patrolSpeed
          }
        ],
        switchHazards: [],
        batteries: [
          { id: `e${roomNum}_b1`, x: 265 + gapBoost, y: 370 },
          { id: `e${roomNum}_b2`, x: 675, y: 195 }
        ],
        exit: { x: 860, y: 123, w: 38, h: 52 }
      };
    },

    // Template B: Shuttle Crossing + Switching Pad
    function buildTemplateB(roomNum, diff) {
      const shuttleSpeed = Math.round(85 + diff * 48);
      const offDur = Number((1.65 - diff * 0.4).toFixed(2));
      return {
        spawn: { x: 54, y: 414 },
        platforms: [
          { x: 24, y: 450, w: 140, h: 26 },
          { x: 470, y: 365, w: 150, h: 24 },
          { x: 685, y: 295, w: 115, h: 24 },
          { x: 815, y: 205, w: 120, h: 28 }
        ],
        movingPlatforms: [
          {
            x: 200,
            y: 410,
            w: 105,
            h: 20,
            xMin: 195,
            xMax: 335,
            speed: shuttleSpeed,
            pauseTime: 0.35
          }
        ],
        patrolHazards: [],
        switchHazards: [
          {
            x: 500,
            y: 343,
            w: 90,
            h: 22,
            offDuration: offDur,
            warnDuration: 0.85,
            onDuration: 1.25
          }
        ],
        batteries: [
          { id: `e${roomNum}_b1`, x: 315, y: 315 },
          { id: `e${roomNum}_b2`, x: 742, y: 260 }
        ],
        exit: { x: 860, y: 153, w: 38, h: 52 }
      };
    },

    // Template C: Zig-Zag Climb with Right-to-Left Exit
    function buildTemplateC(roomNum, diff) {
      const gapBoost = Math.round(diff * 16);
      const offDur = Number((1.6 - diff * 0.35).toFixed(2));
      return {
        spawn: { x: 58, y: 430 },
        platforms: [
          { x: 24, y: 466, w: 135, h: 26 },
          { x: 235 + gapBoost, y: 410, w: 125, h: 24 },
          { x: 455 + gapBoost, y: 350, w: 130, h: 24 },
          { x: 675, y: 270, w: 140, h: 24, isCheckpoint: true },
          { x: 450, y: 195, w: 135, h: 24 },
          { x: 200 - gapBoost, y: 165, w: 135, h: 28 }
        ],
        movingPlatforms: [],
        patrolHazards: [],
        switchHazards: [
          {
            x: 478 + gapBoost,
            y: 328,
            w: 84,
            h: 22,
            offDuration: offDur,
            warnDuration: 0.85,
            onDuration: 1.2
          }
        ],
        batteries: [
          { id: `e${roomNum}_b1`, x: 295 + gapBoost, y: 375 },
          { id: `e${roomNum}_b2`, x: 515, y: 158 }
        ],
        exit: { x: 242 - gapBoost, y: 113, w: 38, h: 52 }
      };
    },

    // Template D: Twin Shuttles & High Drone Bridge
    function buildTemplateD(roomNum, diff) {
      const shuttleSpeed = Math.round(80 + diff * 45);
      const patrolSpeed = Math.round(90 + diff * 48);
      return {
        spawn: { x: 54, y: 414 },
        platforms: [
          { x: 24, y: 450, w: 130, h: 26 },
          { x: 355, y: 370, w: 110, h: 24 },
          { x: 675, y: 315, w: 130, h: 24 },
          { x: 365, y: 200, w: 260, h: 24 },
          { x: 110, y: 150, w: 145, h: 28 }
        ],
        movingPlatforms: [
          {
            x: 185,
            y: 410,
            w: 95,
            h: 20,
            xMin: 180,
            xMax: 245,
            speed: shuttleSpeed,
            pauseTime: 0.35
          },
          {
            x: 500,
            y: 345,
            w: 95,
            h: 20,
            xMin: 495,
            xMax: 565,
            speed: shuttleSpeed,
            pauseTime: 0.35
          }
        ],
        patrolHazards: [
          {
            x: 410,
            y: 174,
            w: 30,
            h: 26,
            xMin: 385,
            xMax: 580,
            speed: patrolSpeed
          }
        ],
        switchHazards: [],
        batteries: [
          { id: `e${roomNum}_b1`, x: 410, y: 335 },
          { id: `e${roomNum}_b2`, x: 495, y: 140 }
        ],
        exit: { x: 155, y: 98, w: 38, h: 52 }
      };
    },

    // Template E: Center Tower Ascent
    function buildTemplateE(roomNum, diff) {
      const gapBoost = Math.round(diff * 15);
      const patrolSpeed = Math.round(100 + diff * 45);
      const offDur = Number((1.55 - diff * 0.35).toFixed(2));
      return {
        spawn: { x: 54, y: 430 },
        platforms: [
          { x: 24, y: 466, w: 120, h: 26 },
          { x: 205 + gapBoost, y: 390, w: 115, h: 24 },
          { x: 390, y: 305, w: 180, h: 24 },
          { x: 655 + gapBoost, y: 245, w: 120, h: 24 },
          { x: 455, y: 165, w: 155, h: 24 },
          { x: 735, y: 140, w: 155, h: 28 }
        ],
        movingPlatforms: [],
        patrolHazards: [
          {
            x: 420,
            y: 279,
            w: 30,
            h: 26,
            xMin: 405,
            xMax: 530,
            speed: patrolSpeed
          }
        ],
        switchHazards: [
          {
            x: 490,
            y: 143,
            w: 84,
            h: 22,
            offDuration: offDur,
            warnDuration: 0.85,
            onDuration: 1.2
          }
        ],
        batteries: [
          { id: `e${roomNum}_b1`, x: 715 + gapBoost, y: 210 },
          { id: `e${roomNum}_b2`, x: 532, y: 105 }
        ],
        exit: { x: 795, y: 88, w: 38, h: 52 }
      };
    },

    // Template F: Final-Style Long Jump Vault
    function buildTemplateF(roomNum, diff) {
      const gapBoost = Math.round(diff * 18);
      const shuttleSpeed = Math.round(88 + diff * 45);
      return {
        spawn: { x: 845, y: 428 },
        platforms: [
          { x: 790, y: 464, w: 145, h: 26 },
          { x: 605 - gapBoost, y: 395, w: 115, h: 24 },
          { x: 255, y: 315, w: 125, h: 24, isCheckpoint: true },
          { x: 45, y: 230, w: 115, h: 24 },
          { x: 255, y: 170, w: 120, h: 24 },
          { x: 510 + gapBoost, y: 155, w: 140, h: 28 }
        ],
        movingPlatforms: [
          {
            x: 425,
            y: 355,
            w: 100,
            h: 20,
            xMin: 405,
            xMax: 495,
            speed: shuttleSpeed,
            pauseTime: 0.35
          }
        ],
        patrolHazards: [],
        switchHazards: [],
        batteries: [
          { id: `e${roomNum}_b1`, x: 102, y: 195 },
          { id: `e${roomNum}_b2`, x: 425, y: 125 }
        ],
        exit: { x: 570 + gapBoost, y: 103, w: 38, h: 52 }
      };
    }
  ];

  /**
   * Builds a deep-cloned campaign level object so edits during runtime
   * (like moving platforms or collected flags) do not mutate the definition.
   */
  function getCampaignLevel(index) {
    const template = CAMPAIGN_LEVELS[index];
    if (!template) return null;
    return JSON.parse(JSON.stringify(template));
  }

  /**
   * Generates a single-screen Endless Mode room from tested templates.
   */
  function generateEndlessRoom(roomNumber, lastTemplateIndex) {
    let templateIndex = (roomNumber - 1) % ENDLESS_TEMPLATES.length;
    if (roomNumber > ENDLESS_TEMPLATES.length) {
      // Vary order after first full cycle while avoiding immediate repeats
      const candidates = [];
      for (let i = 0; i < ENDLESS_TEMPLATES.length; i++) {
        if (i !== lastTemplateIndex) candidates.push(i);
      }
      templateIndex = candidates[Math.floor(Math.random() * candidates.length)];
    }

    const diff = Math.min(1, (roomNumber - 1) / 12);
    const room = ENDLESS_TEMPLATES[templateIndex](roomNumber, diff);
    room.id = `endless_${roomNumber}`;
    room.name = `Endless Room ${roomNumber}`;
    room.subtitle = `Sector ${roomNumber}`;
    room.showTutorialHint = false;
    room.labels = [];
    room.templateIndex = templateIndex;
    return room;
  }

  global.ROBOT_LEAP_LEVELS = {
    STAGE_WIDTH,
    STAGE_HEIGHT,
    CAMPAIGN_LEVELS,
    getCampaignLevel,
    generateEndlessRoom
  };
})(window);
