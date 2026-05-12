// ================= 坦克大战 Tank Battle =================
(() => {
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;
const TILE = 20;
const COLS = W / TILE;
const ROWS = H / TILE;

// ---------- HUD ----------
const hud = {
    level: document.getElementById('level'),
    score: document.getElementById('score'),
    lives: document.getElementById('lives'),
    enemies: document.getElementById('enemies'),
};

const menu = document.getElementById('menu');
const gameOverEl = document.getElementById('game-over');
const pauseEl = document.getElementById('pause');
const endTitle = document.getElementById('end-title');
const finalScore = document.getElementById('final-score');
const finalLevel = document.getElementById('final-level');

// ---------- Audio ----------
let audioCtx = null;
function beep(freq, dur, type = 'square', vol = 0.05) {
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.value = vol;
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + dur);
}
const sfx = {
    shoot: () => beep(440, 0.08, 'square', 0.04),
    hit: () => beep(120, 0.15, 'sawtooth', 0.06),
    boom: () => { beep(80, 0.3, 'sawtooth', 0.08); setTimeout(() => beep(60, 0.2, 'square', 0.05), 80); },
    pickup: () => { beep(660, 0.08); setTimeout(() => beep(880, 0.1), 80); },
    levelup: () => { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.15), i * 100)); },
};

// ---------- Input ----------
const keys = {};
window.addEventListener('keydown', e => {
    keys[e.key.toLowerCase()] = true;
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(e.key.toLowerCase())) e.preventDefault();
    if (e.key.toLowerCase() === 'p' && game.state === 'playing') togglePause();
    else if (e.key.toLowerCase() === 'p' && game.state === 'paused') togglePause();
});
window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });

// ---------- Game State ----------
const game = {
    state: 'menu', // menu, playing, paused, over
    level: 1,
    score: 0,
    lives: 3,
    tiles: [],         // map tiles
    player: null,
    enemies: [],
    bullets: [],
    explosions: [],
    powerups: [],
    spawnQueue: [],
    spawnTimer: 0,
    base: null,        // the eagle/base to protect
    flashTimer: 0,
};

// Tile types: 0=empty, 1=brick, 2=steel, 3=water, 4=bush, 5=ice
const TILE_EMPTY = 0, TILE_BRICK = 1, TILE_STEEL = 2, TILE_WATER = 3, TILE_BUSH = 4, TILE_ICE = 5;

// ---------- Helpers ----------
const rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const choose = arr => arr[Math.floor(Math.random() * arr.length)];

function rectOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function tileAt(px, py) {
    const c = Math.floor(px / TILE);
    const r = Math.floor(py / TILE);
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return TILE_STEEL;
    return game.tiles[r][c];
}

function setTile(c, r, v) {
    if (c >= 0 && c < COLS && r >= 0 && r < ROWS) game.tiles[r][c] = v;
}

function isBlocking(t) {
    return t === TILE_BRICK || t === TILE_STEEL || t === TILE_WATER;
}

function canMoveTo(x, y, w, h) {
    // sample multiple points along the bounding box
    const step = TILE - 1;
    for (let dx = 0; dx <= w; dx += step) {
        for (let dy = 0; dy <= h; dy += step) {
            if (isBlocking(tileAt(x + Math.min(dx, w - 1), y + Math.min(dy, h - 1)))) return false;
        }
    }
    return true;
}

