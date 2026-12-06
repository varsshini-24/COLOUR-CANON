
"use strict";

(() => {
  const WIDTH = 800;
  const HEIGHT = 600;
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const gameState = { MENU: "MENU", PLAYING: "PLAYING", GAMEOVER: "GAMEOVER" };
  let state = gameState.MENU;
  let previousTime = 0;
  let accumulator = 0;
  const fixedStep = 1 / 60;

  function update(dt) {
    if (state !== gameState.PLAYING) return;
    void dt;
  }

  function render() {
    ctx.fillStyle = "#12141D";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = "#8790a8";
    ctx.font = "600 14px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("G0109: COLOR CANNON", WIDTH / 2, 40);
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
