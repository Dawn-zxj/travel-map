import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

for (const dir of ['scripts', 'src', 'tests']) {
  for (const file of fs.readdirSync(dir).filter(name => /[.]m?js$/.test(name))) {
    execFileSync(process.execPath, ['--check', `${dir}/${file}`], { stdio: 'inherit' });
  }
}
console.log('JavaScript syntax OK');
