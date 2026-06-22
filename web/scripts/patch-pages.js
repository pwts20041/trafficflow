const fs = require('fs');
const path = require('path');

function walk(dir, files = []) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) walk(p, files);
    else if (name === 'page.tsx') files.push(p);
  }
  return files;
}

const root = path.join(__dirname, '..', 'src', 'app');
for (const file of walk(root)) {
  if (file.includes('accept-terms')) continue;
  let c = fs.readFileSync(file, 'utf8');
  if (!c.includes('getSession')) continue;
  c = c.replace(/import \{ redirect \} from 'next\/navigation';\r?\n/g, '');
  c = c.replace("import { getSession } from '@/lib/auth';", "import { requirePageSession } from '@/lib/auth';");
  c = c.replace(
    /const session = await getSession\(\);\s*if \(!session\) redirect\('\/login'\);\s*/g,
    'const session = await requirePageSession();\n\n  '
  );
  fs.writeFileSync(file, c);
  console.log('updated', file);
}
