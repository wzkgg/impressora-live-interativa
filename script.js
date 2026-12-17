import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/+esm';
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/controls/OrbitControls.js/+esm';
import { RoomEnvironment } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/environments/RoomEnvironment.js/+esm';

const nomesExemplo = [
    "Pedro_Live", "Mariana.Silva", "Gamer_BR", "Lucas_01", "Ana_Paula",
    "Danilo_King", "Renata_Games", "Thiago_Menezes", "Bia_Flores", "Arthur_CR"
];

const avataresExemplo = [
    "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=256&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=256&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=256&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=256&auto=format&fit=crop&q=80"
];

const TIER_PRIORITY = { vip: 3, rose: 2, standard: 1 };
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
const vibeBulbs = [];
const recentStandardUsers = new Map();

const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d0b08);
scene.fog = new THREE.FogExp2(0x0d0b08, 0.015);

function getCameraConfig() {
    const portrait = window.innerHeight > window.innerWidth;
    return {
        fov: portrait ? 54 : 42,
        pos: portrait ? [0, 3.35, 11.8] : [0, 2.75, 10.2],
        targetX: 0,
        targetY: portrait ? 1.85 : 1.65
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

const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance'
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.22;
container.appendChild(renderer.domElement);

const pmremGenerator = new THREE.PMREMGenerator(renderer);
const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = envTexture;

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enablePan = false;
controls.minDistance = 5.0;
controls.maxDistance = 16.0;
controls.maxPolarAngle = Math.PI * 0.48;
controls.minPolarAngle = Math.PI * 0.14;
controls.target.set(initialCam.targetX, initialCam.targetY, -0.5);
controls.update();

function createMicroGrainTexture(baseVal = 190, variance = 24, repeat = 8) {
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
        const streak = baseVal + Math.round((Math.random() - 0.5) * 36);
        ctx.fillStyle = `rgba(${streak},${streak},${streak},0.48)`;
        ctx.fillRect(0, y, 128, 1);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    return tex;
}

function createBulbHaloTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255, 224, 130, 0.95)');
    grad.addColorStop(0.32, 'rgba(255, 174, 48, 0.42)');
    grad.addColorStop(0.7, 'rgba(255, 138, 18, 0.11)');
    grad.addColorStop(1, 'rgba(255, 138, 18, 0)');

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

const plasticBumpMap = createMicroGrainTexture(160, 22, 10);
const brushedBumpMap = createBrushedMetalTexture(165, 6);
const bulbHaloTexture = createBulbHaloTexture();

const hemiLight = new THREE.HemisphereLight(0xfff1d0, 0x1d160e, 1.05);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xfff1d0, 2.5);
keyLight.position.set(4.5, 8.5, 6.0);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 22;
keyLight.shadow.bias = -0.0004;
scene.add(keyLight);

const warmBackLight = new THREE.PointLight(0xffa929, 13, 20);
warmBackLight.position.set(-2.2, 4.4, -3.4);
scene.add(warmBackLight);

const sideFillLight = new THREE.PointLight(0xffcf70, 7.5, 18);
sideFillLight.position.set(3.2, 4.2, -2.2);
scene.add(sideFillLight);

const slotGlowLight = new THREE.PointLight(0xffb700, 0, 4.2);
slotGlowLight.position.set(0, 1.65, -0.25);
scene.add(slotGlowLight);

const tableGeo = new THREE.CylinderGeometry(11.0, 11.0, 0.4, 64);
const tableMat = new THREE.MeshStandardMaterial({
    color: 0x1a140e,
    roughness: 0.36,
    metalness: 0.35,
    bumpMap: brushedBumpMap,
    bumpScale: 0.002
});
const table = new THREE.Mesh(tableGeo, tableMat);
table.position.y = -0.2;
table.receiveShadow = true;
scene.add(table);

const glowFloorGeo = new THREE.CircleGeometry(4.4, 48);
const glowFloorMat = new THREE.MeshBasicMaterial({
    color: 0xd98218,
    transparent: true,
    opacity: 0.16
});
const glowFloor = new THREE.Mesh(glowFloorGeo, glowFloorMat);
glowFloor.rotation.x = -Math.PI / 2;
glowFloor.position.set(0, 0.01, -0.6);
scene.add(glowFloor);

