const fs = require('fs');

const progCsv = fs.readFileSync('rennersprogramma.csv', 'utf8');
const histCsv = fs.readFileSync('historische_punten_mannen.csv', 'utf8');
const pcsJson = JSON.parse(fs.readFileSync('pcs_data.json', 'utf8'))["2026"];

function normalizeName(name) {
    if (!name) return "";
    return name.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

// 1. Get Pogacar hist
const histLines = histCsv.split('\n');
let pogaHist = null;
for (let i = 1; i < histLines.length; i++) {
    const row = histLines[i].match(/(?:\"([^\"]*)\")|([^,]+)/g)?.map(p => p.replace(/(^"|"$)/g, '').trim()) || [];
    if (row[0] && row[0].includes('OGA')) {
        pogaHist = {
            name: row[0],
            p2021: parseInt(row[1]) || 0,
            p2022: parseInt(row[2]) || 0,
            p2023: parseInt(row[3]) || 0,
            p2024: parseInt(row[4]) || 0,
            p2025: parseInt(row[5]) || 0
        };
    }
}
console.log("Hist:", pogaHist);

// 2. Get Pogacar Prog
const progLines = progCsv.split('\n');
let pogaProg = null;
for (let i = 1; i < progLines.length; i++) {
    const regex = /,(?=(?:(?:[^"]*"){2})*[^"]*$)/;
    const row = progLines[i].split(regex).map(p => p.replace(/(^"|"$)/g, '').trim());
    if (row[0] && row[0].includes('OGA')) {
        pogaProg = {
            name: row[0],
            prijs: parseFloat(row[1]),
            naces: parseInt(row[25]) || 0,
            row: row
        }
    }
}
console.log("Prog:", pogaProg?.name, "Prijs:", pogaProg?.prijs);

// 3. PCS Score
console.log("PCS Score:", pcsJson["POGA\u010cAR Tadej"]); // Pogačar Tadej
