import { chromium } from 'playwright';
import fs from 'fs/promises';

// This script scrapes the current seaon's ProCyclingStats rankings to determine "Current Form"
async function scrapePCS() {
    console.log("Starting ProCyclingStats Scraper for 2026/2025 Season Rankings...");
    const browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();

    // We scrape 2026 first (current form), and optionally 2025 if needed for highly weighted recent data
    const pcsData = {};

    try {
        console.log("Navigating to PCS 2026 Rankings...");
        // PCS blocks basic fetch requests with 403, but Playwright works.
        await page.goto("https://www.procyclingstats.com/rankings.php?id=rider&nation=&team=&page=0&prev_id=0&category=2&season=2026", { waitUntil: 'domcontentloaded', timeout: 30000 });

        // PCS takes a moment to render the table sometimes
        await page.waitForTimeout(2000);

        // Extract the table data. Look for rows in the ranking table.
        const riders2026 = await page.evaluate(() => {
            const results = {};
            const rows = document.querySelectorAll('tbody tr');
            for (let i = 0; i < rows.length; i++) {
                const tds = rows[i].querySelectorAll('td');
                if (tds.length >= 6) {
                    // PCS ranking tables usually have: rank, prev_rank, rider(with team), points, etc.
                    // The exact column index for points might vary slightly based on the specific ranking view, 
                    // but usually name is in column 3 (index 2 or 3 depending on hidden cols) and points in col 5.
                    const aTag = tds[3] ? tds[3].querySelector('a') : null;
                    if (aTag) {
                        const fullName = aTag.innerText.trim();
                        // Assuming Points are in the last or second to last numeric column.
                        const pointsText = tds[5] ? tds[5].innerText.trim() : "0";
                        const points = parseInt(pointsText, 10) || 0;
                        if (fullName && points > 0) {
                            results[fullName] = points;
                        }
                    }
                }
            }
            return results;
        });

        console.log(`Successfully scraped ${Object.keys(riders2026).length} riders from 2026 rankings.`);
        pcsData["2026"] = riders2026;

        // Optionally, scrape page 1 (next 100 riders) if we want deeper outsiders
        await page.goto("https://www.procyclingstats.com/rankings.php?id=rider&nation=&team=&page=1&prev_id=0&category=2&season=2026", { waitUntil: 'domcontentloaded', timeout: 30000 });
        await page.waitForTimeout(2000);

        const riders2026_page2 = await page.evaluate(() => {
            const results = {};
            const rows = document.querySelectorAll('tbody tr');
            for (let i = 0; i < rows.length; i++) {
                const tds = rows[i].querySelectorAll('td');
                if (tds.length >= 6) {
                    const aTag = tds[3] ? tds[3].querySelector('a') : null;
                    if (aTag) {
                        const fullName = aTag.innerText.trim();
                        const pointsText = tds[5] ? tds[5].innerText.trim() : "0";
                        const points = parseInt(pointsText, 10) || 0;
                        if (fullName && points > 0) {
                            results[fullName] = points;
                        }
                    }
                }
            }
            return results;
        });

        console.log(`Successfully scraped ${Object.keys(riders2026_page2).length} riders from 2026 rankings page 2.`);
        Object.assign(pcsData["2026"], riders2026_page2);


    } catch (e) {
        console.error("Error scraping PCS:", e.message);
    } finally {
        await browser.close();
    }

    // Save to JSON
    await fs.writeFile('pcs_data.json', JSON.stringify(pcsData, null, 2));
    console.log("PCS Data saved to pcs_data.json");
}

scrapePCS().catch(console.error);
