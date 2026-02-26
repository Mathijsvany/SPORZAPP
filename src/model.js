// src/model.js
// Module to load Sporza Wielermanager data, compute scores, and expose constraints.

import fs from 'fs';
import path from 'path';

// Paths (relative to project root)
const DATA_DIR = path.resolve('data');
const RIDERS_FILE = path.resolve('src/data/renners.json');
const RULES_FILE = path.join(DATA_DIR, 'rules.json');

/** Load JSON file safely */
function loadJson(filePath) {
    try {
        const raw = fs.readFileSync(filePath, 'utf-8');
        return JSON.parse(raw);
    } catch (err) {
        console.error('Failed to load JSON from', filePath, err);
        return null;
    }
}

/** Load riders data */
export function loadRiders() {
    return loadJson(RIDERS_FILE) || [];
}

/** Load rules and extract numeric constraints */
export function loadRules() {
    const rules = loadJson(RULES_FILE) || {};
    const constraints = {};
    if (rules['Transfers']) {
        const match = rules['Transfers'].match(/max\s*budget\s*[:=]\s*(\d+)/i);
        if (match) constraints.budget = Number(match[1]);
    }
    if (rules['Algemeen']) {
        const match = rules['Algemeen'].match(/max\s*team\s*size\s*[:=]\s*(\d+)/i);
        if (match) constraints.teamSize = Number(match[1]);
    }
    return { raw: rules, constraints };
}

/** Compute expected points for a rider. */
export function computeRiderScore(rider, bigWeight = 0.6, smallWeight = 0.4) {
    // We use the already computed verwachtePunten from renners.json as base score
    return rider.verwachtePunten || 0;
}

/** Export helper to get all riders with computed scores */
export function getScoredRiders(options = { bigWeight: 0.6, smallWeight: 0.4 }) {
    const riders = loadRiders();
    return riders.map((r) => ({
        ...r,
        name: r.naam,     // Map Belgian term to English
        cost: r.prijs,    // Map Belgian term to English
        score: computeRiderScore(r, options.bigWeight, options.smallWeight),
    }));
}

/** Simple constraint check for a candidate team */
export function validateTeam(team, constraints) {
    const totalCost = team.reduce((sum, r) => sum + (r.cost || 0), 0);
    if (constraints.budget && totalCost > constraints.budget) return false;
    if (constraints.teamSize && team.length !== constraints.teamSize) return false;

    if (constraints.maxPerRealTeam) {
        const counts = {};
        for (const r of team) {
            counts[r.team] = (counts[r.team] || 0) + 1;
            if (counts[r.team] > constraints.maxPerRealTeam) return false;
        }
    }
    return true;
}

export default {
    loadRiders,
    loadRules,
    computeRiderScore,
    getScoredRiders,
    validateTeam,
};
