(function () {
    const COLS = 40;
    const ROWS = 24;
    const TILE_PX = 32;
    const ROOM_MIN = 3;
    const ROOM_MAX = 8;
    const ROOM_COUNT_MIN = 5;
    const ROOM_COUNT_MAX = 10;
    const HOR_PASSAGES_MIN = 3;
    const HOR_PASSAGES_MAX = 5;
    const VER_PASSAGES_MIN = 3;
    const VER_PASSAGES_MAX = 5;
    const SWORDS_COUNT = 2;
    const POTIONS_COUNT = 10;
    const ENEMIES_COUNT = 10;

    const T_WALL = 'W';
    const T_FLOOR = '.';

    const fieldEl = document.querySelector('.field');

    fieldEl.style.width = (COLS * TILE_PX) + 'px';
    fieldEl.style.height = (ROWS * TILE_PX) + 'px';

    class Game {
        constructor() {
            this.cols = COLS;
            this.rows = ROWS;
            this.tileSize = TILE_PX;
            this.map = []; // map[y][x]
            this.rooms = [];
            this.player = null;
            this.enemies = [];
            this.items = []; // {x,y,type}
            this.msg = '';
            this.turn = 0;
        }

        init() {
            this._makeEmptyMap();
            this._placeRooms();
            this._placePassages();
            this._ensureConnectivity();
            this._placeItems();
            this._placePlayer();
            this._placeEnemies();
            this._bindKeys();
            this.render();
            this._log('Игра запущена. WASD — движение, Space — атака.');
        }

        _makeEmptyMap() {
            this.map = [];
            for (let y = 0; y < this.rows; y++) {
                const row = [];
                for (let x = 0; x < this.cols; x++) row.push(T_WALL);
                this.map.push(row);
            }
        }

        _carveRect(x, y, w, h) {
            for (let j = y; j < y + h; j++) {
                for (let i = x; i < x + w; i++) {
                    if (this._inBounds(i, j)) this.map[j][i] = T_FLOOR;
                }
            }
        }

        _inBounds(x, y) { return x >= 0 && y >= 0 && x < this.cols && y < this.rows; }

        _placeRooms() {
            const count = randInt(ROOM_COUNT_MIN, ROOM_COUNT_MAX);
            for (let i = 0; i < count; i++) {
                const w = randInt(ROOM_MIN, ROOM_MAX);
                const h = randInt(ROOM_MIN, ROOM_MAX);
                const x = randInt(1, this.cols - w - 1);
                const y = randInt(1, this.rows - h - 1);
                this._carveRect(x, y, w, h);
                this.rooms.push({ x, y, w, h });
            }
        }

        _placePassages() {
            const hCount = randInt(HOR_PASSAGES_MIN, HOR_PASSAGES_MAX);
            for (let i = 0; i < hCount; i++) {
                const y = randInt(1, this.rows - 2);
                for (let x = 0; x < this.cols; x++) this.map[y][x] = T_FLOOR;
            }
            const vCount = randInt(VER_PASSAGES_MIN, VER_PASSAGES_MAX);
            for (let i = 0; i < vCount; i++) {
                const x = randInt(1, this.cols - 2);
                for (let y = 0; y < this.rows; y++) this.map[y][x] = T_FLOOR;
            }
        }

        _floodFill(startX, startY, visited) {
            const stack = [[startX, startY]];
            const comp = [];
            while (stack.length) {
                const [x, y] = stack.pop();
                const key = x + ',' + y;
                if (visited.has(key)) continue;
                visited.add(key);
                if (!this._inBounds(x, y)) continue;
                if (this.map[y][x] === T_WALL) continue;
                comp.push([x, y]);
                [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(d => {
                    stack.push([x + d[0], y + d[1]]);
                });
            }
            return comp;
        }

        _ensureConnectivity() {
            const visited = new Set();
            const comps = [];
            for (let y = 0; y < this.rows; y++) {
                for (let x = 0; x < this.cols; x++) {
                    if (this.map[y][x] === T_FLOOR) {
                        const key = x + ',' + y;
                        if (!visited.has(key)) {
                            const comp = this._floodFill(x, y, visited);
                            if (comp.length) comps.push(comp);
                        }
                    }
                }
            }
            if (comps.length <= 1) return;
            for (let i = 1; i < comps.length; i++) {
                const a = comps[0][0];
                const b = comps[i][0];
                this._carveCorridor(a[0], a[1], b[0], b[1]);
            }
        }

        _carveCorridor(x1, y1, x2, y2) {
            let x = x1, y = y1;
            while (x !== x2) { this.map[y][x] = T_FLOOR; x += (x2 > x ? 1 : -1); }
            while (y !== y2) { this.map[y][x] = T_FLOOR; y += (y2 > y ? 1 : -1); }
        }

        _placeItems() {
            for (let i = 0; i < SWORDS_COUNT; i++) this._placeItemRandom('SW');
            for (let i = 0; i < POTIONS_COUNT; i++) this._placeItemRandom('HP');
        }

        _placeItemRandom(type) {
            const [x, y] = this._randomEmptyCell();
            this.items.push({ x, y, type });
        }

        _randomEmptyCell() {
            for (let attempt = 0; attempt < 1000; attempt++) {
                const x = randInt(0, this.cols - 1);
                const y = randInt(0, this.rows - 1);
                if (this.map[y][x] !== T_FLOOR) continue;
                if (this._entityAt(x, y)) continue;
                return [x, y];
            }
            for (let y = 0; y < this.rows; y++) for (let x = 0; x < this.cols; x++) {
                if (this.map[y][x] === T_FLOOR && !this._entityAt(x, y)) return [x, y];
            }
            return [1, 1];
        }

        _entityAt(x, y) {
            if (this.player && this.player.x === x && this.player.y === y) return true;
            if (this.enemies.find(e => e.x === x && e.y === y)) return true;
            if (this.items.find(it => it.x === x && it.y === y)) return true;
            return false;
        }

        _placePlayer() {
            const [x, y] = this._randomEmptyCell();
            this.player = { x, y, hp: 100, maxHp: 100, atk: 10 };
        }

        _placeEnemies() {
            for (let i = 0; i < ENEMIES_COUNT; i++) {
                const [x, y] = this._randomEmptyCell();
                const hp = randInt(20, 40);
                this.enemies.push({ x, y, hp, maxHp: hp, atk: 5 });
            }
        }

        _bindKeys() {
            window.addEventListener('keydown', e => {
                const k = e.key.toLowerCase();
                if (k === 'w' || e.key === 'ArrowUp') this.playerAction(0, -1);
                else if (k === 's' || e.key === 'ArrowDown') this.playerAction(0, 1);
                else if (k === 'a' || e.key === 'ArrowLeft') this.playerAction(-1, 0);
                else if (k === 'd' || e.key === 'ArrowRight') this.playerAction(1, 0);
                else if (e.code === 'Space') this.playerAttack();
            });
        }


        playerAction(dx, dy) {
            if (!this.player) return;
            const nx = this.player.x + dx;
            const ny = this.player.y + dy;
            if (!this._inBounds(nx, ny)) return;
            if (this.map[ny][nx] === T_WALL) return;
            const enemy = this._enemyAt(nx, ny);
            if (enemy) {
                this._log('Место занято врагом. Используй пробел для атаки по соседним.');
                return;
            }
            this.player.x = nx; this.player.y = ny;
            const itIdx = this.items.findIndex(it => it.x === nx && it.y === ny);
            if (itIdx !== -1) {
                const it = this.items.splice(itIdx, 1)[0];
                if (it.type === 'HP') {
                    const heal = 30;
                    this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
                    this._log('Подобран флакон: +' + heal + ' HP');
                } else if (it.type === 'SW') {
                    this.player.atk += 6;
                    this._log('Подобрен меч: +6 атаки');
                }
            }
            this._postPlayerTurn();
        }

        playerAttack() {
            const adj = this._adjacentCoords(this.player.x, this.player.y);
            let hitAny = false;
            adj.forEach(([x, y]) => {
                const e = this._enemyAt(x, y);
                if (e) {
                    e.hp -= this.player.atk;
                    hitAny = true;
                    this._log('Удар по врагу -' + this.player.atk);
                    if (e.hp <= 0) {
                        this._log('Враг повержен!');
                    }
                }
            });
            this.enemies = this.enemies.filter(e => e.hp > 0);

            if (!hitAny) this._log('Никого рядом для удара');
            this._postPlayerTurn();
        }

        _postPlayerTurn() {
            this.turn++;
            this._enemiesTurn();
            this.render();
            this._checkPlayerDead();
        }

        _enemiesTurn() {
            for (const e of this.enemies) {
                if (this._isAdjacent(e.x, e.y, this.player.x, this.player.y)) {
                    this.player.hp -= e.atk;
                    this._log('Враг атакует вас -' + e.atk);
                    if (this.player.hp <= 0) break;
                } else {
                    if (Math.random() < 0.6) {
                        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [0, 0]];
                        const [dx, dy] = dirs[randInt(0, dirs.length - 1)];
                        const nx = e.x + dx, ny = e.y + dy;
                        if (!this._inBounds(nx, ny)) continue;
                        if (this.map[ny][nx] === T_WALL) continue;
                        if (this.player.x === nx && this.player.y === ny) continue;
                        if (this.enemies.find(o => o !== e && o.x === nx && o.y === ny)) continue;
                        e.x = nx; e.y = ny;
                    }
                }
            }
            this.enemies = this.enemies.filter(e => e.hp > 0);
        }

        _adjacentCoords(x, y) {
            return [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].filter(([a, b]) => this._inBounds(a, b));
        }

        _isAdjacent(x1, y1, x2, y2) {
            return Math.abs(x1 - x2) + Math.abs(y1 - y2) === 1;
        }

        _enemyAt(x, y) {
            return this.enemies.find(e => e.x === x && e.y === y);
        }

        _checkPlayerDead() {
            if (this.player.hp <= 0) {
                this._log('Вы погибли. Перезагрузите страницу для новой игры.');
                window.removeEventListener('keydown', () => { });
            }
        }

        _log(text) {
            console.log(text);
            this.msg = text;
        }

        render() {
            fieldEl.innerHTML = '';
            for (let y = 0; y < this.rows; y++) {
                for (let x = 0; x < this.cols; x++) {
                    if (this.map[y][x] === T_WALL) {
                        this._createTile(x, y, 'tileW');
                    } else {
                        this._createTile(x, y, 'tile-');
                    }
                }
            }

            for (const it of this.items) {
                const cls = it.type === 'HP' ? 'tileHP' : 'tileSW';
                this._createTile(it.x, it.y, cls);
            }

            for (const e of this.enemies) {
                const el = this._createTile(e.x, e.y, 'tileE');
                const pct = Math.max(0, Math.floor((e.hp / e.maxHp) * 100));
                const h = document.createElement('div');
                h.className = 'health';
                h.style.width = pct + '%';
                el.appendChild(h);
            }

            if (this.player) {
                const pel = this._createTile(this.player.x, this.player.y, 'tileP');
                const pct = Math.max(0, Math.floor((this.player.hp / this.player.maxHp) * 100));
                const h = document.createElement('div');
                h.className = 'health';
                h.style.width = pct + '%';
                pel.appendChild(h);
            }

            this._renderHUD();
        }

        _renderHUD() {
            let hud = document.querySelector('.game-hud');
            if (!hud) {
                hud = document.createElement('div');
                hud.className = 'game-hud';
                hud.style.position = 'absolute';
                hud.style.left = '300px';
                hud.style.top = '40px';
                hud.style.color = '#fff';
                hud.style.fontFamily = 'Tahoma,Arial, sans-serif';
                hud.style.fontSize = '14px';
                document.body.appendChild(hud);
            }
            hud.innerHTML = `HP: ${this.player.hp}/${this.player.maxHp} &nbsp; ATK: ${this.player.atk} &nbsp; Enemies: ${this.enemies.length} &nbsp; ${this.msg}`;
        }

        _createTile(x, y, cls) {
            const el = document.createElement('div');
            el.className = 'tile ' + cls;
            el.style.left = (x * this.tileSize) + 'px';
            el.style.top = (y * this.tileSize) + 'px';
            el.style.width = this.tileSize + 'px';
            el.style.height = this.tileSize + 'px';
            fieldEl.appendChild(el);
            return el;
        }
    }

    function randInt(a, b) { return Math.floor(Math.random() * (b - a + 1)) + a; }

    window.Game = Game;
})();
