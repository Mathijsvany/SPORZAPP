// scrape_rules_and_data.js
// Node script to fetch Sporza Wielermanager 2026 rules and rider/race data.
// Uses axios for HTTP requests and cheerio for HTML parsing.

import axios from 'axios';
import * as cheerio from 'cheerio';
import fs from 'fs';
import path from 'path';

const RULES_URL = 'https://wielermanager.sporza.be/vrjr-m-26/rules';
const DATA_URL = 'https://www.deleadout.com/sporzawielermanager';

async function fetchRules() {
    const { data } = await axios.get(RULES_URL);
    const $ = cheerio.load(data);
    const sections = {};
    // The page uses h2 for main sections (Basisregels, Puntentelling, etc.)
    $('h2').each((_, el) => {
        const title = $(el).text().trim();
        const content = [];
        let sibling = $(el).next();
        while (sibling.length && !sibling.is('h2')) {
            content.push(sibling.text().trim());
            sibling = sibling.next();
        }
        sections[title] = content.join('\n');
    });
    const outPath = path.resolve('data', 'rules.json');
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(sections, null, 2), 'utf-8');
    console.log('Rules saved to', outPath);
}

async function fetchRiderData() {
    const { data } = await axios.get(DATA_URL);
    const $ = cheerio.load(data);
    const riders = [];
    // Assume a table with class .rider-table exists. Adjust selectors if needed.
    $('table tr').each((_, row) => {
        const cols = $(row).find('td');
        if (cols.length === 0) return; // skip header
        const name = $(cols[0]).text().trim();
        const team = $(cols[1]).text().trim();
        const cost = parseFloat($(cols[2]).text().trim().replace(/[^0-9.]/g, ''));
        const historicPoints = parseFloat($(cols[3]).text().trim().replace(/[^0-9.]/g, ''));
        const typeBreakdown = $(cols[4]).text().trim(); // e.g., "Big:10 Small:5"
        riders.push({ name, team, cost, historicPoints, typeBreakdown });
    });
    const outPath = path.resolve('data', 'riders.json');
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(riders, null, 2), 'utf-8');
    console.log('Rider data saved to', outPath);
}

async function main() {
    try {
        await fetchRules();
        await fetchRiderData();
        console.log('All data fetched successfully');
    } catch (err) {
        console.error('Error during scraping:', err);
        process.exit(1);
    }
}

main();
