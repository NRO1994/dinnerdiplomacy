// Familienküche - Frontend App

// ============================================
// Toast Notifications & Utilities
// ============================================

function toast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toastEl = document.createElement('div');
    toastEl.className = `toast ${type}`;
    toastEl.textContent = message;
    container.appendChild(toastEl);

    setTimeout(() => {
        toastEl.remove();
    }, 3000);
}

// Offline Detection
const offlineBanner = document.getElementById('offline-banner');

function updateOnlineStatus() {
    if (!navigator.onLine) {
        offlineBanner.classList.remove('hidden');
    } else {
        offlineBanner.classList.add('hidden');
    }
}

window.addEventListener('online', updateOnlineStatus);
window.addEventListener('offline', updateOnlineStatus);
updateOnlineStatus();

// API Helper with error handling
async function apiCall(url, options = {}) {
    try {
        const response = await fetch(url, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                ...options.headers,
            },
        });

        if (!response.ok) {
            const error = await response.json().catch(() => ({ detail: 'Unbekannter Fehler' }));
            throw new Error(error.detail || `HTTP ${response.status}`);
        }

        return response;
    } catch (error) {
        if (!navigator.onLine) {
            throw new Error('Keine Internetverbindung');
        }
        throw error;
    }
}

// State
let currentPlan = null;
let letzteWoche = null;
let currentProfile = null;
let currentFavorites = null;
let currentHistory = null;

// DOM Elements - Navigation
const navPlan = document.getElementById('nav-plan');
const navShopping = document.getElementById('nav-shopping');
const navProfile = document.getElementById('nav-profile');
const viewPlan = document.getElementById('view-plan');
const viewShopping = document.getElementById('view-shopping');
const viewProfile = document.getElementById('view-profile');

// DOM Elements - Plan
const planLoading = document.getElementById('plan-loading');
const planEmpty = document.getElementById('plan-empty');
const planGrid = document.getElementById('plan-grid');
const planActions = document.getElementById('plan-actions');

// DOM Elements - Shopping
const shoppingEmpty = document.getElementById('shopping-empty');
const shoppingList = document.getElementById('shopping-list');

// DOM Elements - Recipe Modal
const recipeModal = document.getElementById('recipe-modal');
const recipeDetail = document.getElementById('recipe-detail');
const modalClose = document.getElementById('modal-close');

// DOM Elements - Generate Modal
const generateModal = document.getElementById('generate-modal');
const generateForm = document.getElementById('generate-form');
const rueckblickSection = document.getElementById('rueckblick-section');
const rueckblickList = document.getElementById('rueckblick-list');
const btnGenerate = document.getElementById('btn-generate');
const btnRegenerate = document.getElementById('btn-regenerate');
const btnConfirm = document.getElementById('btn-confirm');
const btnCancelGenerate = document.getElementById('btn-cancel-generate');

// DOM Elements - Confirm Modal
const confirmModal = document.getElementById('confirm-modal');
const btnCancelConfirm = document.getElementById('btn-cancel-confirm');
const btnDoConfirm = document.getElementById('btn-do-confirm');

// DOM Elements - Profile Tabs
const tabProfil = document.getElementById('tab-profil');
const tabFavorites = document.getElementById('tab-favorites');
const tabHistory = document.getElementById('tab-history');
const profileContent = document.getElementById('profile-content');
const favoritesContent = document.getElementById('favorites-content');
const historyContent = document.getElementById('history-content');

// ============================================
// Navigation
// ============================================

navPlan.addEventListener('click', () => showView('plan'));
navShopping.addEventListener('click', () => showView('shopping'));
navProfile.addEventListener('click', () => {
    showView('profile');
    loadProfileData();
});

function showView(view) {
    navPlan.classList.toggle('active', view === 'plan');
    navShopping.classList.toggle('active', view === 'shopping');
    navProfile.classList.toggle('active', view === 'profile');
    viewPlan.classList.toggle('active', view === 'plan');
    viewPlan.classList.toggle('hidden', view !== 'plan');
    viewShopping.classList.toggle('active', view === 'shopping');
    viewShopping.classList.toggle('hidden', view !== 'shopping');
    viewProfile.classList.toggle('active', view === 'profile');
    viewProfile.classList.toggle('hidden', view !== 'profile');
}

