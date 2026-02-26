import fs from 'fs/promises';

async function fetchAllData() {
    const pointsUrl = "https://datawrapper.dwcdn.net/sRGoH/1/dataset.csv";
    try {
        const response = await fetch(pointsUrl);
        if (!response.ok) throw new Error(`Status: ${response.status}`);
        const text = await response.text();
        await fs.writeFile('historische_punten_mannen.csv', text);
        console.log("Successfully downloaded historische_punten_mannen.csv");
    } catch (e) {
        console.error("Error fetching points CSV:", e.message);
    }
}

fetchAllData();
