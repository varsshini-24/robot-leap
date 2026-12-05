/* ==========================================================================
   Robot Leap (G0045) - Core Game Loop, Physics, Rendering & State Manager
   ========================================================================== */

(function () {
  "use strict";

  const LEVELS = window.ROBOT_LEAP_LEVELS;
  const STAGE_W = LEVELS.STAGE_WIDTH;
  const STAGE_H = LEVELS.STAGE_HEIGHT;
  const SAVE_KEY = "robot_leap_save_v1";

  // ------------------------------------------------------------------------
  // Physics & Scoring Constants (easy to tweak)
  // ------------------------------------------------------------------------
  const GRAVITY = 1350;          // px/s^2
  const MOVE_SPEED = 240;        // px/s horizontal max speed
  const AIR_ACCEL = 1850;        // px/s^2 horizontal responsiveness in air
  const MIN_JUMP_VY = 310;       // Minimum hop velocity (tap)
  const MAX_JUMP_VY = 700;       // Maximum leap velocity (full charge)
  const MAX_FALL_VY = 820;       // Terminal falling speed
  const MAX_CHARGE_TIME = 0.85;  // Seconds to reach 100% charge
  const LEDGE_FORGIVENESS = 9;   // px tolerance for landing cleanly on platform edges

  const STARTING_LIVES = 3;
  const BATTERY_POINTS = 100;
  const LEVEL_CLEAR_POINTS = 300;
  const ENDLESS_ROOM_POINTS = 250;

  // ------------------------------------------------------------------------
  // DOM References
  // ------------------------------------------------------------------------
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const loadingCanvas = document.getElementById("loadingRobotCanvas");
  const loadingCtx = loadingCanvas.getContext("2d");

  const appShell = document.querySelector(".app-shell");
  const stageWrapper = document.getElementById("stage-wrapper");
  const hudLevelEl = document.getElementById("hud-level");
  const hudScoreEl = document.getElementById("hud-score");
  const hudTimeEl = document.getElementById("hud-time");
  const hudLivesEl = document.getElementById("hud-lives");

  const btnToggleTouch = document.getElementById("btn-toggle-touch");
  const btnPause = document.getElementById("btn-pause");
  const btnRestartHud = document.getElementById("btn-restart-hud");

  const screens = {
    LOADING: document.getElementById("screen-loading"),
    MENU: document.getElementById("screen-menu"),
    LEVEL_SELECT: document.getElementById("screen-levels"),
    HOW_TO: document.getElementById("screen-howto"),
    PAUSED: document.getElementById("screen-pause"),
    LEVEL_CLEAR: document.getElementById("screen-level-clear"),
    CAMPAIGN_CLEAR: document.getElementById("screen-campaign-clear"),
    GAME_OVER: document.getElementById("screen-gameover")
  };

  // ------------------------------------------------------------------------
  // Persistent Save Data (localStorage)
  // ------------------------------------------------------------------------
  function loadSaveData() {
    const defaults = {
      saveVersion: 4,
      unlockedLevel: 1,
      campaignCompleted: false,
      endlessUnlocked: false,
      bestCampaignScore: 0,
      levelBestScores: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0, 10: 0 },
      endlessBestRooms: 0,
      endlessBestScore: 0,
      seenTutorial: false,
      soundMuted: false
    };
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      const levelBestScores = {
        ...defaults.levelBestScores,
        ...(parsed.levelBestScores || {})
      };
      // Preserve existing preferences (e.g., sound settings) and scores
      const migrated = {
        ...defaults,
        ...parsed,
        levelBestScores,
        saveVersion: 4
      };
      migrated.soundMuted = Boolean(parsed.soundMuted || parsed.soundEnabled === false);

      // Upgrade saves from earlier 3-level, 5-level, and 8-level campaigns without losing
      // Endless Mode access, Endless records, or sound preferences.
      const prevVersion = Number(parsed.saveVersion) || 0;
      const clearedLevel3 =
        (prevVersion < 2 && Boolean(parsed.campaignCompleted)) ||
        Number(levelBestScores[3]) > 0;
      const clearedLevel5 =
        (prevVersion === 2 && Boolean(parsed.campaignCompleted)) ||
        Number(levelBestScores[5]) > 0;
      const clearedLevel8 =
        (prevVersion === 3 && Boolean(parsed.campaignCompleted)) ||
        Number(levelBestScores[8]) > 0;

      migrated.endlessUnlocked = Boolean(
        parsed.endlessUnlocked || parsed.campaignCompleted || clearedLevel5 || clearedLevel8
      );

      if (prevVersion < 4 && (clearedLevel8 || clearedLevel5 || parsed.campaignCompleted) && !(Number(levelBestScores[10]) > 0)) {
        migrated.campaignCompleted = false;
      }

      if (clearedLevel3) {
        migrated.unlockedLevel = Math.max(Number(migrated.unlockedLevel) || 1, 4);
      }
      if (clearedLevel5) {
        migrated.unlockedLevel = Math.max(Number(migrated.unlockedLevel) || 1, 6);
      }
      if (clearedLevel8) {
        migrated.unlockedLevel = Math.max(Number(migrated.unlockedLevel) || 1, 9);
      }

      migrated.unlockedLevel = Math.max(
        1,
        Math.min(LEVELS.CAMPAIGN_LEVELS.length, Number(migrated.unlockedLevel) || 1)
      );
      if (prevVersion < 4) {
        try {
          localStorage.setItem(SAVE_KEY, JSON.stringify(migrated));
        } catch (_err) {
          // Ignore storage write errors
        }
      }
      return migrated;
    } catch (_err) {
      return defaults;
    }
  }

  function persistSaveData() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(saveData));
    } catch (_err) {
      // Ignore storage quota / privacy mode errors gracefully
    }
  }

  let saveData = loadSaveData();
  let audioCtx = null;

  /**
   * Plays subtle retro workshop sound cues when sound is enabled.
   */
  function playSfx(kind) {
    if (saveData.soundMuted) return;
    try {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return;
      if (!audioCtx) audioCtx = new AudioCtor();
      if (audioCtx.state === "suspended") {
        audioCtx.resume();
      }
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "square";

      if (kind === "jump") {
        osc.frequency.setValueAtTime(240, now);
        osc.frequency.exponentialRampToValueAtTime(520, now + 0.09);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      } else if (kind === "pickup") {
        osc.frequency.setValueAtTime(560, now);
        osc.frequency.setValueAtTime(760, now + 0.05);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      } else if (kind === "hit") {
        osc.frequency.setValueAtTime(190, now);
        osc.frequency.exponentialRampToValueAtTime(90, now + 0.14);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      } else if (kind === "clear") {
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.setValueAtTime(660, now + 0.07);
        osc.frequency.setValueAtTime(880, now + 0.14);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      } else {
        osc.frequency.setValueAtTime(420, now);
        gain.gain.setValueAtTime(0.035, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      }

      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    } catch (_err) {
      // Ignore Web Audio errors in headless or locked environments
    }
  }

  // ------------------------------------------------------------------------
  // Game State
  // ------------------------------------------------------------------------
  const game = {
    state: "LOADING", // LOADING, MENU, LEVEL_SELECT, HOW_TO, PLAYING, PAUSED, LEVEL_CLEAR, CAMPAIGN_CLEAR, GAME_OVER
    mode: "campaign", // "campaign" | "endless"
    campaignIndex: 0,
    endlessRoomNum: 1,
    lastEndlessTemplate: -1,
    level: null,
    lives: STARTING_LIVES,
    score: 0,
    levelScore: 0,
    campaignRunScores: LEVELS.CAMPAIGN_LEVELS.map(() => 0),
    elapsedTime: 0,
    collectedBatteries: new Set(),
    activeSpawn: { x: 64, y: 420 },
    tutorialVisible: false,
    particles: [],
    floatingTexts: [],
    respawnFlash: 0,
    roomBannerTimer: 0,
    exitAnimActive: false,
    exitAnimTimer: 0,
    exitAnimDuration: 0.55,
    globalTime: 0
  };

  const robot = {
    x: 64,
    y: 420,
    w: 28,
    h: 36,
    vx: 0,
    vy: 0,
    facing: 1, // 1 = right, -1 = left
    grounded: false,
    standingPlatform: null,
    isCharging: false,
    charge: 0,
    walkCycle: 0,
    squash: 0
  };

  const input = {
    left: false,
    right: false,
    jumpHeld: false
  };

  // ------------------------------------------------------------------------
  // UI Screen Management
  // ------------------------------------------------------------------------
  function showOverlay(screenKey) {
    Object.keys(screens).forEach((key) => {
      screens[key].classList.toggle("hidden", key !== screenKey);
    });
    stageWrapper.classList.toggle("has-overlay", Boolean(screenKey));
    const inGame = game.state === "PLAYING" || game.state === "PAUSED" || game.state === "EXITING";
    btnPause.classList.toggle("hidden", !inGame);
    btnRestartHud.classList.toggle("hidden", !inGame);
  }

  function isCampaignLevel(levelId) {
    return game.mode === "campaign" && game.level && game.level.id === levelId;
  }

  function isTrainingBay() {
    return isCampaignLevel(1);
  }

  function isLaunchBay() {
    return isCampaignLevel(5);
  }

  function isRooftopRelay() {
    return isCampaignLevel(6);
  }

  function isSkyFreight() {
    return isCampaignLevel(7);
  }

  function isExtractionPoint() {
    return isCampaignLevel(8);
  }

  function isOrbitalDock() {
    return isCampaignLevel(9);
  }

  function isBeaconStation() {
    return isCampaignLevel(10);
  }

  function formatTime(seconds) {
    const whole = Math.max(0, Math.floor(seconds));
    const mins = Math.floor(whole / 60);
    const secs = whole % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function formatLivesText(livesCount) {
    const safeLives = Math.max(0, livesCount);
    const hearts = "♥".repeat(safeLives) + "♡".repeat(Math.max(0, STARTING_LIVES - safeLives));
    return `${hearts} ${safeLives}`;
  }

  function updateHUD() {
    if (game.mode === "endless") {
      hudLevelEl.textContent = `Endless: Room ${game.endlessRoomNum}`;
    } else if (game.level) {
      hudLevelEl.textContent = game.level.name;
    } else {
      hudLevelEl.textContent = "Standby";
    }

    hudScoreEl.textContent = String(game.score);
    hudTimeEl.textContent = formatTime(game.elapsedTime);

    hudLivesEl.textContent = formatLivesText(game.lives);
    hudLivesEl.style.color = game.lives <= 1 ? "#ffb020" : "#38e8ff";
  }

  function updateMainMenuUI() {
    const playBtn = document.getElementById("btn-play");
    const playLabel = document.getElementById("btn-play-label");
    const playMeta = document.getElementById("btn-play-meta");
    const soundBtn = document.getElementById("btn-sound");

    const latestIndex = Math.max(
      0,
      Math.min((Number(saveData.unlockedLevel) || 1) - 1, LEVELS.CAMPAIGN_LEVELS.length - 1)
    );
    const hasLaterChamber = latestIndex > 0;
    const targetLevel = LEVELS.CAMPAIGN_LEVELS[latestIndex];

    if (hasLaterChamber) {
      playLabel.textContent = "Continue";
      playMeta.textContent = targetLevel ? targetLevel.name : `Chamber ${latestIndex + 1}`;
      playMeta.classList.remove("hidden");
      playBtn.setAttribute("aria-label", `Continue (${playMeta.textContent})`);
    } else {
      playLabel.textContent = "Start Game";
      playMeta.textContent = "";
      playMeta.classList.add("hidden");
      playBtn.setAttribute("aria-label", "Start Game");
    }

    const soundOn = !saveData.soundMuted;
    soundBtn.textContent = soundOn ? "Sound: ON" : "Sound: OFF";
    soundBtn.setAttribute("aria-pressed", String(soundOn));
  }

  function goToMenu() {
    game.state = "MENU";
    resetInputs();
    updateMainMenuUI();
    showOverlay("MENU");
    updateHUD();
  }

  /**
   * Draws a 96x54 pixel-art chamber preview onto a Level Select card canvas,
   * reusing each chamber's workshop/reactor/factory/hangar colors and landmarks.
   */
  function drawLevelCardPreview(previewCanvas, levelId) {
    const pCtx = previewCanvas.getContext("2d");
    const pw = previewCanvas.width;  // 96
    const ph = previewCanvas.height; // 54

    // Base dark navy workshop background
    pCtx.fillStyle = "#0b1324";
    pCtx.fillRect(0, 0, pw, ph);

    if (levelId === 1) {
      // 1. Training Bay: dim steel-panel workshop wall, cables, workbench & cyan maintenance dock
      for (let x = 0; x < pw; x += 24) {
        for (let y = 4; y < ph; y += 18) {
          pCtx.fillStyle = "#0e182e";
          pCtx.fillRect(x + 1, y + 1, 22, 16);
          pCtx.strokeStyle = "#142240";
          pCtx.lineWidth = 1;
          pCtx.strokeRect(x + 1.5, y + 1.5, 21, 15);
        }
      }
      // Overhead cable & ceiling strip
      pCtx.fillStyle = "#091020";
      pCtx.fillRect(0, 0, pw, 4);
      pCtx.fillStyle = "#1a2b4d";
      pCtx.fillRect(10, 5, 24, 2);
      pCtx.fillRect(14, 7, 16, 2);
      pCtx.fillRect(60, 5, 26, 2);
      pCtx.fillRect(65, 7, 16, 2);

      // Workbench silhouette + dim amber lamp behind dock
      pCtx.fillStyle = "#101b33";
      pCtx.fillRect(24, 24, 22, 14);
      pCtx.fillStyle = "#142342";
      pCtx.fillRect(21, 35, 28, 3);
      pCtx.fillStyle = "rgba(255, 176, 32, 0.25)";
      pCtx.fillRect(41, 28, 4, 4);

      // Cyan maintenance dock + soft upward cyan light
      const glow = pCtx.createLinearGradient(0, 26, 0, 38);
      glow.addColorStop(0, "rgba(56, 232, 255, 0)");
      glow.addColorStop(1, "rgba(56, 232, 255, 0.26)");
      pCtx.fillStyle = glow;
      pCtx.fillRect(10, 26, 40, 12);

      pCtx.fillStyle = "#121f3a";
      pCtx.fillRect(8, 38, 44, 10);
      pCtx.fillStyle = "#38e8ff";
      pCtx.fillRect(8, 38, 44, 3);
      pCtx.fillStyle = "#a6f8ff";
      pCtx.fillRect(8, 38, 44, 1);
      pCtx.fillStyle = "#b87c1a";
      pCtx.fillRect(10, 45, 5, 2);
      pCtx.fillRect(45, 45, 5, 2);

      // Mini robot silhouette + step platform
      pCtx.fillStyle = "#dce4f2";
      pCtx.fillRect(16, 29, 6, 4);
      pCtx.fillStyle = "#38e8ff";
      pCtx.fillRect(19, 30, 3, 2);
      pCtx.fillStyle = "#2d4570";
      pCtx.fillRect(16, 33, 6, 3);
      pCtx.fillStyle = "#ffb020";
      pCtx.fillRect(18, 34, 2, 2);
      pCtx.fillStyle = "#8fa5cc";
      pCtx.fillRect(16, 36, 2, 2);
      pCtx.fillRect(20, 36, 2, 2);

      pCtx.fillStyle = "#0f1b33";
      pCtx.fillRect(62, 30, 26, 8);
      pCtx.fillStyle = "#38e8ff";
      pCtx.fillRect(62, 30, 26, 2);
    } else if (levelId === 2) {
      // 2. Conveyor Room: moving shuttle, rail, landing platform & patrol drone
      pCtx.strokeStyle = "rgba(56, 232, 255, 0.06)";
      pCtx.lineWidth = 1;
      for (let x = 16; x < pw; x += 16) {
        pCtx.beginPath();
        pCtx.moveTo(x, 0);
        pCtx.lineTo(x, ph);
        pCtx.stroke();
      }
      // Safe ledge left
      pCtx.fillStyle = "#1a2c4f";
      pCtx.fillRect(4, 38, 22, 8);
      pCtx.fillStyle = "#38e8ff";
      pCtx.fillRect(4, 38, 22, 2);

      // Moving shuttle dashed rail + shuttle
      pCtx.strokeStyle = "rgba(56, 232, 255, 0.35)";
      pCtx.setLineDash([3, 3]);
      pCtx.beginPath();
      pCtx.moveTo(28, 34);
      pCtx.lineTo(64, 34);
      pCtx.stroke();
      pCtx.setLineDash([]);

      pCtx.fillStyle = "#203864";
      pCtx.fillRect(36, 31, 22, 6);
      pCtx.fillStyle = "#38e8ff";
      pCtx.fillRect(36, 31, 22, 2);
      pCtx.fillStyle = "rgba(56, 232, 255, 0.55)";
      pCtx.fillRect(40, 37, 5, 2);
      pCtx.fillRect(50, 37, 5, 2);

      // Landing platform right + upper patrol drone bridge
      pCtx.fillStyle = "#1a2c4f";
      pCtx.fillRect(68, 26, 24, 9);
      pCtx.fillStyle = "#38e8ff";
      pCtx.fillRect(68, 26, 24, 2);

      pCtx.fillStyle = "#1a2c4f";
      pCtx.fillRect(24, 17, 42, 6);
      pCtx.fillStyle = "#38e8ff";
      pCtx.fillRect(24, 17, 42, 2);
      // Patrolling amber drone
      pCtx.fillStyle = "#3b2314";
      pCtx.fillRect(42, 10, 10, 7);
      pCtx.fillStyle = "#ffb020";
      pCtx.fillRect(43, 9, 8, 2);
      pCtx.fillStyle = "#ff6d1f";
      pCtx.fillRect(45, 12, 4, 3);
    } else if (levelId === 3) {
      // 3. Core Chamber: amber reactor column, cooling pipes & warning lights
      // Central reactor column
      pCtx.fillStyle = "#0e182e";
      pCtx.fillRect(34, 4, 28, ph - 8);
      pCtx.strokeStyle = "#18294c";
      pCtx.strokeRect(34.5, 4.5, 27, ph - 9);
      for (let ry = 10; ry < ph - 10; ry += 12) {
        pCtx.fillStyle = "#162647";
        pCtx.fillRect(37, ry, 22, 3);
        pCtx.fillStyle = "rgba(255, 145, 28, 0.32)";
        pCtx.fillRect(39, ry + 4, 18, 6);
      }

      // Cooling pipes (left, right, top & bottom manifold)
      pCtx.fillStyle = "#111e38";
      pCtx.fillRect(4, 4, 6, ph - 8);
      pCtx.fillRect(pw - 10, 4, 6, ph - 8);
      pCtx.fillRect(10, ph - 9, pw - 20, 5);
      pCtx.fillStyle = "#223966";
      pCtx.fillRect(3, 18, 8, 3);
      pCtx.fillRect(3, 34, 8, 3);
      pCtx.fillRect(pw - 11, 18, 8, 3);
      pCtx.fillRect(pw - 11, 34, 8, 3);
      pCtx.fillStyle = "rgba(56, 232, 255, 0.35)";
      pCtx.fillRect(6, 24, 2, 6);
      pCtx.fillRect(pw - 8, 24, 2, 6);

      // Ceiling amber warning beacons
      [22, 48, 74].forEach((bx) => {
        pCtx.fillStyle = "#1c2d4f";
        pCtx.fillRect(bx - 4, 2, 8, 4);
        pCtx.fillStyle = "#ffb020";
        pCtx.fillRect(bx - 3, 3, 6, 2);
      });

      // Platforms & active amber pulse emitter
      pCtx.fillStyle = "#1a2c4f";
      pCtx.fillRect(14, 34, 22, 6);
      pCtx.fillRect(64, 28, 22, 6);
      pCtx.fillStyle = "#38e8ff";
      pCtx.fillRect(14, 34, 22, 2);
      pCtx.fillStyle = "#5effc8"; // Checkpoint platform
      pCtx.fillRect(64, 28, 22, 2);

      pCtx.fillStyle = "#1a2c4f";
      pCtx.fillRect(38, 38, 22, 6);
      pCtx.fillStyle = "#38e8ff";
      pCtx.fillRect(38, 38, 22, 2);
      pCtx.fillStyle = "#ff6d1f";
      pCtx.fillRect(41, 33, 16, 5);
      pCtx.fillStyle = "#ffd166";
      pCtx.fillRect(43, 31, 3, 2);
      pCtx.fillRect(49, 31, 3, 2);
      pCtx.fillRect(54, 31, 3, 2);
    } else if (levelId === 4) {
      // 4. Assembly Line: robotic arms, gantry rail & lower conveyor machinery
      pCtx.fillStyle = "#091020";
      pCtx.fillRect(0, 0, pw, 5);
      pCtx.fillStyle = "#172747";
      pCtx.fillRect(0, 5, pw, 2);

      // Two robotic arms from overhead gantry
      [24, 68].forEach((ax, i) => {
        const dir = i === 0 ? 1 : -1;
        pCtx.fillStyle = "#1a2d50";
        pCtx.fillRect(ax - 5, 5, 10, 5);
        pCtx.fillStyle = "#223966";
        pCtx.fillRect(ax - 2, 10, 4, 8);
        pCtx.fillStyle = "#1c2f54";
        pCtx.fillRect(dir > 0 ? ax : ax - 8, 16, 10, 4);
        pCtx.fillStyle = "#263f6e";
        pCtx.fillRect(ax + dir * 6 - 2, 20, 4, 7);
        pCtx.fillStyle = "#ffb020";
        pCtx.fillRect(ax - 1, 7, 2, 2);
      });

      // Lower factory conveyor machinery & crates
      pCtx.fillStyle = "#101b33";
      pCtx.fillRect(6, 44, pw - 12, 6);
      pCtx.fillStyle = "#192b4f";
      for (let rx = 12; rx < pw - 12; rx += 12) {
        pCtx.fillRect(rx, 46, 3, 3);
      }
      pCtx.fillStyle = "#152544";
      pCtx.fillRect(16, 38, 10, 6);
      pCtx.fillRect(58, 38, 10, 6);

      // Factory bridge + shuttle + drone
      pCtx.fillStyle = "#1a2c4f";
      pCtx.fillRect(10, 26, 36, 6);
      pCtx.fillStyle = "#38e8ff";
      pCtx.fillRect(10, 26, 36, 2);
      pCtx.fillStyle = "#ffb020";
      pCtx.fillRect(24, 21, 7, 5);

      pCtx.fillStyle = "#203864";
      pCtx.fillRect(56, 30, 20, 5);
      pCtx.fillStyle = "#38e8ff";
      pCtx.fillRect(56, 30, 20, 2);
    } else if (levelId === 5) {
      // 5. Launch Bay: hangar trusses, rocket gantry & lit escape hatch
      [14, 48, 82].forEach((tx) => {
        pCtx.fillStyle = "#0e182e";
        pCtx.fillRect(tx, 3, 5, ph - 6);
      });
      // Rocket & launch tower silhouette on right
      pCtx.fillStyle = "#121f3a";
      pCtx.fillRect(66, 12, 8, 38);
      pCtx.fillStyle = "#162647";
      pCtx.fillRect(76, 16, 10, 32);
      pCtx.fillRect(79, 10, 4, 6);
      pCtx.fillStyle = "#1c3158";
      pCtx.fillRect(73, 41, 3, 7);
      pCtx.fillRect(86, 41, 3, 7);

      // Low beam with amber caution stripes
      pCtx.fillStyle = "#1a2c4f";
      pCtx.fillRect(36, 30, 24, 6);
      pCtx.fillStyle = "#38e8ff";
      pCtx.fillRect(36, 30, 24, 2);
      pCtx.fillStyle = "#ffb020";
      pCtx.fillRect(38, 34, 4, 2);
      pCtx.fillRect(46, 34, 4, 2);
      pCtx.fillRect(54, 34, 4, 2);

      // Elevated platform & lit Escape Hatch on left
      pCtx.fillStyle = "#1a2c4f";
      pCtx.fillRect(8, 30, 24, 7);
      pCtx.fillStyle = "#38e8ff";
      pCtx.fillRect(8, 30, 24, 2);

      pCtx.fillStyle = "#2c4575";
      pCtx.fillRect(13, 14, 14, 16);
      pCtx.fillStyle = "#192d52";
      pCtx.fillRect(15, 16, 10, 14);
      pCtx.fillStyle = "#ffb020";
      pCtx.fillRect(13, 14, 2, 2);
      pCtx.fillRect(25, 14, 2, 2);
      pCtx.fillRect(19, 20, 2, 6);
      // Lit hatch beacon sign
      pCtx.fillStyle = "#0a1326";
      pCtx.fillRect(12, 8, 16, 5);
      pCtx.strokeStyle = "#ffb020";
      pCtx.lineWidth = 1;
      pCtx.strokeRect(12.5, 8.5, 15, 4);
      pCtx.fillStyle = "#fff0b3";
      pCtx.fillRect(16, 10, 8, 1);
    } else if (levelId === 6) {
      // 6. Rooftop Relay: dark city skyline, blinking antennas, rain & rooftop gap
      pCtx.fillStyle = "#081020";
      pCtx.fillRect(0, 0, pw, ph);

      // Skyline buildings
      pCtx.fillStyle = "#0f1c34";
      pCtx.fillRect(6, 20, 18, 34);
      pCtx.fillRect(28, 14, 16, 40);
      pCtx.fillRect(50, 22, 20, 32);
      pCtx.fillRect(74, 16, 18, 38);

      // Antennas & blinking tips
      pCtx.fillStyle = "#263f6e";
      pCtx.fillRect(35, 5, 2, 9);
      pCtx.fillRect(82, 7, 2, 9);
      pCtx.fillStyle = "#ffb020";
      pCtx.fillRect(35, 4, 2, 2);
      pCtx.fillStyle = "#38e8ff";
      pCtx.fillRect(82, 6, 2, 2);

      // Subtle rain ticks
      pCtx.fillStyle = "rgba(130, 215, 255, 0.35)";
      [[14, 10], [26, 26], [46, 12], [62, 18], [72, 8], [88, 22]].forEach(([rx, ry]) => {
        pCtx.fillRect(rx, ry, 1, 4);
      });

      // Rooftops & wide final gap
      pCtx.fillStyle = "#1a2c4f";
      pCtx.fillRect(6, 40, 26, 6);
      pCtx.fillRect(38, 32, 22, 6);
      pCtx.fillRect(74, 30, 16, 7);
      pCtx.fillStyle = "#38e8ff";
      pCtx.fillRect(6, 40, 26, 2);
      pCtx.fillRect(38, 32, 22, 2);
      pCtx.fillRect(74, 30, 16, 2);
      pCtx.fillStyle = "rgba(56, 232, 255, 0.55)";
      pCtx.fillRect(79, 20, 6, 10);
    } else if (levelId === 7) {
      // 7. Sky Freight: overhead crane, suspended crate, vertical lift & cargo deck
      pCtx.fillStyle = "#091224";
      pCtx.fillRect(0, 0, pw, 6);
      pCtx.fillStyle = "#1a2d50";
      pCtx.fillRect(0, 6, pw, 2);

      // Suspended background crate on cables
      pCtx.fillStyle = "#162647";
      pCtx.fillRect(72, 8, 1, 12);
      pCtx.fillRect(84, 8, 1, 12);
      pCtx.fillStyle = "#13223e";
      pCtx.fillRect(68, 20, 20, 10);

      // Boarding ledge + vertical lift shaft + cargo deck
      pCtx.fillStyle = "#1a2c4f";
      pCtx.fillRect(6, 41, 20, 6);
      pCtx.fillRect(46, 22, 20, 6);
      pCtx.fillRect(72, 34, 18, 6);
      pCtx.fillStyle = "#38e8ff";
      pCtx.fillRect(6, 41, 20, 2);
      pCtx.fillRect(46, 22, 20, 2);
      pCtx.fillStyle = "#5effc8"; // Checkpoint accent
      pCtx.fillRect(72, 34, 18, 2);

      // Vertical lift guide track & lift platform
      pCtx.fillStyle = "rgba(56, 232, 255, 0.3)";
      pCtx.fillRect(34, 14, 1, 32);
      pCtx.fillStyle = "#203864";
      pCtx.fillRect(28, 26, 14, 5);
      pCtx.fillStyle = "#ffb020";
      pCtx.fillRect(28, 26, 14, 2);
    } else if (levelId === 8) {
      // 8. Extraction Point: landing pad, timed hazard pulse, and extraction shuttle
      pCtx.fillStyle = "#0b1428";
      pCtx.fillRect(0, 0, pw, ph);

      // Approach beacon tower
      pCtx.fillStyle = "#152544";
      pCtx.fillRect(76, 12, 6, 36);
      pCtx.fillStyle = "#ffb020";
      pCtx.fillRect(77, 10, 4, 2);

      // Lower moving deck + launch pad
      pCtx.fillStyle = "#1a2c4f";
      pCtx.fillRect(58, 36, 24, 6);
      pCtx.fillStyle = "#38e8ff";
      pCtx.fillRect(58, 36, 24, 2);
      pCtx.fillStyle = "#ff6d1f";
      pCtx.fillRect(65, 32, 10, 4);

      // Extraction Landing Pad (upper left) + Extraction Shuttle
      pCtx.fillStyle = "#1a2c4f";
      pCtx.fillRect(6, 30, 42, 7);
      pCtx.fillStyle = "#38e8ff";
      pCtx.fillRect(6, 30, 42, 2);

      // Extraction shuttle silhouette
      pCtx.fillStyle = "#2a4373";
      pCtx.fillRect(10, 17, 26, 12);
      pCtx.fillRect(34, 20, 5, 7);
      pCtx.fillStyle = "#38e8ff";
      pCtx.fillRect(28, 19, 6, 4);
      pCtx.fillStyle = "#ffb020";
      pCtx.fillRect(12, 25, 22, 2);
      pCtx.fillStyle = "#5effc8";
      pCtx.fillRect(18, 21, 5, 8);
    } else if (levelId === 9) {
      // 9. Orbital Dock: bay viewport showing Earth curve, vertical lift & checkpoint
      pCtx.fillStyle = "#081020";
      pCtx.fillRect(0, 0, pw, ph);

      // Bay viewport window with glowing Earth curvature
      pCtx.fillStyle = "#060b16";
      pCtx.fillRect(14, 7, 68, 26);
      pCtx.strokeStyle = "#263f6e";
      pCtx.lineWidth = 1.5;
      pCtx.strokeRect(14.5, 7.5, 67, 25);
      pCtx.fillStyle = "#164d8a";
      pCtx.fillRect(22, 20, 52, 12);
      pCtx.fillStyle = "#38e8ff";
      pCtx.fillRect(22, 19, 52, 2);
      pCtx.fillStyle = "rgba(246, 243, 234, 0.55)";
      pCtx.fillRect(32, 24, 18, 2);
      pCtx.fillRect(54, 27, 12, 2);

      // Vertical lift track & platforms
      pCtx.fillStyle = "rgba(56, 232, 255, 0.35)";
      pCtx.fillRect(42, 18, 1, 24);
      pCtx.fillStyle = "#203864";
      pCtx.fillRect(35, 24, 14, 5);
      pCtx.fillStyle = "#ffb020";
      pCtx.fillRect(35, 24, 14, 2);

      pCtx.fillStyle = "#1a2c4f";
      pCtx.fillRect(8, 41, 22, 6);
      pCtx.fillRect(54, 30, 16, 6);
      pCtx.fillRect(76, 28, 14, 6);
      pCtx.fillStyle = "#38e8ff";
      pCtx.fillRect(8, 41, 22, 2);
      pCtx.fillRect(76, 28, 14, 2);
      pCtx.fillStyle = "#5effc8";
      pCtx.fillRect(54, 30, 16, 2);
    } else if (levelId === 10) {
      // 10. Beacon Station: starfield exterior, timed hazard & glowing Rescue Beacon
      pCtx.fillStyle = "#060b17";
      pCtx.fillRect(0, 0, pw, ph);
      pCtx.fillStyle = "rgba(246, 243, 234, 0.45)";
      [[14, 8], [32, 12], [58, 7], [78, 11], [88, 24]].forEach(([sx, sy]) => {
        pCtx.fillRect(sx, sy, 1, 1);
      });

      // Lower hazard deck + timed emitter
      pCtx.fillStyle = "#1a2c4f";
      pCtx.fillRect(54, 36, 28, 6);
      pCtx.fillStyle = "#38e8ff";
      pCtx.fillRect(54, 36, 28, 2);
      pCtx.fillStyle = "#ff6d1f";
      pCtx.fillRect(63, 32, 10, 4);

      // Station beacon platform & rescue beacon spire
      pCtx.fillStyle = "#1a2c4f";
      pCtx.fillRect(6, 28, 36, 6);
      pCtx.fillStyle = "#38e8ff";
      pCtx.fillRect(6, 28, 36, 2);
      pCtx.fillStyle = "#263f6e";
      pCtx.fillRect(14, 14, 10, 14);
      pCtx.fillStyle = "#5effc8";
      pCtx.fillRect(17, 16, 4, 7);
      pCtx.fillStyle = "#38e8ff";
      pCtx.fillRect(18, 5, 2, 9);
      pCtx.fillStyle = "#ffb020";
      pCtx.fillRect(16, 11, 6, 2);
    } else {
      // Endless Mode preview: endless sector portals & stepping platforms
      pCtx.strokeStyle = "rgba(56, 232, 255, 0.08)";
      for (let x = 16; x < pw; x += 16) {
        pCtx.beginPath();
        pCtx.moveTo(x, 0);
        pCtx.lineTo(x, ph);
        pCtx.stroke();
      }
      pCtx.fillStyle = "#1a2c4f";
      pCtx.fillRect(8, 38, 22, 6);
      pCtx.fillRect(37, 29, 22, 6);
      pCtx.fillRect(66, 20, 22, 6);
      pCtx.fillStyle = "#38e8ff";
      pCtx.fillRect(8, 38, 22, 2);
      pCtx.fillRect(37, 29, 22, 2);
      pCtx.fillRect(66, 20, 22, 2);
      pCtx.fillStyle = "#ffb020";
      pCtx.fillRect(45, 23, 6, 6);
      pCtx.fillStyle = "rgba(56, 232, 255, 0.45)";
      pCtx.fillRect(74, 9, 8, 11);
    }
  }

  function renderLevelSelect() {
    const grid = document.getElementById("level-grid");
    grid.innerHTML = "";

    LEVELS.CAMPAIGN_LEVELS.forEach((lvl, idx) => {
      const levelNum = idx + 1;
      const unlocked = levelNum <= saveData.unlockedLevel;
      const best = Number(saveData.levelBestScores[levelNum]) || 0;
      const cleared =
        unlocked &&
        (levelNum < saveData.unlockedLevel ||
          best > 0 ||
          (levelNum === LEVELS.CAMPAIGN_LEVELS.length && saveData.campaignCompleted));

      let statusLabel = "Locked";
      let statusClass = "status-locked";
      if (cleared) {
        statusLabel = "Cleared";
        statusClass = "status-cleared";
      } else if (unlocked) {
        statusLabel = "Unlocked";
        statusClass = "status-unlocked";
      }

      const metaText = cleared && best > 0 ? `Best: ${best} pts` : lvl.description;

      const card = document.createElement("button");
      card.type = "button";
      card.className = "level-card";
      card.disabled = !unlocked;
      card.setAttribute("aria-label", `${lvl.name} — ${statusLabel}${cleared && best > 0 ? `, Best ${best} points` : ""}`);

      const preview = document.createElement("canvas");
      preview.className = "level-preview-canvas";
      preview.width = 96;
      preview.height = 54;
      preview.setAttribute("aria-hidden", "true");
      drawLevelCardPreview(preview, lvl.id);

      const body = document.createElement("div");
      body.className = "level-card-body";
      body.innerHTML = `
        <div class="level-card-top">
          <span class="level-card-title">${lvl.name}</span>
          <span class="level-status-pill ${statusClass}">${statusLabel}</span>
        </div>
        <span class="level-card-meta">${metaText}</span>
      `;

      card.appendChild(preview);
      card.appendChild(body);
      if (unlocked) {
        card.addEventListener("click", () => startCampaignLevel(idx));
      }
      grid.appendChild(card);
    });

    // Endless Mode card
    const endlessUnlocked = Boolean(saveData.endlessUnlocked || saveData.campaignCompleted);
    const endlessStatus = endlessUnlocked ? "Unlocked" : "Locked";
    const endlessClass = endlessUnlocked ? "status-unlocked" : "status-locked";
    const endlessMeta = endlessUnlocked
      ? `Best: ${saveData.endlessBestRooms} Rooms (${saveData.endlessBestScore} pts)`
      : "Complete Level 5 to Unlock";

    const endlessCard = document.createElement("button");
    endlessCard.type = "button";
    endlessCard.className = "level-card";
    endlessCard.disabled = !endlessUnlocked;
    endlessCard.setAttribute("aria-label", `Endless Mode — ${endlessStatus}, ${endlessMeta}`);

    const endlessPreview = document.createElement("canvas");
    endlessPreview.className = "level-preview-canvas";
    endlessPreview.width = 96;
    endlessPreview.height = 54;
    endlessPreview.setAttribute("aria-hidden", "true");
    drawLevelCardPreview(endlessPreview, "endless");

    const endlessBody = document.createElement("div");
    endlessBody.className = "level-card-body";
    endlessBody.innerHTML = `
      <div class="level-card-top">
        <span class="level-card-title">Endless Mode</span>
        <span class="level-status-pill ${endlessClass}">${endlessStatus}</span>
      </div>
      <span class="level-card-meta">${endlessMeta}</span>
    `;

    endlessCard.appendChild(endlessPreview);
    endlessCard.appendChild(endlessBody);
    if (endlessUnlocked) {
      endlessCard.addEventListener("click", () => startEndlessMode());
    }
    grid.appendChild(endlessCard);
  }

  // ------------------------------------------------------------------------
  // Level & Mode Transitions
  // ------------------------------------------------------------------------
  function initLevelObjects(levelData) {
    // Initialize runtime state for moving platforms, vertical lifts, patrol hazards, and switch hazards
    levelData.movingPlatforms.forEach((mp) => {
      const isVertical =
        mp.yMin !== undefined && mp.yMax !== undefined && mp.yMax > mp.yMin;
      mp.dir =
        mp.startDir ||
        (isVertical && mp.y >= mp.yMax ? -1 : 1);
      mp.pauseTimer = mp.initialPause !== undefined ? mp.initialPause : isVertical ? 0.55 : 0;
      mp.dx = 0;
      mp.dy = 0;
    });
    levelData.patrolHazards.forEach((hz) => {
      hz.dir = 1;
    });
    levelData.switchHazards.forEach((sh) => {
      sh.timer = 0;
      sh.phase = "OFF"; // OFF -> WARN -> ON
    });
  }

  function placeRobotAt(spawnPos) {
    robot.x = spawnPos.x;
    robot.y = spawnPos.y;
    robot.vx = 0;
    robot.vy = 0;
    robot.grounded = false;
    robot.standingPlatform = null;
    robot.isCharging = false;
    robot.charge = 0;
    robot.squash = 0;
  }

  function blurActiveElement() {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }

  function startCampaignLevel(index) {
    blurActiveElement();
    game.mode = "campaign";
    game.campaignIndex = index;
    if (index === 0 || game.campaignRunScores.length !== LEVELS.CAMPAIGN_LEVELS.length) {
      game.campaignRunScores = LEVELS.CAMPAIGN_LEVELS.map(() => 0);
    } else {
      // Ensure retrying an individual chamber restarts its contribution cleanly without score duplication
      game.campaignRunScores[index] = 0;
    }
    game.level = LEVELS.getCampaignLevel(index);
    initLevelObjects(game.level);

    game.lives = STARTING_LIVES;
    game.levelScore = 0;
    game.score = game.campaignRunScores.reduce((sum, v, i) => (i < index ? sum + v : sum), 0);
    game.elapsedTime = 0;
    game.collectedBatteries = new Set();
    game.activeSpawn = { ...game.level.spawn };
    game.particles = [];
    game.floatingTexts = [];
    game.respawnFlash = 0;
    game.roomBannerTimer = 1.6;
    game.exitAnimActive = false;
    game.exitAnimTimer = 0;
    game.tutorialVisible = Boolean(game.level.showTutorialHint && !saveData.seenTutorial);

    placeRobotAt(game.activeSpawn);
    resetInputs();
    game.state = "PLAYING";
    showOverlay(null);
    updateHUD();
  }

  function startEndlessMode() {
    blurActiveElement();
    game.mode = "endless";
    game.endlessRoomNum = 1;
    game.lastEndlessTemplate = -1;
    game.lives = STARTING_LIVES;
    game.score = 0;
    game.levelScore = 0;
    game.elapsedTime = 0;
    game.particles = [];
    game.floatingTexts = [];
    loadEndlessRoom(1);
    resetInputs();
    game.state = "PLAYING";
    showOverlay(null);
    updateHUD();
  }

  function loadEndlessRoom(roomNumber) {
    game.endlessRoomNum = roomNumber;
    game.level = LEVELS.generateEndlessRoom(roomNumber, game.lastEndlessTemplate);
    game.lastEndlessTemplate = game.level.templateIndex;
    initLevelObjects(game.level);

    game.collectedBatteries = new Set();
    game.activeSpawn = { ...game.level.spawn };
    game.tutorialVisible = false;
    game.respawnFlash = 0.25;
    game.roomBannerTimer = 1.5;
    game.exitAnimActive = false;
    game.exitAnimTimer = 0;

    placeRobotAt(game.activeSpawn);
  }

  function restartCurrentRun() {
    if (game.mode === "endless") {
      startEndlessMode();
    } else {
      startCampaignLevel(game.campaignIndex);
    }
  }

  function pauseGame(reasonText) {
    if (game.state !== "PLAYING") return;
    game.state = "PAUSED";
    resetInputs();
    robot.isCharging = false;
    robot.charge = 0;
    document.getElementById("pause-reason").textContent = reasonText || "Simulation halted.";
    showOverlay("PAUSED");
  }

  function resumeGame() {
    if (game.state !== "PAUSED") return;
    blurActiveElement();
    game.state = "PLAYING";
    showOverlay(null);
  }

  // ------------------------------------------------------------------------
  // Hazards, Damage, Respawn & Completion
  // ------------------------------------------------------------------------
  function spawnParticles(x, y, color, count, speedMax) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 40 + Math.random() * speedMax;
      game.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 35,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        size: 3 + Math.random() * 3,
        color
      });
    }
  }

  function addFloatingText(x, y, text, color) {
    game.floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 0.85
    });
  }

  function loseLife() {
    if (game.state !== "PLAYING") return;
    game.lives -= 1;
    playSfx("hit");
    spawnParticles(robot.x + robot.w / 2, robot.y + robot.h / 2, "#ffb020", 14, 150);
    updateHUD();

    if (game.lives <= 0) {
      triggerGameOver();
      return;
    }

    // Respawn at the latest safe spot
    placeRobotAt(game.activeSpawn);
    game.respawnFlash = 0.7;
    addFloatingText(robot.x + robot.w / 2, robot.y - 10, "RESPAWN", "#38e8ff");
  }

  function triggerGameOver() {
    game.state = "GAME_OVER";
    resetInputs();

    const endlessStatsBox = document.getElementById("endless-gameover-stats");
    const titleEl = document.getElementById("gameover-title");
    const subtitleEl = document.getElementById("gameover-subtitle");

    if (game.mode === "endless") {
      const roomsCleared = Math.max(0, game.endlessRoomNum - 1);
      if (roomsCleared > saveData.endlessBestRooms) {
        saveData.endlessBestRooms = roomsCleared;
      }
      if (game.score > saveData.endlessBestScore) {
        saveData.endlessBestScore = game.score;
      }
      persistSaveData();

      titleEl.textContent = "Endless Run Ended";
      subtitleEl.textContent = `Unit G0045 ran out of power in Room ${game.endlessRoomNum}.`;
      endlessStatsBox.classList.remove("hidden");
      document.getElementById("endless-final-rooms").textContent = String(roomsCleared);
      document.getElementById("endless-final-score").textContent = String(game.score);
      document.getElementById("endless-best-rooms").textContent = String(saveData.endlessBestRooms);
      document.getElementById("endless-best-score").textContent = String(saveData.endlessBestScore);
    } else {
      titleEl.textContent = "Power Depleted";
      subtitleEl.textContent = "You ran out of lives in this chamber.";
      endlessStatsBox.classList.add("hidden");
    }

    showOverlay("GAME_OVER");
  }

  function completeCampaignLevel() {
    // Campaign level completed
    game.levelScore += LEVEL_CLEAR_POINTS;
    game.score += LEVEL_CLEAR_POINTS;
    game.campaignRunScores[game.campaignIndex] = game.levelScore;

    const levelNum = game.campaignIndex + 1;
    if (game.levelScore > (saveData.levelBestScores[levelNum] || 0)) {
      saveData.levelBestScores[levelNum] = game.levelScore;
    }
    if (levelNum < LEVELS.CAMPAIGN_LEVELS.length) {
      saveData.unlockedLevel = Math.max(saveData.unlockedLevel, levelNum + 1);
    } else {
      saveData.unlockedLevel = Math.max(saveData.unlockedLevel, levelNum);
      saveData.campaignCompleted = true;
      saveData.endlessUnlocked = true;
    }

    const totalCampaignScore = game.campaignRunScores.reduce((a, b) => a + b, 0);
    if (totalCampaignScore > saveData.bestCampaignScore) {
      saveData.bestCampaignScore = totalCampaignScore;
    }
    persistSaveData();

    resetInputs();
    updateHUD();
    playSfx("clear");

    const attemptTimeText = formatTime(game.elapsedTime);
    const attemptBatteriesText = `${game.collectedBatteries.size} / ${game.level.batteries.length}`;
    const attemptLivesText = formatLivesText(game.lives);
    const attemptLivesColor = game.lives <= 1 ? "#ffb020" : "#38e8ff";

    // Final chamber goes straight to Campaign Clear after the shuttle departs
    if (levelNum >= LEVELS.CAMPAIGN_LEVELS.length) {
      game.state = "CAMPAIGN_CLEAR";
      document.getElementById("campaign-clear-time").textContent = attemptTimeText;
      document.getElementById("campaign-clear-batteries").textContent = attemptBatteriesText;
      const campaignLivesEl = document.getElementById("campaign-clear-lives");
      campaignLivesEl.textContent = attemptLivesText;
      campaignLivesEl.style.color = attemptLivesColor;
      document.getElementById("campaign-total-score").textContent = String(game.score);
      showOverlay("CAMPAIGN_CLEAR");
      return;
    }

    game.state = "LEVEL_CLEAR";
    document.getElementById("clear-title").textContent = game.level.name;
    document.getElementById("clear-time").textContent = attemptTimeText;
    document.getElementById("clear-batteries").textContent = attemptBatteriesText;
    const clearLivesEl = document.getElementById("clear-lives");
    clearLivesEl.textContent = attemptLivesText;
    clearLivesEl.style.color = attemptLivesColor;

    const nextBtn = document.getElementById("btn-next-level");
    nextBtn.textContent = "Next Level";
    showOverlay("LEVEL_CLEAR");
  }

  function handleExitReached() {
    if (game.exitAnimActive) return;

    if (game.mode === "endless") {
      // Award room clear points, save records, and generate next room
      game.score += ENDLESS_ROOM_POINTS;
      const roomsCleared = game.endlessRoomNum;
      if (roomsCleared > saveData.endlessBestRooms) {
        saveData.endlessBestRooms = roomsCleared;
      }
      if (game.score > saveData.endlessBestScore) {
        saveData.endlessBestScore = game.score;
      }
      persistSaveData();

      loadEndlessRoom(game.endlessRoomNum + 1);
      addFloatingText(robot.x + robot.w / 2, robot.y - 12, `+${ENDLESS_ROOM_POINTS} CLEAR!`, "#38e8ff");
      updateHUD();
      return;
    }

    // Play exit door/hatch/shuttle/beacon animation in L1, L5, L8, and L10
    if (isTrainingBay() || isLaunchBay() || isExtractionPoint() || isBeaconStation()) {
      game.state = "EXITING";
      game.exitAnimActive = true;
      game.exitAnimTimer = 0;
      game.exitAnimDuration = isExtractionPoint()
        ? 1.15
        : isBeaconStation()
        ? 0.95
        : isLaunchBay()
        ? 0.65
        : 0.55;
      resetInputs();
      robot.vx = 0;
      robot.vy = 0;
      robot.isCharging = false;
      robot.charge = 0;
      updateHUD(); // Freeze displayed timer at exact exit arrival before animation runs
      const ex = game.level.exit;
      spawnParticles(
        ex.x + ex.w / 2,
        ex.y + ex.h / 2,
        isLaunchBay() || isExtractionPoint() ? "#ffd24c" : "#38e8ff",
        16,
        115
      );
      return;
    }

    completeCampaignLevel();
  }

  // ------------------------------------------------------------------------
  // Input Handling (Keyboard + Touch Buttons)
  // ------------------------------------------------------------------------
  function resetInputs() {
    input.left = false;
    input.right = false;
    input.jumpHeld = false;
    document.querySelectorAll(".touch-btn").forEach((b) => b.classList.remove("is-active"));
  }

  function releaseJumpInput() {
    // Launch only if the robot was actively charging on the ground
    if (game.state === "PLAYING" && robot.isCharging && robot.grounded) {
      const jumpPower = MIN_JUMP_VY + robot.charge * (MAX_JUMP_VY - MIN_JUMP_VY);
      robot.vy = -jumpPower;
      robot.grounded = false;
      robot.standingPlatform = null;
      robot.squash = -0.25;

      // Apply immediate horizontal boost if a direction key is held on release
      const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (dir !== 0) {
        robot.vx = dir * MOVE_SPEED;
        robot.facing = dir;
      }

      spawnParticles(robot.x + robot.w / 2, robot.y + robot.h, "#38e8ff", 8 + Math.round(robot.charge * 8), 110);
      playSfx("jump");

      // Hide Level 1 tutorial prompt after the first successful jump
      if (game.tutorialVisible) {
        game.tutorialVisible = false;
        saveData.seenTutorial = true;
        persistSaveData();
      }
    }
    robot.isCharging = false;
    robot.charge = 0;
  }

  window.addEventListener("keydown", (e) => {
    if (["ArrowLeft", "ArrowRight", "Space", " "].includes(e.key) || e.code === "Space") {
      if (game.state === "PLAYING") {
        e.preventDefault();
      }
    }

    if (e.code === "ArrowLeft" || e.code === "KeyA") {
      input.left = true;
    } else if (e.code === "ArrowRight" || e.code === "KeyD") {
      input.right = true;
    } else if (e.code === "Space") {
      if (game.state === "PLAYING" && !e.repeat) {
        input.jumpHeld = true;
      }
    } else if ((e.code === "KeyP" || e.code === "Escape") && !e.repeat) {
      if (game.state === "PLAYING") {
        pauseGame("Paused by player.");
      } else if (game.state === "PAUSED") {
        resumeGame();
      }
    } else if (e.code === "KeyR" && !e.repeat && game.state === "PLAYING") {
      restartCurrentRun();
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") {
      input.left = false;
    } else if (e.code === "ArrowRight" || e.code === "KeyD") {
      input.right = false;
    } else if (e.code === "Space") {
      if (input.jumpHeld) {
        input.jumpHeld = false;
        releaseJumpInput();
      }
    }
  });

  // Pause simulation and timer automatically when browser tab loses focus
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && game.state === "PLAYING") {
      pauseGame("Paused automatically when tab lost focus.");
    }
  });

  window.addEventListener("blur", () => {
    if (game.state === "PLAYING") {
      pauseGame("Paused automatically when window lost focus.");
    }
  });

  // Touch button binding with pointer capture so dragging slightly doesn't drop release
  function bindTouchButton(element, onStart, onEnd) {
    const startHandler = (e) => {
      e.preventDefault();
      if (element.setPointerCapture && e.pointerId !== undefined) {
        try {
          element.setPointerCapture(e.pointerId);
        } catch (_err) {
          // Ignore if synthetic event
        }
      }
      element.classList.add("is-active");
      onStart();
    };

    const endHandler = (e) => {
      e.preventDefault();
      element.classList.remove("is-active");
      onEnd();
    };

    element.addEventListener("pointerdown", startHandler);
    element.addEventListener("pointerup", endHandler);
    element.addEventListener("pointercancel", endHandler);
  }

  bindTouchButton(
    document.getElementById("touch-left"),
    () => { input.left = true; },
    () => { input.left = false; }
  );

  bindTouchButton(
    document.getElementById("touch-right"),
    () => { input.right = true; },
    () => { input.right = false; }
  );

  bindTouchButton(
    document.getElementById("touch-jump"),
    () => { input.jumpHeld = true; },
    () => {
      if (input.jumpHeld) {
        input.jumpHeld = false;
        releaseJumpInput();
      }
    }
  );

  // ------------------------------------------------------------------------
  // Simulation Update
  // ------------------------------------------------------------------------
  function aabbOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function updateMovingPlatforms(dt) {
    game.level.movingPlatforms.forEach((mp) => {
      const oldX = mp.x;
      const oldY = mp.y;
      if (mp.pauseTimer > 0) {
        mp.pauseTimer -= dt;
        mp.dx = 0;
        mp.dy = 0;
        return;
      }

      if (mp.xMin !== undefined && mp.xMax !== undefined && mp.xMax > mp.xMin) {
        mp.x += mp.dir * mp.speed * dt;
        if (mp.x >= mp.xMax) {
          mp.x = mp.xMax;
          mp.dir = -1;
          mp.pauseTimer = mp.pauseTime || 0.35;
        } else if (mp.x <= mp.xMin) {
          mp.x = mp.xMin;
          mp.dir = 1;
          mp.pauseTimer = mp.pauseTime || 0.35;
        }
      } else if (mp.yMin !== undefined && mp.yMax !== undefined && mp.yMax > mp.yMin) {
        mp.y += mp.dir * mp.speed * dt;
        if (mp.y >= mp.yMax) {
          mp.y = mp.yMax;
          mp.dir = -1;
          mp.pauseTimer = mp.pauseTime || 0.55;
        } else if (mp.y <= mp.yMin) {
          mp.y = mp.yMin;
          mp.dir = 1;
          mp.pauseTimer = mp.pauseTime || 0.55;
        }
      }
      mp.dx = mp.x - oldX;
      mp.dy = mp.y - oldY;
    });
  }

  function updateHazards(dt) {
    // Patrolling spark drones
    game.level.patrolHazards.forEach((hz) => {
      hz.x += hz.dir * hz.speed * dt;
      if (hz.x >= hz.xMax) {
        hz.x = hz.xMax;
        hz.dir = -1;
      } else if (hz.x <= hz.xMin) {
        hz.x = hz.xMin;
        hz.dir = 1;
      }
    });

    // Switching plasma hazards (OFF -> WARN -> ON -> OFF)
    game.level.switchHazards.forEach((sh) => {
      sh.timer += dt;
      if (sh.phase === "OFF" && sh.timer >= sh.offDuration) {
        sh.phase = "WARN";
        sh.timer = 0;
      } else if (sh.phase === "WARN" && sh.timer >= sh.warnDuration) {
        sh.phase = "ON";
        sh.timer = 0;
      } else if (sh.phase === "ON" && sh.timer >= sh.onDuration) {
        sh.phase = "OFF";
        sh.timer = 0;
      }
    });
  }

  function updateRobot(dt) {
    const allPlatforms = [...game.level.platforms, ...game.level.movingPlatforms];

    // Carry the robot along with any horizontal shuttle or vertical lift it stands on
    if (robot.grounded && robot.standingPlatform) {
      if (robot.standingPlatform.dx) {
        robot.x += robot.standingPlatform.dx;
      }
      if (robot.standingPlatform.dy) {
        robot.y += robot.standingPlatform.dy;
      }
    }

    const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (moveDir !== 0) {
      robot.facing = moveDir;
    }

    // Jump charging is allowed ONLY when grounded
    if (robot.grounded && input.jumpHeld) {
      robot.isCharging = true;
      robot.charge = Math.min(1, robot.charge + dt / MAX_CHARGE_TIME);
      // Plant feet while charging so players don't walk off ledges accidentally
      robot.vx = 0;
    } else {
      if (!robot.grounded && robot.isCharging) {
        robot.isCharging = false;
        robot.charge = 0;
      }

      if (robot.grounded) {
        robot.vx = moveDir * MOVE_SPEED;
      } else {
        // Responsive air steering
        const targetVx = moveDir * MOVE_SPEED;
        if (robot.vx < targetVx) {
          robot.vx = Math.min(targetVx, robot.vx + AIR_ACCEL * dt);
        } else if (robot.vx > targetVx) {
          robot.vx = Math.max(targetVx, robot.vx - AIR_ACCEL * dt);
        }
      }
    }

    // Horizontal movement & collision
    robot.x += robot.vx * dt;
    if (robot.x < 0) {
      robot.x = 0;
      robot.vx = 0;
    } else if (robot.x + robot.w > STAGE_W) {
      robot.x = STAGE_W - robot.w;
      robot.vx = 0;
    }

    for (const plat of allPlatforms) {
      if (aabbOverlap(robot, plat)) {
        // Ignore thin top overlap so ledge landings feel fair
        const bottomOverlap = robot.y + robot.h - plat.y;
        if (bottomOverlap <= LEDGE_FORGIVENESS && robot.vy >= 0) {
          continue;
        }
        if (robot.vx > 0) {
          robot.x = plat.x - robot.w;
        } else if (robot.vx < 0) {
          robot.x = plat.x + plat.w;
        }
        robot.vx = 0;
      }
    }

    // Vertical movement & collision
    const prevY = robot.y;
    const prevVy = robot.vy;
    robot.vy = Math.min(MAX_FALL_VY, robot.vy + GRAVITY * dt);
    robot.y += robot.vy * dt;

    if (robot.y < 0) {
      robot.y = 0;
      if (robot.vy < 0) robot.vy = 0;
    }

    let landedPlatform = null;
    for (const plat of allPlatforms) {
      if (!aabbOverlap(robot, plat)) continue;

      const prevBottom = prevY + robot.h;
      if (robot.vy >= 0 && prevBottom <= plat.y + LEDGE_FORGIVENESS) {
        robot.y = plat.y - robot.h;
        robot.vy = 0;
        landedPlatform = plat;
      } else if (robot.vy < 0 && prevY >= plat.y + plat.h - 8) {
        robot.y = plat.y + plat.h;
        robot.vy = 0;
      }
    }

    if (landedPlatform) {
      if (!robot.grounded && prevVy > 180) {
        robot.squash = 0.25;
        spawnParticles(robot.x + robot.w / 2, robot.y + robot.h, "#a6b7d4", 5, 65);
      }
      robot.grounded = true;
      robot.standingPlatform = landedPlatform;

      // Update safe checkpoint spawn if standing on a checkpoint platform
      if (landedPlatform.isCheckpoint) {
        game.activeSpawn = {
          x: landedPlatform.x + landedPlatform.w / 2 - robot.w / 2,
          y: landedPlatform.y - robot.h
        };
      }
    } else {
      robot.grounded = false;
      robot.standingPlatform = null;
    }

    // Animation timers
    if (robot.grounded && Math.abs(robot.vx) > 10) {
      robot.walkCycle += dt * 10;
    } else {
      robot.walkCycle = 0;
    }
    robot.squash *= Math.max(0, 1 - dt * 10);

    // Check bottom pit fall
    if (robot.y > STAGE_H + 28) {
      loseLife();
    }
  }

  function checkInteractions() {
    // Forgiving inner hitbox for hazards so pixel edges feel fair
    const hazardCheckBox = {
      x: robot.x + 4,
      y: robot.y + 4,
      w: robot.w - 8,
      h: robot.h - 6
    };

    for (const hz of game.level.patrolHazards) {
      if (aabbOverlap(hazardCheckBox, hz)) {
        loseLife();
        return;
      }
    }

    for (const sh of game.level.switchHazards) {
      if (sh.phase === "ON" && aabbOverlap(hazardCheckBox, sh)) {
        loseLife();
        return;
      }
    }

    // Battery pickups (each battery awards points at most once per run)
    for (const bat of game.level.batteries) {
      if (game.collectedBatteries.has(bat.id)) continue;
      const batBox = { x: bat.x - 11, y: bat.y - 14, w: 22, h: 28 };
      if (aabbOverlap(robot, batBox)) {
        game.collectedBatteries.add(bat.id);
        game.levelScore += BATTERY_POINTS;
        game.score += BATTERY_POINTS;
        spawnParticles(bat.x, bat.y, "#38e8ff", 12, 130);
        addFloatingText(bat.x, bat.y - 12, `+${BATTERY_POINTS}`, "#38e8ff");
        playSfx("pickup");
        updateHUD();
      }
    }

    // Exit terminal
    if (aabbOverlap(robot, game.level.exit)) {
      handleExitReached();
    }
  }

  function updateEffects(dt) {
    if (game.respawnFlash > 0) game.respawnFlash = Math.max(0, game.respawnFlash - dt);
    if (game.roomBannerTimer > 0) game.roomBannerTimer = Math.max(0, game.roomBannerTimer - dt);

    for (let i = game.particles.length - 1; i >= 0; i--) {
      const p = game.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
      p.life -= dt;
      if (p.life <= 0) game.particles.splice(i, 1);
    }

    for (let i = game.floatingTexts.length - 1; i >= 0; i--) {
      const ft = game.floatingTexts[i];
      ft.y -= 28 * dt;
      ft.life -= dt;
      if (ft.life <= 0) game.floatingTexts.splice(i, 1);
    }
  }

  function updateSimulation(dt) {
    game.globalTime += dt;
    if (!game.level) return;

    // Animate Training Bay exit door opening once without advancing gameplay
    if (game.state === "EXITING" && game.exitAnimActive) {
      game.exitAnimTimer += dt;
      updateEffects(dt);
      if (game.exitAnimTimer >= game.exitAnimDuration) {
        game.exitAnimActive = false;
        completeCampaignLevel();
      }
      return;
    }

    if (game.state !== "PLAYING") return;

    game.elapsedTime += dt;
    updateMovingPlatforms(dt);
    updateHazards(dt);
    updateRobot(dt);
    if (game.state === "PLAYING") {
      checkInteractions();
    }
    updateEffects(dt);
    updateHUD();
  }

  // ------------------------------------------------------------------------
  // Canvas Drawing (Original Handmade Workshop & Pixel-Style Robot)
  // ------------------------------------------------------------------------
  function drawTrainingBayWorkshopBackdrop() {
    // Dim steel-panel back wall (kept low-contrast so foreground stays clear)
    for (let px = 0; px < STAGE_W; px += 96) {
      for (let py = 16; py < STAGE_H - 12; py += 96) {
        ctx.fillStyle = "#0e182e";
        ctx.fillRect(px + 2, py + 2, 92, 92);
        ctx.strokeStyle = "#142240";
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 2.5, py + 2.5, 91, 91);

        // Subtle dim corner rivets
        ctx.fillStyle = "#192b4d";
        ctx.fillRect(px + 6, py + 6, 2, 2);
        ctx.fillRect(px + 88, py + 6, 2, 2);
        ctx.fillRect(px + 6, py + 88, 2, 2);
        ctx.fillRect(px + 88, py + 88, 2, 2);
      }
    }

    // Ceiling header beam
    ctx.fillStyle = "#091020";
    ctx.fillRect(0, 0, STAGE_W, 14);
    ctx.fillStyle = "#162544";
    ctx.fillRect(0, 14, STAGE_W, 2);

    // Overhead pixel-stepped hanging cables (strictly near top ceiling)
    const drawCeilingCable = (x1, x2, sagY, ledColor) => {
      const steps = 16;
      ctx.fillStyle = "#1a2b4d";
      let prevX = x1;
      let prevY = 16;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const cx = Math.round(x1 + (x2 - x1) * t);
        const cy = Math.round(16 + Math.sin(t * Math.PI) * (sagY - 16));
        const minX = Math.min(prevX, cx);
        const segW = Math.abs(cx - prevX) + 3;
        const minY = Math.min(prevY, cy);
        const segH = Math.abs(cy - prevY) + 3;
        ctx.fillRect(minX, minY, segW, 3);
        if (Math.abs(cy - prevY) > 1) {
          ctx.fillRect(cx - 1, minY, 3, segH);
        }
        prevX = cx;
        prevY = cy;
      }
      // Ceiling junction brackets + tiny dim indicator LEDs
      ctx.fillStyle = "#223761";
      ctx.fillRect(x1 - 3, 12, 8, 6);
      ctx.fillRect(x2 - 3, 12, 8, 6);
      ctx.fillStyle = ledColor;
      ctx.fillRect(x1, 14, 2, 2);
      ctx.fillRect(x2, 14, 2, 2);
    };

    drawCeilingCable(46, 224, 52, "rgba(56, 232, 255, 0.38)");
    drawCeilingCable(328, 536, 46, "rgba(255, 176, 32, 0.35)");
    drawCeilingCable(692, 912, 54, "rgba(56, 232, 255, 0.38)");

    // Workbench silhouette behind the starting maintenance dock (x: 100..198, y: 382..460)
    // Drawn without bright edges so it never reads as a solid platform
    ctx.fillStyle = "#101b33";
    ctx.fillRect(112, 382, 80, 50); // Pegboard back panel
    ctx.strokeStyle = "#172747";
    ctx.lineWidth = 1;
    ctx.strokeRect(112.5, 382.5, 79, 49);

    // Faint pegboard holes & tool silhouettes (wrench + screwdriver)
    ctx.fillStyle = "#182847";
    for (let hx = 118; hx <= 184; hx += 10) {
      for (let hy = 388; hy <= 422; hy += 10) {
        ctx.fillRect(hx, hy, 2, 2);
      }
    }
    ctx.fillStyle = "#1b2e52";
    ctx.fillRect(124, 392, 4, 24); // Wrench handle silhouette
    ctx.fillRect(122, 390, 8, 5);  // Wrench head
    ctx.fillRect(140, 395, 3, 20); // Screwdriver shaft
    ctx.fillRect(139, 390, 5, 6);  // Screwdriver grip
    ctx.fillRect(156, 404, 14, 12); // Spare battery casing silhouette

    // Small dim amber task lamp silhouette on workbench
    const lampGlow = ctx.createRadialGradient(178, 412, 2, 178, 412, 26);
    lampGlow.addColorStop(0, "rgba(255, 176, 32, 0.16)");
    lampGlow.addColorStop(1, "rgba(255, 176, 32, 0)");
    ctx.fillStyle = lampGlow;
    ctx.beginPath();
    ctx.arc(178, 412, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1c2f54";
    ctx.fillRect(181, 412, 3, 20);
    ctx.fillRect(174, 406, 10, 6);
    ctx.fillStyle = "rgba(255, 176, 32, 0.45)";
    ctx.fillRect(175, 411, 6, 2);

    // Workbench desk silhouette resting on the starting dock
    ctx.fillStyle = "#142342";
    ctx.fillRect(102, 432, 96, 6);
    ctx.fillStyle = "#0e1930";
    ctx.fillRect(108, 438, 6, 22);
    ctx.fillRect(186, 438, 6, 22);
  }

  function drawCoreChamberBackdrop() {
    // Dim reactor wall framing
    ctx.fillStyle = "#091020";
    ctx.fillRect(0, 0, STAGE_W, 14);
    ctx.fillStyle = "#162544";
    ctx.fillRect(0, 14, STAGE_W, 2);

    // Determine active reactor hazard phase for subtle background warning beacons
    const hazard = game.level.switchHazards[0];
    const phase = hazard ? hazard.phase : "OFF";

    // Dim central reactor core column (x: 416..544)
    ctx.fillStyle = "#0e182e";
    ctx.fillRect(420, 16, 120, STAGE_H - 24);
    ctx.strokeStyle = "#162647";
    ctx.lineWidth = 2;
    ctx.strokeRect(421, 16, 118, STAGE_H - 24);

    // Core containment rings
    const ringColor =
      phase === "ON"
        ? "rgba(255, 109, 31, 0.16)"
        : phase === "WARN"
        ? "rgba(255, 176, 32, 0.14)"
        : "rgba(56, 232, 255, 0.08)";
    for (let ry = 54; ry < STAGE_H - 40; ry += 64) {
      ctx.fillStyle = "#14223f";
      ctx.fillRect(430, ry, 100, 10);
      ctx.fillStyle = ringColor;
      ctx.fillRect(438, ry + 14, 84, 24);
    }

    // Cooling pipes along left/right walls and bottom manifold
    const drawPipe = (x, y, w, h, vertical) => {
      ctx.fillStyle = "#111e38";
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "#1b2e52";
      if (vertical) {
        ctx.fillRect(x + 2, y, 4, h);
        for (let py = y + 24; py < y + h - 12; py += 56) {
          ctx.fillStyle = "#223966";
          ctx.fillRect(x - 2, py, w + 4, 6);
          ctx.fillStyle = "rgba(56, 232, 255, 0.14)";
          ctx.fillRect(x + w / 2 - 1, py + 12, 2, 16);
        }
      } else {
        ctx.fillRect(x, y + 2, w, 4);
        for (let px = x + 36; px < x + w - 20; px += 72) {
          ctx.fillStyle = "#223966";
          ctx.fillRect(px, y - 2, 6, h + 4);
          ctx.fillStyle = "rgba(56, 232, 255, 0.14)";
          ctx.fillRect(px + 14, y + h / 2 - 1, 18, 2);
        }
      }
    };

    drawPipe(16, 16, 16, STAGE_H - 28, true);
    drawPipe(STAGE_W - 32, 16, 16, STAGE_H - 28, true);
    drawPipe(32, STAGE_H - 30, STAGE_W - 64, 14, false);
    drawPipe(32, 74, 388, 12, false);
    drawPipe(540, 74, 388, 12, false);

    // Visible ceiling warning lights synced to the pulse emitter cycle
    const blinkOn = Math.floor(game.globalTime * 10) % 2 === 0;
    [230, 480, 730].forEach((bx) => {
      ctx.fillStyle = "#1c2d4f";
      ctx.fillRect(bx - 10, 14, 20, 10);
      if (phase === "ON") {
        ctx.fillStyle = "rgba(255, 109, 31, 0.28)";
        ctx.fillRect(bx - 16, 18, 32, 18);
        ctx.fillStyle = "#ff6d1f";
      } else if (phase === "WARN") {
        ctx.fillStyle = blinkOn ? "rgba(255, 176, 32, 0.26)" : "rgba(255, 176, 32, 0.08)";
        ctx.fillRect(bx - 14, 18, 28, 16);
        ctx.fillStyle = blinkOn ? "#ffb020" : "#704d14";
      } else {
        ctx.fillStyle = "#2b426d";
      }
      ctx.fillRect(bx - 6, 21, 12, 5);
    });
  }

  function drawAssemblyLineBackdrop() {
    // Overhead factory gantry rail
    ctx.fillStyle = "#091020";
    ctx.fillRect(0, 0, STAGE_W, 14);
    ctx.fillStyle = "#172747";
    ctx.fillRect(0, 14, STAGE_W, 4);

    // Dim robotic assembly arms suspended from the gantry
    const drawRoboticArm = (baseX, reachDir, phaseOffset) => {
      const sway = Math.round(Math.sin(game.globalTime * 1.4 + phaseOffset) * 5);
      // Gantry carriage
      ctx.fillStyle = "#152544";
      ctx.fillRect(baseX - 16, 14, 32, 14);
      ctx.fillStyle = "#223966";
      ctx.fillRect(baseX - 6, 28, 12, 24);
      // Elbow joint
      const elbowX = baseX + reachDir * (18 + sway);
      const elbowY = 66;
      ctx.fillStyle = "#162647";
      ctx.fillRect(Math.min(baseX, elbowX) - 4, 48, Math.abs(elbowX - baseX) + 10, 12);
      ctx.fillStyle = "#253e6e";
      ctx.fillRect(elbowX - 5, elbowY - 5, 10, 10);
      // Forearm & claw silhouette
      ctx.fillStyle = "#14223e";
      ctx.fillRect(elbowX - 3, elbowY + 5, 6, 22);
      ctx.fillStyle = "#1d3158";
      ctx.fillRect(elbowX - 9, elbowY + 26, 5, 8);
      ctx.fillRect(elbowX + 4, elbowY + 26, 5, 8);
      // Tiny dim amber status indicator on carriage
      ctx.fillStyle = "rgba(255, 176, 32, 0.35)";
      ctx.fillRect(baseX - 2, 19, 4, 3);
    };

    drawRoboticArm(175, 1, 0);
    drawRoboticArm(475, -1, 1.8);
    drawRoboticArm(775, -1, 3.2);

    // Dim lower conveyor machinery silhouettes along bottom background
    ctx.fillStyle = "#0f1a32";
    ctx.fillRect(40, STAGE_H - 42, STAGE_W - 80, 18);
    ctx.fillStyle = "#162647";
    ctx.fillRect(40, STAGE_H - 42, STAGE_W - 80, 3);
    for (let rx = 64; rx < STAGE_W - 64; rx += 48) {
      ctx.fillStyle = "#192b4f";
      ctx.fillRect(rx, STAGE_H - 36, 10, 10);
      ctx.fillStyle = "#0b1324";
      ctx.fillRect(rx + 3, STAGE_H - 33, 4, 4);
    }
    // Dim background crate silhouettes on lower track (no cyan borders)
    [130, 390, 620, 810].forEach((cx) => {
      ctx.fillStyle = "#13213c";
      ctx.fillRect(cx, STAGE_H - 64, 28, 22);
      ctx.fillStyle = "#1a2d50";
      ctx.fillRect(cx + 4, STAGE_H - 60, 20, 2);
    });
  }

  function drawLaunchBayBackdrop() {
    // Hangar trusses & ceiling beacons
    ctx.fillStyle = "#091020";
    ctx.fillRect(0, 0, STAGE_W, 14);
    ctx.fillStyle = "#18284a";
    ctx.fillRect(0, 14, STAGE_W, 3);

    for (let tx = 80; tx < STAGE_W; tx += 192) {
      ctx.fillStyle = "#0e182e";
      ctx.fillRect(tx, 17, 16, STAGE_H - 25);
      ctx.fillStyle = "#152544";
      for (let ty = 36; ty < STAGE_H - 40; ty += 48) {
        ctx.fillRect(tx + 2, ty, 12, 4);
      }
    }

    // Dim launch gantry & rocket fuselage silhouette in right-center background
    ctx.fillStyle = "#101c36";
    ctx.fillRect(720, 90, 44, STAGE_H - 98); // Gantry tower
    ctx.fillStyle = "#162647";
    for (let gy = 110; gy < STAGE_H - 40; gy += 40) {
      ctx.fillRect(724, gy, 36, 6);
      ctx.fillRect(764, gy + 10, 22, 4); // Swing arm silhouettes
    }
    // Rocket silhouette
    ctx.fillStyle = "#13213e";
    ctx.fillRect(796, 130, 48, 330);
    ctx.fillRect(806, 98, 28, 32);
    ctx.fillRect(814, 78, 12, 20);
    ctx.fillStyle = "#182a4d";
    ctx.fillRect(784, 410, 12, 50); // Left fin
    ctx.fillRect(844, 410, 12, 50); // Right fin

    // Dim hangar beacon lights along top header
    [160, 360, 560, 860].forEach((bx, idx) => {
      const pulse = Math.floor(game.globalTime * 3 + idx) % 2 === 0;
      ctx.fillStyle = pulse ? "rgba(56, 232, 255, 0.35)" : "rgba(255, 176, 32, 0.3)";
      ctx.fillRect(bx - 4, 17, 8, 4);
    });
  }

  function drawRooftopRelayBackdrop() {
    // Open night sky above the station skyline
    const skyGrad = ctx.createLinearGradient(0, 0, 0, STAGE_H);
    skyGrad.addColorStop(0, "#060c1a");
    skyGrad.addColorStop(0.65, "#0a1428");
    skyGrad.addColorStop(1, "#0d1a33");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);

    // Subtle distant stars high in night sky
    ctx.fillStyle = "rgba(246, 243, 234, 0.25)";
    [
      [48, 36], [134, 62], [238, 28], [322, 74], [448, 40],
      [530, 58], [642, 30], [728, 66], [854, 42], [918, 82]
    ].forEach(([sx, sy]) => {
      ctx.fillRect(sx, sy, 2, 2);
    });

    // Distant city skyline silhouettes (low-contrast behind platforms)
    const buildings = [
      { x: 12, y: 245, w: 86, h: 295, windows: true },
      { x: 108, y: 210, w: 72, h: 330, antenna: true },
      { x: 196, y: 270, w: 94, h: 270, windows: true },
      { x: 304, y: 185, w: 68, h: 355, antenna: true },
      { x: 388, y: 250, w: 88, h: 290, windows: true },
      { x: 492, y: 220, w: 74, h: 320, antenna: true },
      { x: 582, y: 275, w: 96, h: 265, windows: true },
      { x: 696, y: 175, w: 72, h: 365, antenna: true },
      { x: 784, y: 235, w: 86, h: 305, windows: true },
      { x: 884, y: 205, w: 68, h: 335, antenna: true }
    ];

    buildings.forEach((b, idx) => {
      ctx.fillStyle = idx % 2 === 0 ? "#0c172c" : "#0e1b34";
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = "#142444";
      ctx.fillRect(b.x, b.y, b.w, 3);

      // Subtle dimly lit window grid
      if (b.windows) {
        for (let wy = b.y + 18; wy < STAGE_H - 36; wy += 24) {
          for (let wx = b.x + 12; wx < b.x + b.w - 14; wx += 18) {
            if ((wx + wy + idx) % 5 === 0) {
              ctx.fillStyle = (wx + idx) % 2 === 0
                ? "rgba(56, 232, 255, 0.14)"
                : "rgba(255, 176, 32, 0.12)";
              ctx.fillRect(wx, wy, 7, 5);
            }
          }
        }
      }

      // Rooftop relay antennas with blinking warning beacons
      if (b.antenna) {
        const ax = b.x + Math.floor(b.w / 2);
        const mastH = 44 + (idx % 3) * 14;
        ctx.fillStyle = "#1a2d50";
        ctx.fillRect(ax - 2, b.y - mastH, 4, mastH);
        ctx.fillRect(ax - 10, b.y - mastH + 14, 20, 2);
        ctx.fillRect(ax - 7, b.y - mastH + 26, 14, 2);

        const blink = Math.floor(game.globalTime * 2.2 + idx * 0.7) % 2 === 0;
        ctx.fillStyle = blink
          ? idx % 2 === 0
            ? "#ff7a2f"
            : "#38e8ff"
          : "rgba(255, 176, 32, 0.2)";
        ctx.fillRect(ax - 3, b.y - mastH - 4, 6, 4);
      }
    });

    // Entry hatch bulkhead behind Level 6 spawn (connects from Level 5 Launch Bay)
    ctx.fillStyle = "#13223e";
    ctx.fillRect(36, 408, 34, 47);
    ctx.fillStyle = "#1c3158";
    ctx.fillRect(40, 412, 26, 43);
    ctx.fillStyle = "rgba(255, 176, 32, 0.25)";
    ctx.fillRect(42, 405, 22, 3);

    // Subtle rain streaks drifting diagonally behind foreground objects
    ctx.fillStyle = "rgba(138, 224, 255, 0.2)";
    for (let i = 0; i < 42; i++) {
      const rx = ((i * 73 + game.globalTime * 55) % (STAGE_W + 40)) - 20;
      const ry = ((i * 119 + game.globalTime * 260) % (STAGE_H + 30)) - 20;
      ctx.fillRect(Math.round(rx), Math.round(ry), 1, 8);
      ctx.fillRect(Math.round(rx + 1), Math.round(ry + 4), 1, 5);
    }
  }

  function drawSkyFreightBackdrop() {
    // High-altitude industrial twilight backdrop
    const skyGrad = ctx.createLinearGradient(0, 0, 0, STAGE_H);
    skyGrad.addColorStop(0, "#081022");
    skyGrad.addColorStop(0.7, "#0d1832");
    skyGrad.addColorStop(1, "#122142");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);

    // Distant lower skyline silhouettes far beneath the freight yard
    for (let x = 0; x < STAGE_W; x += 64) {
      const h = 36 + ((x * 13) % 52);
      ctx.fillStyle = "#0a1326";
      ctx.fillRect(x, STAGE_H - h, 58, h);
    }

    // Overhead crane truss girder across top of freight yard
    ctx.fillStyle = "#091020";
    ctx.fillRect(0, 0, STAGE_W, 18);
    ctx.fillStyle = "#162748";
    ctx.fillRect(0, 18, STAGE_W, 4);
    for (let cx = 24; cx < STAGE_W; cx += 64) {
      ctx.fillStyle = "#13223e";
      ctx.fillRect(cx, 2, 10, 16);
      ctx.fillStyle = "#203864";
      ctx.fillRect(cx + 20, 4, 24, 4);
      ctx.fillRect(cx + 20, 12, 24, 4);
    }

    // Vertical support pylons in far background + blinking aviation beacons
    [135, 505, 865].forEach((px, idx) => {
      ctx.fillStyle = "#0e1930";
      ctx.fillRect(px - 10, 22, 20, STAGE_H - 30);
      ctx.fillStyle = "#142444";
      for (let py = 46; py < STAGE_H - 40; py += 44) {
        ctx.fillRect(px - 8, py, 16, 4);
      }
      const pulse = Math.floor(game.globalTime * 2 + idx) % 2 === 0;
      ctx.fillStyle = pulse ? "rgba(255, 176, 32, 0.45)" : "rgba(255, 176, 32, 0.14)";
      ctx.fillRect(px - 4, 22, 8, 4);
    });

    // Background suspended cargo containers on quiet steel cables (clearly dim)
    [
      { x: 74, y: 112, w: 68, h: 34 },
      { x: 706, y: 88, w: 78, h: 38 }
    ].forEach((crate) => {
      ctx.fillStyle = "#162647";
      ctx.fillRect(crate.x + 12, 22, 2, crate.y - 22);
      ctx.fillRect(crate.x + crate.w - 14, 22, 2, crate.y - 22);
      ctx.fillStyle = "#101d37";
      ctx.fillRect(crate.x, crate.y, crate.w, crate.h);
      ctx.strokeStyle = "#1b3058";
      ctx.lineWidth = 1;
      ctx.strokeRect(crate.x + 0.5, crate.y + 0.5, crate.w - 1, crate.h - 1);
      ctx.fillStyle = "#17294a";
      ctx.fillRect(crate.x + 8, crate.y + 8, crate.w - 16, 3);
      ctx.fillRect(crate.x + 8, crate.y + 18, crate.w - 16, 3);
    });
  }

  function drawExtractionPointBackdrop() {
    // Upper-station landing sky dusk
    const skyGrad = ctx.createLinearGradient(0, 0, 0, STAGE_H);
    skyGrad.addColorStop(0, "#070e1f");
    skyGrad.addColorStop(0.6, "#0b162d");
    skyGrad.addColorStop(1, "#11203f");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);

    // Subtle stars + distant horizon ridge
    ctx.fillStyle = "rgba(246, 243, 234, 0.22)";
    [
      [340, 32], [440, 56], [560, 28], [675, 48], [790, 34], [890, 62]
    ].forEach(([sx, sy]) => ctx.fillRect(sx, sy, 2, 2));

    for (let bx = 0; bx < STAGE_W; bx += 80) {
      const bh = 42 + ((bx * 17) % 46);
      ctx.fillStyle = "#0a1326";
      ctx.fillRect(bx, STAGE_H - bh, 72, bh);
    }

    // Pad approach floodlight beams beneath left Extraction Landing Pad
    const beamGrad = ctx.createLinearGradient(0, 205, 0, STAGE_H);
    beamGrad.addColorStop(0, "rgba(56, 232, 255, 0.08)");
    beamGrad.addColorStop(1, "rgba(56, 232, 255, 0)");
    ctx.fillStyle = beamGrad;
    ctx.fillRect(60, 205, 250, STAGE_H - 205);

    // Communications beacon mast & radar dish beside landing pad
    ctx.fillStyle = "#111f3b";
    ctx.fillRect(36, 205, 12, STAGE_H - 213);
    ctx.fillStyle = "#132342";
    ctx.fillRect(885, 110, 14, STAGE_H - 118);
    ctx.fillStyle = "#1b3159";
    ctx.fillRect(872, 130, 40, 6);
    const pulse = Math.floor(game.globalTime * 3) % 2 === 0;
    ctx.fillStyle = pulse ? "rgba(255, 176, 32, 0.55)" : "rgba(56, 232, 255, 0.3)";
    ctx.fillRect(888, 102, 8, 6);

    // Pad deck guide chevrons along left edge
    for (let cy = 225; cy < 420; cy += 44) {
      const lit = (Math.floor(game.globalTime * 4) + Math.floor(cy / 44)) % 4 === 0;
      ctx.fillStyle = lit ? "rgba(56, 232, 255, 0.35)" : "rgba(56, 232, 255, 0.08)";
      ctx.fillRect(14, cy, 8, 4);
    }
  }

  function drawOrbitalDockBackdrop() {
    // Interior steel hull plates of the orbital cargo bay
    ctx.fillStyle = "#0b1426";
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);

    // Wide orbital observation viewport framing Earth below/center-back
    const winX = 152;
    const winY = 44;
    const winW = 656;
    const winH = 276;

    // Outer recessed hull bezel (no cyan border so viewport stays purely background)
    ctx.fillStyle = "#111f3a";
    ctx.fillRect(winX - 10, winY - 10, winW + 20, winH + 20);
    ctx.strokeStyle = "#1f3560";
    ctx.lineWidth = 2;
    ctx.strokeRect(winX - 9, winY - 9, winW + 18, winH + 18);

    // Deep space inside the viewport
    ctx.save();
    ctx.beginPath();
    ctx.rect(winX, winY, winW, winH);
    ctx.clip();

    ctx.fillStyle = "#050914";
    ctx.fillRect(winX, winY, winW, winH);

    // Crisp orbital starfield inside window
    ctx.fillStyle = "rgba(246, 243, 234, 0.38)";
    [
      [190, 74], [248, 112], [312, 68], [390, 96], [462, 62], [534, 108],
      [612, 70], [684, 92], [758, 66], [218, 152], [356, 134], [590, 144], [740, 128]
    ].forEach(([sx, sy]) => {
      ctx.fillRect(sx, sy, 2, 2);
    });

    // Curved Earth arc & atmosphere rim visible through the orbital window
    const earthCenterX = STAGE_W / 2;
    const earthCenterY = 740;
    const earthRadius = 560;

    // Outer atmospheric cyan halo
    ctx.beginPath();
    ctx.arc(earthCenterX, earthCenterY, earthRadius + 10, Math.PI * 1.15, Math.PI * 1.85);
    ctx.fillStyle = "rgba(56, 232, 255, 0.16)";
    ctx.fill();

    // Ocean & continent layers on Earth disk
    ctx.beginPath();
    ctx.arc(earthCenterX, earthCenterY, earthRadius, Math.PI * 1.15, Math.PI * 1.85);
    ctx.fillStyle = "#134278";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(earthCenterX, earthCenterY, earthRadius - 2, Math.PI * 1.15, Math.PI * 1.85);
    ctx.strokeStyle = "rgba(116, 232, 255, 0.45)";
    ctx.lineWidth = 4;
    ctx.stroke();

    // Subtle pixel landmasses and orbital cloud bands across Earth
    ctx.fillStyle = "#1c6b58";
    ctx.fillRect(280, 212, 118, 22);
    ctx.fillRect(320, 234, 86, 18);
    ctx.fillRect(540, 206, 110, 24);
    ctx.fillRect(572, 230, 72, 18);

    ctx.fillStyle = "rgba(246, 243, 234, 0.34)";
    ctx.fillRect(236, 224, 92, 6);
    ctx.fillRect(420, 198, 126, 7);
    ctx.fillRect(468, 246, 140, 6);
    ctx.fillRect(620, 228, 86, 5);

    // Mullion struts dividing the viewport into three clean bay panes
    ctx.fillStyle = "#12213d";
    ctx.fillRect(365, winY, 10, winH);
    ctx.fillRect(585, winY, 10, winH);
    ctx.fillStyle = "#1d335c";
    ctx.fillRect(368, winY, 4, winH);
    ctx.fillRect(588, winY, 4, winH);

    ctx.restore();

    // Overhead crane beam & bay ceiling ribs
    ctx.fillStyle = "#080f1f";
    ctx.fillRect(0, 0, STAGE_W, 18);
    ctx.fillStyle = "#182b4f";
    ctx.fillRect(0, 18, STAGE_W, 3);

    // Docked shuttle airlock bulkhead behind Level 9 start deck
    ctx.fillStyle = "#12203b";
    ctx.fillRect(32, 396, 44, 59);
    ctx.fillStyle = "#192d52";
    ctx.fillRect(38, 404, 32, 51);
    ctx.fillStyle = "rgba(255, 176, 32, 0.35)";
    ctx.fillRect(42, 392, 24, 3);
  }

  function drawBeaconStationBackdrop() {
    // Deep-space exterior sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, STAGE_H);
    skyGrad.addColorStop(0, "#040812");
    skyGrad.addColorStop(0.65, "#070f21");
    skyGrad.addColorStop(1, "#0b1730");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);

    // Crisp space stars
    [
      [42, 42], [116, 86], [198, 34], [276, 72], [354, 46], [438, 92],
      [524, 38], [614, 78], [704, 42], [796, 88], [886, 48], [928, 114],
      [154, 240], [386, 286], [712, 206], [858, 312], [68, 360]
    ].forEach(([sx, sy], idx) => {
      const twinkle = (Math.floor(game.globalTime * 2 + idx) % 4 === 0) ? 0.55 : 0.25;
      ctx.fillStyle = `rgba(246, 243, 234, ${twinkle})`;
      ctx.fillRect(sx, sy, 2, 2);
    });

    // Distant curved Earth limb in lower-right space background
    ctx.save();
    ctx.beginPath();
    ctx.arc(840, 880, 500, Math.PI * 1.15, Math.PI * 1.75);
    ctx.fillStyle = "rgba(19, 66, 120, 0.35)";
    ctx.fill();
    ctx.strokeStyle = "rgba(56, 232, 255, 0.24)";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();

    // Distant exterior station trusses and solar array wings (dim silhouette)
    ctx.fillStyle = "#0e1930";
    ctx.fillRect(280, 42, 410, 12);
    ctx.fillStyle = "#132342";
    for (let sx = 300; sx < 680; sx += 36) {
      ctx.fillRect(sx, 20, 26, 22);
      ctx.fillRect(sx, 54, 26, 22);
    }

    // Main station support tower under Beacon Station deck & central spine
    ctx.fillStyle = "#0d172c";
    ctx.fillRect(108, 215, 24, STAGE_H - 223);
    ctx.fillRect(838, 281, 20, STAGE_H - 289);
    ctx.fillStyle = "#142444";
    for (let ty = 232; ty < STAGE_H - 24; ty += 36) {
      ctx.fillRect(112, ty, 16, 4);
    }

    // Background comms dish silhouette near right station wing
    ctx.fillStyle = "#111e38";
    ctx.fillRect(465, 389, 12, STAGE_H - 397);
    ctx.fillRect(722, 68, 10, 125);
    ctx.fillStyle = "#1a2f56";
    ctx.fillRect(704, 62, 46, 8);
    const pulse = Math.floor(game.globalTime * 2.5) % 2 === 0;
    ctx.fillStyle = pulse ? "rgba(56, 232, 255, 0.45)" : "rgba(255, 176, 32, 0.25)";
    ctx.fillRect(725, 56, 4, 6);
  }

  function drawBackground() {
    // Dark navy workshop backdrop
    ctx.fillStyle = "#0b1324";
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);

    if (isTrainingBay()) {
      drawTrainingBayWorkshopBackdrop();
    } else if (isCampaignLevel(3)) {
      drawCoreChamberBackdrop();
    } else if (isCampaignLevel(4)) {
      drawAssemblyLineBackdrop();
    } else if (isLaunchBay()) {
      drawLaunchBayBackdrop();
    } else if (isRooftopRelay()) {
      drawRooftopRelayBackdrop();
    } else if (isSkyFreight()) {
      drawSkyFreightBackdrop();
    } else if (isExtractionPoint()) {
      drawExtractionPointBackdrop();
    } else if (isOrbitalDock()) {
      drawOrbitalDockBackdrop();
    } else if (isBeaconStation()) {
      drawBeaconStationBackdrop();
    }

    // Subtle blueprint grid
    const hasCustomBackdrop =
      isTrainingBay() ||
      isCampaignLevel(3) ||
      isCampaignLevel(4) ||
      isLaunchBay() ||
      isRooftopRelay() ||
      isSkyFreight() ||
      isExtractionPoint() ||
      isOrbitalDock() ||
      isBeaconStation();
    ctx.strokeStyle = hasCustomBackdrop ? "rgba(56, 232, 255, 0.035)" : "rgba(56, 232, 255, 0.055)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= STAGE_W; x += 48) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, STAGE_H);
    }
    for (let y = 0; y <= STAGE_H; y += 48) {
      ctx.moveTo(0, y);
      ctx.lineTo(STAGE_W, y);
    }
    ctx.stroke();

    if (!hasCustomBackdrop) {
      // Subtle workshop wall panels
      ctx.fillStyle = "rgba(255, 255, 255, 0.02)";
      ctx.fillRect(24, 24, 180, 90);
      ctx.fillRect(756, 24, 180, 90);
    }

    // Pit danger indicator strip along bottom edge
    ctx.fillStyle = "rgba(255, 176, 32, 0.14)";
    ctx.fillRect(0, STAGE_H - 8, STAGE_W, 8);
  }

  function drawPlatforms() {
    if (!game.level) return;

    const trainingBay = isTrainingBay();

    if (!trainingBay) {
      // Chamber guide labels (e.g. OBSERVE, SAFE REST, LONG JUMP)
      ctx.font = "700 11px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      game.level.labels.forEach((lbl) => {
        ctx.fillStyle = "rgba(166, 183, 212, 0.72)";
        ctx.fillText(lbl.text, lbl.x, lbl.y);
      });
    }

    // Static platforms
    game.level.platforms.forEach((plat, idx) => {
      if (trainingBay) {
        const isDock = idx === 0;

        // Soft cyan upward maintenance dock light above the starting platform
        if (isDock) {
          const glow = ctx.createLinearGradient(0, plat.y - 38, 0, plat.y);
          glow.addColorStop(0, "rgba(56, 232, 255, 0)");
          glow.addColorStop(1, "rgba(56, 232, 255, 0.18)");
          ctx.fillStyle = glow;
          ctx.fillRect(plat.x + 12, plat.y - 38, plat.w - 24, 38);
        }

        // Darker metal sides and base for crisp contrast against top landing deck
        ctx.fillStyle = isDock ? "#121f3a" : "#0f1b33";
        ctx.fillRect(plat.x, plat.y, plat.w, plat.h);

        // Dark underside shadow lip
        ctx.fillStyle = "#081020";
        ctx.fillRect(plat.x, plat.y + plat.h - 4, plat.w, 4);

        // Steel vertical panel seams on platform sides
        ctx.fillStyle = "#1b2e52";
        for (let sx = plat.x + 28; sx < plat.x + plat.w - 14; sx += 32) {
          ctx.fillRect(sx, plat.y + 6, 2, plat.h - 10);
        }

        // Bright, solid top landing edge
        ctx.fillStyle = "#38e8ff";
        ctx.fillRect(plat.x, plat.y, plat.w, 5);
        ctx.fillStyle = "#a6f8ff";
        ctx.fillRect(plat.x, plat.y, plat.w, 2);

        // Metallic side border & rivets
        ctx.strokeStyle = "#263f6e";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(plat.x + 0.5, plat.y + 0.5, plat.w - 1, plat.h - 1);

        ctx.fillStyle = "#7f93b8";
        ctx.fillRect(plat.x + 5, plat.y + 9, 3, 3);
        ctx.fillRect(plat.x + plat.w - 8, plat.y + 9, 3, 3);

        if (isDock) {
          // Maintenance dock beacon posts & subtle amber corner stripes
          ctx.fillStyle = "#263f6e";
          ctx.fillRect(plat.x + 4, plat.y - 6, 4, 6);
          ctx.fillRect(plat.x + plat.w - 8, plat.y - 6, 4, 6);
          ctx.fillStyle = "#38e8ff";
          ctx.fillRect(plat.x + 5, plat.y - 5, 2, 2);
          ctx.fillRect(plat.x + plat.w - 7, plat.y - 5, 2, 2);

          ctx.fillStyle = "#b87c1a";
          ctx.fillRect(plat.x + 4, plat.y + plat.h - 6, 10, 3);
          ctx.fillRect(plat.x + plat.w - 14, plat.y + plat.h - 6, 10, 3);
        }
        return;
      }

      ctx.fillStyle = "#1a2c4f";
      ctx.fillRect(plat.x, plat.y, plat.w, plat.h);

      // Cyan jump-module friendly top surface
      ctx.fillStyle = plat.isCheckpoint ? "#5effc8" : "#38e8ff";
      ctx.fillRect(plat.x, plat.y, plat.w, 5);

      // Side border & rivets
      ctx.strokeStyle = "rgba(56, 232, 255, 0.35)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(plat.x + 0.5, plat.y + 0.5, plat.w - 1, plat.h - 1);

      ctx.fillStyle = "rgba(246, 243, 234, 0.35)";
      ctx.fillRect(plat.x + 5, plat.y + 9, 3, 3);
      ctx.fillRect(plat.x + plat.w - 8, plat.y + 9, 3, 3);

      if (plat.isCheckpoint) {
        const cx = plat.x + plat.w / 2;
        ctx.fillStyle = "rgba(94, 255, 200, 0.2)";
        ctx.fillRect(cx - 22, plat.y - 6, 44, 6);
        ctx.fillStyle = "#5effc8";
        ctx.font = "700 10px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("CHECKPOINT", cx, plat.y - 10);
      }

      // Launch Bay low overhead beam & Rooftop Relay overhang underside caution trim
      if ((isLaunchBay() || isRooftopRelay()) && idx === 1) {
        ctx.fillStyle = "#ffb020";
        for (let bx = plat.x + 6; bx < plat.x + plat.w - 10; bx += 18) {
          ctx.fillRect(bx, plat.y + plat.h - 4, 10, 4);
        }
      }

      // Extraction Point shuttle landing pad markings
      if (isExtractionPoint() && idx === 5) {
        ctx.fillStyle = "#ffb020";
        ctx.fillRect(plat.x + 12, plat.y + plat.h - 5, 22, 3);
        ctx.fillRect(plat.x + plat.w - 34, plat.y + plat.h - 5, 22, 3);
        ctx.fillStyle = "#c8d9f5";
        ctx.font = "700 10px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("SHUTTLE LANDING PAD", plat.x + plat.w - 78, plat.y + plat.h - 8);
      }
    });

    if (trainingBay) {
      // Stencil Training Bay labels neatly on platform metal faces so batteries never overlap them
      const bayTags = [
        { platIndex: 0, text: "MAINTENANCE DOCK" },
        { platIndex: 1, text: "LOW" },
        { platIndex: 2, text: "MED" },
        { platIndex: 5, text: "BONUS" },
        { platIndex: 6, text: "HIGH" }
      ];
      ctx.font = "700 10px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      bayTags.forEach((tag) => {
        const plat = game.level.platforms[tag.platIndex];
        if (!plat) return;
        ctx.fillStyle = "#c8d9f5";
        ctx.fillText(tag.text, plat.x + plat.w / 2, plat.y + plat.h - 7);
      });
    }

    // Moving shuttle platforms & vertical lifts + visible rail paths
    game.level.movingPlatforms.forEach((mp) => {
      const isVertical =
        mp.yMin !== undefined && mp.yMax !== undefined && mp.yMax > mp.yMin;

      if (isVertical) {
        const railX = Math.round(mp.x + mp.w / 2);
        // Vertical lift guide track & end-stop brackets
        ctx.save();
        ctx.strokeStyle = "rgba(56, 232, 255, 0.32)";
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(railX, mp.yMin);
        ctx.lineTo(railX, mp.yMax + mp.h);
        ctx.stroke();
        ctx.restore();

        // Top & bottom stop brackets
        ctx.fillStyle = "#263f6e";
        ctx.fillRect(mp.x + 12, mp.yMin - 3, mp.w - 24, 3);
        ctx.fillRect(mp.x + 12, mp.yMax + mp.h, mp.w - 24, 3);
        ctx.fillStyle = "#ffb020";
        ctx.fillRect(railX - 4, mp.yMin - 4, 8, 2);
        ctx.fillRect(railX - 4, mp.yMax + mp.h + 2, 8, 2);

        // Lift carriage deck
        ctx.fillStyle = "#1b3056";
        ctx.fillRect(mp.x, mp.y, mp.w, mp.h);
        ctx.fillStyle = mp.pauseTimer > 0 ? "#5effc8" : "#38e8ff";
        ctx.fillRect(mp.x, mp.y, mp.w, 5);
        ctx.fillStyle = "#ffb020";
        ctx.fillRect(mp.x + 4, mp.y + mp.h - 4, 12, 3);
        ctx.fillRect(mp.x + mp.w - 16, mp.y + mp.h - 4, 12, 3);
        return;
      }

      // Dashed horizontal rail showing movement range
      ctx.save();
      ctx.strokeStyle = "rgba(56, 232, 255, 0.25)";
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(mp.xMin + 8, mp.y + mp.h / 2);
      ctx.lineTo(mp.xMax + mp.w - 8, mp.y + mp.h / 2);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = "#203864";
      ctx.fillRect(mp.x, mp.y, mp.w, mp.h);
      ctx.fillStyle = "#38e8ff";
      ctx.fillRect(mp.x, mp.y, mp.w, 5);

      // Thruster underside glow
      ctx.fillStyle = "rgba(56, 232, 255, 0.45)";
      ctx.fillRect(mp.x + 14, mp.y + mp.h, 16, 3);
      ctx.fillRect(mp.x + mp.w - 30, mp.y + mp.h, 16, 3);
    });
  }

  function drawHazards() {
    if (!game.level) return;

    // Patrolling spark drones
    game.level.patrolHazards.forEach((hz) => {
      // Patrol rail line
      ctx.strokeStyle = "rgba(255, 176, 32, 0.22)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(hz.xMin, hz.y + hz.h - 2);
      ctx.lineTo(hz.xMax + hz.w, hz.y + hz.h - 2);
      ctx.stroke();

      // Drone body
      ctx.fillStyle = "#3b2314";
      ctx.fillRect(hz.x, hz.y + 4, hz.w, hz.h - 4);
      ctx.fillStyle = "#ffb020";
      ctx.fillRect(hz.x + 2, hz.y, hz.w - 4, 6);

      // Flashing amber core & '!' accessibility marker
      const pulse = 0.65 + 0.35 * Math.sin(game.globalTime * 10);
      ctx.fillStyle = `rgba(255, 109, 31, ${pulse})`;
      ctx.fillRect(hz.x + 6, hz.y + 9, hz.w - 12, 10);

      ctx.fillStyle = "#0b1324";
      ctx.font = "700 11px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("!", hz.x + hz.w / 2, hz.y + 18);
    });

    // Switching hazards (OFF -> WARN -> ON)
    game.level.switchHazards.forEach((sh) => {
      // Base emitter plate
      ctx.fillStyle = "#2b1f20";
      ctx.fillRect(sh.x, sh.y + sh.h - 6, sh.w, 6);

      if (sh.phase === "OFF") {
        ctx.strokeStyle = "rgba(156, 192, 232, 0.5)";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(sh.x + 2, sh.y + sh.h - 10, sh.w - 4, 4);
        ctx.fillStyle = "rgba(14, 23, 44, 0.86)";
        ctx.fillRect(sh.x + sh.w / 2 - 28, sh.y - 17, 56, 14);
        ctx.strokeStyle = "rgba(156, 192, 232, 0.55)";
        ctx.lineWidth = 1;
        ctx.strokeRect(sh.x + sh.w / 2 - 28, sh.y - 17, 56, 14);
        ctx.fillStyle = "#b8d0eb";
        ctx.font = "700 9px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("OFF / SAFE", sh.x + sh.w / 2, sh.y - 7);
      } else if (sh.phase === "WARN") {
        const blink = Math.floor(game.globalTime * 12) % 2 === 0;
        const warnRatio = Math.min(1, sh.timer / Math.max(0.1, sh.warnDuration));
        ctx.fillStyle = blink ? "rgba(255, 176, 32, 0.52)" : "rgba(255, 176, 32, 0.22)";
        ctx.fillRect(sh.x, sh.y + 4, sh.w, sh.h - 10);
        ctx.strokeStyle = "#ffb020";
        ctx.lineWidth = 2;
        ctx.strokeRect(sh.x, sh.y + 4, sh.w, sh.h - 10);
        // Warning charge-up progress bar
        ctx.fillStyle = "#ffd166";
        ctx.fillRect(sh.x + 2, sh.y + sh.h - 5, Math.round((sh.w - 4) * warnRatio), 3);

        ctx.fillStyle = "rgba(14, 23, 44, 0.92)";
        ctx.fillRect(sh.x + sh.w / 2 - 31, sh.y - 17, 62, 14);
        ctx.strokeStyle = "#ffb020";
        ctx.lineWidth = 1;
        ctx.strokeRect(sh.x + sh.w / 2 - 31, sh.y - 17, 62, 14);
        ctx.fillStyle = "#ffb020";
        ctx.font = "700 10px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("! WARNING", sh.x + sh.w / 2, sh.y - 7);
      } else if (sh.phase === "ON") {
        // Active amber energy spikes/arc
        ctx.fillStyle = "#ff6d1f";
        ctx.fillRect(sh.x, sh.y, sh.w, sh.h - 5);
        ctx.fillStyle = "#ffd166";
        for (let sx = sh.x + 6; sx < sh.x + sh.w - 6; sx += 14) {
          ctx.beginPath();
          ctx.moveTo(sx, sh.y + sh.h - 6);
          ctx.lineTo(sx + 5, sh.y - 4);
          ctx.lineTo(sx + 10, sh.y + sh.h - 6);
          ctx.fill();
        }
        ctx.fillStyle = "rgba(38, 16, 8, 0.92)";
        ctx.fillRect(sh.x + sh.w / 2 - 28, sh.y - 22, 56, 14);
        ctx.strokeStyle = "#ff6d1f";
        ctx.lineWidth = 1;
        ctx.strokeRect(sh.x + sh.w / 2 - 28, sh.y - 22, 56, 14);
        ctx.fillStyle = "#ffd166";
        ctx.font = "700 10px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("! ACTIVE", sh.x + sh.w / 2, sh.y - 12);
      }
    });
  }

  /**
   * Draws an animated sliding-panel door (Training Bay) or escape hatch (Launch Bay).
   */
  function drawAnimatedDoorExit(ex, pulse, signLabel, isEscapeHatch) {
    const openRatio = game.exitAnimActive
      ? Math.min(1, game.exitAnimTimer / game.exitAnimDuration)
      : 0;

    // Ambient door halo
    ctx.fillStyle = isEscapeHatch
      ? `rgba(255, 176, 32, ${0.14 + openRatio * 0.25})`
      : `rgba(56, 232, 255, ${0.14 + openRatio * 0.22})`;
    ctx.fillRect(ex.x - 8, ex.y - 6, ex.w + 16, ex.h + 6);

    // Steel door frame & bolts
    ctx.fillStyle = isEscapeHatch ? "#2c4575" : "#263d69";
    ctx.fillRect(ex.x - 4, ex.y - 3, ex.w + 8, ex.h + 3);
    if (isEscapeHatch) {
      // Caution amber corner trims on escape hatch frame
      ctx.fillStyle = "#ffb020";
      ctx.fillRect(ex.x - 4, ex.y - 3, 6, 4);
      ctx.fillRect(ex.x + ex.w - 2, ex.y - 3, 6, 4);
    }
    ctx.fillStyle = "#8fa5cc";
    ctx.fillRect(ex.x - 2, ex.y, 2, 2);
    ctx.fillRect(ex.x + ex.w, ex.y, 2, 2);

    // Interior glowing bay revealed as panels slide open
    const innerX = ex.x + 2;
    const innerY = ex.y + 2;
    const innerW = ex.w - 4;
    const innerH = ex.h - 2;

    ctx.fillStyle = "#091529";
    ctx.fillRect(innerX, innerY, innerW, innerH);
    ctx.fillStyle =
      openRatio > 0
        ? isEscapeHatch
          ? "#fff0b3"
          : "#8ef4ff"
        : `rgba(56, 232, 255, ${0.28 * pulse})`;
    ctx.fillRect(innerX + 2, innerY + 2, innerW - 4, innerH - 2);

    // Sliding steel door panels clipped to doorway interior
    ctx.save();
    ctx.beginPath();
    ctx.rect(innerX, innerY, innerW, innerH);
    ctx.clip();

    const halfW = innerW / 2;
    const slidePx = Math.round(openRatio * (halfW - 1));
    const leftX = innerX - slidePx;
    const rightX = innerX + halfW + slidePx;

    [leftX, rightX].forEach((panelX, sideIdx) => {
      ctx.fillStyle = isEscapeHatch ? "#1d325c" : "#192d52";
      ctx.fillRect(panelX, innerY, halfW, innerH);
      ctx.fillStyle = "#2b4575";
      ctx.fillRect(panelX + 2, innerY + 10, halfW - 4, 3);
      ctx.fillRect(panelX + 2, innerY + 24, halfW - 4, 3);
      ctx.fillRect(panelX + 2, innerY + 38, halfW - 4, 3);
      const seamX = sideIdx === 0 ? panelX + halfW - 2 : panelX;
      ctx.fillStyle = "#5c78ab";
      ctx.fillRect(seamX, innerY, 2, innerH);
      ctx.fillStyle = isEscapeHatch ? "#ffb020" : "#38e8ff";
      ctx.fillRect(seamX, innerY + 18, 2, 12);
    });

    ctx.restore();

    // Lit sign mounted above door/hatch
    const signW = Math.max(ex.w + 8, isEscapeHatch ? 58 : 46);
    const signH = 15;
    const signX = Math.round(ex.x + ex.w / 2 - signW / 2);
    const signY = ex.y - 21;
    ctx.fillStyle = isEscapeHatch ? "rgba(255, 176, 32, 0.2)" : "rgba(56, 232, 255, 0.22)";
    ctx.fillRect(signX - 2, signY - 2, signW + 4, signH + 4);
    ctx.fillStyle = "#0a1326";
    ctx.fillRect(signX, signY, signW, signH);
    ctx.strokeStyle = isEscapeHatch ? "#ffb020" : "#38e8ff";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(signX + 0.5, signY + 0.5, signW - 1, signH - 1);

    ctx.fillStyle = "#f6f3ea";
    ctx.font = "700 10px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(signLabel, ex.x + ex.w / 2, signY + 11);
    ctx.fillStyle = openRatio > 0 ? "#5effc8" : "#ffb020";
    ctx.fillRect(signX + 3, signY + 3, 3, 3);
  }

  /**
   * Draws the Extraction Point shuttle resting on the landing pad and animates
   * its boarding door closing + thruster liftoff when the robot boards.
   */
  function drawExtractionShuttleExit(ex, pulse) {
    const t = game.exitAnimActive
      ? Math.min(1, game.exitAnimTimer / game.exitAnimDuration)
      : 0;
    const doorClosedRatio = game.exitAnimActive ? Math.min(1, t / 0.28) : 0;
    const liftPhase = game.exitAnimActive ? Math.max(0, (t - 0.28) / 0.72) : 0;
    const liftPx = Math.round(liftPhase * liftPhase * 245);
    const padY = ex.y + ex.h;
    const sx = ex.x - 18;
    const sw = 104;
    const sh = 54;
    const sy = padY - sh - liftPx;

    // Pad beacon light halo while waiting for boarding
    if (!game.exitAnimActive) {
      ctx.fillStyle = `rgba(56, 232, 255, ${0.14 * pulse})`;
      ctx.fillRect(sx - 6, padY - 10, sw + 12, 10);
    }

    // Thruster ignition plumes below shuttle during liftoff
    if (game.exitAnimActive && t > 0.14) {
      const flicker = Math.sin(game.globalTime * 45) * 4;
      const flameH = Math.round(14 + liftPhase * 22 + flicker);
      [sx + 16, sx + sw - 32].forEach((fx) => {
        ctx.fillStyle = "rgba(255, 176, 32, 0.85)";
        ctx.fillRect(fx, sy + sh, 16, flameH);
        ctx.fillStyle = "#fff0b3";
        ctx.fillRect(fx + 3, sy + sh, 10, Math.max(6, flameH - 8));
      });
    }

    // Landing skids / struts (tuck in slightly once airborne)
    const legH = liftPx > 12 ? 3 : 6;
    ctx.fillStyle = "#5c78ab";
    ctx.fillRect(sx + 12, sy + sh - 2, 12, legH);
    ctx.fillRect(sx + sw - 24, sy + sh - 2, 12, legH);

    // Main shuttle hull
    ctx.fillStyle = "#223966";
    ctx.fillRect(sx, sy + 8, sw, sh - 10);
    // Upper roof fuselage
    ctx.fillStyle = "#2f4c82";
    ctx.fillRect(sx + 10, sy, sw - 24, 14);
    // Forward tapered nose (facing right toward open sky)
    ctx.fillStyle = "#294478";
    ctx.fillRect(sx + sw - 4, sy + 14, 14, sh - 18);
    ctx.fillRect(sx + sw + 10, sy + 22, 8, sh - 28);
    // Tail stabilizer fin
    ctx.fillStyle = "#1b2e54";
    ctx.fillRect(sx - 10, sy - 6, 14, 22);
    ctx.fillStyle = "#ffb020";
    ctx.fillRect(sx - 8, sy - 4, 8, 4);

    // Amber safety hull stripe
    ctx.fillStyle = "#ffb020";
    ctx.fillRect(sx + 4, sy + sh - 10, sw - 4, 4);

    // Glowing cockpit canopy
    ctx.fillStyle = "#38e8ff";
    ctx.fillRect(sx + sw - 18, sy + 12, 18, 12);
    ctx.fillStyle = "#b5fbff";
    ctx.fillRect(sx + sw - 14, sy + 14, 10, 4);

    // Boarding bay doorway aligned with exit hitbox
    const bayX = ex.x + 10;
    const bayY = sy + 14;
    const bayW = 36;
    const bayH = sh - 18;
    ctx.fillStyle = "#081224";
    ctx.fillRect(bayX, bayY, bayW, bayH);
    ctx.strokeStyle = "#38e8ff";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bayX + 0.5, bayY + 0.5, bayW - 1, bayH - 1);

    if (doorClosedRatio < 0.99) {
      ctx.fillStyle = `rgba(94, 255, 200, ${0.38 * pulse * (1 - doorClosedRatio)})`;
      ctx.fillRect(bayX + 2, bayY + 2, bayW - 4, bayH - 4);
    }

    // Sliding shuttle hatch door closing up when robot boards
    if (doorClosedRatio > 0) {
      const coverH = Math.round(bayH * doorClosedRatio);
      ctx.fillStyle = "#2c4575";
      ctx.fillRect(bayX + 1, bayY + bayH - coverH, bayW - 2, coverH);
      ctx.fillStyle = "#5effc8";
      ctx.fillRect(bayX + 4, bayY + bayH - coverH + 2, bayW - 8, 2);
    }

    // Lit SHUTTLE boarding beacon above fuselage while waiting
    if (!game.exitAnimActive) {
      const signW = 72;
      const signH = 15;
      const signX = Math.round(ex.x + ex.w / 2 - signW / 2);
      const signY = sy - 22;
      ctx.fillStyle = "rgba(56, 232, 255, 0.2)";
      ctx.fillRect(signX - 2, signY - 2, signW + 4, signH + 4);
      ctx.fillStyle = "#0a1326";
      ctx.fillRect(signX, signY, signW, signH);
      ctx.strokeStyle = "#5effc8";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(signX + 0.5, signY + 0.5, signW - 1, signH - 1);
      ctx.fillStyle = "#f6f3ea";
      ctx.font = "700 10px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("SHUTTLE", signX + signW / 2, signY + 11);
    }
  }

  /**
   * Draws the Level 10 Rescue Beacon spire and animates an energizing signal
   * pulse & skyward transmission beam when activated by the robot.
   */
  function drawRescueBeaconExit(ex, pulse) {
    const t = game.exitAnimActive
      ? Math.min(1, game.exitAnimTimer / game.exitAnimDuration)
      : 0;
    const cx = Math.round(ex.x + ex.w / 2);
    const baseY = ex.y + ex.h;

    // Expanding signal beam & pulse halo when activated
    if (game.exitAnimActive) {
      const beamAlpha = Math.min(0.85, t * 1.4);
      const beamW = Math.round(8 + Math.sin(t * 24) * 3 + t * 10);
      ctx.fillStyle = `rgba(56, 232, 255, ${beamAlpha * 0.45})`;
      ctx.fillRect(cx - beamW / 2 - 4, 0, beamW + 8, ex.y + 18);
      ctx.fillStyle = `rgba(210, 252, 255, ${beamAlpha})`;
      ctx.fillRect(cx - beamW / 2, 0, beamW, ex.y + 18);

      const ringR = Math.round(14 + t * 68);
      ctx.save();
      ctx.strokeStyle = t > 0.4 ? "rgba(94, 255, 200, 0.7)" : "rgba(255, 176, 32, 0.7)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, ex.y + 26, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Idle ambient aura
    ctx.fillStyle = `rgba(56, 232, 255, ${0.14 * pulse + t * 0.25})`;
    ctx.fillRect(ex.x - 6, ex.y + 12, ex.w + 12, ex.h - 12);

    // Pedestal base
    ctx.fillStyle = "#1c3057";
    ctx.fillRect(ex.x + 2, baseY - 14, ex.w - 4, 14);
    ctx.fillStyle = "#ffb020";
    ctx.fillRect(ex.x + 6, baseY - 5, ex.w - 12, 3);

    // Side structural fins & central housing
    ctx.fillStyle = "#263f6e";
    ctx.fillRect(ex.x + 8, ex.y + 22, ex.w - 16, ex.h - 36);
    ctx.fillStyle = "#3a5b99";
    ctx.fillRect(ex.x + 4, ex.y + 32, 5, 20);
    ctx.fillRect(ex.x + ex.w - 9, ex.y + 32, 5, 20);

    // Glowing cyan energy core
    const coreColor = game.exitAnimActive ? "#d8ffff" : "#38e8ff";
    ctx.fillStyle = "#081224";
    ctx.fillRect(cx - 8, ex.y + 26, 16, 26);
    ctx.fillStyle = coreColor;
    ctx.fillRect(cx - 5, ex.y + 29, 10, 20);

    // Upper transponder spire & top emitter orb
    ctx.fillStyle = "#5c78ab";
    ctx.fillRect(cx - 2, ex.y + 6, 4, 18);
    ctx.fillStyle = "#ffb020";
    ctx.fillRect(cx - 7, ex.y + 16, 14, 3);
    ctx.fillStyle = game.exitAnimActive ? "#fff4bd" : `rgba(94, 255, 200, ${0.65 + 0.35 * pulse})`;
    ctx.fillRect(cx - 5, ex.y, 10, 8);

    // Lit BEACON sign above spire
    const signW = 64;
    const signH = 15;
    const signX = Math.round(cx - signW / 2);
    const signY = ex.y - 21;
    ctx.fillStyle = "rgba(94, 255, 200, 0.2)";
    ctx.fillRect(signX - 2, signY - 2, signW + 4, signH + 4);
    ctx.fillStyle = "#0a1326";
    ctx.fillRect(signX, signY, signW, signH);
    ctx.strokeStyle = game.exitAnimActive ? "#5effc8" : "#38e8ff";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(signX + 0.5, signY + 0.5, signW - 1, signH - 1);
    ctx.fillStyle = "#f6f3ea";
    ctx.font = "700 10px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("BEACON", cx, signY + 11);
  }

  function drawBatteriesAndExit() {
    if (!game.level) return;

    // Cyan pickup batteries
    game.level.batteries.forEach((bat, i) => {
      if (game.collectedBatteries.has(bat.id)) return;
      const bob = Math.sin(game.globalTime * 4 + i) * 3.5;
      const bx = bat.x - 9;
      const by = bat.y - 12 + bob;

      // Glow
      ctx.fillStyle = "rgba(56, 232, 255, 0.2)";
      ctx.fillRect(bx - 3, by - 3, 24, 30);

      // Battery terminal cap & cell body
      ctx.fillStyle = "#f6f3ea";
      ctx.fillRect(bx + 5, by - 3, 8, 3);
      ctx.fillStyle = "#0e2240";
      ctx.fillRect(bx, by, 18, 24);
      ctx.strokeStyle = "#38e8ff";
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, 18, 24);

      // Cyan energy fill + '+' symbol
      ctx.fillStyle = "#38e8ff";
      ctx.fillRect(bx + 3, by + 4, 12, 16);
      ctx.fillStyle = "#081224";
      ctx.font = "700 12px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("+", bat.x, by + 16);
    });

    // Exit Terminal
    const ex = game.level.exit;
    const pulse = 0.7 + 0.3 * Math.sin(game.globalTime * 5);

    if (isTrainingBay()) {
      drawAnimatedDoorExit(ex, pulse, "EXIT", false);
      return;
    }

    if (isLaunchBay()) {
      drawAnimatedDoorExit(ex, pulse, "HATCH", true);
      return;
    }

    if (isExtractionPoint()) {
      drawExtractionShuttleExit(ex, pulse);
      return;
    }

    if (isBeaconStation()) {
      drawRescueBeaconExit(ex, pulse);
      return;
    }

    ctx.fillStyle = `rgba(56, 232, 255, ${0.14 * pulse})`;
    ctx.fillRect(ex.x - 6, ex.y - 6, ex.w + 12, ex.h + 6);

    ctx.fillStyle = "#102342";
    ctx.fillRect(ex.x, ex.y, ex.w, ex.h);
    ctx.strokeStyle = "#38e8ff";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(ex.x, ex.y, ex.w, ex.h);

    // Inner portal glow
    ctx.fillStyle = `rgba(56, 232, 255, ${0.45 * pulse})`;
    ctx.fillRect(ex.x + 6, ex.y + 8, ex.w - 12, ex.h - 10);

    // Clear EXIT label above terminal
    ctx.fillStyle = "#f6f3ea";
    ctx.font = "700 11px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("EXIT", ex.x + ex.w / 2, ex.y - 9);
  }

  /**
   * Draws Unit G0045 on a 14x18 pixel-art grid (2px per pixel = 28x36 hitbox).
   * Supports three distinct poses: standing, charging with compressed springs,
   * and airborne with extended spring legs, mirrored to match facing direction.
   */
  function drawRobotSprite(targetCtx, x, y, w, h, options) {
    const {
      facing = 1,
      charge = 0,
      isCharging = false,
      grounded = true,
      walkCycle = 0,
      squash = 0,
      blinkAlpha = 1
    } = options;

    targetCtx.save();
    targetCtx.globalAlpha = blinkAlpha;

    const px = w / 14; // 2px per art pixel at 28x36
    const footY = y + h;

    // Determine pose offsets while keeping boots aligned with the hitbox bottom
    const crouchPx = isCharging
      ? Math.round(2 + charge * 4)
      : Math.round(squash * 5);
    const airLiftPx = !grounded && !isCharging ? 2 : 0;
    const upperY = Math.round(y + crouchPx - airLiftPx);

    // Helper to draw rectangles on the 14-unit horizontal grid, mirrored by facing
    const rx = (gx, gw) => (facing >= 0 ? x + gx * px : x + (14 - gx - gw) * px);
    const fillGrid = (gx, gyOffsetPx, gw, ghPx, color) => {
      targetCtx.fillStyle = color;
      targetCtx.fillRect(Math.round(rx(gx, gw)), Math.round(upperY + gyOffsetPx), Math.round(gw * px), Math.round(ghPx));
    };

    // Charging aura around compressed spring module
    if (isCharging && charge > 0.02) {
      const glowRadius = 18 + charge * 16;
      const centerX = x + w / 2;
      const centerY = footY - 8;
      const grad = targetCtx.createRadialGradient(centerX, centerY, 4, centerX, centerY, glowRadius);
      grad.addColorStop(0, charge > 0.8 ? "rgba(255, 210, 76, 0.55)" : "rgba(56, 232, 255, 0.52)");
      grad.addColorStop(1, "rgba(56, 232, 255, 0)");
      targetCtx.fillStyle = grad;
      targetCtx.beginPath();
      targetCtx.arc(centerX, centerY, glowRadius, 0, Math.PI * 2);
      targetCtx.fill();
    }

    // --- 1. Rounded Metal Helmet (14px tall) ---
    // Stepped rounded dome
    fillGrid(4, 0, 6, 2, "#f6f3ea");   // Bright crown highlight
    fillGrid(2, 2, 10, 2, "#dce4f2");  // Upper dome
    fillGrid(3, 2, 6, 2, "#f6f3ea");   // Dome specular
    fillGrid(1, 4, 12, 8, "#dce4f2");  // Main helmet shell
    fillGrid(1, 4, 2, 8, "#8fa5cc");   // Back metallic shading
    fillGrid(0, 6, 1, 4, "#6f85ad");   // Back ear bolt
    fillGrid(13, 6, 1, 3, "#9ab0d6");  // Front ear rim
    fillGrid(2, 12, 10, 2, "#7f93b8"); // Chin rim

    // --- 2. Dark Visor with Two Cyan Eyes ---
    fillGrid(4.5, 4.5, 8, 6.5, "#0d172b"); // Recessed dark visor
    fillGrid(5, 4.5, 7, 1.5, "#1a2d4f");   // Top visor bevel
    // Two glowing cyan eyes facing movement direction
    const eyeColor = "#38e8ff";
    const eyeGlint = "#c8fbff";
    fillGrid(5.5, 6.5, 2, 3, eyeColor);
    fillGrid(6, 6.5, 1, 1, eyeGlint);
    fillGrid(9.5, 6.5, 2, 3, eyeColor);
    fillGrid(10, 6.5, 1, 1, eyeGlint);

    // --- 3. Torso & Small Amber Battery Light ---
    const torsoY = 14;
    fillGrid(2, torsoY, 10, 9, "#2d4570");     // Navy-steel torso
    fillGrid(2, torsoY, 10, 2, "#8fa5cc");     // Shoulder plate highlight
    fillGrid(2, torsoY + 7, 10, 2, "#1c2d4d"); // Lower chassis rim
    fillGrid(1, torsoY + 1, 1.5, 6, "#7f93b8"); // Back arm bumper
    fillGrid(11.5, torsoY + 1, 1.5, 6, "#dce4f2"); // Front arm bumper

    // Small amber chest battery light (brightens slightly while charging)
    fillGrid(6.5, torsoY + 2.5, 3.5, 4.5, "#101b33"); // Dark bezel
    fillGrid(7, torsoY + 3, 2.5, 3.5, isCharging ? "#ffc64a" : "#ffb020");
    fillGrid(7.5, torsoY + 3.5, 1, 1.5, "#fff0b3");

    // --- 4. Chunky Spring Legs (Standing / Charging / Airborne) ---
    const hipY = upperY + 23;
    const bootH = 4;
    const stride = grounded && !isCharging ? Math.round(Math.sin(walkCycle) * 1.5) : 0;

    // Draw a single chunky spring leg + boot between hipY and bootTopY
    const drawSpringLeg = (legGx, bootTopY, coilCount) => {
      const springTop = hipY;
      const springH = Math.max(3, bootTopY - springTop);
      const springCoreColor = isCharging && charge > 0.8 ? "#ffd24c" : "#38e8ff";

      // Dark backing strut inside the spring
      targetCtx.fillStyle = "#14223d";
      targetCtx.fillRect(Math.round(rx(legGx + 0.5, 2)), springTop, Math.round(2 * px), springH);

      // Stepped metallic & cyan energy coils
      for (let i = 0; i < coilCount; i++) {
        const cy = Math.round(springTop + (i * springH) / coilCount);
        const ch = Math.max(1, Math.round(springH / coilCount) - 1);
        const offset = i % 2 === 0 ? -0.3 : 0.3;
        targetCtx.fillStyle = i % 2 === 0 ? "#dce4f2" : springCoreColor;
        targetCtx.fillRect(Math.round(rx(legGx + offset, 3)), cy, Math.round(3 * px), Math.min(2, ch));
      }

      // Chunky boot with forward-facing toe
      targetCtx.fillStyle = "#8fa5cc";
      targetCtx.fillRect(Math.round(rx(legGx - 0.5, 4)), bootTopY, Math.round(4 * px), bootH);
      targetCtx.fillStyle = "#dce4f2";
      targetCtx.fillRect(Math.round(rx(legGx + 2, 1.5)), bootTopY, Math.round(1.5 * px), 2);
      targetCtx.fillStyle = "#485d85";
      targetCtx.fillRect(Math.round(rx(legGx - 0.5, 4)), bootTopY + bootH - 1, Math.round(4 * px), 1);
    };

    if (!grounded && !isCharging) {
      // Airborne pose: extended spring legs + subtle cyan thruster flare
      const airBootTop = footY - bootH;
      drawSpringLeg(3, airBootTop - 1, 4);
      drawSpringLeg(8.5, airBootTop, 4);

      targetCtx.fillStyle = "rgba(56, 232, 255, 0.78)";
      targetCtx.fillRect(Math.round(rx(3, 2.5)), footY - 1, Math.round(2.5 * px), 3);
      targetCtx.fillRect(Math.round(rx(8.5, 2.5)), footY, Math.round(2.5 * px), 3);
    } else if (isCharging) {
      // Charging pose: wider braced boots & tightly compressed glowing springs
      const chargeBootTop = footY - bootH;
      drawSpringLeg(2.5, chargeBootTop, 3);
      drawSpringLeg(8.5, chargeBootTop, 3);
    } else {
      // Standing / walking pose: grounded boots with crisp 3-coil springs
      const backBootTop = footY - bootH - Math.max(0, stride);
      const frontBootTop = footY - bootH - Math.max(0, -stride);
      drawSpringLeg(3, backBootTop, 3);
      drawSpringLeg(8.5, frontBootTop, 3);
    }

    targetCtx.restore();
  }

  function drawChargeMeter() {
    if (!robot.isCharging && robot.charge <= 0) return;

    const meterW = 10;
    const meterH = 44;
    // Place on right side of robot unless too close to right wall
    const onRight = robot.x + robot.w + 22 < STAGE_W;
    const mx = onRight ? robot.x + robot.w + 10 : robot.x - 20;
    const my = Math.max(8, robot.y - 6);

    // Meter housing
    ctx.fillStyle = "rgba(10, 18, 36, 0.9)";
    ctx.fillRect(mx - 2, my - 2, meterW + 4, meterH + 4);
    ctx.strokeStyle = "rgba(246, 243, 234, 0.65)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(mx - 1, my - 1, meterW + 2, meterH + 2);

    // Color transitions from cyan -> mint -> bright gold at high/max charge
    let fillColor = "#38e8ff";
    if (robot.charge >= 0.85) {
      fillColor = "#ffd24c";
    } else if (robot.charge >= 0.45) {
      fillColor = "#5effc8";
    }

    const fillH = Math.round(meterH * robot.charge);
    ctx.fillStyle = fillColor;
    ctx.fillRect(mx, my + (meterH - fillH), meterW, fillH);

    // Low / Med / High reference ticks
    ctx.fillStyle = "rgba(246, 243, 234, 0.5)";
    ctx.fillRect(mx, my + Math.round(meterH * 0.33), meterW, 1);
    ctx.fillRect(mx, my + Math.round(meterH * 0.66), meterW, 1);
  }

  function drawTutorialAndBanners() {
    if (game.tutorialVisible) {
      const boxW = 390;
      const boxH = 42;
      const bx = 24;
      const by = 286;

      ctx.fillStyle = "rgba(14, 23, 44, 0.94)";
      ctx.fillRect(bx, by, boxW, boxH);
      ctx.strokeStyle = "#38e8ff";
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, boxW, boxH);

      ctx.fillStyle = "#f6f3ea";
      ctx.font = "700 15px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Hold Space to charge. Release to jump.", bx + boxW / 2, by + 26);
    }

    if (game.roomBannerTimer > 0 && game.level) {
      const alpha = Math.min(1, game.roomBannerTimer);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "rgba(14, 23, 44, 0.88)";
      ctx.fillRect(STAGE_W / 2 - 150, 18, 300, 34);
      ctx.strokeStyle = "#38e8ff";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(STAGE_W / 2 - 150, 18, 300, 34);
      ctx.fillStyle = "#f6f3ea";
      ctx.font = "700 15px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(game.level.name, STAGE_W / 2, 40);
      ctx.restore();
    }
  }

  function drawEffects() {
    game.particles.forEach((p) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      ctx.restore();
    });

    ctx.font = "700 13px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    game.floatingTexts.forEach((ft) => {
      ctx.save();
      ctx.globalAlpha = Math.min(1, ft.life * 1.4);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    });
  }

  const menuBackdropLevel = LEVELS.getCampaignLevel(0);

  /**
   * Renders the Training Bay workshop scene with the pixel robot idling
   * on the Maintenance Dock behind menu overlays.
   */
  function renderMenuWorkshopScene() {
    const savedLevel = game.level;
    const savedMode = game.mode;
    const savedExitActive = game.exitAnimActive;
    const savedCollected = game.collectedBatteries;

    game.level = menuBackdropLevel;
    game.mode = "campaign";
    game.exitAnimActive = false;
    game.collectedBatteries = new Set();

    drawBackground();
    drawPlatforms();
    drawBatteriesAndExit();

    const dock = menuBackdropLevel.platforms[0];
    const idleX = dock.x + 54;
    const idleY = dock.y - robot.h;
    const idleBob = (Math.sin(game.globalTime * 2.2) + 1) * 0.5;
    drawRobotSprite(ctx, idleX, idleY, robot.w, robot.h, {
      facing: 1,
      charge: 0,
      isCharging: false,
      grounded: true,
      walkCycle: 0,
      squash: idleBob * 0.14,
      blinkAlpha: 1
    });

    game.level = savedLevel;
    game.mode = savedMode;
    game.exitAnimActive = savedExitActive;
    game.collectedBatteries = savedCollected;
  }

  function renderGame() {
    const inMenuBackdrop =
      game.state === "MENU" ||
      game.state === "LEVEL_SELECT" ||
      game.state === "HOW_TO";

    if (inMenuBackdrop) {
      renderMenuWorkshopScene();
      return;
    }

    drawBackground();
    drawPlatforms();
    drawHazards();
    drawBatteriesAndExit();

    if (game.level && game.state !== "LOADING") {
      const hideRobotInShuttle = isExtractionPoint() && game.state === "EXITING";
      if (!hideRobotInShuttle) {
        const blink =
          game.respawnFlash > 0 && Math.floor(game.respawnFlash * 16) % 2 === 0 ? 0.35 : 1;
        drawRobotSprite(ctx, robot.x, robot.y, robot.w, robot.h, {
          facing: robot.facing,
          charge: robot.charge,
          isCharging: robot.isCharging,
          grounded: robot.grounded,
          walkCycle: robot.walkCycle,
          squash: robot.squash,
          blinkAlpha: blink
        });
        drawChargeMeter();
      }
      drawTutorialAndBanners();
    }

    drawEffects();
  }

  // ------------------------------------------------------------------------
  // Main Loop & Loading Sequence
  // ------------------------------------------------------------------------
  let lastTimestamp = 0;

  function frame(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    // Cap delta time so tab switches or frame hiccups cannot cause tunneling
    const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
    lastTimestamp = timestamp;

    updateSimulation(dt);
    renderGame();
    requestAnimationFrame(frame);
  }

  function runLoadingSequence() {
    const barFill = document.getElementById("loading-bar-fill");
    const progressBar = document.getElementById("loading-progressbar");
    const statusText = document.getElementById("loading-status");
    const durationMs = 1150;
    let startTime = null;

    function stepLoading(now) {
      if (startTime === null) startTime = now;
      const progress = Math.min(1, (now - startTime) / durationMs);
      const pct = Math.round(progress * 100);
      barFill.style.width = `${pct}%`;
      progressBar.setAttribute("aria-valuenow", String(pct));

      if (progress < 0.45) {
        statusText.textContent = "Calibrating jump module...";
      } else if (progress < 0.85) {
        statusText.textContent = "Mapping test chambers...";
      } else {
        statusText.textContent = "Unit G0045 ready.";
      }

      // Draw animated charging robot on loading canvas
      loadingCtx.clearRect(0, 0, loadingCanvas.width, loadingCanvas.height);
      const cycle = (now / 1000) * 2.2;
      const chargeDemo = (Math.sin(cycle) + 1) / 2;
      drawRobotSprite(loadingCtx, 34, 34, 28, 36, {
        facing: 1,
        charge: chargeDemo,
        isCharging: true,
        grounded: true
      });

      if (progress < 1) {
        requestAnimationFrame(stepLoading);
      } else {
        goToMenu();
      }
    }

    requestAnimationFrame(stepLoading);
  }

  // ------------------------------------------------------------------------
  // Button Wiring
  // ------------------------------------------------------------------------
  document.getElementById("btn-play").addEventListener("click", () => {
    playSfx("click");
    const startIdx = Math.max(
      0,
      Math.min((Number(saveData.unlockedLevel) || 1) - 1, LEVELS.CAMPAIGN_LEVELS.length - 1)
    );
    startCampaignLevel(startIdx);
  });

  document.getElementById("btn-sound").addEventListener("click", () => {
    saveData.soundMuted = !saveData.soundMuted;
    saveData.soundEnabled = !saveData.soundMuted;
    persistSaveData();
    updateMainMenuUI();
    playSfx("click");
  });

  document.getElementById("btn-level-select").addEventListener("click", () => {
    game.state = "LEVEL_SELECT";
    renderLevelSelect();
    showOverlay("LEVEL_SELECT");
  });

  document.getElementById("btn-how-to-play").addEventListener("click", () => {
    game.state = "HOW_TO";
    showOverlay("HOW_TO");
  });

  document.getElementById("btn-levels-back").addEventListener("click", goToMenu);
  document.getElementById("btn-howto-back").addEventListener("click", goToMenu);

  document.getElementById("btn-resume").addEventListener("click", resumeGame);
  document.getElementById("btn-pause-restart").addEventListener("click", restartCurrentRun);
  document.getElementById("btn-pause-menu").addEventListener("click", goToMenu);

  document.getElementById("btn-next-level").addEventListener("click", () => {
    const nextIdx = game.campaignIndex + 1;
    if (nextIdx < LEVELS.CAMPAIGN_LEVELS.length) {
      startCampaignLevel(nextIdx);
    } else {
      game.state = "CAMPAIGN_CLEAR";
      document.getElementById("campaign-total-score").textContent = String(game.score);
      showOverlay("CAMPAIGN_CLEAR");
    }
  });

  document.getElementById("btn-clear-replay").addEventListener("click", () => {
    startCampaignLevel(game.campaignIndex);
  });
  document.getElementById("btn-clear-menu").addEventListener("click", goToMenu);

  document.getElementById("btn-start-endless").addEventListener("click", startEndlessMode);
  document.getElementById("btn-campaign-levels").addEventListener("click", () => {
    game.state = "LEVEL_SELECT";
    renderLevelSelect();
    showOverlay("LEVEL_SELECT");
  });
  document.getElementById("btn-campaign-menu").addEventListener("click", goToMenu);

  document.getElementById("btn-try-again").addEventListener("click", restartCurrentRun);
  document.getElementById("btn-gameover-menu").addEventListener("click", goToMenu);

  // HUD action buttons (blur after click so Space keeps controlling jump)
  btnPause.addEventListener("click", () => {
    btnPause.blur();
    if (game.state === "PLAYING") pauseGame("Paused by player.");
    else if (game.state === "PAUSED") resumeGame();
  });

  btnRestartHud.addEventListener("click", () => {
    btnRestartHud.blur();
    if (game.state === "PLAYING" || game.state === "PAUSED") {
      restartCurrentRun();
    }
  });

  btnToggleTouch.addEventListener("click", () => {
    btnToggleTouch.blur();
    const active = appShell.classList.toggle("show-touch");
    btnToggleTouch.setAttribute("aria-pressed", String(active));
  });

  // Boot the game
  updateMainMenuUI();
  updateHUD();
  showOverlay("LOADING");
  runLoadingSequence();
  requestAnimationFrame(frame);
})();
