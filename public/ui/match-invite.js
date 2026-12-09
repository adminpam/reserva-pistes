import { QRCode, correction } from './vendor/qrcode.js';

export function makeQr(url) {
    const code = new QRCode(-1, correction.M);
    code.addData(url);
    code.make();
    return code;
}

function drawQr(url, doc = document) {
    const code = makeQr(url);
    const size = code.getModuleCount();
    const canvas = doc.createElement('canvas');
    canvas.width = canvas.height = (size + 8) * 4;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Código QR del enlace de invitación');
    const context = canvas.getContext('2d');
    context.fillStyle = 'white';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = 'black';
    for (let row = 0; row < size; row++) {
        for (let col = 0; col < size; col++) {
            if (code.isDark(row, col)) context.fillRect((col + 4) * 4, (row + 4) * 4, 4, 4);
        }
    }
    return canvas;
}

// details sigue siendo nativo sin Web Animations o con movimiento reducido.
export function enhanceInviteDisclosure(panel, {onOpen = () => {}, reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false} = {}) {
    const summary = panel.querySelector('summary');
    const body = panel.querySelector('[data-invite-body]');
    if (!summary || !body) return;
    let animation = null;
    let targetOpen = panel.open;
    const finish = open => {
        panel.open = open;
        panel.style.height = '';
        panel.style.overflow = '';
    };
    summary.addEventListener('click', event => {
        // El enlace, los botones y el QR nunca interceptan el summary.
        if (typeof panel.animate !== 'function') return;
        event.preventDefault();
        const start = panel.getBoundingClientRect().height;
        targetOpen = animation ? !targetOpen : !panel.open;
        if (animation) {animation.onfinish = null; animation.cancel(); animation = null;}
        if (reducedMotion()) {
            if (targetOpen) onOpen();
            finish(targetOpen);
            return;
        }
        panel.style.height = `${start}px`;
        panel.style.overflow = 'hidden';
        panel.open = true;
        // Dibujar antes de medir evita una segunda expansión brusca al llegar el QR.
        if (targetOpen) onOpen();
        const border = panel.offsetHeight - panel.clientHeight;
        const end = summary.getBoundingClientRect().height + (targetOpen ? body.getBoundingClientRect().height : 0) + border;
        try {
            animation = panel.animate([{height:`${start}px`}, {height:`${end}px`}], {duration:260, easing:'cubic-bezier(.22,.7,.25,1)'});
            const current = animation;
            current.onfinish = () => {
                if (animation !== current) return;
                animation = null;
                finish(targetOpen);
            };
        } catch {animation = null; finish(targetOpen);}
    });
}

export function enhanceInvites(root = document) {
    for (const panel of root.querySelectorAll('[data-match-invite]')) {
        if (panel.dataset.inviteEnhanced === 'true') continue;
        panel.dataset.inviteEnhanced = 'true';
        const input = panel.querySelector('[data-invite-url]');
        const button = panel.querySelector('[data-invite-copy]');
        const status = panel.querySelector('[data-invite-status]');
        const qr = panel.querySelector('[data-invite-qr]');
        button.hidden = false;
        button.addEventListener('click', async () => {
            try {
                await navigator.clipboard.writeText(input.value);
                status.textContent = 'Enlace copiado.';
            } catch {
                input.focus();
                input.select();
                status.textContent = 'Enlace seleccionado. Cópialo con tu dispositivo.';
            }
        });
        const ensureQr = () => {
            if (qr.childElementCount) return;
            try {
                qr.append(drawQr(input.value, panel.ownerDocument));
            } catch {
                qr.textContent = 'No se pudo generar el QR. Puedes compartir el enlace.';
            }
        };
        enhanceInviteDisclosure(panel, {onOpen:ensureQr});
        panel.addEventListener('toggle', () => {if (panel.open) ensureQr();});
        if (panel.open) ensureQr();
    }
}
if (typeof document !== 'undefined') enhanceInvites(document);
