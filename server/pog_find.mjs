import fs from 'fs';
const data = JSON.parse(fs.readFileSync('../src/data/renners.json', 'utf8'));
const pog = data.filter(r => r.naam.toLowerCase().includes('poga'));
fs.writeFileSync('pog_out.json', JSON.stringify(pog, null, 2));
console.log('Done');
