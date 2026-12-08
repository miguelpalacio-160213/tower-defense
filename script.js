
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const $ = id => document.getElementById(id);

// ESTADO DO JOGO

let money = 250;
let lives = 20;
let wave = 1;

let towers = [];
let enemies = [];
let bullets = [];

let selectedTower = null;
let placingTower = null;

let waveActive = false;
let paused = false;
let gameOver = false;

let speedMultiplier = 1;
let spawnTimer = 0;
let spawned = 0;
let totalEnemies = 0;

let mouse = { x: 0, y: 0 };

// CONFIGURAÇÃO DAS TORRES

const towerTypes = {
    basic: {
        name: "Torre básica",
        price: 50,
        damage: 15,
        range: 125,
        cooldown: 35,
        bulletSpeed: 6,
        color: "#2776e8",
        description: "Torre equilibrada."
    },

    sniper: {
        name: "Atirador de elite",
        price: 120,
        damage: 45,
        range: 999,
        cooldown: 90,
        bulletSpeed: 15,
        color: "#a44fe0",
        description: "Alcance enorme e dano alto."
    },

    ice: {
        name: "Torre de gelo",
        price: 100,
        damage: 5,
        range: 115,
        cooldown: 55,
        bulletSpeed: 5,
        color: "#43d9ed",
        description: "Diminui a velocidade dos balões."
    },

    cannon: {
        name: "Canhão",
        price: 180,
        damage: 35,
        range: 155,
        cooldown: 80,
        bulletSpeed: 4,
        color: "#e47d32",
        description: "Explosões causam dano em área."
    }
};

// CAMINHO DOS BALÕES

const path = [
    { x: 0, y: 150 },
    { x: 180, y: 150 },
    { x: 180, y: 400 },
    { x: 400, y: 400 },
    { x: 400, y: 180 },
    { x: 650, y: 180 },
    { x: 650, y: 480 },
    { x: 900, y: 480 }
];

// INTERFACE

function updateUI() {
    $("money").textContent = money;
    $("lives").textContent = lives;
    $("wave").textContent = wave;

    document.querySelectorAll(".tower-btn").forEach(button => {
        const type = button.dataset.tower;
        button.disabled = money < towerTypes[type].price;
    });
}

function message(text) {
    $("message").textContent = text;
}

// INIMIGOS

class Enemy {
    constructor() {
        this.x = path[0].x;
        this.y = path[0].y;

        this.segment = 0;
        this.progress = 0;

        this.speed = 1.3 + wave * 0.08;
        this.maxHp = 30 + wave * 10;
        this.hp = this.maxHp;

        this.radius = 13;
        this.slowTimer = 0;
        this.dead = false;

        this.color = ["#ff4040", "#ff9d35", "#e84c9b"][wave % 3];
    }

    update(dt) {
        if (this.dead) return;

        let target = path[this.segment + 1];

        if (!target) {
            lives--;
            updateUI();
            this.dead = true;

            if (lives <= 0) {
                gameOver = true;
                waveActive = false;
                message("Fim de jogo! Você perdeu!");
            }

            return;
        }

        let dx = target.x - this.x;
        let dy = target.y - this.y;
        let distance = Math.hypot(dx, dy);

        let currentSpeed = this.speed;

        if (this.slowTimer > 0) {
            currentSpeed *= 0.5;
            this.slowTimer -= dt;
        }

        let movement = currentSpeed * dt;

        if (distance <= movement) {
            this.x = target.x;
            this.y = target.y;
            this.segment++;
        } else {
            this.x += dx / distance * movement;
            this.y += dy / distance * movement;
        }

        let segmentLength = Math.hypot(
    target.x - path[this.segment].x,
    target.y - path[this.segment].y
);

this.progress = this.segment +
    (1 - distance / segmentLength);
    }

    draw() {
        ctx.fillStyle = this.color;

        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();

        // OLHOS
        ctx.fillStyle = "white";
        ctx.beginPath();
        ctx.arc(this.x - 4, this.y - 3, 3, 0, Math.PI * 2);
        ctx.arc(this.x + 4, this.y - 3, 3, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#222";
        ctx.beginPath();
        ctx.arc(this.x - 4, this.y - 3, 1.5, 0, Math.PI * 2);
        ctx.arc(this.x + 4, this.y - 3, 1.5, 0, Math.PI * 2);
        ctx.fill();

        // BARRA DE VIDA
        ctx.fillStyle = "#333";
        ctx.fillRect(this.x - 16, this.y - 23, 32, 5);

        ctx.fillStyle = "#38dc55";
        ctx.fillRect(
            this.x - 16,
            this.y - 23,
            32 * Math.max(0, this.hp / this.maxHp),
            5
        );
    }
}

// TORRES

class Tower {
    constructor(x, y, type) {
        const config = towerTypes[type];

        this.x = x;
        this.y = y;
        this.type = type;

        this.name = config.name;
        this.damage = config.damage;
        this.range = config.range;
        this.cooldownMax = config.cooldown;
        this.cooldown = 0;
        this.bulletSpeed = config.bulletSpeed;
        this.color = config.color;

        this.level = 1;
        this.invested = config.price;
    }

