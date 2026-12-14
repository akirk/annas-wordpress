import { existsSync, writeFileSync } from 'node:fs';
import apps from './apps.json' with { type: 'json' };
import { packageDemo } from './package-demo.mjs';

if (!existsSync('cache/verified')) throw new Error('Run npm run build first.');
const bundle = await packageDemo(apps, '/my-apps/', { beforeInstall: true });
writeFileSync('dist/anna-before-install.zip', bundle);
console.log('Created dist/anna-before-install.zip for Playground with filesBeforeInstall support.');
