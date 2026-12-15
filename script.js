import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/+esm';
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/controls/OrbitControls.js/+esm';

const nomesExemplo = [
    "Pedro_Live", "Mariana.Silva", "Gamer_BR", "Lucas_01", "Ana_Paula",
    "Danilo_King", "Renata_Games", "Thiago_Menezes", "Bia_Flores", "Arthur_CR",
    "Bruna_Tiktok", "Caique_Live", "Karol_Show", "Felipe_Z", "Camila_M"
];

const avataresExemplo = [
    "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=256&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=256&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=256&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=256&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=256&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=256&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=256&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=256&auto=format&fit=crop&q=80"
];

const TIER_PRIORITY = {
    vip: 3,
    rose: 2,
    standard: 1
};

const STANDARD_COOLDOWN_MS = 15000;
const INTER_PRINT_DELAY_MS = 650;
const MAX_LINE_PHOTOS = 6;
const DEMO_INTERVAL_MS = 4800;
const AVATAR_TIMEOUT_MS = 2500;

let totalImpressas = 0;
let isPrinting = false;
let isPaused = false;
let isDemoMode = false;
let audioCtx = null;
let cooldownTimer = null;
let demoTimer = null;
let activeSocket = null;
let socketReconnectTimer = null;

const queue = [];
const linePolaroids = [];
const particles = [];
const ambientMotes = [];
const recentStandardUsers = new Map();

// --- 1. CENA 3D, CÂMERA E RENDERER ---
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d1020);
scene.fog = new THREE.FogExp2(0x0d1020, 0.022);

function getCameraConfig() {
    const portrait = window.innerHeight > window.innerWidth;
    return {
        fov: portrait ? 56 : 45,
        pos: [0, portrait ? 4.3 : 3.9, portrait ? 11.6 : 9.4],
        targetY: portrait ? 1.85 : 1.75
    };
}

const initialCam = getCameraConfig();
const camera = new THREE.PerspectiveCamera(
    initialCam.fov,
    window.innerWidth / window.innerHeight,
    0.1,
    100
);
camera.position.set(...initialCam.pos);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.28;
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enablePan = false;
controls.minDistance = 5.5;
controls.maxDistance = 15.5;
controls.maxPolarAngle = Math.PI * 0.48;
controls.minPolarAngle = Math.PI * 0.15;
controls.target.set(0, initialCam.targetY, -0.4);
controls.update();

// --- 2. TEXTURAS PROCEDURAIS DE SUPERFÍCIE ---
function createMicroGrainTexture(baseVal = 190, variance = 28, repeat = 6) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const imgData = ctx.createImageData(128, 128);
    const data = imgData.data;

    for (let i = 0; i < data.length; i += 4) {
        const delta = (Math.random() - 0.5) * variance * 2;
        const v = Math.max(0, Math.min(255, Math.round(baseVal + delta)));
        data[i] = v;
        data[i + 1] = v;
        data[i + 2] = v;
        data[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    return tex;
}

function createBrushedMetalTexture(baseVal = 175, repeat = 4) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = `rgb(${baseVal},${baseVal},${baseVal})`;
    ctx.fillRect(0, 0, 128, 128);

    for (let y = 0; y < 128; y++) {
        const streak = baseVal + Math.round((Math.random() - 0.5) * 34);
        ctx.fillStyle = `rgba(${streak},${streak},${streak},0.45)`;
        ctx.fillRect(0, y, 128, 1);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    return tex;
}

const plasticBumpMap = createMicroGrainTexture(160, 26, 8);
const brushedBumpMap = createBrushedMetalTexture(165, 5);

// --- 3. ILUMINAÇÃO DE ESTÚDIO ---
const hemiLight = new THREE.HemisphereLight(0xe6f0ff, 0x222640, 1.25);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xfff5e4, 2.75);
keyLight.position.set(4.5, 8.5, 6.0);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 22;
keyLight.shadow.bias = -0.0005;
scene.add(keyLight);

const rimLight = new THREE.PointLight(0xff9900, 9, 17);
rimLight.position.set(-4.2, 3.8, -2.5);
scene.add(rimLight);

const cyanFill = new THREE.PointLight(0x00e5ff, 6.5, 16);
cyanFill.position.set(4.2, 2.6, 3.0);
scene.add(cyanFill);

