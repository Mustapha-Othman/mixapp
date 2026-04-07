const { MakerBase } = require('@electron-forge/maker-base');
const { build } = require('app-builder-lib');
const fs = require('fs');
const path = require('path');

class MakerNSIS extends MakerBase {
  name = 'nsis';
  defaultPlatforms = ['win32'];
  
  isSupportedOnCurrentPlatform() {
    return true;
  }

  async make(opts) {
    const { dir, makeDir, targetArch } = opts;
    
    const { name, ...builderConfig } = this.config;
    
    await build({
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

    const files = fs.readdirSync(makeDir).filter(f => f.endsWith('.exe'));
    return files.map(f => path.join(makeDir, f));
  }
}

module.exports = MakerNSIS;
