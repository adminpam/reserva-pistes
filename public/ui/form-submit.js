// Transporte compartido: los errores quedan en su formulario; un éxito navega.
// No se guarda el contenido en storage ni se reintenta automáticamente un POST.
const mounted = new WeakMap();
const fieldErrors = value => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).flatMap(([key, messages]) => {
        const first = Array.isArray(messages) ? messages[0] : messages;
        return typeof first === 'string' ? [[key, [first]]] : [];
    }));
};

export function mountFormSubmit(doc, validation, env = doc.defaultView) {
    if (!env?.fetch || !env.FormData || !env.AbortController || mounted.has(doc)) return mounted.get(doc) || null;
    const pending = new Map(), snapshots = new WeakMap();
    const buttons = form => [...form.elements].filter(field => /^(BUTTON|INPUT)$/.test(field.tagName) && ['submit','image'].includes(field.type));
    const snapshot = form => buttons(form).map(button => ({button, disabled:button.disabled, text:button.textContent, html:button.innerHTML, className:button.className}));
    const capture = event => {
        if (!validation.states.has(event.target)) return;
        if (pending.has(event.target)) {event.preventDefault(); event.stopImmediatePropagation(); return;}
        snapshots.set(event.target, snapshot(event.target));
    };
    const restoreUi = form => {
        for (const item of snapshots.get(form) || []) {
            item.button.disabled = item.disabled;
            if (typeof item.html === 'string') item.button.innerHTML = item.html;
            else item.button.textContent = item.text;
            item.button.className = item.className;
        }
        form.removeAttribute('aria-busy');
        pending.delete(form);
    };
    const failed = (form, errors) => {
        restoreUi(form);
        // El pago debe recuperar también su estado interno y respetar la caducidad.
        form.dispatchEvent(new env.Event('rp:submission-failed'));
        validation.showErrors(form, errors);
    };
    const requestFor = (form, submitter) => {
        if (!validation.states.has(form)) return null;
        const target = submitter?.getAttribute('formtarget') || form.target;
        if (target && target !== '_self') return null;
        const method = (submitter?.getAttribute('formmethod') || form.method || 'get').toLowerCase();
        if (!['get','post'].includes(method)) return null;
        let url;
        try {url = new URL(submitter?.getAttribute('formaction') || form.action, doc.baseURI);} catch {return null;}
        return url.origin === env.location.origin ? {url, method} : null;
    };
    const send = async event => {
        if (event.defaultPrevented) return;
        const form = event.target, submitter = event.submitter;
        const request = requestFor(form, submitter);
        if (!request) return;
        const {url, method} = request;
        event.preventDefault();
        if (pending.has(form)) return;
        let body;
        try {
            body = new env.FormData(form);
            if (submitter?.name) body.append(submitter.name, submitter.value);
            if (method === 'get') {
                const query = new URLSearchParams();
                for (const [key, value] of body) {
                    if (typeof value !== 'string') throw Error('Archivo en consulta GET');
                    query.append(key, value);
                }
                url.search = query.toString();
            }
        } catch {failed(form, {_form:['No se pudo preparar el formulario. Revisa los datos e inténtalo de nuevo.']}); return;}
        const controller = new env.AbortController();
        const restore = [...form.elements].map(field => ({field, disabled:field.disabled}));
        // El FormData ya está creado: bloquear los controles no cambia la petición.
        for (const {field} of restore) field.disabled = true;
        form.setAttribute('aria-busy','true');
        pending.set(form, controller);
        const timeout = env.setTimeout(() => controller.abort(), 25000);
        let error = null, destination = null;
        try {
            const response = await env.fetch(url.href, {
                method:method.toUpperCase(), credentials:'same-origin', cache:'no-store',
                headers:{Accept:'application/json','X-Requested-With':'XMLHttpRequest','X-Reserva-Pistes-Form':'1'},
                ...(method === 'get' ? {} : {body}), signal:controller.signal,
            });
            const json = (response.headers.get('Content-Type') || '').includes('application/json');
            const payload = json ? await response.json() : null;
            if (response.status === 422) {
                error = fieldErrors(payload?.errors);
                if (!Object.keys(error).length) error = {_form:['Revisa los datos del formulario.']};
            } else if (!response.ok) {
                error = {_form:[response.status === 419 ? 'La sesión ha caducado. Abre otra pestaña para volver a entrar antes de intentarlo de nuevo.' : response.status === 401 ? 'Vuelve a iniciar sesión antes de continuar.' : response.status === 403 ? 'No tienes permiso para realizar esta acción.' : response.status === 429 ? 'Demasiados intentos. Espera un momento antes de volver a probar.' : 'No se pudo confirmar la operación. Comprueba su estado antes de repetirla.']};
            } else if (typeof payload?.redirect === 'string') {
                destination = new URL(payload.redirect, doc.baseURI);
            } else if (method === 'get' && !json) {
                // Las búsquedas sin errores sí abren la página de resultados.
                destination = url;
            } else {
                error = {_form:['No se pudo confirmar la operación. Comprueba su estado antes de repetirla.']};
            }
            if (destination && destination.origin !== env.location.origin) {
                destination = null;
                error = {_form:['El destino recibido no pertenece a esta aplicación.']};
            }
        } catch {
            error = {_form:['No hemos podido confirmar la respuesta. Tus datos siguen aquí; comprueba el estado de la operación antes de repetirla.']};
        } finally {
            env.clearTimeout(timeout);
            for (const {field, disabled} of restore) field.disabled = disabled;
        }
        if (error) failed(form, error);
        else if (destination) {
            restoreUi(form);
            env.location.assign(destination.href);
        }
    };
    doc.addEventListener('submit', capture, true);
    // Después de los manejadores del propio formulario y de las confirmaciones.
    // Los filtros guardados y otras acciones locales que cancelan el envío quedan fuera.
    doc.addEventListener('submit', send);
    const binding = {pending, send, canHandle:(form, submitter) => Boolean(requestFor(form, submitter))}; mounted.set(doc,binding); return binding;
}