function buildVibeStringLights() {
    const vibeGroup = new THREE.Group();
    vibeGroup.position.set(0, 5.35, -4.4);
    scene.add(vibeGroup);

    const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-6.8, 0.45, 0),
        new THREE.Vector3(-4.2, -0.25, 0.1),
        new THREE.Vector3(-1.4, 0.15, -0.1),
        new THREE.Vector3(1.5, -0.32, 0.15),
        new THREE.Vector3(4.3, 0.08, 0.05),
        new THREE.Vector3(6.8, 0.42, 0)
    ]);

    const cordMesh = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 64, 0.014, 8, false),
        new THREE.MeshStandardMaterial({ color: 0x1c1915, roughness: 0.7, metalness: 0.2 })
    );
    vibeGroup.add(cordMesh);

    const socketMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.5, metalness: 0.6 });
    const bulbGlassMat = new THREE.MeshStandardMaterial({
        color: 0xffe28a,
        emissive: 0xffaa1d,
        emissiveIntensity: 2.3,
        roughness: 0.15,
        metalness: 0.05
    });

    const bulbCount = 11;
    for (let i = 0; i < bulbCount; i++) {
        const t = (i + 0.5) / bulbCount;
        const anchor = curve.getPoint(t);
        const dropLen = 0.14 + (i % 3) * 0.03;

        const dropWire = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, dropLen, 6), socketMat);
        dropWire.position.set(anchor.x, anchor.y - dropLen * 0.5, anchor.z);
        vibeGroup.add(dropWire);

        const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.085, 12), socketMat);
        socket.position.set(anchor.x, anchor.y - dropLen - 0.035, anchor.z);
        vibeGroup.add(socket);

        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 16), bulbGlassMat);
        bulb.scale.set(0.95, 1.18, 0.95);
        bulb.position.set(anchor.x, anchor.y - dropLen - 0.17, anchor.z);
        vibeGroup.add(bulb);

        const haloMat = new THREE.SpriteMaterial({
            map: bulbHaloTexture,
            color: 0xffbe44,
            transparent: true,
            opacity: 0.62,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        const halo = new THREE.Sprite(haloMat);
        halo.position.copy(bulb.position);
        halo.scale.set(1.15, 1.15, 1);
        vibeGroup.add(halo);

        vibeBulbs.push({ bulb, halo, phase: i * 0.85, speed: 1.4 + (i % 4) * 0.25 });
    }
}
buildVibeStringLights();

const moteGeo = new THREE.SphereGeometry(0.03, 10, 10);
for (let i = 0; i < 26; i++) {
    const moteMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xffd175 : 0xff9d2e,
        transparent: true,
        opacity: 0.35
    });
    const mote = new THREE.Mesh(moteGeo, moteMat);
    mote.position.set(
        (Math.random() - 0.5) * 11,
        Math.random() * 4.8 + 0.5,
        (Math.random() - 0.5) * 7 - 1.2
    );
    mote.userData = {
        baseY: mote.position.y,
        speed: 0.55 + Math.random() * 0.85,
        phase: Math.random() * Math.PI * 2
    };
    scene.add(mote);
    ambientMotes.push(mote);
}

function createRoundedBox(width, height, depth, radius, bevelSize, material) {
    const shape = new THREE.Shape();
    const hw = width / 2 - radius;
    const hh = height / 2 - radius;

    shape.moveTo(-hw, -height / 2);
    shape.lineTo(hw, -height / 2);
    shape.quadraticCurveTo(width / 2, -height / 2, width / 2, -hh);
    shape.lineTo(width / 2, hh);
    shape.quadraticCurveTo(width / 2, height / 2, hw, height / 2);
    shape.lineTo(-hw, height / 2);
    shape.quadraticCurveTo(-width / 2, height / 2, -width / 2, hh);
    shape.lineTo(-width / 2, -hh);
    shape.quadraticCurveTo(-width / 2, -height / 2, -hw, -height / 2);

    const extrudeSettings = {
        steps: 1,
        depth: Math.max(0.01, depth - bevelSize * 2),
        bevelEnabled: true,
        bevelThickness: bevelSize,
        bevelSize: bevelSize,
        bevelSegments: 4
    };

    const geo = new THREE.ExtrudeGeometry(shape, extrudeSettings);
    geo.center();
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
}

