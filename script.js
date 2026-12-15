import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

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

let totalImpressas = 0;
let isPrinting = false;
let audioCtx = null;
const queue = [];
const linePolaroids = [];
const particles = [];
const MAX_LINE_PHOTOS = 10;

// --- 1. CENA 3D, CÂMERA E RENDERER ---
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x080810);
scene.fog = new THREE.FogExp2(0x080810, 0.045);

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 3.6, 8.2);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enablePan = false;
controls.minDistance = 5.2;
controls.maxDistance = 12.5;
controls.maxPolarAngle = Math.PI * 0.48;
controls.minPolarAngle = Math.PI * 0.18;
controls.target.set(0, 1.35, 0);

// --- 2. ILUMINAÇÃO DE ESTÚDIO ---
const ambientLight = new THREE.AmbientLight(0x8899cc, 0.65);
scene.add(ambientLight);

const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.2);
keyLight.position.set(4.5, 8, 5.5);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 22;
keyLight.shadow.bias = -0.0005;
scene.add(keyLight);

const rimLight = new THREE.PointLight(0xff8800, 5, 14);
rimLight.position.set(-4, 3.5, -2.5);
scene.add(rimLight);

const cyanFill = new THREE.PointLight(0x00d9ff, 3.5, 12);
cyanFill.position.set(4, 2.2, 2.5);
scene.add(cyanFill);

const slotGlowLight = new THREE.PointLight(0xffaa00, 0, 3.5);
slotGlowLight.position.set(0, 1.1, 1.45);
scene.add(slotGlowLight);

// --- 3. MESA E CENÁRIO ---
const tableGeo = new THREE.CylinderGeometry(7.5, 7.5, 0.4, 64);
const tableMat = new THREE.MeshStandardMaterial({
    color: 0x12131f,
    roughness: 0.35,
    metalness: 0.45
});
const table = new THREE.Mesh(tableGeo, tableMat);
table.position.y = -0.2;
table.receiveShadow = true;
scene.add(table);

const ringGeo = new THREE.RingGeometry(2.55, 2.63, 64);
const ringMat = new THREE.MeshBasicMaterial({ color: 0xff9900, side: THREE.DoubleSide, transparent: true, opacity: 0.45 });
const neonRing = new THREE.Mesh(ringGeo, ringMat);
neonRing.rotation.x = -Math.PI / 2;
neonRing.position.y = 0.01;
scene.add(neonRing);

// --- 4. MODELAGEM 3D DA IMPRESSORA ---
const printerGroup = new THREE.Group();
scene.add(printerGroup);

const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xf2f0eb,
    roughness: 0.28,
    metalness: 0.12
});

const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x1b1d28,
    roughness: 0.4,
    metalness: 0.65
});

const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd8dee9,
    roughness: 0.15,
    metalness: 0.9
});

const goldAccentMat = new THREE.MeshStandardMaterial({
    color: 0xffb700,
    roughness: 0.25,
    metalness: 0.85
});

// Base inferior
const baseMesh = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.35, 2.4), darkTrimMat);
baseMesh.position.y = 0.175;
baseMesh.castShadow = true;
baseMesh.receiveShadow = true;
printerGroup.add(baseMesh);

// Corpo principal
const chassisMesh = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.15, 2.2), bodyMat);
chassisMesh.position.y = 0.85;
chassisMesh.castShadow = true;
chassisMesh.receiveShadow = true;
printerGroup.add(chassisMesh);

// Tampa superior inclinada
const topCover = new THREE.Mesh(new THREE.BoxGeometry(3.04, 0.22, 2.24), bodyMat);
topCover.position.y = 1.48;
topCover.castShadow = true;
printerGroup.add(topCover);

// Friso dourado frontal
const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(3.06, 0.08, 2.26), goldAccentMat);
frontTrim.position.y = 1.36;
printerGroup.add(frontTrim);

