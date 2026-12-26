/* eslint-env jest */
/**
 * The patches of expo-modules-core and expo-task-manager (#910): the app that opens while Android
 * hands over an event keeps the receiver of later events, also of GPS positions. The real, patched
 * files of both libraries run on a plain JVM, with stubs in place of Android and React Native and
 * with one clock. It needs `kotlinc`, `javac` and `java`, which the CI runner has. Without them the
 * test is skipped, in CI it fails.
 */
import { execFileSync, spawnSync } from 'child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { delimiter, dirname, join } from 'path';

const SUPPORT = join(__dirname, 'support/headlessApp');
const ROOT = join(__dirname, '../../..');
const packageDir = (name: string, from: string) => dirname(require.resolve(`${name}/package.json`, { paths: [from] }));
const TASK_MANAGER = packageDir('expo-task-manager', __dirname);
const CORE = packageDir('expo-modules-core', packageDir('expo', __dirname));
const JAVA = 'android/src/main/java/expo/modules';

function sources(): string[] {
  const core = (path: string) => join(CORE, JAVA, path);
  const tasks = (path: string) => join(TASK_MANAGER, JAVA, 'taskManager', path);
  const allIn = (dir: string, ending: string) =>
    readdirSync(dir).filter((f) => f.endsWith(ending)).map((f) => join(dir, f));
  return [
    ...allIn(core('adapters/react/apploader'), '.kt'),
    core('adapters/react/ReactAdapterPackage.java'),
    core('apploader/HeadlessAppLoader.java'),
    ...['ApplicationLifecycleListener', 'Consumer', 'DoNotStrip', 'SingletonModule'].map((f) =>
      core(`core/interfaces/${f}.java`),
    ),
    ...['ConsumerInterface', 'ExecutionCallback', 'Interface', 'ManagerInterface', 'ManagerUtilsInterface', 'ServiceInterface'].map(
      (f) => core(`interfaces/taskManager/Task${f}.java`),
    ),
    tasks('Task.java'),
    tasks('TaskService.java'),
    ...allIn(tasks('exceptions'), '.java'),
  ];
}

/** Every package of the stubs in its own file, as Kotlin wants it. */
function stubs(out: string): string[] {
  const parts = readFileSync(join(SUPPORT, 'stubs.kt.txt'), 'utf8').split(/^(?=package )/m);
  return parts.map((part, i) => {
    const file = join(out, `Stubs${i}.kt`);
    writeFileSync(file, part);
    return file;
  });
}

const hasTools = ['kotlinc', 'javac', 'java'].every((tool) => spawnSync(tool, ['-version']).status === 0);

(hasTools || process.env.CI ? test : test.skip)(
  'an app opened while an event is handed over keeps getting events; without a screen JS is closed',
  () => {
    const out = mkdtempSync(join(tmpdir(), 'headless-app-'));
    try {
      const classes = join(out, 'classes');
      mkdirSync(classes);
      const all = sources();
      const jar = join(out, 'kotlin.jar');
      execFileSync('kotlinc', [
        ...stubs(out), ...all, join(SUPPORT, 'HeadlessAppTest.kt'), '-nowarn', '-include-runtime', '-d', jar,
      ], { stdio: 'pipe' });
      execFileSync('javac', ['-nowarn', '-cp', jar, '-d', classes, ...all.filter((f) => f.endsWith('.java'))], {
        stdio: 'pipe',
      });
      const run = spawnSync('java', ['-cp', [classes, jar].join(delimiter), 'headlessapp.HeadlessAppTestKt'], {
        encoding: 'utf8',
      });
      const lines = `${run.stdout}${run.stderr}`.trim().split(/\r?\n/);
      expect(lines.filter((line) => !line.startsWith('ok: '))).toEqual([]);
      expect(lines).toHaveLength(6);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  },
  240_000,
);

test('the patched libraries are compiled, not taken as ready files', () => {
  const app = JSON.parse(readFileSync(join(__dirname, '../../package.json'), 'utf8'));
  const compiled: string[] = app.expo.autolinking.android.buildFromSource;
  const workspace = readFileSync(join(ROOT, 'pnpm-workspace.yaml'), 'utf8');
  const patched = [...workspace.matchAll(/^ {2}(\S+)@(\S+): (patches\/\S+)$/gm)];
  expect(patched.map((m) => m[1])).toEqual(expect.arrayContaining(['expo-modules-core', 'expo-task-manager']));
  for (const [, name = '', version, file = ''] of patched) {
    expect(existsSync(join(ROOT, file))).toBe(true);
    const dir = name === 'expo-modules-core' ? CORE : packageDir(name, __dirname);
    expect(JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).version).toBe(version);
    const config = JSON.parse(readFileSync(join(dir, 'expo-module.config.json'), 'utf8'));
    // A library with a `publication` comes as a ready AAR, without the patch, unless it is listed.
    if (config.android.publication) expect(compiled).toContain(name);
  }
  // Compiled here, so it is no Maven library any more: the native licence list must not name it.
  const { maven } = JSON.parse(readFileSync(join(ROOT, 'scripts/compliance/licences/native/native.json'), 'utf8'));
  for (const name of compiled) {
    const dir = packageDir(name, name === 'unimodules-app-loader' ? TASK_MANAGER : __dirname);
    const { publication } = JSON.parse(readFileSync(join(dir, 'expo-module.config.json'), 'utf8')).android;
    expect(maven).not.toHaveProperty([`${publication.groupId}:${publication.artifactId}:${publication.version}`]);
  }
  // Gradle knows this one, which expo-task-manager needs as a project, only when it is listed too.
  const gradle = readFileSync(join(TASK_MANAGER, 'android/build.gradle'), 'utf8');
  for (const [, project] of gradle.matchAll(/project\(':([^']+)'\)/g)) expect(compiled).toContain(project);
});