const basePrinterPos = new THREE.Vector3(0, 0, -0.35);
const printerGroup = new THREE.Group();
printerGroup.position.copy(basePrinterPos);
scene.add(printerGroup);

const satinWhiteMat = new THREE.MeshPhysicalMaterial({
    color: 0xf6f3ec,
    roughness: 0.28,
    metalness: 0.04,
    clearcoat: 0.25,
    clearcoatRoughness: 0.32,
    bumpMap: plasticBumpMap,
    bumpScale: 0.003
});

const matteDarkMat = new THREE.MeshStandardMaterial({
    color: 0x222633,
    roughness: 0.42,
    metalness: 0.45,
    bumpMap: plasticBumpMap,
    bumpScale: 0.004
});

const pianoBlackMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b0c10,
    roughness: 0.1,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06
});

const brushedChromeMat = new THREE.MeshStandardMaterial({
    color: 0xe6ecf2,
    roughness: 0.16,
    metalness: 0.9,
    bumpMap: brushedBumpMap,
    bumpScale: 0.003
});

const brushedGoldMat = new THREE.MeshStandardMaterial({
    color: 0xffb700,
    roughness: 0.2,
    metalness: 0.88,
    bumpMap: brushedBumpMap,
    bumpScale: 0.003
});

const baseChassis = createRoundedBox(2.68, 0.22, 2.15, 0.16, 0.03, matteDarkMat);
baseChassis.position.y = 0.14;
printerGroup.add(baseChassis);

const mainBody = createRoundedBox(2.58, 0.92, 2.04, 0.18, 0.04, satinWhiteMat);
mainBody.position.y = 0.68;
printerGroup.add(mainBody);

const frontLightBarMat = new THREE.MeshBasicMaterial({ color: 0xffc845 });
const frontLightBar = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.055, 0.03), frontLightBarMat);
frontLightBar.position.set(0, 0.68, 1.035);
printerGroup.add(frontLightBar);

for (let i = 0; i < 6; i++) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.032, 0.52), matteDarkMat);
    slot.position.set(-1.29, 0.56 + i * 0.075, 0.05);
    printerGroup.add(slot);
}

const topDeck = createRoundedBox(2.58, 0.16, 2.04, 0.18, 0.03, satinWhiteMat);
topDeck.position.y = 1.18;
printerGroup.add(topDeck);

const topSlotRecess = createRoundedBox(1.68, 0.08, 0.44, 0.05, 0.015, matteDarkMat);
topSlotRecess.position.set(0, 1.25, -0.18);
printerGroup.add(topSlotRecess);

const topGlowStripMat = new THREE.MeshBasicMaterial({ color: 0xffb700 });
const topGlowStrip = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.025, 0.04), topGlowStripMat);
topGlowStrip.position.set(0, 1.28, -0.02);
printerGroup.add(topGlowStrip);

const rollerGeo = new THREE.CylinderGeometry(0.045, 0.045, 1.54, 20);
rollerGeo.rotateZ(Math.PI / 2);
const rollerFront = new THREE.Mesh(rollerGeo, brushedChromeMat);
rollerFront.position.set(0, 1.29, -0.08);
printerGroup.add(rollerFront);

const rollerBack = new THREE.Mesh(rollerGeo, brushedChromeMat);
rollerBack.position.set(0, 1.29, -0.28);
printerGroup.add(rollerBack);

const frontSlotLip = createRoundedBox(1.68, 0.075, 0.09, 0.02, 0.01, satinWhiteMat);
frontSlotLip.position.set(0, 1.275, -0.02);
printerGroup.add(frontSlotLip);

const oledCanvas = document.createElement('canvas');
oledCanvas.width = 256;
oledCanvas.height = 128;
const oledCtx = oledCanvas.getContext('2d');
const oledTexture = new THREE.CanvasTexture(oledCanvas);

const oledGroup = new THREE.Group();
oledGroup.position.set(-0.92, 1.37, 0.56);
oledGroup.rotation.x = -0.58;
oledGroup.rotation.y = 0.12;
printerGroup.add(oledGroup);