// Bandeja traseira de papel fotográfico
const trayBack = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.1, 0.14), darkTrimMat);
trayBack.position.set(0, 1.85, -0.75);
trayBack.rotation.x = -0.25;
trayBack.castShadow = true;
printerGroup.add(trayBack);

const paperStack = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.95, 0.12),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 })
);
paperStack.position.set(0, 1.88, -0.66);
paperStack.rotation.x = -0.25;
printerGroup.add(paperStack);

// Fenda de ejeção frontal + roletes internos
const slotFrame = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.24, 0.22), darkTrimMat);
slotFrame.position.set(0, 0.72, 1.08);
printerGroup.add(slotFrame);

const rollerGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.72, 20);
rollerGeo.rotateZ(Math.PI / 2);
const rollerTop = new THREE.Mesh(rollerGeo, chromeMat);
rollerTop.position.set(0, 0.77, 1.08);
printerGroup.add(rollerTop);

const rollerBottom = new THREE.Mesh(rollerGeo, chromeMat);
rollerBottom.position.set(0, 0.67, 1.08);
printerGroup.add(rollerBottom);

// Bandeja frontal de saída
const outputLip = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.06, 0.55), chromeMat);
outputLip.position.set(0, 0.56, 1.32);
outputLip.rotation.x = 0.08;
outputLip.receiveShadow = true;
printerGroup.add(outputLip);

// Visor OLED Dinâmico (CanvasTexture)
const oledCanvas = document.createElement('canvas');
oledCanvas.width = 256;
oledCanvas.height = 128;
const oledCtx = oledCanvas.getContext('2d');
const oledTexture = new THREE.CanvasTexture(oledCanvas);

const screenBezel = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.52, 0.08), darkTrimMat);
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

    oledCtx.fillStyle = '#cbd5e1';
    oledCtx.font = 'bold 18px sans-serif';
    oledCtx.fillText(subText, 128, 94);

    oledTexture.needsUpdate = true;
}
updateOled('READY', 'AGUARDANDO LIVE', '#00e5ff');

// LEDs de status e botão físico
const ledStatusMat = new THREE.MeshBasicMaterial({ color: 0x00ff66 });
const ledStatus = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 16), ledStatusMat);
ledStatus.position.set(0.95, 1.6, 0.72);
printerGroup.add(ledStatus);

const powerBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 24), goldAccentMat);
powerBtn.position.set(0.65, 1.6, 0.72);
printerGroup.add(powerBtn);

// --- 5. VARAL 3D ILUMINADO AO FUNDO ---
const lineGroup = new THREE.Group();
lineGroup.position.set(0, 3.15, -2.1);
scene.add(lineGroup);

const poleGeo = new THREE.CylinderGeometry(0.05, 0.05, 3.6, 16);
const leftPole = new THREE.Mesh(poleGeo, darkTrimMat);
leftPole.position.set(-3.4, -1.6, 0);
lineGroup.add(leftPole);

const rightPole = new THREE.Mesh(poleGeo, darkTrimMat);
rightPole.position.set(3.4, -1.6, 0);
lineGroup.add(rightPole);

// Cabo curvado (CatmullRomCurve3)
const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-3.4, 0.15, 0),
    new THREE.Vector3(-1.7, -0.08, 0),
    new THREE.Vector3(0, -0.15, 0),
    new THREE.Vector3(1.7, -0.08, 0),
    new THREE.Vector3(3.4, 0.15, 0)
]);
const ropeGeo = new THREE.TubeGeometry(curve, 48, 0.018, 8, false);
const ropeMat = new THREE.MeshStandardMaterial({ color: 0xffcc44, emissive: 0xff8800, emissiveIntensity: 0.4 });
const ropeMesh = new THREE.Mesh(ropeGeo, ropeMat);
lineGroup.add(ropeMesh);

// Lâmpadas decorativas no varal
for (let i = 1; i <= 9; i++) {
    const t = i / 10;
    const pt = curve.getPoint(t);
    const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 12, 12),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xffd700 : 0xff5500 })
    );
    bulb.position.copy(pt).add(new THREE.Vector3(0, -0.06, 0));
    lineGroup.add(bulb);
}

