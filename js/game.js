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
      unlockedLevel: 1,
      campaignCompleted: false,
      bestCampaignScore: 0,
      levelBestScores: { 1: 0, 2: 0, 3: 0 },
      endlessBestRooms: 0,
      endlessBestScore: 0,
      seenTutorial: false
    };
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      return {
        ...defaults,
        ...parsed,
        levelBestScores: { ...defaults.levelBestScores, ...(parsed.levelBestScores || {}) }
      };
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
    campaignRunScores: [0, 0, 0],
    elapsedTime: 0,
    collectedBatteries: new Set(),
    activeSpawn: { x: 64, y: 420 },
    tutorialVisible: false,
    particles: [],
    floatingTexts: [],
    respawnFlash: 0,
    roomBannerTimer: 0,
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
    const inGame = game.state === "PLAYING" || game.state === "PAUSED";
    btnPause.classList.toggle("hidden", !inGame);
    btnRestartHud.classList.toggle("hidden", !inGame);
  }

  function formatTime(seconds) {
    const whole = Math.max(0, Math.floor(seconds));
    const mins = Math.floor(whole / 60);
    const secs = whole % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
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

    const hearts = "♥".repeat(Math.max(0, game.lives)) + "♡".repeat(Math.max(0, STARTING_LIVES - game.lives));
    hudLivesEl.textContent = `${hearts} ${Math.max(0, game.lives)}`;
    hudLivesEl.style.color = game.lives <= 1 ? "#ffb020" : "#38e8ff";
  }

  function goToMenu() {
    game.state = "MENU";
    resetInputs();
    showOverlay("MENU");
    updateHUD();
  }

  function renderLevelSelect() {
    const grid = document.getElementById("level-grid");
    grid.innerHTML = "";

    LEVELS.CAMPAIGN_LEVELS.forEach((lvl, idx) => {
      const levelNum = idx + 1;
      const unlocked = levelNum <= saveData.unlockedLevel;
      const best = saveData.levelBestScores[levelNum] || 0;

      const card = document.createElement("button");
      card.type = "button";
      card.className = "level-card";
      card.disabled = !unlocked;
      card.innerHTML = `
        <span class="level-card-title">${lvl.name}</span>
        <span class="level-card-meta">${lvl.description}</span>
        <span class="level-card-status ${unlocked ? "text-cyan" : "text-amber"}">
          ${unlocked ? (best > 0 ? `Unlocked • Best: ${best}` : "Unlocked") : "Locked"}
        </span>
      `;
      if (unlocked) {
        card.addEventListener("click", () => startCampaignLevel(idx));
      }
      grid.appendChild(card);
    });

    // Endless Mode card
    const endlessUnlocked = saveData.campaignCompleted;
    const endlessCard = document.createElement("button");
    endlessCard.type = "button";
    endlessCard.className = "level-card";
    endlessCard.disabled = !endlessUnlocked;
    endlessCard.innerHTML = `
      <span class="level-card-title">Endless Mode</span>
      <span class="level-card-meta">Infinite test chambers with scaling timing &amp; gaps.</span>
      <span class="level-card-status ${endlessUnlocked ? "text-cyan" : "text-amber"}">
        ${
          endlessUnlocked
            ? `Unlocked • Best: ${saveData.endlessBestRooms} Rooms (${saveData.endlessBestScore} pts)`
            : "Complete Level 3 to Unlock"
        }
      </span>
    `;
    if (endlessUnlocked) {
      endlessCard.addEventListener("click", () => startEndlessMode());
    }
    grid.appendChild(endlessCard);
  }

  // ------------------------------------------------------------------------
  // Level & Mode Transitions
  // ------------------------------------------------------------------------
  function initLevelObjects(levelData) {
    // Initialize runtime state for moving platforms, patrol hazards, and switch hazards
    levelData.movingPlatforms.forEach((mp) => {
      mp.dir = 1;
      mp.pauseTimer = 0;
      mp.dx = 0;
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
    if (index === 0) {
      game.campaignRunScores = [0, 0, 0];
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

  function handleExitReached() {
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
    }

    const totalCampaignScore = game.campaignRunScores.reduce((a, b) => a + b, 0);
    if (totalCampaignScore > saveData.bestCampaignScore) {
      saveData.bestCampaignScore = totalCampaignScore;
    }
    persistSaveData();

    game.state = "LEVEL_CLEAR";
    resetInputs();
    updateHUD();

    document.getElementById("clear-title").textContent = `${game.level.name} Cleared!`;
    document.getElementById("clear-time").textContent = formatTime(game.elapsedTime);
    document.getElementById("clear-batteries").textContent = `${game.collectedBatteries.size} / ${game.level.batteries.length}`;
    document.getElementById("clear-score").textContent = String(game.levelScore);
    document.getElementById("clear-total-score").textContent = String(game.score);

    const nextBtn = document.getElementById("btn-next-level");
    nextBtn.textContent = levelNum < LEVELS.CAMPAIGN_LEVELS.length ? "Next Chamber" : "View Campaign Result";
    showOverlay("LEVEL_CLEAR");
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
      if (mp.pauseTimer > 0) {
        mp.pauseTimer -= dt;
        mp.dx = 0;
        return;
      }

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
      mp.dx = mp.x - oldX;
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

    // Carry the robot along with any moving platform it is standing on
    if (robot.grounded && robot.standingPlatform && robot.standingPlatform.dx) {
      robot.x += robot.standingPlatform.dx;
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
    if (game.state !== "PLAYING" || !game.level) return;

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
  function drawBackground() {
    // Dark navy workshop backdrop
    ctx.fillStyle = "#0b1324";
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);

    // Subtle blueprint grid
    ctx.strokeStyle = "rgba(56, 232, 255, 0.055)";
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

    // Subtle workshop wall panels
    ctx.fillStyle = "rgba(255, 255, 255, 0.02)";
    ctx.fillRect(24, 24, 180, 90);
    ctx.fillRect(756, 24, 180, 90);

    // Pit danger indicator strip along bottom edge
    ctx.fillStyle = "rgba(255, 176, 32, 0.14)";
    ctx.fillRect(0, STAGE_H - 8, STAGE_W, 8);
  }

  function drawPlatforms() {
    if (!game.level) return;

    // Chamber guide labels (e.g. SAFE ZONE, LOW, MED, HIGH)
    ctx.font = "700 11px 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    game.level.labels.forEach((lbl) => {
      ctx.fillStyle = "rgba(166, 183, 212, 0.72)";
      ctx.fillText(lbl.text, lbl.x, lbl.y);
    });

    // Static platforms
    game.level.platforms.forEach((plat) => {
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
    });

    // Moving shuttle platforms + visible rail path
    game.level.movingPlatforms.forEach((mp) => {
      // Dashed rail showing movement range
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
        ctx.strokeStyle = "rgba(166, 183, 212, 0.35)";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(sh.x + 2, sh.y + sh.h - 10, sh.w - 4, 4);
        ctx.fillStyle = "rgba(166, 183, 212, 0.7)";
        ctx.font = "700 10px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("SAFE", sh.x + sh.w / 2, sh.y - 4);
      } else if (sh.phase === "WARN") {
        const blink = Math.floor(game.globalTime * 12) % 2 === 0;
        ctx.fillStyle = blink ? "rgba(255, 176, 32, 0.5)" : "rgba(255, 176, 32, 0.2)";
        ctx.fillRect(sh.x, sh.y + 4, sh.w, sh.h - 10);
        ctx.strokeStyle = "#ffb020";
        ctx.lineWidth = 2;
        ctx.strokeRect(sh.x, sh.y + 4, sh.w, sh.h - 10);

        ctx.fillStyle = "#ffb020";
        ctx.font = "700 11px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("! WARN", sh.x + sh.w / 2, sh.y - 4);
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
        ctx.fillStyle = "#ffb020";
        ctx.font = "700 11px 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("! ACTIVE", sh.x + sh.w / 2, sh.y - 8);
      }
    });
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
      const boxH = 38;
      const bx = 24;
      const by = 290;

      ctx.fillStyle = "rgba(14, 23, 44, 0.92)";
      ctx.fillRect(bx, by, boxW, boxH);
      ctx.strokeStyle = "#38e8ff";
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, boxW, boxH);

      ctx.fillStyle = "#f6f3ea";
      ctx.font = "700 14px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Hold Space to charge. Release to jump.", bx + boxW / 2, by + 24);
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

  function renderGame() {
    drawBackground();
    drawPlatforms();
    drawHazards();
    drawBatteriesAndExit();

    if (game.level && game.state !== "LOADING") {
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
    const startIdx = saveData.campaignCompleted
      ? 0
      : Math.min(saveData.unlockedLevel - 1, LEVELS.CAMPAIGN_LEVELS.length - 1);
    startCampaignLevel(startIdx);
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
  updateHUD();
  showOverlay("LOADING");
  runLoadingSequence();
  requestAnimationFrame(frame);
})();
