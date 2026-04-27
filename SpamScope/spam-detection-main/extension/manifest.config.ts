import { defineManifest } from '@crxjs/vite-plugin';

export default defineManifest({
  manifest_version: 3,
  name: 'SpamScope — Spam Comment Shield',
  description:
    'Automatically hides or flags spam comments and replies on YouTube and Instagram before you read them.',
  version: '0.1.0',
  action: {
    default_popup: 'src/popup/popup.html',
    default_title: 'SpamScope',
  },
  icons: {
    16: 'public/icons/icon-16.png',
    32: 'public/icons/icon-32.png',
    48: 'public/icons/icon-48.png',
    128: 'public/icons/icon-128.png',
  },
  background: {
    service_worker: 'src/background/service-worker.ts',
    type: 'module',
  },
  content_scripts: [
    {
      matches: [
        'https://www.youtube.com/*',
        'https://youtube.com/*',
        'https://m.youtube.com/*',
      ],
      js: ['src/content/youtube/index.ts'],
      run_at: 'document_idle',
      all_frames: false,
    },
    {
      matches: ['https://www.instagram.com/*', 'https://instagram.com/*'],
      js: ['src/content/instagram/index.ts'],
      run_at: 'document_idle',
      all_frames: false,
    },
  ],
  permissions: ['storage', 'activeTab'],
  host_permissions: [
    'https://www.youtube.com/*',
    'https://youtube.com/*',
    'https://m.youtube.com/*',
    'https://www.instagram.com/*',
    'https://instagram.com/*',
    'http://localhost/*',
    'http://127.0.0.1/*',
    'https://*/*',
  ],
  web_accessible_resources: [
    {
      resources: ['src/content/shared/styles.css'],
      matches: [
        'https://www.youtube.com/*',
        'https://youtube.com/*',
        'https://m.youtube.com/*',
        'https://www.instagram.com/*',
        'https://instagram.com/*',
      ],
    },
  ],
});