const slotGlowLight = new THREE.PointLight(0xffaa00, 0, 4.2);
slotGlowLight.position.set(0, 1.1, 1.5);
scene.add(slotGlowLight);

// --- 4. MESA, CENÁRIO E PARTÍCULAS AMBIENTE ---
const tableGeo = new THREE.CylinderGeometry(8.2, 8.2, 0.4, 64);
const tableMat = new THREE.MeshStandardMaterial({
    color: 0x1a1e33,
    roughness: 0.34,
    metalness: 0.42
});
const table = new THREE.Mesh(tableGeo, tableMat);
table.position.y = -0.2;
table.receiveShadow = true;
scene.add(table);

const ringGeo = new THREE.RingGeometry(2.55, 2.68, 64);
const ringMat = new THREE.MeshBasicMaterial({
    color: 0xffb700,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.72
});
const neonRing = new THREE.Mesh(ringGeo, ringMat);
neonRing.rotation.x = -Math.PI / 2;
neonRing.position.y = 0.01;
scene.add(neonRing);

const moteGeo = new THREE.SphereGeometry(0.025, 8, 8);
for (let i = 0; i < 24; i++) {
    const moteMat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xffd166 : (i % 3 === 1 ? 0x00e5ff : 0xff7aa2),
        transparent: true,
        opacity: 0.35
    });
    const mote = new THREE.Mesh(moteGeo, moteMat);
    mote.position.set(
        (Math.random() - 0.5) * 9.5,
        Math.random() * 4.5 + 0.6,
        (Math.random() - 0.5) * 6.5 - 1.0
    );
    mote.userData = {
        baseY: mote.position.y,
        speed: 0.6 + Math.random() * 0.9,
        phase: Math.random() * Math.PI * 2
    };
    scene.add(mote);
    ambientMotes.push(mote);
}

// --- 5. MODELAGEM 3D REALISTA DA IMPRESSORA ---
const printerGroup = new THREE.Group();
scene.add(printerGroup);

const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xf4f1ea,
    roughness: 0.34,
    metalness: 0.08,
    bumpMap: plasticBumpMap,
    bumpScale: 0.004
});

const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x1a1d2b,
    roughness: 0.42,
    metalness: 0.55,
    bumpMap: brushedBumpMap,
    bumpScale: 0.005
});

const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe6edf5,
    roughness: 0.16,
    metalness: 0.9,
    bumpMap: brushedBumpMap,
    bumpScale: 0.003
});

const goldAccentMat = new THREE.MeshStandardMaterial({
    color: 0xffb700,
    roughness: 0.22,
    metalness: 0.85,
    bumpMap: brushedBumpMap,
    bumpScale: 0.003
});

const baseMesh = new THREE.Mesh(new THREE.BoxGeometry(3.22, 0.34, 2.42), darkTrimMat);
baseMesh.position.y = 0.17;
baseMesh.castShadow = true;
baseMesh.receiveShadow = true;
printerGroup.add(baseMesh);

const footGeo = new THREE.CylinderGeometry(0.14, 0.16, 0.05, 16);
const footCoords = [
    [-1.35, 0.025, -0.95],
    [1.35, 0.025, -0.95],
    [-1.35, 0.025, 0.95],
    [1.35, 0.025, 0.95]
];
footCoords.forEach(([fx, fy, fz]) => {
    const foot = new THREE.Mesh(footGeo, darkTrimMat);
    foot.position.set(fx, fy, fz);
    printerGroup.add(foot);
});

const chassisMesh = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.15, 2.2), bodyMat);
chassisMesh.position.y = 0.85;
chassisMesh.castShadow = true;
chassisMesh.receiveShadow = true;
printerGroup.add(chassisMesh);

const frontBezel = new THREE.Mesh(new THREE.BoxGeometry(2.76, 0.82, 0.04), bodyMat);
frontBezel.position.set(0, 0.92, 1.11);
frontBezel.castShadow = true;
frontBezel.receiveShadow = true;
printerGroup.add(frontBezel);

const ventGeo = new THREE.BoxGeometry(0.03, 0.035, 0.65);
for (let i = 0; i < 6; i++) {
    const yPos = 0.72 + i * 0.08;
    const leftVent = new THREE.Mesh(ventGeo, darkTrimMat);
    leftVent.position.set(-1.51, yPos, 0.15);
    printerGroup.add(leftVent);

    const rightVent = new THREE.Mesh(ventGeo, darkTrimMat);
    rightVent.position.set(1.51, yPos, 0.15);
    printerGroup.add(rightVent);
}

