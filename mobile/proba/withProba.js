/* eslint-env node */
/**
 * Trial build only (#560, step 0): the app trusts the HTTPS certificate of the test server on
 * the computer with the emulator. Never merged.
 */
const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod, AndroidConfig } = require('expo/config-plugins');

const XML = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false">
    <trust-anchors>
      <certificates src="system" />
      <certificates src="@raw/proba_https_ca" />
    </trust-anchors>
  </base-config>
</network-security-config>
`;

module.exports = function withProba(config) {
  const trusted = withAndroidManifest(config, (mod) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    app.$['android:networkSecurityConfig'] = '@xml/proba_network_security_config';
    return mod;
  });
  return withDangerousMod(trusted, [
    'android',
    (mod) => {
      const res = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res');
      for (const dir of ['xml', 'raw']) fs.mkdirSync(path.join(res, dir), { recursive: true });
      fs.writeFileSync(path.join(res, 'xml/proba_network_security_config.xml'), XML);
      fs.copyFileSync(path.join(__dirname, 'https-ca.pem'), path.join(res, 'raw/proba_https_ca.pem'));
      return mod;
    },
  ]);
};
