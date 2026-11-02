// 目录数据加载与展示辅助（首页热门应用、应用中心共用）
const SITE_CONFIG = window.SITE_CONFIG || {};

// remote：直接跨域读取 canbox-catalog 实例（GitHub raw 带 CORS 头）
// snapshot：读取站点同源快照 data/catalog-snapshot/（Gitee raw 无 CORS 头，走快照降级）
const CATALOG_DATA_MODE = SITE_CONFIG.catalogDataMode === 'snapshot' ? 'snapshot' : 'remote';
const REMOTE_BASE = SITE_CONFIG.catalogBaseUrl || '';
const REMOTE_TIMEOUT = 8000;

// 快照始终解析为站点同源绝对路径，避免不同页面相对路径错位
const SNAPSHOT_BASE = (() => {
    const raw = SITE_CONFIG.catalogSnapshotPath || './data/catalog-snapshot';
    try {
        return new URL(raw, document.baseURI).href.replace(/\/$/, '');
    } catch (e) {
        return raw.replace(/\/$/, '');
    }
})();

export const catalogConfig = {
    mode: CATALOG_DATA_MODE,
    baseUrl: CATALOG_DATA_MODE === 'snapshot' ? SNAPSHOT_BASE : REMOTE_BASE,
    indexUrl: `${CATALOG_DATA_MODE === 'snapshot' ? SNAPSHOT_BASE : REMOTE_BASE}/catalog.json`
};

function fetchJson(url, options) {
    return fetch(url, options).then(resp => {
        if (!resp.ok) throw new Error(`${url} ${resp.status}`);
        return resp.json();
    });
}

// 远端超时后立即降级到本地快照，避免长时间卡在“正在读取目录”
async function readCatalog(baseUrl, timeout) {
    const controller = typeof AbortController !== 'undefined' && timeout ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeout) : null;
    const options = controller ? { signal: controller.signal } : undefined;

    try {
        const meta = await fetchJson(`${baseUrl}/catalog.json`, options);
        const shards = Array.isArray(meta.shards) ? meta.shards : [];
        if (shards.length === 0) return { meta, apps: [] };

        const results = await Promise.all(shards.map(shard =>
            fetchJson(`${baseUrl}/${shard.file}`, options)
        ));

        return { meta, apps: results.flatMap(shard => shard.apps || []) };
    } finally {
        if (timer) clearTimeout(timer);
    }
}

// 加载 index + 全部分片：优先远端，失败或为空时回退到同源快照
export async function loadCatalog() {
    if (CATALOG_DATA_MODE === 'remote') {
        try {
            const remote = await readCatalog(REMOTE_BASE, REMOTE_TIMEOUT);
            if (remote.apps.length > 0) return remote;
        } catch (err) {
            console.warn('Remote catalog unavailable, falling back to snapshot:', err);
        }
    }

    const snapshot = await readCatalog(SNAPSHOT_BASE);
    return {
        meta: { ...snapshot.meta, snapshot: CATALOG_DATA_MODE === 'remote' },
        apps: snapshot.apps
    };
}

// 数据源展示名：优先用 Catalog 自带的 sourceName
export function getSourceLabel(meta) {
    if (meta && meta.sourceName) return meta.sourceName;
    if (meta && meta.snapshot) return '站点快照';
    if (catalogConfig.mode === 'snapshot') return '站点快照';
    try {
        return new URL(catalogConfig.baseUrl).hostname;
    } catch (e) {
        return 'Catalog';
    }
}

function relative(iso, lang) {
    const time = new Date(iso).getTime();
    if (!Number.isFinite(time)) return null;
    const diff = Math.max(0, Date.now() - time);
    const minute = 60 * 1000;
    const hour = 60 * minute;
    const day = 24 * hour;

    if (diff < minute) return lang === 'en' ? 'just now' : '刚刚';
    if (diff < hour) {
        const m = Math.floor(diff / minute);
        return lang === 'en' ? `${m} min ago` : `${m} 分钟前`;
    }
    if (diff < day) {
        const h = Math.floor(diff / hour);
        return lang === 'en' ? `${h} h ago` : `${h} 小时前`;
    }
    if (diff < 30 * day) {
        const d = Math.floor(diff / day);
        return lang === 'en' ? `${d} d ago` : `${d} 天前`;
    }
    const date = new Date(time);
    const text = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    return text;
}

// 同步时间文案 + 是否过期（超过 24 小时视为目录滞后）
export function formatSyncTime(iso) {
    const diff = Date.now() - new Date(iso).getTime();
    const stale = Number.isFinite(diff) && diff > 24 * 60 * 60 * 1000;
    const zh = relative(iso, 'zh');
    const en = relative(iso, 'en');
    return {
        stale,
        zh: zh ? `同步于 ${zh}` : '同步时间未知',
        en: en ? `Synced ${en}` : 'Sync time unknown'
    };
}

// 应用更新时间（卡片上的“更新于”）
export function formatUpdatedAt(iso, lang) {
    const text = relative(iso, lang);
    if (!text) return '';
    return lang === 'en' ? `Updated ${text}` : `更新于 ${text}`;
}
