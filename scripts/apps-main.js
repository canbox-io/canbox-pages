// 应用中心：从 Catalog 加载数据，左侧分类 + 工具栏 + 密集卡片
import categoryMap from '../data/categories.js';
import {
    loadCatalog,
    getSourceLabel,
    formatSyncTime,
    formatUpdatedAt
} from './catalog-loader.js?v=20261118a';

let currentLang = localStorage.getItem('lang') === 'en' ? 'en' : 'zh';
let currentCategory = 'all';
let currentSort = 'stars';
let searchQuery = '';
let catalogApps = [];
let catalogMeta = null;
let isLoading = true;
let loadError = null;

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

function getAppDisplayName(app) {
    return app.displayName || app.name || app.id;
}

function getCategoryName(category) {
    const item = categoryMap[category] || categoryMap.other;
    return currentLang === 'en' ? item.en : item.zh;
}

function getRiskLevelText(riskLevel) {
    const map = {
        none: { zh: '', en: '' },
        low: { zh: '轻微风险', en: 'Low risk' },
        medium: { zh: '警告', en: 'Warning' },
        high: { zh: '明显风险', en: 'High risk' },
        critical: { zh: '严重异常', en: 'Critical' }
    };
    const item = map[riskLevel] || map.none;
    return currentLang === 'en' ? item.en : item.zh;
}

function getTypeLabel(type) {
    const map = {
        native: { zh: '原生', en: 'Native' },
        web: { zh: 'Web', en: 'Web' },
        pwa: { zh: 'PWA', en: 'PWA' }
    };
    const item = map[type] || { zh: type, en: type };
    return currentLang === 'en' ? item.en : item.zh;
}

function currentText(zh, en) {
    return currentLang === 'en' ? en : zh;
}

/* ============================================================
   数据加载
   ============================================================ */

async function loadApps() {
    isLoading = true;
    loadError = null;
    renderAll();

    try {
        const { meta, apps } = await loadCatalog();
        catalogMeta = meta;
        catalogApps = apps;
    } catch (err) {
        console.error('Failed to load catalog:', err);
        loadError = err.message;
        catalogMeta = null;
        catalogApps = [];
    } finally {
        isLoading = false;
        renderAll();
    }
}

/* ============================================================
   渲染：状态条 / 统计 / 分类 / 列表
   ============================================================ */

function renderStatus() {
    const chip = document.getElementById('storeSyncChip');
    if (!chip) return;

    if (isLoading) {
        chip.className = 'sync-chip is-loading';
        chip.innerHTML = `<span class="sync-dot"></span><span>${escapeHtml(currentText('正在读取目录...', 'Loading catalog...'))}</span>`;
        return;
    }

    if (loadError || !catalogMeta) {
        chip.className = 'sync-chip is-error';
        chip.innerHTML = `<span class="sync-dot"></span><span>${escapeHtml(currentText('目录暂不可达', 'Catalog unavailable'))}</span>`;
        return;
    }

    const sync = formatSyncTime(catalogMeta.generatedAt);
    const source = getSourceLabel(catalogMeta);
    const zh = `${source} · ${sync.zh}`;
    const en = `${source} · ${sync.en}`;
    chip.className = 'sync-chip' + (sync.stale ? ' is-stale' : '');
    chip.innerHTML = `<span class="sync-dot"></span><span data-zh="${escapeHtml(zh)}" data-en="${escapeHtml(en)}">${escapeHtml(currentText(zh, en))}</span>`;
}

function renderStats() {
    const stats = document.getElementById('storeStats');
    if (!stats) return;

    const appCount = catalogApps.length;
    const categoryCount = Object.keys(categoryMap)
        .filter(key => key !== 'all')
        .filter(key => catalogApps.some(app => app.category === key)).length;

    const value = isLoading ? '—' : String(appCount);
    stats.innerHTML = `
        <div class="store-stat"><b>${value}</b><span>${escapeHtml(currentText('应用', 'Apps'))}</span></div>
        <div class="store-stat"><b>${isLoading ? '—' : categoryCount}</b><span>${escapeHtml(currentText('分类', 'Categories'))}</span></div>
        <div class="store-stat"><b>3</b><span>${escapeHtml(currentText('平台', 'Platforms'))}</span></div>
    `;
}

function renderCategories() {
    const list = document.getElementById('categoryList');
    if (!list) return;

    const keys = Object.keys(categoryMap).filter(key => {
        if (key === 'all') return true;
        if (isLoading) return true;
        if (key === currentCategory) return true;
        return catalogApps.some(app => app.category === key);
    });

    list.innerHTML = keys.map(key => {
        const count = key === 'all'
            ? catalogApps.length
            : catalogApps.filter(app => app.category === key).length;
        const name = currentLang === 'en' ? categoryMap[key].en : categoryMap[key].zh;
        const active = key === currentCategory ? ' active' : '';
        return `
            <button class="cat-btn${active}" data-category="${escapeHtml(key)}" type="button">
                <span>${escapeHtml(name)}</span>
                <span class="cat-count">${isLoading ? '–' : count}</span>
            </button>
        `;
    }).join('');
}

