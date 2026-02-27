import fs from 'fs/promises';

function normalizeName(name) {
    if (!name) return "";
    // Remove accents and special characters to match between files
    return name.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9\s-]/gi, "");
}

async function processData() {
    const programmaCSV = await fs.readFile('rennersprogramma.csv', 'utf-8');
    const historieCSV = await fs.readFile('historische_punten_mannen.csv', 'utf-8');

    // Load PCS 2026 form data
    let pcsData = {};
    try {
        const pcsRaw = await fs.readFile('pcs_data.json', 'utf-8');
        const pcsJson = JSON.parse(pcsRaw);
        pcsData = pcsJson["2026"] || {};
        console.log(`Loaded PCS data for ${Object.keys(pcsData).length} riders.`);
    } catch (e) {
        console.warn("Warning: Could not load pcs_data.json, form multiplier disabled.", e.message);
    }

    // Build a normalized PCS lookup map for matching
    const pcsNormalized = new Map();
    for (const [pcsName, points] of Object.entries(pcsData)) {
        pcsNormalized.set(normalizeName(pcsName), { originalName: pcsName, points });
    }

    // Parse Historie
    const historieLines = historieCSV.split('\n').filter(line => line.trim().length > 0);
    const historieHeaders = historieLines[0].split(',');
    const historieData = new Map();

    for (let i = 1; i < historieLines.length; i++) {
        // Regex to handle quotes if any, typical CSV split
        const parts = historieLines[i].match(/(?:\"([^\"]*)\")|([^,]+)/g) || [];
        const row = parts.map(p => p.replace(/(^"|"$)/g, '').trim());
        if (row.length < 6) continue;

        const naam = normalizeName(row[0]);
        historieData.set(naam, {
            p2021: parseInt(row[1]) || 0,
            p2022: parseInt(row[2]) || 0,
            p2023: parseInt(row[3]) || 0,
            p2024: parseInt(row[4]) || 0,
            p2025: parseInt(row[5]) || 0,
        });
    }

    // Load startlists data
    let startlistsData = {};
    try {
        const startlistsRaw = await fs.readFile('startlists_data.json', 'utf-8');
        startlistsData = JSON.parse(startlistsRaw);
        console.log(`Loaded PCS startlist data for ${Object.keys(startlistsData).length} races.`);
    } catch (e) {
        console.warn("Warning: Could not load startlists_data.json, live startlist overrides disabled.", e.message);
    }

    // Normalize startlist names for easy lookup
    const startlistsNormalized = {};
    for (const [race, riders] of Object.entries(startlistsData)) {
        startlistsNormalized[race] = new Set(riders.map(normalizeName));
    }

    // Workaround: Wout van Aert is missing completely from the source CSV. 
    // We add him manually so he is available in the game matching the user's price.
    if (!programmaCSV.includes("VAN AERT Wout") && !programmaCSV.includes("van aert wout")) {
        // Adds Van Aert with estimated classic program (E3, RVV, PR) -> total 3 races
        programmaCSV += '\nVAN AERT Wout,11,VLAB,Team Visma | Lease a Bike,,,,,,,,,,X,,,X,,,X,,,,,,,,3,"",Oneday,WT';
    }

    // Parse Programma
    const progLines = programmaCSV.split('\n').filter(line => line.trim().length > 0);
    const progHeaders = progLines[0].split(',');
    const riders = [];

    // Parse the races for the schedule
    const raceCols = ["OML", "KBK", "SAM", "STR", "NOK", "BKC", "MSR", "RVB", "E3", "IFF", "DDV", "RVV", "SP", "PR", "RVL", "BR P", "AGR", "WA P", "LBL"];

    // Accurate Sporza points for the winner of each race type
    const raceWeights = {
        "OML": 100, // World Tour
        "KBK": 80,  // Niet WorldTour
        "SAM": 80,  // Niet WorldTour
        "STR": 100, // World Tour
        "NOK": 80,  // Niet WorldTour
        "BKC": 80,  // Niet WorldTour
        "MSR": 125, // Monument
        "RVB": 100, // World Tour
        "E3": 100, // World Tour
        "IFF": 100, // World Tour
        "DDV": 100, // World Tour
        "RVV": 125, // Monument
        "SP": 80,  // Niet WorldTour
        "PR": 125, // Monument
        "RVL": 80,  // Niet WorldTour
        "BR P": 80, // Niet WorldTour
        "AGR": 100, // World Tour
        "WA P": 100, // World Tour
        "LBL": 125  // Monument
    };
    const maxPossibleRaceScore = Object.values(raceWeights).reduce((a, b) => a + b, 0);

    for (let i = 1; i < progLines.length; i++) {
        const rawline = progLines[i];
        // Split by comma ignoring commas in quotes
        const regex = /,(?=(?:(?:[^"]*"){2})*[^"]*$)/;
        const row = rawline.split(regex).map(p => p.replace(/(^"|"$)/g, '').trim());
        if (row.length < 28) continue;

        const naamStr = row[0];
        const naam = normalizeName(naamStr);
        const prijs = parseFloat(row[1]);
        const team = row[3];
        const specialiteit = row[27];
        const nRaces = parseInt(row[25]) || 0;

        const schedule = {};
        for (let r = 0; r < raceCols.length; r++) {
            const raceId = raceCols[r];
            const idx = 4 + r; // OML starts at index 4
            let isStarting = row[idx] === 'X';

            // Override with live startlist data if available for this specific race
            if (startlistsNormalized[raceId]) {
                // Check if the set has any size to avoid overriding EVERYTHING to false if scraping failed
                if (startlistsNormalized[raceId].size > 0) {
                    isStarting = startlistsNormalized[raceId].has(naam);

                    // Fallback for partial name matching issues
                    if (!isStarting) {
                        for (const startlistName of startlistsNormalized[raceId]) {
                            if (startlistName.includes(naam) || naam.includes(startlistName)) {
                                isStarting = true;
                                break;
                            }
                        }
                    }
                }
            }
            schedule[raceId] = isStarting;
        }

        let hist = historieData.get(naam);
        if (!hist) {
            // Try to find a partial match
            for (const [key, val] of historieData.entries()) {
                if (key.includes(naam) || naam.includes(key)) {
                    hist = val;
                    break;
                }
            }
        }

        if (!hist) {
            hist = { p2021: 0, p2022: 0, p2023: 0, p2024: 0, p2025: 0 };
        }

        // Calculate a multiplier based on the upcoming program quality
        let scheduledRaceScore = 0;
        for (const race of raceCols) {
            if (schedule[race]) {
                scheduledRaceScore += raceWeights[race];
            }
        }

        // A rider participating in EVERY race would have a multiplier of 1.0.
        // But realistically top riders do 8-12 races. We normalize against a "full classic season" 
        // value of roughly 600 equivalent race weight points, so riders like Pogacar aren't penalized.
        const standardSeasonWeight = 600;
        let raceMultiplier = scheduledRaceScore / standardSeasonWeight;

        // Cap the multiplier slightly to avoid extreme inflation if they ride literally everything
        raceMultiplier = Math.min(1.2, Math.max(0.1, raceMultiplier));

        // Verwachte punten: historical base * program multiplier
        // Formula base: 2025 * 0.75 + 2024 * 0.15 + 2023 * 0.07 + 2022 * 0.03
        const historicalBase = (hist.p2025 || 0) * 0.75 + (hist.p2024 || 0) * 0.15 + (hist.p2023 || 0) * 0.07 + (hist.p2022 || 0) * 0.03;

        let verwachtePunten = Math.round(historicalBase * raceMultiplier);

        // Ensure that new strong riders with 0 history but a huge price and program get SOME points
        if (verwachtePunten === 0 && prijs > 4 && scheduledRaceScore > 100) {
            verwachtePunten = Math.round(prijs * 10 * raceMultiplier); // Fallback estimate
        }

        // ===== PCS FORM MULTIPLIER (POSITIVE ONLY) =====
        // Look up this rider in the PCS 2026 data
        let pcsMatch = pcsNormalized.get(naam);
        if (!pcsMatch) {
            // Try partial matching for PCS names
            for (const [pcsKey, pcsVal] of pcsNormalized.entries()) {
                if (pcsKey.includes(naam) || naam.includes(pcsKey)) {
                    pcsMatch = pcsVal;
                    break;
                }
            }
        }

        const pcsScore = pcsMatch ? pcsMatch.points : 0;

        // Form multiplier: for every 200 PCS points in 2026, add 5% to expected points.
        // This is ALWAYS >= 1.0 (positive only, since the season just started).
        // Cap at 1.3 to prevent extreme inflation.
        let formMultiplier = 1.0;
        if (pcsScore > 0) {
            formMultiplier = 1.0 + (pcsScore / 200) * 0.05;
            formMultiplier = Math.min(1.3, formMultiplier);
        }

        verwachtePunten = Math.round(verwachtePunten * formMultiplier);

        // ===== OUTSIDER DETECTION =====
        // An "outsider" is a rider whose 2026 PCS form is disproportionately high 
        // compared to their Sporza track record. Hidden gems punching above their weight.
        // Criteria:
        // 1. PCS 2026 form >= 300 points (they're performing well RIGHT NOW)
        // 2. Average Sporza history per year < 60 pts (they were NOT dominant historically)
        // 3. They participate in races this season (scheduledRaceScore > 100)
        // 4. They are cheap (<= 7M) — the real bargains
        const totalSporzeHistorie = (hist.p2022 || 0) + (hist.p2023 || 0) + (hist.p2024 || 0) + (hist.p2025 || 0);
        const avgSporzePerYear = totalSporzeHistorie / 4;
        const isOutsider = pcsScore >= 300 && avgSporzePerYear < 60 && scheduledRaceScore > 100 && prijs <= 7;

        // Outsider score: how much extra value this rider brings vs expectations
        let outsiderScore = 0;
        if (isOutsider) {
            // Scale PCS points to Sporza-like range. Top PCS ~4500, top Sporza ~400 = roughly 1:10
            outsiderScore = Math.round((pcsScore / 10) * raceMultiplier * 0.8);
            // If their verwachtePunten is low, boost it based on PCS form
            if (verwachtePunten < outsiderScore) {
                verwachtePunten = outsiderScore;
            }
        }

        riders.push({
            naam: naamStr,
            prijs: prijs,
            team: team,
            specialiteit: specialiteit,
            races: nRaces,
            programma: schedule,
            historiek: hist,
            verwachtePunten: verwachtePunten,
            pcsScore: pcsScore,
            formMultiplier: Math.round(formMultiplier * 100) / 100,
            isOutsider: isOutsider,
            outsiderScore: outsiderScore
        });
    }

    // Save to JSON
    const dataDir = '../src/data';
    await fs.mkdir(dataDir, { recursive: true });
    await fs.writeFile(`${dataDir}/renners.json`, JSON.stringify(riders, null, 2));

    // Log outsider stats
    const outsiders = riders.filter(r => r.isOutsider).sort((a, b) => b.outsiderScore - a.outsiderScore);
    console.log(`Processed ${riders.length} riders and saved to ${dataDir}/renners.json`);
    console.log(`Found ${outsiders.length} outsiders:`);
    outsiders.slice(0, 10).forEach(r => console.log(`  ${r.naam} (${r.prijs}M) - PCS: ${r.pcsScore}, OutScore: ${r.outsiderScore}, Proj: ${r.verwachtePunten}`));
}

processData().catch(console.error);
