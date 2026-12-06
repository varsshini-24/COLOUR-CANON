
"use strict";

(() => {
  const WIDTH = 800;
  const HEIGHT = 600;
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const gameState = { MENU: "MENU", PLAYING: "PLAYING", PAUSED: "PAUSED", GAMEOVER: "GAMEOVER" };
  const palette = [
    { name: "Cyan", color: "#00F0FF", shape: "circle" },
    { name: "Coral", color: "#FF3B5C", shape: "triangle" },
    { name: "Yellow", color: "#FFD600", shape: "square" },
    { name: "Violet", color: "#B829FF", shape: "diamond" }
  ];
  let state = gameState.MENU;
  const pointer = { x: WIDTH / 2, y: 100 };
  const cannon = { x: 400, y: 540, angle: -Math.PI / 2, currentColor: 0, nextColor: 1, recoil: 0, flashTimer: 0, swapPulse: 0 };
  const savedScore = Number(localStorage.getItem("colorCannon.bestScore"));
  const savedWave = Number(localStorage.getItem("colorCannon.bestWave"));
  const projectiles = [];
  const projectilePool = [];
  const targets = [];
  const floatingTexts = [];
  const particles = [];
  let fireTimer = 0;
  let spawnTimer = 1.5;
  let targetId = 0;
  let score = 0;
  let combo = 1;
  let comboStreak = 0;
  let maxCombo = 1;
  let lives = 5;
  let overdrive = 0;
  let shockwaveTimer = 0;
  let hitStopTimer = 0;
  let shakeTimer = 0;
  let shakeIntensity = 0;
  let wave = 1;
  let bestScore = Number.isFinite(savedScore) ? savedScore : 0;
  let bestWave = Number.isFinite(savedWave) ? savedWave : 0;
  let waveKills = 0;
  let waveBannerTimer = 0;
  const fireCooldown = 0.18;
  let previousTime = 0;
  let accumulator = 0;
  const fixedStep = 1 / 60;
  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  let audioContext = null;
  let muted = false;

  function circlesOverlap(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y) <= a.radius + b.radius;
  }

  function playTone(startFrequency, endFrequency, duration, type, volume) {
    if (muted || !AudioContextConstructor) return;
    if (!audioContext) audioContext = new AudioContextConstructor();
    const now = audioContext.currentTime;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(startFrequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.01);
  }

  function playMatchSound() {
    const root = 350 + Math.min(combo, 8) * 35;
    playTone(root, root * 1.35, 0.18, "sine", 0.07);
    playTone(root * 1.25, root * 1.6, 0.22, "sine", 0.045);
    playTone(root * 1.5, root * 1.9, 0.27, "sine", 0.03);
  }

  function resetGame() {
    projectiles.length = 0;
    projectilePool.length = 0;
    targets.length = 0;
    floatingTexts.length = 0;
    particles.length = 0;
    score = 0;
    combo = 1;
    comboStreak = 0;
    maxCombo = 1;
    lives = 5;
    overdrive = 0;
    shockwaveTimer = 0;
    hitStopTimer = 0;
    shakeTimer = 0;
    shakeIntensity = 0;
    wave = 1;
    waveKills = 0;
    waveBannerTimer = 0;
    spawnTimer = 1.5;
    fireTimer = 0;
    targetId = 0;
    cannon.currentColor = 0;
    cannon.nextColor = 1;
    cannon.recoil = 0;
    cannon.flashTimer = 0;
    cannon.swapPulse = 0;
    state = gameState.PLAYING;
  }

  function recordTargetDestroyed() {
    waveKills++;
    if (waveKills >= 15) {
      waveKills -= 15;
      wave++;
      waveBannerTimer = 2.2;
    }
  }

  function finishGame() {
    state = gameState.GAMEOVER;
    bestScore = Math.max(bestScore, score);
    bestWave = Math.max(bestWave, wave);
    localStorage.setItem("colorCannon.bestScore", String(bestScore));
    localStorage.setItem("colorCannon.bestWave", String(bestWave));
  }

  function spawnTarget(x, y, speedFactor) {
    const colorIndex = Math.floor(Math.random() * palette.length);
    const isChameleon = wave >= 2 && Math.random() < 0.18;
    const isShielded = wave >= 4 && Math.random() < 0.15;
    const isSplitter = wave >= 6 && Math.random() < 0.1;
    const alternateColor = (colorIndex + 1 + Math.floor(Math.random() * (palette.length - 1))) % palette.length;
    targets.push({
      id: targetId++,
      x,
      y,
      radius: 19,
      speed: 72 * Math.pow(1.06, wave - 1) * speedFactor,
      colorIndex,
      type: isSplitter ? "splitter" : isShielded ? "shielded" : isChameleon ? "chameleon" : "normal",
      shieldColor: (colorIndex + 1) % palette.length,
      shieldActive: isShielded,
      alternateColor,
      changeTimer: 2.5,
      flash: 0,
      mismatchLock: 0
    });
  }

  function addFloatingText(text, x, y, color) {
    floatingTexts.push({ text, x, y, color, age: 0, duration: 0.6 });
  }

  function burstParticles(x, y, color) {
    const count = 12 + Math.floor(Math.random() * 5);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 45 + Math.random() * 150;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.45 + Math.random() * 0.2,
        maxLife: 0.65,
        color,
        radius: 1.5 + Math.random() * 2
      });
    }
  }

  function spawnFormation() {
    const pattern = Math.random();
    const center = 80 + Math.random() * (WIDTH - 160);
    if (pattern < 0.2) {
      spawnTarget(center - 26, -24, 1);
      spawnTarget(center + 26, -24, 1);
    } else if (pattern < 0.36) {
      spawnTarget(center - 44, -24, 1);
      spawnTarget(center, -58, 1);
      spawnTarget(center + 44, -24, 1);
    } else if (pattern < 0.45) {
      spawnTarget(center, -24, 1.65);
      spawnTarget(center, -92, 1.65);
      spawnTarget(center, -160, 1.65);
    } else {
      spawnTarget(center, -24, 1);
    }
  }

  function drawShape(shape, x, y, radius, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    if (shape === "circle") {
      ctx.arc(x, y, radius, 0, Math.PI * 2);
    } else if (shape === "triangle") {
      ctx.moveTo(x, y - radius);
      ctx.lineTo(x + radius * 0.9, y + radius * 0.75);
      ctx.lineTo(x - radius * 0.9, y + radius * 0.75);
      ctx.closePath();
    } else if (shape === "square") {
      ctx.rect(x - radius * 0.75, y - radius * 0.75, radius * 1.5, radius * 1.5);
    } else {
      ctx.moveTo(x, y - radius);
      ctx.lineTo(x + radius, y);
      ctx.lineTo(x, y + radius);
      ctx.lineTo(x - radius, y);
      ctx.closePath();
    }
    ctx.fill();
  }
  function pointerPosition(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = (event.clientX - rect.left) * WIDTH / rect.width;
    pointer.y = (event.clientY - rect.top) * HEIGHT / rect.height;
  }

  canvas.addEventListener("pointermove", pointerPosition);
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  canvas.addEventListener("pointerdown", (event) => {
    pointerPosition(event);
    if (state === gameState.PLAYING && event.pointerType === "touch" && Math.hypot(pointer.x - cannon.x, pointer.y - cannon.y) < 56) {
      swapColor();
      return;
    }
    if (state === gameState.GAMEOVER && event.button === 0 && pointer.x >= 290 && pointer.x <= 510 && pointer.y >= 420 && pointer.y <= 474) {
      resetGame();
      return;
    }
    if (state === gameState.MENU && event.button === 0 && insideStartButton()) {
      state = gameState.PLAYING;
      return;
    }
    if (event.button === 2) swapColor();
    if (event.button === 0) fire();
  });

  function insideStartButton() {
    return pointer.x >= 290 && pointer.x <= 510 && pointer.y >= 390 && pointer.y <= 444;
  }

  function fire() {
    if (state !== gameState.PLAYING || fireTimer > 0) return;
    const cos = Math.cos(cannon.angle);
    const sin = Math.sin(cannon.angle);
    const projectile = projectilePool.pop() || {};
    Object.assign(projectile, {
      x: cannon.x + cos * 70,
      y: cannon.y + sin * 70,
      vx: cos * 600,
      vy: sin * 600,
      colorIndex: cannon.currentColor,
      radius: combo >= 8 ? 8.75 : 7,
      trail: []
    });
    projectiles.push(projectile);
    fireTimer = fireCooldown;
    playTone(740, 220, 0.11, "square", 0.055);
    cannon.recoil = 1;
    cannon.flashTimer = 0.07;
  }

  function resetCombo() {
    comboStreak = 0;
    combo = 1;
  }

  function recordMatch() {
    score += 100 * combo;
    comboStreak++;
    combo = Math.min(8, 1 + Math.floor(comboStreak / 5));
    maxCombo = Math.max(maxCombo, combo);
    overdrive = Math.min(100, overdrive + 10);
    playMatchSound();
  }

  function swapColor(index) {
    if (Number.isInteger(index) && index >= 0 && index < palette.length) {
      cannon.currentColor = index;
      cannon.nextColor = (index + 1 + Math.floor(Math.random() * (palette.length - 1))) % palette.length;
    } else {
      [cannon.currentColor, cannon.nextColor] = [cannon.nextColor, cannon.currentColor];
    }
    cannon.swapPulse = 0.22;
  }

  window.addEventListener("keydown", (event) => {
    if (event.code === "KeyM") {
      muted = !muted;
      return;
    }
    if (event.code === "KeyP" || event.code === "Escape") {
      if (state === gameState.PLAYING) state = gameState.PAUSED;
      else if (state === gameState.PAUSED) state = gameState.PLAYING;
      return;
    }
    if (state === gameState.MENU && (event.code === "Enter" || event.code === "Space")) {
      event.preventDefault();
      state = gameState.PLAYING;
      return;
    }
    if (state === gameState.GAMEOVER && (event.code === "Space" || event.code === "Enter")) {
      event.preventDefault();
      resetGame();
      return;
    }
    if (event.code === "Space") {
      event.preventDefault();
      swapColor();
    } else if (/^[1-4]$/.test(event.key)) {
      swapColor(Number(event.key) - 1);
    } else if (event.code === "KeyE" || event.shiftKey) {
      fireOverdrive();
    }
  });

  function fireOverdrive() {
    if (state !== gameState.PLAYING || overdrive < 100) return;
    playTone(150, 38, 0.62, "sawtooth", 0.1);
    const counts = palette.map(() => 0);
    for (const target of targets) {
      if (target.type !== "splitter") counts[target.colorIndex]++;
    }
    const commonColor = counts.indexOf(Math.max(...counts));
    if (counts[commonColor] > 0) {
      let destroyed = 0;
      for (let i = targets.length - 1; i >= 0; i--) {
        if (targets[i].type !== "splitter" && targets[i].colorIndex === commonColor) {
          const target = targets[i];
          score += 100 * combo;
          targets.splice(i, 1);
          burstParticles(target.x, target.y, palette[target.colorIndex].color);
          recordTargetDestroyed();
          destroyed++;
        }
      }
      if (destroyed > 1) hitStopTimer = 0.04;
    }
    overdrive = 0;
    shockwaveTimer = 0.45;
    shakeTimer = 0.45;
    shakeIntensity = 9;
    addFloatingText("OVERDRIVE!", WIDTH / 2, 330, "#FFD600");
  }

  function update(dt) {
    if (state !== gameState.PLAYING) return;
    if (hitStopTimer > 0) {
      hitStopTimer = Math.max(0, hitStopTimer - dt);
      return;
    }
    fireTimer = Math.max(0, fireTimer - dt);
    shockwaveTimer = Math.max(0, shockwaveTimer - dt);
    waveBannerTimer = Math.max(0, waveBannerTimer - dt);
    cannon.recoil = Math.max(0, cannon.recoil - dt * 5);
    cannon.flashTimer = Math.max(0, cannon.flashTimer - dt);
    cannon.swapPulse = Math.max(0, cannon.swapPulse - dt);
    shakeTimer = Math.max(0, shakeTimer - dt);
    if (shakeTimer === 0) shakeIntensity = 0;
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      floatingTexts[i].age += dt;
      floatingTexts[i].y -= 35 * dt;
      if (floatingTexts[i].age >= floatingTexts[i].duration) floatingTexts.splice(i, 1);
    }
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnFormation();
      spawnTimer = Math.max(0.45, 1.5 - (wave - 1) * 0.05);
    }
    const targetAngle = Math.atan2(pointer.y - cannon.y, pointer.x - cannon.x);
    let difference = targetAngle - cannon.angle;
    difference = Math.atan2(Math.sin(difference), Math.cos(difference));
    cannon.angle += difference * Math.min(1, dt * 14);
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const projectile = projectiles[i];
      projectile.trail.unshift({ x: projectile.x, y: projectile.y });
      if (projectile.trail.length > 6) projectile.trail.pop();
      projectile.x += projectile.vx * dt;
      projectile.y += projectile.vy * dt;
      if (projectile.x < -20 || projectile.x > WIDTH + 20 || projectile.y < -20 || projectile.y > HEIGHT + 20) {
        projectiles.splice(i, 1);
        projectilePool.push(projectile);
      }
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const particle = particles[i];
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= 0.97;
      particle.vy *= 0.97;
      particle.life -= dt;
      if (particle.life <= 0) particles.splice(i, 1);
    }
    for (let ti = targets.length - 1; ti >= 0; ti--) {
      const target = targets[ti];
      target.y += target.speed * dt;
      target.flash = Math.max(0, target.flash - dt);
      target.mismatchLock = Math.max(0, target.mismatchLock - dt);
      if (target.type === "chameleon") {
        target.changeTimer -= dt;
        if (target.changeTimer <= 0) {
          [target.colorIndex, target.alternateColor] = [target.alternateColor, target.colorIndex];
          target.changeTimer = 2.5;
        }
      }
      if (target.y >= 500) {
        targets.splice(ti, 1);
        lives--;
        shakeTimer = 0.28;
        shakeIntensity = 7;
        resetCombo();
      }
    }
    if (lives <= 0 && state === gameState.PLAYING) finishGame();
    if (state !== gameState.PLAYING) return;
    for (let pi = projectiles.length - 1; pi >= 0; pi--) {
      const projectile = projectiles[pi];
      let consumed = false;
      for (let ti = targets.length - 1; ti >= 0; ti--) {
        const target = targets[ti];
        if (circlesOverlap(projectile, target) && target.mismatchLock <= 0) {
          projectiles.splice(pi, 1);
          projectilePool.push(projectile);
          consumed = true;
          if (target.type === "splitter") {
            burstParticles(target.x, target.y, palette[projectile.colorIndex].color);
            for (const nearby of targets) {
              if (nearby !== target && Math.hypot(nearby.x - target.x, nearby.y - target.y) <= 120) {
                nearby.colorIndex = projectile.colorIndex;
                nearby.flash = 0.2;
              }
            }
            targets.splice(ti, 1);
            recordTargetDestroyed();
          } else if (target.shieldActive && projectile.colorIndex === target.shieldColor) {
            target.shieldActive = false;
            target.flash = 0.2;
            shakeTimer = 0.16;
            shakeIntensity = 3;
          } else if (!target.shieldActive && projectile.colorIndex === target.colorIndex) {
            targets.splice(ti, 1);
            burstParticles(target.x, target.y, palette[target.colorIndex].color);
            recordTargetDestroyed();
            addFloatingText(`+${100 * combo}`, target.x, target.y, palette[target.colorIndex].color);
            recordMatch();
          } else {
            playTone(170, 72, 0.22, "triangle", 0.08);
            addFloatingText("MISMATCH!", target.x, target.y, "#FF3B5C");
            target.y -= 30;
            target.flash = 0.18;
            target.mismatchLock = 0.4;
            resetCombo();
          }
          break;
        }
      }
      if (consumed) continue;
    }
  }

  function drawTargets() {
    for (const target of targets) {
      ctx.beginPath();
      ctx.arc(target.x, target.y, target.radius, 0, Math.PI * 2);
      ctx.fillStyle = target.flash > 0 ? "#ffffff" : "#252a39";
      ctx.fill();
      ctx.strokeStyle = target.type === "splitter" ? "#aeb3c0" : palette[target.colorIndex].color;
      ctx.lineWidth = 3;
      ctx.stroke();
      if (target.shieldActive) {
        ctx.beginPath();
        ctx.arc(target.x, target.y, target.radius + 6, 0, Math.PI * 2);
        ctx.strokeStyle = palette[target.shieldColor].color;
        ctx.lineWidth = 4;
        ctx.stroke();
      }
      if (target.type === "splitter") {
        ctx.fillStyle = "#b9bdc7";
        ctx.font = "700 13px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("✦", target.x, target.y + 5);
        continue;
      }
      if (target.type === "chameleon") {
        ctx.beginPath();
        ctx.arc(target.x, target.y, target.radius + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * target.changeTimer / 2.5);
        ctx.strokeStyle = "#f4f6ff";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      drawShape(palette[target.colorIndex].shape, target.x, target.y, 9, palette[target.colorIndex].color);
    }
    const dangerPulse = 0.35 + (Math.sin(performance.now() / 180) + 1) * 0.18;
    ctx.strokeStyle = `rgba(255, 59, 92, ${dangerPulse})`;
    ctx.lineWidth = 2 + dangerPulse * 2;
    ctx.beginPath();
    ctx.moveTo(0, 500);
    ctx.lineTo(WIDTH, 500);
    ctx.stroke();
    for (const target of targets) {
      if (target.y >= 400) {
        ctx.strokeStyle = `rgba(255, 59, 92, ${dangerPulse})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(target.x, 493);
        ctx.lineTo(target.x, 506);
        ctx.stroke();
      }
    }
  }

  function drawProjectiles() {
    for (const projectile of projectiles) {
      for (let i = projectile.trail.length - 1; i >= 0; i--) {
        ctx.globalAlpha = (projectile.trail.length - i) / (projectile.trail.length + 2) * 0.24;
        ctx.beginPath();
        ctx.arc(projectile.trail[i].x, projectile.trail[i].y, projectile.radius * (1 - i * 0.08), 0, Math.PI * 2);
        ctx.fillStyle = palette[projectile.colorIndex].color;
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(projectile.x, projectile.y, projectile.radius, 0, Math.PI * 2);
      ctx.fillStyle = palette[projectile.colorIndex].color;
      ctx.fill();
    }
  }

  function drawParticles() {
    for (const particle of particles) {
      ctx.globalAlpha = particle.life / particle.maxLife;
      ctx.fillStyle = particle.color;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawCannon() {
    ctx.save();
    ctx.translate(cannon.x, cannon.y);
    ctx.rotate(cannon.angle);
    ctx.translate(-cannon.recoil * 8, 0);
    ctx.strokeStyle = "rgba(204, 218, 255, 0.32)";
    ctx.setLineDash([6, 8]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(360, 0);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#34394b";
    ctx.strokeStyle = "#77809b";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-5, -12, 72, 24, 8);
    ctx.fill();
    ctx.stroke();
    if (cannon.flashTimer > 0) {
      ctx.beginPath();
      ctx.arc(69, 0, 7 + cannon.flashTimer * 80, 0, Math.PI * 2);
      ctx.fillStyle = palette[cannon.currentColor].color;
      ctx.globalAlpha = cannon.flashTimer / 0.07;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    ctx.fillStyle = "#1c2030";
    ctx.strokeStyle = "#8891ad";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cannon.x, cannon.y, 26 + cannon.swapPulse * 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (combo >= 8) {
      ctx.beginPath();
      ctx.arc(cannon.x, cannon.y, 34, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 214, 0, ${0.5 + Math.sin(performance.now() / 100) * 0.25})`;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    drawShape(palette[cannon.currentColor].shape, cannon.x, cannon.y, 12, palette[cannon.currentColor].color);
    ctx.beginPath();
    ctx.arc(cannon.x - 24, cannon.y + 22, 8, 0, Math.PI * 2);
    ctx.fillStyle = "#1c2030";
    ctx.fill();
    ctx.strokeStyle = palette[cannon.nextColor].color;
    ctx.stroke();
    drawShape(palette[cannon.nextColor].shape, cannon.x - 24, cannon.y + 22, 4, palette[cannon.nextColor].color);
  }

  function drawHud() {
    ctx.fillStyle = "rgba(10, 12, 20, 0.88)";
    ctx.fillRect(0, 0, WIDTH, 66);
    ctx.textAlign = "left";
    ctx.fillStyle = "#f4f6ff";
    ctx.font = "700 17px system-ui, sans-serif";
    ctx.fillText(`SCORE  ${score.toLocaleString()}`, 22, 27);
    ctx.fillStyle = combo >= 8 ? "#FFD600" : "#b9c1d8";
    ctx.font = "600 13px system-ui, sans-serif";
    ctx.fillText(`MULTIPLIER  x${combo}`, 22, 49);

    ctx.fillStyle = "#252a39";
    ctx.beginPath();
    ctx.roundRect(302, 23, 196, 16, 8);
    ctx.fill();
    ctx.fillStyle = overdrive >= 100 ? "#FFD600" : "#B829FF";
    ctx.beginPath();
    ctx.roundRect(302, 23, 196 * overdrive / 100, 16, 8);
    ctx.fill();
    ctx.textAlign = "center";
    ctx.fillStyle = "#f4f6ff";
    ctx.font = "600 11px system-ui, sans-serif";
    ctx.fillText(overdrive >= 100 ? "PRISM READY  [E]" : "PRISM OVERDRIVE", 400, 18);

    ctx.textAlign = "right";
    ctx.fillStyle = "#b9c1d8";
    ctx.font = "600 13px system-ui, sans-serif";
    ctx.fillText("CORE", 776, 19);
    for (let i = 0; i < 5; i++) {
      const x = 704 + i * 18;
      const y = 39;
      ctx.beginPath();
      ctx.moveTo(x, y + 6);
      ctx.bezierCurveTo(x - 12, y - 1, x - 5, y - 9, x, y - 3);
      ctx.bezierCurveTo(x + 5, y - 9, x + 12, y - 1, x, y + 6);
      ctx.fillStyle = i < lives ? "#FF3B5C" : "#34394b";
      ctx.fill();
    }
    ctx.strokeStyle = muted ? "#737b91" : "#f4f6ff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(644, 34);
    ctx.lineTo(650, 34);
    ctx.lineTo(656, 29);
    ctx.lineTo(656, 48);
    ctx.lineTo(650, 43);
    ctx.lineTo(644, 43);
    ctx.closePath();
    ctx.stroke();
    if (muted) {
      ctx.beginPath();
      ctx.moveTo(660, 32);
      ctx.lineTo(668, 45);
      ctx.moveTo(668, 32);
      ctx.lineTo(660, 45);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(656, 38.5, 8, -0.8, 0.8);
      ctx.stroke();
    }
  }

  function drawMenu() {
    ctx.fillStyle = "#12141D";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.textAlign = "center";
    ctx.fillStyle = "#f4f6ff";
    ctx.font = "800 38px system-ui, sans-serif";
    ctx.fillText("G0109: COLOR CANNON", WIDTH / 2, 112);
    ctx.fillStyle = "#9ca5bd";
    ctx.font = "500 15px system-ui, sans-serif";
    ctx.fillText("MATCH THE COLOR. DEFEND THE CORE.", WIDTH / 2, 145);
    const labels = ["CIRCLE", "TRIANGLE", "SQUARE", "DIAMOND"];
    for (let i = 0; i < palette.length; i++) {
      const x = 170 + i * 155;
      drawShape(palette[i].shape, x, 220, 18, palette[i].color);
      ctx.fillStyle = "#d7dced";
      ctx.font = "600 12px system-ui, sans-serif";
      ctx.fillText(`${palette[i].name.toUpperCase()} · ${labels[i]}`, x, 254);
    }
    ctx.fillStyle = "#9ca5bd";
    ctx.font = "500 14px system-ui, sans-serif";
    ctx.fillText("AIM + FIRE: MOUSE / TOUCH     SWAP: SPACE / RIGHT CLICK / 1–4", WIDTH / 2, 306);
    ctx.fillText("PRISM: E / SHIFT     PAUSE: P / ESC     MUTE: M", WIDTH / 2, 331);
    ctx.fillStyle = "#b9c1d8";
    ctx.fillText(`BEST SCORE  ${bestScore.toLocaleString()}     BEST WAVE  ${bestWave}`, WIDTH / 2, 366);
    ctx.fillStyle = "#00F0FF";
    ctx.beginPath();
    ctx.roundRect(290, 390, 220, 54, 14);
    ctx.fill();
    ctx.fillStyle = "#12141D";
    ctx.font = "800 16px system-ui, sans-serif";
    ctx.fillText("START GAME", WIDTH / 2, 423);
    ctx.fillStyle = "#818aa2";
    ctx.font = "500 12px system-ui, sans-serif";
    ctx.fillText("PRESS ENTER TO BEGIN", WIDTH / 2, 481);
  }

  function drawGameOver() {
    ctx.fillStyle = "rgba(7, 9, 15, 0.88)";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.textAlign = "center";
    ctx.fillStyle = "#FF3B5C";
    ctx.font = "800 40px system-ui, sans-serif";
    ctx.fillText("CORE BREACHED", WIDTH / 2, 170);
    ctx.fillStyle = "#f4f6ff";
    ctx.font = "600 17px system-ui, sans-serif";
    ctx.fillText(`FINAL SCORE  ${score.toLocaleString()}`, WIDTH / 2, 222);
    ctx.fillStyle = "#b9c1d8";
    ctx.font = "500 15px system-ui, sans-serif";
    ctx.fillText(`BEST SCORE  ${bestScore.toLocaleString()}`, WIDTH / 2, 254);
    ctx.fillText(`MAX COMBO  x${maxCombo}     WAVE REACHED  ${wave}`, WIDTH / 2, 284);
    ctx.fillStyle = "#00F0FF";
    ctx.beginPath();
    ctx.roundRect(290, 420, 220, 54, 14);
    ctx.fill();
    ctx.fillStyle = "#12141D";
    ctx.font = "800 16px system-ui, sans-serif";
    ctx.fillText("PLAY AGAIN", WIDTH / 2, 453);
    ctx.fillStyle = "#b9c1d8";
    ctx.font = "500 12px system-ui, sans-serif";
    ctx.fillText("PRESS SPACE OR CLICK", WIDTH / 2, 498);
  }

  function render() {
    if (state === gameState.MENU) {
      drawMenu();
      return;
    }
    ctx.fillStyle = "#12141D";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.save();
    if (shakeTimer > 0) {
      ctx.translate((Math.random() - 0.5) * shakeIntensity, (Math.random() - 0.5) * shakeIntensity);
    }
    ctx.fillStyle = "#8790a8";
    ctx.font = "600 14px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("G0109: COLOR CANNON", WIDTH / 2, 40);
    drawTargets();
    drawParticles();
    drawProjectiles();
    drawCannon();
    if (waveBannerTimer > 0) {
      ctx.fillStyle = `rgba(10, 12, 20, ${Math.min(0.82, waveBannerTimer)})`;
      ctx.fillRect(0, 248, WIDTH, 104);
      ctx.fillStyle = "#f4f6ff";
      ctx.font = "800 42px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`WAVE ${wave}`, WIDTH / 2, 316);
    }
    if (state === gameState.PAUSED) {
      ctx.fillStyle = "rgba(7, 9, 15, 0.76)";
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.fillStyle = "#f4f6ff";
      ctx.textAlign = "center";
      ctx.font = "800 42px system-ui, sans-serif";
      ctx.fillText("PAUSED", WIDTH / 2, 284);
      ctx.fillStyle = "#b9c1d8";
      ctx.font = "500 15px system-ui, sans-serif";
      ctx.fillText("PRESS P OR ESC TO RESUME", WIDTH / 2, 322);
    }
    for (const popup of floatingTexts) {
      ctx.globalAlpha = 1 - popup.age / popup.duration;
      ctx.fillStyle = popup.color;
      ctx.font = "700 15px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(popup.text, popup.x, popup.y);
    }
    ctx.globalAlpha = 1;
    drawHud();
    if (state === gameState.GAMEOVER) drawGameOver();
    ctx.restore();
    if (shockwaveTimer > 0) {
      ctx.beginPath();
      ctx.arc(400, 400, (0.45 - shockwaveTimer) * 950, 0, Math.PI * 2);
      ctx.strokeStyle = `hsla(${(0.45 - shockwaveTimer) * 800}, 100%, 70%, ${shockwaveTimer / 0.45})`;
      ctx.lineWidth = 12;
      ctx.stroke();
    }
  }

  function frame(timestamp) {
    if (!previousTime) previousTime = timestamp;
    const dt = Math.min((timestamp - previousTime) / 1000, 0.1);
    previousTime = timestamp;
    accumulator += dt;
    while (accumulator >= fixedStep) {
      update(fixedStep);
      accumulator -= fixedStep;
    }
    render();
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
})();
