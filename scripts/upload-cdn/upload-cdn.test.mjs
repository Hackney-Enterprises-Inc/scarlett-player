import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const THIS_FILE = decodeURIComponent(new URL(import.meta.url).pathname);
const ROOT = resolve(dirname(THIS_FILE), '..', '..');
const UPLOAD_SCRIPT = join(ROOT, 'scripts', 'upload-cdn.sh');
const RELEASE_YML = join(ROOT, '.github', 'workflows', 'release.yml');

const VERSION = '1.28.2';

const B2_ENV = {
  B2_ACCESS_KEY: 'b2-test-access-key-secret-val',
  B2_SECRET_KEY: 'b2-test-secret-key-secret-val',
  B2_ENDPOINT: 'https://s3.us-east-005.backblazeb2.example.test',
  B2_REGION: 'us-east-005',
  B2_BUCKET: 'tsp-assets-b2-test',
};

const STOR_DTW_01_ENV = {
  STOR_DTW_01_ACCESS_KEY: 'stor-dtw-01-access-key-secret-val',
  STOR_DTW_01_SECRET_KEY: 'stor-dtw-01-secret-key-secret-val',
  STOR_DTW_01_ENDPOINT: 'https://s3.stor-dtw-01.example.test',
  STOR_DTW_01_REGION: 'us-east-1',
  STOR_DTW_01_BUCKET: 'tsp-assets-stor-dtw-01-test',
};

const ALL_ENV = {
  ...B2_ENV,
  ...STOR_DTW_01_ENV,
};

const SECRET_VALUES = [
  B2_ENV.B2_ACCESS_KEY,
  B2_ENV.B2_SECRET_KEY,
  STOR_DTW_01_ENV.STOR_DTW_01_ACCESS_KEY,
  STOR_DTW_01_ENV.STOR_DTW_01_SECRET_KEY,
];

const STUB_AWS_SOURCE = `#!/usr/bin/env node
const fs = require('node:fs');

const argv = process.argv.slice(2);
const awsEnv = {};
for (const [key, value] of Object.entries(process.env)) {
  if (key.startsWith('AWS_')) {
    awsEnv[key] = value;
  }
}

let awsConfigContent = null;
if (process.env.AWS_CONFIG_FILE && fs.existsSync(process.env.AWS_CONFIG_FILE)) {
  awsConfigContent = fs.readFileSync(process.env.AWS_CONFIG_FILE, 'utf8');
}

if (process.env.STUB_AWS_LOG) {
  fs.appendFileSync(process.env.STUB_AWS_LOG, JSON.stringify({ argv, awsEnv, awsConfigContent }) + '\\n');
}

const failMatch = process.env.STUB_AWS_FAIL_MATCH;
if (failMatch && argv.some((arg) => arg.includes(failMatch))) {
  process.stderr.write('stub aws simulated error for ' + failMatch + '\\n');
  process.exit(1);
}

// aws s3api head-object --query ETag --output text prints the quoted ETag,
// newline terminated; the per-target verify reads v<version>/ and latest/ from
// this. STUB_AWS_HEAD_ETAG_VERSIONED answers every key by default; the two
// STUB_AWS_HEAD_ETAG_LATEST* vars override the latest/ key of exactly one
// endpoint (STUB_AWS_HEAD_ETAG_LATEST_FOR_ENDPOINT) so one target can mismatch
// while the other still matches. The two STUB_AWS_HEAD_ETAG_*_NONE_FOR_ENDPOINT
// vars make the matching key on one endpoint answer the way the real CLI does
// when the object carries no ETag field: the literal text None, unquoted.
if (argv[0] === 's3api' && argv[1] === 'head-object') {
  const keyIndex = argv.indexOf('--key');
  const endpointIndex = argv.indexOf('--endpoint-url');
  const key = keyIndex === -1 ? '' : argv[keyIndex + 1];
  const endpoint = endpointIndex === -1 ? '' : argv[endpointIndex + 1];
  const noneForEndpoint = key.includes('/latest/')
    ? process.env.STUB_AWS_HEAD_ETAG_LATEST_NONE_FOR_ENDPOINT
    : process.env.STUB_AWS_HEAD_ETAG_VERSIONED_NONE_FOR_ENDPOINT;
  if (noneForEndpoint && endpoint === noneForEndpoint) {
    process.stdout.write('None\\n');
  } else {
    let etag = process.env.STUB_AWS_HEAD_ETAG_VERSIONED || 'etag-1-28-2-abc123';
    const latestForEndpoint = process.env.STUB_AWS_HEAD_ETAG_LATEST_FOR_ENDPOINT;
    if (latestForEndpoint && endpoint === latestForEndpoint && key.includes('/latest/')) {
      etag = process.env.STUB_AWS_HEAD_ETAG_LATEST || 'etag-latest-other-release';
    }
    process.stdout.write('"' + etag + '"\\n');
  }
}

process.exit(0);
`;