// --- 6. GERADOR PROCEDURAL DE TEXTURA DA POLAROID ---
function loadImageSafe(url) {
    return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = url;
    });
}

async function createPolaroidTexture(item) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 640;
    const ctx = canvas.getContext('2d');

    // Fundo do papel fotográfico conforme o nível do presente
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

    // Moldura interna escura da foto
    ctx.fillStyle = '#141622';
    ctx.fillRect(36, 36, 440, 440);

    const img = await loadImageSafe(item.foto);
    if (img) {
        ctx.drawImage(img, 36, 36, 440, 440);
    } else {
        ctx.fillStyle = '#2b2f45';
        ctx.fillRect(36, 36, 440, 440);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 120px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(item.nome.slice(1, 3).toUpperCase(), 256, 295);
    }

    // Vinheta sutil na foto
    const vignette = ctx.createRadialGradient(256, 256, 140, 256, 256, 310);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(0,0,0,0.38)');
    ctx.fillStyle = vignette;
    ctx.fillRect(36, 36, 440, 440);

    // Selo no canto inferior direito da foto
    ctx.fillStyle = item.tier === 'vip' ? '#111111' : 'rgba(15, 15, 25, 0.82)';
    ctx.beginPath();
    ctx.roundRect(386, 404, 76, 56, 12);
    ctx.fill();

    ctx.font = '34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(item.badge, 424, 444);

    // Nome do usuário estilo assinatura
    ctx.fillStyle = '#11131c';
    ctx.font = '900 34px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(item.nome, 256, 545, 440);

    // Subtítulo com horário
    const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    ctx.fillStyle = item.tier === 'vip' ? '#4a2e00' : '#555b6e';
    ctx.font = 'bold 20px monospace';
    ctx.fillText(`LIVE SHOT • ${hora}`, 256, 588);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
}

// --- 7. PARTÍCULAS 3D ---
function spawnCelebrationParticles(origin, colorHex, count = 26) {
    const geo = new THREE.OctahedronGeometry(0.06, 0);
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

// --- 8. ÁUDIO PROCEDURAL REALISTA ---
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

    // Motor de passo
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

    // Atrito do papel passando pelos roletes (ruído filtrado)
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

// --- 9. FILA E CICLO DE IMPRESSÃO 3D ---
let activePrintJob = null;

function updateQueueUI() {
    document.getElementById('queue-status').textContent = `Fila: ${queue.length}`;
    document.getElementById('total-printed').textContent = `${totalImpressas} FOTOS`;
}

function enqueuePrint(tier, badge) {
    getAudioContext();
    const nome = `@${nomesExemplo[Math.floor(Math.random() * nomesExemplo.length)]}`;
    const foto = avataresExemplo[Math.floor(Math.random() * avataresExemplo.length)];

    queue.push({ nome, foto, tier, badge });
    updateQueueUI();
    processNextPrint();
}

async function processNextPrint() {
    if (isPrinting || queue.length === 0) return;
    isPrinting = true;
    const item = queue.shift();
    updateQueueUI();

    updateOled('PRINTING', item.nome.slice(0, 14), '#ffb700');
    ledStatusMat.color.setHex(0xff3300);
    slotGlowLight.intensity = 4.5;
    slotGlowLight.color.setHex(item.tier === 'vip' ? 0xffd700 : 0xff8800);

    const texture = await createPolaroidTexture(item);

    // Malha 3D da Polaroid com subdivisões para leve curvatura ao sair
    const cardGeo = new THREE.PlaneGeometry(1.18, 1.48, 1, 12);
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
        ejectEndPos: new THREE.Vector3(0, 0.68, 2.15),
        targetSlotIndex: 0
    };
}