// ---------- Level Generation ----------
function buildLevel(level) {
    const t = [];
    for (let r = 0; r < ROWS; r++) {
        const row = [];
        for (let c = 0; c < COLS; c++) row.push(TILE_EMPTY);
        t.push(row);
    }

    // Border steel walls
    for (let c = 0; c < COLS; c++) { t[0][c] = TILE_STEEL; t[ROWS - 1][c] = TILE_STEEL; }
    for (let r = 0; r < ROWS; r++) { t[r][0] = TILE_STEEL; t[r][COLS - 1] = TILE_STEEL; }

    // Generate brick clusters based on level
    const clusters = 8 + level * 2;
    for (let i = 0; i < clusters; i++) {
        const cx = rand(3, COLS - 4);
        const cy = rand(3, ROWS - 6);
        const size = rand(2, 4);
        for (let dy = 0; dy < size; dy++) {
            for (let dx = 0; dx < size; dx++) {
                if (Math.random() < 0.85) t[cy + dy][cx + dx] = TILE_BRICK;
            }
        }
    }

    // Some steel blocks for difficulty
    const steelCount = Math.min(level, 6);
    for (let i = 0; i < steelCount; i++) {
        const cx = rand(3, COLS - 4);
        const cy = rand(3, ROWS - 6);
        t[cy][cx] = TILE_STEEL;
        if (Math.random() < 0.5) t[cy][cx + 1] = TILE_STEEL;
    }

    // Water obstacle
    if (level >= 2) {
        const wx = rand(5, COLS - 8);
        const wy = rand(8, ROWS - 8);
        for (let dy = 0; dy < 2; dy++)
            for (let dx = 0; dx < 4; dx++)
                t[wy + dy][wx + dx] = TILE_WATER;
    }

    // Bush (cover)
    if (level >= 3) {
        const bx = rand(3, COLS - 6);
        const by = rand(3, ROWS - 6);
        for (let dy = 0; dy < 3; dy++)
            for (let dx = 0; dx < 3; dx++)
                if (Math.random() < 0.7) t[by + dy][bx + dx] = TILE_BUSH;
    }

    // Base (eagle) at bottom center, with brick fortress
    const bx = Math.floor(COLS / 2) - 1;
    const by = ROWS - 3;
    // Clear area
    for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 2; dx++)
            t[by + dy] && (t[by + dy][bx + dx] = TILE_EMPTY);
    // Fortress walls around base
    t[by - 1][bx] = TILE_BRICK; t[by - 1][bx + 1] = TILE_BRICK;
    t[by][bx - 1] = TILE_BRICK; t[by + 1][bx - 1] = TILE_BRICK;
    t[by][bx + 2] = TILE_BRICK; t[by + 1][bx + 2] = TILE_BRICK;

    // Clear player spawn area
    const psx = Math.floor(COLS / 2) - 5;
    const psy = ROWS - 4;
    for (let dy = 0; dy < 3; dy++)
        for (let dx = 0; dx < 3; dx++)
            if (t[psy + dy]) t[psy + dy][psx + dx] = TILE_EMPTY;

    // Clear enemy spawn areas (top corners and center)
    [[1, 1], [Math.floor(COLS / 2) - 1, 1], [COLS - 4, 1]].forEach(([sx, sy]) => {
        for (let dy = 0; dy < 3; dy++)
            for (let dx = 0; dx < 3; dx++)
                if (t[sy + dy] && t[sy + dy][sx + dx] !== undefined && t[sy + dy][sx + dx] !== TILE_STEEL || sx + dx < COLS - 1 && sx + dx > 0)
                    if (t[sy + dy] && (sx + dx) > 0 && (sx + dx) < COLS - 1) t[sy + dy][sx + dx] = TILE_EMPTY;
    });

    game.tiles = t;
    game.base = { x: bx * TILE, y: by * TILE, w: TILE * 2, h: TILE * 2, alive: true };
}

// ---------- Tank ----------
class Tank {
    constructor(x, y, opts = {}) {
        this.x = x;
        this.y = y;
        this.w = TILE * 2 - 2;
        this.h = TILE * 2 - 2;
        this.dir = opts.dir || 0; // 0=up,1=right,2=down,3=left
        this.speed = opts.speed || 1.2;
        this.color = opts.color || '#ffd54a';
        this.accent = opts.accent || '#b8860b';
        this.isPlayer = !!opts.isPlayer;
        this.hp = opts.hp || 1;
        this.maxHp = this.hp;
        this.cooldown = 0;
        this.fireRate = opts.fireRate || 30;
        this.bulletSpeed = opts.bulletSpeed || 4;
        this.aiTimer = 0;
        this.aiDir = rand(0, 3);
        this.type = opts.type || 'basic';
        this.score = opts.score || 100;
        this.spawnAnim = 30;
        this.invuln = opts.invuln || 0;
        this.shield = 0;
        this.flash = 0;
    }

