(() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  const scoreEl = document.getElementById('score');
  const bestEl = document.getElementById('best');
  const overlay = document.getElementById('overlay');
  const finalScoreEl = document.getElementById('finalScore');

  const restartBtn = document.getElementById('restartBtn');
  const sendBtn = document.getElementById('sendBtn');
  const closeBtn = document.getElementById('closeBtn');

  const tg = window.Telegram?.WebApp;

  // Lifecycle
  if (tg) {
    try { tg.ready(); } catch {}
    try { tg.expand(); } catch {}
  }

  // Apply Telegram theme params (if any)
  function applyTheme() {
    const tp = tg?.themeParams;
    if (!tp) return;
    if (tp.bg_color) document.documentElement.style.setProperty('--bg', tp.bg_color);
    if (tp.text_color) document.documentElement.style.setProperty('--fg', tp.text_color);
    if (tp.hint_color) document.documentElement.style.setProperty('--muted', tp.hint_color);
    if (tp.secondary_bg_color) document.documentElement.style.setProperty('--card', tp.secondary_bg_color);
    if (tp.button_color) document.documentElement.style.setProperty('--accent', tp.button_color);
  }
  applyTheme();
  try { tg?.onEvent?.('themeChanged', applyTheme); } catch {}

  // Canvas sizing
  function fitCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.floor(window.devicePixelRatio || 1));
    const size = Math.floor(Math.min(rect.width, 520));
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', fitCanvas);
  fitCanvas();

  const GRID = 20;
  let cell = 16;
  function computeCell() {
    const size = Math.floor(Math.min(canvas.getBoundingClientRect().width, 520));
    cell = Math.floor(size / GRID);
  }
  computeCell();

  // Game state
  let snake, dir, nextDir, apple, timer, score, best, alive;

  best = Number(localStorage.getItem('snake_best') || 0);
  bestEl.textContent = String(best);

  function randCell() {
    return Math.floor(Math.random() * GRID);
  }

  function spawnApple() {
    let a;
    do {
      a = { x: randCell(), y: randCell() };
    } while (snake.some(s => s.x === a.x && s.y === a.y));
    return a;
  }

  function reset() {
    computeCell();
    overlay.classList.add('hidden');
    score = 0;
    scoreEl.textContent = '0';

    snake = [
      { x: 9, y: 10 },
      { x: 8, y: 10 },
      { x: 7, y: 10 }
    ];
    dir = { x: 1, y: 0 };
    nextDir = { x: 1, y: 0 };
    apple = spawnApple();
    alive = true;

    clearInterval(timer);
    timer = setInterval(tick, 110);
    draw();
  }

  function setDir(dx, dy) {
    // prevent reversing into yourself
    if (dx === -dir.x && dy === -dir.y) return;
    nextDir = { x: dx, y: dy };
  }

  function tick() {
    if (!alive) return;

    dir = nextDir;

    const head = snake[0];
    const newHead = { x: head.x + dir.x, y: head.y + dir.y };

    // wall collision
    if (newHead.x < 0 || newHead.x >= GRID || newHead.y < 0 || newHead.y >= GRID) {
      return gameOver();
    }
    // self collision
    if (snake.some(s => s.x === newHead.x && s.y === newHead.y)) {
      return gameOver();
    }

    snake.unshift(newHead);

    // apple
    if (newHead.x === apple.x && newHead.y === apple.y) {
      score += 1;
      scoreEl.textContent = String(score);

      if (score > best) {
        best = score;
        localStorage.setItem('snake_best', String(best));
        bestEl.textContent = String(best);
      }
      apple = spawnApple();
    } else {
      snake.pop();
    }

    draw();
  }

  function draw() {
    const w = GRID * cell;
    const h = GRID * cell;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // grid
    ctx.globalAlpha = 0.15;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    for (let i = 0; i <= GRID; i++) {
      ctx.beginPath();
      ctx.moveTo(i * cell + 0.5, 0.5);
      ctx.lineTo(i * cell + 0.5, h + 0.5);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0.5, i * cell + 0.5);
      ctx.lineTo(w + 0.5, i * cell + 0.5);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // apple
    ctx.fillStyle = '#ff4d4d';
    ctx.beginPath();
    ctx.arc((apple.x + 0.5) * cell, (apple.y + 0.5) * cell, cell * 0.35, 0, Math.PI * 2);
    ctx.fill();

    // snake
    snake.forEach((s, i) => {
      ctx.fillStyle = i === 0 ? '#4da3ff' : '#7cc3ff';
      ctx.fillRect(s.x * cell + 1, s.y * cell + 1, cell - 2, cell - 2);
    });
  }

  function gameOver() {
    alive = false;
    clearInterval(timer);

    finalScoreEl.textContent = String(score);
    overlay.classList.remove('hidden');

    sendBtn.disabled = !tg;
    sendBtn.textContent = tg ? 'Отправить результат' : 'Открой в Telegram';
  }

  // overlay buttons
  restartBtn.addEventListener('click', reset);
  closeBtn.addEventListener('click', () => {
    if (tg) {
      try { tg.close(); } catch {}
    } else {
      overlay.classList.add('hidden');
    }
  });

  sendBtn.addEventListener('click', () => {
    if (!tg) return;
    const payload = { score, best, t: Date.now() };
    try {
      tg.sendData(JSON.stringify(payload));
    } catch {
      alert('Не удалось отправить результат 😅');
    }
  });

  // keyboard controls
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'arrowup' || k === 'w') setDir(0, -1);
    if (k === 'arrowdown' || k === 's') setDir(0, 1);
    if (k === 'arrowleft' || k === 'a') setDir(-1, 0);
    if (k === 'arrowright' || k === 'd') setDir(1, 0);
  });

  // d-pad controls
  document.querySelectorAll('.dpad button').forEach(btn => {
    btn.addEventListener('click', () => {
      const d = btn.getAttribute('data-dir');
      if (d === 'up') setDir(0, -1);
      if (d === 'down') setDir(0, 1);
      if (d === 'left') setDir(-1, 0);
      if (d === 'right') setDir(1, 0);
    });
  });

  // swipe controls
  let sx = 0, sy = 0;
  canvas.addEventListener('touchstart', (e) => {
    const t = e.changedTouches[0];
    sx = t.clientX; sy = t.clientY;
  }, { passive: true });

  canvas.addEventListener('touchend', (e) => {
    const t = e.changedTouches[0];
    const dx = t.clientX - sx;
    const dy = t.clientY - sy;
    const ax = Math.abs(dx), ay = Math.abs(dy);
    if (Math.max(ax, ay) < 18) return;
    if (ax > ay) setDir(dx > 0 ? 1 : -1, 0);
    else setDir(0, dy > 0 ? 1 : -1);
  }, { passive: true });

  reset();
})();
