// scripts/site-config.js —— 站点所有"平台相关链接/数据源"的唯一来源
// 站点其余文件（HTML/JS）一律从 window.SITE_CONFIG 取值，不得内联平台硬编码。
(function() {
    const ORG = 'canbox-io';
    const CATALOG_BASE_URL = `https://raw.githubusercontent.com/${ORG}/canbox-catalog-data/main`;

    window.SITE_CONFIG = {
        platform: 'github',
        catalogDataMode: 'remote',
        catalogBaseUrl: CATALOG_BASE_URL,
        // 多个目录源会合并展示；单源读取失败时自动跳过，不影响其他源
        catalogSources: [
            {
                id: 'github-official',
                name: 'GitHub 官方',
                baseUrl: CATALOG_BASE_URL
            },
            {
                id: 'gitee-community',
                name: 'Gitee 社区',
                baseUrl: `${CATALOG_BASE_URL}/sources/gitee`
            }
        ],
        catalogSnapshotPath: './data/catalog-snapshot',
        siteRoot: '/',
        external: {
            homepage: `https://github.com/${ORG}/canbox-pages`,
            rawBase: 'https://raw.githubusercontent.com',
            catalogRepo: `https://github.com/${ORG}/canbox-catalog`,
            catalogIssueNew: `https://github.com/${ORG}/canbox-catalog/issues/new`,
            managerRelease: `https://github.com/${ORG}/canbox-manager/releases`,
            managerDownload: {
                linux: `https://github.com/${ORG}/canbox-manager/releases/latest/download/Canbox-linux-x86_64.sh`,
                windows: `https://github.com/${ORG}/canbox-manager/releases/latest/download/Canbox-Setup-x86_64.exe`
            },
            developerRepo: `https://github.com/${ORG}/canbox-developer`,
            developerRelease: `https://github.com/${ORG}/canbox-developer/releases`,
            developerDownload: `https://github.com/${ORG}/canbox-developer/releases`,
            topicGuide: `https://github.com/search?q=topic%3Acanbox-app&type=repositories`,
            appRegistration: `https://github.com/${ORG}/canbox-catalog/issues/new?template=app-registration.yml`,
            appRegistrationList: `https://github.com/${ORG}/canbox-catalog/issues?q=is%3Aissue+author%3A%40me`
        }
    };
})();