    rect() { return { x: this.x, y: this.y, w: this.w, h: this.h }; }

    move(dir) {
        this.dir = dir;
        let nx = this.x, ny = this.y;
        if (dir === 0) ny -= this.speed;
        else if (dir === 1) nx += this.speed;
        else if (dir === 2) ny += this.speed;
        else if (dir === 3) nx -= this.speed;

        // Snap to tile axis for smoother movement
        if (dir === 0 || dir === 2) nx = Math.round(nx / 2) * 2;
        else ny = Math.round(ny / 2) * 2;

        if (!canMoveTo(nx, ny, this.w, this.h)) return false;

        // Collide with other tanks
        const me = { x: nx, y: ny, w: this.w, h: this.h };
        if (this.isPlayer) {
            for (const e of game.enemies) if (e !== this && rectOverlap(me, e)) return false;
        } else {
            if (game.player && rectOverlap(me, game.player)) return false;
            for (const e of game.enemies) if (e !== this && rectOverlap(me, e)) return false;
        }

        this.x = nx;
        this.y = ny;
        return true;
    }

    shoot() {
        if (this.cooldown > 0 || this.spawnAnim > 0) return;
        const cx = this.x + this.w / 2;
        const cy = this.y + this.h / 2;
        let bx = cx, by = cy;
        let dx = 0, dy = 0;
        if (this.dir === 0) { dy = -1; by = this.y - 3; }
        else if (this.dir === 1) { dx = 1; bx = this.x + this.w + 3; }
        else if (this.dir === 2) { dy = 1; by = this.y + this.h + 3; }
        else if (this.dir === 3) { dx = -1; bx = this.x - 3; }
        game.bullets.push({
            x: bx - 3, y: by - 3, w: 6, h: 6,
            dx: dx * this.bulletSpeed, dy: dy * this.bulletSpeed,
            owner: this.isPlayer ? 'player' : 'enemy',
            power: this.bulletPower || 1,
        });
        this.cooldown = this.fireRate;
        if (this.isPlayer) sfx.shoot();
    }

    update() {
        if (this.spawnAnim > 0) { this.spawnAnim--; return; }
        if (this.cooldown > 0) this.cooldown--;
        if (this.invuln > 0) this.invuln--;
        if (this.shield > 0) this.shield--;
        if (this.flash > 0) this.flash--;

        if (this.isPlayer) this.updatePlayer();
        else this.updateAI();
    }

    updatePlayer() {
        let moved = false;
        if (keys['arrowup'] || keys['w']) { this.move(0); moved = true; }
        else if (keys['arrowdown'] || keys['s']) { this.move(2); moved = true; }
        else if (keys['arrowleft'] || keys['a']) { this.move(3); moved = true; }
        else if (keys['arrowright'] || keys['d']) { this.move(1); moved = true; }
        if (keys[' ']) this.shoot();
    }

    updateAI() {
        this.aiTimer--;
        if (this.aiTimer <= 0 || !this.move(this.aiDir)) {
            // Choose new direction; bias toward player or base
            const opts = [0, 1, 2, 3];
            if (Math.random() < 0.4 && game.player) {
                const dx = game.player.x - this.x;
                const dy = game.player.y - this.y;
                this.aiDir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
            } else if (Math.random() < 0.3 && game.base && game.base.alive) {
                const dx = game.base.x - this.x;
                const dy = game.base.y - this.y;
                this.aiDir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
            } else {
                this.aiDir = choose(opts);
            }
            this.aiTimer = rand(30, 90);
        } else {
            this.move(this.aiDir);
        }
        if (Math.random() < 0.025) this.shoot();
    }

    hit(power = 1) {
        if (this.invuln > 0 || this.shield > 0) return false;
        this.hp -= power;
        this.flash = 6;
        if (this.hp <= 0) {
            return true;
        }
        return false;
    }