function attachToClothesline(cardMesh, item) {
    // Adiciona prendedor no topo da Polaroid
    const clip = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.24, 0.14),
        goldAccentMat
    );
    clip.position.set(0, 0.74, 0);
    cardMesh.add(clip);

    lineGroup.add(cardMesh);
    linePolaroids.unshift({
        mesh: cardMesh,
        swayOffset: Math.random() * Math.PI * 2
    });

    if (linePolaroids.length > MAX_LINE_PHOTOS) {
        const removed = linePolaroids.pop();
        lineGroup.remove(removed.mesh);
        removed.mesh.geometry.dispose();
        removed.mesh.material.dispose();
    }

    // Reposiciona todas as fotos no varal suavemente
    linePolaroids.forEach((entry, idx) => {
        const t = (idx + 1) / (MAX_LINE_PHOTOS + 1);
        const pt = curve.getPoint(t);
        entry.targetPos = new THREE.Vector3(pt.x, pt.y - 0.62, 0.04);
        entry.mesh.scale.setScalar(0.68);
        entry.mesh.rotation.set(0, 0, 0);
    });
}

// --- 10. LOOP DE ANIMAÇÃO ---
const clock = new THREE.Clock();

function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.getElapsedTime();

    controls.update();

    // Movimento sutil de flutuação da impressora
    printerGroup.position.y = Math.sin(elapsed * 2.2) * 0.015;

    // Atualiza impressão ativa
    if (activePrintJob) {
        const job = activePrintJob;

        if (job.phase === 'ejecting') {
            job.progress += dt / 1.65;
            const t = Math.min(job.progress, 1);
            const ease = 1 - Math.pow(1 - t, 2.2);

            // Gira os roletes enquanto o papel sai
            rollerTop.rotation.x += dt * 14;
            rollerBottom.rotation.x -= dt * 14;

            // Sai gradualmente da fenda (escala Y crescendo + avanço Z)
            job.mesh.scale.set(1, Math.max(0.05, ease), 1);
            job.mesh.position.lerpVectors(job.startPos, job.ejectEndPos, ease);
            job.mesh.position.y += Math.sin(ease * Math.PI) * 0.06;

            if (t >= 1) {
                job.phase = 'flying';
                job.progress = 0;
                job.flyStart = job.mesh.position.clone();

                // Flash e partículas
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

            const destWorld = new THREE.Vector3(-2.6, 2.55, -2.05);
            job.mesh.position.lerpVectors(job.flyStart, destWorld, smooth);
            job.mesh.position.y += Math.sin(t * Math.PI) * 0.85;
            job.mesh.rotation.x = THREE.MathUtils.lerp(-Math.PI * 0.42, 0, smooth);
            job.mesh.rotation.z = Math.sin(t * Math.PI * 2) * 0.25;
            job.mesh.scale.setScalar(THREE.MathUtils.lerp(1, 0.68, smooth));

            if (t >= 1) {
                scene.remove(job.mesh);
                attachToClothesline(job.mesh, job.item);

                totalImpressas++;
                isPrinting = false;
                activePrintJob = null;

                updateOled('READY', `TOTAL: ${totalImpressas}`, '#00e5ff');
                ledStatusMat.color.setHex(0x00ff66);
                slotGlowLight.intensity = 0;
                updateQueueUI();
                processNextPrint();
            }
        }
    }

    // Balanço suave das fotos penduradas no varal 3D
    linePolaroids.forEach((entry) => {
        if (entry.targetPos) {
            entry.mesh.position.lerp(entry.targetPos, dt * 6);
        }
        entry.mesh.rotation.z = Math.sin(elapsed * 2.4 + entry.swayOffset) * 0.06;
    });

    // Atualiza partículas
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

// --- 11. EVENTOS DE INTERFACE E RESPONSIVIDADE ---
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

document.querySelectorAll('.btn-sim').forEach((btn) => {
    btn.addEventListener('click', () => {
        enqueuePrint(btn.dataset.tier, btn.dataset.badge);
    });
});

document.getElementById('toggle-hud').addEventListener('click', () => {
    document.getElementById('controls-panel').classList.toggle('hidden');
});