const STUB_CURL_SOURCE = `#!/usr/bin/env node
const fs = require('node:fs');

const argv = process.argv.slice(2);
let dumpHeader = null;
let output = null;
let writeOut = null;
let url = null;

for (let i = 0; i < argv.length; i++) {
  const arg = argv[i];
  if (arg === '-D') {
    dumpHeader = argv[++i];
  } else if (arg === '-o') {
    output = argv[++i];
  } else if (arg === '-w') {
    writeOut = argv[++i];
  } else if (arg === '--max-time') {
    i++;
  } else if (!arg.startsWith('-')) {
    url = arg;
  }
}

if (process.env.STUB_CURL_LOG) {
  fs.appendFileSync(process.env.STUB_CURL_LOG, JSON.stringify({ argv, url }) + '\\n');
}

const status = process.env.STUB_CURL_STATUS || '200';
const etag = process.env.STUB_CURL_ETAG || 'etag-1-28-2-abc123';
const bodyVersion = process.env.STUB_CURL_VERSION || '1.28.2';

if (dumpHeader) {
  fs.writeFileSync(
    dumpHeader,
    'HTTP/2 ' + status + '\\r\\nETag: "' + etag + '"\\r\\nAge: 0\\r\\nX-Cache: MISS\\r\\n\\r\\n',
  );
}
if (output) {
  fs.writeFileSync(output, '"use strict";exports.version="' + bodyVersion + '";\\n');
}
if (writeOut === '%{http_code}') {
  process.stdout.write(status);
}

process.exit(Number(process.env.STUB_CURL_EXIT || '0'));
`;

const STUB_MKTEMP_SOURCE = `#!/usr/bin/env node
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const base = process.env.TMPDIR || os.tmpdir();

if (process.argv.slice(2).includes('-d')) {
  process.stdout.write(fs.mkdtempSync(path.join(base, 'verify-')) + '\\n');
} else {
  // mktemp without -d: a unique empty regular file (mode 0o600), like the
  // private AWS_CONFIG_FILE the script creates for each target.
  const dir = fs.mkdtempSync(path.join(base, 'stor-aws-cfg-'));
  const file = path.join(dir, 'aws-config');
  fs.writeFileSync(file, '', { mode: 0o600 });
  process.stdout.write(file + '\\n');
}
`;

const trackedTempDirs = [];

