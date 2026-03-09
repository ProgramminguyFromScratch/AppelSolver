const solver = new BruteForceSolver();

const COMBO_GRID_ORDER = [0,1,2,3, 4,5,6,7, 8,9,10,11, 12,13,14,15];

function maskLabel(m) {
    let s = '';
    if (m & 8) s += 'W';
    if (m & 2) s += 'A';
    if (m & 4) s += 'S';
    if (m & 1) s += 'D';
    return s || '-';
}

const comboEnabled = new Array(16).fill(true);
const comboMaxFramesData = new Array(16).fill(null);

function buildComboGrid() {
    const grid = document.getElementById('comboGrid');
    grid.innerHTML = '';
    for (const mask of COMBO_GRID_ORDER) {
        const cell = document.createElement('div');
        cell.className = 'combo-toggle' + (comboEnabled[mask] ? '' : ' disabled');
        cell.dataset.mask = mask;

        // Key label — clicking this toggles the combo on/off
        const labelEl = document.createElement('div');
        labelEl.className = 'combo-toggle-label';
        labelEl.textContent = maskLabel(mask);
        labelEl.title = `Mask ${mask} — click to toggle`;
        labelEl.addEventListener('click', () => {
            comboEnabled[mask] = !comboEnabled[mask];
            cell.classList.toggle('disabled', !comboEnabled[mask]);
        });

        const maxEl = document.createElement('input');
        maxEl.type = 'number';
        maxEl.className = 'combo-max-input';
        maxEl.min = '1';
        maxEl.placeholder = '∞';
        maxEl.title = `Max total frames for ${maskLabel(mask)}`;
        maxEl.value = comboMaxFramesData[mask] !== null ? comboMaxFramesData[mask] : '';
        maxEl.addEventListener('click', e => e.stopPropagation());
        maxEl.addEventListener('change', () => {
            const v = parseInt(maxEl.value, 10);
            comboMaxFramesData[mask] = (maxEl.value.trim() !== '' && !isNaN(v) && v >= 1) ? v : null;
        });
        maxEl.addEventListener('input', () => {
            const v = parseInt(maxEl.value, 10);
            comboMaxFramesData[mask] = (maxEl.value.trim() !== '' && !isNaN(v) && v >= 1) ? v : null;
        });

        cell.appendChild(labelEl);
        cell.appendChild(maxEl);
        grid.appendChild(cell);
    }
}

function setAllCombos(enabled) {
    comboEnabled.fill(enabled);
    document.querySelectorAll('.combo-toggle').forEach(cell => {
        cell.classList.toggle('disabled', !enabled);
    });
}

buildComboGrid();

const THUMB_W = 170;
const THUMB_H = 128;
const THUMB_ZOOM = 0.5;

let frameRenderer = null;
let frameRendererCanvas = null;
let frameRendererReady = false;
let currentLevelDataForRenderer = null;
let pendingFrameStrip = null;

function initFrameRenderer(levelCode) {
    frameRendererCanvas = document.createElement('canvas');
    frameRendererCanvas.width = THUMB_W / THUMB_ZOOM;
    frameRendererCanvas.height = THUMB_H / THUMB_ZOOM;

    frameRenderer = new LevelRenderer(frameRendererCanvas);
    currentLevelDataForRenderer = LevelRenderer.getDataFromCode(levelCode);

    document.getElementById('assetsStatus').textContent = 'Loading assets...';
    document.getElementById('assetsStatus').className = 'loading';

    frameRenderer.loadAssets(() => {}).then(() => {
        frameRendererReady = true;
        document.getElementById('assetsStatus').textContent = 'Renderer ready';
        document.getElementById('assetsStatus').className = 'ready';
        if (pendingFrameStrip) {
            renderFrameStrip(pendingFrameStrip.inputs, pendingFrameStrip.states);
            pendingFrameStrip = null;
        }
    });
}


function renderFrameThumb(playerState) {
    if (!frameRendererReady || !currentLevelDataForRenderer) return null;

    const camera = {
        x: Math.max(0, playerState.PLAYER_X - frameRendererCanvas.width / 2),
        y: Math.min(0, (frameRendererCanvas.height - playerState.PLAYER_Y) - frameRendererCanvas.height / 2)
    };

    frameRenderer.render(currentLevelDataForRenderer, camera);

    const playerPos = {
        x: playerState.PLAYER_X,
        y: playerState.PLAYER_Y,
        angle: playerState.direction || 0,
        crouched: playerState.player_state === 2,
        onWall: playerState.player_wall != null,
        dir: playerState.PLAYER_DIR
    };
    frameRenderer.renderPlayer(playerPos, camera);

    const thumb = document.createElement('canvas');
    thumb.width = THUMB_W;
    thumb.height = THUMB_H;
    const tctx = thumb.getContext('2d');
    tctx.drawImage(frameRendererCanvas, 0, 0, THUMB_W, THUMB_H);
    return thumb;
}

