export function optimizeTeam(allRiders, budgetLimit = 120, teamSize = 20, maxPerTeam = 4, includeOutsiders = false) {
    // Filter out riders with 0 points or 0 price, and corrupted ones with no name
    const validRiders = allRiders.filter(r => r.verwachtePunten && r.verwachtePunten > 0 && r.prijs > 0 && r.naam && r.naam.trim().length > 0);

    // Minimum price in the game (likely 3M)
    const minPrice = validRiders.length > 0 ? Math.min(...validRiders.map(r => r.prijs)) : 3;

    const getPoints = (r) => {
        if (includeOutsiders && r.isOutsider) {
            const multiplier = Math.max(1.5, r.formMultiplier || 1.5);
            return r.verwachtePunten * multiplier;
        }
        return r.verwachtePunten;
    };

    // Sort by efficiency (points per million). 
    // Add randomness so multiple clicks can yield different local maxima.
    const sortedRiders = [...validRiders].sort((a, b) => {
        const effA = getPoints(a) / a.prijs;
        const effB = getPoints(b) / b.prijs;
        return effB - effA;
    });

    let bestTeam = [];
    let bestScore = 0;

    // Helper to check validity
    const isValid = (team) => {
        if (team.length !== teamSize) return false;

        let cost = 0;
        let ptn = 0;
        let teamCounts = {};

        for (let r of team) {
            cost += r.prijs;
            ptn += getPoints(r);
            if (r.team) {
                teamCounts[r.team] = (teamCounts[r.team] || 0) + 1;
                if (teamCounts[r.team] > maxPerTeam) return false;
            }
        }

        if (cost > budgetLimit) return false;
        return { valid: true, cost, ptn };
    };

    // 1. Initial Greedy Assignment
    let currentTeam = [];
    let currentCost = 0;
    let currentTeamCounts = {};

    // First attempt to fill team greedily, but VERY STRICTLY reserving budget
    for (let r of sortedRiders) {
        if (currentTeam.length >= teamSize) break;

        const remainingSlots = teamSize - currentTeam.length - 1;
        const nextCost = currentCost + r.prijs;
        const nextTeamCount = (currentTeamCounts[r.team] || 0) + 1;

        // Ensure we have enough budget left for the remaining slots at minPrice
        if (nextCost + (remainingSlots * minPrice) <= budgetLimit && (!r.team || nextTeamCount <= maxPerTeam)) {
            currentTeam.push(r);
            currentCost = nextCost;
            if (r.team) {
                currentTeamCounts[r.team] = nextTeamCount;
            }
        }
    }

    // Fill it up to 20 if greedy didn't finish (due to extreme gaps or constraints)
    if (currentTeam.length < teamSize) {
        // Just fill with cheapest possible valid riders to get a valid starting point
        const remaining = validRiders.filter(r => !currentTeam.find(c => c.naam === r.naam)).sort((a, b) => a.prijs - b.prijs);
        for (let r of remaining) {
            if (currentTeam.length >= teamSize) break;
            const remainingSlots = teamSize - currentTeam.length - 1;
            const nextCost = currentCost + r.prijs;
            const nextTeamCount = (currentTeamCounts[r.team] || 0) + 1;

            if (nextCost + (remainingSlots * minPrice) <= budgetLimit && (!r.team || nextTeamCount <= maxPerTeam)) {
                currentTeam.push(r);
                currentCost = nextCost;
                if (r.team) { currentTeamCounts[r.team] = nextTeamCount; }
            }
        }
    }

    // If we STILL don't have a valid 20-man team, the data is impossible (e.g. 100M budget, min price 6M)
    if (currentTeam.length < teamSize) {
        return []; // Fail gracefully instead of returning an invalid team
    }

    let currentScore = currentTeam.reduce((acc, r) => acc + getPoints(r), 0);
    bestTeam = [...currentTeam];
    bestScore = currentScore;

    // 2. Local Search - Simulated Annealing & Hill Climbing hybrid
    const ITERATIONS = 20000;

    let unselected = validRiders.filter(r => !currentTeam.find(c => c.naam === r.naam));

    for (let i = 0; i < ITERATIONS; i++) {
        // Swap 1
        let removeIdx = Math.floor(Math.random() * currentTeam.length);
        let addIdx = Math.floor(Math.random() * unselected.length);

        let removedRider = currentTeam[removeIdx];
        let addedRider = unselected[addIdx];

        const pointDiff = getPoints(addedRider) - getPoints(removedRider);
        const temp = 20 * (1 - i / ITERATIONS); // Temperature cools down

        // Accept instantly if better. Accept with probability if worse to escape local optima
        if (pointDiff > 0 || Math.random() < Math.exp(pointDiff / temp)) {
            currentTeam[removeIdx] = addedRider;

            const validation = isValid(currentTeam);

            if (validation) {
                // Accepted
                unselected[addIdx] = removedRider;

                if (validation.ptn > bestScore) {
                    bestScore = validation.ptn;
                    bestTeam = [...currentTeam];
                }
            } else {
                // Reverted (invalid move)
                currentTeam[removeIdx] = removedRider;
            }
        }

        // Try larger 2-opt swaps periodically
        if (i % 5 === 0 && unselected.length > 1) {
            let r1 = Math.floor(Math.random() * currentTeam.length);
            let r2 = Math.floor(Math.random() * currentTeam.length);
            while (r1 === r2) r2 = Math.floor(Math.random() * currentTeam.length);

            let a1 = Math.floor(Math.random() * unselected.length);
            let a2 = Math.floor(Math.random() * unselected.length);
            while (a1 === a2) a2 = Math.floor(Math.random() * unselected.length);

            let rem1 = currentTeam[r1], rem2 = currentTeam[r2];
            let add1 = unselected[a1], add2 = unselected[a2];

            // Apply double swap
            currentTeam[r1] = add1;
            currentTeam[r2] = add2;

            const validation2 = isValid(currentTeam);
            if (validation2 && validation2.ptn > bestScore) {
                unselected[a1] = rem1;
                unselected[a2] = rem2;
                bestScore = validation2.ptn;
                bestTeam = [...currentTeam];
            } else {
                // Revert double swap
                currentTeam[r1] = rem1;
                currentTeam[r2] = rem2;
            }
        }
    }

    return bestTeam;
}
