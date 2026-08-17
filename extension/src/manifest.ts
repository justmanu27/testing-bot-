import type { Manifest } from 'webextension-polyfill';

import pkg from '../package.json';
import { __DEV__ } from '../server/utils/constants';

// Published Chrome Web Store extension ID
export const PROD_EXTENSION_ID = 'pagedbefhikbkdlkmhfohdlafjkielln';

// Development key - generates consistent extension ID for local development
// This is a public key, safe to commit. It ensures all developers get the same ID.
const DEV_EXTENSION_KEY =
    'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAsMAc+Uksym7hidy+ASxU' +
    'l/lYPNA/mGUj4V23jQtRqaFGvsnY0XvP4bVq+15U5xc7WRY6yR6hRtXHO/CIIPX1' +
    'LkLNxFV/JSVQSgW/WbYdfuIK3xNby4RbIYX+bUamEed99bqE8b3ERNHcngEHt/71' +
    'VqAcnPrCYYNSMaQM1yrOzkjC1AKMsBUDce0wtUbTAmghr5/nvKmBQo8e5smxl168' +
    'BH6BjBMFjOkuIo50eVwr5bMFcdldF8yYEYjTPdp6HcLdFsgTgqTFizZDjY+USx6x' +
    '/V4NYDZt6QITGS3AhpbbwPv/71pYPyfg/IyWpHKR4jJTXvVkATv4K+7dcZ14ciPR' +
    '1wIDAQAB';

const manifest: Manifest.WebExtensionManifest & {
    key?: string;
    externally_connectable?: { matches: string[] };
} = {
    name: pkg.displayName,
    version: pkg.version,
    description: pkg.description,
    manifest_version: 3,
    permissions: ['tabs', 'storage', 'cookies'],
    background: {
        service_worker: 'js/background.js',
    },
    content_scripts: [
        {
            matches: ['<all_urls>'],
            css: ['css/all.css'],
            js: ['js/all.js'],
        },
    ],
    action: {
        default_popup: 'popup.html',
        default_icon: {
            '16': 'icons/16x16.png',
            '32': 'icons/32x32.png',
            '48': 'icons/48x48.png',
            '128': 'icons/128x128.png',
        },
    },
    icons: {
        '16': 'icons/16x16.png',
        '32': 'icons/32x32.png',
        '48': 'icons/48x48.png',
        '128': 'icons/128x128.png',
    },
    host_permissions: ['<all_urls>'],
    externally_connectable: {
        matches: ['http://localhost:3000/*'],
    },
};

manifest.key = DEV_EXTENSION_KEY;
if (!__DEV__) {
    manifest.content_scripts?.unshift({
        matches: ['<all_urls>'],
        js: ['js/vendor.js'],
    });
}

export default manifest;