const topCover = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.22, 2.25), bodyMat);
topCover.position.y = 1.48;
topCover.castShadow = true;
printerGroup.add(topCover);

const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(3.07, 0.075, 2.27), goldAccentMat);
frontTrim.position.y = 1.36;
printerGroup.add(frontTrim);

const trayBack = new THREE.Mesh(new THREE.BoxGeometry(1.78, 1.12, 0.14), darkTrimMat);
trayBack.position.set(0, 1.85, -0.75);
trayBack.rotation.x = -0.25;
trayBack.castShadow = true;
printerGroup.add(trayBack);

const hingeGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.24, 14);
hingeGeo.rotateZ(Math.PI / 2);
[-0.65, 0.65].forEach((hx) => {
    const hinge = new THREE.Mesh(hingeGeo, chromeMat);
    hinge.position.set(hx, 1.44, -0.88);
    printerGroup.add(hinge);
});

const paperStack = new THREE.Mesh(
    new THREE.BoxGeometry(1.52, 0.96, 0.12),
    new THREE.MeshStandardMaterial({ color: 0xfaf9f5, roughness: 0.45, bumpMap: plasticBumpMap, bumpScale: 0.002 })
);
paperStack.position.set(0, 1.88, -0.66);
paperStack.rotation.x = -0.25;
printerGroup.add(paperStack);

const slotFrame = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.24, 0.24), darkTrimMat);
slotFrame.position.set(0, 0.72, 1.08);
printerGroup.add(slotFrame);

const rollerGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.74, 20);
rollerGeo.rotateZ(Math.PI / 2);
const rollerTop = new THREE.Mesh(rollerGeo, chromeMat);
rollerTop.position.set(0, 0.77, 1.08);
printerGroup.add(rollerTop);

const rollerBottom = new THREE.Mesh(rollerGeo, chromeMat);
rollerBottom.position.set(0, 0.67, 1.08);
printerGroup.add(rollerBottom);

const outputLip = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.06, 0.62), chromeMat);
outputLip.position.set(0, 0.56, 1.35);
outputLip.rotation.x = 0.08;
outputLip.receiveShadow = true;
printerGroup.add(outputLip);

// Visor OLED Dinâmico
const oledCanvas = document.createElement('canvas');
oledCanvas.width = 256;
oledCanvas.height = 128;
const oledCtx = oledCanvas.getContext('2d');
const oledTexture = new THREE.CanvasTexture(oledCanvas);

const screenBezel = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.54, 0.09), darkTrimMat);
screenBezel.position.set(-0.78, 1.62, 0.65);
screenBezel.rotation.x = -0.55;
printerGroup.add(screenBezel);

const screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.84, 0.42),
    new THREE.MeshBasicMaterial({ map: oledTexture })
);
screenMesh.position.set(-0.78, 1.65, 0.68);
screenMesh.rotation.x = -0.55;
printerGroup.add(screenMesh);

function updateOled(statusText, subText, accentColor = '#00e5ff') {
    oledCtx.fillStyle = '#050b14';
    oledCtx.fillRect(0, 0, 256, 128);

    oledCtx.strokeStyle = accentColor;
    oledCtx.lineWidth = 4;
    oledCtx.strokeRect(6, 6, 244, 116);

    oledCtx.fillStyle = accentColor;
    oledCtx.font = 'bold 28px monospace';
    oledCtx.textAlign = 'center';
    oledCtx.fillText(statusText, 128, 56);

    oledCtx.fillStyle = '#e2e8f0';
    oledCtx.font = 'bold 18px sans-serif';
    oledCtx.fillText(subText, 128, 94);

    oledTexture.needsUpdate = true;
}

function setIdleOled() {
    if (isPaused) {
        updateOled('PAUSED', 'FILA EM PAUSA', '#ffb700');
    } else if (queue.length > 0) {
        updateOled('NEXT UP', truncateTextOled(queue[0].nome), '#00e5ff');
    } else {
        updateOled('READY', `TOTAL: ${totalImpressas}`, '#00e5ff');
    }
}
setIdleOled();

const ledStatusMat = new THREE.MeshBasicMaterial({ color: 0x00ff66 });
const ledStatus = new THREE.Mesh(new THREE.SphereGeometry(0.065, 16, 16), ledStatusMat);
ledStatus.position.set(0.95, 1.6, 0.72);
printerGroup.add(ledStatus);

const powerBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 24), goldAccentMat);
powerBtn.position.set(0.65, 1.6, 0.72);
printerGroup.add(powerBtn);

// --- 6. VARAL 3D ELEVADO E LIVRE DA IMPRESSORA ---
const lineGroup = new THREE.Group();
lineGroup.position.set(0, 4.15, -2.55);
scene.add(lineGroup);

const poleGeo = new THREE.CylinderGeometry(0.055, 0.055, 4.5, 16);
const leftPole = new THREE.Mesh(poleGeo, darkTrimMat);
leftPole.position.set(-4.35, -2.05, 0);
lineGroup.add(leftPole);

const rightPole = new THREE.Mesh(poleGeo, darkTrimMat);
rightPole.position.set(4.35, -2.05, 0);
lineGroup.add(rightPole);

const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-4.35, 0.16, 0),
    new THREE.Vector3(-2.15, -0.05, 0),
    new THREE.Vector3(0, -0.12, 0),
    new THREE.Vector3(2.15, -0.05, 0),
    new THREE.Vector3(4.35, 0.16, 0)
]);
const ropeGeo = new THREE.TubeGeometry(curve, 48, 0.02, 8, false);
const ropeMat = new THREE.MeshStandardMaterial({
    color: 0xffcc44,
    emissive: 0xff8800,
    emissiveIntensity: 0.65
});
const ropeMesh = new THREE.Mesh(ropeGeo, ropeMat);
lineGroup.add(ropeMesh);

for (let i = 1; i <= 7; i++) {
    const t = i / 8;
    const pt = curve.getPoint(t);
    const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 12, 12),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xffd700 : 0xff5500 })
    );
    bulb.position.copy(pt).add(new THREE.Vector3(0, 0.08, 0.02));
    lineGroup.add(bulb);
}

// --- 7. SANITIZAÇÃO E GERADOR DE TEXTURA DA POLAROID ---
function sanitizeHandle(rawName) {
    const clean = String(rawName || 'Espectador')
        .replace(/[\r\n]+/g, ' ')
        .trim()
        .replace(/^@+/, '');
    const safe = clean || 'Espectador';
    return `@${safe}`;
}

function truncateText(ctx, text, maxWidth) {
    if (ctx.measureText(text).width <= maxWidth) return text;
    let trimmed = text;
    while (trimmed.length > 2 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
        trimmed = trimmed.slice(0, -1);
    }
    return `${trimmed}…`;
}

function loadImageSafe(url, timeoutMs = AVATAR_TIMEOUT_MS) {
    return new Promise((resolve) => {
        if (!url) return resolve(null);
        let settled = false;
        const img = new Image();
        img.crossOrigin = 'anonymous';

        const timer = setTimeout(() => {
            if (settled) return;
            settled = true;
            img.src = '';
            resolve(null);
        }, timeoutMs);

        img.onload = () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resolve(img);
        };

        img.onerror = () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resolve(null);
        };

        img.src = url;
    });
}

