import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const STORAGE_HANDLE_KEY = 'tiktok_live_target_handle';
const STORAGE_HIDE_CONTROL_KEY = 'tiktok_live_control_hidden';
const STORAGE_WS_URL_KEY = 'tiktok_live_ws_url';

// Configure aqui a URL do WebSocket/ponte quando não for localhost
// Ex.: 'ws://localhost:8080' ou a URL da sua sala/ponte
const DEFAULT_WS_URL = 'ws://localhost:8080';

const container = document.getElementById('canvas-container');
const flashEl = document.getElementById('flash');
const queueStatusEl = document.getElementById('queue-status');
const totalPrintedEl = document.getElementById('total-printed');
const togglePauseBtn = document.getElementById('toggle-pause');
const toggleHudBtn = document.getElementById('toggle-hud');
const livePillEl = document.getElementById('live-pill');
const liveStatusTextEl = document.getElementById('live-status-text');

const menuEl = document.getElementById('live-control-menu');
const toggleMenuBtn = document.getElementById('toggle-live-menu');
const closeMenuBtn = document.getElementById('close-live-menu');
const hideControlBtn = document.getElementById('hide-live-control-btn');
const restoreControlBtn = document.getElementById('restore-live-control-btn');
const handleInput = document.getElementById('tiktok-handle-input');
const connectBtn = document.getElementById('connect-tiktok-btn');
const feedbackEl = document.getElementById('live-target-feedback');
const menuPauseBtn = document.getElementById('menu-pause-btn');
const clearQueueBtn = document.getElementById('clear-queue-btn');

// --- CENA 3D (THREE.JS) ---
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x090b14, 0.032);

const camera = new THREE.PerspectiveCamera(
    45,
    window.innerWidth / Math.max(window.innerHeight, 1),
    0.1,
    100
);
camera.position.set(0, 2.2, 8.2);
camera.lookAt(0, 1.15, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

// Iluminação
const ambientLight = new THREE.AmbientLight(0xdbeafe, 0.75);
scene.add(ambientLight);

const keyLight = new THREE.DirectionalLight(0xfff1cc, 1.5);
keyLight.position.set(4, 8, 6);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
scene.add(keyLight);

const rimLight = new THREE.PointLight(0x00e5ff, 1.4, 18);
rimLight.position.set(-4.5, 3.2, -2);
scene.add(rimLight);

const warmLampLight = new THREE.PointLight(0xffb700, 1.3, 16);
warmLampLight.position.set(4.2, 3.5, -1.5);
scene.add(warmLampLight);

// Piso e palco
const floorGeo = new THREE.CircleGeometry(14, 64);
const floorMat = new THREE.MeshStandardMaterial({
    color: 0x111526,
    roughness: 0.75,
    metalness: 0.15
});
const floor = new THREE.Mesh(floorGeo, floorMat);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -1.2;
floor.receiveShadow = true;
scene.add(floor);

const spotGeo = new THREE.CircleGeometry(3.6, 48);
const spotMat = new THREE.MeshBasicMaterial({
    color: 0xffb700,
    transparent: true,
    opacity: 0.08
});
const spotDisc = new THREE.Mesh(spotGeo, spotMat);
spotDisc.rotation.x = -Math.PI / 2;
spotDisc.position.y = -1.18;
scene.add(spotDisc);

// Impressora 3D
const printerGroup = new THREE.Group();
printerGroup.position.set(0, -0.35, 0.6);
scene.add(printerGroup);

const baseMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.5, 0.35, 1.9),
    new THREE.MeshStandardMaterial({ color: 0x1e2438, roughness: 0.5, metalness: 0.4 })
);
baseMesh.position.y = -0.65;
baseMesh.castShadow = true;
baseMesh.receiveShadow = true;
printerGroup.add(baseMesh);

const bodyMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 1.05, 1.65),
    new THREE.MeshStandardMaterial({ color: 0xf4f6fb, roughness: 0.35, metalness: 0.08 })
);
bodyMesh.position.y = 0.05;
bodyMesh.castShadow = true;
bodyMesh.receiveShadow = true;
printerGroup.add(bodyMesh);

