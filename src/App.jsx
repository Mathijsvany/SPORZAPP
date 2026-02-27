import React, { useState, useEffect } from 'react';
import './index.css';
import rennersData from './data/renners.json';
import { optimizeTeam } from './utils/teamOptimizer.js';

const RACES = [
    { id: "OML", name: "Omloop Het Nieuwsblad" },
    { id: "KBK", name: "Kuurne-Brussel-Kuurne" },
    { id: "SAM", name: "Le Samyn" },
    { id: "STR", name: "Strade Bianche" },
    { id: "NOK", name: "Nokere Koerse" },
    { id: "BKC", name: "Bredene Koksijde" },
    { id: "MSR", name: "Milano-Sanremo" },
    { id: "RVB", name: "Brugge-De Panne" },
    { id: "E3", name: "E3 Saxo Classic" },
    { id: "IFF", name: "Gent-Wevelgem" },
    { id: "DDV", name: "Dwars door Vlaanderen" },
    { id: "RVV", name: "Ronde van Vlaanderen" },
    { id: "SP", name: "Scheldeprijs" },
    { id: "PR", name: "Paris-Roubaix" },
    { id: "BR P", name: "Brabantse Pijl" },
    { id: "AGR", name: "Amstel Gold Race" },
    { id: "WA P", name: "La Flèche Wallonne" },
    { id: "LBL", name: "Liège-Bastogne-Liège" }
];

