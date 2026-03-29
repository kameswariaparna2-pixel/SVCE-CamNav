// Global App State
const state = {
    map: null,
    markers: [],
    userMarker: null,
    userCircle: null,
    routingControl: null,
    userLocation: null,
    watchId: null
};

// DOM References
const elements = {
    searchInput: document.getElementById('searchInput'),
    searchResults: document.getElementById('searchResults'),
    locateMeBtn: document.getElementById('locateMeBtn'),
    menuBtn: document.getElementById('menuBtn'),
    locationSheet: document.getElementById('locationSheet'),
    sheetTitle: document.getElementById('sheetTitle'),
    sheetDesc: document.getElementById('sheetDesc'),
    sheetImage: document.getElementById('sheetImage'),
    routeMetrics: document.getElementById('routeMetrics'),
    metricDistance: document.getElementById('metricDistance'),
    timeWalk: document.getElementById('timeWalk'),
    timeBike: document.getElementById('timeBike'),
    timeTrain: document.getElementById('timeTrain'),
    timeAuto: document.getElementById('timeAuto'),
    closeSheetBtn: document.getElementById('closeSheetBtn'),
    directionsBtn: document.getElementById('directionsBtn'),
    routeBtn: document.getElementById('routeBtn')
};

// Initialize Map
function initMap() {
    state.map = L.map('map', { zoomControl: false }).setView(svceData.default_center, svceData.default_zoom);

    L.control.zoom({ position: 'bottomright' }).addTo(state.map);

    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> contributors',
        maxZoom: 22
    }).addTo(state.map);

    // Custom Icon Setup
    const premiumIcon = L.divIcon({
        className: 'premium-marker',
        iconAnchor: [16, 32],
        popupAnchor: [0, -32],
        html: `<div class="marker-pin"></div>`
    });

    // Plot Locations
    svceData.locations.forEach((loc) => {
        const marker = L.marker([loc.lat, loc.lng], { icon: premiumIcon }).addTo(state.map);
        state.markers.push({ ...loc, marker });

        marker.on('click', () => {
            selectLocation(loc);
        });
    });

    // Map click dismisses UI
    state.map.on('click', () => {
        elements.locationSheet.classList.add('hidden');
        elements.searchResults.classList.add('hidden');
    });
}

// Logic: Search Functionality
function initSearch() {
    elements.searchInput.addEventListener('input', (e) => {
        const query = e.target.value.toLowerCase().trim();
        if (!query) {
            elements.searchResults.classList.add('hidden');
            return;
        }

        const filtered = state.markers.filter(m => m.name.toLowerCase().includes(query) || m.desc.toLowerCase().includes(query));
        renderSearchResults(filtered);
    });

    // Close on outside click
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.glass-header')) elements.searchResults.classList.add('hidden');
    });
}

function renderSearchResults(results) {
    elements.searchResults.innerHTML = '';
    if (results.length === 0) {
        elements.searchResults.innerHTML = `<div class="search-item"><div class="search-item-title" style="color:var(--text-muted)">No results found</div></div>`;
    } else {
        results.forEach(loc => {
            const div = document.createElement('div');
            div.className = 'search-item';
            div.innerHTML = `<div class="search-item-title">${loc.name}</div><div class="search-item-desc">${loc.desc}</div>`;
            div.onclick = () => {
                selectLocation(loc);
                elements.searchResults.classList.add('hidden');
                elements.searchInput.value = loc.name;
            };
            elements.searchResults.appendChild(div);
        });
    }
    elements.searchResults.classList.remove('hidden');
}

// Logic: Location Selection & UI Update
function selectLocation(loc) {
    state.map.flyTo([loc.lat, loc.lng], 19, { duration: 0.6 });
    
    elements.sheetTitle.textContent = loc.name;
    elements.sheetDesc.textContent = loc.desc;
    
    if (loc.image) {
        elements.sheetImage.src = loc.image;
        elements.sheetImage.parentElement.style.display = 'block';
    } else {
        elements.sheetImage.parentElement.style.display = 'none';
        elements.sheetImage.src = '';
    }

    elements.routeMetrics.classList.add('hidden');
    elements.locationSheet.classList.remove('hidden');

    elements.directionsBtn.onclick = () => window.open(`https://www.google.com/maps/dir/?api=1&destination=${loc.lat},${loc.lng}`, '_blank');
    
    // Bind current target to Route button
    elements.routeBtn.onclick = () => calculateRoute(loc);
}

