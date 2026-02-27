import fs from 'fs/promises';
import path from 'path';

function normalizeName(name) {
    if (!name) return "";
    return name.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9\s-]/gi, "");
}

export default async function handler(req, res) {
    if (req.method !== 'GET' && req.method !== 'POST') {
        return res.status(405).json({ success: false, error: 'Method Not Allowed' });
    }

    try {
        console.log("Fetching CSVs from Datawrapper...");

        // Fetch raw data concurrently
        let programmaCSVText = null;
        for (let currentVersion = 17; currentVersion <= 100; currentVersion++) {
            const url = `https://datawrapper.dwcdn.net/dgT0d/${currentVersion}/dataset.csv`;
            const r = await fetch(url);
            if (!r.ok) {
                if (r.status === 404) break;
            } else {
                programmaCSVText = await r.text();
            }
        }
        if (!programmaCSVText) {
            throw new Error('Failed to fetch programma CSV from Datawrapper');
        }

        const historieResponse = await fetch('https://datawrapper.dwcdn.net/sRGoH/1/dataset.csv');
        if (!historieResponse.ok) throw new Error(`Failed to fetch histories CSV`);
        const historieCSV = await historieResponse.text();

        let programmaCSV = programmaCSVText;
        if (!programmaCSV.includes("VAN AERT Wout") && !programmaCSV.includes("van aert wout")) {
            programmaCSV += '\nVAN AERT Wout,11,VLAB,Team Visma | Lease a Bike,,,,,,,,,,X,,,X,,,X,,,,,,,,3,"",Oneday,WT';
        }

        // Load PCS data
        let pcsData = {};
        let startlistsData = {};
        try {
            // Read pcs_data.json and startlists_data.json using import.meta.url relative path
            const pcsFilePath = new URL('../server/pcs_data.json', import.meta.url);
            const startlistsFilePath = new URL('../server/startlists_data.json', import.meta.url);

            const [pcsRaw, startlistsRaw] = await Promise.all([
                fs.readFile(pcsFilePath, 'utf-8').catch(() => '{}'),
                fs.readFile(startlistsFilePath, 'utf-8').catch(() => '{}')
            ]);

            const pcsJson = JSON.parse(pcsRaw || "{}");
            pcsData = pcsJson["2026"] || {};
            startlistsData = JSON.parse(startlistsRaw || "{}");
        } catch (e) {
            console.warn("Could not load local JSONs from server/:", e.message);
            // Fallback: Try reading from root or current dir
            try {
                const [pcsRaw, startlistsRaw] = await Promise.all([
                    fs.readFile(path.join(process.cwd(), 'server', 'pcs_data.json'), 'utf-8').catch(() => '{}'),
                    fs.readFile(path.join(process.cwd(), 'server', 'startlists_data.json'), 'utf-8').catch(() => '{}')
                ]);
                const pcsJson = JSON.parse(pcsRaw || "{}");
                pcsData = pcsJson["2026"] || {};
                startlistsData = JSON.parse(startlistsRaw || "{}");
            } catch (e2) {
                console.warn("Could not load local JSONs at all:", e2.message);
            }
        }

        const pcsNormalized = new Map();
        for (const [pcsName, points] of Object.entries(pcsData)) {
            pcsNormalized.set(normalizeName(pcsName), { originalName: pcsName, points });
        }

        const startlistsNormalized = {};
        for (const [race, riders] of Object.entries(startlistsData)) {
            startlistsNormalized[race] = new Set(riders.map(normalizeName));
        }

        // Parse Historie
        const historieLines = historieCSV.split('\n').filter(line => line.trim().length > 0);
        const historieData = new Map();

        for (let i = 1; i < historieLines.length; i++) {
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

        // Parse Programma
        const progLines = programmaCSV.split('\n').filter(line => line.trim().length > 0);
        const riders = [];

        const raceCols = ["OML", "KBK", "SAM", "STR", "NOK", "BKC", "MSR", "RVB", "E3", "IFF", "DDV", "RVV", "SP", "PR", "RVL", "BR P", "AGR", "WA P", "LBL"];
        const raceWeights = {
            "OML": 100, "KBK": 80, "SAM": 80, "STR": 100, "NOK": 80, "BKC": 80, "MSR": 125,
            "RVB": 100, "E3": 100, "IFF": 100, "DDV": 100, "RVV": 125, "SP": 80, "PR": 125,
            "RVL": 80, "BR P": 80, "AGR": 100, "WA P": 100, "LBL": 125
        };

        for (let i = 1; i < progLines.length; i++) {
            const rawline = progLines[i];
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
                const idx = 4 + r;
                let isStarting = row[idx] === 'X';

                // Override with live startlist data if available for this specific race
                if (startlistsNormalized[raceId] && startlistsNormalized[raceId].size > 0) {
                    isStarting = startlistsNormalized[raceId].has(naam);
                    if (!isStarting) {
                        for (const startlistName of startlistsNormalized[raceId]) {
                            if (startlistName.includes(naam) || naam.includes(startlistName)) {
                                isStarting = true;
                                break;
                            }
                        }
                    }
                }

                // Hardcode DNS for specific riders explicitly as requested by user
                if (raceId === 'OML') {
                    if (naam.includes('van aert') || naam.includes('stuyven')) {
                        isStarting = false;
                    }
                }

                schedule[raceId] = isStarting;
            }

            let hist = historieData.get(naam);
            if (!hist) {
                for (const [key, val] of historieData.entries()) {
                    if (key.includes(naam) || naam.includes(key)) {
                        hist = val; break;
                    }
                }
            }
            if (!hist) {
                hist = { p2021: 0, p2022: 0, p2023: 0, p2024: 0, p2025: 0 };
            }

            let scheduledRaceScore = 0;
            for (const race of raceCols) {
                if (schedule[race]) scheduledRaceScore += raceWeights[race];
            }

            const standardSeasonWeight = 600;
            let raceMultiplier = scheduledRaceScore / standardSeasonWeight;
            raceMultiplier = Math.min(1.2, Math.max(0.1, raceMultiplier));

            const historicalBase = (hist.p2025 || 0) * 0.75 + (hist.p2024 || 0) * 0.15 + (hist.p2023 || 0) * 0.07 + (hist.p2022 || 0) * 0.03;
            let verwachtePunten = Math.round(historicalBase * raceMultiplier);

            if (verwachtePunten === 0 && prijs > 4 && scheduledRaceScore > 100) {
                verwachtePunten = Math.round(prijs * 10 * raceMultiplier);
            }

            let pcsMatch = pcsNormalized.get(naam);
            if (!pcsMatch) {
                for (const [pcsKey, pcsVal] of pcsNormalized.entries()) {
                    if (pcsKey.includes(naam) || naam.includes(pcsKey)) {
                        pcsMatch = pcsVal; break;
                    }
                }
            }

            const pcsScore = pcsMatch ? pcsMatch.points : 0;
            let formMultiplier = 1.0;
            if (pcsScore > 0) {
                formMultiplier = Math.min(1.3, 1.0 + (pcsScore / 200) * 0.05);
            }

            verwachtePunten = Math.round(verwachtePunten * formMultiplier);

            const totalSporzeHistorie = (hist.p2022 || 0) + (hist.p2023 || 0) + (hist.p2024 || 0) + (hist.p2025 || 0);
            const avgSporzePerYear = totalSporzeHistorie / 4;
            const isOutsider = pcsScore >= 300 && avgSporzePerYear < 60 && scheduledRaceScore > 100 && prijs <= 7;

            let outsiderScore = 0;
            if (isOutsider) {
                outsiderScore = Math.round((pcsScore / 10) * raceMultiplier * 0.8);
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

        // Return the parsed riders array directly
        res.status(200).json({ success: true, data: riders });

    } catch (error) {
        console.error("Vercel API update failed:", error);
        res.status(500).json({ success: false, error: error.message });
    }
}
