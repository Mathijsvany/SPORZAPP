// src/optimizer/solver.js
import solver from 'javascript-lp-solver';
import { getScoredRiders, loadRules } from '../model.js';

export function selectTeam(lambdaBig = 0.6, lambdaSmall = 0.4) {
    const riders = getScoredRiders({ bigWeight: Number(lambdaBig), smallWeight: Number(lambdaSmall) });
    const { constraints } = loadRules();

    // Rules fallbacks if rules.json didn't parse properly
    const budgetLimit = constraints?.budget || 60; // Common budget limit in Sporza
    const teamSize = constraints?.teamSize || 12; // 12 riders
    const maxPerRealTeam = 3; // Sporza rules: max 3 riders per real team

    const model = {
        optimize: "expected_score",
        opType: "max",
        constraints: {
            budget_limit: { max: budgetLimit },
            team_size: { equal: teamSize }
        },
        variables: {},
        ints: {}
    };

    riders.forEach((rider, index) => {
        // Basic valid attributes check
        if (!rider.name || !rider.cost) return;

        const riderId = `r_${index}`;
        // Format real team string to be a safe key
        const safeTeamName = (rider.team || 'unknown').replace(/[^a-zA-Z0-9]/g, '_');
        const realTeamConstraint = `team_${safeTeamName}`;

        // Add real team constraint dynamically if it doesn't exist
        if (!model.constraints[realTeamConstraint]) {
            model.constraints[realTeamConstraint] = { max: maxPerRealTeam };
        }

        model.variables[riderId] = {
            expected_score: rider.score || 0,
            budget_limit: rider.cost || 0,
            team_size: 1,
            [realTeamConstraint]: 1
        };
        // Make sure we only select the rider 0 or 1 time
        model.constraints[riderId] = { max: 1 };
        model.variables[riderId][riderId] = 1;
        model.ints[riderId] = 1;

        // Attach id back to rider to retrieve later
        rider.id = riderId;
    });

    const solution = solver.Solve(model);

    const selectedRiders = [];
    let totalCost = 0;
    let expectedScore = 0;

    for (const [key, value] of Object.entries(solution)) {
        if (key.startsWith('r_') && value === 1) {
            const rider = riders.find(r => r.id === key);
            if (rider) {
                selectedRiders.push(rider);
                totalCost += rider.cost || 0;
                expectedScore += rider.score || 0;
            }
        }
    }

    // Sort by cost descending
    selectedRiders.sort((a, b) => (b.cost || 0) - (a.cost || 0));

    return {
        success: solution.feasible,
        meta: {
            lambdaBig,
            lambdaSmall,
            totalCost,
            expectedScore,
            budgetLimit,
            teamSize,
            objectiveValue: solution.result
        },
        team: selectedRiders
    };
}

export default { selectTeam };