async function createPolaroidTexture(item) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 640;
    const ctx = canvas.getContext('2d');

    if (item.tier === 'vip') {
        const grad = ctx.createLinearGradient(0, 0, 512, 640);
        grad.addColorStop(0, '#fff2b2');
        grad.addColorStop(0.5, '#ffd04d');
        grad.addColorStop(1, '#d98a00');
        ctx.fillStyle = grad;
    } else if (item.tier === 'rose') {
        const grad = ctx.createLinearGradient(0, 0, 512, 640);
        grad.addColorStop(0, '#ffe6f0');
        grad.addColorStop(1, '#ffb3d1');
        ctx.fillStyle = grad;
    } else {
        ctx.fillStyle = '#faf9f5';
    }
    ctx.fillRect(0, 0, 512, 640);

    ctx.fillStyle = '#141622';
    ctx.fillRect(34, 30, 444, 404);

    const img = await loadImageSafe(item.foto);
    if (img) {
        ctx.drawImage(img, 34, 30, 444, 404);
    } else {
        ctx.fillStyle = '#2b2f45';
        ctx.fillRect(34, 30, 444, 404);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 120px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(item.nome.slice(1, 3).toUpperCase(), 256, 270);
    }

    const vignette = ctx.createRadialGradient(256, 232, 130, 256, 232, 300);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(0,0,0,0.35)');
    ctx.fillStyle = vignette;
    ctx.fillRect(34, 30, 444, 404);

    ctx.fillStyle = item.tier === 'vip' ? '#111111' : 'rgba(15, 15, 25, 0.88)';
    ctx.fillRect(392, 370, 74, 54);
    ctx.font = '32px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(item.badge, 429, 408);

    ctx.fillStyle = item.tier === 'vip' ? '#1a1204' : '#0f172a';
    ctx.fillRect(28, 448, 456, 94);

    const accent = item.tier === 'vip' ? '#ffd700' : (item.tier === 'rose' ? '#ff4d8d' : '#00e5ff');
    ctx.strokeStyle = accent;
    ctx.lineWidth = 5;
    ctx.strokeRect(30, 450, 452, 90);

    ctx.fillStyle = item.tier === 'vip' ? '#ffd700' : '#ffffff';
    ctx.font = '900 46px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    const displayName = truncateText(ctx, item.nome, 424);
    ctx.fillText(displayName, 256, 510);

    const tierLabel = item.tier === 'vip' ? 'SUPER VIP' : (item.tier === 'rose' ? 'NEON ROSE' : 'CLASSIC');
    const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    ctx.fillStyle = item.tier === 'vip' ? '#3b2400' : '#334155';
    ctx.font = 'bold 20px monospace';
    ctx.fillText(`${tierLabel} • ${hora}`, 256, 582);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
}

// --- 8. PARTÍCULAS 3D ---
function spawnCelebrationParticles(origin, colorHex, count = 26) {
    const geo = new THREE.OctahedronGeometry(0.065, 0);
    for (let i = 0; i < count; i++) {
        const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(origin);
        mesh.userData = {
            vel: new THREE.Vector3(
                (Math.random() - 0.5) * 3.8,
                Math.random() * 3.2 + 1.2,
                (Math.random() - 0.5) * 3.8
            ),
            rot: new THREE.Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8),
            life: 1.0
        };
        scene.add(mesh);
        particles.push(mesh);
    }
}

// --- 9. ÁUDIO PROCEDURAL REALISTA ---
function getAudioContext() {
    if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
}

function playMechanicalPrintSound() {
    const ctx = getAudioContext();
    if (!ctx) return;

    const duration = 1.65;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.linearRampToValueAtTime(240, now + 0.35);
    osc.frequency.setValueAtTime(215, now + 1.2);
    osc.frequency.linearRampToValueAtTime(130, now + duration);

    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.linearRampToValueAtTime(0.07, now + 0.08);
    oscGain.gain.setValueAtTime(0.06, now + 1.35);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);

    const bufferSize = ctx.sampleRate * duration;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.Q.value = 2.2;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.025, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + duration);
}

function playShutterSound() {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.16);

    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
}

// --- 10. FILA COM PRIORIDADE, COOLDOWN E CICLO 3D ---
let activePrintJob = null;

function pruneCooldownMap(now = Date.now()) {
    for (const [user, ts] of recentStandardUsers.entries()) {
        if (now - ts >= STANDARD_COOLDOWN_MS * 2) {
            recentStandardUsers.delete(user);
        }
    }
}

function updateQueueUI() {
    const nextLabel = queue.length > 0 ? ` • Próximo: ${truncateTextOled(queue[0].nome)}` : '';
    document.getElementById('queue-status').textContent = `Fila: ${queue.length}${nextLabel}`;
    document.getElementById('total-printed').textContent = `${totalImpressas} FOTOS`;
    if (!isPrinting) setIdleOled();
}

function insertByPriority(entry) {
    const priority = TIER_PRIORITY[entry.tier] ?? 1;
    entry.priority = priority;
    entry.enqueuedAt = Date.now();

    const insertIdx = queue.findIndex((item) => item.priority < priority);
    if (insertIdx === -1) {
        queue.push(entry);
    } else {
        queue.splice(insertIdx, 0, entry);
    }
}