const oledHousing = createRoundedBox(0.76, 0.44, 0.07, 0.06, 0.015, pianoBlackMat);
oledGroup.add(oledHousing);

const oledScreenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.64, 0.33),
    new THREE.MeshBasicMaterial({ map: oledTexture })
);
oledScreenMesh.position.z = 0.038;
oledGroup.add(oledScreenMesh);

function updateOled(statusText, subText, accentColor = '#00e5ff') {
    oledCtx.fillStyle = '#050a14';
    oledCtx.fillRect(0, 0, 256, 128);

    oledCtx.strokeStyle = accentColor;
    oledCtx.lineWidth = 4;
    oledCtx.strokeRect(6, 6, 244, 116);

    oledCtx.fillStyle = accentColor;
    oledCtx.font = 'bold 28px monospace';
    oledCtx.textAlign = 'center';
    oledCtx.fillText(statusText, 128, 56);

    oledCtx.fillStyle = '#f8fafc';
    oledCtx.font = 'bold 18px sans-serif';
    oledCtx.fillText(subText, 128, 94);

    oledTexture.needsUpdate = true;
}

function truncateTextOled(text) {
    return text.length > 14 ? `${text.slice(0, 13)}…` : text;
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

const goldPowerBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.05, 24), brushedGoldMat);
goldPowerBtn.position.set(0.72, 1.27, 0.62);
printerGroup.add(goldPowerBtn);

const ledStatusMat = new THREE.MeshBasicMaterial({ color: 0x00ff66 });
const ledStatus = new THREE.Mesh(new THREE.SphereGeometry(0.042, 16, 16), ledStatusMat);
ledStatus.position.set(0.98, 1.27, 0.62);
printerGroup.add(ledStatus);

const lineGroup = new THREE.Group();
lineGroup.position.set(0, 2.55, -1.45);
scene.add(lineGroup);

const poleSpanX = 2.35;
const footBottomLocalY = -2.55;
const poleTopLocalY = 1.55;
const poleHeight = poleTopLocalY - footBottomLocalY;
const poleCenterY = (footBottomLocalY + poleTopLocalY) * 0.5;

[-poleSpanX, poleSpanX].forEach((px) => {
    const poleMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.065, poleHeight, 18),
        new THREE.MeshStandardMaterial({ color: 0x3a4154, roughness: 0.35, metalness: 0.75 })
    );
    poleMesh.position.set(px, poleCenterY, -0.02);
    poleMesh.castShadow = true;
    lineGroup.add(poleMesh);

    const topCap = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 16), brushedGoldMat);
    topCap.position.set(px, poleTopLocalY + 0.02, -0.02);
    lineGroup.add(topCap);

    const baseFoot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.14, 24), matteDarkMat);
    baseFoot.position.set(px, footBottomLocalY + 0.07, -0.02);
    baseFoot.receiveShadow = true;
    baseFoot.castShadow = true;
    lineGroup.add(baseFoot);

    const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.07, 24), brushedGoldMat);
    baseRing.position.set(px, footBottomLocalY + 0.17, -0.02);
    lineGroup.add(baseRing);
});

function buildClotheslineWire(yOffset, zOffset, xSpan, sag) {
    const wireCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-xSpan, yOffset + 0.12, zOffset),
        new THREE.Vector3(-xSpan * 0.5, yOffset - sag * 0.6, zOffset),
        new THREE.Vector3(0, yOffset - sag, zOffset),
        new THREE.Vector3(xSpan * 0.5, yOffset - sag * 0.6, zOffset),
        new THREE.Vector3(xSpan, yOffset + 0.12, zOffset)
    ]);

    const tube = new THREE.Mesh(
        new THREE.TubeGeometry(wireCurve, 44, 0.015, 8, false),
        new THREE.MeshStandardMaterial({ color: 0xffdfa0, emissive: 0xffa62b, emissiveIntensity: 0.75 })
    );
    lineGroup.add(tube);

    for (let i = 1; i <= 7; i++) {
        const pt = wireCurve.getPoint(i / 8);
        const bulb = new THREE.Mesh(
            new THREE.SphereGeometry(0.038, 10, 10),
            new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfff0b8 : 0xffb347 })
        );
        bulb.position.copy(pt).add(new THREE.Vector3(0, 0.055, 0.02));
        lineGroup.add(bulb);
    }

    return wireCurve;
}