after(() => {
  for (const dir of trackedTempDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function createSandbox() {
  const workDir = mkdtempSync(join(tmpdir(), 'upload-cdn-test-'));
  trackedTempDirs.push(workDir);

  const binDir = join(workDir, 'bin');
  const distDir = join(workDir, 'packages', 'embed', 'dist');
  mkdirSync(binDir, { recursive: true });
  mkdirSync(distDir, { recursive: true });

  const awsBin = join(binDir, 'aws');
  const curlBin = join(binDir, 'curl');
  const mktempBin = join(binDir, 'mktemp');
  writeFileSync(awsBin, STUB_AWS_SOURCE);
  writeFileSync(curlBin, STUB_CURL_SOURCE);
  writeFileSync(mktempBin, STUB_MKTEMP_SOURCE);
  chmodSync(awsBin, 0o755);
  chmodSync(curlBin, 0o755);
  chmodSync(mktempBin, 0o755);

  // Build artifacts: .js, .cjs, .css, plus .map files that must stay off the CDN, and iframe.html.
  writeFileSync(join(distDir, 'embed.js'), `export const version = "${VERSION}";\n`);
  writeFileSync(join(distDir, 'embed.js.map'), '{"version":3,"file":"embed.js"}\n');
  writeFileSync(join(distDir, 'embed.audio.index.js'), 'export const audioChunk = true;\n');
  writeFileSync(join(distDir, 'embed.umd.cjs'), `"use strict";exports.version="${VERSION}";\n`);
  writeFileSync(join(distDir, 'embed.umd.cjs.map'), '{"version":3,"file":"embed.umd.cjs"}\n');
  writeFileSync(join(distDir, 'scarlett.css'), '.scarlett-player{display:block}\n');
  writeFileSync(join(distDir, 'scarlett.css.map'), '{"version":3,"file":"scarlett.css"}\n');
  writeFileSync(join(workDir, 'packages', 'embed', 'iframe.html'), '<!doctype html><html><body></body></html>\n');

  return {
    workDir,
    binDir,
    awsLog: join(workDir, 'aws-calls.jsonl'),
    curlLog: join(workDir, 'curl-calls.jsonl'),
  };
}

function readJsonLines(filePath) {
  if (!existsSync(filePath)) return [];
  const raw = readFileSync(filePath, 'utf8').trim();
  if (!raw) return [];
  return raw.split('\n').map((line) => JSON.parse(line));
}

function runUpload({ env = {}, args = [VERSION], cleanup = true } = {}) {
  const sandbox = createSandbox();
  try {
    const cleanEnv = { ...process.env };
    for (const key of Object.keys(cleanEnv)) {
      if (
        key.startsWith('B2_') ||
        key.startsWith('STOR_') ||
        key.startsWith('AWS_') ||
        key.startsWith('STUB_AWS_') ||
        key.startsWith('STUB_CURL_') ||
        key === 'VERIFY_ONLY' ||
        key === 'SKIP_VERIFY' ||
        key === 'CDN_BASE'
      ) {
        delete cleanEnv[key];
      }
    }

    const childEnv = {
      ...cleanEnv,
      PATH: `${sandbox.binDir}:${process.env.PATH || '/usr/bin:/bin'}`,
      TMPDIR: sandbox.workDir,
      STUB_AWS_LOG: sandbox.awsLog,
      STUB_CURL_LOG: sandbox.curlLog,
      STUB_CURL_VERSION: args[0] || VERSION,
      ...env,
    };

    const result = spawnSync('bash', [UPLOAD_SCRIPT, ...args], {
      cwd: sandbox.workDir,
      env: childEnv,
      encoding: 'utf8',
    });

    return {
      status: result.status,
      stdout: result.stdout || '',
      stderr: result.stderr || '',
      awsCalls: readJsonLines(sandbox.awsLog),
      curlCalls: readJsonLines(sandbox.curlLog),
      workDir: sandbox.workDir,
      cleanup: () => rmSync(sandbox.workDir, { recursive: true, force: true }),
    };
  } finally {
    if (cleanup) {
      rmSync(sandbox.workDir, { recursive: true, force: true });
    }
  }
}

function flagValue(argv, flag) {
  const idx = argv.indexOf(flag);
  return idx === -1 ? undefined : argv[idx + 1];
}

/** Text of a top-level job block (from `  <name>:` to the next top-level job or EOF). */
function jobBlock(text, name) {
  const lines = text.split('\n');
  const start = lines.findIndex((l) => l === `  ${name}:`);
  assert.notEqual(start, -1, `job ${name} not found`);
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (/^ {2}[A-Za-z0-9_-]+:\s*$/.test(lines[i])) {
      end = i;
      break;
    }
  }
  return lines.slice(start, end).join('\n');
}

/** Text of a named step within a job block (to the next step or the end of the block). */
function stepBlock(job, name) {
  const lines = job.split('\n');
  const start = lines.findIndex((l) => l === `      - name: ${name}`);
  assert.notEqual(start, -1, `step ${name} not found`);
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (/^ {6}- /.test(lines[i])) {
      end = i;
      break;
    }
  }
  return lines.slice(start, end).join('\n');
}

describe('scripts/upload-cdn.sh credential validation', () => {
  it('fails closed listing every missing variable across both B2_* and STOR_DTW_01_* without calling aws', () => {
    const partialEnv = { ...ALL_ENV };
    const expectedMissing = [
      'B2_SECRET_KEY',
      'B2_BUCKET',
      'STOR_DTW_01_ACCESS_KEY',
      'STOR_DTW_01_ENDPOINT',
      'STOR_DTW_01_REGION',
    ];
    for (const key of expectedMissing) {
      delete partialEnv[key];
    }

    const res = runUpload({ env: partialEnv });
    assert.equal(res.status, 1);
    assert.equal(res.awsCalls.length, 0);
    assert.match(res.stderr, /missing required environment variables:/);
    for (const missingVar of expectedMissing) {
      assert.match(res.stderr, new RegExp(`\\b${missingVar}\\b`), `expected stderr to name ${missingVar}`);
    }
    for (const presentVar of Object.keys(partialEnv)) {
      assert.doesNotMatch(res.stderr, new RegExp(`\\b${presentVar}\\b`));
    }
  });

  it('fails closed naming all 5 STOR_DTW_01_* variables when only B2_* variables are set', () => {
    const res = runUpload({ env: { ...B2_ENV } });
    assert.equal(res.status, 1);
    assert.equal(res.awsCalls.length, 0);
    for (const storVar of Object.keys(STOR_DTW_01_ENV)) {
      assert.match(res.stderr, new RegExp(`\\b${storVar}\\b`), `expected stderr to name ${storVar}`);
    }
  });
});

describe('scripts/upload-cdn.sh dual-target upload', () => {
  it('uploads .js, .cjs, .css and iframe.html (excluding .map) to both B2 and STOR_DTW_01 with isolated credentials and no secret output', () => {
    const res = runUpload({
      env: {
        ...ALL_ENV,
        // Ambient developer-shell AWS settings must never leak into either target.
        AWS_PROFILE: 'ambient-dev-profile',
        AWS_CONFIG_FILE: '/nonexistent/ambient-aws-config',
        AWS_SESSION_TOKEN: 'ambient-sts-session-token',
        AWS_SECURITY_TOKEN: 'ambient-legacy-security-token',
        AWS_DEFAULT_PROFILE: 'ambient-default-profile',
      },
      cleanup: false,
    });
    assert.equal(res.status, 0, `expected exit 0, got ${res.status}: ${res.stderr}`);

    const combinedOutput = `${res.stdout}\n${res.stderr}`;
    for (const secret of SECRET_VALUES) {
      assert.ok(!combinedOutput.includes(secret), 'stdout/stderr must never contain secret key values');
    }

    // Non-secret target metadata is logged for both targets.
    assert.ok(res.stdout.includes(B2_ENV.B2_BUCKET));
    assert.ok(res.stdout.includes(B2_ENV.B2_ENDPOINT));
    assert.ok(res.stdout.includes(B2_ENV.B2_REGION));
    assert.ok(res.stdout.includes(STOR_DTW_01_ENV.STOR_DTW_01_BUCKET));
    assert.ok(res.stdout.includes(STOR_DTW_01_ENV.STOR_DTW_01_ENDPOINT));
    assert.ok(res.stdout.includes(STOR_DTW_01_ENV.STOR_DTW_01_REGION));

    // Source maps must never be uploaded.
    assert.ok(
      !res.awsCalls.some((call) => call.argv.some((arg) => arg.endsWith('.map'))),
      '.map files must not be uploaded',
    );

    const expectedArtifacts = [
      { name: 'embed.audio.index.js', contentType: 'application/javascript' },
      { name: 'embed.js', contentType: 'application/javascript' },
      { name: 'embed.umd.cjs', contentType: 'application/javascript' },
      { name: 'scarlett.css', contentType: 'text/css' },
      { name: 'iframe.html', contentType: 'text/html' },
    ];

    // 5 artifacts * 2 targets * 2 prefixes (v<VERSION> and latest) = 20 aws
    // s3 cp calls, plus 4 head-object calls from the per-target verify
    // (2 prefixes * 2 targets) run after the uploads.
    const cpCalls = res.awsCalls.filter((c) => c.argv[0] === 's3' && c.argv[1] === 'cp');
    const headCalls = res.awsCalls.filter((c) => c.argv[0] === 's3api' && c.argv[1] === 'head-object');
    assert.equal(cpCalls.length, expectedArtifacts.length * 4);
    assert.equal(headCalls.length, 4);

    for (const call of cpCalls) {
      assert.deepEqual(call.argv.slice(0, 3), ['s3', 'cp', call.argv[2]]);
      assert.ok(call.argv.includes('--only-show-errors'), 'must pass --only-show-errors');
      assert.ok(
        !call.argv.some((arg) => arg.includes('addressing')),
        'must not pass any addressing-style flags',
      );
      assert.equal(call.awsEnv.AWS_REQUEST_CHECKSUM_CALCULATION, 'when_required');
      assert.equal(call.awsEnv.AWS_RESPONSE_CHECKSUM_VALIDATION, 'when_required');
    }

    const targets = [
      {
        label: 'B2',
        bucket: B2_ENV.B2_BUCKET,
        endpoint: B2_ENV.B2_ENDPOINT,
        region: B2_ENV.B2_REGION,
        accessKey: B2_ENV.B2_ACCESS_KEY,
        secretKey: B2_ENV.B2_SECRET_KEY,
        otherAccessKey: STOR_DTW_01_ENV.STOR_DTW_01_ACCESS_KEY,
        otherSecretKey: STOR_DTW_01_ENV.STOR_DTW_01_SECRET_KEY,
      },
      {
        label: 'STOR_DTW_01',
        bucket: STOR_DTW_01_ENV.STOR_DTW_01_BUCKET,
        endpoint: STOR_DTW_01_ENV.STOR_DTW_01_ENDPOINT,
        region: STOR_DTW_01_ENV.STOR_DTW_01_REGION,
        accessKey: STOR_DTW_01_ENV.STOR_DTW_01_ACCESS_KEY,
        secretKey: STOR_DTW_01_ENV.STOR_DTW_01_SECRET_KEY,
        otherAccessKey: B2_ENV.B2_ACCESS_KEY,
        otherSecretKey: B2_ENV.B2_SECRET_KEY,
      },
    ];

    let storConfigPath = null;
    let b2ConfigPath = null;
    for (const target of targets) {
      const targetCalls = res.awsCalls.filter((c) => c.argv[3]?.startsWith(`s3://${target.bucket}/`));
      assert.equal(targetCalls.length, expectedArtifacts.length * 2, `expected 10 calls for ${target.label}`);

      for (const call of targetCalls) {
        assert.equal(flagValue(call.argv, '--endpoint-url'), target.endpoint);
        assert.equal(call.awsEnv.AWS_ACCESS_KEY_ID, target.accessKey);
        assert.equal(call.awsEnv.AWS_SECRET_ACCESS_KEY, target.secretKey);
        assert.equal(call.awsEnv.AWS_DEFAULT_REGION, target.region);
        assert.notEqual(call.awsEnv.AWS_ACCESS_KEY_ID, target.otherAccessKey);
        assert.notEqual(call.awsEnv.AWS_SECRET_ACCESS_KEY, target.otherSecretKey);
        assert.equal(call.awsEnv.AWS_SESSION_TOKEN, undefined);
        assert.equal(call.awsEnv.AWS_SECURITY_TOKEN, undefined);
        assert.equal(call.awsEnv.AWS_DEFAULT_PROFILE, undefined);

        if (target.label === 'STOR_DTW_01') {
          // Path-style addressing forced via a private AWS config + default profile.
          assert.equal(call.awsEnv.AWS_PROFILE, 'default');
          assert.ok(call.awsEnv.AWS_CONFIG_FILE, 'STOR_DTW_01 calls must pass a private AWS_CONFIG_FILE');
          assert.notEqual(call.awsEnv.AWS_CONFIG_FILE, '/nonexistent/ambient-aws-config');
          storConfigPath = call.awsEnv.AWS_CONFIG_FILE;
          assert.match(call.awsConfigContent, /\[default\]/);
          assert.match(call.awsConfigContent, /s3 =/);
          assert.match(call.awsConfigContent, /addressing_style = path/);
        } else {
          // B2: private minimal config + default profile. The file needs no
          // addressing_style (B2 has wildcard DNS); it exists so the ambient
          // ~/.aws/config profile can never leak into the calls.
          assert.equal(call.awsEnv.AWS_PROFILE, 'default');
          assert.ok(call.awsEnv.AWS_CONFIG_FILE, 'B2 calls must pass a private AWS_CONFIG_FILE');
          assert.notEqual(call.awsEnv.AWS_CONFIG_FILE, '/nonexistent/ambient-aws-config');
          assert.match(call.awsConfigContent, /\[default\]/);
          assert.doesNotMatch(call.awsConfigContent, /addressing_style|role_arn/);
          b2ConfigPath = call.awsEnv.AWS_CONFIG_FILE;
        }
      }

      for (const artifact of expectedArtifacts) {
        const versionedDest = `s3://${target.bucket}/scarlett-player/v${VERSION}/${artifact.name}`;
        const latestDest = `s3://${target.bucket}/scarlett-player/latest/${artifact.name}`;

        const versionedCall = targetCalls.find((c) => c.argv[3] === versionedDest);
        assert.ok(versionedCall, `missing versioned upload ${versionedDest}`);
        assert.equal(flagValue(versionedCall.argv, '--content-type'), artifact.contentType);
        assert.equal(flagValue(versionedCall.argv, '--cache-control'), 'public, max-age=31536000, immutable');

        const latestCall = targetCalls.find((c) => c.argv[3] === latestDest);
        assert.ok(latestCall, `missing latest upload ${latestDest}`);
        assert.equal(flagValue(latestCall.argv, '--content-type'), artifact.contentType);
        assert.equal(flagValue(latestCall.argv, '--cache-control'), 'public, max-age=3600');
      }
    }

    // The private AWS config files are removed when the script exits.
    assert.ok(storConfigPath, 'expected at least one STOR_DTW_01 call carrying AWS_CONFIG_FILE');
    assert.ok(!existsSync(storConfigPath), 'the private AWS_CONFIG_FILE must not survive script exit');
    assert.ok(b2ConfigPath, 'expected at least one B2 call carrying AWS_CONFIG_FILE');
    assert.ok(!existsSync(b2ConfigPath), 'the private B2 AWS_CONFIG_FILE must not survive script exit');
    res.cleanup();
  });
});

describe('scripts/upload-cdn.sh fail-closed on target upload errors', () => {
  it('exits non-zero when aws fails on a B2 upload', () => {
    const res = runUpload({
      env: {
        ...ALL_ENV,
        STUB_AWS_FAIL_MATCH: B2_ENV.B2_ENDPOINT,
      },
    });
    assert.notEqual(res.status, 0);
    assert.doesNotMatch(res.stdout, /Done\. CDN URLs:/);
    const storCalls = res.awsCalls.filter((c) => c.argv[3]?.startsWith(`s3://${STOR_DTW_01_ENV.STOR_DTW_01_BUCKET}/`));
    assert.equal(storCalls.length, 0);
  });

  it('exits non-zero when aws succeeds on B2 but fails on a STOR_DTW_01 upload', () => {
    const res = runUpload({
      env: {
        ...ALL_ENV,
        STUB_AWS_FAIL_MATCH: STOR_DTW_01_ENV.STOR_DTW_01_ENDPOINT,
      },
      cleanup: false,
    });
    assert.notEqual(res.status, 0);
    assert.doesNotMatch(res.stdout, /Done\. CDN URLs:/);
    const b2Calls = res.awsCalls.filter((c) => c.argv[3]?.startsWith(`s3://${B2_ENV.B2_BUCKET}/`));
    const storCalls = res.awsCalls.filter((c) => c.argv[3]?.startsWith(`s3://${STOR_DTW_01_ENV.STOR_DTW_01_BUCKET}/`));
    assert.ok(b2Calls.length > 0, 'expected B2 upload to run before STOR_DTW_01 failed');
    assert.equal(storCalls.length, 1, 'expected failure on first STOR_DTW_01 aws call to abort immediately');

    // The EXIT trap must remove the private AWS config even on the failure path.
    const storConfigPath = storCalls[0].awsEnv.AWS_CONFIG_FILE;
    assert.ok(storConfigPath, 'expected the failed STOR_DTW_01 call to carry AWS_CONFIG_FILE');
    assert.ok(!existsSync(storConfigPath), 'the private AWS_CONFIG_FILE must not survive a failed upload');
    res.cleanup();
  });
});

describe('scripts/upload-cdn.sh private AWS config for B2', () => {
  it('gives every B2 aws call a private AWS_CONFIG_FILE so an ambient profile cannot leak', () => {
    const ambientConfig = '/nonexistent/ambient-aws-config';
    const res = runUpload({
      env: {
        ...ALL_ENV,
        // Ambient developer-shell AWS settings must never reach B2 calls: the
        // global unset clears only env vars, so without a private config file
        // the AWS CLI falls back to its default config location.
        AWS_PROFILE: 'ambient-dev-profile',
        AWS_CONFIG_FILE: ambientConfig,
        AWS_DEFAULT_PROFILE: 'ambient-default-profile',
        AWS_SESSION_TOKEN: 'ambient-sts-session-token',
        AWS_SECURITY_TOKEN: 'ambient-legacy-security-token',
      },
      cleanup: false,
    });
    assert.equal(res.status, 0, `expected exit 0, got ${res.status}: ${res.stderr}`);

    const b2Calls = res.awsCalls.filter((c) => c.argv[3]?.startsWith(`s3://${B2_ENV.B2_BUCKET}/`));
    assert.ok(b2Calls.length > 0, 'expected B2 upload calls');

    let b2ConfigPath = null;
    for (const call of b2Calls) {
      assert.ok(
        call.awsEnv.AWS_CONFIG_FILE,
        'B2 calls must pass a private AWS_CONFIG_FILE (the ambient profile would otherwise leak in)',
      );
      assert.notEqual(
        call.awsEnv.AWS_CONFIG_FILE,
        ambientConfig,
        'the ambient AWS_CONFIG_FILE must never reach a B2 call',
      );
      assert.equal(call.awsEnv.AWS_PROFILE, 'default');
      assert.equal(call.awsEnv.AWS_DEFAULT_PROFILE, undefined);
      assert.equal(call.awsEnv.AWS_SESSION_TOKEN, undefined);
      assert.equal(call.awsEnv.AWS_SECURITY_TOKEN, undefined);
      assert.notEqual(
        call.awsConfigContent,
        null,
        'the private config must be a real file the aws stub could read',
      );
      assert.match(call.awsConfigContent, /\[default\]/);
      b2ConfigPath = call.awsEnv.AWS_CONFIG_FILE;
    }

    assert.ok(b2ConfigPath, 'expected at least one B2 call carrying AWS_CONFIG_FILE');
    assert.ok(!existsSync(b2ConfigPath), 'the private B2 AWS_CONFIG_FILE must not survive script exit');
    res.cleanup();
  });
});

describe('scripts/upload-cdn.sh per-target verify', () => {
  it('heads both prefixes directly on each target endpoint with that target credentials and private config', () => {
    const res = runUpload({ env: { ...ALL_ENV }, cleanup: false });
    assert.equal(res.status, 0, `expected exit 0, got ${res.status}: ${res.stderr}`);

    const headCalls = res.awsCalls.filter((c) => c.argv[0] === 's3api' && c.argv[1] === 'head-object');
    const expectedKeys = [
      `scarlett-player/v${VERSION}/embed.umd.cjs`,
      'scarlett-player/latest/embed.umd.cjs',
    ].sort();

    const targets = [
      {
        label: 'B2',
        endpoint: B2_ENV.B2_ENDPOINT,
        region: B2_ENV.B2_REGION,
        accessKey: B2_ENV.B2_ACCESS_KEY,
        secretKey: B2_ENV.B2_SECRET_KEY,
        otherAccessKey: STOR_DTW_01_ENV.STOR_DTW_01_ACCESS_KEY,
      },
      {
        label: 'STOR_DTW_01',
        endpoint: STOR_DTW_01_ENV.STOR_DTW_01_ENDPOINT,
        region: STOR_DTW_01_ENV.STOR_DTW_01_REGION,
        accessKey: STOR_DTW_01_ENV.STOR_DTW_01_ACCESS_KEY,
        secretKey: STOR_DTW_01_ENV.STOR_DTW_01_SECRET_KEY,
        otherAccessKey: B2_ENV.B2_ACCESS_KEY,
      },
    ];

    for (const target of targets) {
      const forTarget = headCalls.filter((c) => flagValue(c.argv, '--endpoint-url') === target.endpoint);
      assert.equal(
        forTarget.length,
        2,
        `expected head-object on ${target.label}'s own endpoint for both prefixes, got ${forTarget.length}`,
      );
      assert.deepEqual(
        forTarget.map((c) => flagValue(c.argv, '--key')).sort(),
        expectedKeys,
        `expected v${VERSION}/ and latest/ keys on ${target.label}`,
      );
      for (const call of forTarget) {
        assert.equal(flagValue(call.argv, '--query'), 'ETag');
        assert.equal(flagValue(call.argv, '--output'), 'text');
        assert.equal(call.awsEnv.AWS_ACCESS_KEY_ID, target.accessKey);
        assert.equal(call.awsEnv.AWS_SECRET_ACCESS_KEY, target.secretKey);
        assert.equal(call.awsEnv.AWS_DEFAULT_REGION, target.region);
        assert.notEqual(call.awsEnv.AWS_ACCESS_KEY_ID, target.otherAccessKey);
        assert.ok(call.awsEnv.AWS_CONFIG_FILE, `${target.label} head-object must carry a private AWS_CONFIG_FILE`);
        assert.notEqual(call.awsEnv.AWS_CONFIG_FILE, '/nonexistent/ambient-aws-config');
        assert.equal(call.awsEnv.AWS_SESSION_TOKEN, undefined);
      }
    }
    assert.equal(headCalls.length, 4, 'expected exactly two head-object calls per target');
    res.cleanup();
  });

  it('fails the publish when one target latest/ ETag does not match its versioned ETag', () => {
    const res = runUpload({
      env: {
        ...ALL_ENV,
        // Only the STOR_DTW_01 endpoint's latest/ key answers with a stale
        // ETag: B2 must be checked first and pass, then STOR_DTW_01 must fail.
        STUB_AWS_HEAD_ETAG_LATEST_FOR_ENDPOINT: STOR_DTW_01_ENV.STOR_DTW_01_ENDPOINT,
        STUB_AWS_HEAD_ETAG_LATEST: 'etag-latest-from-another-release',
      },
      cleanup: false,
    });
    assert.notEqual(res.status, 0, 'a latest/ ETag mismatch on one target must fail the publish');
    assert.doesNotMatch(res.stdout, /Done\. CDN URLs:/);
    assert.match(res.stderr, /latest\/embed\.umd\.cjs is not v1\.28\.2/);
    assert.ok(
      res.stderr.includes(STOR_DTW_01_ENV.STOR_DTW_01_ENDPOINT),
      'the mismatch error must name the failing target endpoint',
    );

    const headCalls = res.awsCalls.filter((c) => c.argv[0] === 's3api' && c.argv[1] === 'head-object');
    const b2Head = headCalls.filter((c) => flagValue(c.argv, '--endpoint-url') === B2_ENV.B2_ENDPOINT);
    const storHead = headCalls.filter((c) => flagValue(c.argv, '--endpoint-url') === STOR_DTW_01_ENV.STOR_DTW_01_ENDPOINT);
    assert.equal(b2Head.length, 2, 'expected B2 to be verified (and pass) before the STOR_DTW_01 mismatch');
    assert.equal(storHead.length, 2, 'expected STOR_DTW_01 to be verified directly too');
    res.cleanup();
  });

  it('fails the publish when head-object cannot read the object on a target', () => {
    const res = runUpload({
      env: {
        ...ALL_ENV,
        STUB_AWS_FAIL_MATCH: 'head-object',
      },
      cleanup: false,
    });
    assert.notEqual(res.status, 0, 'a failed head-object must fail the publish');
    assert.doesNotMatch(res.stdout, /Done\. CDN URLs:/);
    assert.match(res.stderr, /could not read s3:\/\//);
    res.cleanup();
  });

  it('fails the publish with "returned no ETag" when a target v<version>/ HEAD has no ETag (the CLI prints None)', () => {
    const res = runUpload({
      env: {
        ...ALL_ENV,
        // Only STOR_DTW_01's v<version>/ key answers without an ETag field:
        // `aws s3api head-object --query ETag --output text` prints the literal
        // string `None` for an absent field, not an empty value.
        STUB_AWS_HEAD_ETAG_VERSIONED_NONE_FOR_ENDPOINT: STOR_DTW_01_ENV.STOR_DTW_01_ENDPOINT,
      },
    });
    assert.notEqual(res.status, 0, 'a missing ETag on the versioned HEAD must fail the publish');
    assert.match(res.stderr, /returned no ETag/, 'the missing-ETag guard must catch the literal `None`, not treat it as an ETag');
    assert.doesNotMatch(res.stderr, /is not v1\.28\.2/, '`None` is a missing field, never a real ETag mismatch');
    assert.doesNotMatch(res.stdout, /Done\. CDN URLs:/);
  });

  it('fails the publish when both HEADs on a target lack an ETag (None == None must not pass vacuously)', () => {
    const res = runUpload({
      env: {
        ...ALL_ENV,
        // Both prefixes on STOR_DTW_01 answer without an ETag: before the fix
        // these compared equal ("None" == "None") and the target passed the
        // per-target verify without either object actually being checked.
        STUB_AWS_HEAD_ETAG_VERSIONED_NONE_FOR_ENDPOINT: STOR_DTW_01_ENV.STOR_DTW_01_ENDPOINT,
        STUB_AWS_HEAD_ETAG_LATEST_NONE_FOR_ENDPOINT: STOR_DTW_01_ENV.STOR_DTW_01_ENDPOINT,
      },
    });
    assert.notEqual(res.status, 0, 'a target whose two HEADs both lack an ETag must not pass vacuously');
    assert.match(res.stderr, /returned no ETag/);
    assert.doesNotMatch(res.stdout, /Done\. CDN URLs:/);
  });
});

describe('scripts/upload-cdn.sh SKIP_VERIFY=1 mode', () => {
  it('uploads without any verification at all: zero head-object and zero curl calls', () => {
    const res = runUpload({ env: { ...ALL_ENV, SKIP_VERIFY: '1' } });
    assert.equal(res.status, 0, `expected exit 0, got ${res.status}: ${res.stderr}`);
    const headCalls = res.awsCalls.filter((c) => c.argv[0] === 's3api');
    assert.equal(headCalls.length, 0, 'SKIP_VERIFY=1 means uploads without the check: no per-target verify either');
    assert.equal(res.curlCalls.length, 0, 'SKIP_VERIFY=1 must make no curl calls');
    assert.match(res.stdout, /Done\. CDN URLs:/);
  });
});

describe('scripts/upload-cdn.sh VERIFY_ONLY=1 mode', () => {
  it('succeeds without B2_* or STOR_DTW_01_* secrets, makes zero aws calls, and verifies CDN URLs via curl', () => {
    const cdnBase = 'https://cdn.example.test/scarlett-player';
    const res = runUpload({
      env: {
        VERIFY_ONLY: '1',
        CDN_BASE: cdnBase,
      },
    });

    assert.equal(res.status, 0, `expected exit 0, got ${res.status}: ${res.stderr}`);
    assert.equal(res.awsCalls.length, 0);
    assert.equal(res.curlCalls.length, 3);
    assert.equal(res.curlCalls[0].url, `${cdnBase}/v${VERSION}/embed.umd.cjs`);
    assert.match(res.curlCalls[1].url, new RegExp(`^${cdnBase}/latest/embed\\.umd\\.cjs\\?verify=`));
    assert.equal(res.curlCalls[2].url, `${cdnBase}/latest/embed.umd.cjs`);
    assert.match(res.stdout, /Verified\. CDN URLs:/);
  });

  it('stays zero-AWS even with credentials and an ambient AWS config present (the per-target verify never runs here)', () => {
    const cdnBase = 'https://cdn.example.test/scarlett-player';
    const res = runUpload({
      env: {
        VERIFY_ONLY: '1',
        CDN_BASE: cdnBase,
        ...ALL_ENV,
        AWS_CONFIG_FILE: '/nonexistent/ambient-aws-config',
        AWS_PROFILE: 'ambient-dev-profile',
        AWS_SESSION_TOKEN: 'ambient-sts-session-token',
      },
    });

    assert.equal(res.status, 0, `expected exit 0, got ${res.status}: ${res.stderr}`);
    assert.equal(
      res.awsCalls.length,
      0,
      'VERIFY_ONLY must stay credential-free: the per-target head-object verify must not run in this mode',
    );
    assert.equal(res.curlCalls.length, 3);
    assert.match(res.stdout, /Verified\. CDN URLs:/);
  });
});

describe('release.yml cdn job Deploy to TSP Assets contract', () => {
  it('wires all 10 B2_* and STOR_DTW_01_* secrets into the Deploy to TSP Assets step env block', () => {
    const workflow = readFileSync(RELEASE_YML, 'utf8');
    const cdnJob = jobBlock(workflow, 'cdn');
    const deployStep = stepBlock(cdnJob, 'Deploy to TSP Assets');

    const expectedVars = [
      'B2_ACCESS_KEY',
      'B2_SECRET_KEY',
      'B2_ENDPOINT',
      'B2_REGION',
      'B2_BUCKET',
      'STOR_DTW_01_ACCESS_KEY',
      'STOR_DTW_01_SECRET_KEY',
      'STOR_DTW_01_ENDPOINT',
      'STOR_DTW_01_REGION',
      'STOR_DTW_01_BUCKET',
    ];

    for (const varName of expectedVars) {
      assert.match(
        deployStep,
        new RegExp(`^ {10}${varName}: \\$\\{\\{ secrets\\.${varName} \\}\\}$`, 'm'),
        `expected Deploy to TSP Assets step env to map ${varName} to secrets.${varName}`,
      );
    }

    assert.doesNotMatch(
      workflow,
      /\bSTOR_(ACCESS_KEY|SECRET_KEY|ENDPOINT|REGION|BUCKET)\b/,
      'release.yml must use STOR_DTW_01_* everywhere, never bare STOR_*',
    );
  });
});
