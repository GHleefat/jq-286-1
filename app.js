class Particle {
  constructor(x, y, color, isotopeId) {
    this.x = x;
    this.y = y;
    this.vx = (Math.random() - 0.5) * 2;
    this.vy = (Math.random() - 0.5) * 2;
    this.radius = 4 + Math.random() * 2;
    this.color = color;
    this.isotopeId = isotopeId;
    this.alive = true;
    this.opacity = 1;
    this.decaying = false;
    this.decayProgress = 0;
  }

  update(dt, speed, width, height) {
    if (!this.alive) return;

    this.x += this.vx * speed * dt * 60;
    this.y += this.vy * speed * dt * 60;

    if (this.x - this.radius < 0) {
      this.x = this.radius;
      this.vx *= -1;
    }
    if (this.x + this.radius > width) {
      this.x = width - this.radius;
      this.vx *= -1;
    }
    if (this.y - this.radius < 0) {
      this.y = this.radius;
      this.vy *= -1;
    }
    if (this.y + this.radius > height) {
      this.y = height - this.radius;
      this.vy *= -1;
    }

    if (Math.random() < 0.01) {
      this.vx += (Math.random() - 0.5) * 0.5;
      this.vy += (Math.random() - 0.5) * 0.5;
      const mag = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
      if (mag > 2) {
        this.vx = (this.vx / mag) * 2;
        this.vy = (this.vy / mag) * 2;
      }
    }

    if (this.decaying) {
      this.decayProgress += dt * 3;
      this.opacity = Math.max(0, 1 - this.decayProgress);
      this.radius *= 1 - dt * 2;
      if (this.decayProgress >= 1) {
        this.alive = false;
      }
    }
  }

  draw(ctx) {
    if (!this.alive) return;

    ctx.save();
    ctx.globalAlpha = this.opacity;

    const gradient = ctx.createRadialGradient(
      this.x,
      this.y,
      0,
      this.x,
      this.y,
      this.radius * 2,
    );
    gradient.addColorStop(0, this.color);
    gradient.addColorStop(0.5, this.color + "80");
    gradient.addColorStop(1, this.color + "00");

    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius * 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  startDecay() {
    if (!this.decaying) {
      this.decaying = true;
    }
  }
}

class Isotope {
  constructor(id, name, color, initialCount, decayProbability) {
    this.id = id;
    this.name = name;
    this.color = color;
    this.initialCount = initialCount;
    this.decayProbability = decayProbability;
    this.currentCount = initialCount;
    this.history = [];
    this.halfLife = null;
    this.fittedLambda = null;
  }
}

class Simulation {
  constructor() {
    this.particleCanvas = document.getElementById("particleCanvas");
    this.pctx = this.particleCanvas.getContext("2d");
    this.chartCanvas = document.getElementById("chartCanvas");
    this.cctx = this.chartCanvas.getContext("2d");

    this.isotopes = new Map();
    this.particles = [];
    this.isRunning = false;
    this.isPaused = false;
    this.elapsedTime = 0;
    this.timeScale = 1;
    this.particleSpeed = 1;
    this.lastTime = 0;
    this.nextIsotopeId = 0;

    this.historySampleRate = 0.2;
    this.lastHistorySample = 0;
    this.maxHistoryPoints = 300;

    this.resizeCanvases();
    window.addEventListener("resize", () => this.resizeCanvases());

    this.setupEventListeners();
    this.initializeDefaultIsotopes();
    this.renderIsotopeList();
    this.updateStats();
    this.draw();
  }

  resizeCanvases() {
    const dpr = window.devicePixelRatio || 1;

    const pRect = this.particleCanvas.getBoundingClientRect();
    this.particleCanvas.width = pRect.width * dpr;
    this.particleCanvas.height = pRect.height * dpr;
    this.pctx.scale(dpr, dpr);
    this.particleWidth = pRect.width;
    this.particleHeight = pRect.height;

    const cRect = this.chartCanvas.getBoundingClientRect();
    this.chartCanvas.width = cRect.width * dpr;
    this.chartCanvas.height = cRect.height * dpr;
    this.cctx.scale(dpr, dpr);
    this.chartWidth = cRect.width;
    this.chartHeight = cRect.height;
  }

  setupEventListeners() {
    document
      .getElementById("startBtn")
      .addEventListener("click", () => this.start());
    document
      .getElementById("pauseBtn")
      .addEventListener("click", () => this.pause());
    document
      .getElementById("resetBtn")
      .addEventListener("click", () => this.reset());

    document.getElementById("timeScale").addEventListener("input", (e) => {
      this.timeScale = parseFloat(e.target.value);
      document.getElementById("timeScaleValue").textContent =
        this.timeScale.toFixed(1) + "x";
    });

    document.getElementById("particleSpeed").addEventListener("input", (e) => {
      this.particleSpeed = parseFloat(e.target.value);
      document.getElementById("particleSpeedValue").textContent =
        this.particleSpeed.toFixed(1);
    });

    document
      .getElementById("newIsotopeDecay")
      .addEventListener("input", (e) => {
        document.getElementById("newIsotopeDecayValue").textContent =
          parseFloat(e.target.value).toFixed(3);
      });

    document
      .getElementById("addIsotopeBtn")
      .addEventListener("click", () => this.addIsotopeFromInput());
  }

  initializeDefaultIsotopes() {
    this.addIsotope("Isotope-A", "#ef4444", 200, 0.05);
    this.addIsotope("Isotope-B", "#3b82f6", 200, 0.1);
  }

  addIsotope(name, color, count, decayProb) {
    const id = this.nextIsotopeId++;
    const isotope = new Isotope(id, name, color, count, decayProb);
    this.isotopes.set(id, isotope);

    for (let i = 0; i < count; i++) {
      const x = 20 + Math.random() * (this.particleWidth - 40);
      const y = 20 + Math.random() * (this.particleHeight - 40);
      this.particles.push(new Particle(x, y, color, id));
    }

    return id;
  }

  addIsotopeFromInput() {
    const name =
      document.getElementById("newIsotopeName").value.trim() ||
      `Isotope-${String.fromCharCode(65 + this.isotopes.size)}`;
    const color = document.getElementById("newIsotopeColor").value;
    const count = Math.min(
      2000,
      Math.max(
        1,
        parseInt(document.getElementById("newIsotopeCount").value) || 200,
      ),
    );
    const decayProb = parseFloat(
      document.getElementById("newIsotopeDecay").value,
    );

    this.addIsotope(name, color, count, decayProb);
    this.renderIsotopeList();
    this.updateStats();
  }

  removeIsotope(id) {
    this.isotopes.delete(id);
    this.particles = this.particles.filter((p) => p.isotopeId !== id);
    this.renderIsotopeList();
    this.updateStats();
  }

  renderIsotopeList() {
    const container = document.getElementById("isotopeList");
    container.innerHTML = "";

    for (const [id, iso] of this.isotopes) {
      const card = document.createElement("div");
      card.className = "isotope-card";
      card.innerHTML = `
                <div class="isotope-header">
                    <div class="isotope-name">
                        <span class="color-dot" style="background:${iso.color}"></span>
                        ${iso.name}
                    </div>
                    <button class="remove-btn" data-id="${id}" title="删除">×</button>
                </div>
                <div class="isotope-info">
                    初始: <span>${iso.initialCount}</span> 个<br>
                    衰变概率: <span>${iso.decayProbability.toFixed(3)}/s</span><br>
                    理论半衰期: <span>${(Math.log(2) / iso.decayProbability).toFixed(2)}s</span>
                </div>
            `;
      container.appendChild(card);
    }

    container.querySelectorAll(".remove-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        this.removeIsotope(parseInt(e.target.dataset.id));
      });
    });
  }

  start() {
    if (this.isRunning && !this.isPaused) return;
    if (!this.isRunning) {
      this.isRunning = true;
      this.lastTime = performance.now();
      this.loop();
    }
    this.isPaused = false;
  }

  pause() {
    this.isPaused = true;
  }

  reset() {
    this.isRunning = false;
    this.isPaused = false;
    this.elapsedTime = 0;
    this.lastHistorySample = 0;
    this.particles = [];

    for (const [id, iso] of this.isotopes) {
      iso.currentCount = iso.initialCount;
      iso.history = [];
      iso.halfLife = null;
      iso.fittedLambda = null;

      for (let i = 0; i < iso.initialCount; i++) {
        const x = 20 + Math.random() * (this.particleWidth - 40);
        const y = 20 + Math.random() * (this.particleHeight - 40);
        this.particles.push(new Particle(x, y, iso.color, id));
      }
    }

    this.updateStats();
    this.draw();
  }

  loop() {
    if (!this.isRunning) return;

    const now = performance.now();
    let dt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    dt = Math.min(dt, 0.1);

    if (!this.isPaused) {
      this.update(dt * this.timeScale);
    }

    this.draw();
    requestAnimationFrame(() => this.loop());
  }

  update(dt) {
    this.elapsedTime += dt;

    for (const particle of this.particles) {
      if (particle.alive && !particle.decaying) {
        const isotope = this.isotopes.get(particle.isotopeId);
        if (isotope) {
          const decayProb = 1 - Math.exp(-isotope.decayProbability * dt);
          if (Math.random() < decayProb) {
            particle.startDecay();
          }
        }
      }
      particle.update(
        dt,
        this.particleSpeed,
        this.particleWidth,
        this.particleHeight,
      );
    }

    const aliveCounts = new Map();
    for (const [id] of this.isotopes) aliveCounts.set(id, 0);

    this.particles = this.particles.filter((p) => p.alive);
    for (const p of this.particles) {
      if (!p.decaying) {
        aliveCounts.set(p.isotopeId, (aliveCounts.get(p.isotopeId) || 0) + 1);
      }
    }

    for (const [id, iso] of this.isotopes) {
      iso.currentCount = aliveCounts.get(id) || 0;
    }

    if (this.elapsedTime - this.lastHistorySample >= this.historySampleRate) {
      this.lastHistorySample = this.elapsedTime;
      for (const [id, iso] of this.isotopes) {
        iso.history.push({ t: this.elapsedTime, n: iso.currentCount });
        if (iso.history.length > this.maxHistoryPoints) {
          iso.history.shift();
        }
      }
      this.fitExponential();
    }

    this.updateStats();
  }

  fitExponential() {
    for (const [id, iso] of this.isotopes) {
      if (iso.history.length < 5) continue;

      let sumT = 0,
        sumLnN = 0,
        sumT2 = 0,
        sumTLnN = 0;
      let n = 0;
      const N0 = iso.initialCount;

      for (const pt of iso.history) {
        if (pt.n <= 0) continue;
        const lnN = Math.log(Math.max(pt.n, 1) / N0);
        sumT += pt.t;
        sumLnN += lnN;
        sumT2 += pt.t * pt.t;
        sumTLnN += pt.t * lnN;
        n++;
      }

      if (n < 3) continue;

      const denom = n * sumT2 - sumT * sumT;
      if (Math.abs(denom) < 1e-10) continue;

      const lambda = -(n * sumTLnN - sumT * sumLnN) / denom;
      if (lambda <= 0) continue;

      iso.fittedLambda = lambda;
      iso.halfLife = Math.log(2) / lambda;
    }
  }

  updateStats() {
    const panel = document.getElementById("statsPanel");
    let html = `<div class="stat-row">
            <span class="stat-label">已过时间</span>
            <span class="stat-value">${this.elapsedTime.toFixed(2)}s</span>
        </div>`;

    let totalAlive = 0;
    let totalInitial = 0;

    for (const [id, iso] of this.isotopes) {
      totalAlive += iso.currentCount;
      totalInitial += iso.initialCount;

      html += `<div class="stat-row">
                <span class="stat-label" style="display:flex;align-items:center;gap:6px;">
                    <span class="color-dot" style="background:${iso.color}"></span>
                    ${iso.name}
                </span>
                <span class="stat-value">${iso.currentCount}/${iso.initialCount}</span>
            </div>`;

      if (iso.halfLife !== null) {
        html += `<div class="stat-row">
                    <span class="stat-label">&nbsp;&nbsp;测量半衰期</span>
                    <span class="stat-value stat-half-life">${iso.halfLife.toFixed(2)}s</span>
                </div>`;
      }
    }

    html += `<div class="stat-row">
            <span class="stat-label">总存活数</span>
            <span class="stat-value">${totalAlive}/${totalInitial}</span>
        </div>`;

    panel.innerHTML = html;
  }

  draw() {
    this.drawParticles();
    this.drawChart();
  }

  drawParticles() {
    const ctx = this.pctx;
    ctx.fillStyle = "rgba(15, 23, 42, 0.35)";
    ctx.fillRect(0, 0, this.particleWidth, this.particleHeight);

    ctx.strokeStyle = "rgba(148, 163, 184, 0.05)";
    ctx.lineWidth = 1;
    const gridSize = 40;
    for (let x = 0; x < this.particleWidth; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.particleHeight);
      ctx.stroke();
    }
    for (let y = 0; y < this.particleHeight; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.particleWidth, y);
      ctx.stroke();
    }

    for (const particle of this.particles) {
      particle.draw(ctx);
    }
  }

  drawChart() {
    const ctx = this.cctx;
    const w = this.chartWidth;
    const h = this.chartHeight;
    const padL = 50,
      padR = 20,
      padT = 20,
      padB = 40;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    ctx.fillStyle = "rgba(15, 23, 42, 1)";
    ctx.fillRect(0, 0, w, h);

    let maxN = 0;
    let maxT = this.elapsedTime > 0 ? this.elapsedTime : 10;
    for (const [id, iso] of this.isotopes) {
      maxN = Math.max(maxN, iso.initialCount);
      for (const pt of iso.history) {
        maxT = Math.max(maxT, pt.t);
      }
    }
    maxN = Math.max(maxN, 10);
    maxT = Math.max(maxT, 10);

    ctx.strokeStyle = "rgba(148, 163, 184, 0.15)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 5; i++) {
      const y = padT + (plotH * i) / 5;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();

      ctx.fillStyle = "#94a3b8";
      ctx.font = "11px sans-serif";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      const val = Math.round(maxN * (1 - i / 5));
      ctx.fillText(val, padL - 8, y);
    }

    const tStep = Math.pow(10, Math.floor(Math.log10(maxT)));
    for (let t = 0; t <= maxT; t += tStep) {
      const x = padL + (t / maxT) * plotW;
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, padT + plotH);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.1)";
      ctx.stroke();

      ctx.fillStyle = "#94a3b8";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(t.toFixed(tStep < 1 ? 1 : 0) + "s", x, padT + plotH + 6);
    }

    ctx.strokeStyle = "rgba(148, 163, 184, 0.4)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, padT + plotH);
    ctx.lineTo(padL + plotW, padT + plotH);
    ctx.stroke();

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "12px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("时间 (s)", padL + plotW / 2, h - 10);

    ctx.save();
    ctx.translate(14, padT + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText("剩余原子数", 0, 0);
    ctx.restore();

    const toX = (t) => padL + (t / maxT) * plotW;
    const toY = (n) => padT + plotH - (n / maxN) * plotH;

    for (const [id, iso] of this.isotopes) {
      if (iso.fittedLambda !== null && iso.history.length > 0) {
        ctx.strokeStyle = iso.color + "60";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        let first = true;
        for (let t = 0; t <= maxT; t += maxT / 100) {
          const nFitted = iso.initialCount * Math.exp(-iso.fittedLambda * t);
          if (nFitted < 0) break;
          const x = toX(t);
          const y = toY(nFitted);
          if (first) {
            ctx.moveTo(x, y);
            first = false;
          } else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.setLineDash([]);

        const tHalf = Math.log(2) / iso.fittedLambda;
        if (tHalf <= maxT) {
          const nHalf = iso.initialCount * 0.5;
          const xHalf = toX(tHalf);
          const yHalf = toY(nHalf);

          ctx.strokeStyle = iso.color + "80";
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(xHalf, padT);
          ctx.lineTo(xHalf, yHalf);
          ctx.lineTo(padL, yHalf);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = iso.color;
          ctx.font = "bold 11px sans-serif";
          ctx.textAlign = "left";
          ctx.textBaseline = "bottom";
          ctx.fillText(` t½=${tHalf.toFixed(2)}s`, xHalf + 4, yHalf - 2);
        }
      }

      if (iso.history.length > 1) {
        ctx.strokeStyle = iso.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < iso.history.length; i++) {
          const pt = iso.history[i];
          const x = toX(pt.t);
          const y = toY(pt.n);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        ctx.fillStyle = iso.color;
        for (const pt of iso.history) {
          const x = toX(pt.t);
          const y = toY(pt.n);
          ctx.beginPath();
          ctx.arc(x, y, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    this.drawLegend(ctx, padL + 10, padT + 10);
  }

  drawLegend(ctx, x, y) {
    let offsetY = 0;
    ctx.font = "12px sans-serif";
    for (const [id, iso] of this.isotopes) {
      ctx.fillStyle = iso.color;
      ctx.fillRect(x, y + offsetY, 14, 14);

      ctx.strokeStyle = iso.color + "80";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(x + 20, y + offsetY + 7);
      ctx.lineTo(x + 34, y + offsetY + 7);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "#e4e4e7";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(
        `${iso.name} (${iso.currentCount})`,
        x + 40,
        y + offsetY + 8,
      );
      offsetY += 22;
    }
  }
}

document.addEventListener("DOMContentLoaded", () => {
  window.simulation = new Simulation();
});
