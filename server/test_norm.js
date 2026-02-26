const fs = require('fs');

const progCsv = fs.readFileSync('rennersprogramma.csv', 'utf8');
const histCsv = fs.readFileSync('historische_punten_mannen.csv', 'utf8');

const t2 = 'POGAČAR Tadej'.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const t1 = 'POGACAR Tadej'.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
console.log('Normalized 1:', t1);
console.log('Normalized 2:', t2);
console.log('Matches:', t1 === t2);
