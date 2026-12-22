const fs = require('node:fs');
const path = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');

const PACKAGE_NAME = 'com.farahandoz.farahhud';
const PACKAGE_PATH = PACKAGE_NAME.split('.');

function withFarahVoice(config) {
  return withDangerousMod(config, [
    'android',
    async (mod) => {
      const sourceDir = path.join(mod.modRequest.projectRoot, 'native', 'android', 'voice');
      const targetDir = path.join(
        mod.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        ...PACKAGE_PATH,
        'voice'
      );
      fs.mkdirSync(targetDir, { recursive: true });

      for (const file of ['FarahVoiceModule.kt', 'FarahVoicePackage.kt']) {
        fs.copyFileSync(path.join(sourceDir, file), path.join(targetDir, file));
      }

      const appPath = path.join(
        mod.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        ...PACKAGE_PATH,
        'MainApplication.kt'
      );
      let source = fs.readFileSync(appPath, 'utf8');
      const importLine = `import ${PACKAGE_NAME}.voice.FarahVoicePackage`;
      if (!source.includes(importLine)) {
        const packageMatch = source.match(/^package\s+[^\r\n]+\r?\n/m);
        if (!packageMatch || packageMatch.index === undefined) {
          throw new Error('Could not locate MainApplication.kt package declaration.');
        }
        const insertAt = packageMatch.index + packageMatch[0].length;
        source = `${source.slice(0, insertAt)}${importLine}\n${source.slice(insertAt)}`;
      }

      if (!source.includes('FarahVoicePackage()')) {
        const packagesDeclaration = /val packages = PackageList\(this\)\.packages/;
        if (!packagesDeclaration.test(source)) {
          throw new Error('Could not locate Expo PackageList in MainApplication.kt.');
        }
        source = source.replace(
          packagesDeclaration,
          'val packages = PackageList(this).packages\n            packages.add(FarahVoicePackage())'
        );
      }

      fs.writeFileSync(appPath, source, 'utf8');
      return mod;
    },
  ]);
}

module.exports = withFarahVoice;
