/**
 * Adds the Gradle plugin Licensee (app.cash.licensee, Apache-2.0, sends nothing anywhere)
 * to the Android project. `./gradlew :app:licenseeAndroidRelease` then lists every library
 * of the release with its licence; CI compares it with
 * scripts/compliance/licences/native/native.json. It does not change the APK.
 */
const { withAppBuildGradle, withProjectBuildGradle } = require('expo/config-plugins');

const VERSION = '1.14.1';
const CLASSPATH = `classpath('app.cash.licensee:licensee-gradle-plugin:${VERSION}')`;
const APPLY = `
apply plugin: 'app.cash.licensee'

licensee {
    // The report is wanted whole; what is allowed is judged by the comparison in CI.
    violationAction(app.cash.licensee.ViolationAction.IGNORE)
}
`;

function addClasspath(gradle) {
  if (gradle.includes('licensee-gradle-plugin')) return gradle;
  const next = gradle.replace(/(buildscript\s*\{[\s\S]*?dependencies\s*\{)/, `$1\n    ${CLASSPATH}`);
  if (next === gradle) throw new Error('withLicensee: no buildscript dependencies in android/build.gradle');
  return next;
}

const addApply = (gradle) => (gradle.includes("'app.cash.licensee'") ? gradle : `${gradle}${APPLY}`);

module.exports = function withLicensee(config) {
  const withRoot = withProjectBuildGradle(config, (mod) => {
    mod.modResults.contents = addClasspath(mod.modResults.contents);
    return mod;
  });
  return withAppBuildGradle(withRoot, (mod) => {
    mod.modResults.contents = addApply(mod.modResults.contents);
    return mod;
  });
};
module.exports.addClasspath = addClasspath;
module.exports.addApply = addApply;
