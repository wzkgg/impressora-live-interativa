        } else {
            const bIdx = idx - topCount;
            const ratio = bottomCount === 1 ? 0.5 : bIdx / (bottomCount - 1);
            const t = 0.22 + ratio * 0.56;
            const pt = bottomWireCurve.getPoint(t);
            entry.targetPos = new THREE.Vector3(pt.x, pt.y - 0.58 * cardScale, pt.z + 0.05);
            entry.mesh.scale.setScalar(cardScale);
        }
        entry.targetYaw = (idx % 2 === 0 ? -1 : 1) * (0.04 + (idx % 3) * 0.015);
    });
}

function attachPolaroidToLine(mesh, item) {
    if (linePolaroids.length >= MAX_LINE_PHOTOS) {
        const oldest = linePolaroids.shift();
        if (oldest?.mesh) {
            scene.remove(oldest.mesh);
            oldest.mesh.geometry?.dispose();
            if (Array.isArray(oldest.mesh.material)) {
                oldest.mesh.material.forEach((m) => m.map?.dispose());
                oldest.mesh.material.forEach((m) => m.dispose());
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

// --- 12. CONTROLES DE UI, MODO DEMO E CONEXÃO WEBSOCKET ---
function isHostUsername(name) {
    const hostRaw = localStorage.getItem('live_printer_target_user') || '';
    const hostClean = String(hostRaw).replace(/^@+/, '').trim().toLowerCase();
    const userClean = String(name || '').replace(/^@+/, '').trim().toLowerCase();
    return Boolean(hostClean && userClean && hostClean === userClean);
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

    // Nunca imprime o dono da live nem eventos sem foto/usuário real
    if (!username || isHostUsername(username)) return;
    if (!avatar || typeof avatar !== 'string') return;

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

        ws.addEventListener('error', () => {
            // close dispara reconexão
        });

        return ws;
    } catch {
        socketReconnectTimer = setTimeout(() => connectSocket(url), 3000);
        return null;
    }
}

// Botões de disparo manual (teste)
document.querySelectorAll('.btn-sim').forEach((btn) => {
    btn.addEventListener('click', () => {
        const tier = btn.dataset.tier || 'standard';
        const badge = btn.dataset.badge || '💬';
        const nome = nomesExemplo[Math.floor(Math.random() * nomesExemplo.length)];
        const foto = avataresExemplo[Math.floor(Math.random() * avataresExemplo.length)];
        enqueuePrint(tier, badge, nome, foto);
    });
});

// Botão Demo (🤖)
const demoBtnEl = document.getElementById('toggle-demo');
if (demoBtnEl) {
    demoBtnEl.addEventListener('click', () => {
        setDemoMode(!isDemoMode);
    });
}

// Botão Pausar (⏸️)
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

// Botão Esconder HUD (👁️)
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

// Garante que inicia em modo real (sem demo automático)
setDemoMode(false);

// --- 13. LOOP PRINCIPAL DE ANIMAÇÃO ---
const clock = new THREE.Clock();

function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.getElapsedTime();

    // Lâmpadas de vibe respirando suavemente
    for (let i = 0; i < vibeBulbs.length; i++) {
        const b = vibeBulbs[i];
        const pulse = 0.85 + 0.15 * Math.sin(elapsed * b.speed + b.phase);
        b.halo.material.opacity = 0.54 * pulse;
        b.halo.scale.setScalar(1.12 * pulse);
    }

    // Poeira/luz ambiente flutuando
    for (let i = 0; i < ambientMotes.length; i++) {
        const m = ambientMotes[i];
        m.position.y = m.userData.baseY + Math.sin(elapsed * m.userData.speed + m.userData.phase) * 0.18;
    }

    // Animação da Polaroid saindo e indo para o varal
    if (activePrintJob) {
        if (activePrintJob.phase === 'ejecting') {
            activePrintJob.progress += dt / 1.45;
            const t = Math.min(activePrintJob.progress, 1);
            const ease = 1 - Math.pow(1 - t, 3);
            activePrintJob.mesh.position.lerpVectors(
                activePrintJob.startPos,
                activePrintJob.ejectEndPos,
                ease
            );
            activePrintJob.mesh.rotation.x = -0.12 * (1 - ease);

            if (t >= 1) {
                activePrintJob.phase = 'flying';
                activePrintJob.progress = 0;
                activePrintJob.flyStartPos = activePrintJob.mesh.position.clone();
                activePrintJob.flyTargetPos = new THREE.Vector3(0, 3.85, -1.80);
            }
        } else if (activePrintJob.phase === 'flying') {
            activePrintJob.progress += dt / 0.85;
            const t = Math.min(activePrintJob.progress, 1);
            const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
            activePrintJob.mesh.position.lerpVectors(
                activePrintJob.flyStartPos,
                activePrintJob.flyTargetPos,
                ease
            );
            activePrintJob.mesh.position.y += Math.sin(t * Math.PI) * 0.35;
            activePrintJob.mesh.scale.setScalar(1 - 0.18 * ease);

            if (t >= 1) {
                finalizePrintJob(activePrintJob);
            }
        }
    }

    // Balanço suave das Polaroids no varal
    for (let i = 0; i < linePolaroids.length; i++) {
        const entry = linePolaroids[i];
        if (entry.targetPos) {
            entry.mesh.position.lerp(entry.targetPos, Math.min(1, dt * 6));
        }
        entry.mesh.rotation.z = Math.sin(elapsed * 1.8 + entry.swayPhase) * 0.045;
        entry.mesh.rotation.y = entry.targetYaw || 0;
    }

    // Partículas de celebração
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

// --- 14. REDIMENSIONAMENTO RESPONSIVO ---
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