const accentStrip = new THREE.Mesh(
    new THREE.BoxGeometry(2.24, 0.09, 0.05),
    new THREE.MeshStandardMaterial({
        color: 0xffb700,
        emissive: 0xff9500,
        emissiveIntensity: 0.65
    })
);
accentStrip.position.set(0, -0.15, 0.84);
printerGroup.add(accentStrip);

// Visor OLED na impressora
const oledCanvas = document.createElement('canvas');
oledCanvas.width = 256;
oledCanvas.height = 128;
const oledCtx = oledCanvas.getContext('2d');
const oledTexture = new THREE.CanvasTexture(oledCanvas);

function desenharOled(titulo = 'READY', subtitulo = 'AGUARDANDO LIVE') {
    oledCtx.fillStyle = '#071324';
    oledCtx.fillRect(0, 0, oledCanvas.width, oledCanvas.height);

    oledCtx.strokeStyle = '#00e5ff';
    oledCtx.lineWidth = 4;
    oledCtx.strokeRect(6, 6, oledCanvas.width - 12, oledCanvas.height - 12);

    oledCtx.fillStyle = '#ffd700';
    oledCtx.font = 'bold 28px sans-serif';
    oledCtx.textAlign = 'center';
    oledCtx.fillText(String(titulo).slice(0, 14), oledCanvas.width / 2, 56);

    oledCtx.fillStyle = '#7dd3fc';
    oledCtx.font = 'bold 16px sans-serif';
    oledCtx.fillText(String(subtitulo).slice(0, 22), oledCanvas.width / 2, 92);

    oledTexture.needsUpdate = true;
}
desenharOled('READY', 'LIVE PRINTER 3D');

const screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 0.32),
    new THREE.MeshBasicMaterial({ map: oledTexture })
);
screenMesh.position.set(-0.68, 0.68, 0.35);
screenMesh.rotation.x = -0.55;
screenMesh.rotation.y = 0.25;
printerGroup.add(screenMesh);

// Postes e varal iluminado ao fundo
const poleGeo = new THREE.CylinderGeometry(0.05, 0.06, 4.4, 16);
const poleMat = new THREE.MeshStandardMaterial({ color: 0x283044, metalness: 0.7, roughness: 0.3 });

const leftPole = new THREE.Mesh(poleGeo, poleMat);
leftPole.position.set(-2.6, 1.0, -1.2);
scene.add(leftPole);

const rightPole = new THREE.Mesh(poleGeo, poleMat);
rightPole.position.set(2.6, 1.0, -1.2);
scene.add(rightPole);

const wirePoints = [];
for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const x = THREE.MathUtils.lerp(-2.6, 2.6, t);
    const sag = Math.sin(t * Math.PI) * 0.42;
    const y = 2.45 - sag;
    wirePoints.push(new THREE.Vector3(x, y, -1.2));
}
const wireCurve = new THREE.CatmullRomCurve3(wirePoints);
const wireLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(wireCurve.getPoints(48)),
    new THREE.LineBasicMaterial({ color: 0xffe082 })
);
scene.add(wireLine);

// Luzinhas do varal
const bulbGeo = new THREE.SphereGeometry(0.065, 12, 12);
const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
for (let i = 1; i < 12; i++) {
    const pt = wireCurve.getPoint(i / 12);
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.copy(pt).add(new THREE.Vector3(0, -0.07, 0));
    scene.add(bulb);
}

// --- ESTADO DA FILA E IMPRESSÃO ---
const printQueue = [];
const penduradas = [];
let totalPrinted = 0;
let isPaused = false;
let isPrinting = false;
let activeCard = null;
let printProgress = 0;

window.printQueue = printQueue;

function normalizarHandle(valor) {
    return String(valor || '').replace(/^@+/, '').trim();
}

function normalizarTier(tier) {
    const t = String(tier || 'standard').toLowerCase();
    if (t === 'vip') return 'vip';
    if (t === 'rose' || t === 'neon') return 'rose';
    return 'standard';
}