    draw() {
        const x = this.x, y = this.y, w = this.w, h = this.h;
        ctx.save();

        if (this.spawnAnim > 0) {
            // Spawn flicker animation - star pattern
            ctx.translate(x + w / 2, y + h / 2);
            ctx.rotate(this.spawnAnim * 0.3);
            const s = (30 - this.spawnAnim) / 30 * (w / 2);
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 2;
            ctx.beginPath();
            for (let i = 0; i < 8; i++) {
                const a = (i / 8) * Math.PI * 2;
                ctx.moveTo(0, 0);
                ctx.lineTo(Math.cos(a) * s, Math.sin(a) * s);
            }
            ctx.stroke();
            ctx.restore();
            return;
        }

        if (this.flash > 0 && Math.floor(this.flash / 2) % 2 === 0) {
            ctx.restore();
            return;
        }

        const flicker = this.invuln > 0 && Math.floor(this.invuln / 4) % 2 === 0;
        if (flicker) { ctx.restore(); return; }

        // Tank body
        ctx.fillStyle = this.color;
        ctx.fillRect(x, y, w, h);

        // Treads
        ctx.fillStyle = this.accent;
        ctx.fillRect(x, y, 6, h);
        ctx.fillRect(x + w - 6, y, 6, h);
        // tread lines
        ctx.fillStyle = '#000';
        for (let i = 0; i < h; i += 6) {
            ctx.fillRect(x + 1, y + i, 4, 2);
            ctx.fillRect(x + w - 5, y + i, 4, 2);
        }

        // Body detail
        ctx.fillStyle = this.accent;
        ctx.fillRect(x + 8, y + 6, w - 16, h - 12);

        // Turret center
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(x + w / 2, y + h / 2, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = this.accent;
        ctx.beginPath();
        ctx.arc(x + w / 2, y + h / 2, 5, 0, Math.PI * 2);
        ctx.fill();

        // Cannon
        ctx.fillStyle = this.color;
        const cx = x + w / 2, cy = y + h / 2;
        if (this.dir === 0) ctx.fillRect(cx - 3, y - 6, 6, h / 2 + 6);
        else if (this.dir === 1) ctx.fillRect(cx, cy - 3, w / 2 + 6, 6);
        else if (this.dir === 2) ctx.fillRect(cx - 3, cy, 6, h / 2 + 6);
        else if (this.dir === 3) ctx.fillRect(x - 6, cy - 3, w / 2 + 6, 6);

        // Shield
        if (this.shield > 0) {
            ctx.strokeStyle = `rgba(100, 200, 255, ${0.5 + 0.5 * Math.sin(Date.now() / 80)})`;
            ctx.lineWidth = 2;
            ctx.strokeRect(x - 3, y - 3, w + 6, h + 6);
            ctx.lineWidth = 1;
            ctx.strokeRect(x - 5, y - 5, w + 10, h + 10);
        }

        ctx.restore();
    }
}

// ---------- Bullets ----------
function updateBullets() {
    for (let i = game.bullets.length - 1; i >= 0; i--) {
        const b = game.bullets[i];
        b.x += b.dx;
        b.y += b.dy;

        // Out of bounds
        if (b.x < 0 || b.x > W || b.y < 0 || b.y > H) {
            game.bullets.splice(i, 1);
            continue;
        }

        // Hit walls
        const cx = Math.floor((b.x + b.w / 2) / TILE);
        const cy = Math.floor((b.y + b.h / 2) / TILE);
        const t = game.tiles[cy] ? game.tiles[cy][cx] : TILE_STEEL;
        if (t === TILE_BRICK) {
            // Destroy brick (1x1 or extended based on bullet power)
            setTile(cx, cy, TILE_EMPTY);
            // Also clear neighbor in direction of travel
            if (Math.abs(b.dx) > Math.abs(b.dy)) {
                setTile(cx, cy - 1, game.tiles[cy - 1] && game.tiles[cy - 1][cx] === TILE_BRICK ? TILE_EMPTY : game.tiles[cy - 1][cx]);
                setTile(cx, cy + 1, game.tiles[cy + 1] && game.tiles[cy + 1][cx] === TILE_BRICK ? TILE_EMPTY : game.tiles[cy + 1][cx]);
            } else {
                setTile(cx - 1, cy, game.tiles[cy] && game.tiles[cy][cx - 1] === TILE_BRICK ? TILE_EMPTY : game.tiles[cy][cx - 1]);
                setTile(cx + 1, cy, game.tiles[cy] && game.tiles[cy][cx + 1] === TILE_BRICK ? TILE_EMPTY : game.tiles[cy][cx + 1]);
            }
            game.bullets.splice(i, 1);
            sfx.hit();
            spawnExplosion(b.x, b.y, 8);
            continue;
        } else if (t === TILE_STEEL) {
            game.bullets.splice(i, 1);
            sfx.hit();
            spawnExplosion(b.x, b.y, 6);
            continue;
        }

        // Hit base
        if (game.base && game.base.alive && rectOverlap(b, game.base)) {
            game.base.alive = false;
            game.bullets.splice(i, 1);
            spawnExplosion(game.base.x + game.base.w / 2, game.base.y + game.base.h / 2, 40);
            sfx.boom();
            endGame(false);
            continue;
        }

        // Hit tanks
        let hit = false;
        if (b.owner === 'player') {
            for (let j = game.enemies.length - 1; j >= 0; j--) {
                const e = game.enemies[j];
                if (e.spawnAnim > 0) continue;
                if (rectOverlap(b, e)) {
                    const killed = e.hit(b.power);
                    if (killed) {
                        spawnExplosion(e.x + e.w / 2, e.y + e.h / 2, 20);
                        sfx.boom();
                        game.score += e.score;
                        // Chance to drop powerup
                        if (Math.random() < 0.15) spawnPowerup(e.x + e.w / 2, e.y + e.h / 2);
                        game.enemies.splice(j, 1);
                    } else {
                        sfx.hit();
                    }
                    hit = true;
                    break;
                }
            }
        } else {
            // Enemy bullet
            if (game.player && !game.player.spawnAnim && rectOverlap(b, game.player)) {
                const killed = game.player.hit(b.power);
                if (killed) {
                    spawnExplosion(game.player.x + game.player.w / 2, game.player.y + game.player.h / 2, 24);
                    sfx.boom();
                    playerDied();
                } else {
                    sfx.hit();
                }
                hit = true;
            }
            // Friendly fire between enemy bullets and enemies? skip
        }

        // Bullet vs bullet
        for (let k = game.bullets.length - 1; k >= 0; k--) {
            if (k === i) continue;
            const other = game.bullets[k];
            if (other.owner !== b.owner && rectOverlap(b, other)) {
                spawnExplosion((b.x + other.x) / 2, (b.y + other.y) / 2, 8);
                game.bullets.splice(Math.max(i, k), 1);
                game.bullets.splice(Math.min(i, k), 1);
                hit = true;
                break;
            }
        }

        if (hit) {
            if (game.bullets[i] === b) game.bullets.splice(i, 1);
        }
    }
}

function drawBullet(b) {
    ctx.fillStyle = b.owner === 'player' ? '#fff' : '#ff6b6b';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = b.owner === 'player' ? '#ffd54a' : '#ff3333';
    ctx.fillRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
}

// ---------- Explosions ----------
function spawnExplosion(x, y, size) {
    game.explosions.push({ x, y, size, age: 0, max: 24 });
}

function updateExplosions() {
    for (let i = game.explosions.length - 1; i >= 0; i--) {
        game.explosions[i].age++;
        if (game.explosions[i].age >= game.explosions[i].max) game.explosions.splice(i, 1);
    }
}

function drawExplosion(e) {
    const p = e.age / e.max;
    const r = e.size * (0.4 + p * 0.8);
    ctx.save();
    ctx.globalAlpha = 1 - p;
    const grad = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, r);
    grad.addColorStop(0, '#fff');
    grad.addColorStop(0.3, '#ffd54a');
    grad.addColorStop(0.6, '#ff6b35');
    grad.addColorStop(1, 'rgba(255, 50, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(e.x, e.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

// ---------- Powerups ----------
const POWERUPS = ['star', 'life', 'shield', 'bomb'];

function spawnPowerup(x, y) {
    game.powerups.push({ x: x - 12, y: y - 12, w: 24, h: 24, type: choose(POWERUPS), age: 0 });
}

function updatePowerups() {
    for (let i = game.powerups.length - 1; i >= 0; i--) {
        const p = game.powerups[i];
        p.age++;
        if (p.age > 600) { game.powerups.splice(i, 1); continue; }
        if (game.player && rectOverlap(p, game.player)) {
            applyPowerup(p.type);
            sfx.pickup();
            game.powerups.splice(i, 1);
        }
    }
}

function applyPowerup(type) {
    if (type === 'star') {
        // Upgrade fire rate / bullet speed
        if (game.player) {
            game.player.fireRate = Math.max(10, game.player.fireRate - 5);
            game.player.bulletSpeed = Math.min(8, game.player.bulletSpeed + 1);
            game.score += 200;
        }
    } else if (type === 'life') {
        game.lives++;
        game.score += 300;
    } else if (type === 'shield') {
        if (game.player) game.player.shield = 600;
        game.score += 200;
    } else if (type === 'bomb') {
        // Wipe all enemies on screen
        for (const e of game.enemies) {
            spawnExplosion(e.x + e.w / 2, e.y + e.h / 2, 20);
            game.score += e.score;
        }
        game.enemies = [];
        sfx.boom();
        game.flashTimer = 20;
    }
}

function drawPowerup(p) {
    const blink = Math.floor(Date.now() / 200) % 2 === 0;
    if (p.age > 500 && Math.floor(p.age / 5) % 2 === 0) return;
    ctx.save();
    ctx.fillStyle = blink ? '#ffd54a' : '#fff';
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.fillStyle = '#000';
    ctx.fillRect(p.x + 2, p.y + 2, p.w - 4, p.h - 4);
    ctx.fillStyle = '#ffd54a';
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const icon = { star: '★', life: '♥', shield: '◆', bomb: '✱' }[p.type];
    ctx.fillText(icon, p.x + p.w / 2, p.y + p.h / 2 + 1);
    ctx.restore();
}

// ---------- Enemies & Spawning ----------
const ENEMY_TYPES = {
    basic: { color: '#8fa3b0', accent: '#5a6b78', speed: 0.8, hp: 1, fireRate: 60, bulletSpeed: 3, score: 100 },
    fast:  { color: '#7fdb7f', accent: '#3a8a3a', speed: 1.6, hp: 1, fireRate: 50, bulletSpeed: 4, score: 200 },
    power: { color: '#d68fff', accent: '#7a3aa0', speed: 1.0, hp: 1, fireRate: 35, bulletSpeed: 5, score: 300 },
    armor: { color: '#ff8f6b', accent: '#a04a30', speed: 0.6, hp: 3, fireRate: 60, bulletSpeed: 3, score: 500 },
};

function planLevel(level) {
    // Total enemies & mix
    const total = 12 + level * 4;
    const pool = [];
    for (let i = 0; i < total; i++) {
        const r = Math.random();
        let type = 'basic';
        if (level >= 2 && r < 0.2) type = 'fast';
        else if (level >= 3 && r < 0.35) type = 'power';
        else if (level >= 4 && r < 0.5) type = 'armor';
        else if (level >= 5 && r < 0.6) type = choose(['fast', 'power', 'armor']);
        pool.push(type);
    }
    game.spawnQueue = pool;
    game.spawnTimer = 60;
    hud.enemies.textContent = pool.length;
}

function spawnEnemy() {
    if (game.spawnQueue.length === 0) return;
    if (game.enemies.length >= 4) return;
    const spots = [[1, 1], [Math.floor(COLS / 2) - 1, 1], [COLS - 4, 1]];
    // Pick a spot that's clear
    for (const [sx, sy] of spots.sort(() => Math.random() - 0.5)) {
        const x = sx * TILE, y = sy * TILE;
        let clear = true;
        const rect = { x, y, w: TILE * 2 - 2, h: TILE * 2 - 2 };
        if (game.player && rectOverlap(rect, game.player)) clear = false;
        for (const e of game.enemies) if (rectOverlap(rect, e)) { clear = false; break; }
        if (clear) {
            const type = game.spawnQueue.shift();
            const def = ENEMY_TYPES[type];
            const e = new Tank(x, y, { ...def, dir: 2, type });
            game.enemies.push(e);
            return;
        }
    }
}

// ---------- Drawing world ----------
function drawTiles() {
    // First pass: ground textures (water, ice)
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            const t = game.tiles[r][c];
            const x = c * TILE, y = r * TILE;
            if (t === TILE_WATER) {
                const time = Date.now() / 600;
                ctx.fillStyle = '#1e5fa3';
                ctx.fillRect(x, y, TILE, TILE);
                ctx.fillStyle = `rgba(255,255,255,${0.15 + 0.15 * Math.sin(time + c + r)})`;
                ctx.fillRect(x + 2, y + 4, TILE - 4, 2);
                ctx.fillRect(x + 4, y + 12, TILE - 8, 2);
            } else if (t === TILE_ICE) {
                ctx.fillStyle = '#c8e8f0';
                ctx.fillRect(x, y, TILE, TILE);
            }
        }
    }
    // Second pass: solid blocks
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            const t = game.tiles[r][c];
            const x = c * TILE, y = r * TILE;
            if (t === TILE_BRICK) {
                ctx.fillStyle = '#a0522d';
                ctx.fillRect(x, y, TILE, TILE);
                ctx.fillStyle = '#6b3a1f';
                // Brick pattern
                ctx.fillRect(x, y + 4, TILE, 1);
                ctx.fillRect(x, y + 14, TILE, 1);
                ctx.fillRect(x + 5, y, 1, 4);
                ctx.fillRect(x + 15, y, 1, 4);
                ctx.fillRect(x + 10, y + 5, 1, 9);
                ctx.fillRect(x, y + 5, 1, 9);
                ctx.fillRect(x + 5, y + 15, 1, 5);
                ctx.fillRect(x + 15, y + 15, 1, 5);
            } else if (t === TILE_STEEL) {
                ctx.fillStyle = '#888';
                ctx.fillRect(x, y, TILE, TILE);
                ctx.fillStyle = '#aaa';
                ctx.fillRect(x + 1, y + 1, TILE / 2 - 1, TILE / 2 - 1);
                ctx.fillRect(x + TILE / 2, y + TILE / 2, TILE / 2 - 1, TILE / 2 - 1);
                ctx.fillStyle = '#555';
                ctx.fillRect(x + TILE / 2, y + 1, TILE / 2 - 1, TILE / 2 - 1);
                ctx.fillRect(x + 1, y + TILE / 2, TILE / 2 - 1, TILE / 2 - 1);
            }
        }
    }
}