// Profile Tabs
tabProfil.addEventListener('click', () => showProfileTab('profil'));
tabFavorites.addEventListener('click', () => showProfileTab('favorites'));
tabHistory.addEventListener('click', () => showProfileTab('history'));

function showProfileTab(tab) {
    tabProfil.classList.toggle('active', tab === 'profil');
    tabFavorites.classList.toggle('active', tab === 'favorites');
    tabHistory.classList.toggle('active', tab === 'history');
    profileContent.classList.toggle('active', tab === 'profil');
    profileContent.classList.toggle('hidden', tab !== 'profil');
    favoritesContent.classList.toggle('active', tab === 'favorites');
    favoritesContent.classList.toggle('hidden', tab !== 'favorites');
    historyContent.classList.toggle('active', tab === 'history');
    historyContent.classList.toggle('hidden', tab !== 'history');

    if (tab === 'favorites') loadFavorites();
    if (tab === 'history') loadHistory();
}

// ============================================
// Plan Loading & Rendering
// ============================================

async function loadPlan() {
    try {
        const response = await fetch('/api/plan');
        if (response.status === 404) {
            currentPlan = null;
            showEmptyState();
            return;
        }
        currentPlan = await response.json();
        renderPlan();
        renderShoppingList();
    } catch (error) {
        console.error('Fehler beim Laden des Plans:', error);
        showEmptyState();
    }
}

function showEmptyState() {
    planEmpty.classList.remove('hidden');
    planGrid.classList.add('hidden');
    planActions.classList.add('hidden');
    shoppingEmpty.classList.remove('hidden');
    shoppingList.classList.add('hidden');
}

function renderPlan() {
    if (!currentPlan || !currentPlan.wochenplan) {
        showEmptyState();
        return;
    }

    planEmpty.classList.add('hidden');
    planGrid.classList.remove('hidden');
    planActions.classList.remove('hidden');

    planGrid.innerHTML = currentPlan.wochenplan.map((tag, index) => `
        <div class="plan-card" data-index="${index}">
            <div class="plan-card-header">
                <span class="plan-card-day">${tag.tag}</span>
                <span class="plan-card-duration">${tag.gericht.dauer_minuten} Min.</span>
            </div>
            <div class="plan-card-name">${tag.gericht.name}</div>
            <div class="plan-card-preview">
                ${tag.gericht.zutaten.slice(0, 3).map(z => z.name).join(', ')}...
            </div>
        </div>
    `).join('');

    planGrid.querySelectorAll('.plan-card').forEach(card => {
        card.addEventListener('click', () => {
            const index = parseInt(card.dataset.index);
            showRecipeDetail(currentPlan.wochenplan[index]);
        });
    });
}

// ============================================
// Shopping List
// ============================================

function renderShoppingList() {
    if (!currentPlan || !currentPlan.einkaufsliste) {
        shoppingEmpty.classList.remove('hidden');
        shoppingList.classList.add('hidden');
        return;
    }

    shoppingEmpty.classList.add('hidden');
    shoppingList.classList.remove('hidden');

    const categories = [
        { key: 'obst_gemuese', name: 'Obst & Gemüse' },
        { key: 'kuehlregal', name: 'Kühlregal' },
        { key: 'trockenware', name: 'Trockenware' },
        { key: 'sonstiges', name: 'Sonstiges' },
    ];

    const checkedItems = JSON.parse(localStorage.getItem('shopping_checked') || '{}');

    shoppingList.innerHTML = categories
        .filter(cat => currentPlan.einkaufsliste[cat.key]?.length > 0)
        .map(cat => `
            <div class="shopping-category">
                <h3>${cat.name}</h3>
                ${currentPlan.einkaufsliste[cat.key].map((item, i) => {
                    const itemId = `${cat.key}-${i}`;
                    const isChecked = checkedItems[itemId] || false;
                    return `
                        <div class="shopping-item ${isChecked ? 'checked' : ''}" data-id="${itemId}">
                            <input type="checkbox" id="${itemId}" ${isChecked ? 'checked' : ''}>
                            <label for="${itemId}">${item.name}</label>
                            <span class="amount">${item.menge} ${item.einheit}</span>
                        </div>
                    `;
                }).join('')}
            </div>
        `).join('');

    shoppingList.querySelectorAll('input[type="checkbox"]').forEach(checkbox => {
        checkbox.addEventListener('change', (e) => {
            const itemId = e.target.id;
            const item = e.target.closest('.shopping-item');
            item.classList.toggle('checked', e.target.checked);

            const checked = JSON.parse(localStorage.getItem('shopping_checked') || '{}');
            if (e.target.checked) {
                checked[itemId] = true;
            } else {
                delete checked[itemId];
            }
            localStorage.setItem('shopping_checked', JSON.stringify(checked));
        });
    });
}