function renderFrameStrip(inputs, states) {
    if (!frameRendererReady) {
        pendingFrameStrip = { inputs, states };
        return;
    }

    const strip = document.getElementById('frameStrip');
    strip.innerHTML = '';

    states.forEach((state, i) => {
        const inputLabel = i === 0 ? '-' : inputsToString([inputs[i - 1]]);
        const isDeath = state.death;

        const thumb = renderFrameThumb(state);
        if (!thumb) return;

        const wrapper = document.createElement('div');
        wrapper.className = 'frame-thumb' + (isDeath ? ' death-frame' : '');
        wrapper.title = `Frame ${i} | Input: ${inputLabel} | X: ${state.x.toFixed(1)} Y: ${state.y.toFixed(1)}`;

        const numEl = document.createElement('div');
        numEl.className = 'frame-num';
        numEl.textContent = `F${i}`;

        const inputEl = document.createElement('div');
        inputEl.className = 'frame-input';
        inputEl.textContent = isDeath ? 'DEAD' : inputLabel;

        wrapper.appendChild(thumb);
        wrapper.appendChild(inputEl);
        wrapper.appendChild(numEl);

        wrapper.addEventListener('click', () => {
            document.querySelectorAll('.frame-thumb').forEach(el => el.classList.remove('selected'));
            wrapper.classList.add('selected');
            showFrameInfo(i, inputLabel, state);
        });

        strip.appendChild(wrapper);
    });

    const thumbs = strip.querySelectorAll('.frame-thumb');
    if (thumbs.length) {
        thumbs[thumbs.length - 1].classList.add('selected');
        const last = states[states.length - 1];
        const lastInput = inputs.length ? inputsToString([inputs[inputs.length - 1]]) : '-';
        showFrameInfo(states.length - 1, lastInput, last);
    }
}


let frameInfoOpen = false;

document.getElementById('frameInfoSummary').addEventListener('click', () => {
    frameInfoOpen = !frameInfoOpen;
    const exp = document.getElementById('frameInfoExpanded');
    const tog = document.getElementById('frameInfoToggle');
    exp.classList.toggle('open', frameInfoOpen);
    tog.textContent = frameInfoOpen ? '[ collapse ]' : '[ expand state ]';
});

function fmt(v) {
    if (v === null) return 'null';
    if (v === true) return 'true';
    if (v === false) return 'false';
    if (typeof v === 'number') return Number.isInteger(v) ? String(v) : v.toFixed(4);
    return String(v);
}

function valClass(key, v) {
    if (key === 'PLAYER_DEATH' && v) return 'dead';
    if (key === 'wasInSpikeTileLastFrame' && v) return 'warn';
    if (key === 'is_falling' && v > 10) return 'warn';
    return '';
}

function showFrameInfo(frameIdx, inputLabel, state) {
    const summary = document.getElementById('frameInfoSummary');
    const tog = document.getElementById('frameInfoToggle');
    const exp = document.getElementById('frameInfoExpanded');

    summary.innerHTML = `Frame <span>${frameIdx}</span> | Input: <span>${inputLabel}</span> | X: <span>${state.x.toFixed(2)}</span> | Y: <span>${state.y.toFixed(2)}</span> | SX: <span>${state.sx.toFixed(2)}</span> | SY: <span>${state.sy.toFixed(2)}</span><span id="frameInfoToggle" style="color:#444;font-size:10px;margin-left:auto">${frameInfoOpen ? '[ collapse ]' : '[ expand state ]'}</span>`;

    document.getElementById('frameInfoToggle').addEventListener('click', (e) => {
        e.stopPropagation();
        frameInfoOpen = !frameInfoOpen;
        exp.classList.toggle('open', frameInfoOpen);
        document.getElementById('frameInfoToggle').textContent = frameInfoOpen ? '[ collapse ]' : '[ expand state ]';
    });

    const sections = {
        'Position & Velocity': ['PLAYER_X','PLAYER_Y','PLAYER_SX','PLAYER_SY'],
        'Player State': ['player_state','player_wall','flipped','PLAYER_DIR','direction'],
        'Jump & Fall': ['is_jumping','is_falling','KEY_UP'],
        'Flags': ['PLAYER_DEATH','wasInSpikeTileLastFrame'],
        'Friction': ['friction','friction_dx','friction_dy'],
        'Keys': ['KEY_LEFT', 'KEY_RIGHT', 'KEY_UP', 'KEY_DOWN'],
        'Hitbox (PSZ)': ['PSZ'],
    };

    let html = '<div class="state-grid">';
    for (const [section, keys] of Object.entries(sections)) {
        html += `<div class="state-section">${section}</div>`;
        for (const key of keys) {
            if (!(key in state)) continue;
            const v = state[key];
            const display = Array.isArray(v) ? '[' + v.join(', ') + ']' : fmt(v);
            const cls = valClass(key, v);
            html += `<div class="state-row"><span class="state-key">${key}</span><span class="state-val ${cls}">${display}</span></div>`;
        }
    }
    html += '</div>';
    exp.innerHTML = html;
}