function drawBushes() {
    // Drawn ON TOP of tanks to provide cover
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            if (game.tiles[r][c] !== TILE_BUSH) continue;
            const x = c * TILE, y = r * TILE;
            ctx.fillStyle = '#2a7a3a';
            ctx.fillRect(x, y, TILE, TILE);
            ctx.fillStyle = '#3da050';
            for (let i = 0; i < 4; i++) {
                const px = x + rand(2, TILE - 5);
                const py = y + rand(2, TILE - 5);
                ctx.fillRect(px, py, 3, 3);
            }
            ctx.fillStyle = '#1a5a25';
            ctx.fillRect(x + 4, y + 12, 3, 3);
            ctx.fillRect(x + 12, y + 6, 3, 3);
        }
    }
}

function drawBase() {
    if (!game.base) return;
    const { x, y, w, h, alive } = game.base;
    if (alive) {
        ctx.fillStyle = '#3a3a3a';
        ctx.fillRect(x, y, w, h);
        // Eagle silhouette
        ctx.fillStyle = '#ffd54a';
        ctx.fillRect(x + w / 2 - 2, y + 4, 4, 6);
        ctx.fillRect(x + w / 2 - 6, y + 8, 12, 6);
        ctx.fillRect(x + w / 2 - 10, y + 10, 20, 4);
        ctx.fillRect(x + w / 2 - 8, y + 14, 16, 4);
        ctx.fillRect(x + w / 2 - 4, y + 18, 8, 6);
        ctx.fillStyle = '#000';
        ctx.fillRect(x + w / 2 + 1, y + 6, 1, 1);
        ctx.fillRect(x + w / 2 - 2, y + 6, 1, 1);
    } else {
        ctx.fillStyle = '#1a1a1a';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = '#444';
        ctx.fillRect(x + 4, y + 10, 4, 4);
        ctx.fillRect(x + 20, y + 14, 4, 4);
        ctx.fillRect(x + 12, y + 22, 4, 4);
    }
}