// ============================================
// Recipe Detail with Rating
// ============================================

function showRecipeDetail(tagesplan) {
    const gericht = tagesplan.gericht;

    recipeDetail.innerHTML = `
        <h2>${gericht.name}</h2>
        <div class="recipe-meta">
            <span>${tagesplan.tag}</span>
            <span>${gericht.dauer_minuten} Minuten</span>
            <span>${gericht.schwierigkeit}</span>
        </div>

        <div class="recipe-rating">
            <button class="rating-btn rating-hit" data-name="${gericht.name}" title="Hit - Lieblingsrezept">
                <span class="rating-icon">👍</span>
            </button>
            <button class="rating-btn rating-miss" data-name="${gericht.name}" title="Miss - Nicht wieder">
                <span class="rating-icon">👎</span>
            </button>
        </div>

        <div class="recipe-section">
            <h3>Zutaten</h3>
            <ul>
                ${gericht.zutaten.map(z => `
                    <li>${z.menge} ${z.einheit} ${z.name}</li>
                `).join('')}
            </ul>
        </div>

        <div class="recipe-section">
            <h3>Zubereitung</h3>
            <ul class="recipe-steps">
                ${gericht.schritte.map(s => `<li><span>${s}</span></li>`).join('')}
            </ul>
        </div>

        ${gericht.kleinkind_tipp ? `
            <div class="recipe-tip">
                <strong>Kleinkind-Tipp</strong>
                ${gericht.kleinkind_tipp}
            </div>
        ` : ''}
    `;

    // Rating button handlers
    recipeDetail.querySelector('.rating-hit').addEventListener('click', async (e) => {
        const name = e.currentTarget.dataset.name;
        await addFavorite('hit', name);
        toast(`"${name}" als Favorit gespeichert`, 'success');
    });

    recipeDetail.querySelector('.rating-miss').addEventListener('click', async (e) => {
        const name = e.currentTarget.dataset.name;
        await addFavorite('miss', name);
        toast(`"${name}" wird nicht mehr vorgeschlagen`, 'success');
    });

    recipeModal.classList.remove('hidden');
}