function getFilteredApps() {
    let apps = [...catalogApps];

    if (currentCategory !== 'all') {
        apps = apps.filter(app => app.category === currentCategory);
    }

    if (searchQuery.trim()) {
        const query = searchQuery.trim().toLowerCase();
        apps = apps.filter(app => {
            const name = [getAppDisplayName(app), app.name].filter(Boolean).join(' ').toLowerCase();
            const desc = (app.description || '').toLowerCase();
            const descEn = (app.description_en || '').toLowerCase();
            const author = (app.author || '').toLowerCase();
            const tags = (app.tags || []).join(' ').toLowerCase();
            return name.includes(query) || desc.includes(query) || descEn.includes(query) || author.includes(query) || tags.includes(query);
        });
    }

    if (currentSort === 'stars') {
        apps.sort((a, b) => (b.stars || 0) - (a.stars || 0));
    } else if (currentSort === 'updated') {
        apps.sort((a, b) => new Date(b.lastCommitAt || 0).getTime() - new Date(a.lastCommitAt || 0).getTime());
    } else if (currentSort === 'name') {
        apps.sort((a, b) => getAppDisplayName(a).localeCompare(getAppDisplayName(b)));
    }

    return apps;
}

function renderEmpty(icon, title, detail) {
    return `
        <div class="empty-state">
            <div class="empty-icon">${icon}</div>
            <p>${escapeHtml(title)}</p>
            ${detail ? `<p class="empty-detail">${escapeHtml(detail)}</p>` : ''}
        </div>
    `;
}

function renderApps() {
    const grid = document.getElementById('appsGrid');
    if (!grid) return;

    if (isLoading) {
        grid.innerHTML = `
            <div class="empty-state">
                <div class="loading-spinner"></div>
                <p>${escapeHtml(currentText('正在加载应用目录...', 'Loading apps...'))}</p>
            </div>
        `;
        return;
    }

    if (loadError) {
        grid.innerHTML = renderEmpty(
            `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/></svg>`,
            currentText('目录数据加载失败', 'Failed to load catalog'),
            loadError
        );
        return;
    }

    const apps = getFilteredApps();

    if (apps.length === 0) {
        const title = catalogApps.length === 0
            ? currentText('目录里还没有应用', 'No apps in the catalog yet')
            : currentText('没有匹配的应用', 'No matching apps');
        const detail = catalogApps.length === 0
            ? null
            : currentText('试试清空搜索或切换分类', 'Try clearing the search or switching category');
        grid.innerHTML = renderEmpty(
            `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/></svg>`,
            title,
            detail
        );
        updateResultCount(0);
        return;
    }

    grid.innerHTML = apps.map(app => {
        const name = getAppDisplayName(app);
        const description = currentLang === 'en' && app.description_en ? app.description_en : (app.description || '');
        const homeText = currentText('主页', 'Home');
        const sourceText = currentText('源码', 'Source');
        const category = getCategoryName(app.category || 'other');
        const updated = formatUpdatedAt(app.lastCommitAt, currentLang);

        const riskBadge = app.riskLevel && app.riskLevel !== 'none'
            ? `<span class="risk-badge risk-${escapeHtml(app.riskLevel)}">${escapeHtml(getRiskLevelText(app.riskLevel))}</span>`
            : '';

        const typeBadge = app.type
            ? `<span class="type-badge">${escapeHtml(getTypeLabel(app.type))}</span>`
            : '';

        const stars = app.stars ? `<span class="app-meta-item">★ ${escapeHtml(app.stars)}</span>` : '';

        return `
            <article class="app-card" data-category="${escapeHtml(app.category || '')}" data-app-id="${escapeHtml(app.id)}">
                <button class="copy-repo-btn" data-repo="${escapeHtml(app.repo)}" title="${escapeHtml(currentText('复制仓库地址', 'Copy repo URL'))}" type="button">
                    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                </button>
                <div class="app-head">
                    <img class="app-logo" src="${escapeHtml(app.logo || DEFAULT_LOGO)}" alt="${escapeHtml(name)}" loading="lazy" onerror="this.onerror=null;this.src='${DEFAULT_LOGO}'">
                    <div class="app-info">
                        <div class="app-name">${escapeHtml(name)}</div>
                        <div class="app-sub">@${escapeHtml(app.author || 'unknown')}${app.license ? ' · ' + escapeHtml(app.license) : ''}</div>
                    </div>
                </div>
                <div class="app-description">
                    <p data-description-zh="${escapeHtml(app.description || '')}" data-description-en="${escapeHtml(app.description_en || app.description || '')}">${escapeHtml(description)}</p>
                </div>
                <div class="app-badges">
                    <span class="app-category">${escapeHtml(category)}</span>
                    ${typeBadge}
                    ${riskBadge}
                </div>
                <div class="app-footer">
                    <div class="app-meta">
                        ${app.appVersion ? `<span class="app-meta-item">v${escapeHtml(app.appVersion)}</span>` : ''}
                        ${updated ? `<span class="app-meta-item">${escapeHtml(updated)}</span>` : ''}
                        ${stars}
                    </div>
                    <div class="app-links">
                        <a href="${escapeHtml(app.homepage || app.repo)}" target="_blank" rel="noopener" class="app-link primary">${escapeHtml(homeText)}</a>
                        ${app.homepage && app.homepage !== app.repo ? `<a href="${escapeHtml(app.repo)}" target="_blank" rel="noopener" class="app-link">${escapeHtml(sourceText)}</a>` : ''}
                    </div>
                </div>
            </article>
        `;
    }).join('');

    updateResultCount(apps.length);
}