// Logic: Routing Machine
function calculateRoute(destination) {
    if (!state.userLocation) {
        alert("Please activate 'Locate Me' (compass button) to establish your starting position.");
        return;
    }

    if (state.routingControl) state.map.removeControl(state.routingControl);

    state.routingControl = L.Routing.control({
        waypoints: [
            L.latLng(state.userLocation.lat, state.userLocation.lng),
            L.latLng(destination.lat, destination.lng)
        ],
        routeWhileDragging: false,
        addWaypoints: false,
        showAlternatives: false,
        fitSelectedRoutes: true,
        lineOptions: {
            styles: [{ color: 'var(--primary)', opacity: 0.8, weight: 6, className: 'animated-route-line' }]
        },
        createMarker: () => null // Hide extra default markers
    }).addTo(state.map);

    state.routingControl.on('routesfound', (e) => {
        const distanceMeters = e.routes[0].summary.totalDistance;
        
        elements.metricDistance.textContent = distanceMeters > 1000 ? (distanceMeters / 1000).toFixed(1) + 'k' : Math.round(distanceMeters);

        const formatTime = (secs) => {
            if (secs < 60) return '< 1m';
            if (secs > 3600) return `${Math.floor(secs/3600)}h ${Math.round((secs%3600)/60)}m`;
            return `${Math.round(secs/60)}m`;
        };

        // Speeds: Walk=1.4m/s, Bike=4.1m/s, Transit=11m/s, Auto=8.3m/s
        elements.timeWalk.textContent = formatTime(distanceMeters / 1.4);
        elements.timeBike.textContent = formatTime(distanceMeters / 4.1);
        elements.timeTrain.textContent = formatTime(distanceMeters / 11);
        elements.timeAuto.textContent = formatTime(distanceMeters / 8.3);

        elements.routeMetrics.classList.remove('hidden');
    });
}

// Logic: Geolocation
function initLocateMe() {
    elements.locateMeBtn.addEventListener('click', () => {
        if (!navigator.geolocation) return alert("Geolocation not supported.");

        if (state.watchId !== null) {
            navigator.geolocation.clearWatch(state.watchId);
            state.watchId = null;
            elements.locateMeBtn.classList.remove('active');
            if (state.userMarker) {
                state.map.removeLayer(state.userMarker);
                state.map.removeLayer(state.userCircle);
                state.userMarker = null;
            }
            return;
        }

        elements.locateMeBtn.classList.add('active');
        state.watchId = navigator.geolocation.watchPosition(
            pos => {
                const { latitude: lat, longitude: lng, accuracy } = pos.coords;
                state.userLocation = { lat, lng };

                if (state.userMarker) {
                    state.userMarker.setLatLng([lat, lng]);
                    state.userCircle.setLatLng([lat, lng]);
                    state.userCircle.setRadius(accuracy);
                } else {
                    const icon = L.divIcon({ className: 'user-pulse-marker', iconSize: [20, 20], iconAnchor: [10, 10] });
                    state.userMarker = L.marker([lat, lng], { icon, zIndexOffset: 1000 }).addTo(state.map);
                    state.userCircle = L.circle([lat, lng], { radius: accuracy, color: 'var(--primary)', fillOpacity: 0.1, weight: 1 }).addTo(state.map);
                    state.map.flyTo([lat, lng], 18, { duration: 1.0 });
                }
            },
            err => {
                console.error(err);
                alert("Location access denied or unavailable.");
                elements.locateMeBtn.classList.remove('active');
                state.watchId = null;
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
        );
    });
}

// Logic: Menu (View All)
function initMenu() {
    elements.menuBtn.onclick = () => {
        const bounds = L.latLngBounds(state.markers.map(m => [m.lat, m.lng]));
        state.map.fitBounds(bounds, { padding: [40, 40] });
        renderSearchResults(state.markers); // populate search with all items
        elements.searchInput.value = '';
    };
}

// Boot up
document.addEventListener('DOMContentLoaded', () => {
    initMap();
    initSearch();
    initLocateMe();
    initMenu();

    elements.closeSheetBtn.onclick = () => elements.locationSheet.classList.add('hidden');
});