const topWireCurve = buildClotheslineWire(0.82, -0.02, poleSpanX, 0.11);
const bottomWireCurve = buildClotheslineWire(-0.28, -0.02, poleSpanX, 0.11);

function sanitizeHandle(rawName) {
    const clean = String(rawName || '')
        .replace(/[\r\n]+/g, ' ')
        .trim()
        .replace(/^@+/, '');
    return clean ? `@${clean}` : '';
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

    ctx.fillStyle = item.tier === 'vip' ? '#110c02' : '#090d16';
    ctx.fillRect(22, 442, 468, 112);

    const accent = item.tier === 'vip' ? '#ffd700' : (item.tier === 'rose' ? '#ff4d8d' : '#00e5ff');
    ctx.strokeStyle = accent;
    ctx.lineWidth = 6;
    ctx.strokeRect(24, 444, 464, 108);

    ctx.fillStyle = item.tier === 'vip' ? '#ffe066' : '#ffffff';
    ctx.font = '900 54px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    const displayName = truncateText(ctx, item.nome, 436);
    ctx.fillText(displayName, 256, 516);

    const tierLabel = item.tier === 'vip' ? 'SUPER VIP' : (item.tier === 'rose' ? 'NEON ROSE' : 'CLASSIC');
    const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    ctx.fillStyle = item.tier === 'vip' ? '#2b1800' : '#475569';
    ctx.font = 'bold 21px monospace';
    ctx.fillText(`${tierLabel} • ${hora}`, 256, 590);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
}

function spawnCelebrationParticles(origin, colorHex, count = 26) {
    const geo = new THREE.OctahedronGeometry(0.06, 0);
    for (let i = 0; i < count; i++) {
        const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(origin);
        mesh.userData = {
            vel: new THREE.Vector3(
                (Math.random() - 0.5) * 3.6,
                Math.random() * 3.0 + 1.1,
                (Math.random() - 0.5) * 3.6
            ),
            rot: new THREE.Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8),
            life: 1.0
        };
        scene.add(mesh);
        particles.push(mesh);
    }
}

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

function isHostUsername(name) {
    const hostRaw = localStorage.getItem('live_printer_target_user') || '';
    const hostClean = String(hostRaw).replace(/^@+/, '').trim().toLowerCase();
    const userClean = String(name || '').replace(/^@+/, '').trim().toLowerCase();
    return Boolean(hostClean && userClean && hostClean === userClean);
}

function enqueuePrint(tier = 'standard', badge = '💬', customName = null, customPhoto = null) {
    getAudioContext();

    const validTier = TIER_PRIORITY[tier] ? tier : 'standard';
    const nome = sanitizeHandle(customName);
    const foto = customPhoto || '';

    if (!nome || !foto || isHostUsername(nome)) return false;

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
        badge: badge || (validTier === 'vip' ? '👑' : (validTier === 'rose' ? '🌹' : '💬'))
    });

    updateQueueUI();
    processNextPrint();
    return true;
}

function getSlotSlidePositions() {
    printerGroup.updateMatrixWorld(true);
    const startLocal = new THREE.Vector3(0, 1.05, -0.16);
    const endLocal = new THREE.Vector3(0, 2.05, 0.04);

    return {
        startPos: printerGroup.localToWorld(startLocal.clone()),
        ejectEndPos: printerGroup.localToWorld(endLocal.clone()),
        baseYaw: printerGroup.rotation.y
    };
}

