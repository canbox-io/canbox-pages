/* APP 登记页：仓库预检 + 生成 GitHub 预填登记单 */

(function () {
    const external = (window.SITE_CONFIG && window.SITE_CONFIG.external) || {};
    const REPO_RE = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i;
    const REQUIRED_PKG_FIELDS = ['name', 'version', 'main'];
    const APP_TYPES = ['native', 'web', 'pwa'];

    const form = document.getElementById('registerForm');
    const repoInput = document.getElementById('repoUrl');
    const noteInput = document.getElementById('note');
    const submitBtn = document.getElementById('submitBtn');
    const resultEl = document.getElementById('registerResult');

    let lastState = null;

    function isEn() {
        return document.documentElement.lang === 'en';
    }

    function t(zh, en) {
        return isEn() ? en : zh;
    }

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function applyPlaceholders() {
        document.querySelectorAll('[data-placeholder-zh]').forEach(el => {
            const zh = el.getAttribute('data-placeholder-zh');
            const en = el.getAttribute('data-placeholder-en');
            el.setAttribute('placeholder', t(zh, en));
        });
    }

    function parseRepoUrl(value) {
        const match = REPO_RE.exec(String(value || '').trim());
        if (!match) return null;
        const owner = match[1];
        const repo = match[2];
        if (!owner || !repo || owner === '.' || repo === '.') return null;
        return { owner, repo, url: `https://github.com/${owner}/${repo}` };
    }

    async function fetchRawJson(owner, repo, filename, signal) {
        const rawBase = external.rawBase || 'https://raw.githubusercontent.com';
        const url = `${rawBase}/${owner}/${repo}/HEAD/${filename}`;
        let res;
        try {
            res = await fetch(url, { cache: 'no-store', signal });
        } catch (err) {
            return { network: true, data: null, filename };
        }
        if (res.status === 404) {
            return { missing: true, data: null, filename };
        }
        if (!res.ok) {
            return { network: true, data: null, filename };
        }
        const text = await res.text();
        try {
            return { missing: false, data: JSON.parse(text), filename };
        } catch (err) {
            return { invalidJson: true, data: null, filename };
        }
    }

    function checkPackageJson(pkg) {
        const errors = [];
        const warnings = [];
        if (!pkg || typeof pkg !== 'object') {
            errors.push({ code: 'pkg-invalid-json' });
            return { errors, warnings };
        }
        REQUIRED_PKG_FIELDS.forEach(field => {
            if (!pkg[field]) errors.push({ code: 'pkg-field', field });
        });
        if (!pkg.author) warnings.push({ code: 'pkg-author' });
        if (!pkg.description) warnings.push({ code: 'pkg-description' });
        return { errors, warnings };
    }

    function checkCanboxApp(app) {
        const errors = [];
        const warnings = [];
        if (!app || typeof app !== 'object') {
            errors.push({ code: 'app-invalid-json' });
            return { errors, warnings };
        }
        if (!app.type) {
            errors.push({ code: 'app-field', field: 'type' });
        } else if (!APP_TYPES.includes(app.type)) {
            errors.push({ code: 'app-invalid-type', value: app.type });
        } else if (app.type !== 'native') {
            warnings.push({ code: 'app-not-native' });
        }
        if (app.type === 'native' && (!app.electron || !app.electron.range)) {
            errors.push({ code: 'app-electron-range' });
        }
        return { errors, warnings };
    }

    function translateIssue(item) {
        switch (item.code) {
            case 'pkg-missing':
                return t('仓库根目录缺少 package.json', 'package.json is missing at the repository root');
            case 'pkg-invalid-json':
                return t('package.json 不是合法的 JSON 对象', 'package.json is not a valid JSON object');
            case 'pkg-field':
                return t(`缺少必填字段 ${item.field}`, `Missing required field: ${item.field}`);
            case 'pkg-author':
                return t('建议补充 author', 'Recommended field: author');
            case 'pkg-description':
                return t('建议补充 description', 'Recommended field: description');
            case 'app-missing':
                return t('仓库根目录缺少 .canbox-app', '.canbox-app is missing at the repository root');
            case 'app-invalid-json':
                return t('.canbox-app 不是合法的 JSON 对象', '.canbox-app is not a valid JSON object');
            case 'app-field':
                return t(`缺少必填字段 ${item.field}`, `Missing required field: ${item.field}`);
            case 'app-invalid-type':
                return t(`type 取值非法：${item.value}`, `Invalid type: ${item.value}`);
            case 'app-not-native':
                return t('通过仓库发布的应用应为 native', 'Apps published via a repository should use type native');
            case 'app-electron-range':
                return t('native 类型必须填写 electron.range', 'Native apps require the electron.range field');
            case 'precheck-unavailable':
                return t('预检请求失败或超时，未读取到仓库内容；可继续提交，登记流程会再次校验', 'Pre-check failed or timed out; you can still submit and the registration workflow validates again');
            default:
                return item.code;
        }
    }

    async function preflight(owner, repo) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);

        let pkgRes;
        let appRes;
        try {
            [pkgRes, appRes] = await Promise.all([
                fetchRawJson(owner, repo, 'package.json', controller.signal),
                fetchRawJson(owner, repo, '.canbox-app', controller.signal)
            ]);
        } finally {
            clearTimeout(timer);
        }

        const errors = [];
        const warnings = [];

        if (pkgRes.network || appRes.network) {
            return {
                networkError: true,
                errors,
                warnings: [{ code: 'precheck-unavailable' }],
                pkg: null,
                app: null
            };
        }

        if (pkgRes.missing && appRes.missing) {
            return { inaccessible: true, errors: [], warnings: [], pkg: null, app: null };
        }

        if (pkgRes.missing) {
            errors.push({ code: 'pkg-missing' });
        } else if (pkgRes.invalidJson) {
            errors.push({ code: 'pkg-invalid-json' });
        } else {
            const r = checkPackageJson(pkgRes.data);
            errors.push(...r.errors);
            warnings.push(...r.warnings);
        }

        if (appRes.missing) {
            errors.push({ code: 'app-missing' });
        } else if (appRes.invalidJson) {
            errors.push({ code: 'app-invalid-json' });
        } else {
            const r = checkCanboxApp(appRes.data);
            errors.push(...r.errors);
            warnings.push(...r.warnings);
        }

        return {
            unreachable: false,
            errors,
            warnings,
            pkg: pkgRes.data,
            app: appRes.data
        };
    }

    function buildIssueUrl(owner, repo, identity, note) {
        const title = `[登记] ${owner}/${repo}`;
        const identityLine = identity === 'topic'
            ? t('仓库已添加 canbox-app topic', 'Repository carries the canbox-app topic')
            : t('我是仓库所有者', 'I am the repository owner');
        const safeNote = String(note || '').replace(/\s+/g, ' ').trim();

        const lines = [
            `repo: https://github.com/${owner}/${repo}`,
            '',
            `- ${t('身份声明', 'Identity')}：${identityLine}`
        ];
        if (safeNote) {
            lines.push(`- ${t('备注', 'Note')}：${safeNote}`);
        }
        lines.push('', `> ${t('由 canbox-pages 登记表单生成，点击 Create issue 提交。', 'Generated by the canbox-pages registration form. Click Create issue to submit.')}`);

        const base = external.catalogIssueNew || '';
        return `${base}?title=${encodeURIComponent(title)}&body=${encodeURIComponent(lines.join('\n'))}` +
            `&labels=${encodeURIComponent('app-registration')}`;
    }

    function renderResult(state) {
        lastState = state;
        if (!resultEl) return;

        if (state.kind === 'loading') {
            resultEl.innerHTML = `
                <div class="result-box is-loading">
                    <p class="result-title">${escapeHtml(t('正在检查仓库...', 'Checking repository...'))}</p>
                </div>`;
            return;
        }

        if (state.kind === 'invalid') {
            resultEl.innerHTML = `
                <div class="result-box is-error">
                    <p class="result-title">${escapeHtml(t('仓库地址不合法', 'Invalid repository URL'))}</p>
                    <p class="result-list">${escapeHtml(t('请填写 https://github.com/owner/repo 形式的公开仓库地址。', 'Please enter a public repository URL in the form https://github.com/owner/repo.'))}</p>
                </div>`;
            return;
        }

        if (state.kind === 'inaccessible') {
            resultEl.innerHTML = `
                <div class="result-box is-error">
                    <p class="result-title">${escapeHtml(t('仓库不可访问', 'Repository is not accessible'))}</p>
                    <p class="result-list">${escapeHtml(t('请确认仓库是公开的、地址正确，并且根目录包含 package.json 与 .canbox-app。', 'Make sure the repository is public, the URL is correct, and package.json and .canbox-app exist at the root.'))}</p>
                </div>`;
            return;
        }

        if (state.kind === 'done') {
            const report = state.report;
            const hasBlocking = report.errors.length > 0;
            const cls = hasBlocking ? 'is-error' : (report.warnings.length > 0 ? 'is-warn' : 'is-ok');
            const title = hasBlocking
                ? t('预检发现问题，仍可提交', 'Pre-check found issues; you can still submit')
                : report.networkError
                    ? t('无法预检，仍可提交', 'Pre-check unavailable; you can still submit')
                    : report.warnings.length > 0
                        ? t('预检通过，有提示', 'Pre-check passed with notes')
                        : t('预检通过', 'Pre-check passed');

            const items = [...report.errors, ...report.warnings];
            const listHtml = items.length
                ? `<ul class="result-list">${items.map(item => `<li>${escapeHtml(translateIssue(item))}</li>`).join('')}</ul>`
                : `<p class="result-list">${escapeHtml(t('未发现格式问题。', 'No format issues found.'))}</p>`;

            const pkg = report.pkg || {};
            const app = report.app || {};
            const metaRows = [];
            if (pkg.name) metaRows.push([t('应用名', 'Name'), pkg.name]);
            if (pkg.version) metaRows.push([t('版本', 'Version'), pkg.version]);
            if (app.type) metaRows.push([t('类型', 'Type'), app.type]);
            if (app.electron && app.electron.range) metaRows.push([t('Electron', 'Electron'), app.electron.range]);

            const metaHtml = metaRows.length
                ? `<dl class="result-meta">${metaRows.map(([k, v]) => `<dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd>`).join('')}</dl>`
                : '';

            const nextText = state.popupBlocked
                ? t('浏览器拦截了新标签页。请点击下方链接打开 GitHub 登记页，确认正文无误后点击 Create issue 提交。', 'The browser blocked the new tab. Open the GitHub issue page with the link below, check the body, then click Create issue.')
                : t('已在新标签页打开 GitHub 登记页。确认正文无误后，点击 Create issue 提交；提交后 1–2 分钟写入目录。', 'The GitHub issue page is open in a new tab. Check the body, then click Create issue; it lands in the catalog within 1–2 minutes.');

            const linkText = state.popupBlocked
                ? t('打开 GitHub 登记页', 'Open the GitHub issue page')
                : t('没有自动打开？点这里', 'Did not open? Click here');

            resultEl.innerHTML = `
                <div class="result-box ${cls}">
                    <p class="result-title">${escapeHtml(title)}</p>
                    <p class="result-next">${escapeHtml(nextText)}</p>
                    ${listHtml}
                    ${metaHtml}
                    <a class="result-link" href="${escapeHtml(state.issueUrl)}" target="_blank" rel="noopener">
                        ${escapeHtml(linkText)}
                    </a>
                </div>`;
            return;
        }

        if (state.kind === 'error') {
            resultEl.innerHTML = `
                <div class="result-box is-error">
                    <p class="result-title">${escapeHtml(t('生成登记单失败', 'Failed to generate the issue'))}</p>
                    <p class="result-list">${escapeHtml(t('请稍后重试，或刷新页面。', 'Please try again later or refresh the page.'))}</p>
                </div>`;
        }
    }

    async function handleSubmit(event) {
        event.preventDefault();

        const parsed = parseRepoUrl(repoInput.value);
        if (!parsed) {
            renderResult({ kind: 'invalid' });
            repoInput.focus();
            return;
        }

        const identity = (form.querySelector('input[name="identity"]:checked') || {}).value || 'owner';

        submitBtn.disabled = true;
        renderResult({ kind: 'loading' });

        try {
            const report = await preflight(parsed.owner, parsed.repo);

            if (report.inaccessible) {
                renderResult({ kind: 'inaccessible' });
                return;
            }

            const issueUrl = buildIssueUrl(parsed.owner, parsed.repo, identity, noteInput.value);
            const opened = window.open(issueUrl, '_blank', 'noopener');
            if (opened) {
                opened.opener = null;
            }
            renderResult({ kind: 'done', report, issueUrl, popupBlocked: !opened });
        } catch (err) {
            renderResult({ kind: 'error' });
        } finally {
            submitBtn.disabled = false;
        }
    }

    function initHeaderScroll() {
        const header = document.querySelector('.header');
        if (!header) return;
        const update = () => header.classList.toggle('scrolled', window.scrollY > 8);
        window.addEventListener('scroll', update, { passive: true });
        update();
    }

    function init() {
        applyPlaceholders();
        initHeaderScroll();

        if (form) form.addEventListener('submit', handleSubmit);

        document.querySelectorAll('.lang-switch a').forEach(link => {
            link.addEventListener('click', () => {
                // 等 docs.js 完成语言切换后再重绘结果
                setTimeout(() => {
                    applyPlaceholders();
                    if (lastState) renderResult(lastState);
                }, 0);
            });
        });
    }

    document.addEventListener('DOMContentLoaded', init);
})();
