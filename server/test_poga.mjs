import fs from 'fs';
const data = JSON.parse(fs.readFileSync('../src/data/renners.json', 'utf8'));
const p = data.find(r => r.naam.toLowerCase().includes('poga'));
console.log(JSON.stringify(p, null, 2));
