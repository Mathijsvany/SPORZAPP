import fs from 'fs/promises';

async function fetchCSV() {
    const url = "https://datawrapper.dwcdn.net/dgT0d/17/dataset.csv";
    try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Status: ${response.status}`);
        const text = await response.text();
        await fs.writeFile('rennersprogramma.csv', text);
        console.log("Successfully downloaded rennersprogramma.csv");
    } catch (e) {
        console.error("Error fetching CSV:", e.message);
    }
}

fetchCSV();
