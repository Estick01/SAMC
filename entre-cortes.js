// Entre Cortes — episodios, reproductor, pasos y postulación por WhatsApp.

const WHATSAPP_NUMBER = '573173054836';
const FALLBACK_COVERS = [
    'img/entre-cortes/silla-noche.jpg',
    'img/entre-cortes/conversacion.jpg',
    'img/entre-cortes/invitado.jpg',
    'img/entre-cortes/perfil.jpg',
];

const PLATFORM_LABELS = {
    youtube: { name: 'YouTube', icon: 'i-youtube' },
    tiktok: { name: 'TikTok', icon: 'i-tiktok' },
    instagram: { name: 'Instagram', icon: 'i-instagram' },
    facebook: { name: 'Facebook', icon: 'i-facebook' },
    other: { name: 'Ver episodio', icon: 'i-play' },
};

// ---------- LINK PARSING ----------
// Returns { platform, embed, vertical, thumb } for a pasted link, or null if it is not a valid URL.
function parseEpisodeLink(raw) {
    let url;
    try {
        url = new URL(String(raw).trim());
    } catch {
        return null;
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;

    const host = url.hostname.replace(/^www\.|^m\./, '');
    const path = url.pathname;

    if (host === 'youtu.be' || host.endsWith('youtube.com')) {
        const shorts = path.match(/^\/shorts\/([\w-]{6,})/);
        const id = host === 'youtu.be'
            ? path.slice(1).split('/')[0]
            : shorts?.[1] || url.searchParams.get('v') || path.match(/^\/(?:embed|live)\/([\w-]{6,})/)?.[1];
        if (!id || !/^[\w-]{6,}$/.test(id)) return { platform: 'youtube', embed: null };
        return {
            platform: 'youtube',
            embed: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`,
            vertical: Boolean(shorts),
            thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        };
    }

    if (host.endsWith('tiktok.com')) {
        const id = path.match(/\/video\/(\d+)/)?.[1];
        return { platform: 'tiktok', embed: id ? `https://www.tiktok.com/embed/v2/${id}` : null, vertical: true };
    }

    if (host.endsWith('instagram.com')) {
        const match = path.match(/^\/(reel|reels|p|tv)\/([\w-]+)/);
        const kind = match?.[1] === 'reels' ? 'reel' : match?.[1];
        return {
            platform: 'instagram',
            embed: match ? `https://www.instagram.com/${kind}/${match[2]}/embed` : null,
            vertical: true,
        };
    }

    if (host.endsWith('facebook.com') || host === 'fb.watch') {
        return {
            platform: 'facebook',
            embed: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url.href)}&show_text=false`,
            vertical: /\/reel\//.test(path),
        };
    }

    return { platform: 'other', embed: null };
}

// ---------- EPISODES ----------
function svgIcon(id, extraClass = '') {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', `icon ${extraClass}`.trim());
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', `#${id}`);
    svg.append(use);
    return svg;
}

function textSpan(className, text) {
    const span = document.createElement('span');
    span.className = className;
    span.textContent = text;
    return span;
}

function buildEpisodeCard(episode, index, onPlay) {
    const info = parseEpisodeLink(episode.enlace);
    if (!info) {
        console.warn('[Entre Cortes] Enlace no válido, episodio omitido:', episode);
        return null;
    }

    const playable = Boolean(info.embed);
    const card = document.createElement(playable ? 'button' : 'a');
    card.className = 'ec-card';
    if (playable) {
        card.type = 'button';
    } else {
        card.href = episode.enlace;
        card.target = '_blank';
        card.rel = 'noopener';
    }

    const guest = String(episode.invitado || 'Invitado').trim();
    const topic = String(episode.tema || '').trim();
    const platform = PLATFORM_LABELS[info.platform];
    card.setAttribute('aria-label', `${playable ? 'Ver' : 'Abrir'} episodio con ${guest}${topic ? `: ${topic}` : ''} (${platform.name})`);

    const img = document.createElement('img');
    img.src = episode.portada || info.thumb || FALLBACK_COVERS[index % FALLBACK_COVERS.length];
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.addEventListener('error', () => {
        img.src = FALLBACK_COVERS[index % FALLBACK_COVERS.length];
    }, { once: true });

    const chip = document.createElement('span');
    chip.className = 'ec-card__platform';
    chip.append(svgIcon(platform.icon), document.createTextNode(platform.name));

    const body = document.createElement('span');
    body.className = 'ec-card__body';
    const text = document.createElement('span');
    text.append(textSpan('ec-card__guest', guest));
    if (topic) text.append(textSpan('ec-card__topic', topic));
    const arrow = document.createElement('span');
    arrow.className = 'ec-card__arrow';
    arrow.append(svgIcon(playable ? 'i-play' : 'i-arrow-right', playable ? 'icon--fill' : ''));
    body.append(text, arrow);

    const blur = document.createElement('span');
    blur.className = 'ec-card__blur';
    blur.setAttribute('aria-hidden', 'true');

    card.append(img, blur, chip, body);
    if (playable) card.addEventListener('click', () => onPlay({ ...info, guest, topic, href: episode.enlace }));
    return card;
}

function initEpisodes(player) {
    const grid = document.querySelector('[data-episodes]');
    const empty = document.querySelector('[data-episodes-empty]');
    if (!grid || !empty) return;

    const list = Array.isArray(window.ENTRE_CORTES_EPISODIOS) ? window.ENTRE_CORTES_EPISODIOS : [];
    const cards = list
        .filter(item => item && item.enlace)
        .map((item, i) => buildEpisodeCard(item, i, player.open))
        .filter(Boolean);

    grid.replaceChildren(...cards);
    empty.hidden = cards.length > 0;
}

// ---------- PLAYER (native <dialog>) ----------
function initPlayer() {
    const dialog = document.getElementById('episodePlayer');
    const noop = { open: () => {} };
    if (!dialog || typeof dialog.showModal !== 'function') return noop;

    const frame = dialog.querySelector('[data-player-frame]');
    const title = dialog.querySelector('#playerTitle');
    const outLink = dialog.querySelector('[data-player-link]');

    const close = () => dialog.open && dialog.close();
    dialog.addEventListener('close', () => frame.replaceChildren());
    dialog.querySelector('[data-player-close]').addEventListener('click', close);
    dialog.addEventListener('click', (e) => { if (e.target === dialog) close(); });

    return {
        open({ embed, vertical, guest, topic, href, platform }) {
            const iframe = document.createElement('iframe');
            iframe.src = embed;
            iframe.title = `Episodio con ${guest}`;
            iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
            iframe.allowFullscreen = true;
            iframe.referrerPolicy = 'strict-origin-when-cross-origin';
            frame.classList.toggle('is-vertical', Boolean(vertical));
            frame.replaceChildren(iframe);
            title.textContent = topic ? `${guest} · ${topic}` : guest;
            outLink.href = href;
            outLink.firstChild.textContent = `Abrir en ${PLATFORM_LABELS[platform].name} `;
            dialog.showModal();
        },
    };
}

// ---------- STEPS SELECTOR ----------
function initSelector() {
    const list = document.querySelector('[data-selector]');
    if (!list) return;
    const items = [...list.querySelectorAll('.ec-selector__item')];
    const hoverOpens = window.matchMedia('(hover: hover) and (pointer: fine) and (min-width: 901px)');

    const openItem = (target) => {
        items.forEach(item => {
            const open = item === target;
            item.classList.toggle('is-open', open);
            item.querySelector('.ec-selector__btn').setAttribute('aria-expanded', String(open));
        });
    };

    items.forEach(item => {
        const btn = item.querySelector('.ec-selector__btn');
        btn.addEventListener('click', () => openItem(item));
        btn.addEventListener('focus', () => openItem(item));
        item.addEventListener('pointerenter', () => { if (hoverOpens.matches) openItem(item); });
    });
}

// ---------- WHO: CARD FAN ----------
// The deck opens into a fan once, when it first comes into view.
function initFan() {
    const fan = document.querySelector('[data-fan]');
    if (!fan) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || !('IntersectionObserver' in window)) {
        fan.classList.add('is-open');
        return;
    }
    const observer = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        fan.classList.add('is-open');
        observer.disconnect();
    }, { threshold: 0.35 });
    observer.observe(fan);
}