function enqueuePrint(tier = 'standard', badge = '💬', customName = null, customPhoto = null) {
    getAudioContext();

    const validTier = TIER_PRIORITY[tier] ? tier : 'standard';
    const nome = sanitizeHandle(
        customName || nomesExemplo[Math.floor(Math.random() * nomesExemplo.length)]
    );
    const foto = customPhoto || avataresExemplo[Math.floor(Math.random() * avataresExemplo.length)];

    const now = Date.now();
    pruneCooldownMap(now);

    if (validTier === 'standard') {
        const lastSeen = recentStandardUsers.get(nome) || 0;
        if (now - lastSeen < STANDARD_COOLDOWN_MS) {
            return false;
        }
        recentStandardUsers.set(nome, now);
    }

    insertByPriority({
        nome,
        foto,
        tier: validTier,
        badge: badge || (validTier === 'vip' ? '👑' : validTier === 'rose' ? '🌹' : '💬')
    });

    updateQueueUI();
    processNextPrint();
    return true;
}

async function processNextPrint() {
    if (isPrinting || isPaused || queue.length === 0) {
        if (!isPrinting) setIdleOled();
        return;
    }

    isPrinting = true;
    const item = queue.shift();
    updateQueueUI();

    updateOled('PRINTING', truncateTextOled(item.nome), '#ffb700');
    ledStatusMat.color.setHex(0xff3300);
    slotGlowLight.intensity = 5.0;
    slotGlowLight.color.setHex(item.tier === 'vip' ? 0xffd700 : 0xff8800);

    const texture = await createPolaroidTexture(item);

    const cardGeo = new THREE.PlaneGeometry(1.26, 1.58, 1, 12);
    const cardMat = new THREE.MeshStandardMaterial({
        map: texture,
        roughness: item.tier === 'vip' ? 0.22 : 0.38,
        metalness: item.tier === 'vip' ? 0.35 : 0.05,
        side: THREE.DoubleSide
    });
    const cardMesh = new THREE.Mesh(cardGeo, cardMat);
    cardMesh.castShadow = true;
    cardMesh.position.set(0, 0.72, 1.05);
    cardMesh.rotation.x = -Math.PI * 0.42;
    scene.add(cardMesh);

    playMechanicalPrintSound();

    activePrintJob = {
        mesh: cardMesh,
        item,
        phase: 'ejecting',
        progress: 0,
        startPos: new THREE.Vector3(0, 0.72, 1.05),
        ejectEndPos: new THREE.Vector3(0, 0.68, 2.15)
    };
}

function truncateTextOled(text) {
    return text.length > 14 ? `${text.slice(0, 13)}…` : text;
}

function layoutClothesline() {
    const count = linePolaroids.length;
    if (count === 0) return;

    linePolaroids.forEach((entry, idx) => {
        const ratio = count === 1 ? 0.5 : idx / (count - 1);
        const t = 0.13 + ratio * 0.74;
        const pt = curve.getPoint(t);
        const zOffset = 0.1 + (idx % 2) * 0.04;
        entry.targetPos = new THREE.Vector3(pt.x, pt.y - 0.64, zOffset);
        entry.mesh.scale.setScalar(0.78);
        entry.mesh.rotation.set(0, 0, 0);
    });
}

function disposePolaroidEntry(entry) {
    if (!entry || !entry.mesh) return;
    lineGroup.remove(entry.mesh);
    entry.mesh.traverse((child) => {
        if (child.geometry) child.geometry.dispose();
        if (child.material) {
            if (child.material.map) child.material.map.dispose();
            child.material.dispose();
        }
    });
}

function attachToClothesline(cardMesh, tier) {
    const clipColor = tier === 'vip' ? 0xffd700 : (tier === 'rose' ? 0xff4d8d : 0xd9a441);
    const clipMat = new THREE.MeshStandardMaterial({
        color: clipColor,
        roughness: 0.25,
        metalness: 0.75
    });
    const clip = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.24, 0.14),
        clipMat
    );
    clip.position.set(0, 0.79, 0);
    cardMesh.add(clip);

    // Mantém a posição exata na tela ao trocar de pai (scene -> lineGroup) sem saltar
    scene.updateMatrixWorld(true);
    lineGroup.updateMatrixWorld(true);
    lineGroup.worldToLocal(cardMesh.position);

    lineGroup.add(cardMesh);
    linePolaroids.unshift({
        mesh: cardMesh,
        swayOffset: Math.random() * Math.PI * 2
    });

    if (linePolaroids.length > MAX_LINE_PHOTOS) {
        const removed = linePolaroids.pop();
        disposePolaroidEntry(removed);
    }

    layoutClothesline();
}

