/* eslint-env jest */

/**
 * Jest-only react-native-mmkv v4 boundary.
 *
 * Unit tests run in Node and cannot load Nitro's native TurboModule. Keep the
 * production adapter real while replacing only the native MMKV factory with a
 * small in-memory implementation that follows the v4 method names.
 */
const stores = new Map();
/** The key each file was written with. */
const fileKeys = new Map();

/**
 * What the native side holds between two starts of the app (#952): one instance per id, handed out
 * again whatever key is asked for. deleteMMKV frees it, but the objects made before still use it.
 */
const instances = new Map();
let objects = [];
let usedAfterFree = false;

function resolveStore(id) {
  let store = stores.get(id);
  if (!store) {
    store = new Map();
    stores.set(id, store);
  }
  return store;
}

function resolveInstance(id, encryptionKey) {
  let instance = instances.get(id);
  if (!instance) {
    // A file opened with another key cannot be read.
    if (encryptionKey && fileKeys.get(id) && fileKeys.get(id) !== encryptionKey) stores.delete(id);
    fileKeys.set(id, encryptionKey);
    instance = { freed: false };
    instances.set(id, instance);
  }
  return instance;
}

const createMMKV = jest.fn((config = {}) => {
  const id = config.id || 'mmkv.default';
  const instance = resolveInstance(id, config.encryptionKey);
  const store = resolveStore(id);
  // On the phone this is a SIGSEGV that nothing can catch, so it is also remembered.
  const native = (operation) =>
    jest.fn((...args) => {
      if (instance.freed) {
        usedAfterFree = true;
        throw new Error(`MMKV store "${id}" used after deleteMMKV`);
      }
      return operation(...args);
    });
  const typed = (type) =>
    native((key) => {
      const value = store.get(key);
      return typeof value === type ? value : undefined;
    });

  const object = {
    getString: typed('string'),
    getNumber: typed('number'),
    getBoolean: typed('boolean'),
    getBuffer: native((key) => {
      const value = store.get(key);
      return value instanceof ArrayBuffer ? value : undefined;
    }),
    set: native((key, value) => {
      store.set(key, value);
    }),
    remove: native((key) => {
      store.delete(key);
    }),
    clearAll: native(() => {
      store.clear();
    }),
    getAllKeys: native(() => Array.from(store.keys())),
    contains: native((key) => store.has(key)),
    encrypt: native((key) => {
      fileKeys.set(id, key);
    }),
    checkContentChanged: native(() => undefined),
  };
  objects.push(object);
  return object;
});

function __resetMMKVMock() {
  stores.clear();
  fileKeys.clear();
  __restartMMKVMock();
  createMMKV.mockClear();
}

/** The process ends: files stay, open stores do not. */
function __restartMMKVMock() {
  instances.clear();
  objects = [];
  usedAfterFree = false;
}

/** The app comes back to the front, e.g. from the file picker: the library calls every object it made. */
function __returnToAppMMKVMock() {
  for (const object of objects) object.checkContentChanged();
  if (usedAfterFree) throw new Error('MMKV store used after deleteMMKV');
}

const existsMMKV = jest.fn((id) => stores.has(id));
const deleteMMKV = jest.fn((id) => {
  const instance = instances.get(id);
  if (instance) instance.freed = true;
  instances.delete(id);
  fileKeys.delete(id);
  return stores.delete(id);
});

module.exports = {
  createMMKV,
  existsMMKV,
  deleteMMKV,
  __resetMMKVMock,
  __restartMMKVMock,
  __returnToAppMMKVMock,
};
