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
    const { name, artifactName, ...builderConfig } = this.config;
    
    // Support artifactName inside the nsis block (where it was originally placed)
    const finalArtifactName = artifactName || (builderConfig.nsis && builderConfig.nsis.artifactName);
    if (builderConfig.nsis && builderConfig.nsis.artifactName) {
      delete builderConfig.nsis.artifactName;
    }

    if (!fs.existsSync(makeDir)) {
      fs.mkdirSync(makeDir, { recursive: true });
    }

    const artifacts = await build({
      prepackaged: dir,
      win: ['nsis'],
      publish: 'never',
      config: {
        productName: name || undefined,
        artifactName: finalArtifactName ? finalArtifactName : undefined,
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
