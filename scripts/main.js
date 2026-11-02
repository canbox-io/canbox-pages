// 站点通用交互：平滑滚动、导航滚动态、截图 Lightbox、语言切换

// 平滑滚动（吸顶导航的留白由 CSS scroll-margin-top 处理）
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', function (e) {
        const href = this.getAttribute('href');
        if (href.length <= 1) return;
        const target = document.querySelector(href);
        if (!target) return;
        e.preventDefault();
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
});

// 导航栏滚动态
const header = document.querySelector('.header');

function updateHeaderState() {
    if (!header) return;
    header.classList.toggle('scrolled', window.scrollY > 8);
}

window.addEventListener('scroll', updateHeaderState, { passive: true });
updateHeaderState();

// ========== 截图墙 Lightbox ==========
function initLightbox() {
    const lightbox = document.getElementById('lightbox');
    const lightboxImg = document.getElementById('lightbox-img');
    const lightboxCaption = document.getElementById('lightbox-caption');
    const shots = document.querySelectorAll('.shot');

    if (!lightbox || !lightboxImg || !lightboxCaption || shots.length === 0) return;

    shots.forEach(shot => {
        shot.addEventListener('click', () => {
            const img = shot.querySelector('img');
            const caption = shot.querySelector('.shot-cap');
            if (!img) return;
            lightboxImg.src = img.src;
            lightboxCaption.textContent = caption ? caption.textContent : '';
            lightbox.classList.add('active');
            document.body.style.overflow = 'hidden';
        });
    });

    function closeLightbox() {
        lightbox.classList.remove('active');
        document.body.style.overflow = '';
    }

    lightbox.addEventListener('click', e => {
        if (e.target === lightbox || e.target.classList.contains('lightbox-close')) {
            closeLightbox();
        }
    });

    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && lightbox.classList.contains('active')) {
            closeLightbox();
        }
    });
}

// ========== 语言切换 ==========
let currentLang = 'zh';

function switchLanguage(lang) {
    currentLang = lang === 'en' ? 'en' : 'zh';

    document.querySelectorAll('[data-zh]').forEach(el => {
        const zhText = el.getAttribute('data-zh');
        const enText = el.getAttribute('data-en');
        if (currentLang === 'en' && enText) {
            el.textContent = enText;
        } else if (currentLang === 'zh' && zhText) {
            el.textContent = zhText;
        }
    });

    const metaDescription = document.querySelector('meta[name="description"]');
    const metaKeywords = document.querySelector('meta[name="keywords"]');
    const pageTitle = document.querySelector('title');

    if (metaDescription) metaDescription.setAttribute('content', metaDescription.getAttribute('data-' + currentLang));
    if (metaKeywords) metaKeywords.setAttribute('content', metaKeywords.getAttribute('data-' + currentLang));
    if (pageTitle) pageTitle.textContent = pageTitle.getAttribute('data-' + currentLang);

    document.documentElement.setAttribute('lang', currentLang === 'en' ? 'en' : 'zh-CN');

    document.querySelectorAll('.lang-switch a').forEach(link => {
        link.classList.toggle('active', link.getAttribute('href') === '#' + currentLang);
    });

    localStorage.setItem('lang', currentLang);
}

function initLanguage() {
    switchLanguage(localStorage.getItem('lang') || 'zh');
}

document.querySelectorAll('.lang-switch a').forEach(link => {
    link.addEventListener('click', function (e) {
        e.preventDefault();
        switchLanguage(this.getAttribute('href').substring(1));
    });
});

document.addEventListener('DOMContentLoaded', () => {
    initLanguage();
    initLightbox();
});
