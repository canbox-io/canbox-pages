// 首页热门应用：从 Catalog 拉取并按评分/更新排序，渲染前 6 个
import { loadCatalog, getSourceLabel, formatSyncTime, formatUpdatedAt } from './catalog-loader.js?v=20261118a';
import categoryMap from '../data/categories.js';

const DEFAULT_LOGO = `data:image/svg+xml;base64,${btoa(`
<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
  <rect x="8" y="8" width="48" height="48" rx="12" fill="#eef0f6"/>
  <rect x="22" y="22" width="20" height="20" rx="4" fill="#c3c9d8"/>
</svg>`)}`;

function escapeHtml(value) {
    return String(value == null ? '' : value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function currentLang() {
    return localStorage.getItem('lang') === 'en' ? 'en' : 'zh';
}

function categoryLabel(app, lang) {
    const item = categoryMap[app.category] || categoryMap.other;
    const zh = item.zh;
    const en = item.en;
    return { zh, en, text: lang === 'en' ? en : zh };
}

function appCard(app, lang) {
    const name = app.displayName || app.name || app.id;
    const descZh = app.description || '';
    const descEn = app.description_en || app.description || '';
    const cat = categoryLabel(app, lang);
    const href = app.homepage || app.repo || '#';
    const version = app.appVersion ? 'v' + escapeHtml(app.appVersion) : '—';
    const updated = formatUpdatedAt(app.lastCommitAt, lang);
    const meta = updated ? `${version} · ${updated}` : version;

    return `
        <a class="mini-app" href="${escapeHtml(href)}" target="_blank" rel="noopener">
            <div class="mini-head">
                <img class="mini-logo" src="${escapeHtml(app.logo || DEFAULT_LOGO)}" alt="${escapeHtml(name)}" loading="lazy" onerror="this.onerror=null;this.src='${DEFAULT_LOGO}'">
                <div>
                    <div class="mini-name">${escapeHtml(name)}</div>
                    <div class="mini-author">@${escapeHtml(app.author || 'unknown')}</div>
                </div>
            </div>
            <div class="mini-desc" data-zh="${escapeHtml(descZh)}" data-en="${escapeHtml(descEn)}">${escapeHtml(lang === 'en' ? descEn : descZh)}</div>
            <div class="mini-foot">
                <span class="mini-cat" data-zh="${escapeHtml(cat.zh)}" data-en="${escapeHtml(cat.en)}">${escapeHtml(cat.text)}</span>
                <span class="mini-meta">${escapeHtml(meta)}</span>
            </div>
        </a>
    `;
}

function sortForShowcase(apps) {
    return [...apps].sort((a, b) => {
        const score = (b.score || 0) - (a.score || 0);
        if (score !== 0) return score;
        const stars = (b.stars || 0) - (a.stars || 0);
        if (stars !== 0) return stars;
        return new Date(b.lastCommitAt || 0).getTime() - new Date(a.lastCommitAt || 0).getTime();
    });
}

async function init() {
    const grid = document.getElementById('homeApps');
    const chip = document.getElementById('homeSyncChip');
    const statApps = document.getElementById('statApps');
    if (!grid) return;

    const lang = currentLang();

    try {
        const { meta, apps } = await loadCatalog();
        if (statApps) statApps.textContent = String(apps.length);

        const top = sortForShowcase(apps).slice(0, 6);
        if (top.length === 0) {
            grid.innerHTML = `<div class="showcase-empty" data-zh="目录里还没有应用" data-en="No apps in the catalog yet">${lang === 'en' ? 'No apps in the catalog yet' : '目录里还没有应用'}</div>`;
        } else {
            grid.innerHTML = top.map(app => appCard(app, lang)).join('');
        }

        if (chip) {
            const sync = formatSyncTime(meta.generatedAt);
            const source = getSourceLabel(meta);
            const zh = `${source} · ${sync.zh}`;
            const en = `${source} · ${sync.en}`;
            chip.classList.remove('is-loading', 'is-error');
            chip.classList.toggle('is-stale', sync.stale);
            chip.innerHTML = `<span class="sync-dot"></span><span data-zh="${escapeHtml(zh)}" data-en="${escapeHtml(en)}">${escapeHtml(lang === 'en' ? en : zh)}</span>`;
        }
    } catch (err) {
        console.warn('Home showcase failed to load catalog:', err);
        if (chip) {
            chip.classList.remove('is-loading', 'is-stale');
            chip.classList.add('is-error');
            chip.innerHTML = `<span class="sync-dot"></span><span data-zh="目录暂不可达" data-en="Catalog unavailable">${lang === 'en' ? 'Catalog unavailable' : '目录暂不可达'}</span>`;
        }
        grid.innerHTML = `
            <div class="showcase-empty">
                <span data-zh="暂时读不到目录数据，可直接进入应用中心重试。" data-en="Catalog data is unavailable right now. Open the App Center to retry.">${lang === 'en' ? 'Catalog data is unavailable right now. Open the App Center to retry.' : '暂时读不到目录数据，可直接进入应用中心重试。'}</span>
            </div>
        `;
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