function parseInputSequence(str) {
    return str.split(',').map(token => {
        const t = token.trim().toUpperCase();
        let mask = 0;
        if (t.includes('W')) mask |= 8;
        if (t.includes('A')) mask |= 2;
        if (t.includes('S')) mask |= 4;
        if (t.includes('D')) mask |= 1;
        return mask;
    });
}

async function runManualReplay() {
    const errEl = document.getElementById('replayError');
    errEl.textContent = '';

    const levelCode = document.getElementById('levelCode').value;
    const stateStr  = document.getElementById('playerState').value;
    const seqStr    = document.getElementById('replayInput').value.trim();

    if (!levelCode) { errEl.textContent = 'Error: No level code.'; return; }
    if (!stateStr)  { errEl.textContent = 'Error: No player state. Click "Get Default State" first.'; return; }
    if (!seqStr)    { errEl.textContent = 'Error: Input sequence is empty.'; return; }

    if (!frameRendererReady) initFrameRenderer(levelCode);

    let levelData, physics, startState, originalMAP;
    try {
        levelData  = LevelRenderer.getDataFromCode(levelCode);
        physics    = new AppelPhysics(levelData.map, levelData.rotations, levelData.MAP_DATA, levelData.size_x);
        startState = JSON.parse(stateStr);
    } catch (e) {
        errEl.textContent = 'Error: ' + e.message;
        return;
    }

    if (physics.touching && physics.touching.loadPromise) {
        errEl.textContent = 'Waiting for spike data to load...';
        try { await physics.touching.loadPromise; } catch(e) {}
        errEl.textContent = '';
    }

    if (physics.touching && physics.touching.bakeForLevel) {
        physics.touching.bakeForLevel(physics);
    }

    // Initialize state with map change tracking (required for physics.tick to work)
    startState.mapChangesEmpty = true;
    startState.mapChanges = {};
    if (physics.MAP) {
        originalMAP = [...physics.MAP];
    }

    // Initialize required array properties (physics.tick expects these)
    if (!startState.activeIdx) startState.activeIdx = [];
    if (!startState.activeTyp) startState.activeTyp = [];
    if (!startState.activeFrame) startState.activeFrame = [];
    if (!startState.activeIdxSpawn) startState.activeIdxSpawn = [];

    const inputMasks = parseInputSequence(seqStr);

    const states = [];
    let state = JSON.parse(JSON.stringify(startState));

    const snap = s => ({
        x: s.PLAYER_X, y: s.PLAYER_Y,
        sx: s.PLAYER_SX, sy: s.PLAYER_SY,
        death: s.PLAYER_DEATH,
        PLAYER_X: s.PLAYER_X, PLAYER_Y: s.PLAYER_Y,
        PLAYER_SX: s.PLAYER_SX, PLAYER_SY: s.PLAYER_SY,
        PLAYER_DEATH: s.PLAYER_DEATH,
        PLAYER_DIR: s.PLAYER_DIR,
        direction: s.direction || 0,
        player_state: s.player_state,
        player_wall:  s.player_wall,
        flipped: s.flipped,
        is_jumping: s.is_jumping,
        is_falling: s.is_falling,
        KEY_UP: s.KEY_UP,
        KEY_LEFT: s.KEY_LEFT,
        KEY_RIGHT: s.KEY_RIGHT,
        KEY_DOWN: s.KEY_DOWN,
        wasInSpikeTileLastFrame: s.wasInSpikeTileLastFrame,
        friction: s.friction,
        friction_dx: s.friction_dx,
        friction_dy: s.friction_dy,
        PSZ: s.PSZ ? [...s.PSZ] : null,
    });

    states.push(snap(state));
    for (const mask of inputMasks) {
        // Clone state for next iteration
        const nextState = JSON.parse(JSON.stringify(state));
        
        // Ensure required array properties exist
        if (!nextState.activeIdx) nextState.activeIdx = [];
        if (!nextState.activeTyp) nextState.activeTyp = [];
        if (!nextState.activeFrame) nextState.activeFrame = [];
        if (!nextState.activeIdxSpawn) nextState.activeIdxSpawn = [];
        if (!nextState.mapChanges) nextState.mapChanges = {};

        // Restore MAP from mapChanges before ticking
        if (nextState.mapChangesEmpty === false) {
            for (const idxStr in nextState.mapChanges) {
                physics.MAP[+idxStr] = nextState.mapChanges[idxStr];
            }
        }

        physics.tick(nextState, mask);
        state = nextState;

        // Restore original MAP tiles after ticking
        if (state.mapChangesEmpty === false && originalMAP) {
            const mc = state.mapChanges;
            for (const idxStr in mc) {
                physics.MAP[+idxStr] = originalMAP[+idxStr];
            }
        }

        states.push(snap(state));
    }

    renderFrameStrip(inputMasks, states);
}


