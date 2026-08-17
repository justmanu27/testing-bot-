import fs from 'node:fs';

import {
  __DEV__,
  HOST,
  HRM_PATH,
  PORT,
} from './constants';
import {
  resolveServer,
  resolveSrc,
} from './path';

const HMR_URL = encodeURIComponent(`http://${HOST}:${PORT}${HRM_PATH}`);
// Path must point to devServer address, otherwise hot reload client will request chrome://xxx
const HMRClientScript = `webpack-hot-middleware/client?path=${HMR_URL}&reload=true&overlay=true`;

const backgroundPath = resolveSrc('background/index.ts');

const popupPath = resolveSrc('popup/index.tsx');

const devEntry: Record<string, string[]> = {
    background: [backgroundPath],
    popup: [HMRClientScript, popupPath],
};
const prodEntry: Record<string, string[]> = {
    background: [backgroundPath],
    popup: [popupPath],
};
const entry = __DEV__ ? devEntry : prodEntry;

const contentsDirs = fs.readdirSync(resolveSrc('contents'));
const validExtensions = ['ts'];
contentsDirs.forEach((contentScriptDir) => {
    const hasValid = validExtensions.some((ext) => {
        const abs = resolveSrc(`contents/${contentScriptDir}/index.${ext}`);
        if (fs.existsSync(abs)) {
            entry[contentScriptDir] = [abs];
            return true;
        }

        return false;
    });

    if (!hasValid) {
        const dir = resolveSrc(`contents/${contentScriptDir}`);
        throw new Error(`You must put index.tsx or index.ts under directory: ${dir}`);
    }
});

// The contents/all folder may not exist if the user doesn't intend to develop content scripts
if (entry.all && __DEV__) {
    entry.all.unshift(resolveServer('client/allTabClient.ts'));
    entry.background.unshift(resolveServer('client/backgroundClient.ts'));
}

export default entry;