async function processNextPrint() {
    if (isPrinting || isPaused || queue.length === 0) {
        if (!isPrinting) setIdleOled();
        return;
    }

    isPrinting = true;
    const item = queue.shift();
    updateQueueUI();

    const accentHex = item.tier === 'vip' ? 0xffd700 : (item.tier === 'rose' ? 0xff4d8d : 0xffb700);
    updateOled('PRINTING', truncateTextOled(item.nome), '#ffb700');
    ledStatusMat.color.setHex(0xff3300);
    topGlowStripMat.color.setHex(accentHex);
    slotGlowLight.intensity = 4.5;
    slotGlowLight.color.setHex(accentHex);

    const texture = await createPolaroidTexture(item);
    const slide = getSlotSlidePositions();

    const cardGeo = new THREE.PlaneGeometry(1.18, 1.48, 1, 1);
    const cardMat = new THREE.MeshPhysicalMaterial({
        map: texture,
        roughness: item.tier === 'vip' ? 0.2 : 0.32,
        metalness: item.tier === 'vip' ? 0.32 : 0.04,
        clearcoat: 0.35,
        side: THREE.DoubleSide
    });
    const cardMesh = new THREE.Mesh(cardGeo, cardMat);
    cardMesh.castShadow = true;
    cardMesh.position.copy(slide.startPos);
    cardMesh.rotation.set(-0.12, slide.baseYaw, 0);
    scene.add(cardMesh);

    playMechanicalPrintSound();

    activePrintJob = {
        mesh: cardMesh,
        item,
        phase: 'ejecting',
        progress: 0,
        startPos: slide.startPos,
        ejectEndPos: slide.ejectEndPos,
        baseYaw: slide.baseYaw
    };
}

function getClotheslineSlotWorldTarget(index, totalCount) {
    lineGroup.updateMatrixWorld(true);
    const topCount = Math.min(totalCount, 3);
    const bottomCount = Math.max(0, totalCount - 3);
    const cardScale = totalCount <= 3 ? 0.8 : 0.72;

    let localTarget;
    if (index < topCount) {
        const ratio = topCount === 1 ? 0.5 : index / (topCount - 1);
        const t = 0.25 + ratio * 0.5;
        const pt = topWireCurve.getPoint(t);
        localTarget = new THREE.Vector3(pt.x, pt.y - 0.58 * cardScale, pt.z + 0.08);
    } else {
        const bIdx = index - topCount;
        const ratio = bottomCount === 1 ? 0.5 : bIdx / (bottomCount - 1);
        const t = 0.25 + ratio * 0.5;
        const pt = bottomWireCurve.getPoint(t);
        localTarget = new THREE.Vector3(pt.x, pt.y - 0.58 * cardScale, pt.z + 0.08);
    }

    return {
        worldPos: lineGroup.localToWorld(localTarget),
        scale: cardScale,
        yaw: (index % 2 === 0 ? -1 : 1) * (0.04 + (index % 3) * 0.015)
    };
}

function layoutClothesline() {
    const count = linePolaroids.length;
    if (count === 0) return;

    linePolaroids.forEach((entry, idx) => {
        const slot = getClotheslineSlotWorldTarget(idx, count);
        entry.targetPos = slot.worldPos;
        entry.targetScale = slot.scale;
        entry.targetYaw = slot.yaw;
    });
}

function attachPolaroidToLine(mesh, item) {
    if (linePolaroids.length >= MAX_LINE_PHOTOS) {
        const oldest = linePolaroids.shift();
        if (oldest?.mesh) {
            scene.remove(oldest.mesh);
            oldest.mesh.geometry?.dispose();
            if (Array.isArray(oldest.mesh.material)) {
                oldest.mesh.material.forEach((m) => {
                    m.map?.dispose();
                    m.dispose();
                });
            } else {
                oldest.mesh.material?.map?.dispose();
                oldest.mesh.material?.dispose();
            }
        }
    }

    linePolaroids.push({
        mesh,
        item,
        targetPos: mesh.position.clone(),
        targetScale: 0.8,
        targetYaw: 0,
        swayPhase: Math.random() * Math.PI * 2
    });

    layoutClothesline();
}

function finalizePrintJob(job) {
    totalImpressas += 1;
    attachPolaroidToLine(job.mesh, job.item);

    const flashEl = document.getElementById('flash');
    if (flashEl) {
        flashEl.classList.remove('active');
        void flashEl.offsetWidth;
        flashEl.classList.add('active');
    }

    playShutterSound();

    if (job.item.tier === 'vip') {
        spawnCelebrationParticles(job.mesh.position, 0xffd700, 34);
    } else if (job.item.tier === 'rose') {
        spawnCelebrationParticles(job.mesh.position, 0xff4d8d, 22);
    }

    slotGlowLight.intensity = 0;
    ledStatusMat.color.setHex(0x00ff66);
    topGlowStripMat.color.setHex(0xffb700);
    isPrinting = false;
    activePrintJob = null;
    updateQueueUI();

    if (!isPaused && queue.length > 0) {
        clearTimeout(cooldownTimer);
        cooldownTimer = setTimeout(() => {
            processNextPrint();
        }, INTER_PRINT_DELAY_MS);
    }
}