// ---------- REC TIMECODE ----------
function initTimecode() {
    const out = document.querySelector('[data-timecode]');
    if (!out) return;
    const start = performance.now();
    const pad = (n) => String(n).padStart(2, '0');
    const tick = () => {
        const total = Math.floor((performance.now() - start) / 1000);
        out.textContent = `${pad(Math.floor(total / 3600))}:${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`;
    };
    tick();
    setInterval(tick, 1000);
}

// ---------- APPLICATION FORM → WHATSAPP ----------
const FORM_RULES = {
    nombre: { min: 2, message: 'Escribe tu nombre para saber cómo llamarte.' },
    oficio: { min: 3, message: 'Cuéntanos a qué te dedicas, aunque sea en una línea.' },
    historia: { min: 15, message: 'Escribe al menos una o dos frases sobre lo que te gustaría contar.' },
};

function setFieldError(form, name, message) {
    const input = form.elements[name];
    const field = input.closest('.ec-field');
    const error = field.querySelector('.ec-field__error');
    field.classList.toggle('has-error', Boolean(message));
    input.setAttribute('aria-invalid', String(Boolean(message)));
    error.textContent = message;
}

function validateForm(form) {
    const values = Object.fromEntries(
        ['nombre', 'oficio', 'historia', 'redes'].map(name => [name, form.elements[name].value.trim()]),
    );
    const invalid = Object.entries(FORM_RULES)
        .filter(([name, rule]) => values[name].length < rule.min)
        .map(([name]) => name);

    Object.entries(FORM_RULES).forEach(([name, rule]) => {
        setFieldError(form, name, invalid.includes(name) ? rule.message : '');
    });
    return { values, invalid };
}