// ---------- Game flow ----------
function startGame() {
    if (!audioCtx) {
        try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch {}
    }
    game.state = 'playing';
    game.level = 1;
    game.score = 0;
    game.lives = 3;
    startLevel();
    menu.classList.add('hidden');
    gameOverEl.classList.add('hidden');
}

function startLevel() {
    buildLevel(game.level);
    game.bullets = [];
    game.explosions = [];
    game.powerups = [];
    game.enemies = [];
    planLevel(game.level);
    spawnPlayer();
    updateHud();
}

function spawnPlayer() {
    const px = (Math.floor(COLS / 2) - 5) * TILE;
    const py = (ROWS - 4) * TILE;
    game.player = new Tank(px, py, {
        isPlayer: true,
        color: '#ffd54a',
        accent: '#b8860b',
        speed: 2,
        fireRate: 22,
        bulletSpeed: 5,
        dir: 0,
        invuln: 120,
    });
}

function playerDied() {
    game.lives--;
    game.player = null;
    if (game.lives < 0) {
        endGame(false);
    } else {
        setTimeout(() => {
            if (game.state === 'playing') spawnPlayer();
        }, 800);
    }
}

function endGame(victory) {
    game.state = 'over';
    endTitle.textContent = victory ? '胜利!' : '游戏结束';
    finalScore.textContent = game.score;
    finalLevel.textContent = game.level;
    gameOverEl.classList.remove('hidden');
}

