const { MakerBase } = require('@electron-forge/maker-base');
const { build } = require('app-builder-lib');
const fs = require('fs');


class MakerNSIS extends MakerBase {
  name = 'nsis';
  defaultPlatforms = ['win32'];
  
  isSupportedOnCurrentPlatform() {
    return true;
  }

  async make(opts) {
    const { dir, makeDir, targetArch } = opts;
    const { name, ...builderConfig } = this.config;
    
    if (!fs.existsSync(makeDir)) {
      fs.mkdirSync(makeDir, { recursive: true });
    }

    const artifacts = await build({
      prepackaged: dir,
      config: {
        productName: name || undefined,
        directories: {
          output: makeDir,
          buildResources: makeDir
        },
        win: {
          target: `nsis:${targetArch === 'ia32' ? 'ia32' : 'x64'}`
        },
        ...builderConfig
      }
    });

    return artifacts.filter(f => f.endsWith('.exe'));
  }
}

module.exports = MakerNSIS;