function corPorTier(tier) {
    const normalizado = normalizarTier(tier);
    if (normalizado === 'vip') return '#ffb700';
    if (normalizado === 'rose') return '#ff3b7f';
    return '#e2e8f0';
}

function atualizarHud() {
    if (queueStatusEl) {
        queueStatusEl.textContent = `Fila: ${printQueue.length}`;
    }
    if (totalPrintedEl) {
        totalPrintedEl.textContent = `${totalPrinted} ${totalPrinted === 1 ? 'FOTO' : 'FOTOS'}`;
    }
    if (livePillEl) {
        livePillEl.classList.toggle('paused', isPaused);
    }
    if (togglePauseBtn) {
        togglePauseBtn.textContent = isPaused ? '▶️' : '⏸️';
        togglePauseBtn.classList.toggle('paused-state', isPaused);
    }
    if (menuPauseBtn) {
        menuPauseBtn.textContent = isPaused ? 'Retomar' : 'Pausar';
    }
}

function dispararFlash() {
    if (!flashEl) return;
    flashEl.classList.remove('active');
    void flashEl.offsetWidth;
    flashEl.classList.add('active');
    setTimeout(() => flashEl.classList.remove('active'), 240);
}

function criarTexturaPolaroid(evento, avatarImg) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 612;
    const ctx = canvas.getContext('2d');

    const tier = normalizarTier(evento.tier);
    const borderColor = corPorTier(tier);

    // Moldura polaroid
    ctx.fillStyle = tier === 'vip' ? '#fff7d6' : '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = borderColor;
    ctx.lineWidth = tier === 'vip' ? 16 : 10;
    ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

    // Área da foto
    const fotoX = 36;
    const fotoY = 36;
    const fotoW = canvas.width - 72;
    const fotoH = 420;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(fotoX, fotoY, fotoW, fotoH);

    if (avatarImg) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(fotoX, fotoY, fotoW, fotoH);
        ctx.clip();

        const scale = Math.max(fotoW / avatarImg.width, fotoH / avatarImg.height);
        const drawW = avatarImg.width * scale;
        const drawH = avatarImg.height * scale;
        const drawX = fotoX + (fotoW - drawW) / 2;
        const drawY = fotoY + (fotoH - drawH) / 2;
        ctx.drawImage(avatarImg, drawX, drawY, drawW, drawH);
        ctx.restore();
    }

    // Badge no canto superior direito da foto
    const badgeTexto = String(evento.badge || '').trim();
    if (badgeTexto) {
        ctx.fillStyle = 'rgba(15, 16, 28, 0.85)';
        ctx.beginPath();
        ctx.arc(fotoX + fotoW - 38, fotoY + 38, 28, 0, Math.PI * 2);
        ctx.fill();

        ctx.font = '28px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badgeTexto, fotoX + fotoW - 38, fotoY + 40);
    }

    // Nome do usuário na base da polaroid
    const handle = `@${normalizarHandle(evento.username) || 'viewer'}`;
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(handle.slice(0, 20), canvas.width / 2, 526);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function carregarImagem(src) {
    return new Promise((resolve) => {
        if (!src) {
            resolve(null);
            return;
        }
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
    });
}

function pendurarNoVaral(meshCard) {
    const slotIndex = penduradas.length % 7;
    const t = (slotIndex + 1) / 8;
    const pt = wireCurve.getPoint(t);

    meshCard.position.set(pt.x, pt.y - 0.52, pt.z + 0.04);
    meshCard.rotation.set(0, 0, (slotIndex % 2 === 0 ? 1 : -1) * 0.05);
    meshCard.scale.set(0.72, 0.72, 0.72);
    scene.add(meshCard);

    penduradas.push({ mesh: meshCard, phase: slotIndex * 0.9 });
    if (penduradas.length > 14) {
        const antiga = penduradas.shift();
        scene.remove(antiga.mesh);
    }
}