function buildWhatsappMessage({ nombre, oficio, historia, redes }) {
    const lines = [
        'Hola Santi, quiero postularme para Entre Cortes.',
        '',
        `Nombre: ${nombre}`,
        `A qué me dedico: ${oficio}`,
        `De qué me gustaría conversar: ${historia}`,
    ];
    if (redes) lines.push(`Redes: ${redes}`);
    return lines.join('\n');
}

function initApplyForm() {
    const form = document.getElementById('applyForm');
    if (!form) return;
    const status = form.querySelector('[data-form-status]');

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const { values, invalid } = validateForm(form);
        if (invalid.length) {
            form.elements[invalid[0]].focus();
            status.textContent = '';
            return;
        }
        const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(buildWhatsappMessage(values))}`;
        // window.open with 'noopener' always returns null, so cut the opener by hand
        const win = window.open(url, '_blank');
        if (win) win.opener = null;
        status.textContent = win
            ? 'Listo: se abrió WhatsApp con tu mensaje. Solo falta tocar Enviar.'
            : 'Tu navegador bloqueó la ventana. Abriendo WhatsApp aquí mismo…';
        if (!win) window.location.href = url;
    });

    // Clear a field's error as soon as it becomes valid
    form.addEventListener('input', (e) => {
        const rule = FORM_RULES[e.target.name];
        if (rule && e.target.value.trim().length >= rule.min) setFieldError(form, e.target.name, '');
    });
}

document.addEventListener('DOMContentLoaded', () => {
    const player = initPlayer();
    initEpisodes(player);
    initSelector();
    initFan();
    initTimecode();
    initApplyForm();
});
