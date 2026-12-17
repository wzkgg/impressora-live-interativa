const STORAGE_HANDLE_KEY = 'tiktok_live_target_handle';
const STORAGE_HIDDEN_KEY = 'tiktok_live_control_hidden';
const STORAGE_OPEN_KEY = 'tiktok_live_control_open';

const drawerEl = document.getElementById('live-control-menu');
const toggleMenuBtn = document.getElementById('toggle-live-menu');
const closeMenuBtn = document.getElementById('close-live-menu');
const hideControlBtn = document.getElementById('hide-live-control-btn');
const restoreControlBtn = document.getElementById('restore-live-control-btn');
const handleInput = document.getElementById('tiktok-handle-input');
const connectBtn = document.getElementById('connect-tiktok-btn');
const feedbackEl = document.getElementById('live-target-feedback');
const menuPauseBtn = document.getElementById('menu-pause-btn');
const clearQueueBtn = document.getElementById('clear-queue-btn');
const togglePauseBtn = document.getElementById('toggle-pause');
const toggleHudBtn = document.getElementById('toggle-hud');

function normalizarHandle(valor) {
    return String(valor || '').replace(/^@+/, '').trim();
}

function setStatus(texto) {
    if (feedbackEl) feedbackEl.textContent = texto;
}

function setPermanentlyHidden(hidden) {
    localStorage.setItem(STORAGE_HIDDEN_KEY, hidden ? '1' : '0');
    drawerEl?.classList.toggle('is-hidden-permanently', hidden);
    restoreControlBtn?.classList.toggle('is-visible', hidden);
    if (toggleMenuBtn) {
        toggleMenuBtn.style.display = hidden ? 'none' : '';
    }
}

function setDrawerOpen(open) {
    if (!drawerEl || drawerEl.classList.contains('is-hidden-permanently')) return;
    localStorage.setItem(STORAGE_OPEN_KEY, open ? '1' : '0');
    drawerEl.classList.toggle('is-closed', !open);
    toggleMenuBtn?.classList.toggle('is-open', open);
    if (open && handleInput) {
        setTimeout(() => handleInput.focus(), 30);
    }
}

function enviarParaLeitor(payload) {
    if (typeof window.enviarComandoLive === 'function') {
        return Boolean(window.enviarComandoLive(payload));
    }
    if (window.ws && window.ws.readyState === WebSocket.OPEN) {
        window.ws.send(JSON.stringify(payload));
        return true;
    }
    return false;
}

function aplicarHandle() {
    if (!handleInput) return;
    const limpo = normalizarHandle(handleInput.value);
    if (!limpo) {
        setStatus('Digite um @ antes de aplicar.');
        handleInput.focus();
        return;
    }

    handleInput.value = `@${limpo}`;
    localStorage.setItem(STORAGE_HANDLE_KEY, limpo);

    const enviado = enviarParaLeitor({
        type: 'SET_TARGET_USER',
        username: limpo
    });

    setStatus(
        enviado
            ? `Alvo @${limpo} enviado ao leitor.`
            : `Alvo @${limpo} salvo.`
    );
}

const handleSalvo = normalizarHandle(localStorage.getItem(STORAGE_HANDLE_KEY) || '');
if (handleSalvo && handleInput) {
    handleInput.value = `@${handleSalvo}`;
    setStatus(`Salvo: @${handleSalvo}`);
}

const escondido = localStorage.getItem(STORAGE_HIDDEN_KEY) === '1';
setPermanentlyHidden(escondido);

// Por padrão abre o painel na primeira vez para você já ver o campo do @
const salvoAberto = localStorage.getItem(STORAGE_OPEN_KEY);
setDrawerOpen(salvoAberto === null ? true : salvoAberto === '1');

toggleMenuBtn?.addEventListener('click', () => {
    const estaFechado = drawerEl?.classList.contains('is-closed');
    setDrawerOpen(Boolean(estaFechado));
});

closeMenuBtn?.addEventListener('click', () => setDrawerOpen(false));
hideControlBtn?.addEventListener('click', () => setPermanentlyHidden(true));
restoreControlBtn?.addEventListener('click', () => {
    setPermanentlyHidden(false);
    setDrawerOpen(true);
});

connectBtn?.addEventListener('click', aplicarHandle);
handleInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        e.preventDefault();
        aplicarHandle();
    }
});

menuPauseBtn?.addEventListener('click', () => {
    togglePauseBtn?.click();
});

clearQueueBtn?.addEventListener('click', () => {
    if (Array.isArray(window.printQueue)) {
        window.printQueue.length = 0;
    }
    enviarParaLeitor({ type: 'CLEAR_QUEUE' });
    const queueEl = document.getElementById('queue-status');
    if (queueEl) queueEl.textContent = 'Fila: 0';
    setStatus('Fila limpa.');
});

toggleHudBtn?.addEventListener('click', () => {
    document.body.classList.toggle('hud-hidden');
});
