import { chromium } from 'playwright';
import fs from 'fs/promises';

// This script scrapes the startlists for upcoming races from ProCyclingStats
async function scrapeStartlists() {
    console.log("Starting ProCyclingStats Startlist Scraper...");
    const browser = await chromium.launch({ headless: true });

    // We only need to check the next upcoming races realistically.
    // OML = Omloop Het Nieuwsblad, KBK = Kuurne-Brussel-Kuurne
    const racesToScrape = [
        { id: 'OML', url: 'https://www.procyclingstats.com/race/omloop-het-nieuwsblad/2026/startlist' },
        { id: 'KBK', url: 'https://www.procyclingstats.com/race/kuurne-brussel-kuurne/2026/startlist' }
    ];

    const startlistsData = {};

    try {
        for (const race of racesToScrape) {
            console.log(`Navigating to PCS Startlist for ${race.id}...`);
            const context = await browser.newContext({
                userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
            });
            const page = await context.newPage();

            // PCS might block direct fetch, but Playwright works
            const response = await page.goto(race.url, { waitUntil: 'domcontentloaded', timeout: 30000 });

            if (response && response.status() === 404) {
                console.log(`Startlist for ${race.id} not found yet (404).`);
                await page.close();
                continue;
            }

            await page.waitForTimeout(2000); // Give it a second to render

            if (race.id === 'OML') {
                const html = await page.content();
                await fs.writeFile('test_oml.html', html);
                console.log("Saved Omloop HTML to test_oml.html");

                // Let's also grab a smaller chunk, just the body text to see what's rendering
                const bodyText = await page.evaluate(() => document.body.innerText);
                await fs.writeFile('test_oml_text.txt', bodyText);
            }

            // Extract the startlist. We want to find the riders who are NOT marked as DNS.
            const runners = await page.evaluate(() => {
                const results = [];
                // Let's debug what's actually there
                const allLinks = Array.from(document.querySelectorAll('a')).map(a => a.href);
                const riders = document.querySelectorAll('a[href*="rider/"]');

                for (let i = 0; i < riders.length; i++) {
                    const riderNode = riders[i];

                    // Check if they are DNS/DNF (usually crossed out or have a sibling element indicating it)
                    // PCS sometimes puts a DNS label next to them, or uses a specific CSS style.
                    // We check if the parent li has crossed out text or if the text contains DNS.
                    const parentLi = riderNode.closest('li');
                    let isDns = false;

                    // Looking for crossed out styling or explicit DNS span
                    if (parentLi && parentLi.innerHTML.includes('DNS')) isDns = true;
                    if (riderNode.style && riderNode.style.textDecoration === 'line-through') isDns = true;
                    if (parentLi && parentLi.querySelector('.red')) {
                        const redSpan = parentLi.querySelector('.red');
                        if (redSpan.innerText.includes('DNS')) isDns = true;
                    }

                    if (!isDns) {
                        const fullName = riderNode.innerText.trim();
                        if (fullName) {
                            results.push(fullName);
                        }
                    }
                }
                return results;
            });

            console.log(`Scraped ${runners.length} active riders for ${race.id}.`);
            startlistsData[race.id] = runners;
            await page.close();
        }

    } catch (e) {
        console.error("Error scraping PCS startlists:", e.message);
    } finally {
        await browser.close();
    }

    // Save to JSON
    await fs.writeFile('startlists_data.json', JSON.stringify(startlistsData, null, 2));
    console.log("Startlists Data saved to startlists_data.json");
}

scrapeStartlists().catch(console.error);