async function iniciarProximaImpressao() {
    if (isPaused || isPrinting || printQueue.length === 0) {
        atualizarHud();
        return;
    }

    const evento = printQueue.shift();
    isPrinting = true;
    printProgress = 0;
    atualizarHud();

    const usernameLimpo = normalizarHandle(evento.username) || 'viewer';
    desenharOled('IMPRIMINDO', `@${usernameLimpo}`);
    dispararFlash();

    const img = await carregarImagem(evento.avatar);
    const texture = criarTexturaPolaroid(evento, img);

    const cardGeo = new THREE.BoxGeometry(1.05, 1.25, 0.025);
    const cardMat = new THREE.MeshStandardMaterial({
        map: texture,
        roughness: 0.45,
        metalness: 0.05
    });

    activeCard = new THREE.Mesh(cardGeo, cardMat);
    activeCard.position.set(0, 0.25, 0.75);
    activeCard.castShadow = true;
    scene.add(activeCard);
}

function enfileirarEvento(evento) {
    if (!evento || typeof evento !== 'object') return;
    if (!evento.username || !evento.avatar) return;

    printQueue.push({
        tier: normalizarTier(evento.tier),
        badge: evento.badge || '',
        username: normalizarHandle(evento.username),
        avatar: evento.avatar
    });

    atualizarHud();
    if (!isPaused && !isPrinting) {
        iniciarProximaImpressao();
    }
}

// --- CONEXÃO WEBSOCKET / PONTE ---
let ws = null;
let reconnectTimer = null;

function obterUrlSocket() {
    const params = new URLSearchParams(window.location.search);
    const urlParam = params.get('ws') || params.get('sala');
    if (urlParam) return urlParam.trim();
    return localStorage.getItem(STORAGE_WS_URL_KEY) || DEFAULT_WS_URL;
}

function enviarComandoLive(payload) {
    if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify(payload));
        return true;
    }
    return false;
}
window.enviarComandoLive = enviarComandoLive;

function conectarSocket() {
    const url = obterUrlSocket();
    if (!url) return;

    try {
        ws = new WebSocket(url);
    } catch {
        agendarReconexao();
        return;
    }

    ws.addEventListener('open', () => {
        if (feedbackEl && !feedbackEl.textContent) {
            setFeedback('Conectado ao leitor.');
        }
        const salvo = normalizarHandle(localStorage.getItem(STORAGE_HANDLE_KEY) || '');
        if (salvo) {
            enviarComandoLive({ type: 'SET_TARGET_USER', username: salvo });
        }
    });

    ws.addEventListener('message', (event) => {
        try {
            const data = JSON.parse(String(event.data || ''));
            if (data?.type === 'LIVE_PRINTER_EVENT') {
                enfileirarEvento(data);
            } else if (data?.type === 'TARGET_USER_STATUS' && data?.username) {
                const alvo = normalizarHandle(data.username);
                if (alvo) {
                    localStorage.setItem(STORAGE_HANDLE_KEY, alvo);
                    if (handleInput) handleInput.value = `@${alvo}`;
                    if (liveStatusTextEl) liveStatusTextEl.textContent = `LIVE @${alvo.toUpperCase()}`;
                    setFeedback(`Lendo live de @${alvo}.`);
                }
            }
        } catch {
            // ignora payload inválido
        }
    });

    ws.addEventListener('close', () => {
        agendarReconexao();
    });

    ws.addEventListener('error', () => {
        // close tratará a reconexão
    });
}

function agendarReconexao() {
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(conectarSocket, 3000);
}

// --- CONTROLES DA UI E MENU DA LIVE ---
function setFeedback(texto) {
    if (feedbackEl) feedbackEl.textContent = texto;
}

function setControlHidden(hidden) {
    localStorage.setItem(STORAGE_HIDE_CONTROL_KEY, hidden ? '1' : '0');
    if (menuEl) menuEl.classList.toggle('hidden-from-screen', hidden);
    if (toggleMenuBtn) toggleMenuBtn.style.display = hidden ? 'none' : '';
    if (restoreControlBtn) restoreControlBtn.hidden = !hidden;
}

function setMenuOpen(open) {
    if (!menuEl || menuEl.classList.contains('hidden-from-screen')) return;
    menuEl.classList.toggle('is-collapsed', !open);
    if (toggleMenuBtn) toggleMenuBtn.classList.toggle('active-state', open);
    if (open && handleInput) {
        setTimeout(() => handleInput.focus(), 40);
    }
}