function updateResultCount(shown) {
    const el = document.getElementById('resultCount');
    if (!el) return;
    const total = catalogApps.length;
    el.textContent = currentLang === 'en'
        ? `Showing ${shown} of ${total} apps`
        : `显示 ${shown} / ${total} 个应用`;
}

function renderAll() {
    renderStatus();
    renderStats();
    renderCategories();
    renderApps();
}

/* ============================================================
   交互
   ============================================================ */

function bindEvents() {
    const categoryList = document.getElementById('categoryList');
    if (categoryList) {
        categoryList.addEventListener('click', event => {
            const btn = event.target.closest('.cat-btn');
            if (!btn) return;
            currentCategory = btn.getAttribute('data-category') || 'all';
            renderCategories();
            renderApps();
        });
    }

    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
        searchInput.addEventListener('input', event => {
            searchQuery = event.target.value;
            renderApps();
        });
    }

    const sortSelect = document.getElementById('sortSelect');
    if (sortSelect) {
        sortSelect.value = currentSort;
        sortSelect.addEventListener('change', event => {
            currentSort = event.target.value;
            renderApps();
        });
    }

    document.addEventListener('click', async event => {
        const copyBtn = event.target.closest('.copy-repo-btn');
        if (!copyBtn) return;
        const repo = copyBtn.getAttribute('data-repo');
        try {
            await navigator.clipboard.writeText(repo);
            copyBtn.classList.add('copied');
            const originalTitle = copyBtn.title;
            copyBtn.title = currentText('已复制！', 'Copied!');
            setTimeout(() => {
                copyBtn.classList.remove('copied');
                copyBtn.title = originalTitle;
            }, 1600);
        } catch (err) {
            console.error('Failed to copy:', err);
        }
    });

    document.querySelectorAll('.lang-switch a').forEach(link => {
        link.addEventListener('click', event => {
            event.preventDefault();
            switchLanguage(link.getAttribute('href').substring(1));
        });
    });
}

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

    const pageTitle = document.querySelector('title');
    if (pageTitle) pageTitle.textContent = pageTitle.getAttribute('data-' + currentLang);

    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
        searchInput.placeholder = searchInput.getAttribute('data-placeholder-' + currentLang) || '';
    }

    document.documentElement.setAttribute('lang', currentLang === 'en' ? 'en' : 'zh-CN');

    document.querySelectorAll('.lang-switch a').forEach(link => {
        link.classList.toggle('active', link.getAttribute('href') === '#' + currentLang);
    });

    localStorage.setItem('lang', currentLang);

    renderAll();
}

function applyExternalLinks() {
    const external = (window.SITE_CONFIG && window.SITE_CONFIG.external) || {};
    document.querySelectorAll('[data-external]').forEach(el => {
        const key = el.getAttribute('data-external');
        const url = external[key];
        if (!url) return;
        el.setAttribute('href', url);
        el.setAttribute('target', '_blank');
        el.setAttribute('rel', 'noopener');
    });
}

function initHeaderState() {
    const header = document.querySelector('.header');
    if (!header) return;
    const update = () => header.classList.toggle('scrolled', window.scrollY > 8);
    window.addEventListener('scroll', update, { passive: true });
    update();
}

function init() {
    bindEvents();
    applyExternalLinks();
    initHeaderState();
    switchLanguage(currentLang);
    loadApps();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