function nextLevel() {
    game.level++;
    sfx.levelup();
    startLevel();
}

function togglePause() {
    if (game.state === 'playing') { game.state = 'paused'; pauseEl.classList.remove('hidden'); }
    else if (game.state === 'paused') { game.state = 'playing'; pauseEl.classList.add('hidden'); }
}

function updateHud() {
    hud.level.textContent = game.level;
    hud.score.textContent = game.score;
    hud.lives.textContent = Math.max(0, game.lives);
    hud.enemies.textContent = game.spawnQueue.length + game.enemies.length;
}

// ---------- Main loop ----------
function update() {
    if (game.state !== 'playing') return;

    if (game.player) game.player.update();
    for (const e of game.enemies) e.update();

    updateBullets();
    updateExplosions();
    updatePowerups();

    // Spawn enemies
    game.spawnTimer--;
    if (game.spawnTimer <= 0) {
        spawnEnemy();
        game.spawnTimer = 120;
    }

    if (game.flashTimer > 0) game.flashTimer--;

    // Check level complete
    if (game.spawnQueue.length === 0 && game.enemies.length === 0) {
        nextLevel();
    }

    updateHud();
}

function draw() {
    ctx.fillStyle = '#0d1117';
    ctx.fillRect(0, 0, W, H);

    drawTiles();
    drawBase();

    if (game.player) game.player.draw();
    for (const e of game.enemies) e.draw();

    for (const b of game.bullets) drawBullet(b);
    for (const p of game.powerups) drawPowerup(p);
    for (const e of game.explosions) drawExplosion(e);

    drawBushes();

    if (game.flashTimer > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${game.flashTimer / 20 * 0.6})`;
        ctx.fillRect(0, 0, W, H);
    }
}

function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
}

// ---------- Menu buttons ----------
document.getElementById('start-btn').addEventListener('click', startGame);
document.getElementById('restart-btn').addEventListener('click', startGame);

loop();
})();
