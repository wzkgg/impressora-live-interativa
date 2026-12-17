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

// --- 6. IMPRESSORA CENTRALIZADA ---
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
const frontLightBar = new THREE.Mesh(
    new THREE.BoxGeometry(1.55, 0.055, 0.03),
    frontLightBarMat
);
frontLightBar.position.set(0, 0.68, 1.035);
printerGroup.add(frontLightBar);

for (let i = 0; i < 6; i++) {
    const slot = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.032, 0.52),
        matteDarkMat
    );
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
const topGlowStrip = new THREE.Mesh(
    new THREE.BoxGeometry(1.52, 0.025, 0.04),
    topGlowStripMat
);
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

// Visor OLED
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

const goldPowerBtn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.095, 0.05, 24),
    brushedGoldMat
);
goldPowerBtn.position.set(0.72, 1.27, 0.62);
printerGroup.add(goldPowerBtn);

const ledStatusMat = new THREE.MeshBasicMaterial({ color: 0x00ff66 });
const ledStatus = new THREE.Mesh(
    new THREE.SphereGeometry(0.042, 16, 16),
    ledStatusMat
);
ledStatus.position.set(0.98, 1.27, 0.62);
printerGroup.add(ledStatus);

// --- 7. VARAL CENTRALIZADO ---
const lineGroup = new THREE.Group();
lineGroup.position.set(0, 3.85, -1.85);
scene.add(lineGroup);

const poleSpanX = 2.35;
const footBottomLocalY = -3.85;
const poleTopLocalY = 2.05;
const poleHeight = poleTopLocalY - footBottomLocalY;
const poleCenterY = (footBottomLocalY + poleTopLocalY) * 0.5;

[-poleSpanX, poleSpanX].forEach((px) => {
    const poleMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.065, poleHeight, 18),
        new THREE.MeshStandardMaterial({
            color: 0x3a4154,
            roughness: 0.35,
            metalness: 0.75
        })
    );
    poleMesh.position.set(px, poleCenterY, -0.02);
    poleMesh.castShadow = true;
    lineGroup.add(poleMesh);

    const topCap = new THREE.Mesh(
        new THREE.SphereGeometry(0.075, 16, 16),
        brushedGoldMat
    );
    topCap.position.set(px, poleTopLocalY + 0.02, -0.02);
    lineGroup.add(topCap);

    const baseFoot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.3, 0.14, 24),
        matteDarkMat
    );
    baseFoot.position.set(px, footBottomLocalY + 0.07, -0.02);
    baseFoot.receiveShadow = true;
    baseFoot.castShadow = true;
    lineGroup.add(baseFoot);

    const baseRing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.17, 0.07, 24),
        brushedGoldMat
    );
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
        new THREE.MeshStandardMaterial({
            color: 0xffdfa0,
            emissive: 0xffa62b,
            emissiveIntensity: 0.75
        })
    );
    lineGroup.add(tube);

    for (let i = 1; i <= 7; i++) {
        const pt = wireCurve.getPoint(i / 8);
        const bulb = new THREE.Mesh(
            new THREE.SphereGeometry(0.038, 10, 10),
            new THREE.MeshBasicMaterial({
                color: i % 2 === 0 ? 0xfff0b8 : 0xffb347
            })
        );
        bulb.position.copy(pt).add(new THREE.Vector3(0, 0.055, 0.02));
        lineGroup.add(bulb);
    }

    return wireCurve;
}

const topWireCurve = buildClotheslineWire(0.88, -0.02, poleSpanX, 0.11);
const bottomWireCurve = buildClotheslineWire(-0.72, -0.02, poleSpanX, 0.11);
