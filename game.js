(() => {
  const LEVELS = window.SOKOBAN_LEVELS;
  const SECRET = window.SECRET_LEVEL;
  const HER = "小琳";
  const SAVE_KEY = "xiaolin-sokoban-v1";
  const DIRS = {
    up: [0, -1],
    down: [0, 1],
    left: [-1, 0],
    right: [1, 0],
  };

  const stage = document.getElementById("stage");
  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlay-title");
  const overlayMsg = document.getElementById("overlay-msg");
  const overlayBtn = document.getElementById("overlay-btn");
  const levelEl = document.getElementById("level");
  const stepsEl = document.getElementById("steps");
  const pushesEl = document.getElementById("pushes");
  const progressEl = document.getElementById("progress");
  const hintEl = document.getElementById("hint");
  const tagline = document.getElementById("tagline");
  const toastEl = document.getElementById("toast");
  const brandBtn = document.getElementById("brand-btn");
  const undoBtn = document.getElementById("undo-btn");
  const resetBtn = document.getElementById("reset-btn");
  const selectBtn = document.getElementById("select-btn");
  const levelModal = document.getElementById("level-modal");
  const levelGrid = document.getElementById("level-grid");
  const closeModal = document.getElementById("close-modal");

  let levelIndex = 0;
  let secretMode = false;
  let grid = [];
  let goals = new Set();
  let player = { x: 0, y: 0 };
  let steps = 0;
  let pushes = 0;
  let history = [];
  let playing = false;
  let cleared = loadCleared();
  let brandClicks = 0;
  let undoStreak = 0;
  let konami = [];
  const KONAMI = ["up", "up", "down", "down", "left", "right", "left", "right"];
  let typeBuffer = "";
  let swipe = null;

  function loadCleared() {
    try {
      return JSON.parse(localStorage.getItem(SAVE_KEY) || "[]");
    } catch {
      return [];
    }
  }

  function saveCleared() {
    localStorage.setItem(SAVE_KEY, JSON.stringify(cleared));
  }

  function currentLevel() {
    return secretMode ? SECRET : LEVELS[levelIndex];
  }

  function parseMap(map) {
    const rows = map.map((r) => r);
    const width = Math.max(...rows.map((r) => r.length));
    goals = new Set();
    grid = [];
    player = { x: 0, y: 0 };

    for (let y = 0; y < rows.length; y += 1) {
      const row = [];
      for (let x = 0; x < width; x += 1) {
        const ch = rows[y][x] || " ";
        if (ch === "#") {
          row.push({ type: "wall" });
        } else if (ch === "$" || ch === "*") {
          row.push({ type: "box" });
        } else {
          row.push({ type: "floor" });
        }
        if (ch === "." || ch === "*" || ch === "+") goals.add(`${x},${y}`);
        if (ch === "@" || ch === "+") player = { x, y };
      }
      grid.push(row);
    }
  }

  function cloneState() {
    return {
      grid: grid.map((row) => row.map((c) => ({ ...c }))),
      player: { ...player },
      steps,
      pushes,
    };
  }

  function restoreState(state) {
    grid = state.grid;
    player = state.player;
    steps = state.steps;
    pushes = state.pushes;
  }

  function isGoal(x, y) {
    return goals.has(`${x},${y}`);
  }

  function inBounds(x, y) {
    return y >= 0 && y < grid.length && x >= 0 && x < grid[0].length;
  }

  function cellAt(x, y) {
    return grid[y][x];
  }

  function render() {
    const w = grid[0].length;
    const h = grid.length;
    stage.style.gridTemplateColumns = `repeat(${w}, var(--cell))`;
    stage.innerHTML = "";

    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const cell = document.createElement("div");
        const data = cellAt(x, y);
        const goal = isGoal(x, y);
        cell.className = "cell";
        if (data.type === "wall") cell.classList.add("wall");
        else if (goal) cell.classList.add("goal");
        else cell.classList.add("floor");

        if (data.type === "box") {
          const box = document.createElement("div");
          box.className = "box" + (goal ? " on-goal" : "");
          box.textContent = goal ? "♥" : "■";
          cell.appendChild(box);
        }
        if (player.x === x && player.y === y) {
          const p = document.createElement("div");
          p.className = "player";
          p.id = "player-token";
          p.textContent = "☺";
          cell.appendChild(p);
        }
        stage.appendChild(cell);
      }
    }

    const lv = currentLevel();
    levelEl.textContent = secretMode ? "♥" : String(levelIndex + 1);
    stepsEl.textContent = String(steps);
    pushesEl.textContent = String(pushes);
    progressEl.textContent = `${cleared.length}/${LEVELS.length}`;
    hintEl.textContent = `「${lv.name}」${lv.egg}`;
  }

  function showToast(text, ms = 2200) {
    toastEl.textContent = text;
    toastEl.classList.remove("hidden");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toastEl.classList.add("hidden"), ms);
  }

  function showOverlay(title, msg, btn) {
    overlayTitle.textContent = title;
    overlayMsg.textContent = msg;
    overlayBtn.textContent = btn;
    overlay.classList.remove("hidden");
  }

  function hideOverlay() {
    overlay.classList.add("hidden");
  }

  function won() {
    for (const key of goals) {
      const [x, y] = key.split(",").map(Number);
      if (cellAt(x, y).type !== "box") return false;
    }
    return goals.size > 0;
  }

  function tryMove(dir) {
    if (!playing) return;
    const [dx, dy] = DIRS[dir];
    if (!dx && !dy) return;

    trackKonami(dir);

    const nx = player.x + dx;
    const ny = player.y + dy;
    if (!inBounds(nx, ny)) return bump();

    const next = cellAt(nx, ny);
    if (next.type === "wall") return bump();

    if (next.type === "box") {
      const bx = nx + dx;
      const by = ny + dy;
      if (!inBounds(bx, by)) return bump();
      const beyond = cellAt(bx, by);
      if (beyond.type !== "floor") return bump();

      history.push(cloneState());
      beyond.type = "box";
      next.type = "floor";
      player = { x: nx, y: ny };
      steps += 1;
      pushes += 1;
      undoStreak = 0;
      render();
      if (isGoal(bx, by)) {
        showToast(pick([
          "心意到位 ♥",
          `${HER}，这一格刚刚好`,
          "推到心上了",
        ]));
      }
      afterMove();
      return;
    }

    history.push(cloneState());
    player = { x: nx, y: ny };
    steps += 1;
    undoStreak = 0;
    render();
    afterMove();
  }

  function bump() {
    const token = document.getElementById("player-token");
    if (token) {
      token.classList.remove("bump");
      void token.offsetWidth;
      token.classList.add("bump");
    }
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function afterMove() {
    if (!won()) return;
    playing = false;

    if (secretMode) {
      showOverlay(
        "隐藏关通关！",
        SECRET.egg + " 小琳，这个秘密只属于你。",
        "回到选关"
      );
      overlayBtn.dataset.mode = "select";
      return;
    }

    if (!cleared.includes(levelIndex)) {
      cleared.push(levelIndex);
      cleared.sort((a, b) => a - b);
      saveCleared();
    }

    const lv = LEVELS[levelIndex];
    const isLast = levelIndex >= LEVELS.length - 1;
    if (isLast) {
      showOverlay(
        `${HER}，全部通关了`,
        `${lv.egg} 20 关心意都推到你面前了。再点标题 7 次，或输入 xiaolin，还有隐藏关。`,
        "再玩一次"
      );
      overlayBtn.dataset.mode = "replay";
      unlockSecretHint();
    } else {
      showOverlay(
        `第 ${levelIndex + 1} 关完成`,
        lv.egg,
        "下一关"
      );
      overlayBtn.dataset.mode = "next";
    }
  }

  function unlockSecretHint() {
    if (!cleared.includes("secret-hint")) {
      cleared.push("secret-hint");
      saveCleared();
    }
  }

  function startLevel(index, asSecret = false) {
    secretMode = asSecret;
    levelIndex = index;
    const lv = currentLevel();
    parseMap(lv.map);
    steps = 0;
    pushes = 0;
    history = [];
    undoStreak = 0;
    playing = true;
    hideOverlay();
    render();
    if (index === 9 && !asSecret) {
      setTimeout(() => showToast("发现心形关卡彩蛋 ♥"), 400);
    }
  }

  function undo() {
    if (!playing || !history.length) return;
    restoreState(history.pop());
    undoStreak += 1;
    render();
    if (undoStreak === 3) {
      showToast("连撤三次也没关系，喜欢你我可以重来无数次");
    }
  }

  function reset() {
    if (secretMode) startLevel(0, true);
    else startLevel(levelIndex, false);
  }

  function openSelect() {
    levelGrid.innerHTML = "";
    LEVELS.forEach((lv, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "level-chip" + (cleared.includes(i) ? " done" : "");
      btn.textContent = String(i + 1);
      btn.title = lv.name;
      btn.addEventListener("click", () => {
        levelModal.classList.add("hidden");
        startLevel(i);
      });
      levelGrid.appendChild(btn);
    });

    if (cleared.length >= LEVELS.length || cleared.includes("secret-hint") || cleared.includes("secret-open")) {
      const secretBtn = document.createElement("button");
      secretBtn.type = "button";
      secretBtn.className = "level-chip secret";
      secretBtn.textContent = "♥ 隐藏关 · 只有小琳知道";
      secretBtn.addEventListener("click", () => {
        levelModal.classList.add("hidden");
        cleared.push("secret-open");
        saveCleared();
        startLevel(0, true);
      });
      levelGrid.appendChild(secretBtn);
    }

    levelModal.classList.remove("hidden");
  }

  function trackKonami(dir) {
    konami.push(dir);
    if (konami.length > KONAMI.length) konami.shift();
    if (KONAMI.every((k, i) => konami[i] === k)) {
      konami = [];
      cleared.push("secret-open");
      saveCleared();
      showToast("Konami 彩蛋触发！隐藏关已解锁");
      setTimeout(() => startLevel(0, true), 600);
    }
  }

  function onKey(e) {
    const map = {
      ArrowUp: "up",
      ArrowDown: "down",
      ArrowLeft: "left",
      ArrowRight: "right",
      w: "up",
      s: "down",
      a: "left",
      d: "right",
      W: "up",
      S: "down",
      A: "left",
      D: "right",
    };
    if (map[e.key]) {
      e.preventDefault();
      tryMove(map[e.key]);
    } else if (e.key === "z" || e.key === "Z") {
      e.preventDefault();
      undo();
    } else if (e.key === "r" || e.key === "R") {
      e.preventDefault();
      reset();
    } else if (/^[a-zA-Z]$/.test(e.key)) {
      typeBuffer = (typeBuffer + e.key.toLowerCase()).slice(-7);
      if (typeBuffer === "xiaolin") {
        typeBuffer = "";
        cleared.push("secret-open");
        saveCleared();
        showToast(`密码正确：欢迎你，${HER}`);
        setTimeout(() => startLevel(0, true), 500);
      }
    }
  }

  // Swipe
  stage.addEventListener("pointerdown", (e) => {
    swipe = { id: e.pointerId, x: e.clientX, y: e.clientY };
    stage.setPointerCapture?.(e.pointerId);
  });
  stage.addEventListener("pointerup", (e) => {
    if (!swipe || swipe.id !== e.pointerId) return;
    const dx = e.clientX - swipe.x;
    const dy = e.clientY - swipe.y;
    swipe = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) tryMove(dx > 0 ? "right" : "left");
    else tryMove(dy > 0 ? "down" : "up");
  });
  stage.addEventListener("pointercancel", () => {
    swipe = null;
  });

  document.querySelectorAll(".pad-btn[data-dir]").forEach((btn) => {
    btn.addEventListener("click", () => tryMove(btn.dataset.dir));
  });

  undoBtn.addEventListener("click", undo);
  resetBtn.addEventListener("click", reset);
  selectBtn.addEventListener("click", openSelect);
  closeModal.addEventListener("click", () => levelModal.classList.add("hidden"));

  brandBtn.addEventListener("click", () => {
    brandClicks += 1;
    if (brandClicks === 3) showToast("标题也被你发现了…再点几次？");
    if (brandClicks >= 7) {
      brandClicks = 0;
      cleared.push("secret-open");
      saveCleared();
      tagline.textContent = "彩蛋已开启：隐藏关等你来";
      showToast("标题连点彩蛋！隐藏关解锁了");
    }
  });

  overlayBtn.addEventListener("click", () => {
    const mode = overlayBtn.dataset.mode;
    if (mode === "next") startLevel(levelIndex + 1);
    else if (mode === "select") openSelect();
    else if (mode === "replay") startLevel(0);
    else startLevel(levelIndex);
  });

  window.addEventListener("keydown", onKey);

  // boot
  progressEl.textContent = `${cleared.filter((x) => typeof x === "number").length}/${LEVELS.length}`;
  showOverlay(
    `${HER}，这是新的推箱子`,
    "20 个正式关卡 + 隐藏关彩蛋。方向键、滑动、屏幕按钮都能玩。撤销点 ↩，重置点下方按钮。",
    "开始第 1 关"
  );
  overlayBtn.dataset.mode = "start";
  parseMap(LEVELS[0].map);
  render();
  playing = false;
})();
