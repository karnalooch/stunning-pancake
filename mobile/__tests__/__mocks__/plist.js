// plist 5 is ESM only, which Jest does not load. It comes in with expo/config-plugins (for
// iOS files); no test reads or writes a plist.
const unused = () => {
  throw new Error('plist is not available in Jest');
};
module.exports = { parse: unused, build: unused };