function setDemoMode(enabled) {
    isDemoMode = Boolean(enabled);
    clearInterval(demoTimer);
    demoTimer = null;

    const btn = document.getElementById('toggle-demo');
    if (btn) btn.classList.toggle('active', isDemoMode);

    if (isDemoMode) {
        demoTimer = setInterval(() => {
            if (isPaused) return;
            const tiers = ['standard', 'rose', 'vip'];
            const chosen = tiers[Math.floor(Math.random() * tiers.length)];
            const badge = chosen === 'vip' ? '👑' : (chosen === 'rose' ? '🌹' : '💬');
            const nome = nomesExemplo[Math.floor(Math.random() * nomesExemplo.length)];
            const foto = avataresExemplo[Math.floor(Math.random() * avataresExemplo.length)];
            if (!isHostUsername(nome)) {
                enqueuePrint(chosen, badge, nome, foto);
            }
        }, DEMO_INTERVAL_MS);
    }
}

function clearQueue() {
    queue.length = 0;
    updateQueueUI();
}

function handleIncomingLiveEvent(payload) {
    if (!payload || typeof payload !== 'object') return;
    if (payload.type && payload.type !== 'LIVE_PRINTER_EVENT') return;

    const username = payload.username || payload.user || payload.uniqueId || '';
    const avatar = payload.avatar || payload.foto || payload.profilePictureUrl || '';

    if (!username || !avatar || typeof avatar !== 'string' || isHostUsername(username)) return;

    const rawTier = String(payload.tier || '').toLowerCase();
    const tier = rawTier === 'vip' ? 'vip' : (rawTier === 'rose' || rawTier === 'neon' ? 'rose' : 'standard');
    const badge = payload.badge || (tier === 'vip' ? '👑' : (tier === 'rose' ? '🌹' : '💬'));

    enqueuePrint(tier, badge, username, avatar);
}

function connectSocket(url = 'ws://localhost:8080') {
    clearTimeout(socketReconnectTimer);
    if (activeSocket && (activeSocket.readyState === WebSocket.OPEN || activeSocket.readyState === WebSocket.CONNECTING)) {
        return activeSocket;
    }

    try {
        const ws = new WebSocket(url);
        activeSocket = ws;
        window.LivePrinter.socket = ws;

        ws.addEventListener('message', (ev) => {
            try {
                const data = JSON.parse(ev.data);
                handleIncomingLiveEvent(data);
            } catch {}
        });

        ws.addEventListener('close', () => {
            if (activeSocket === ws) activeSocket = null;
            socketReconnectTimer = setTimeout(() => connectSocket(url), 3000);
        });

        ws.addEventListener('error', () => {});
        return ws;
    } catch {
        socketReconnectTimer = setTimeout(() => connectSocket(url), 3000);
        return null;
    }
}

document.querySelectorAll('.btn-sim').forEach((btn) => {
    btn.addEventListener('click', () => {
        const tier = btn.dataset.tier || 'standard';
        const badge = btn.dataset.badge || '💬';
        const nome = nomesExemplo[Math.floor(Math.random() * nomesExemplo.length)];
        const foto = avataresExemplo[Math.floor(Math.random() * avataresExemplo.length)];
        enqueuePrint(tier, badge, nome, foto);
    });
});

const demoBtnEl = document.getElementById('toggle-demo');
if (demoBtnEl) {
    demoBtnEl.addEventListener('click', () => {
        setDemoMode(!isDemoMode);
    });
}

const pauseBtnEl = document.getElementById('toggle-pause');
if (pauseBtnEl) {
    pauseBtnEl.addEventListener('click', () => {
        isPaused = !isPaused;
        pauseBtnEl.textContent = isPaused ? '▶️' : '⏸️';
        setIdleOled();
        if (!isPaused && !isPrinting && queue.length > 0) {
            processNextPrint();
        }
    });
}