function scheduleNextPrint() {
    if (cooldownTimer) clearTimeout(cooldownTimer);
    cooldownTimer = setTimeout(() => {
        cooldownTimer = null;
        processNextPrint();
    }, INTER_PRINT_DELAY_MS);
}

// --- 11. LOOP DE ANIMAÇÃO ---
const clock = new THREE.Clock();

function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.getElapsedTime();

    controls.update();

    printerGroup.position.y = Math.sin(elapsed * 2.2) * 0.015;

    if (slotGlowLight.intensity > 0.01) {
        slotGlowLight.intensity = THREE.MathUtils.lerp(slotGlowLight.intensity, 0, dt * 6);
    } else {
        slotGlowLight.intensity = 0;
    }

    ambientMotes.forEach((mote) => {
        mote.position.y = mote.userData.baseY + Math.sin(elapsed * mote.userData.speed + mote.userData.phase) * 0.18;
    });

    if (activePrintJob) {
        const job = activePrintJob;

        if (job.phase === 'ejecting') {
            job.progress += dt / 1.65;
            const t = Math.min(job.progress, 1);
            const ease = 1 - Math.pow(1 - t, 2.2);

            rollerTop.rotation.x += dt * 14;
            rollerBottom.rotation.x -= dt * 14;

            job.mesh.scale.set(1, Math.max(0.05, ease), 1);
            job.mesh.position.lerpVectors(job.startPos, job.ejectEndPos, ease);
            job.mesh.position.y += Math.sin(ease * Math.PI) * 0.06;

            if (t >= 1) {
                job.phase = 'flying';
                job.progress = 0;
                job.flyStart = job.mesh.position.clone();

                const flash = document.getElementById('flash');
                flash.classList.add('active');
                setTimeout(() => flash.classList.remove('active'), 130);
                playShutterSound();

                const particleColor = job.item.tier === 'vip' ? 0xffd700 : (job.item.tier === 'rose' ? 0xff4081 : 0x00e5ff);
                spawnCelebrationParticles(job.flyStart, particleColor, job.item.tier === 'vip' ? 42 : 22);
            }
        } else if (job.phase === 'flying') {
            job.progress += dt / 0.75;
            const t = Math.min(job.progress, 1);
            const smooth = t * t * (3 - 2 * t);

            const destWorld = new THREE.Vector3(-3.3, 3.5, -2.45);
            job.mesh.position.lerpVectors(job.flyStart, destWorld, smooth);
            job.mesh.position.y += Math.sin(t * Math.PI) * 0.85;
            job.mesh.rotation.x = THREE.MathUtils.lerp(-Math.PI * 0.42, 0, smooth);
            job.mesh.rotation.z = Math.sin(t * Math.PI * 2) * 0.25;
            job.mesh.scale.setScalar(THREE.MathUtils.lerp(1, 0.78, smooth));

            if (t >= 1) {
                scene.remove(job.mesh);
                attachToClothesline(job.mesh, job.item.tier);

                totalImpressas++;
                isPrinting = false;
                activePrintJob = null;

                ledStatusMat.color.setHex(isPaused ? 0xffb700 : 0x00ff66);
                updateQueueUI();
                scheduleNextPrint();
                return;
            }
        }
    }

    linePolaroids.forEach((entry) => {
        if (entry.targetPos) {
            entry.mesh.position.lerp(entry.targetPos, dt * 6);
        }
        entry.mesh.rotation.z = Math.sin(elapsed * 2.4 + entry.swayOffset) * 0.06;
    });

    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.userData.life -= dt * 1.15;
        p.userData.vel.y -= 6.5 * dt;
        p.position.addScaledVector(p.userData.vel, dt);
        p.rotation.x += p.userData.rot.x * dt;
        p.rotation.y += p.userData.rot.y * dt;
        p.material.opacity = Math.max(0, p.userData.life);

        if (p.userData.life <= 0) {
            scene.remove(p);
            p.material.dispose();
            particles.splice(i, 1);
        }
    }

    renderer.render(scene, camera);
}
animate();

// --- 12. CONTROLES, MODO DEMO, WEBSOCKET E PONTE DE EVENTOS ---
function syncHeaderBadges() {
    const brandPill = document.getElementById('brand-pill');
    const brandText = document.getElementById('brand-status-text');
    brandPill.classList.toggle('paused', isPaused);
    brandPill.classList.toggle('demo-active', !isPaused && isDemoMode);

    if (isPaused) {
        brandText.textContent = 'FILA PAUSADA';
    } else if (isDemoMode) {
        brandText.textContent = 'STUDIO 3D • AUTO DEMO';
    } else {
        brandText.textContent = 'STUDIO 3D LIVE';
    }
}