function App() {
    const [riders, setRiders] = useState([]);
    const [team, setTeam] = useState([]);
    const [search, setSearch] = useState("");
    const [filterType, setFilterType] = useState("All");
    const [sortBy, setSortBy] = useState("verwachtePunten");
    const [selectedRider, setSelectedRider] = useState(null);
    const [sidebarTab, setSidebarTab] = useState('team'); // 'team' or 'outsiders'

    const [isUpdating, setIsUpdating] = useState(false);
    const [isOptimizing, setIsOptimizing] = useState(false);

    // Compute outsiders list
    const outsiders = riders
        .filter(r => r.isOutsider)
        .sort((a, b) => b.pcsScore - a.pcsScore);

    // Generate swap suggestions: for each outsider, find a team member with similar price but lower form
    const getSwapSuggestion = (outsider) => {
        if (team.length === 0) return null;
        // Find team members within +/-2M of this outsider's price
        const candidates = team.filter(t =>
            Math.abs(t.prijs - outsider.prijs) <= 2 &&
            t.formMultiplier < outsider.formMultiplier &&
            t.verwachtePunten < outsider.verwachtePunten
        );
        if (candidates.length === 0) return null;
        // Return the weakest candidate (lowest verwachtePunten)
        return candidates.sort((a, b) => a.verwachtePunten - b.verwachtePunten)[0];
    };

    const handleAutoFillTeam = (includeOutsiders = false) => {
        setIsOptimizing(true);
        // Add minimal delay so UI can render the optimizing state
        setTimeout(() => {
            const bestTeam = optimizeTeam(riders, 120, 20, 4, includeOutsiders);
            if (bestTeam && bestTeam.length === 20) {
                setTeam(bestTeam);
            } else {
                alert("Kon geen geldig team vinden. Controleer de renners data.");
            }
            setIsOptimizing(false);
        }, 50);
    };

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        try {
            // Add timestamp timestamp to prevent caching
            const response = await fetch(`/src/data/renners.json?t=${new Date().getTime()}`);
            if (response.ok) {
                const data = await response.json();
                const enriched = data.map(r => ({
                    ...r,
                    verwachtePunten: r.verwachtePunten || 0,
                    prijs: r.prijs || 0
                }));
                setRiders(enriched);
            } else {
                throw new Error("Failed to load");
            }
        } catch (e) {
            console.error("Error loading riders data:", e);
            // Fallback to imported static data
            const enriched = rennersData.map(r => ({
                ...r,
                verwachtePunten: r.verwachtePunten || 0,
                prijs: r.prijs || 0
            }));
            setRiders(enriched);
        }
    };

    const handleUpdateData = async () => {
        setIsUpdating(true);
        try {
            // Use local backend if on localhost, otherwise use Vercel Serverless Function
            const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
            const apiUrl = isLocal ? 'http://localhost:3001/api/update' : '/api/update';
            const method = isLocal ? 'POST' : 'GET';

            const response = await fetch(apiUrl, { method });
            const result = await response.json();

            if (result.success) {
                if (result.data) {
                    // Vercel function returned data directly
                    const enriched = result.data.map(r => ({
                        ...r,
                        verwachtePunten: r.verwachtePunten || 0,
                        prijs: r.prijs || 0
                    }));
                    setRiders(enriched);
                    alert("Startlijsten succesvol live bijgewerkt!");
                } else {
                    // Local backend updated the local JSON file
                    await loadData();
                    alert("Startlijsten succesvol lokaal bijgewerkt!");
                }
            } else {
                alert("Update mislukt: " + (result.error || 'Onbekende fout'));
            }
        } catch (e) {
            console.error(e);
            alert("Kon de updates niet ophalen. Probeer later opnieuw of check je verbinding.");
        } finally {
            setIsUpdating(false);
        }
    };

    const BUDGET = 120;
    const currentCost = team.reduce((acc, r) => acc + r.prijs, 0);
    const remainingBudget = BUDGET - currentCost;

    const toggleTeam = (rider) => {
        if (team.find(r => r.naam === rider.naam)) {
            setTeam(team.filter(r => r.naam !== rider.naam));
        } else {
            if (team.length >= 20) return alert("Je team zit vol (max 20)!");
            if (remainingBudget < rider.prijs) return alert("Onvoldoende budget!");

            if (rider.team) {
                const sameTeamCount = team.filter(r => r.team === rider.team).length;
                if (sameTeamCount >= 4) {
                    return alert(`Je mag maximaal 4 renners van ${rider.team} in je ploeg hebben!`);
                }
            }

            setTeam([...team, rider]);
        }
    };

    const filteredRiders = riders
        .filter(r => r.naam.toLowerCase().includes(search.toLowerCase()))
        .filter(r => filterType === "All" || r.specialiteit === filterType)
        .sort((a, b) => {
            if (sortBy === "verwachtePunten") return b.verwachtePunten - a.verwachtePunten;
            if (sortBy === "prijs") return b.prijs - a.prijs;
            if (sortBy === "races") return b.races - a.races;
            return 0;
        });

    const specialiteiten = ["All", ...new Set(riders.map(r => r.specialiteit).filter(Boolean))];

    if (selectedRider) {
        return (
            <div className="app-container">
                <header className="header" onClick={() => setSelectedRider(null)}>
                    <div className="header-title">
                        CYCLO MANAGER ✦ <span className="text-muted" style={{ fontSize: "1rem" }}>Dashboard</span>
                    </div>
                </header>
                <main className="main-content">
                    <button className="btn btn-outline back-btn" onClick={() => setSelectedRider(null)}>
                        &larr; Terug naar overzicht
                    </button>
                    <div className="detail-view animate-fade-in">
                        <div className="detail-header">
                            <div className="detail-avatar">
                                {selectedRider.naam.charAt(0)}
                            </div>
                            <div className="detail-info">
                                <h1>{selectedRider.naam} <span className="rider-price">€{selectedRider.prijs}M</span></h1>
                                <p className="text-muted" style={{ fontSize: '1.2rem' }}>{selectedRider.team} • {selectedRider.specialiteit}</p>
                                <div className="tags" style={{ marginTop: '1rem' }}>
                                    <button
                                        className={`btn ${team.find(r => r.naam === selectedRider.naam) ? 'btn-outline' : 'btn-primary'}`}
                                        onClick={(e) => { e.stopPropagation(); toggleTeam(selectedRider); }}
                                    >
                                        {team.find(r => r.naam === selectedRider.naam) ? '- Verwijder uit team' : '+ Voeg toe aan team'}
                                    </button>
                                </div>
                            </div>
                        </div>

                        <h3 style={{ marginTop: '2rem' }}>Verwachte Punten & Historiek</h3>
                        <div className="rider-stats" style={{ maxWidth: '600px', borderTop: 'none', background: 'rgba(255,255,255,0.03)', padding: '1.5rem', borderRadius: '12px' }}>
                            <div className="stat-item">
                                <span className="stat-label">2023</span>
                                <span className="stat-value">{selectedRider.historiek.p2023 || 0}</span>
                            </div>
                            <div className="stat-item">
                                <span className="stat-label">2024</span>
                                <span className="stat-value">{selectedRider.historiek.p2024 || 0}</span>
                            </div>
                            <div className="stat-item">
                                <span className="stat-label">2025</span>
                                <span className="stat-value">{selectedRider.historiek.p2025 || 0}</span>
                            </div>
                            <div className="stat-item">
                                <span className="stat-label">Verwacht '26</span>
                                <span className="stat-value highlight" style={{ fontSize: '1.5rem' }}>{selectedRider.verwachtePunten}</span>
                            </div>
                        </div>

                        <h3 style={{ marginTop: '3rem', marginBottom: '1rem' }}>Gepland Programma ({selectedRider.races} koersen)</h3>
                        <div className="races-calendar">
                            {RACES.map(race => {
                                const isActive = selectedRider.programma[race.id];
                                return (
                                    <div key={race.id} className={`race-badge ${isActive ? 'active' : 'inactive'}`}>
                                        <span>{race.id}</span>
                                        {isActive && <span>✓</span>}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </main>
            </div>
        );
    }

    return (
        <div className="app-container">
            <header className="header">
                <div className="header-title">
                    CYCLO MANAGER ✦
                </div>
                <div className="nav-links">
                    <button className="nav-btn active">Dashboard</button>
                    <button className="nav-btn">Mijn Team ({team.length}/20)</button>
                </div>
            </header>

            <main className="main-content">
                <div className="team-builder-layout">

                    <div className="riders-section">
                        <h2 style={{ marginBottom: '1.5rem' }}>Renners Database</h2>
                        <div className="controls-bar">
                            <input
                                type="text"
                                className="search-input"
                                placeholder="Zoek renner..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                            <button
                                className="btn btn-outline"
                                onClick={handleUpdateData}
                                disabled={isUpdating}
                                style={{ whiteSpace: 'nowrap', borderColor: 'var(--primary)', color: 'var(--primary)' }}
                            >
                                {isUpdating ? '⏳ Updaten...' : '🔄 Update Data'}
                            </button>
                            <select className="select-input" value={filterType} onChange={(e) => setFilterType(e.target.value)}>
                                {specialiteiten.map(s => <option key={s} value={s}>{s}</option>)}
                            </select>
                            <select className="select-input" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                                <option value="verwachtePunten">Sorteer: Verwachte punten</option>
                                <option value="prijs">Sorteer: Prijs</option>
                                <option value="races">Sorteer: Aantal koersen</option>
                            </select>
                        </div>

                        <div className="riders-grid">
                            {filteredRiders.slice(0, 50).map(rider => {
                                const isSelected = team.find(r => r.naam === rider.naam);
                                return (
                                    <div key={rider.naam} className="rider-card animate-fade-in" onClick={() => setSelectedRider(rider)}>
                                        <div className="rider-header">
                                            <div>
                                                <div className="rider-name">{rider.naam}</div>
                                                <div className="rider-team">{rider.team || 'Geen team'}</div>
                                            </div>
                                            <div className="rider-price">€{rider.prijs}M</div>
                                        </div>

                                        <div className="tags">
                                            <span className="tag">{rider.specialiteit}</span>
                                            <span className="tag">{rider.races} races</span>
                                            {rider.formMultiplier > 1.1 && (
                                                <span className="tag" style={{ background: 'rgba(0, 200, 83, 0.2)', color: '#00c853', border: '1px solid rgba(0, 200, 83, 0.3)' }}>🔥 Vorm {Math.round((rider.formMultiplier - 1) * 100)}%</span>
                                            )}
                                            {rider.isOutsider && (
                                                <span className="tag" style={{ background: 'rgba(255, 215, 0, 0.2)', color: '#ffd700', border: '1px solid rgba(255, 215, 0, 0.3)' }}>💡 Outsider</span>
                                            )}
                                        </div>

                                        <div className="rider-stats">
                                            <div className="stat-item">
                                                <span className="stat-label">Punten '25</span>
                                                <span className="stat-value">{rider.historiek.p2025 || 0}</span>
                                            </div>
                                            <div className="stat-item" style={{ alignItems: 'flex-end' }}>
                                                <span className="stat-label">Proj. '26</span>
                                                <span className="stat-value highlight">{rider.verwachtePunten}</span>
                                            </div>
                                        </div>

                                        <button
                                            className={`add-btn btn ${isSelected ? 'btn-outline' : 'btn-primary'}`}
                                            onClick={(e) => { e.stopPropagation(); toggleTeam(rider); }}
                                            style={{ marginTop: '1rem' }}
                                        >
                                            {isSelected ? 'Verwijder' : 'Voeg toe'}
                                        </button>
                                    </div>
                                )
                            })}
                        </div>
                        {filteredRiders.length > 50 && (
                            <p className="text-muted" style={{ marginTop: '2rem', textAlign: 'center' }}>Typ om verder te zoeken in de overige {(filteredRiders.length - 50)} renners...</p>
                        )}
                    </div>

                    <aside className="team-sidebar animate-fade-in">
                        <div className="budget-circle">
                            <span className="amount">€{remainingBudget.toFixed(1)}</span>
                            <span className="label">BUDGET OVER</span>
                        </div>

                        {/* Tab switcher */}
                        <div style={{ display: 'flex', gap: '0', marginBottom: '1rem', borderBottom: '2px solid var(--border-color)' }}>
                            <button
                                onClick={() => setSidebarTab('team')}
                                style={{
                                    flex: 1, padding: '0.6rem', background: 'none', border: 'none', cursor: 'pointer',
                                    color: sidebarTab === 'team' ? 'var(--primary)' : 'var(--text-secondary)',
                                    borderBottom: sidebarTab === 'team' ? '2px solid var(--primary)' : '2px solid transparent',
                                    fontWeight: sidebarTab === 'team' ? 'bold' : 'normal', fontSize: '0.9rem', marginBottom: '-2px'
                                }}
                            >
                                Mijn Team ({team.length}/20)
                            </button>
                            <button
                                onClick={() => setSidebarTab('outsiders')}
                                style={{
                                    flex: 1, padding: '0.6rem', background: 'none', border: 'none', cursor: 'pointer',
                                    color: sidebarTab === 'outsiders' ? '#ffd700' : 'var(--text-secondary)',
                                    borderBottom: sidebarTab === 'outsiders' ? '2px solid #ffd700' : '2px solid transparent',
                                    fontWeight: sidebarTab === 'outsiders' ? 'bold' : 'normal', fontSize: '0.9rem', marginBottom: '-2px'
                                }}
                            >
                                💡 Outsiders ({outsiders.length})
                            </button>
                        </div>

                        {sidebarTab === 'team' && (
                            <>
                                <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
                                    <button
                                        className="btn btn-outline"
                                        onClick={() => handleAutoFillTeam(false)}
                                        disabled={isOptimizing || riders.length === 0}
                                        style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem', flex: 1 }}
                                    >
                                        {isOptimizing ? '⏳ Bezig...' : '✨ Auto-Fill Team'}
                                    </button>
                                    <button
                                        className="btn btn-outline"
                                        onClick={() => handleAutoFillTeam(true)}
                                        disabled={isOptimizing || riders.length === 0}
                                        style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem', flex: 1, borderColor: '#ffd700', color: '#ffd700' }}
                                    >
                                        {isOptimizing ? '⏳ Bezig...' : '💡 + Outsiders'}
                                    </button>
                                </div>

                                <div className="team-list">
                                    {team.length === 0 ? (
                                        <p className="text-muted" style={{ textAlign: 'center', margin: '2rem 0' }}>Nog geen renners gekozen.</p>
                                    ) : (
                                        team.map(r => (
                                            <div key={r.naam} className="team-item">
                                                <div className="team-item-info">
                                                    <strong style={{ cursor: 'pointer' }} onClick={() => setSelectedRider(r)}>{r.naam}</strong>
                                                    <span className="text-muted" style={{ fontSize: '0.8rem' }}>Proj: {r.verwachtePunten} ptn • €{r.prijs}M</span>
                                                </div>
                                                <button className="team-item-remove" onClick={() => toggleTeam(r)}>✕</button>
                                            </div>
                                        ))
                                    )}
                                </div>
                                <div style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', fontWeight: 'bold' }}>
                                    <span>Totale projectie</span>
                                    <span className="text-primary">{team.reduce((acc, r) => acc + r.verwachtePunten, 0)} ptn</span>
                                </div>
                            </>)}

                        {sidebarTab === 'outsiders' && (
                            <div className="outsiders-tab">
                                <p className="text-muted" style={{ fontSize: '0.8rem', marginBottom: '1rem', lineHeight: 1.4 }}>
                                    💡 Outsiders zijn renners met een lage Sporza-historiek maar een sterke huidige vorm (ProCyclingStats 2026).
                                    Ze zijn vaak goedkoop en kunnen verrassen!
                                </p>
                                {outsiders.length === 0 ? (
                                    <p className="text-muted" style={{ textAlign: 'center' }}>Geen outsiders gevonden. Update de data eerst.</p>
                                ) : (
                                    outsiders.slice(0, 20).map(outsider => {
                                        const swap = getSwapSuggestion(outsider);
                                        const isInTeam = team.find(r => r.naam === outsider.naam);
                                        return (
                                            <div key={outsider.naam} style={{
                                                background: 'rgba(255, 215, 0, 0.05)',
                                                border: '1px solid rgba(255, 215, 0, 0.15)',
                                                borderRadius: '10px',
                                                padding: '0.8rem',
                                                marginBottom: '0.6rem'
                                            }}>
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                                    <div>
                                                        <strong style={{ cursor: 'pointer', color: '#ffd700' }} onClick={() => setSelectedRider(outsider)}>
                                                            {outsider.naam}
                                                        </strong>
                                                        <div className="text-muted" style={{ fontSize: '0.75rem' }}>
                                                            €{outsider.prijs}M • PCS: {outsider.pcsScore} • Proj: {outsider.verwachtePunten}
                                                        </div>
                                                    </div>
                                                    <button
                                                        className={`btn ${isInTeam ? 'btn-outline' : 'btn-primary'}`}
                                                        onClick={() => toggleTeam(outsider)}
                                                        style={{ padding: '0.3rem 0.6rem', fontSize: '0.75rem' }}
                                                    >
                                                        {isInTeam ? '✕' : '+'}
                                                    </button>
                                                </div>
                                                {swap && !isInTeam && (
                                                    <div style={{
                                                        marginTop: '0.5rem',
                                                        padding: '0.4rem 0.6rem',
                                                        background: 'rgba(255, 100, 100, 0.1)',
                                                        borderRadius: '6px',
                                                        fontSize: '0.75rem',
                                                        color: 'var(--text-secondary)'
                                                    }}>
                                                        💡 Wissel <strong style={{ color: '#ff6b6b' }}>{swap.naam}</strong> (€{swap.prijs}M, Proj: {swap.verwachtePunten})
                                                        → <strong style={{ color: '#ffd700' }}>{outsider.naam}</strong> (Proj: {outsider.verwachtePunten})
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        )}
                    </aside>

                </div>
            </main>
        </div>
    );
}

export default App;