    update(dt) {
        this.cooldown -= dt;

        if (this.cooldown > 0) return;

        // Escolhe o balão mais avançado dentro do alcance
        let targets = enemies.filter(enemy =>
            !enemy.dead &&
            Math.hypot(enemy.x - this.x, enemy.y - this.y)
                <= this.range
        );

        targets.sort((a, b) => b.progress - a.progress);

        let target = targets[0];

        if (!target) return;

        bullets.push({
            x: this.x,
            y: this.y,
            target: target,
            speed: this.bulletSpeed,
            damage: this.damage,
            type: this.type,
            dead: false
        });

        this.cooldown = this.cooldownMax;
    }

    draw() {
        // BASE
        ctx.fillStyle = "#263b50";
        ctx.beginPath();
        ctx.arc(this.x, this.y, 22, 0, Math.PI * 2);
        ctx.fill();

        // TORRE
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, 17, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = "white";
        ctx.lineWidth = 2;
        ctx.stroke();

        // CENTRO
        ctx.fillStyle = "white";
        ctx.beginPath();
        ctx.arc(this.x, this.y, 6, 0, Math.PI * 2);
        ctx.fill();

        // NÍVEL
        ctx.fillStyle = "#fff";
        ctx.font = "11px Arial";
        ctx.fillText(this.level, this.x + 16, this.y - 15);
    }
}

// MOSTRAR ALCANCE

function drawRange(x, y, range, color = "#ffffff") {
    ctx.beginPath();
    ctx.arc(x, y, range, 0, Math.PI * 2);

    ctx.fillStyle = color === "#ffffff"
        ? "rgba(255,255,255,0.10)"
        : "rgba(255,255,255,0.12)";

    ctx.fill();

    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
}

// MAPA

function drawMap() {
    ctx.fillStyle = "#75bd53";
    ctx.fillRect(0, 0, 900, 600);

    // Pequenos detalhes na grama
    ctx.fillStyle = "rgba(30,100,30,0.12)";

    for (let i = 0; i < 60; i++) {
        let x = (i * 137) % 900;
        let y = (i * 83) % 600;

        ctx.fillRect(x, y, 3, 3);
    }

    ctx.beginPath();
    ctx.moveTo(path[0].x, path[0].y);

    for (let point of path) {
        ctx.lineTo(point.x, point.y);
    }

    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.strokeStyle = "#bd9869";
    ctx.lineWidth = 78;
    ctx.stroke();

    ctx.strokeStyle = "#ecd2a4";
    ctx.lineWidth = 64;
    ctx.stroke();
}

// VERIFICA SE PODE CONSTRUIR

function isOnPath(x, y) {
    for (let i = 0; i < path.length - 1; i++) {
        let a = path[i];
        let b = path[i + 1];

        let dx = b.x - a.x;
        let dy = b.y - a.y;

        let t = Math.max(0, Math.min(1,
            ((x - a.x) * dx + (y - a.y) * dy) /
            (dx * dx + dy * dy)
        ));

        let px = a.x + t * dx;
        let py = a.y + t * dy;

        if (Math.hypot(x - px, y - py) < 48) {
            return true;
        }
    }

    return false;
}

function canBuild(x, y) {
    if (x < 25 || x > 875 || y < 25 || y > 575) {
        return false;
    }

    if (isOnPath(x, y)) return false;

    if (towers.some(t =>
        Math.hypot(t.x - x, t.y - y) < 45
    )) {
        return false;
    }

    return true;
}

// SELEÇÃO E POSICIONAMENTO

function selectTower(tower) {
    selectedTower = tower;
    updateTowerPanel();
}

function updateTowerPanel() {
    if (!selectedTower) {
        $("towerPanel").classList.add("hidden");
        return;
    }

    $("towerPanel").classList.remove("hidden");

    $("towerName").textContent =
        selectedTower.name + " — Nível " + selectedTower.level;

    $("towerInfo").innerHTML = `
        ⚔️ Dano: ${selectedTower.damage}<br>
        🎯 Alcance: ${selectedTower.range}<br>
        ⏱️ Intervalo: ${selectedTower.cooldownMax}<br>
        💰 Investido: $${selectedTower.invested}
    `;

    let cost = selectedTower.level * 75;

    $("upgradeBtn").textContent =
        `⬆ Melhorar ($${cost})`;

    $("upgradeBtn").disabled =
        money < cost || selectedTower.level >= 5;
}

function getMousePosition(event) {
    const rect = canvas.getBoundingClientRect();

    return {
        x: (event.clientX - rect.left) * canvas.width / rect.width,
        y: (event.clientY - rect.top) * canvas.height / rect.height
    };
}

canvas.addEventListener("mousemove", event => {
    mouse = getMousePosition(event);
});

canvas.addEventListener("click", event => {
    if (paused || gameOver) return;

    const pos = getMousePosition(event);
    const x = pos.x;
    const y = pos.y;

    // Se estiver construindo
    if (placingTower) {
        const config = towerTypes[placingTower];

        if (money < config.price) {
            message("Dinheiro insuficiente!");
            return;
        }

        if (!canBuild(x, y)) {
            message("Não é possível construir aqui!");
            return;
        }

        const tower = new Tower(x, y, placingTower);

        towers.push(tower);
        money -= config.price;

        placingTower = null;

        document.querySelectorAll(".tower-btn").forEach(btn =>
            btn.classList.remove("active")
        );

        selectTower(tower);
        updateUI();

        message("Torre construída!");
        return;
    }

    // Tenta selecionar uma torre
    const clickedTower = towers.find(t =>
        Math.hypot(t.x - x, t.y - y) < 23
    );

    if (clickedTower) {
        selectTower(clickedTower);
        message("Torre selecionada!");
    } else {
        selectedTower = null;
        updateTowerPanel();
    }
});

// ESCOLHER TORRES NA LOJA

document.querySelectorAll(".tower-btn").forEach(button => {
    button.onclick = () => {
        const type = button.dataset.tower;
        const config = towerTypes[type];

        if (money < config.price) {
            message("Dinheiro insuficiente!");
            return;
        }

        placingTower = type;
        selectedTower = null;

        updateTowerPanel();

        document.querySelectorAll(".tower-btn").forEach(btn =>
            btn.classList.remove("active")
        );

        button.classList.add("active");

        message(
            config.name + ": clique na grama para posicionar."
        );
    };
});

// MELHORAR TORRE

$("upgradeBtn").onclick = () => {
    if (!selectedTower || selectedTower.level >= 5) return;

    const cost = selectedTower.level * 75;

    if (money < cost) {
        message("Dinheiro insuficiente!");
        return;
    }

    money -= cost;

    selectedTower.level++;
    selectedTower.invested += cost;

    selectedTower.damage = Math.round(
        selectedTower.damage * 1.4
    );

    selectedTower.range += 12;
    selectedTower.cooldownMax = Math.max(
        8,
        selectedTower.cooldownMax * 0.92
    );

    updateUI();
    updateTowerPanel();

    message("Torre melhorada!");
};

// VENDER TORRE

$("sellBtn").onclick = () => {
    if (!selectedTower) return;

    const refund = Math.floor(selectedTower.invested * 0.7);

    money += refund;

    towers = towers.filter(t => t !== selectedTower);

    selectedTower = null;

    updateUI();
    updateTowerPanel();

    message("Torre vendida por $" + refund);
};

// CANCELAR CONSTRUÇÃO

$("cancelBtn").onclick = () => {
    placingTower = null;

    document.querySelectorAll(".tower-btn").forEach(btn =>
        btn.classList.remove("active")
    );

    message("Construção cancelada.");
};

// DISPAROS

function updateBullets(dt) {
    bullets.forEach(bullet => {
        if (bullet.dead) return;

        if (!bullet.target || bullet.target.dead) {
            bullet.dead = true;
            return;
        }

        let dx = bullet.target.x - bullet.x;
        let dy = bullet.target.y - bullet.y;
        let distance = Math.hypot(dx, dy);

        let movement = bullet.speed * dt;

        if (distance <= movement + bullet.target.radius) {
            bullet.dead = true;

            if (bullet.type === "cannon") {
                // EXPLOSÃO
                enemies.forEach(enemy => {
                    if (enemy.dead) return;

                    if (Math.hypot(
                        enemy.x - bullet.target.x,
                        enemy.y - bullet.target.y
                    ) < 65) {
                        damageEnemy(enemy, bullet.damage);
                    }
                });
            } else {
                damageEnemy(bullet.target, bullet.damage);

                if (bullet.type === "ice" && !bullet.target.dead) {
                    bullet.target.slowTimer = 100;
                }
            }
        } else {
            bullet.x += dx / distance * movement;
            bullet.y += dy / distance * movement;
        }
    });

    bullets = bullets.filter(b => !b.dead);
}

function damageEnemy(enemy, damage) {
    if (enemy.dead) return;

    enemy.hp -= damage;

    if (enemy.hp <= 0) {
        enemy.dead = true;
        money += 5;
        updateUI();
    }
}

// DESENHAR PROJÉTEIS

function drawBullets() {
    bullets.forEach(bullet => {
        if (bullet.type === "ice") {
            ctx.fillStyle = "#8df5ff";
        } else if (bullet.type === "cannon") {
            ctx.fillStyle = "#ff9c3c";
        } else if (bullet.type === "sniper") {
            ctx.fillStyle = "#e9baff";
        } else {
            ctx.fillStyle = "#fff34a";
        }

        ctx.beginPath();
        ctx.arc(bullet.x, bullet.y, 6, 0, Math.PI * 2);
        ctx.fill();
    });
}

// ONDAS

function startWave() {
    if (waveActive || gameOver || paused) return;

    waveActive = true;
    spawned = 0;
    spawnTimer = 0;
    totalEnemies = 5 + wave * 2;

    message("Onda " + wave + " iniciada!");
}

$("startBtn").onclick = startWave;

function update(dt) {
    if (waveActive) {
        spawnTimer += dt;

        if (spawned < totalEnemies && spawnTimer >= 55) {
            enemies.push(new Enemy());

            spawned++;
            spawnTimer = 0;
        }
    }

    enemies.forEach(enemy => enemy.update(dt));
    towers.forEach(tower => tower.update(dt));

    updateBullets(dt);

    enemies = enemies.filter(enemy => !enemy.dead);

    if (
        waveActive &&
        spawned >= totalEnemies &&
        enemies.length === 0
    ) {
        waveActive = false;
        wave++;

        money += 25;

        updateUI();

        message("Onda concluída! +$25 de bônus.");
    }
}

// DESENHAR TUDO

function draw() {
    drawMap();

    // ALCANCE DA TORRE SELECIONADA
    if (selectedTower) {
        drawRange(
            selectedTower.x,
            selectedTower.y,
            selectedTower.range
        );
    }

    // PRÉ-VISUALIZAÇÃO DA CONSTRUÇÃO
    if (placingTower) {
        const config = towerTypes[placingTower];

        drawRange(
            mouse.x,
            mouse.y,
            config.range,
            canBuild(mouse.x, mouse.y) ? "#ffffff" : "#ff5555"
        );

        ctx.globalAlpha = 0.7;
        ctx.fillStyle = config.color;

        ctx.beginPath();
        ctx.arc(mouse.x, mouse.y, 17, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 1;
    }

    towers.forEach(tower => tower.draw());

    enemies.forEach(enemy => enemy.draw());

    drawBullets();

    if (paused) {
        ctx.fillStyle = "rgba(0,0,0,0.55)";
        ctx.fillRect(0, 0, 900, 600);

        ctx.fillStyle = "white";
        ctx.font = "bold 45px Arial";
        ctx.textAlign = "center";
        ctx.fillText("PAUSADO", 450, 300);
        ctx.textAlign = "left";
    }
}

// PAUSA E VELOCIDADE

$("pauseBtn").onclick = () => {
    if (gameOver) return;

    paused = !paused;

    $("pauseBtn").textContent =
        paused ? "▶ Continuar" : "⏸ Pausar";
};

$("speedBtn").onclick = () => {
    speedMultiplier = speedMultiplier === 1 ? 2 : 1;

    $("speedBtn").textContent =
        "⏩ Velocidade: " + speedMultiplier + "x";
};

// MENU INICIAL

$("playBtn").onclick = () => {
    $("mainMenu").classList.add("hidden");
    $("gameScreen").classList.remove("hidden");

    updateUI();
    message("Escolha uma torre para começar!");
};

// LOOP DO JOGO

let lastTime = 0;

function gameLoop(timestamp) {
    let dt = Math.min((timestamp - lastTime) / 16.67, 3);
    lastTime = timestamp;

    if (!paused && !gameOver) {
        update(dt * speedMultiplier);
    }

    draw();

    requestAnimationFrame(gameLoop);
}

$("restartBtn").onclick = () => {
    money = 250;
    lives = 20;
    wave = 1;

    towers = [];
    enemies = [];
    bullets = [];

    selectedTower = null;
    placingTower = null;

    waveActive = false;
    paused = false;
    gameOver = false;

    spawned = 0;
    spawnTimer = 0;

    speedMultiplier = 1;

    $("pauseBtn").textContent = "⏸ Pausar";
    $("speedBtn").textContent = "⏩ Velocidade: 1x";

    updateUI();
    updateTowerPanel();

    message("Nova partida iniciada!");
};

updateUI();
gameLoop(0);
