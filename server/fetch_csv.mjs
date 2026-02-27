import fs from 'fs/promises';

async function fetchCSV() {
    let bestVersion = 17; // Start at the known baseline
    let latestText = null;

    // We'll try versions upwards until we hit a 404. We'll try up to 20 versions ahead to be safe.
    // Datawrapper versions are sequential.
    for (let currentVersion = 17; currentVersion <= 100; currentVersion++) {
        const url = `https://datawrapper.dwcdn.net/dgT0d/${currentVersion}/dataset.csv`;
        try {
            const response = await fetch(url);
            if (!response.ok) {
                if (response.status === 404) {
                    console.log(`Version ${currentVersion} not found (404). Stopping search.`);
                    break;
                }
                throw new Error(`Status: ${response.status}`);
            }
            // If it succeeds, save the text and update bestVersion
            latestText = await response.text();
            bestVersion = currentVersion;
            console.log(`Found valid version ${currentVersion}`);
        } catch (e) {
            console.error(`Error fetching version ${currentVersion}:`, e.message);
            break;
        }
    }

    if (latestText) {
        try {
            await fs.writeFile('rennersprogramma.csv', latestText);
            console.log(`Successfully downloaded rennersprogramma.csv (Version ${bestVersion})`);
        } catch (e) {
            console.error("Error writing CSV:", e.message);
        }
    } else {
        console.error("Failed to fetch any valid CSV version.");
    }
}

fetchCSV();