function conectarHandle() {
    if (!handleInput) return;
    const limpo = normalizarHandle(handleInput.value);
    if (!limpo) {
        setFeedback('Digite o @ da live antes de conectar.');
        handleInput.focus();
        return;
    }

    handleInput.value = `@${limpo}`;
    localStorage.setItem(STORAGE_HANDLE_KEY, limpo);
    if (liveStatusTextEl) liveStatusTextEl.textContent = `LIVE @${limpo.toUpperCase()}`;

    const enviado = enviarComandoLive({
        type: 'SET_TARGET_USER',
        username: limpo
    });

    setFeedback(
        enviado
            ? `@${limpo} enviado para o leitor conectar.`
            : `@${limpo} salvo. Aguardando conexão com o leitor...`
    );
}

function alternarPausa() {
    isPaused = !isPaused;
    desenharOled(isPaused ? 'PAUSADO' : 'READY', isPaused ? 'FILA EM PAUSA' : 'LIVE PRINTER 3D');
    atualizarHud();
    if (!isPaused && !isPrinting && printQueue.length > 0) {
        iniciarProximaImpressao();
    }
}

togglePauseBtn?.addEventListener('click', alternarPausa);
menuPauseBtn?.addEventListener('click', alternarPausa);

toggleHudBtn?.addEventListener('click', () => {
    document.body.classList.toggle('hud-hidden');
});

toggleMenuBtn?.addEventListener('click', () => {
    if (!menuEl) return;
    setMenuOpen(menuEl.classList.contains('is-collapsed'));
});

closeMenuBtn?.addEventListener('click', () => setMenuOpen(false));

hideControlBtn?.addEventListener('click', () => setControlHidden(true));

restoreControlBtn?.addEventListener('click', () => {
    setControlHidden(false);
    setMenuOpen(true);
});

connectBtn?.addEventListener('click', conectarHandle);

handleInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        e.preventDefault();
        conectarHandle();
    }
});

clearQueueBtn?.addEventListener('click', () => {
    printQueue.length = 0;
    enviarComandoLive({ type: 'CLEAR_QUEUE' });
    atualizarHud();
    setFeedback('Fila limpa.');
});

// Inicialização de valores salvos
const handleSalvo = normalizarHandle(localStorage.getItem(STORAGE_HANDLE_KEY) || '');
if (handleSalvo) {
    if (handleInput) handleInput.value = `@${handleSalvo}`;
    if (liveStatusTextEl) liveStatusTextEl.textContent = `LIVE @${handleSalvo.toUpperCase()}`;
    setFeedback(`Último alvo salvo: @${handleSalvo}`);
}
setControlHidden(localStorage.getItem(STORAGE_HIDE_CONTROL_KEY) === '1');
atualizarHud();
conectarSocket();

// --- LOOP DE ANIMAÇÃO ---
let lastTime = performance.now();

function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    if (isPrinting && activeCard) {
        printProgress += dt * 0.48;

        if (printProgress < 0.65) {
            const p = printProgress / 0.65;
            activeCard.position.set(0, 0.25 + p * 1.15, 0.75 + p * 0.25);
        } else if (printProgress < 1.0) {
            const p = (printProgress - 0.65) / 0.35;
            activeCard.position.lerp(new THREE.Vector3(0, 1.9, -1.1), p * 0.25);
            activeCard.scale.lerp(new THREE.Vector3(0.72, 0.72, 0.72), p * 0.25);
        } else {
            const concluido = activeCard;
            activeCard = null;
            isPrinting = false;
            printProgress = 0;
            totalPrinted += 1;
            pendurarNoVaral(concluido);
            desenharOled('READY', 'LIVE PRINTER 3D');
            atualizarHud();
            if (!isPaused && printQueue.length > 0) {
                iniciarProximaImpressao();
            }
        }
    }

    for (const item of penduradas) {
        item.mesh.rotation.z = Math.sin(now * 0.002 + item.phase) * 0.05;
    }

    renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = Math.max(window.innerHeight, 1);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
});

requestAnimationFrame(animate);
