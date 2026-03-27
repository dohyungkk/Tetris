(() => {
  // Simple MVP Tetris (keyboard + score + line clears).
  // No advanced features: no next-piece preview, no sounds, no DAS/lock delay.

  const COLS = 10;
  const ROWS = 20;

  const BLOCK = 26; // Canvas block size in pixels.
  const BOARD_W = COLS * BLOCK;
  const BOARD_H = ROWS * BLOCK;

  const TYPES = ["I", "O", "T", "J", "L", "S", "Z"];

  // Use a fixed 4x4 shape and rotate clockwise by rotating the matrix.
  // Each type has a rotation-0 matrix; rotations are derived from it.
  const BASE_MATRICES = {
    I: [
      [0, 0, 0, 0],
      [1, 1, 1, 1],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
    O: [
      [0, 1, 1, 0],
      [0, 1, 1, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
    T: [
      [0, 1, 0, 0],
      [1, 1, 1, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
    J: [
      [1, 0, 0, 0],
      [1, 1, 1, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
    L: [
      [0, 0, 1, 0],
      [1, 1, 1, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
    S: [
      [0, 1, 1, 0],
      [1, 1, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
    Z: [
      [1, 1, 0, 0],
      [0, 1, 1, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
  };

  const COLORS = {
    I: "#22d3ee",
    O: "#fbbf24",
    T: "#c084fc",
    J: "#60a5fa",
    L: "#fb7185",
    S: "#34d399",
    Z: "#f87171",
  };

  function rotateMatrixCW(mat) {
    const N = mat.length; // 4
    const out = Array.from({ length: N }, () => Array(N).fill(0));
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        out[x][N - 1 - y] = mat[y][x];
      }
    }
    return out;
  }

  function matrixToCoords(mat) {
    // Return list of [x, y] where mat[y][x] is truthy.
    const coords = [];
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        if (mat[y][x]) coords.push([x, y]);
      }
    }
    return coords;
  }

  const ROTATIONS = {};
  for (const t of TYPES) {
    const rots = [];
    let m = BASE_MATRICES[t];
    for (let r = 0; r < 4; r++) {
      rots.push(matrixToCoords(m));
      m = rotateMatrixCW(m);
    }
    ROTATIONS[t] = rots;
  }

  // DOM
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("score");
  const restartBtn = document.getElementById("restartBtn");
  const overlay = document.getElementById("overlay");
  const overlayScore = document.getElementById("overlayScore");
  const overlayRestartBtn = document.getElementById("overlayRestartBtn");

  // Game state
  const grid = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
  let current = null; // { type, rotIndex, x, y }
  let score = 0;
  let running = false;
  let tickId = null;

  function resetGrid() {
    for (let y = 0; y < ROWS; y++) {
      grid[y].fill(0);
    }
  }

  function spawnPiece() {
    const type = TYPES[Math.floor(Math.random() * TYPES.length)];
    const piece = {
      type,
      rotIndex: 0,
      // Center in a 4x4: x = floor(COLS/2) - 2 for 10 cols => 3.
      x: Math.floor(COLS / 2) - 2,
      // Allow negative Y so the piece can spawn above the visible grid.
      y: -1,
    };

    if (collides(piece, piece.x, piece.y, piece.rotIndex)) {
      gameOver();
      return;
    }

    current = piece;
  }

  function getPieceCoords(piece, rotIndex) {
    return ROTATIONS[piece.type][rotIndex];
  }

  function collides(piece, newX, newY, newRotIndex) {
    const coords = getPieceCoords(piece, newRotIndex);
    for (const [cx, cy] of coords) {
      const x = newX + cx;
      const y = newY + cy;

      // Outside horizontal bounds always collides.
      if (x < 0 || x >= COLS) return true;

      // Below the board always collides.
      if (y >= ROWS) return true;

      // Above the board: ignore grid collision checks.
      if (y < 0) continue;

      if (grid[y][x] !== 0) return true;
    }
    return false;
  }

  function lockPiece() {
    const coords = getPieceCoords(current, current.rotIndex);
    for (const [cx, cy] of coords) {
      const x = current.x + cx;
      const y = current.y + cy;

      // If we try to lock above the visible grid, it's game over.
      if (y < 0) {
        gameOver();
        return;
      }

      grid[y][x] = current.type;
    }
  }

  function clearLines() {
    let cleared = 0;
    for (let y = ROWS - 1; y >= 0; y--) {
      if (grid[y].every((cell) => cell !== 0)) {
        grid.splice(y, 1);
        grid.unshift(Array(COLS).fill(0));
        cleared++;
        y++; // re-check same y index after shifting
      }
    }
    return cleared;
  }

  function updateScore(linesCleared) {
    if (linesCleared <= 0) return;
    score += linesCleared * linesCleared * 100;
    scoreEl.textContent = String(score);
  }

  function tryMove(dx, dy) {
    if (!current) return false;
    const nx = current.x + dx;
    const ny = current.y + dy;
    if (!collides(current, nx, ny, current.rotIndex)) {
      current.x = nx;
      current.y = ny;
      return true;
    }
    return false;
  }

  function tryRotate() {
    if (!current) return false;
    const nextRot = (current.rotIndex + 1) % 4;
    if (!collides(current, current.x, current.y, nextRot)) {
      current.rotIndex = nextRot;
      return true;
    }
    return false;
  }

  function hardDrop() {
    if (!current) return;
    while (tryMove(0, 1)) {
      // Move until collision; no need for extra logic.
    }
    // We reached collision, so lock at the last valid position.
    lockAndProgress();
  }

  function lockAndProgress() {
    lockPiece();
    if (!running) return;
    const cleared = clearLines();
    updateScore(cleared);
    spawnPiece();
  }

  function tick() {
    if (!running || !current) return;
    const moved = tryMove(0, 1);
    if (!moved) {
      lockAndProgress();
    }
  }

  function gameOver() {
    running = false;
    if (tickId) {
      clearInterval(tickId);
      tickId = null;
    }
    current = null;
    overlayScore.textContent = String(score);
    overlay.hidden = false;
    draw(); // Draw final state (optional).
  }

  function startGame() {
    overlay.hidden = true;
    resetGrid();
    score = 0;
    scoreEl.textContent = "0";
    running = true;
    current = null;
    spawnPiece();
    if (tickId) clearInterval(tickId);
    tickId = setInterval(tick, 500);
    draw();
  }

  // Rendering
  function drawCell(x, y, fill) {
    const px = x * BLOCK;
    const py = y * BLOCK;

    // Subtle "3D" effect for visibility.
    ctx.fillStyle = fill;
    ctx.fillRect(px + 1, py + 1, BLOCK - 2, BLOCK - 2);
    ctx.strokeStyle = "rgba(0,0,0,0.35)";
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 1.5, py + 1.5, BLOCK - 3, BLOCK - 3);
  }

  function drawGrid() {
    ctx.strokeStyle = "rgba(148, 163, 184, 0.10)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= COLS; x++) {
      ctx.beginPath();
      ctx.moveTo(x * BLOCK, 0);
      ctx.lineTo(x * BLOCK, BOARD_H);
      ctx.stroke();
    }
    for (let y = 0; y <= ROWS; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * BLOCK);
      ctx.lineTo(BOARD_W, y * BLOCK);
      ctx.stroke();
    }
  }

  function draw() {
    ctx.clearRect(0, 0, BOARD_W, BOARD_H);
    drawGrid();

    // Locked blocks
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const v = grid[y][x];
        if (v) {
          drawCell(x, y, COLORS[v]);
        }
      }
    }

    // Active piece
    if (current) {
      const coords = getPieceCoords(current, current.rotIndex);
      for (const [cx, cy] of coords) {
        const x = current.x + cx;
        const y = current.y + cy;
        if (y >= 0) drawCell(x, y, COLORS[current.type]);
      }
    }
  }

  // Input
  function onKeyDown(e) {
    // Prevent page scroll for arrows/space.
    const key = e.key;
    const needsPrevent = ["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp", " "].includes(
      key
    );
    if (needsPrevent) e.preventDefault();

    if (key === "r" || key === "R") {
      startGame();
      return;
    }

    if (!running) return;

    if (key === "ArrowLeft") {
      tryMove(-1, 0);
      draw();
    } else if (key === "ArrowRight") {
      tryMove(1, 0);
      draw();
    } else if (key === "ArrowDown") {
      const moved = tryMove(0, 1);
      // If we can't move down, lock immediately for responsive MVP behavior.
      if (!moved) lockAndProgress();
      draw();
    } else if (key === "ArrowUp" || key === "x" || key === "X") {
      tryRotate();
      draw();
    } else if (key === " ") {
      hardDrop();
      draw();
    }
  }

  restartBtn.addEventListener("click", startGame);
  overlayRestartBtn.addEventListener("click", startGame);
  window.addEventListener("keydown", onKeyDown, { passive: false });

  function init() {
    canvas.width = BOARD_W;
    canvas.height = BOARD_H;
    startGame();
  }

  init();
})();