function togglePauseState() {
    isPaused = !isPaused;
    const pauseBtn = document.getElementById('toggle-pause');
    pauseBtn.textContent = isPaused ? '▶️' : '⏸️';
    pauseBtn.classList.toggle('paused-state', isPaused);
    syncHeaderBadges();

    if (!isPrinting) {
        ledStatusMat.color.setHex(isPaused ? 0xffb700 : 0x00ff66);
        setIdleOled();
        if (!isPaused) processNextPrint();
    }
}

function triggerDemoStep() {
    if (isPaused) return;
    const roll = Math.random();
    if (roll > 0.85) {
        enqueuePrint('vip', '👑');
    } else if (roll > 0.58) {
        enqueuePrint('rose', '🌹');
    } else {
        enqueuePrint('standard', '💬');
    }
}

function setDemoMode(enabled) {
    isDemoMode = Boolean(enabled);
    const demoBtn = document.getElementById('toggle-demo');
    demoBtn.classList.toggle('active-state', isDemoMode);

    if (demoTimer) {
        clearInterval(demoTimer);
        demoTimer = null;
    }

    if (isDemoMode) {
        triggerDemoStep();
        demoTimer = setInterval(triggerDemoStep, DEMO_INTERVAL_MS);
    }
    syncHeaderBadges();
}

function handleIncomingPayload(payload) {
    if (!payload || typeof payload !== 'object') return;
    if (payload.type === 'LIVE_PRINTER_EVENT' || payload.tier || payload.username) {
        enqueuePrint(payload.tier, payload.badge, payload.username, payload.avatar);
    } else if (payload.type === 'LIVE_PRINTER_PAUSE') {
        if (Boolean(payload.paused) !== isPaused) togglePauseState();
    } else if (payload.type === 'LIVE_PRINTER_DEMO') {
        setDemoMode(Boolean(payload.enabled));
    }
}

function connectWebSocket(url) {
    if (socketReconnectTimer) {
        clearTimeout(socketReconnectTimer);
        socketReconnectTimer = null;
    }
    if (activeSocket) {
        activeSocket.onclose = null;
        activeSocket.close();
        activeSocket = null;
    }
    if (!url) return;

    try {
        const ws = new WebSocket(url);
        activeSocket = ws;

        ws.onmessage = (event) => {
            try {
                const parsed = JSON.parse(event.data);
                handleIncomingPayload(parsed);
            } catch (_) {
                // Ignora mensagens não-JSON
            }
        };

        ws.onclose = () => {
            activeSocket = null;
            socketReconnectTimer = setTimeout(() => connectWebSocket(url), 4000);
        };

        ws.onerror = () => {
            ws.close();
        };
    } catch (_) {
        // Falha silenciosa para não interromper o estúdio 3D
    }
}

window.addEventListener('resize', () => {
    const camCfg = getCameraConfig();
    camera.fov = camCfg.fov;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    controls.target.set(0, camCfg.targetY, -0.4);
    controls.update();
});

document.querySelectorAll('.btn-sim').forEach((btn) => {
    btn.addEventListener('click', () => {
        enqueuePrint(btn.dataset.tier, btn.dataset.badge);
    });
});

document.getElementById('toggle-demo').addEventListener('click', () => {
    setDemoMode(!isDemoMode);
});

document.getElementById('toggle-pause').addEventListener('click', togglePauseState);

document.getElementById('toggle-hud').addEventListener('click', () => {
    document.getElementById('controls-panel').classList.toggle('hidden');
});

window.addEventListener('message', (event) => {
    handleIncomingPayload(event.data);
});

window.LivePrinter = {
    pushEvent({ tier = 'standard', badge, username, avatar } = {}) {
        return enqueuePrint(tier, badge, username, avatar);
    },
    setPaused(paused) {
        if (Boolean(paused) !== isPaused) togglePauseState();
    },
    setDemoMode(enabled) {
        setDemoMode(enabled);
    },
    clearQueue() {
        queue.length = 0;
        updateQueueUI();
    },
    connectSocket(url) {
        connectWebSocket(url);
    }
};
