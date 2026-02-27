import express from 'express';
import cors from 'cors';
import { exec } from 'child_process';
import util from 'util';
import path from 'path';
import { fileURLToPath } from 'url';
import { selectTeam } from '../src/optimizer/solver.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const execPromise = util.promisify(exec);
const app = express();
app.use(cors());

app.post('/api/update', async (req, res) => {
    try {
        console.log("Starting data update...");

        // Run the fetch scripts
        console.log("Fetching CSVs...");
        await execPromise('node fetch_csv.mjs', { cwd: __dirname });
        await execPromise('node fetch_historical.mjs', { cwd: __dirname });

        console.log("Fetching Live Startlists from PCS...");
        await execPromise('node fetch_startlists.mjs', { cwd: __dirname });

        // Run the processing script
        console.log("Processing data...");
        await execPromise('node process_data.mjs', { cwd: __dirname });

        console.log("Update completed successfully.");
        // Wait a brief moment to ensure file is written fully before frontend reads it
        setTimeout(() => {
            res.json({ success: true, message: "Startlijsten bijgewerkt!" });
        }, 1000);
    } catch (error) {
        console.error("Update failed:", error);
        res.status(500).json({ success: false, error: error.message });
    }
});

app.get('/api/optimal-team', (req, res) => {
    try {
        const lambdaBig = parseFloat(req.query.lambdaBig) || 0.6;
        const lambdaSmall = parseFloat(req.query.lambdaSmall) || 0.4;

        const result = selectTeam(lambdaBig, lambdaSmall);

        res.json({ success: true, ...result });
    } catch (error) {
        console.error("Optimizer failed:", error);
        res.status(500).json({ success: false, error: error.message });
    }
});

const PORT = 3001;
app.listen(PORT, () => {
    console.log(`Update server running on http://localhost:${PORT}`);
});