function getDefaultState() {
    try {
        const levelCode = document.getElementById('levelCode').value;
        if (!levelCode) return alert("Enter level code first");
        const levelData = LevelRenderer.getDataFromCode(levelCode);
        const physics = new AppelPhysics(levelData.map, levelData.rotations, levelData.MAP_DATA, levelData.size_x);
        const state = physics.createDefaultPlayerState();
        document.getElementById('playerState').value = JSON.stringify(state, null, 2);
    } catch (e) {
        alert("Error getting state: " + e.message);
    }
}

async function startSolver() {
    const levelCode = document.getElementById('levelCode').value;
    const stateStr = document.getElementById('playerState').value;
    const depth = parseInt(document.getElementById('depth').value);
    const goalExpr = document.getElementById('goalExpr').value.trim() || 'PLAYER_X';
    const goalDir  = document.getElementById('goalDir').value;

    if (!stateStr) return alert("Please provide a player state.");

    const statusEl = document.getElementById('statusText');
    const timeEl   = document.getElementById('solveTime');

    statusEl.innerText = "Loading spike data...";
    statusEl.style.color = "#ffaa00";
    timeEl.innerText = "0.00s";

    if (!frameRendererReady) {
        initFrameRenderer(levelCode);
    }

    await solver.init(levelCode, stateStr);

    statusEl.innerText = "Running...";
    statusEl.style.color = "#0077ff";

    const killZone = document.getElementById('killZone').value;
    const framePins = parseFramePins(document.getElementById('framePins').value);

    // Build comboMaxFrames from the per-cell inputs in the combo grid
    // Pass as a flat Array(16): index = mask, value = max consecutive frames or null
    const comboMaxFrames = comboMaxFramesData.some(v => v !== null) ? comboMaxFramesData : null;

    const startTime = performance.now();

    solver.solve(depth, goalExpr, goalDir, (data) => {
        document.getElementById('iterCount').innerText = data.iterations.toLocaleString();

        const elapsed = (performance.now() - startTime) / 1000;
        timeEl.innerText = elapsed.toFixed(2) + "s";

        if (data.foundNew) {
            document.getElementById('bestScore').innerText = data.score.toFixed(2);
            renderFrameStrip(data.inputs, data.states);
        }

        if (data.done) {
            statusEl.innerText = "Completed";
            statusEl.style.color = "#00ff88";
            const finalElapsed = (performance.now() - startTime) / 1000;
            timeEl.innerText = finalElapsed.toFixed(2) + "s";
        }
    }, killZone, comboEnabled, framePins, comboMaxFrames);
}

function setGoal(expr, dir) {
    document.getElementById('goalExpr').value = expr;
    document.getElementById('goalDir').value = dir;
}

/**
 * Parse frame-pin string like "1:WD, 3:D, 5:" into an object { 1: 9, 3: 1, 5: 0 }.
 * Keys are 1-based frame indices; values are bitmasks (W=8 A=2 S=4 D=1).
 * Returns null if the string is empty.
 */
function parseFramePins(str) {
    if (!str || !str.trim()) return null;
    const result = {};
    for (const token of str.split(',')) {
        const t = token.trim();
        if (!t) continue;
        const colon = t.indexOf(':');
        if (colon === -1) continue;
        const frameNum = parseInt(t.slice(0, colon).trim(), 10);
        const keys = t.slice(colon + 1).trim().toUpperCase();
        if (isNaN(frameNum) || frameNum < 1) continue;
        let mask = 0;
        if (keys.includes('W')) mask |= 8;
        if (keys.includes('A')) mask |= 2;
        if (keys.includes('S')) mask |= 4;
        if (keys.includes('D')) mask |= 1;
        result[frameNum] = mask;
    }
    return Object.keys(result).length ? result : null;
}