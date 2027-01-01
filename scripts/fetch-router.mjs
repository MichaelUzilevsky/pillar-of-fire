// Downloads the iPhone build of the Valhalla router and checks it is exactly the expected file.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const VERSION = '0.6.6';
const SHA256 = 'b28e73f6d314fa7fea9f27f1ce8683867f3afec920411d35dddeb8419bbc5518';
const URL_ = `https://github.com/Rallista/valhalla-mobile/releases/download/${VERSION}/valhalla-wrapper.xcframework.zip`;

const vendor = join(dirname(fileURLToPath(import.meta.url)), '../modules/valhalla/router/vendor');
const stamp = join(vendor, 'version.txt');
if (existsSync(stamp) && readFileSync(stamp, 'utf8') === SHA256) {
  console.log('Offline router already in place.');
  process.exit(0);
}
console.log(`Downloading the offline router ${VERSION}...`);
const response = await fetch(URL_);
if (!response.ok) throw new Error(`Download failed: ${response.status}`);
const zip = Buffer.from(await response.arrayBuffer());
const actual = createHash('sha256').update(zip).digest('hex');
if (actual !== SHA256) throw new Error(`Wrong file: expected ${SHA256}, got ${actual}`);
rmSync(vendor, { recursive: true, force: true });
mkdirSync(vendor, { recursive: true });
const file = join(vendor, 'router.zip');
writeFileSync(file, zip);
execFileSync('unzip', ['-q', file, '-d', vendor]);
rmSync(file);
writeFileSync(stamp, SHA256);
console.log('Offline router ready.');
