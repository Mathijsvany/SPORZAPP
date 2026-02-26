const d = require('../src/data/renners.json');
const o = d.filter(r => r.isOutsider).sort((a, b) => b.outsiderScore - a.outsiderScore).slice(0, 15);
o.forEach(r => console.log(r.naam, r.prijs + 'M', 'PCS:' + r.pcsScore, 'Proj:' + r.verwachtePunten, 'Out:' + r.outsiderScore));
console.log('Total outsiders:', d.filter(r => r.isOutsider).length);
// Also show top form multipliers
const topForm = d.filter(r => r.formMultiplier > 1.0).sort((a, b) => b.formMultiplier - a.formMultiplier).slice(0, 10);
console.log('\nTop Form Multipliers:');
topForm.forEach(r => console.log(r.naam, r.prijs + 'M', 'Form:' + r.formMultiplier, 'Proj:' + r.verwachtePunten));