async function addFavorite(type, name) {
    try {
        await fetch(`/api/favorites/${type}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, notiz: null }),
        });
    } catch (error) {
        console.error('Fehler beim Speichern:', error);
    }
}

// Modal close handlers
modalClose.addEventListener('click', () => {
    recipeModal.classList.add('hidden');
});

recipeModal.addEventListener('click', (e) => {
    if (e.target === recipeModal) {
        recipeModal.classList.add('hidden');
    }
});

// ============================================
// Plan Generation
// ============================================

async function loadLetzteWoche() {
    try {
        const response = await fetch('/api/plan/letzte-woche');
        if (response.ok) {
            letzteWoche = await response.json();
        }
    } catch (error) {
        console.error('Fehler beim Laden der letzten Woche:', error);
    }
}

function renderRueckblick() {
    if (!letzteWoche || !letzteWoche.gerichte || letzteWoche.gerichte.length === 0) {
        rueckblickSection.classList.add('hidden');
        return;
    }

    rueckblickSection.classList.remove('hidden');
    rueckblickList.innerHTML = letzteWoche.gerichte.map((g, i) => `
        <div class="rueckblick-item" data-index="${i}">
            <div class="rueckblick-header">
                <span class="rueckblick-tag">${g.tag}</span>
                <span class="rueckblick-gericht">${g.geplant}</span>
            </div>
            <div class="rueckblick-options">
                <label class="rueckblick-checkbox">
                    <input type="checkbox" name="gekocht-${i}" checked>
                    <span>Gekocht</span>
                </label>
                <div class="rueckblick-alternative hidden">
                    <input type="text" name="stattdessen-${i}"
                        placeholder="Was wurde stattdessen gekocht?">
                </div>
            </div>
        </div>
    `).join('');

    rueckblickList.querySelectorAll('input[type="checkbox"]').forEach((checkbox, i) => {
        checkbox.addEventListener('change', (e) => {
            const item = e.target.closest('.rueckblick-item');
            const altInput = item.querySelector('.rueckblick-alternative');
            altInput.classList.toggle('hidden', e.target.checked);
        });
    });
}

function collectRueckblick() {
    if (!letzteWoche || !letzteWoche.gerichte) return [];

    return letzteWoche.gerichte.map((g, i) => {
        const gekocht = document.querySelector(`input[name="gekocht-${i}"]`)?.checked ?? true;
        const stattdessen = document.querySelector(`input[name="stattdessen-${i}"]`)?.value || null;
        return {
            tag: g.tag,
            geplant: g.geplant,
            gekocht: gekocht,
            stattdessen: gekocht ? null : stattdessen,
        };
    });
}

async function openGenerateModal() {
    await loadLetzteWoche();
    renderRueckblick();
    document.getElementById('besonderheiten').value = '';
    generateModal.classList.remove('hidden');
}

btnGenerate.addEventListener('click', openGenerateModal);
btnRegenerate.addEventListener('click', openGenerateModal);

btnCancelGenerate.addEventListener('click', () => {
    generateModal.classList.add('hidden');
});

generateForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    generateModal.classList.add('hidden');

    const besonderheiten = document.getElementById('besonderheiten').value;
    const rueckblick = collectRueckblick();

    planEmpty.classList.add('hidden');
    planGrid.classList.add('hidden');
    planActions.classList.add('hidden');
    planLoading.classList.remove('hidden');

    try {
        const response = await fetch('/api/plan/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ besonderheiten, rueckblick }),
        });

        const result = await response.json();

        if (result.success) {
            currentPlan = result.plan;
            localStorage.removeItem('shopping_checked');
            renderPlan();
            renderShoppingList();
        } else {
            toast('Fehler: ' + result.error, 'error');
            if (currentPlan) {
                renderPlan();
            } else {
                showEmptyState();
            }
        }
    } catch (error) {
        console.error('Fehler beim Generieren:', error);
        toast('Fehler beim Generieren des Plans', 'error');
        if (currentPlan) {
            renderPlan();
        } else {
            showEmptyState();
        }
    } finally {
        planLoading.classList.add('hidden');
    }
});

// ============================================
// Plan Confirmation
// ============================================

btnConfirm.addEventListener('click', () => {
    confirmModal.classList.remove('hidden');
});

btnCancelConfirm.addEventListener('click', () => {
    confirmModal.classList.add('hidden');
});

btnDoConfirm.addEventListener('click', async () => {
    confirmModal.classList.add('hidden');

    try {
        const response = await fetch('/api/plan/confirm', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ rueckblick: [] }),
        });

        const result = await response.json();

        if (result.success) {
            toast(`Plan für ${result.kalenderwoche} bestätigt`, 'success');
        } else {
            toast('Fehler beim Bestätigen', 'error');
        }
    } catch (error) {
        console.error('Fehler beim Bestätigen:', error);
        toast('Fehler beim Bestätigen', 'error');
    }
});

// ============================================
// Profile Management
// ============================================

async function loadProfileData() {
    try {
        const response = await fetch('/api/profile');
        if (response.ok) {
            currentProfile = await response.json();
            renderProfile();
        }
    } catch (error) {
        console.error('Fehler beim Laden des Profils:', error);
    }
}

function renderProfile() {
    if (!currentProfile) return;

    // Ernährung
    document.getElementById('ernaehrung').value = currentProfile.ernaehrung || 'vegetarisch';

    // Personen
    renderPersonen();

    // Tags
    renderTags('vorlieben', currentProfile.vorlieben || []);
    renderTags('abneigungen', currentProfile.abneigungen || []);
    renderTags('allergien', [...(currentProfile.allergien || []), ...(currentProfile.unvertraeglichkeiten || [])]);
}

function renderPersonen() {
    const container = document.getElementById('personen-list');
    container.innerHTML = (currentProfile.personen || []).map((p, i) => `
        <div class="person-item" data-index="${i}">
            <input type="text" value="${p.name}" placeholder="Name" class="person-name">
            <input type="number" value="${p.alter || ''}" placeholder="Alter" class="person-alter" min="0" max="120">
            <input type="text" value="${p.besonderheiten || ''}" placeholder="Besonderheiten" class="person-besonderheiten">
            <button type="button" class="btn-remove" onclick="removePerson(${i})">×</button>
        </div>
    `).join('');
}

function renderTags(type, tags) {
    const container = document.getElementById(`${type}-tags`);
    container.innerHTML = tags.map(tag => `
        <span class="tag">
            ${tag}
            <button type="button" class="tag-remove" onclick="removeTag('${type}', '${tag}')">×</button>
        </span>
    `).join('');
}

// Global functions for onclick handlers
window.removePerson = function(index) {
    currentProfile.personen.splice(index, 1);
    renderPersonen();
};

window.removeTag = function(type, tag) {
    if (type === 'allergien') {
        currentProfile.allergien = currentProfile.allergien.filter(t => t !== tag);
        currentProfile.unvertraeglichkeiten = currentProfile.unvertraeglichkeiten.filter(t => t !== tag);
        renderTags('allergien', [...currentProfile.allergien, ...currentProfile.unvertraeglichkeiten]);
    } else {
        currentProfile[type] = currentProfile[type].filter(t => t !== tag);
        renderTags(type, currentProfile[type]);
    }
};

// Add person button
document.getElementById('btn-add-person').addEventListener('click', () => {
    if (!currentProfile.personen) currentProfile.personen = [];
    currentProfile.personen.push({ name: '', alter: null, besonderheiten: null });
    renderPersonen();
});

// Add tag buttons
document.getElementById('btn-add-vorliebe').addEventListener('click', () => {
    const input = document.getElementById('vorlieben-input');
    if (input.value.trim()) {
        if (!currentProfile.vorlieben) currentProfile.vorlieben = [];
        currentProfile.vorlieben.push(input.value.trim());
        renderTags('vorlieben', currentProfile.vorlieben);
        input.value = '';
    }
});

document.getElementById('btn-add-abneigung').addEventListener('click', () => {
    const input = document.getElementById('abneigungen-input');
    if (input.value.trim()) {
        if (!currentProfile.abneigungen) currentProfile.abneigungen = [];
        currentProfile.abneigungen.push(input.value.trim());
        renderTags('abneigungen', currentProfile.abneigungen);
        input.value = '';
    }
});

document.getElementById('btn-add-allergie').addEventListener('click', () => {
    const input = document.getElementById('allergien-input');
    if (input.value.trim()) {
        if (!currentProfile.allergien) currentProfile.allergien = [];
        currentProfile.allergien.push(input.value.trim());
        renderTags('allergien', [...currentProfile.allergien, ...(currentProfile.unvertraeglichkeiten || [])]);
        input.value = '';
    }
});

// Save profile
document.getElementById('profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    // Collect person data from inputs
    const personItems = document.querySelectorAll('.person-item');
    currentProfile.personen = Array.from(personItems).map(item => ({
        name: item.querySelector('.person-name').value,
        alter: parseInt(item.querySelector('.person-alter').value) || null,
        besonderheiten: item.querySelector('.person-besonderheiten').value || null,
    }));

    currentProfile.ernaehrung = document.getElementById('ernaehrung').value;

    try {
        const response = await fetch('/api/profile', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(currentProfile),
        });

        if (response.ok) {
            toast('Profil gespeichert', 'success');
        } else {
            toast('Fehler beim Speichern', 'error');
        }
    } catch (error) {
        console.error('Fehler beim Speichern:', error);
        toast('Fehler beim Speichern', 'error');
    }
});

// ============================================
// Favorites (Hits & Misses)
// ============================================

async function loadFavorites() {
    try {
        const response = await fetch('/api/favorites');
        if (response.ok) {
            currentFavorites = await response.json();
            renderFavorites();
        }
    } catch (error) {
        console.error('Fehler beim Laden der Favorites:', error);
    }
}

function renderFavorites() {
    if (!currentFavorites) return;

    const hitsList = document.getElementById('hits-list');
    const missesList = document.getElementById('misses-list');

    hitsList.innerHTML = (currentFavorites.hits || []).length === 0
        ? '<p class="empty-hint">Noch keine Favoriten</p>'
        : currentFavorites.hits.map(h => `
            <div class="favorite-item hit">
                <span class="favorite-icon">👍</span>
                <span class="favorite-name">${h.name}</span>
                ${h.notiz ? `<span class="favorite-note">${h.notiz}</span>` : ''}
                <button class="btn-remove" onclick="deleteFavorite('hit', '${h.name}')">×</button>
            </div>
        `).join('');

    missesList.innerHTML = (currentFavorites.misses || []).length === 0
        ? '<p class="empty-hint">Noch keine Misses</p>'
        : currentFavorites.misses.map(m => `
            <div class="favorite-item miss">
                <span class="favorite-icon">👎</span>
                <span class="favorite-name">${m.name}</span>
                ${m.notiz ? `<span class="favorite-note">${m.notiz}</span>` : ''}
                <button class="btn-remove" onclick="deleteFavorite('miss', '${m.name}')">×</button>
            </div>
        `).join('');
}

window.deleteFavorite = async function(type, name) {
    try {
        await fetch(`/api/favorites/${type}/${encodeURIComponent(name)}`, {
            method: 'DELETE',
        });
        loadFavorites();
    } catch (error) {
        console.error('Fehler beim Löschen:', error);
    }
};

// ============================================
// History
// ============================================

async function loadHistory() {
    try {
        const response = await fetch('/api/history');
        if (response.ok) {
            currentHistory = await response.json();
            renderHistory();
        }
    } catch (error) {
        console.error('Fehler beim Laden der Historie:', error);
    }
}

function renderHistory() {
    const historyList = document.getElementById('history-list');
    const historyEmpty = document.getElementById('history-empty');

    if (!currentHistory || !currentHistory.wochen || currentHistory.wochen.length === 0) {
        historyList.classList.add('hidden');
        historyEmpty.classList.remove('hidden');
        return;
    }

    historyEmpty.classList.add('hidden');
    historyList.classList.remove('hidden');

    historyList.innerHTML = currentHistory.wochen.map(woche => `
        <div class="history-week">
            <div class="history-week-header">
                <h3>${woche.kalenderwoche}</h3>
                <button class="btn-small btn-danger" onclick="deleteWeek('${woche.kalenderwoche}')">Löschen</button>
            </div>
            <div class="history-meals">
                ${woche.gerichte.map(g => `
                    <div class="history-meal ${g.bewertung ? 'has-note' : ''}">
                        <span class="history-day">${g.tag}</span>
                        <span class="history-name">${g.name}</span>
                        ${g.bewertung ? `<span class="history-note">${g.bewertung}</span>` : ''}
                    </div>
                `).join('')}
            </div>
        </div>
    `).join('');
}

window.deleteWeek = async function(kw) {
    if (!confirm(`Woche ${kw} wirklich löschen?`)) return;

    try {
        await fetch(`/api/history/${encodeURIComponent(kw)}`, {
            method: 'DELETE',
        });
        loadHistory();
    } catch (error) {
        console.error('Fehler beim Löschen:', error);
    }
};

// ============================================
// Service Worker & Initialization
// ============================================

if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js')
        .then(reg => console.log('Service Worker registriert'))
        .catch(err => console.error('Service Worker Fehler:', err));
}

// Initialize
loadPlan();