const hudBtnEl = document.getElementById('toggle-hud');
if (hudBtnEl) {
    hudBtnEl.addEventListener('click', () => {
        document.body.classList.toggle('hud-hidden');
    });
}

window.LivePrinter = {
    enqueuePrint,
    setDemoMode,
    clearQueue,
    connectSocket,
    get socket() {
        return activeSocket;
    }
};

setDemoMode(false);

const clock = new THREE.Clock();

function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.getElapsedTime();

    for (let i = 0; i < vibeBulbs.length; i++) {
        const b = vibeBulbs[i];
        const pulse = 0.85 + 0.15 * Math.sin(elapsed * b.speed + b.phase);
        b.halo.material.opacity = 0.54 * pulse;
        b.halo.scale.setScalar(1.12 * pulse);
    }

    for (let i = 0; i < ambientMotes.length; i++) {
        const m = ambientMotes[i];
        m.position.y = m.userData.baseY + Math.sin(elapsed * m.userData.speed + m.userData.phase) * 0.18;
    }

    if (activePrintJob) {
        if (activePrintJob.phase === 'ejecting') {
            activePrintJob.progress += dt / 1.45;
            const t = Math.min(activePrintJob.progress, 1);
            const ease = 1 - Math.pow(1 - t, 3);
            activePrintJob.mesh.position.lerpVectors(activePrintJob.startPos, activePrintJob.ejectEndPos, ease);
            activePrintJob.mesh.rotation.x = -0.12 * (1 - ease);

            if (t >= 1) {
                const nextSlot = getClotheslineSlotWorldTarget(linePolaroids.length, Math.min(linePolaroids.length + 1, MAX_LINE_PHOTOS));
                activePrintJob.phase = 'flying';
                activePrintJob.progress = 0;
                activePrintJob.flyStartPos = activePrintJob.mesh.position.clone();
                activePrintJob.flyTargetPos = nextSlot.worldPos;
                activePrintJob.flyTargetScale = nextSlot.scale;
            }
        } else if (activePrintJob.phase === 'flying') {
            activePrintJob.progress += dt / 0.85;
            const t = Math.min(activePrintJob.progress, 1);
            const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
            activePrintJob.mesh.position.lerpVectors(activePrintJob.flyStartPos, activePrintJob.flyTargetPos, ease);
            activePrintJob.mesh.position.y += Math.sin(t * Math.PI) * 0.22;
            const targetScale = activePrintJob.flyTargetScale || 0.8;
            activePrintJob.mesh.scale.setScalar(1 - (1 - targetScale) * ease);

            if (t >= 1) {
                finalizePrintJob(activePrintJob);
            }
        }
    }

    for (let i = 0; i < linePolaroids.length; i++) {
        const entry = linePolaroids[i];
        if (entry.targetPos) {
            entry.mesh.position.lerp(entry.targetPos, Math.min(1, dt * 6));
        }
        if (typeof entry.targetScale === 'number') {
            const nextScale = THREE.MathUtils.lerp(entry.mesh.scale.x, entry.targetScale, Math.min(1, dt * 6));
            entry.mesh.scale.setScalar(nextScale);
        }
        entry.mesh.rotation.z = Math.sin(elapsed * 1.8 + entry.swayPhase) * 0.045;
        entry.mesh.rotation.y = entry.targetYaw || 0;
    }

    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.userData.life -= dt * 0.9;
        if (p.userData.life <= 0) {
            scene.remove(p);
            p.geometry?.dispose();
            p.material?.dispose();
            particles.splice(i, 1);
            continue;
        }
        p.userData.vel.y -= 6.5 * dt;
        p.position.addScaledVector(p.userData.vel, dt);
        p.rotation.x += p.userData.rot.x * dt;
        p.rotation.y += p.userData.rot.y * dt;
        p.material.opacity = Math.max(0, p.userData.life);
    }

    controls.update();
    renderer.render(scene, camera);
}

animate();

window.addEventListener('resize', () => {
    const camCfg = getCameraConfig();
    camera.fov = camCfg.fov;
    camera.position.set(...camCfg.pos);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();

    controls.target.set(camCfg.targetX, camCfg.targetY, -0.5);
    controls.update();

    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
});
