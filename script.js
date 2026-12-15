const nomesExemplo = [
    "Pedro_Live", "Mariana.Silva", "Gamer_BR", "Lucas_01", "Ana_Paula",
    "Danilo_King", "Renata_Games", "Thiago_Menezes", "Bia_Flores", "Arthur_CR",
    "Bruna_Tiktok", "Caique_Live", "Karol_Show", "Felipe_Z", "Camila_M"
];

const avataresExemplo = [
    "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=150&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=150&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80",
    "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80"
];

let totalImpressas = 0;
let isPrinting = false;
let audioCtx = null;
const queue = [];

function getAudioContext() {
    if (!audioCtx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) {
            audioCtx = new AudioContextClass();
        }
    }
    if (audioCtx && audioCtx.state === "suspended") {
        audioCtx.resume();
    }
    return audioCtx;
}

function playPrinterSound() {
    const ctx = getAudioContext();
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();

    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(140, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(320, ctx.currentTime + 1.2);

    lfo.frequency.value = 25;
    lfoGain.gain.value = 50;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 1.5);

    osc.connect(gain);
    gain.connect(ctx.destination);

    lfo.start();
    osc.start();
    lfo.stop(ctx.currentTime + 1.5);
    osc.stop(ctx.currentTime + 1.5);
}

function playFlashSound() {
    const ctx = getAudioContext();
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(1200, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(150, ctx.currentTime + 0.3);

    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    osc.stop(ctx.currentTime + 0.3);
}

function simularImpressao(tipo, badge) {
    getAudioContext();
    const nomeAleatorio = nomesExemplo[Math.floor(Math.random() * nomesExemplo.length)];
    const fotoAleatoria = avataresExemplo[Math.floor(Math.random() * avataresExemplo.length)];

    queue.push({
        nome: `@${nomeAleatorio}`,
        foto: fotoAleatoria,
        badge,
        tipo
    });

    processQueue();
}

function processQueue() {
    if (isPrinting || queue.length === 0) return;
    isPrinting = true;

    const current = queue.shift();
    const pPhoto = document.getElementById("printing-photo");
    const cPhoto = document.getElementById("current-photo");
    const cName = document.getElementById("current-name");
    const screenText = document.getElementById("screen-text");
    const led = document.getElementById("led-indicator");
    const glow = document.getElementById("slot-glow");
    const flash = document.getElementById("flash");

    cPhoto.src = current.foto;
    cName.textContent = current.nome;
    screenText.textContent = "PRINTING...";
    led.classList.add("working");
    glow.classList.add("printing");

    playPrinterSound();

    pPhoto.style.animation = "print-out 1.5s forwards ease-in-out";

    setTimeout(() => {
        flash.classList.add("active");
        playFlashSound();
        setTimeout(() => flash.classList.remove("active"), 150);

        const randomX = `${Math.floor(Math.random() * 200 - 100)}px`;
        pPhoto.style.setProperty("--fly-x", randomX);
        pPhoto.style.animation = "fly-to-line 0.8s forwards ease-in-out";

        setTimeout(() => {
            adicionarAoVaral(current);

            pPhoto.style.animation = "";
            pPhoto.style.transform = "translateY(-20px) scale(0.1)";
            pPhoto.style.opacity = "0";
            screenText.textContent = "READY";
            led.classList.remove("working");
            glow.classList.remove("printing");

            totalImpressas++;
            document.getElementById("total-printed").textContent = `Impressas: ${totalImpressas}`;

            isPrinting = false;
            processQueue();
        }, 800);
    }, 1600);
}

function adicionarAoVaral(item) {
    const gallery = document.getElementById("gallery");
    const polaroid = document.createElement("div");
    polaroid.className = "polaroid";

    const img = document.createElement("img");
    img.className = "polaroid-img";
    img.src = item.foto;
    img.alt = item.nome;

    const name = document.createElement("div");
    name.className = "polaroid-name";
    name.textContent = item.nome;

    const badge = document.createElement("div");
    badge.className = "polaroid-badge";
    badge.textContent = item.badge;

    polaroid.append(img, name, badge);
    gallery.prepend(polaroid);

    if (gallery.children.length > 15) {
        gallery.removeChild(gallery.lastChild);
    }

    gallery.scrollLeft = 0;
}

document.querySelectorAll(".btn-sim").forEach((button) => {
    button.addEventListener("click", () => {
        simularImpressao(button.dataset.tipo, button.dataset.badge);
    });
});
