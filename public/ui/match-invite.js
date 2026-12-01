import { QRCode, correction } from './vendor/qrcode.js';

export function makeQr(url) {
    const code = new QRCode(-1, correction.M);
    code.addData(url);
    code.make();
    return code;
}

function drawQr(url) {
    const code = makeQr(url);
    const size = code.getModuleCount();
    const canvas = document.createElement('canvas');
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

if (typeof document !== 'undefined') {
    for (const panel of document.querySelectorAll('[data-match-invite]')) {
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
        panel.addEventListener('toggle', () => {
            if (!panel.open || qr.childElementCount) return;
            try {
                qr.append(drawQr(input.value));
            } catch {
                qr.textContent = 'No se pudo generar el QR. Puedes compartir el enlace.';
            }
        });
    }
}
