'use strict';

const SHORT_OPENING = "op";
const SHORT_ENDING = "ed";
const OPENING = "Opening";
const ENDING = "Ending";
const ANIME = "Anime";
const TRAILER = "Trailer";

const SEASONS = ['Winter', 'Spring', 'Summer', 'Fall'];
const FULL_YEAR_LABEL = 'Full Year';

const ANIMETHEMES_SEARCH_URL = "https://animethemes.moe/search?q=";
const YOUTUBE_SEARCH_URL = "https://www.youtube.com/results?search_query=";
const MYANIMELIST_IMG_URL = "https://cdn.myanimelist.net/images/anime";

const TYPES = {
  [OPENING]: 1,
  [ENDING]: 2,
  [ANIME]: 0,
};

const removeExtension = (url) => {
    const raw = String(url || '');
    const [withoutQuery] = raw.split('?');
    return withoutQuery.replace(/\.(jpg|jpeg|png|webp)$/i, '');
};

const extractImgId = (url) => {
    const regex = /\/(\d+\/\d+)\.(webp|jpe?g)(\?.*)?$/;
    const match = url.match(regex);
    return match ? match[1] + (match[3] || "") : "";
};

const extractImgBaseId = (url) => {
    const regex = /\/(\d+\/\d+)\.(webp|jpe?g)(\?.*)?$/;
    const match = String(url || '').match(regex);
    return match ? match[1] : "";
};

const extractLooseBaseId = (url) => {
    const match = String(url || '').match(/(\d+\/\d+)/);
    return match ? match[1] : "";
};

const extractQuery = (url) => {
    const raw = String(url || '');
    const idx = raw.indexOf('?');
    return idx >= 0 ? raw.slice(idx + 1) : '';
};

function sameImageRef(a, b) {
    const aFull = extractImgId(a);
    const bFull = extractImgId(b);
    if (aFull && bFull) return aFull === bFull;

    const aBase = extractLooseBaseId(a);
    const bBase = extractLooseBaseId(b);
    if (!aBase || !bBase || aBase !== bBase) return false;

    const aQuery = extractQuery(a);
    const bQuery = extractQuery(b);
    if (aQuery || bQuery) return aQuery === bQuery;

    return true;
}

function isYearSelection(value) {
    return /^\d{4}$/.test(String(value || '').trim());
}

function getSeasonsForYear(year) {
    const yearStr = String(year);
    return SEASONS
        .map((season) => `${season} ${yearStr}`)
        .filter((key) => Array.isArray(window.dataTierlists[key]));
}

function buildDisambiguatedAnimeList(animeList) {
    const titleCounts = new Map();
    for (const item of animeList || []) {
        const title = String(item?.title || '');
        if (!title) continue;
        titleCounts.set(title, (titleCounts.get(title) || 0) + 1);
    }

    return (animeList || []).map((item) => {
        const title = String(item?.title || '');
        if (!title || (titleCounts.get(title) || 0) <= 1) return item;
        if (!item?.img || (!item?.op && !item?.ed)) return item;

        const paramName = item.op ? SHORT_OPENING : SHORT_ENDING;
        const paramValue = item.op ? item.op : item.ed;
        if (paramValue === undefined || paramValue === null || String(paramValue) === '') return item;

        const img = String(item.img);
        const query = extractQuery(img);
        const params = new URLSearchParams(query);
        if (!params.has(paramName)) {
            params.set(paramName, String(paramValue));
        }

        const base = img.split('?')[0];
        const newQuery = params.toString();
        return {
            ...item,
            img: newQuery ? `${base}?${newQuery}` : base
        };
    });
}

function getAnimeListForSelection(selection) {
    if (Array.isArray(window.dataTierlists[selection])) {
        return window.dataTierlists[selection];
    }

    if (isYearSelection(selection)) {
        const merged = [];
        for (const seasonKey of getSeasonsForYear(selection)) {
            merged.push(...window.dataTierlists[seasonKey]);
        }
        return buildDisambiguatedAnimeList(merged);
    }

    return [];
}

const COLOR_LIST = [
	'Blue',      // #0066CC
	'Magenta', // #FF00FF
    'Turquoise', // #40E0D0
	'Orange',    // #FF9933
];

const COLOR_NAME_MAP = {
	'Blue': 'Zenrac',
	'Magenta': 'Roka',
	'Turquoise': 'Froslame',
	'Orange': 'Atlas'
};
let colorIdentityPrompted = false;

const MAX_NAME_LEN = 200;
const DEFAULT_TIERS = ['S','A','B','C','D'];
const TIER_COLORS = [
	// from S to F
	'#ff6666',
	'#f0a731',
	'#f4d95b',
	'#66ff66',
	'#58c8f4',
	'#5b76f4',
	'#f45bed'
];

const TIERLIST_COOKIE = "saveTierlistsData";

let cookieData = {}

let unique_id = 0;

// Contains [[header, input, label]]
let all_headers = [];
let headers_orig_min_width;

// ---------------- Custom tierlist (?custom=true) ----------------
const CUSTOM_STORAGE_KEY = "customTierlistData";
const CUSTOM_TITLE = "Custom Tierlist";
const CUSTOM_MODE = new URLSearchParams(window.location.search).get('custom') === 'true'
	|| document.body?.getAttribute('data-custom') === '1';
let customReady = false;
let customBin = [];

// Image used for text-only items
function customTextCard(name) {
	const words = String(name).split(/\s+/);
	const lines = [''];
	for (let word of words) {
		while (word) {
			const current = lines[lines.length - 1];
			const next = current ? `${current} ${word}` : word;
			if (next.length <= 13) { lines[lines.length - 1] = next; word = ''; }
			else if (current) lines.push('');
			else { lines[lines.length - 1] = word.slice(0, 13); word = word.slice(13); if (word) lines.push(''); }
		}
	}
	const shown = lines.slice(0, 8);
	const start = 105 - (shown.length - 1) * 11;
	const text = shown.map((l, i) => `<text x="75" y="${start + i * 22}">${escapeHtml(l)}</text>`).join('');
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="150" height="210"><rect width="150" height="210" fill="#2b2d3a"/><g fill="#fff" font-family="sans-serif" font-size="17" font-weight="bold" text-anchor="middle" dominant-baseline="middle">${text}</g></svg>`;
	return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function customYoutubeId(url) {
	const m = String(url).match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|vi\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
	return m ? m[1] : '';
}

// data = { src, name, link, text, colors }
function customCreateItem(data) {
	const name = data.name || '';
	const src = data.text ? customTextCard(name) : data.src;
	const item = create_img_with_src(src, name);
	const img = item.querySelector('img');
	img.dataset.name = name;
	img.dataset.link = data.link || '';
	if (data.text) img.dataset.text = '1';
	img.addEventListener('click', (event) => {
		if (event.shiftKey) openColorSelector(img.closest('.image-container'));
		else if (event.ctrlKey || event.metaKey || event.altKey) {
			if (img.dataset.link) window.open(img.dataset.link, '_blank');
		} else customEditItem(img);
	});
	for (const color of data.colors || []) addColorBadge(item.querySelector('.image-container'), color);
	return item;
}

function customReadItem(img) {
	const badge = img.parentNode.querySelector('.color-badge');
	const text = img.dataset.text === '1';
	return {
		src: text ? '' : img.src,
		text,
		name: img.dataset.name || '',
		link: img.dataset.link || '',
		colors: badge ? JSON.parse(badge.dataset.colors || '[]') : []
	};
}

function customSerialize() {
	return {
		custom: true,
		title: document.querySelector('.title-label').innerText,
		rows: Array.from(tierlist_div.querySelectorAll('.row')).map((row) => ({
			name: row.querySelector('.header label').innerText.substr(0, MAX_NAME_LEN),
			imgs: Array.from(row.querySelectorAll('.items img')).map(customReadItem)
		})),
		untiered: Array.from(untiered_images.querySelectorAll('img')).map(customReadItem)
	};
}

// IndexedDB holds far more than localStorage, which a few GIFs would fill
function customDb(mode, action) {
	return new Promise((resolve, reject) => {
		const open = indexedDB.open(CUSTOM_STORAGE_KEY, 1);
		open.onupgradeneeded = () => open.result.createObjectStore('data');
		open.onerror = () => reject(open.error);
		open.onsuccess = () => {
			const db = open.result;
			const transaction = db.transaction('data', mode);
			const request = action(transaction.objectStore('data'));
			transaction.oncomplete = () => { db.close(); resolve(request.result); };
			transaction.onabort = () => { db.close(); reject(transaction.error); };
		};
	});
}

function customSave() {
	if (!customReady) return;
	customDb('readwrite', (store) => store.put(customSerialize(), 'current')).catch((e) => {
		console.error(e);
		alert('The tierlist could not be saved in this browser. Export to JSON to keep it.');
	});
}

async function customRestore() {
	try {
		const saved = await customDb('readonly', (store) => store.get('current'));
		// Fall back to what the previous version saved in localStorage
		customLoad(saved || loadFromLocalStorage(CUSTOM_STORAGE_KEY));
	} catch (e) {
		// Leave saving off so the stored tierlist is not overwritten
		console.error(e);
		alert('Could not read the saved tierlist. Reload the page to try again.');
	}
}

function customLoad(data) {
	customReady = false;
	hard_reset_list();
	all_headers = [];
	document.querySelector('.title-label').innerText = data?.title || CUSTOM_TITLE;
	const rows = data?.rows?.length ? data.rows : DEFAULT_TIERS.map((name) => ({ name, imgs: [] }));
	rows.forEach((row, i) => {
		const items = add_row(i, row.name).querySelector('.items');
		for (const entry of row.imgs || []) items.appendChild(customCreateItem(entry));
	});
	for (const entry of data?.untiered || []) untiered_images.appendChild(customCreateItem(entry));
	customReady = true;
	refreshTierListStyle();
}

function customAdd(data) {
	untiered_images.appendChild(customCreateItem(data));
	refreshTierListStyle();
}

// Downscales an image so it fits in localStorage and in the PNG export
function customShrink(blob) {
	return new Promise((resolve, reject) => {
		// A canvas would keep only the first frame: GIFs are stored untouched
		if (blob.type === 'image/gif') {
			const reader = new FileReader();
			reader.onload = () => resolve(reader.result);
			reader.onerror = () => reject(reader.error);
			reader.readAsDataURL(blob);
			return;
		}
		const url = URL.createObjectURL(blob);
		const image = new Image();
		image.onload = () => {
			const ratio = Math.min(1, 400 / Math.max(image.width, image.height));
			const canvas = document.createElement('canvas');
			canvas.width = Math.round(image.width * ratio);
			canvas.height = Math.round(image.height * ratio);
			const ctx = canvas.getContext('2d');
			ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
			URL.revokeObjectURL(url);
			// WebP keeps transparency; browsers that can't encode it return PNG
			resolve(canvas.toDataURL('image/webp', 0.85));
		};
		image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Invalid image')); };
		image.src = url;
	});
}

async function customAddFile(file) {
	const name = String(file.name || '').replace(/\.[^.]+$/, '');
	try {
		// "image.png" is the default name of a pasted screenshot
		customAdd({ src: await customShrink(file), name: name === 'image' ? '' : name });
	} catch {
		alert(`Could not read ${file.name || 'this image'}`);
	}
}

// Accepts an image URL, a YouTube link, or plain text
async function customAddFromInput(value, name = '') {
	value = value.trim();
	if (!value) return;
	if (!/^(https?:\/\/|data:image\/)/i.test(value)) {
		customAdd({ name: value, text: true });
		return;
	}
	const videoId = customYoutubeId(value);
	if (videoId) {
		customAdd({ src: `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`, name, link: value });
		return;
	}
	let src = value;
	try {
		const response = await fetch(value);
		if (response.ok) src = await customShrink(await response.blob());
	} catch {} // CORS refused: keep the remote URL
	customAdd({ src, name, link: value.startsWith('data:') ? '' : value });
}

function customEditItem(img) {
	Swal.fire({
		title: 'Edit item',
		html: `<input id="custom-edit-name" class="swal2-input" placeholder="Name" value="${escapeHtml(img.dataset.name)}">
			<input id="custom-edit-link" class="swal2-input" placeholder="Link (optional)" value="${escapeHtml(img.dataset.link)}">`,
		showCancelButton: true,
		confirmButtonText: 'Save',
		preConfirm: () => ({
			name: document.getElementById('custom-edit-name').value.trim(),
			link: document.getElementById('custom-edit-link').value.trim()
		})
	}).then((result) => {
		if (!result.isConfirmed) return;
		const { name, link } = result.value;
		if (link && !/^https?:\/\//i.test(link)) {
			alert('The link must start with http:// or https://');
			return;
		}
		img.dataset.name = img.title = img.alt = name;
		img.dataset.link = link;
		img.parentNode.querySelector('.title-img').textContent = name;
		if (img.dataset.text === '1') img.src = customTextCard(name);
		refreshTierListStyle();
	});
}

function customRandomize() {
	const items = Array.from(document.querySelectorAll('.tierlist .item, .images .item'));
	const rows = Array.from(tierlist_div.querySelectorAll('.row .items'));
	shuffleArray(items);
	for (const item of items) rows[Math.floor(Math.random() * rows.length)].appendChild(item);
	refreshTierListStyle();
}

function customExportJson() {
	const data = customSerialize();
	const a = document.createElement('a');
	a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
	a.download = (data.title || CUSTOM_TITLE) + '.json';
	a.click();
}

function customRestoreBin() {
	if (!customBin.length || !confirm(`Restore ${customBin.length} deleted item(s) to the pool?`)) return;
	for (const entry of customBin) untiered_images.appendChild(customCreateItem(entry));
	customBin = [];
	refreshTierListStyle();
}

// Deleted items go to the bin, so clicking the trash can brings them back
function customDeleteAll() {
	const imgs = Array.from(document.querySelectorAll('.tierlist .item img, .images .item img'));
	if (!imgs.length || !confirm(`Delete all ${imgs.length} item(s)?`)) return;
	customBin.push(...imgs.map(customReadItem));
	for (const img of imgs) img.closest('.item').remove();
	refreshTierListStyle();
}

function initCustomMode() {
	for (const id of ['seasonPicker', 'dropdown', 'dropdowntype']) {
		const el = document.getElementById(id);
		if (el) el.style.display = 'none';
	}
	document.getElementById('dropdown').selectedIndex = -1;

	const bar = document.createElement('div');
	bar.id = 'custom-toolbar';
	bar.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;justify-content:center;align-items:center;margin:12px 0;';
	bar.innerHTML = `
		<input type="text" id="custom-value" placeholder="Text, image URL or YouTube link" style="flex:1 1 260px;max-width:420px;padding:8px;">
		<input type="text" id="custom-name" placeholder="Name (for links)" style="flex:0 1 200px;padding:8px;">
		<button type="button" id="custom-add" style="padding:8px 14px;cursor:pointer;">Add</button>
		<button type="button" id="custom-files" style="padding:8px 14px;cursor:pointer;">Upload images</button>
		<button type="button" id="custom-delete-all" style="padding:8px 14px;cursor:pointer;">Delete all</button>
		<input type="file" id="custom-file-input" accept="image/*" multiple hidden>`;
	untiered_images.parentNode.insertBefore(bar, untiered_images);

	const value = bar.querySelector('#custom-value');
	const name = bar.querySelector('#custom-name');
	const fileInput = bar.querySelector('#custom-file-input');
	const submit = () => {
		customAddFromInput(value.value, name.value.trim());
		value.value = name.value = '';
		value.focus();
	};
	bar.querySelector('#custom-add').addEventListener('click', submit);
	for (const field of [value, name]) {
		field.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
	}
	bar.querySelector('#custom-delete-all').addEventListener('click', customDeleteAll);
	bar.querySelector('#custom-files').addEventListener('click', () => fileInput.click());
	fileInput.addEventListener('change', () => {
		for (const file of fileInput.files) customAddFile(file);
		fileInput.value = '';
	});

	// Capture phase: read the item before the trash handler removes it
	const trash = document.getElementById('trash');
	trash.addEventListener('drop', () => {
		if (dragged_image) customBin.push(customReadItem(dragged_image));
	}, true);
	trash.addEventListener('drop', () => refreshTierListStyle());

	customRestore();
	// Row and color changes don't all trigger a refresh
	window.addEventListener('pagehide', customSave);
}

// DOM elems
let untiered_images;
let tierlist_div;
let dragged_image;

const years = Object.keys(window.dataTierlists).map(key => {
  const parts = key.split(' ');
  return parseInt(parts[1], 10);
}).filter(year => !isNaN(year));

const minYear = Math.min(...years);
const maxYear = Math.max(...years);

const minDate = new Date(minYear, 0, 1);
const maxDate = new Date(maxYear, 11, 31); 

treatDuplicateFromSeason();

function treatDuplicateFromSeason() {
	for (var season in window.dataTierlists) {
		let items = window.dataTierlists[season];
		for (let item of items) {
			if (multipleEntries(item.title, items) && (item.op || item.ed)) {
				let paramName = item.op ? SHORT_OPENING : SHORT_ENDING;
				let paramValue = item.op ? item.op : item.ed;
				item.img = item.img + `?${paramName}=${paramValue}`;
			}
		}
	}
}

function detectAnimeSeason(img) {
	return Object.entries(window.dataTierlists)
	  .filter(([season, items]) => 
		items.some(item => item.img && item.img.includes(img))
	  )
	  .map(([season]) => season);
}

function getDefaultSelectionFallback() {
	const dropdown = document.getElementById("dropdown");
	const dropdownValue = dropdown?.value;
	if (dropdownValue && getAnimeListForSelection(dropdownValue).length > 0) {
		return dropdownValue;
	}

	const seasonKeys = Object.keys(window.dataTierlists || {});
	if (seasonKeys.length > 0) {
		return seasonKeys[0];
	}

	return '';
}

function getCurrentTierlistStorageKey() {
	const dropdown = document.getElementById("dropdown");
	const vis = document.getElementById('jpopListSelect');
	const dropdownType = document.getElementById("dropdowntype");
	const jpopModeSelect = document.getElementById("jpopModeSelect");
	const filename = dropdown?.value || vis?.value || '';
	const type = (document.body?.getAttribute('data-jpop') === '1' && jpopModeSelect)
		? jpopModeSelect.value
		: dropdownType?.value || '';
	return { filename, type };
}

function detectSelectionFromImageRefs(imageRefs, fallbackSelection = '') {
	const seasonScore = new Map();
	const seasonHits = new Map();
	const confidentSeasonHits = new Map();

	for (const rawRef of imageRefs || []) {
		if (!rawRef) continue;
		const ref = typeof rawRef === 'string' ? rawRef : rawRef.src;
		if (!ref) continue;

		let matches = detectAnimeSeason(ref);
		if (!matches || matches.length === 0) {
			const baseId = extractLooseBaseId(ref);
			if (baseId) matches = detectAnimeSeason(baseId);
		}

		const uniqueMatches = [...new Set(matches || [])];
		if (uniqueMatches.length === 0) continue;
		const weight = 1 / uniqueMatches.length;

		for (const season of uniqueMatches) {
			seasonScore.set(season, (seasonScore.get(season) || 0) + weight);
			seasonHits.set(season, (seasonHits.get(season) || 0) + 1);
		}

		// Strong signal: this image points to exactly one season.
		if (uniqueMatches.length === 1) {
			const season = uniqueMatches[0];
			confidentSeasonHits.set(season, (confidentSeasonHits.get(season) || 0) + 1);
		}
	}

	// If confident matches span multiple seasons in the same year, prefer full-year selection.
	const yearToSeasons = new Map();
	const yearToHits = new Map();
	for (const [season, hits] of confidentSeasonHits.entries()) {
		const parts = season.split(' ');
		const year = parts[1];
		if (!year) continue;
		if (!yearToSeasons.has(year)) yearToSeasons.set(year, new Set());
		yearToSeasons.get(year).add(season);
		yearToHits.set(year, (yearToHits.get(year) || 0) + hits);
	}

	let bestYear = null;
	for (const [year, seasonsSet] of yearToSeasons.entries()) {
		if (seasonsSet.size < 2) continue;
		if (!bestYear) {
			bestYear = year;
			continue;
		}
		const hits = yearToHits.get(year) || 0;
		const bestHits = yearToHits.get(bestYear) || 0;
		if (hits > bestHits || (hits === bestHits && year < bestYear)) {
			bestYear = year;
		}
	}
	if (bestYear && getAnimeListForSelection(bestYear).length > 0) {
		return bestYear;
	}

	if (seasonScore.size > 0) {
		let bestSeason = null;
		for (const [season, score] of seasonScore.entries()) {
			if (!bestSeason) {
				bestSeason = season;
				continue;
			}

			const bestScore = seasonScore.get(bestSeason) || 0;
			if (score > bestScore) {
				bestSeason = season;
				continue;
			}
			if (score < bestScore) continue;

			const hits = seasonHits.get(season) || 0;
			const bestHits = seasonHits.get(bestSeason) || 0;
			if (hits > bestHits) {
				bestSeason = season;
				continue;
			}
			if (hits < bestHits) continue;

			if (season < bestSeason) {
				bestSeason = season;
			}
		}
		return bestSeason;
	}

	if (fallbackSelection && getAnimeListForSelection(fallbackSelection).length > 0) {
		return fallbackSelection;
	}

	return getDefaultSelectionFallback();
}

function collectTierlistImageRefs(serialized_tierlist) {
	const refs = [];
	for (const row of serialized_tierlist?.rows || []) {
		for (const imgObj of row?.imgs || []) {
			if (typeof imgObj === 'string') {
				refs.push(imgObj);
			} else if (imgObj?.src) {
				refs.push(imgObj.src);
			}
		}
	}
	for (const imgObj of serialized_tierlist?.untiered || []) {
		if (typeof imgObj === 'string') {
			refs.push(imgObj);
		} else if (imgObj?.src) {
			refs.push(imgObj.src);
		}
	}
	return refs;
}

function getImageRefMigrationKey(ref) {
	const raw = String(ref || '').trim();
	const match = raw.match(/(?:^|\/)(\d+\/\d+)(?:\.(?:webp|jpe?g))?(\?.*)?$/i);
	return match ? `${match[1]}${match[2] || ''}` : raw;
}

function migrateSavedTierlistImageRefs(serialized_tierlist) {
	const migrations = new Map();
	const ambiguousRefs = new Set();

	for (const items of Object.values(window.dataTierlists || {})) {
		for (const item of items || []) {
			if (!item?.img || !Array.isArray(item.previousImageRefs)) continue;
			for (const previousRef of item.previousImageRefs) {
				const key = getImageRefMigrationKey(previousRef);
				if (!key) continue;

				if (migrations.has(key) && migrations.get(key) !== item.img) {
					migrations.delete(key);
					ambiguousRefs.add(key);
				} else if (!ambiguousRefs.has(key)) {
					migrations.set(key, item.img);
				}
			}
		}
	}

	if (migrations.size === 0) return;

	const migrateRef = (ref) => {
		const currentRef = migrations.get(getImageRefMigrationKey(ref));
		return currentRef || ref;
	};
	const migrateItem = (item) => {
		if (typeof item === 'string') return migrateRef(item);
		if (!item || typeof item !== 'object' || typeof item.src !== 'string') return item;

		const src = migrateRef(item.src);
		return src === item.src ? item : { ...item, src };
	};

	for (const row of serialized_tierlist.rows || []) {
		if (Array.isArray(row.imgs)) row.imgs = row.imgs.map(migrateItem);
	}
	if (Array.isArray(serialized_tierlist.untiered)) {
		serialized_tierlist.untiered = serialized_tierlist.untiered.map(migrateItem);
	}
}

function importTierlist(file) {
	let reader = new FileReader();
	reader.addEventListener('load', (load_evt) => {
		let raw = load_evt.target.result;
		let parsed = JSON.parse(raw);
		if (!parsed) {
			alert("Failed to parse data");
			return;
		}
		if (CUSTOM_MODE !== !!parsed.custom) {
			alert(CUSTOM_MODE ? "This is not a custom tierlist file" : "Open the custom tierlist (Shift+C) to import this file");
			return;
		}
		if (CUSTOM_MODE) customLoad(parsed);
		else load_tierlist(parsed, file.name);
	});
	reader.readAsText(file);
}

function importImage(file) {
	if (CUSTOM_MODE) {
		customAddFile(file);
		return;
	}
	let images = document.querySelector('.images');
	let reader = new FileReader();
	reader.addEventListener('load', (load_evt) => {
		let img = create_img_with_src(load_evt.target.result);
		images.appendChild(img);
	});
	reader.readAsDataURL(file);

	refreshTierListStyle();
}

function countColorUsage(color) {
    const badges = document.querySelectorAll('.color-badge');
    let count = 0;
    badges.forEach(badge => {
        const colors = JSON.parse(badge.dataset.colors || '[]');
        if (colors.includes(color)) count++;
    });
    return count;
}

function maybePromptForColorIdentity() {
    if (colorIdentityPrompted) return;

    const unusedColors = COLOR_LIST.filter(color => countColorUsage(color) === 0);
    if (unusedColors.length !== 1) return;

    const name = COLOR_NAME_MAP[unusedColors[0]];
    if (!name) return;

    const titleLabel = document.getElementById('title-label');
    if (titleLabel?.innerText.trim().includes(name)) {
        colorIdentityPrompted = true;
        return;
    }

    colorIdentityPrompted = true;
    Swal.fire({
        title: `Are you ${name} ?`,
        showCancelButton: true,
        confirmButtonText: 'Yes, how did you know?',
        cancelButtonText: 'Nope'
    }).then(result => {
        if (result.isConfirmed) {
            if (titleLabel) titleLabel.innerText = name;
        }
    });
}

function buildYoutubeSearchType(title, tierListType, suffixNumber = "", badgeText = "") {
    let searchType = "";
    if (suffixNumber) {
        searchType = suffixNumber;
    } else if ((tierListType === OPENING || tierListType === ENDING) && badgeText) {
        searchType = ` ${tierListType} ${badgeText}`;
    } else {
        searchType = ` ${tierListType}`;
    }

    if (searchType && String(title || "").endsWith(searchType)) {
        return "";
    }
    return searchType;
}

function openInfoModal(img) {
    if (!img) return;
    const rawTitle = (img.title || img.alt || "").trim();
    const badgeText = img.parentNode?.querySelector('.badge')?.textContent?.trim() || "";
	// hack to pretend all image did not fail
    const src = img.src.replace('hqdefault.jpg', 'maxresdefault.jpg');
    const dropdownType = document.getElementById("dropdowntype");
    const tierListType = (dropdownType?.value == ANIME ? TRAILER : dropdownType?.value) ?? OPENING;
    const mediaLabel = (tierListType === OPENING || tierListType === ENDING)
        ? `${tierListType} ${badgeText || '1'}`
        : tierListType;
    const title = rawTitle || mediaLabel;
    let modalTitle = title;
    if (tierListType === OPENING || tierListType === ENDING) {
        const baseTitle = title
            .replace(/\s-\s(?:Opening|Ending)\s+[^\s]+$/i, '')
            .replace(/\s(?:Opening|Ending)\s+[^\s]+$/i, '')
            .trim();
        modalTitle = baseTitle ? `${baseTitle} - ${mediaLabel}` : mediaLabel;
    }
	try {
		if (document.body && document.body.getAttribute('data-jpop') === '1') {
			modalTitle = String(modalTitle).replace(/\s*-\s*(Opening|Ending)\s*\d*$/i, '').replace(/\s*(Opening|Ending)\s*\d*$/i, '').trim();
		}
	} catch (e) {}
	let search_type = buildYoutubeSearchType(
        title,
        tierListType,
        img.dataset.suffix_number || "",
        badgeText
    );
    
	let animeUrl = "";
	let animeVideo = "";

	if (window.dataTierlists) {
		const dropdown = document.getElementById("dropdown");
		const animeList = getAnimeListForSelection(dropdown.value);
		const srcId = extractImgId(src);
		const srcBaseId = extractImgBaseId(src);
		const anime = animeList.find((entry) => {
			const entryId = extractImgId(entry.img);
			if (srcId && entryId) return entryId === srcId;

			const entryBaseId = extractImgBaseId(entry.img);
			if (srcBaseId && entryBaseId) return entryBaseId === srcBaseId;

			return removeExtension(entry.img) === removeExtension(src);
		});
		if (anime) {
			animeUrl = anime.url || "";
			if (tierListType === OPENING) {
				animeVideo = anime.opening_video || "";
			} else if (tierListType === ENDING) {
				animeVideo = anime.ending_video || "";
			} else {
				animeVideo = "";
			}
		}
	}

	const tierlistDiv = document.querySelector('.tierlist');
	const imgs = Array.from(tierlistDiv.querySelectorAll('.row .items .item img'));
	const index = imgs.indexOf(img);
	const rank = index >= 0 ? index + 1 : "N/A";

	// Build media HTML: use iframe for YouTube links, otherwise keep <video>
	let mediaHtml = '';
	if (animeVideo) {
		const m = String(animeVideo).match(/(?:v=|youtu\.be\/|embed\/)([A-Za-z0-9_-]{11})/);
		if (m) {
			const embedUrl = `https://www.youtube.com/embed/${m[1]}?rel=0&autoplay=1`;
			mediaHtml = `<div id="video-wrapper" style="display:flex;justify-content:center;display:none;"><iframe alt="${escapeHtml(title)}" src="${embedUrl}" style="width:550px;height:360px;border-radius:8px;margin-bottom:10px;max-width:100%;display:none;" frameborder="0" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>`;
		} else {
			mediaHtml = `<div id="video-wrapper" style="display:flex;justify-content:center;display:none;"><video alt="${escapeHtml(title)}" src="${animeVideo}" style="width:550px;height:360px;border-radius:8px;margin-bottom:10px;max-width:100%;display:none;" controls></video></div>`;
		}
	}

	const html = `
			<div style="text-align:center;">
				<img id="anime-detail-img" src="${src}" alt="${escapeHtml(title)}" style="width:250px;height:360px;border-radius:8px;margin-bottom:10px;">

				<div style="margin-bottom:8px;font-weight:bold;">
					Current Rank: ${rank}
				</div>


				${mediaHtml}

				<div style="display:flex;justify-content:center;gap:10px;">
				<div class="icon mal">
					<a class="si-a" href="${animeUrl}" title="Open MyAnimeList" target="_blank">
						<i class="si-mal"></i>
					</a>
				</div>
				<div class="icon animetheme">
					<a class="si-a" href="${ANIMETHEMES_SEARCH_URL + encodeURIComponent(title)}" title="Open AnimeTheme" target="_blank">
						<svg fill="white" viewBox="0 0 160 86.6" width="50" height="50">
							<polygon points="56.25 32.48 56.25 75.78 75 86.6 75 0 0 43.3 18.75 54.13 56.25 32.48"></polygon>
							<polygon points="103.75 32.48 141.25 54.13 160 43.3 85 0 85 86.6 103.75 75.78 103.75 32.48"></polygon>
						</svg>
					</a>
				</div>
				<div class="icon youtube">
					<a href="${YOUTUBE_SEARCH_URL + encodeURIComponent(title + search_type)}" title="Open YouTube" target="_blank">
						<i class="fab fa-youtube fa-no-width"></i>
					</a>
				</div>
				<div class="icon color-selector">
					<a href="javascript:void(0);" title="Choose colors">
						<i class="fas fa-palette"></i>
					</a>
				</div>
				${animeVideo ? `<div class="icon play-toggle"><a href="javascript:void(0);" title="Play Video"><i class="fas fa-play"></i></a></div>` : ''}
				${animeVideo ? `<div class="icon cinema-mode"><a href="javascript:void(0);" title="Cinema Mode"><i class="fas fa-expand"></i></a></div>` : ''}
			</div>
		</div>
	`;

    Swal.fire({
        title: escapeHtml(modalTitle),
        html: html,
		showConfirmButton: false,
		showCloseButton: true,
		width: 600,
		didOpen: () => {
			const popup = Swal.getPopup();
			setTimeout(() => {
				const closeBtn = popup.querySelector('.swal2-close');
				if (closeBtn) closeBtn.blur();
			}, 0);
			const colorBtn = popup.querySelector('.color-selector a');
			colorBtn?.addEventListener('click', () => openColorSelector(img.parentNode));
			const video = popup.querySelector('video');
			const iframe = popup.querySelector('iframe');
			if (video) video.volume = 0.5;
			const videoWrapper = popup.querySelector('#video-wrapper');
			const playBtn = popup.querySelector('.play-toggle a');
			const cinemaDiv = popup.querySelector('.cinema-mode');
			const cinemaBtn = popup.querySelector('.cinema-mode a');
			let mediaVisible = false;
			const videoPrefKey = 'tierlist_video_preference';
			try {
				const pref = localStorage.getItem(videoPrefKey);
				if (pref === 'video') mediaVisible = true;
			} catch {}
			let cinemaMode = false;
			const isIframe = !!iframe;
			// compute embed url from animeVideo if possible
			let embedUrl = '';
			if (animeVideo) {
				const m = String(animeVideo).match(/(?:v=|youtu\.be\/|embed\/)([A-Za-z0-9_-]{11})/);
				if (m) embedUrl = `https://www.youtube.com/embed/${m[1]}?rel=0&autoplay=1`;
			}
			if (playBtn && (video || iframe) && videoWrapper) {
				const imgElem = popup.querySelector('#anime-detail-img');
				function updateVideoDisplay() {
					if (mediaVisible) {
						videoWrapper.style.display = '';
						if (isIframe) {
							iframe.style.display = '';
						} else if (video) {
							video.style.display = '';
							video.style.height = '360px';
						}
						if (imgElem) imgElem.style.display = 'none';
						if (cinemaDiv) cinemaDiv.style.display = '';
						const icon = playBtn.querySelector('i');
						if (icon) {
							icon.classList.remove('fa-play');
							icon.classList.add('fa-stop');
						}
						playBtn.title = 'Pause video';
					} else {
						videoWrapper.style.display = 'none';
						if (isIframe) {
							try { iframe.src = ''; } catch(e) {}
							iframe.style.display = 'none';
						} else if (video) {
							video.style.display = 'none';
						}
						if (imgElem) imgElem.style.display = '';
						if (cinemaDiv) cinemaDiv.style.display = 'none';
						const icon = playBtn.querySelector('i');
						if (icon) {
							icon.classList.remove('fa-stop');
							icon.classList.add('fa-play');
						}
						playBtn.title = 'Play video';
					}
				}
				updateVideoDisplay();
				if (mediaVisible) {
					if (isIframe && embedUrl) {
						try { iframe.src = embedUrl; } catch(e) {}
					} else if (video) {
						setTimeout(() => { try { video.play(); } catch {} }, 0);
					}
				}
				playBtn.addEventListener('click', () => {
					mediaVisible = !mediaVisible;
					try {
						localStorage.setItem(videoPrefKey, mediaVisible ? 'video' : 'image');
					} catch {}
					if (!mediaVisible) {
						if (isIframe) {
							try { iframe.src = ''; } catch(e) {}
						} else if (video) {
							try { video.pause(); video.currentTime = 0; } catch(e) {}
						}
						if (cinemaMode) {
							cinemaMode = false;
							popup.style.width = '600px';
							if (video) {
								video.style.width = '550px';
								video.style.height = '360px';
								videoWrapper.style.width = '550px';
							}
						}
					} else {
						if (isIframe && embedUrl) {
							try { iframe.src = embedUrl; } catch(e) {}
						} else if (video) {
							try { video.play(); } catch(e) {}
						}
					}
					updateVideoDisplay();
				});
			}
				cinemaBtn?.addEventListener('click', () => {
					cinemaMode = !cinemaMode;
					const imgElem = popup.querySelector('#anime-detail-img');
					const cinemaIcon = cinemaBtn.querySelector('i');
					if (cinemaMode) {
						if (isIframe && iframe) {
							iframe.style.width = '100%';
							iframe.style.height = 'calc(80vh)';
							videoWrapper.style.width = '100%';
						} else if (video) {
							video.style.width = '100%';
							video.style.height = 'auto';
							videoWrapper.style.width = '100%';
						}
						const popupEl = document.querySelector('.swal2-popup');
						if (popupEl) popupEl.style.width = '80vw';
						if (imgElem) imgElem.style.display = 'none';
						if (cinemaIcon) {
							cinemaIcon.classList.remove('fa-expand');
							cinemaIcon.classList.add('fa-compress');
							cinemaBtn.title = 'Exit Cinema Mode';
						}
					} else {
						if (isIframe && iframe) {
							iframe.style.width = '550px';
							iframe.style.height = '360px';
							videoWrapper.style.width = '550px';
						} else if (video) {
							video.style.width = '550px';
							video.style.height = '360px';
							videoWrapper.style.width = '550px';
						}
						const popupEl = document.querySelector('.swal2-popup');
						if (popupEl) popupEl.style.width = '600px';
						if (imgElem && videoWrapper.style.display === 'none') imgElem.style.display = '';
						if (cinemaIcon) {
							cinemaIcon.classList.remove('fa-compress');
							cinemaIcon.classList.add('fa-expand');
							cinemaBtn.title = 'Cinema Mode';
						}
					}
				});
		}
    });
}

function openColorSelector(container) {
    const img = container.querySelector('img');
    let badge = container.querySelector('.color-badge');
    let selectedColors = badge ? JSON.parse(badge.dataset.colors) : [];

    const buttonsHtml = COLOR_LIST.map(c => `
        <button 
            class="color-btn ${selectedColors.includes(c) ? 'selected' : ''}" 
            data-color="${c}"
			title="${c} - ${COLOR_NAME_MAP[c] || ''}")}"
            style="background-color:${c};">
        </button>
    `).join('');

    Swal.fire({
        title: 'Choose your colors',
        html: `<div style="display:flex;flex-wrap:wrap;justify-content:center;">${buttonsHtml}</div>`,
        showCancelButton: true,
        confirmButtonText: 'OK',
        didOpen: () => {
            const btns = Swal.getPopup().querySelectorAll('.color-btn');
            btns.forEach(btn => {
                const newBtn = btn.cloneNode(true);
                btn.parentNode.replaceChild(newBtn, btn);

                newBtn.addEventListener('click', () => {
                    const color = newBtn.dataset.color;
					let max = 3 + (selectedColors.includes(color) ? 1 : 0);
                    if (countColorUsage(color) >= max) {
                        Swal.fire({
                            icon: 'warning',
                            title: 'Limit reached',
                            text: `You can only use ${color} 3 times in total`
                        });
                        return;
                    }

                    newBtn.classList.toggle('selected');
                });
            });
        },
        preConfirm: () => {
            return Array.from(
                Swal.getPopup().querySelectorAll('.color-btn.selected')
            ).map(btn => btn.dataset.color);
        }
    }).then(result => {
        if (result.isConfirmed) {
            if (result.value.length === 0) {
                if (badge) badge.remove();
                return;
            }

            if (!badge) {
                badge = document.createElement('span');
                badge.className = 'color-badge';
                badge.style.position = 'absolute';
                badge.style.top = '5px';
                badge.style.right = '5px';
                badge.style.width = '20px';
                badge.style.height = '20px';
                badge.style.borderRadius = '50%';
                badge.style.border = '2px solid white';
                container.appendChild(badge);
            }

            badge.dataset.colors = JSON.stringify(result.value);

            if (result.value.length === 1) {
                badge.style.background = result.value[0];
            } else {
                let step = 100 / result.value.length;
                let gradient = result.value.map((c, i) =>
                    `${c} ${i * step}% ${(i + 1) * step}%`
                ).join(', ');
                badge.style.background = `conic-gradient(${gradient})`;
            }
        }

		refreshTierListStyle();
        maybePromptForColorIdentity();
    });
}

function addColorBadge(container, color) {
    let badge = container.querySelector('.color-badge');
    if (!badge) {
        badge = document.createElement('span');
        badge.className = 'color-badge';
        badge.style.position = 'absolute';
        badge.style.top = '5px';
        badge.style.right = '5px';
        badge.style.width = '20px';
        badge.style.height = '20px';
        badge.style.borderRadius = '50%';
        badge.style.border = '2px solid white';
        badge.dataset.colors = JSON.stringify([]);
        container.appendChild(badge);
    }

    let colors = JSON.parse(badge.dataset.colors);

    if (!colors.includes(color)) {
        if (countColorUsage(color) >= 3) {
            alert(`You can only use ${color} 3 times in total`);
            return;
        }
        colors.push(color);
    }

    badge.dataset.colors = JSON.stringify(colors);

    if (colors.length === 1) {
        badge.style.background = colors[0];
    } else {
        let step = 100 / colors.length;
        let gradient = colors.map((c, i) => `${c} ${i * step}% ${(i + 1) * step}%`).join(', ');
        badge.style.background = `conic-gradient(${gradient})`;
    }
}

function exportImages(format, opts) {
	save_tierlist();
	if (format == "PNG") {
		const scale = opts && opts.scale ? opts.scale : undefined;
		save_tierlist_png(scale);
	}
	if (format == "JSON") {
		exportTierlistDetails();
	}
	const menu = document.getElementById("export-menu");
	if (menu) menu.style.display = "none";
}

function changeImageColorBasedOnSearch() {

	let search_input = document.getElementById('search-input');
	let selectedText = search_input.value.toLowerCase() || "";
	let images = document.querySelectorAll('.image-container img');

	images.forEach(img => {
		let title = img.title.toLowerCase();
		let container = img.parentNode;
		let badge = container.querySelector('.color-badge');
		let colors = badge ? JSON.parse(badge.dataset.colors || '[]') : [];

		let matches = title.includes(selectedText);
		if (!matches) {
			colors.forEach(c => {
				if (c.toLowerCase().includes(selectedText) || (COLOR_NAME_MAP[c] && COLOR_NAME_MAP[c].toLowerCase().includes(selectedText))) {
					matches = true;
				}
			});
		}

		if (selectedText.trim() == "") {
			img.classList.remove("highlight", "grayed");
		} else if (matches) {
			img.classList.remove("grayed");
			img.classList.add("highlight");
		} else {
			img.classList.remove("highlight");
			img.classList.add("grayed");
		}
	});
}

function reset_row(row) {
	row.querySelectorAll('span.item').forEach((item) => {
		untiered_images.insertBefore(item, untiered_images.firstChild);
	});
}

// Removes all rows from the tierlist, alongside their content.
// Also empties the untiered images.
function hard_reset_list() {
	tierlist_div.innerHTML = '';
	untiered_images.innerHTML = '';
}

// Places back all the tierlist content into the untiered pool.
function soft_reset_list(resetRows = false) {
	let search_input = document.getElementById('search-input');
	search_input.value = "";
	tierlist_div.querySelectorAll('.row').forEach(reset_row);
	if (resetRows) {
		tierlist_div.innerHTML = '';
		for (let i = 0; i < DEFAULT_TIERS.length; ++i) {
			add_row(i, DEFAULT_TIERS[i]);
		}
		recompute_header_colors();
	}
}

function saveToLocalStorage(key, value) {
    const json = JSON.stringify(value);
    const encoded = btoa(encodeURIComponent(json));
    localStorage.setItem(key, encoded);
}

function loadFromLocalStorage(key) {
    try {
        const encoded = localStorage.getItem(key);
        if (!encoded) return {};
        const json = decodeURIComponent(atob(encoded));
        return JSON.parse(json) ?? {};
    } catch {}
    return {};
}

function randomize_tierlist() {
	if (CUSTOM_MODE) {
		customRandomize();
		return;
	}
	soft_reset_list(true);
	var dropdown = document.getElementById("dropdown");
	var dropdownType = document.getElementById("dropdowntype");
	load_from_anime(
		getAnimeListForSelection(dropdown.value),
		`${dropdown.value} ${dropdownType.value}`,
		false,
		true
	);
}

// Called when page is loaded
window.addEventListener('load', () => {
	cookieData = loadFromLocalStorage(TIERLIST_COOKIE);

	untiered_images =  document.querySelector('.images');
	tierlist_div =  document.querySelector('.tierlist');

	for (let i = 0; i < DEFAULT_TIERS.length; ++i) {
		add_row(i, DEFAULT_TIERS[i]);
	}
	recompute_header_colors();

	headers_orig_min_width = all_headers[0][0].clientWidth;

	make_accept_drop(document.querySelector('.images'), false);

	bind_title_events();

	let search_input = document.getElementById('search-input');

	document.addEventListener('keydown', function(event) {
		const active = document.activeElement;
		if (
			active.tagName === "INPUT" ||
			active.tagName === "TEXTAREA" ||
			active.isContentEditable
		) {
			return;
		}

		if (event.shiftKey && event.key.toUpperCase() === 'R') {
			event.preventDefault();
			if (confirm('Randomize Tierlist? (this will shuffle all images in the tierlist)')) {
				randomize_tierlist();
			}
		}

		if (event.shiftKey && event.key.toUpperCase() === 'C') {
			event.preventDefault();
			window.location.href = window.location.pathname + (CUSTOM_MODE ? '' : '?custom=true');
		}

		if (event.shiftKey && event.key.toUpperCase() === 'M') {
			event.preventDefault();
			window.location.href = "./merger.html";
		}

	if (event.shiftKey && event.key.toUpperCase() === 'Q') {
		event.preventDefault();
		try { startGuessSongGame(); } catch(e) { console.error(e); }
	}

	if (event.shiftKey && event.shiftKey && event.key.toUpperCase() === 'S') {
			event.preventDefault();
			if (document.body?.getAttribute('data-jpop') !== '1') {
				exportTierlistDetails();
			}
		}

		else if (event.altKey && event.key.toUpperCase() === 'S') {
			event.preventDefault();
			save_tierlist_png();
		}
	});

	/*
	// Allow to search image with CTRL + F (Firefox only)
	if (navigator.userAgent.indexOf("Firefox") > 0) {
		document.addEventListener("selectionchange", () => {
			changeImageColorBasedOnSearch(window.getSelection().toString().toLowerCase());
		});
		search_input.style.display = 'none';
	}

	// Other navigators than firefox, manual search bar
	else {
	*/
	window.addEventListener("keydown",function (e) {
		if (e.keyCode === 114 || (e.ctrlKey && e.keyCode === 70)) { 
			e.preventDefault();
			search_input.focus();
		}
	})
	search_input.addEventListener("input", (event) => {
		changeImageColorBasedOnSearch();
	});

	document.onpaste = (evt) => {
		let clip_data = evt.clipboardData || evt.originalEvent.clipboardData;
		let items = clip_data.items;
		let images = document.querySelector('.images');
		if (CUSTOM_MODE && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
			const text = clip_data.getData('text/plain');
			if (text) customAddFromInput(text);
		}
		for (let item of items) {
			if (item.kind === 'file') {
				let blob = item.getAsFile();
				if (CUSTOM_MODE) {
					customAddFile(blob);
					continue;
				}
				let reader = new FileReader();
				reader.onload = (load_evt) => {
					let img = create_img_with_src(load_evt.target.result);
					images.appendChild(img);
				};
				reader.readAsDataURL(blob);
			}
		}

		refreshTierListStyle();
	};

	document.getElementById('reset-list-input').addEventListener('click', () => {
		if (confirm('Reset Tierlist? (this will place all images back in the pool)')) {
			soft_reset_list(true);
			if (CUSTOM_MODE) {
				refreshTierListStyle();
				return;
			}
			var dropdown = document.getElementById("dropdown");
			var dropdownType = document.getElementById("dropdowntype");
			load_from_anime(getAnimeListForSelection(dropdown.value), `${dropdown.value} ${dropdownType.value}`, false);
			refreshTierListStyle();
		}
	});

	// Populate export menu dynamically. If opened with Shift, show PNG Low/Med/High.
	function populateExportMenu(withOptions) {
		const menu = document.getElementById('export-menu');
		if (!menu) return;
		menu.innerHTML = '';
		if (withOptions) {
			const btnLow = document.createElement('button'); btnLow.textContent = 'PNG (Low)';
			btnLow.addEventListener('click', () => { menu.style.display = 'none'; exportImages('PNG', { scale: 1 }); });
			const btnMed = document.createElement('button'); btnMed.textContent = 'PNG (Medium)';
			btnMed.addEventListener('click', () => { menu.style.display = 'none'; exportImages('PNG', { scale: 1.5 }); });
			const btnHigh = document.createElement('button'); btnHigh.textContent = 'PNG (High)';
			btnHigh.addEventListener('click', () => { menu.style.display = 'none'; exportImages('PNG', { scale: 3 }); });
			const sep = document.createElement('div'); sep.style.height = '6px';
			const btnJson = document.createElement('button'); btnJson.textContent = 'JSON';
			btnJson.addEventListener('click', () => { menu.style.display = 'none'; exportImages('JSON'); });
			menu.appendChild(btnLow);
			menu.appendChild(btnMed);
			menu.appendChild(btnHigh);
			menu.appendChild(sep);
			if (document.body?.getAttribute('data-jpop') !== '1') {
				menu.appendChild(btnJson);
			}
		} else {
			const btnPng = document.createElement('button'); btnPng.id = 'export-png-btn'; btnPng.textContent = 'PNG';
			btnPng.addEventListener('click', () => { menu.style.display = 'none'; exportImages('PNG'); });
			const btnJson = document.createElement('button'); btnJson.id = 'export-json-btn'; btnJson.textContent = 'JSON';
			btnJson.addEventListener('click', () => { menu.style.display = 'none'; exportImages('JSON'); });
			menu.appendChild(btnPng);
			if (document.body?.getAttribute('data-jpop') !== '1') {
				menu.appendChild(btnJson);
			}
		}
	}

	document.getElementById("export-btn").addEventListener("click", function(event) {
		event.stopPropagation();
		const isJpop = document.body?.getAttribute('data-jpop') === '1';
		const useOptions = !!event.shiftKey;
		if (isJpop && !useOptions) {
			exportImages('PNG');
			return;
		}
		const menu = document.getElementById("export-menu");
		populateExportMenu(useOptions);
		menu.style.display = (menu.style.display === "block") ? "none" : "block";
	});
	
	document.addEventListener("click", function(event) {
		const menu = document.getElementById("export-menu");
		if (menu.style.display === "block" && !event.target.closest(".button.export")) {
			menu.style.display = "none";
		}
	});

// Add a small scale selector near the export menu to let users choose export resolution
(function addExportScaleSelector() {
	const exportBtn = document.getElementById('export-btn');
	if (!exportBtn) return;
	const container = exportBtn.parentNode;
	if (!container) return;
	const wrapper = document.createElement('div');
	wrapper.id = 'exportScaleWrapper';
	// hidden by default; shown only on Shift+Click PNG
	wrapper.style.display = 'none';
	wrapper.style.marginLeft = '8px';
	wrapper.style.verticalAlign = 'middle';

	const label = document.createElement('label');
	label.htmlFor = 'exportScaleSelect';
	label.style.marginRight = '6px';
	label.style.fontSize = '12px';
	label.textContent = 'Scale:';

	const select = document.createElement('select');
	select.id = 'exportScaleSelect';
	select.style.fontSize = '12px';
	select.style.padding = '2px 4px';
	const opts = [3, 2, 1.5, 1];
	for (const o of opts) {
		const op = document.createElement('option');
		op.value = String(o);
		op.text = String(o);
		if (o === 3) op.selected = true;
		select.appendChild(op);
	}

	wrapper.appendChild(label);
	wrapper.appendChild(select);
	container.appendChild(wrapper);
})();

	document.getElementById('load-file-input').addEventListener('change', function(event) {
		const files = event.target.files;
		
		for (let file of files) {
			if (file.type.startsWith('image/')) {
				importImage(file);
			} else if (file.type === 'application/json') {
				if (document.body?.getAttribute('data-jpop') === '1') {
					alert("Format non supporté !");
				} else {
					importTierlist(file);
				}
			} else {
				alert("Format non supporté !");
			}
		}
	});

	bind_trash_events();

	initialize_dropdown_tierlists();

	initialize_dropdown_type();

	var dropdown = document.getElementById("dropdown");
	var dropdownType = document.getElementById("dropdowntype");

	const urlParams = new URLSearchParams(window.location.search);
    const merged = urlParams.get('merged');

	if (CUSTOM_MODE) {
		initCustomMode();
	} else if (merged === 'true') {
		const dataStr = localStorage.getItem("mergedData");
		let mergedData = null;

		if (dataStr) {
			try {
				mergedData = JSON.parse(dataStr);
			} catch (e) {
				mergedData = null;
			}
		}

		if (mergedData && Object.keys(mergedData).length > 0) {
			load_tierlist(mergedData);
		} else {
			alert("No valid merged data to load");
		}

	} else {
		dropdownType.dispatchEvent(new Event('change', { bubbles: true }));
	}
});

function refreshTierListStyle() {
	recompute_header_colors();
	resize_headers();
	changeImageColorBasedOnSearch();

	const urlParams = new URLSearchParams(window.location.search);
	const merged = urlParams.get('merged');
	if (merged !== 'true') {
		save_tierlist();
	}
}

function isDefaultTierlist(data) {
	var dropdown = document.getElementById("dropdown");
	var dropdownType = document.getElementById("dropdowntype");

	var expectedTitle = (document.body?.getAttribute('data-jpop') === '1')
		? `Tierlist ${dropdown.value}`
		: `Tierlist ${dropdown.value} ${dropdownType.value}`;
	if (data.title !== expectedTitle) {
		return false;
	}

	if (data.rows.length !== DEFAULT_TIERS.length) {
		return false;
	}

	for (let i = 0; i < DEFAULT_TIERS.length; i++) {
		const row = data.rows[i];
		if (row.name !== DEFAULT_TIERS[i]) {
			return false;
		}
		if (!Array.isArray(row.imgs) || row.imgs.length !== 0) {
			return false;
		}
	}

	return true;
}

function initialize_dropdown_type() {
	var dropdownType = document.getElementById("dropdowntype");
	var dropdown = document.getElementById("dropdown");

	dropdown.selectedIndex = 0;
	dropdownType.selectedIndex = 0;
	document.getElementById('seasonPicker').value = dropdown.value;

	for (var season in TYPES) {
		var option = document.createElement("option");
		option.text = season;
		option.value = season;
		dropdownType.add(option);
	}

	dropdownType.addEventListener("change", function() {
		soft_reset_list(true);
		load_from_anime(getAnimeListForSelection(dropdown.value), `${dropdown.value} ${dropdownType.value}`);
	});
}

function initialize_dropdown_tierlists() {
	var dropdownType = document.getElementById("dropdowntype");
	var dropdown = document.getElementById("dropdown");
	var dropdownPicker = document.getElementById("seasonPicker");

	for (var season in window.dataTierlists) {
		var option = document.createElement("option");
		option.text = season;
		option.value = season;
		dropdown.add(option);
	}

	const uniqueYears = [...new Set(Object.keys(window.dataTierlists).map((key) => {
		const parts = key.split(' ');
		return parseInt(parts[1], 10);
	}).filter((year) => !isNaN(year)))].sort((a, b) => b - a);

	for (const year of uniqueYears) {
		var yearOption = document.createElement("option");
		yearOption.text = `${FULL_YEAR_LABEL} ${year}`;
		yearOption.value = String(year);
		dropdown.add(yearOption);
	}

	dropdown.addEventListener("change", function() {
		dropdownPicker.value = dropdown.value;
		previousValue = dropdown.value;
		soft_reset_list(true);
		load_from_anime(getAnimeListForSelection(dropdown.value), `${dropdown.value} ${dropdownType.value}`);
	});

	dropdownPicker.addEventListener("change", function() {
		const desiredValue = dropdownPicker.value;
		if (Array.from(dropdown.options).some(opt => opt.value === desiredValue)) {
			dropdown.value = desiredValue;
		} else {
			dropdownPicker.value = dropdown.value;
		}
		dropdown.dispatchEvent(new Event('change', { bubbles: true }));
	});
}

function openVideoModal(searchUrl) {
    const modal = document.createElement("div");
    modal.style.position = "fixed";
    modal.style.top = "0";
    modal.style.left = "0";
    modal.style.width = "100%";
    modal.style.height = "100%";
    modal.style.background = "rgba(0,0,0,0.8)";
    modal.style.display = "flex";
    modal.style.justifyContent = "center";
    modal.style.alignItems = "center";
    modal.style.zIndex = "9999";

    const iframe = document.createElement("iframe");
    iframe.src = searchUrl.replace("results?search_query=", "embed/");
    iframe.style.width = "80%";
    iframe.style.height = "80%";
    iframe.allow = "autoplay; encrypted-media";
    iframe.allowFullscreen = true;

    modal.appendChild(iframe);
    document.body.appendChild(modal);

    modal.addEventListener("click", () => modal.remove());
}

function startGuessSongGame() {
	const dropdown = document.getElementById("dropdown");
	const selection = dropdown?.value || getDefaultSelectionFallback();

	// Prefer to build the pool from currently visible images in the UI (untiered + rows)
	const visibleImgEls = Array.from(document.querySelectorAll('.image-container img'));
	let candidates = [];
	if (visibleImgEls.length > 0) {
		for (const imgEl of visibleImgEls) {
			const found = findAnimeObj(imgEl.src) || null;
			const suffix = imgEl.dataset?.suffix_number || '';
			if (found && (found.opening_video || found.url || found.img || found.title)) {
				const copy = Object.assign({}, found);
				if (suffix) copy.suffix_number = suffix;
				candidates.push(copy);
			} else {
				// fallback object for custom images
				candidates.push({ img: imgEl.src, title: imgEl.title || '', suffix_number: suffix });
			}
		}
	} else {
		// fallback to list from selection (filtered by mode)
		let list = filter_anime_with_modes(getAnimeListForSelection(selection));
		candidates = list.filter(it => (it && (it.opening_video || it.url || it.img)));
	}
	if (!candidates || candidates.length === 0) {
		Swal.fire({ icon: 'info', title: 'No tracks', text: 'No playable tracks found for the current selection.' });
		return;
	}

	// Build a deduplicated pool of tracks (unique by url/img/title/op/ed/suffix) and shuffle
	const keyOf = (it) => {
		if (!it) return '';
		const url = it.url || '';
		const img = it.img || '';
		const title = it.title || it.name || '';
		const op = (it.op !== undefined && it.op !== null) ? String(it.op) : '';
		const ed = (it.ed !== undefined && it.ed !== null) ? String(it.ed) : '';
		const suffix = (it.suffix_number !== undefined && it.suffix_number !== null) ? String(it.suffix_number) : '';
		return `${url}|${img}|${title}|op:${op}|ed:${ed}|suf:${suffix}`;
	};
	const seen = new Set();
	const uniqueCandidates = [];
	for (const it of candidates) {
		const k = keyOf(it);
		if (!seen.has(k)) { seen.add(k); uniqueCandidates.push(it); }
	}
	const pool = uniqueCandidates.slice().sort(() => Math.random() - 0.5);
	let total = pool.length;
	let score = 0;
	let round = 0;

	function getEmbedFor(item) {
		let embedUrl = '';
		if (item.opening_video) embedUrl = item.opening_video;
		else if (item.url) {
			const m = String(item.url).match(/(?:v=|youtu\.be\/)([A-Za-z0-9_-]{11})/);
			if (m) embedUrl = `https://www.youtube.com/embed/${m[1]}?rel=0&autoplay=1`;
		} else if (item.img) {
			const m = String(item.img).match(/vi\/(.+?)\//);
			if (m) embedUrl = `https://www.youtube.com/embed/${m[1]}?rel=0&autoplay=1`;
		}
		if (embedUrl) {
			const extra = 'modestbranding=1&controls=0&iv_load_policy=3&playsinline=1&rel=0&autoplay=1';
			embedUrl = embedUrl + (embedUrl.includes('?') ? '&' : '?') + extra;
		}
		return embedUrl;
	}

	function playRound() {
		if (pool.length === 0) {
			// game over
			Swal.fire({ title: 'Game over', html: `Score: <b>${score}</b> / <b>${total}</b>`, icon: 'info' });
			return;
		}

		round++;
		// chosen for this round (remove from pool so it's not chosen again)
		const chosen = pool.pop();

		// Build unique options: include chosen + up to 3 other distinct items
		const opts = [chosen];
		const usedKeys = new Set([keyOf(chosen)]);
		const maxOptions = Math.min(4, uniqueCandidates.length);
		const shuffledCandidates = uniqueCandidates.slice().sort(() => Math.random() - 0.5);
		for (const c of shuffledCandidates) {
			if (opts.length >= maxOptions) break;
			const k = keyOf(c);
			if (usedKeys.has(k)) continue;
			usedKeys.add(k);
			opts.push(c);
		}
		const options = opts.sort(() => Math.random() - 0.5);

		const embedUrl = getEmbedFor(chosen);
		const buttonsHtml = options.map((opt, idx) => `<button class="guess-btn" data-idx="${idx}" style="margin:6px;padding:8px 12px;border-radius:6px;">${escapeHtml(opt.title || opt.name || 'Unknown')}</button>`).join('');

		const html = `
			<div style="display:flex;flex-direction:column;align-items:center;gap:12px;">
				<div id="guess-video" style="width:100%;display:flex;justify-content:center;align-items:center;">
					${embedUrl? `<div style="display:flex;align-items:center;gap:12px;">
						<div class="playing-indicator" style="width:160px;height:44px;display:flex;align-items:center;justify-content:center;border-radius:8px;background:#111;color:#fff;font-weight:600;">Playing… (${round}/${total})</div>
						<iframe src="${embedUrl}" style="width:1px;height:1px;opacity:0;border:0;position:relative;pointer-events:none;" frameborder="0" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>
					</div>` : `<div class="playing-indicator" style="width:160px;height:44px;display:flex;align-items:center;justify-content:center;border-radius:8px;background:#111;color:#fff;font-weight:600;">Playing… (${round}/${total})</div>`}
				</div>
				<div style="display:flex;flex-wrap:wrap;justify-content:center">${buttonsHtml}</div>
			</div>
		`;

		Swal.fire({
			title: `Guess the song!`,
			html: html,
			showConfirmButton: false,
			showCloseButton: true,
			width: 760,
			didOpen: () => {
				const popup = Swal.getPopup();
				popup.querySelectorAll('.guess-btn').forEach(btn => {
					btn.addEventListener('click', (ev) => {
						const idx = Number(btn.dataset.idx);
						const selected = options[idx];
						const correct = selected && chosen && (selected === chosen || (selected.title && chosen.title && selected.title === chosen.title));

						// stop playback
						try { const iframe = popup.querySelector('iframe'); if (iframe) iframe.src = ''; } catch(e) {}

						const chosenTitle = escapeHtml(chosen?.title || chosen?.name || 'Unknown');
						const selectedTitle = escapeHtml(selected?.title || selected?.name || 'Unknown');

						if (correct) score++;

						// show feedback, then next round
						Swal.fire({
							icon: correct ? 'success' : 'error',
							title: correct ? 'Correct!' : 'Wrong',
							html: `You chose <b>${selectedTitle}</b>.<br>It was <b>${chosenTitle}</b>.<br><br>Score: <b>${score}</b> / <b>${total}</b>`
						}).then(() => {
							// continue to next round
							setTimeout(() => playRound(), 200);
						});
					});
				});
			}
		});
	}

	// Start the first round
	playRound();
}

function multipleEntries(title, list = null) {
	if (!list) {
		var dropdown = document.getElementById("dropdown");
		list = getAnimeListForSelection(dropdown.value);
	}
	var matches = list.filter(m => m.title == title);
	return matches.length > 1;
}

function create_img_with_src(src, title = "", url = "", op = "", ed = "") {
    var dropdownType = document.getElementById("dropdowntype");
    var dropdown = document.getElementById("dropdown");

	const tierListType = (dropdownType?.value == ANIME ? TRAILER : dropdownType?.value) ?? OPENING;

    const srcStr = String(src || '');
    let parts = null;
    if (!srcStr.toLowerCase().startsWith('data:')) {
        parts = srcStr.match(/(.*?)(\?.*)?(\.(webp|jpe?g))$/i);
    }
    if (parts) {
        let base = parts[1];
        let query = parts[2] || "";
        let ext = parts[3];
        src = `${base}${ext}${query}`;
    }

	const selectedAnimeList = getAnimeListForSelection(dropdown.value);
    if ((title.trim() == "" || url.trim() == "") && selectedAnimeList.length > 0) {
        const srcId = extractImgId(src);
        const srcBaseId = extractImgBaseId(src);
		const srcVideoId = customYoutubeId(src);
        const anime = selectedAnimeList.find((entry) => {
			const entryVideoId = customYoutubeId(entry.img) || customYoutubeId(entry.url);
			if (srcVideoId && entryVideoId) return entryVideoId === srcVideoId;

            const entryId = extractImgId(entry.img);
            if (srcId && entryId) return entryId === srcId;

            const entryBaseId = extractImgBaseId(entry.img);
            if (srcBaseId && entryBaseId) return entryBaseId === srcBaseId;

            return removeExtension(entry.img) === removeExtension(src);
        });
        if (anime) {
            title = anime.title || "";
            url = anime.url || "";
            op = anime.op;
            ed = anime.ed;
        }
    }

	let badgeText = "";
	let suffix_number = "";

	const mode = tierListType;
	const num = mode === OPENING ? op : mode === ENDING ? ed : null;

	if (num) {
		const isMulti = multipleEntries(title);
		const numericNum = Number(num);
		const isNumericNum = !Number.isNaN(numericNum);
		if (!isNumericNum || isMulti || numericNum !== 1) badgeText = num;
		if (isNumericNum && numericNum !== 1) suffix_number = ` ${mode} ${num}`;
	}

    let img = document.createElement('img');
    img.src = src;
    img.style.userSelect = 'none';
    img.classList.add('draggable');
    img.title = title + suffix_number;
    img.alt = title + suffix_number;
	img.dataset.suffix_number = suffix_number;
    img.draggable = true;
    img.ondragstart = "event.dataTransfer.setData('text/plain', null)";
    img.addEventListener('mousedown', (evt) => {
        dragged_image = evt.target;
        dragged_image.classList.add("dragged");
    });

	img.addEventListener('load', function onLoad() {
		if (this.naturalWidth === 120 && this.naturalHeight === 90) {
			const fallback = this.src.replace('maxresdefault.jpg', 'hqdefault.jpg');
			this.src = fallback;
		}
	}, { once: true });

	img.addEventListener('error', function onError() {
		const fallback = this.src.replace('maxresdefault.jpg', 'hqdefault.jpg');
		if (this.src !== fallback) this.src = fallback;
	}, { once: true });

    if (url.trim() != "") {
        img.addEventListener("click", function(event) {
			event.preventDefault();
            const tierListType = (dropdownType?.value == ANIME ? TRAILER : dropdownType?.value) ?? OPENING;
			if (event.ctrlKey && title) {
				if (event.altKey || event.metaKey) {
					let animeUrl = ANIMETHEMES_SEARCH_URL + encodeURIComponent(title);
					window.open(animeUrl, "_blank");
				} else {
					// If a direct URL exists and points to YouTube, open it directly; otherwise do a YouTube search
					const badgeTextForSearch = this.parentNode?.querySelector('.badge')?.textContent?.trim() || "";
					let search_type = buildYoutubeSearchType(title, tierListType, suffix_number, badgeTextForSearch);
					const isYouTubeUrl = url && /(?:youtube\.com\/watch\?|youtu\.be\/|youtube\.com\/)/i.test(String(url));
					if (isYouTubeUrl) {
						window.open(url, "_blank");
					} else {
						let youtubeUrl = YOUTUBE_SEARCH_URL + encodeURIComponent(title + search_type);
						window.open(youtubeUrl, "_blank");
					}
				}
			} else if (event.altKey || event.metaKey) {
				// Alt+Click: open direct URL when present
				window.open(url, "_blank");
            } else if (event.shiftKey){
                openColorSelector(this.parentNode);
            } else {
				openInfoModal(this);
			}
        });
    }

    let titleSpan = document.createElement('label');
    titleSpan.classList.add('title-img');
    titleSpan.textContent = title;

    let container = document.createElement('div');
    container.classList.add('image-container');
    container.appendChild(img);
    container.appendChild(titleSpan);

    if (badgeText) {
        let badge = document.createElement('span');
        badge.classList.add('badge');
        badge.textContent = badgeText;
        container.appendChild(badge);
    }

    let item = document.createElement('span');
    item.classList.add('item');
    item.appendChild(container);

    return item;
}

function save_tierlist_png(scaleOverride) {
	
    const tierlist = document.getElementById('tierlist');
	let title = document.getElementById('title-label');
	let elementsArray = tierlist.getElementsByClassName('row-buttons');
	const elementsToExclude = Array.from(elementsArray);
    elementsToExclude.forEach(element => {
        element.style.display = 'none';
    });
    
	// Determine scale: explicit override > selector > default
	let scale = 3;
	if (typeof scaleOverride === 'number' && !Number.isNaN(scaleOverride)) {
		scale = scaleOverride;
	} else {
		const scaleEl = document.getElementById('exportScaleSelect');
		if (scaleEl) scale = (parseFloat(scaleEl.value) || scale);
	}
    domtoimage.toBlob(tierlist, {
        width: tierlist.clientWidth * scale,
        height: tierlist.clientHeight * scale,
        style: {
            transform: 'scale(' + scale + ')',
            transformOrigin: 'top left'
        },
        quality: 1.0
    }).then(function(blob) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.download = title?.innerText ?? 'tierlist';
        link.href = url;
        link.click();
        URL.revokeObjectURL(url);
    }).catch(function() {
        alert('Failed to export PNG. Please try again or check the console for errors.');
    }).finally(function() {
        elementsToExclude.forEach(element => {
            element.style.display = 'flex';
        });
    });
}

function findAnimeObj(imgId) {
	const dropdown = document.getElementById("dropdown");
	const selection = dropdown?.value;
	const searchLists = [];

	if (selection) {
		searchLists.push(getAnimeListForSelection(selection));
	}

	searchLists.push(...Object.values(window.dataTierlists));

	for (const animeList of searchLists) {
		if (!Array.isArray(animeList)) continue;
		const found = animeList.find(a => a.img && sameImageRef(a.img, imgId));
		if (found) return found;
	}

	return null;
}

function exportTierlistDetails() {
	if (CUSTOM_MODE) {
		customExportJson();
		return;
	}
    var dropdown = document.getElementById("dropdown");
    var dropdownType = document.getElementById("dropdowntype");
    var animes = loadFromLocalStorage(TIERLIST_COOKIE)[dropdown.value][dropdownType.value];
    let details = [];
    let rank = 1;

    for (const row of animes.rows) {
        for (const anime of row.imgs) {
			let imgId = anime.src;
            const animeObj = findAnimeObj(imgId);
            let url = animeObj && animeObj.url ? animeObj.url : "";
            let id = "";
            let title = animeObj && animeObj.title ? animeObj.title : "";
            let op = animeObj && animeObj.op !== undefined ? animeObj.op : 1;
            let ed = animeObj && animeObj.ed !== undefined ? animeObj.ed : 1;
            if (url) {
                const match = url.match(/anime\/(\d+)/);
                if (match) id = match[1];
            }

			let img = Array.from(document.querySelectorAll('.item img')).find(el => sameImageRef(el.src, imgId));
			let badge = img ? img.parentNode.querySelector('.color-badge') : null;
			let colors = badge ? JSON.parse(badge.dataset.colors) : [];

			let detail = {
				imgId: imgId,
				id: id,
				url: url,
				row: row.name,
				rank: rank++,
				title: title,
				colors: colors
			};
			if (op !== 1) detail.op = op;
			if (ed !== 1) detail.ed = ed;
			details.push(detail);
        }
    }

    var blob = new Blob([JSON.stringify(details, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
	let title = document.getElementById('title-label');
	a.download = (title?.innerText ?? (dropdown.value + "_" + dropdownType.value)) + ".json";
    a.click();
}

function save_tierlist() {
	if (CUSTOM_MODE) {
		customSave();
		return;
	}
    let regex = /\/(\d+\/\d+)\.(webp|jpe?g)(\?.*)?$/;
    let serialized_tierlist = {
        title: document.querySelector('.title-label').innerText,
        rows: [],
    };
    tierlist_div.querySelectorAll('.row').forEach((row, i) => {
        let rowName = row.querySelector('.header label').innerText.substr(0, MAX_NAME_LEN);
        serialized_tierlist.rows.push({
            name: rowName,
            imgs: []
        });
		row.querySelectorAll('img').forEach((img) => {
			let match = String(img.src || '').match(regex);
			let imgId = '';
			if (match) {
				imgId = match[1] + (match[3] || "");
			} else if (!String(img.src || '').toLowerCase().startsWith('data:')) {
				imgId = img.src;
			}

			if (!imgId) {
				return;
			}

			let badge = img.parentNode.querySelector('.color-badge');
			let colors = badge ? JSON.parse(badge.dataset.colors) : [];

			serialized_tierlist.rows[i].imgs.push({
				src: imgId,
				colors: colors
			});
		});
    });
    let untiered_imgs = document.querySelectorAll('.images img');
    if (untiered_imgs.length > 0) {
        serialized_tierlist.untiered = [];
		untiered_imgs.forEach((img) => {
			let match = String(img.src || '').match(regex);
			if (match) {
				serialized_tierlist.untiered.push(match[1] + (match[3] || ""));
			} else if (!String(img.src || '').toLowerCase().startsWith('data:')) {
				serialized_tierlist.untiered.push(img.src);
			}
		});
    }
    const { filename, type } = getCurrentTierlistStorageKey();
    if (!filename || !type) return;
    if (!cookieData[filename])
        cookieData[filename] = {};
    cookieData[filename][type] = serialized_tierlist;
    if (isDefaultTierlist(serialized_tierlist)) {
        delete cookieData[filename][type];
        if (Object.keys(cookieData[filename]).length === 0) {
            delete cookieData[filename];
        }
    }
    saveToLocalStorage(TIERLIST_COOKIE, cookieData);
}

function load_tierlist(serialized_tierlist, fileName = null, syncSelection = true) {

	if (serialized_tierlist.rows === undefined) {
		const legacyImgIds = Array.isArray(serialized_tierlist)
			? serialized_tierlist.map(item => item?.imgId).filter(Boolean)
			: [];
		const detectedSelection = detectSelectionFromImageRefs(legacyImgIds, getDefaultSelectionFallback());
		let animeList = filter_anime_with_modes(getAnimeListForSelection(detectedSelection));
		let addedAnimes = new Set();

		serialized_tierlist.title = fileName ? fileName.replace('.json', '') : (detectedSelection || "Imported Tierlist");

		let rowNames = [...new Set(serialized_tierlist.map(anime => anime.row))];
		serialized_tierlist.rows = rowNames.map(name => ({
			name: name,
			imgs: []
		}));
		for (let anime of serialized_tierlist) {
			let row = serialized_tierlist.rows.find(r => r.name === anime.row);
			if (row) {
				let imgObj = {
					src: anime.imgId,
					colors: anime.colors || []
				};
				row.imgs.push(imgObj);
				addedAnimes.add(anime.imgId);
			}
		}
		serialized_tierlist.untiered = [];
		for (let anime of animeList) {
			let imgId = extractImgId(anime.img);
			if (!addedAnimes.has(imgId)) {
				serialized_tierlist.untiered.push(anime.img);
			}
		}
	}

	migrateSavedTierlistImageRefs(serialized_tierlist);
    hard_reset_list();

	const allImageRefs = collectTierlistImageRefs(serialized_tierlist);
	const detected = detectSelectionFromImageRefs(allImageRefs, getDefaultSelectionFallback());
	
    if (detected && syncSelection) {
		var dropdownPicker = document.getElementById("seasonPicker");
		dropdownPicker.value = detected;
		var dropdown = document.getElementById("dropdown");
		dropdown.value = detected;
		if (document.body?.getAttribute('data-jpop') === '1') {
			const vis = document.getElementById('jpopListSelect');
			if (vis) {
				vis.value = detected;
				if (Array.from(document.getElementById('dropdown').options).some(o => o.value === detected)) {
					document.getElementById('dropdown').value = detected;
				}
			}
		}
		previousValue = detected;
    }

    document.querySelector('.title-label').innerText = serialized_tierlist.title;

    for (let idx in serialized_tierlist.rows) {
        let ser_row = serialized_tierlist.rows[idx];
        let elem = add_row(idx, ser_row.name);

        for (let img_obj of ser_row.imgs ?? []) {
            let img_src, colors = [];
            if (typeof img_obj === 'string') {
                img_src = img_obj;
            } else {
                img_src = img_obj.src;
                colors = img_obj.colors ?? [];
            }

            if (!img_src.includes('http')) {
                img_src = `${MYANIMELIST_IMG_URL}/${img_src}.webp`
            }

            let img_item = create_img_with_src(img_src);
            let items_container = elem.querySelector('.items');
            items_container.appendChild(img_item);

            if (colors.length > 0) {
                let container = img_item.querySelector('.image-container');
                addColorBadge(container, colors[0]);
                for (let i = 1; i < colors.length; i++) {
                    addColorBadge(container, colors[i]);
                }
            }
        }

        elem.querySelector('label').innerText = ser_row.name;
    }

    if (serialized_tierlist.untiered) {
        let images = document.querySelector('.images');
        for (let img_obj of serialized_tierlist.untiered) {
            let img_src, colors = [];
            if (typeof img_obj === 'string') {
                img_src = img_obj;
            } else {
                img_src = img_obj.src;
                colors = img_obj.colors ?? [];
            }

            if (!img_src.includes('http')) {
                img_src = `${MYANIMELIST_IMG_URL}/${img_src}.webp`
            }

            let img_item = create_img_with_src(img_src);
            images.appendChild(img_item);

            if (colors.length > 0) {
                let container = img_item.querySelector('.image-container');
                addColorBadge(container, colors[0]);
                for (let i = 1; i < colors.length; i++) {
                    addColorBadge(container, colors[i]);
                }
            }
        }
    }
	
	refreshTierListStyle();
}

function shuffleArray(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
}

function filter_anime_with_modes(animeList) {
	const mode = document.getElementById("dropdowntype").value;
	const jpopMode = document.getElementById("jpopModeSelect")?.value;

	let animes = animeList.filter(item => {
		if (jpopMode) {
			if (jpopMode === 'original') {
				return item.type === 'original';
			}
			return true;
		}
		if (mode === OPENING) {
			return !item.ed || item.op;
		}
		if (mode === ENDING) {
			return !item.op || item.ed;
		}
		return true;
	});

	if (mode === ANIME) {
		const seen = new Set();
		animes = animes.filter(item => {
			const key = (item.title && item.title.trim()) || removeExtension(item.img || '');
			if (seen.has(key)) return false;
			seen.add(key);
			return true;
		});
	}
	return animes;
}

function load_from_anime(animeList, title, cookie = true, randomize = false) {

    let animes = filter_anime_with_modes(animeList);

	untiered_images.innerHTML = '';
	if (document.body && document.body.getAttribute('data-jpop') === '1') {
		var dropdown = document.getElementById("dropdown");
		document.getElementById('title-label').innerText = "Tierlist " + dropdown.value;
	}
	else {
		document.getElementById('title-label').innerText = "Tierlist " + title;
	}
	if (randomize) {
		shuffleArray(animes);
		for (let anime of animes) {
			let rows = Array.from(tierlist_div.querySelectorAll('.row')); 
			let randomIndex = Math.floor(Math.random() * rows.length);
			let items = rows[randomIndex].querySelectorAll(".items")[0]
			let img = create_img_with_src(anime.img, anime.title, anime.url, anime.op, anime.ed);
			items.appendChild(img);
		}
	}
	else {
		let images = document.querySelector('.images');
		for (let anime of animes) {
			let img = create_img_with_src(anime.img, anime.title, anime.url, anime.op, anime.ed);
			images.appendChild(img);
		}
	}	

	const { filename, type } = getCurrentTierlistStorageKey();

	if (cookie && cookieData && filename in cookieData && type in cookieData[filename]) {
		load_tierlist(cookieData[filename][type], null, false);
	}

	refreshTierListStyle();
}

function end_drag(evt) {
	dragged_image?.classList.remove("dragged");
	dragged_image = null;
}

window.addEventListener('mouseup', end_drag);
window.addEventListener('dragend', end_drag);

function make_accept_drop(elem) {
    elem.addEventListener('dragover', (evt) => {
        evt.preventDefault();
        if (evt.dataTransfer.types?.includes?.('Files')) {
            evt.dataTransfer.dropEffect = 'copy';
        } else {
            evt.dataTransfer.dropEffect = 'move';
        }
        evt.target.classList.add('drag-entered');
    });

    elem.addEventListener('dragleave', (evt) => {
        evt.target.classList.remove('drag-entered');
    });

    elem.addEventListener('drop', (evt) => {
        evt.preventDefault();
        evt.target.classList.remove('drag-entered');

        const files = Array.from(evt.dataTransfer.files || []);
        if (files.length > 0 && !dragged_image) {
            for (const file of files) {
                importImage(file);
            }
            refreshTierListStyle();
            return;
        }

        if (!dragged_image) return;

        const targetItem = evt.target.closest('span.item');
        const draggedItem = dragged_image.closest('span.item');

        if (targetItem === draggedItem) return;

        if (draggedItem.parentNode) {
            draggedItem.parentNode.removeChild(draggedItem);
        }

        const container = elem.querySelector('.items') || elem;

        if (targetItem) {
            const rect = targetItem.getBoundingClientRect();
            const mouseX = evt.clientX - rect.left;
            if (mouseX < rect.width / 2) {
                container.insertBefore(draggedItem, targetItem);
            } else {
                container.insertBefore(draggedItem, targetItem.nextSibling);
            }
        } else {
            container.appendChild(draggedItem);
        }

        refreshTierListStyle();
    });
}

function enable_edit_on_click(container, input, label, row = false) {
	function change_label(evt) {
		input.style.display = 'none';
		var dropdown = document.getElementById("dropdown");
		var dropdownType = document.getElementById("dropdowntype");
		if (!row) {
			label.innerText = input.value.trim() || (CUSTOM_MODE ? CUSTOM_TITLE : `Tierlist ${dropdown.value} ${dropdownType.value}`);
		}
		else {
			label.innerText = input.value.trim() || label.innerText;
		}
		label.style.display = 'inline';
		refreshTierListStyle();
	}

	input.addEventListener('change', change_label);
	input.addEventListener('focusout', change_label);

	input.addEventListener('click', (evt) => {
		label.style.display = 'none';
		input.value = label.innerText.substr(0, MAX_NAME_LEN);
		input.style.display = 'inline';
		input.select();
	});
}

function bind_title_events() {
	let title_label = document.querySelector('.title-label');
	let title_input = document.getElementById('title-input');
	let title = document.querySelector('.title');

	enable_edit_on_click(title, title_input, title_label);
}

function create_label_input(row, row_idx, row_name) {
	let input = document.createElement('input');
	input.id = `input-tier-${unique_id++}`;
	input.type = 'text';
	input.addEventListener('change', resize_headers);
	let label = document.createElement('label');
	label.htmlFor = input.id;
	label.innerText = row_name;

	label.addEventListener('mouseenter', () => {
        const itemCount = row.querySelectorAll('.item').length;
        label.title = `${itemCount} item${itemCount !== 1 ? 's' : ''} in this row`;
    });

	let header = row.querySelector('.header');
	all_headers.splice(row_idx, 0, [header, input, label]);
	header.appendChild(label);
	header.appendChild(input);

	enable_edit_on_click(header, input, label, true);
}

function resize_headers() {
	let max_width = headers_orig_min_width;
	for (let [other_header, _i, label] of all_headers) {
		max_width = Math.max(max_width, label.clientWidth);
	}

	for (let [other_header, _i2, _l2] of all_headers) {
		other_header.style.minWidth = `${max_width}px`;
	}
}

function add_row(index, name) {
	let div = document.createElement('div');
	let header = document.createElement('span');
	let items = document.createElement('span');
	div.classList.add('row');
	header.classList.add('header');
	items.classList.add('items');
	div.appendChild(header);
	div.appendChild(items);
	let row_buttons = document.createElement('div');
	row_buttons.classList.add('row-buttons');
	let btn_plus_up = document.createElement('input');
	btn_plus_up.type = "button";
	btn_plus_up.value = '+';
	btn_plus_up.title = "Add row above";
	btn_plus_up.addEventListener('click', (evt) => {
		let parent_div = evt.target.parentNode.parentNode;
		let rows = Array.from(tierlist_div.children);
		let idx = rows.indexOf(parent_div);
		console.assert(idx >= 0);
		add_row(idx, name);
		recompute_header_colors();
	});
	let btn_rm = document.createElement('input');
	btn_rm.type = "button";
	btn_rm.value = '-';
	btn_rm.title = "Remove row";
	btn_rm.addEventListener('click', (evt) => {
		let rows = Array.from(tierlist_div.querySelectorAll('.row'));
		if (rows.length < 2) return;
		let parent_div = evt.target.parentNode.parentNode;
		let idx = rows.indexOf(parent_div);
		console.assert(idx >= 0);
		if (rows[idx].querySelectorAll('img').length === 0 ||
			confirm(`Remove tier ${rows[idx].querySelector('.header label').innerText}? (This will move back all its content to the untiered pool)`))
		{
			rm_row(idx);
		}
		recompute_header_colors();
	});
	let btn_plus_down = document.createElement('input');
	btn_plus_down.type = "button";
	btn_plus_down.value = '+';
	btn_plus_down.title = "Add row below";
	btn_plus_down.addEventListener('click', (evt) => {
		let parent_div = evt.target.parentNode.parentNode;
		let rows = Array.from(tierlist_div.children);
		let idx = rows.indexOf(parent_div);
		console.assert(idx >= 0);
		add_row(idx + 1, name);
		recompute_header_colors();
	});
	row_buttons.appendChild(btn_plus_up);
	row_buttons.appendChild(btn_rm);
	row_buttons.appendChild(btn_plus_down);
	div.appendChild(row_buttons);

	let rows = tierlist_div.children;
	if (index === rows.length) {
		tierlist_div.appendChild(div);
	} else {
		let nxt_child = rows[index];
		tierlist_div.insertBefore(div, nxt_child);
	}

	make_accept_drop(div);
	create_label_input(div, index, name);

	return div;
}

function rm_row(idx) {
	let row = tierlist_div.children[idx];
	reset_row(row);
	tierlist_div.removeChild(row);
}

function recompute_header_colors() {
	tierlist_div.querySelectorAll('.row').forEach((row, row_idx) => {
		let color = TIER_COLORS[row_idx % TIER_COLORS.length];
		row.querySelector('.header').style.backgroundColor = color;
	});
}

function bind_trash_events() {
	let trash = document.getElementById('trash');
	trash.addEventListener('dragenter', (evt) => {
		evt.preventDefault();
		evt.target.src = 'img/trash_bin_open.png';
	});
	trash.addEventListener('click', (evt) => {
		evt.preventDefault();
		if (CUSTOM_MODE) {
			customRestoreBin();
			return;
		}
		if (confirm('Restore bin? (this will place all deleted images back in the pool)')) {
			const dropdown = document.getElementById("dropdown");
			let animeList = getAnimeListForSelection(dropdown.value);
			let animes = filter_anime_with_modes(animeList);

			let alreadyAdded = Array.from(document.getElementsByClassName('item'));
			for (let anime of animes) {
				let isAlreadyAdded = alreadyAdded.some(span => {
					let img = span.querySelector('img');
					if (!img) return false;
					// First try the existing logic
					if (sameImageRef(img.src, anime.img)) return true;
					// Fallbacks: compare without extensions / query, or full exact match
					try {
						if (removeExtension(img.src) === removeExtension(anime.img)) return true;
					} catch(e) {}
					if (img.src.replace('hqdefault.jpg', 'maxresdefault.jpg') === anime.img.replace('hqdefault.jpg', 'maxresdefault.jpg')) return true;
					return false;
				});

				if (!isAlreadyAdded) {
					let images = document.querySelector('.images');
					if (!anime.img.includes('http')) {
						anime.img = `${MYANIMELIST_IMG_URL}/${anime.img}.webp`
					}
					let img = create_img_with_src(anime.img);
					images.appendChild(img);
				}
			}
			refreshTierListStyle();
		}
	});
	const toggleButton = document.getElementById("toggle-shortcuts");
	const shortcutsBox = document.getElementById("shortcuts-box");
	let isVisible = false;

	toggleButton.addEventListener("click", (e) => {
	e.stopPropagation();
	isVisible = !isVisible;
	shortcutsBox.style.display = isVisible ? "block" : "none";
	});

	document.addEventListener("click", (e) => {
	const clickedOutside = !shortcutsBox.contains(e.target) && !toggleButton.contains(e.target);
	if (isVisible && clickedOutside) {
		shortcutsBox.style.display = "none";
		isVisible = false;
	}
	});

	const closeButton = document.getElementById("shortcuts-close");

	closeButton.addEventListener("click", () => {
	shortcutsBox.style.display = "none";
	isVisible = false;
	});
	trash.addEventListener('dragleave', (evt) => {
		evt.preventDefault();
		evt.target.src = 'img/trash_bin.png';
	});
	trash.addEventListener('dragexit', (evt) => {
		evt.preventDefault();
		evt.target.src = 'img/trash_bin.png';
	});
	trash.addEventListener('dragover', (evt) => {
		evt.preventDefault();
	});
	trash.addEventListener('drop', (evt) => {
		evt.preventDefault();
		evt.target.src = 'img/trash_bin.png';
		if (dragged_image) {
			let dragged_image_parent = dragged_image.parentNode.parentNode;
			if (dragged_image_parent.tagName.toUpperCase() === 'SPAN' &&
					dragged_image_parent.classList.contains('item'))
			{
				let containing_tr = dragged_image_parent.parentNode;
				containing_tr.removeChild(dragged_image_parent);
			}
			dragged_image.remove();
		}
	});
}


const picker = new AirDatepicker('#seasonPicker', {
	view: 'months',
	minView: 'months',
	dateFormat(date) {
	const seasonIndex = Math.floor(date.getMonth() / 3);
	return SEASONS[seasonIndex] + ' ' + date.getFullYear();
	},
	minDate,
  	maxDate,
	onShow() {
	setTimeout(updateSeasons, 10);
	},
	onHide() {
	setTimeout(restorePreviousValue, 10);
	},
	onChangeView() {
	setTimeout(updateSeasons, 10);
	}
});

const input = document.getElementById('seasonPicker');
let previousValue = input.value;

function restorePreviousValue() {
	if (input.value === "Selecting...") {
		input.value = previousValue;
	}
}

function updateSeasons() {
    const dropdown = document.getElementById("dropdown");
    const datepickerVisible = document.querySelector('.air-datepicker--content') !== null;
    if (datepickerVisible) {
        if (input.value !== "Selecting...") {
            previousValue = input.value;
        }
        input.value = "Selecting...";
    } 

    const content = picker.$datepicker.querySelector('.air-datepicker--content');
    if (!content) return;

    const existing = picker.$datepicker.querySelector('.custom-season-container');
    if (existing) existing.remove();

    const navTitle = picker.$datepicker.querySelector('.air-datepicker-nav--title');
    if (!navTitle) return;
    const displayedYear = parseInt(navTitle.textContent.trim(), 10);
    if (isNaN(displayedYear)) return;

    const container = document.createElement('div');
    container.className = 'custom-season-container';

    // Corrected: Use Object.keys since dataTierlists is an object
    const seasonsAvailableInYear = new Set();
    const yearStr = displayedYear.toString();

    Object.keys(window.dataTierlists).forEach(seasonYearStr => {
        const [seasonName, year] = seasonYearStr.split(' ');
        if (year === yearStr) {
            seasonsAvailableInYear.add(seasonName);
        }
    });

    const yearAvailable = seasonsAvailableInYear.size > 0;
    SEASONS.forEach((season, i) => {
        const div = document.createElement('div');
        div.className = 'custom-season-cell ' + season.toLowerCase();
        div.textContent = season;

        if (!yearAvailable || !seasonsAvailableInYear.has(season)) {
            div.classList.add('disabled');
            div.style.pointerEvents = 'none';
            div.style.opacity = '0.5';
        } else {
            div.addEventListener('click', () => {
                picker.selectDate(new Date(displayedYear, i * 3, 1));
                picker.$el.value = season + ' ' + displayedYear;
                dropdown.value = season + ' ' + displayedYear;
                dropdown.dispatchEvent(new Event('change', { bubbles: true }));
                picker.hide();
            });
        }

        if (String(dropdown.value) === `${season} ${displayedYear}`) {
            div.classList.add('selected');
        } else if (picker.date && picker.date.length) {
            const selectedYear = picker.date[0].getFullYear();
            const selectedSeason = Math.floor(picker.date[0].getMonth() / 3);
            if (selectedYear === displayedYear && selectedSeason === i) {
                div.classList.add('selected');
            }
        }

        container.appendChild(div);
    });

    if (yearAvailable) {
        const yearDiv = document.createElement('div');
        yearDiv.className = 'custom-season-cell full-year';
        yearDiv.textContent = FULL_YEAR_LABEL;
        yearDiv.addEventListener('click', () => {
            picker.$el.value = yearStr;
            dropdown.value = yearStr;
            dropdown.dispatchEvent(new Event('change', { bubbles: true }));
            picker.hide();
        });

        if (String(dropdown.value) === yearStr) {
            yearDiv.classList.add('selected');
        }
        container.appendChild(yearDiv);
    }

    var yearElement = picker.$datepicker.querySelector('.air-datepicker-nav--title.-disabled-');
    if (!yearElement) {
        content.appendChild(container);
    }
}

function attachNavListeners() {
	const prev = picker.$datepicker.querySelector('.air-datepicker-nav--action[data-action="prev"]');
	const next = picker.$datepicker.querySelector('.air-datepicker-nav--action[data-action="next"]');
	if (prev) prev.onclick = () => setTimeout(() => { updateSeasons(); attachNavListeners(); }, 10);
	if (next) next.onclick = () => setTimeout(() => { updateSeasons(); attachNavListeners(); }, 10);
}

picker.$el.addEventListener('click', () => {
    const dropdown = document.getElementById("dropdown");
    let val = dropdown.value;
    if (!val || val === "Selecting...") {
        val = picker.$el.value;
    }
    if (!val || val === "Selecting...") {
        val = previousValue;
    }
    if (isYearSelection(val)) {
        val = `${SEASONS[0]} ${val}`;
    }
    if (!val || !val.includes(' ')) {
        const now = new Date();
        const seasonIndex = Math.floor(now.getMonth() / 3);
        val = `${SEASONS[seasonIndex]} ${now.getFullYear()}`;
    }
    const [seasonName, yearStr] = val.split(' ');
    const year = parseInt(yearStr, 10);
    const seasonToMonth = { Winter: 0, Spring: 3, Summer: 6, Fall: 9 };
    const month = seasonToMonth[seasonName] ?? 0;
	picker.setViewDate(new Date(year, month, 1));
	setTimeout(() => {
	updateSeasons();
	attachNavListeners();
	}, 10);
});

function escapeHtml(s){return String(s||'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));}

function getPosition(img){
    const tierlistDiv=document.querySelector('.tierlist');
    const item=img.closest('span.item');
    const rowElem=item?item.closest('.row'):null;
    if(!rowElem) return null;
    const rows=Array.from(tierlistDiv.querySelectorAll('.row'));
    const rowIndex=rows.indexOf(rowElem);
    const items=Array.from(rowElem.querySelectorAll('.items .item'));
    const colIndex=items.indexOf(item);
    return {rowIndex,colIndex,rowElem,items};
}

function isBetter(imgA,imgB){
    const a=getPosition(imgA);
    const b=getPosition(imgB);
    if(!a||!b) return null;
    if(a.rowIndex<b.rowIndex) return true;
    if(a.rowIndex>b.rowIndex) return false;
    return a.colIndex<b.colIndex;
}

function swapElements(el1,el2){
    const p1=el1.parentNode;
    const p2=el2.parentNode;
    const n1=el1.nextSibling===el2?el1:el1.nextSibling;
    p2.insertBefore(el1,el2);
    p1.insertBefore(el2,n1);
	refreshTierListStyle();
}

function showResult(chosen, other, correct) {
    const chosenTitle = chosen.title || chosen.alt || 'Item';
    const otherTitle = other.title || other.alt || 'Item';
    const msg = correct
        ? `${chosenTitle} is correctly above ${otherTitle}.`
        : `You chose <b>${escapeHtml(chosenTitle)}</b>, but it is below <b>${escapeHtml(otherTitle)}</b> in your tierlist.`;

    Swal.fire({
        icon: correct ? 'success' : 'error',
        title: correct ? 'Good choice' : 'Wrong choice',
        html: msg,
        showConfirmButton: true,
        confirmButtonText: 'Next',
        showDenyButton: !correct,
        denyButtonText: 'Swap & Next',
        customClass: { denyButton: 'swal2-confirm' }
    }).then(res => {
        if (res.isConfirmed) openDuelModal();
        else if (res.isDenied) {
            swapElements(chosen.closest('.item'), other.closest('.item'));
            openDuelModal();
        }
    });
}

function openDuelModal() {
		const tierlistDiv = document.querySelector('.tierlist');
		if (!tierlistDiv) return;
		const imgs = Array.from(tierlistDiv.querySelectorAll('.row .items .item img'));
		imgs.forEach((img, index) => img.dataset.rank = index);
		if (imgs.length < 2) {
				Swal.fire({
						icon: 'info',
						title: 'Not enough items',
						text: 'Need at least 2 items in the tierlist. Do you want to randomize it?',
						showCancelButton: true,
						confirmButtonText: 'Yes, randomize',
						cancelButtonText: 'No'
				}).then(result => {
						if (result.isConfirmed) randomize_tierlist();
				});
				return;
		}

		let imgA, imgB;
		if (Math.random() < 0.5) {
				imgA = imgs[Math.floor(Math.random() * imgs.length)];
				const rankA = parseInt(imgA.dataset.rank ?? '0', 10);
				const similarPool = imgs.filter(img => img !== imgA && Math.abs(parseInt(img.dataset.rank ?? '0', 10) - rankA) <= 1);
				imgB = similarPool.length > 0
						? similarPool[Math.floor(Math.random() * similarPool.length)]
						: (() => { let tmp; do { tmp = imgs[Math.floor(Math.random() * imgs.length)]; } while (tmp === imgA); return tmp; })();
		} else {
				let i = Math.floor(Math.random() * imgs.length);
				let j; do { j = Math.floor(Math.random() * imgs.length); } while (j === i);
				imgA = imgs[i]; imgB = imgs[j];
		}

		const animeA = findAnimeObj(imgA.src);
		const animeB = findAnimeObj(imgB.src);
		const videoA = animeA ? (animeA.opening_video || animeA.ending_video || "") : "";
		const videoB = animeB ? (animeB.opening_video || animeB.ending_video || "") : "";

		const titleA = imgA.title || imgA.alt || '';
		const titleB = imgB.title || imgB.alt || '';
		const suffixA = imgA.dataset.suffix_number;
		const suffixB = imgB.dataset.suffix_number;
		const rankDiff = Math.abs((parseInt(imgA.dataset.rank ?? 0, 10)) - (parseInt(imgB.dataset.rank ?? 0, 10)));

		const html = `
		<div style="display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:nowrap;">
				<div class="duel-choice" style="text-align:center;max-width:260px;">
					<img src="${imgA.src}" alt="${escapeHtml(titleA)}" style="width:250px;height:360px;cursor:pointer;border-radius:8px;border:4px solid transparent;display:block;">
					<div style="margin-top:8px;max-width:240px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(titleA)}</div>
					${videoA ? `<button class='duel-play-btn' data-duel="A" style='margin-top:8px;padding:6px 18px;border-radius:6px;background:#222;color:#fff;border:none;cursor:pointer;'><i class='fas fa-play'></i> Play</button><div id='duel-videoA' style='display:none;margin-top:8px;'></div>` : ''}
				</div>
				<div style="font-weight:bold;align-self:center;">VS</div>
				<div class="duel-choice" style="text-align:center;max-width:260px;">
					<img src="${imgB.src}" alt="${escapeHtml(titleB)}" style="width:250px;height:360px;cursor:pointer;border-radius:8px;border:4px solid transparent;display:block;">
					<div style="margin-top:8px;max-width:240px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(titleB)}</div>
					${videoB ? `<button class='duel-play-btn' data-duel="B" style='margin-top:8px;padding:6px 18px;border-radius:6px;background:#222;color:#fff;border:none;cursor:pointer;'><i class='fas fa-play'></i> Play</button><div id='duel-videoB' style='display:none;margin-top:8px;'></div>` : ''}
				</div>
			</div>
			<div style="text-align:center;font-size:0.9em;margin-top:8px;color:#999;">
				Click the image you prefer<br />
				Rank difference: ${rankDiff}
			</div>
		`;

    Swal.fire({
        title: 'Duel - Which do you prefer?',
        width: '600px',
        html: html,
		showConfirmButton: false,
		showCancelButton: true,
		cancelButtonText: 'Cancel',
		focusConfirm: false,
		didOpen: () => {
			const popup = Swal.getPopup();
			const imgsInPopup = popup.querySelectorAll('.duel-choice img');
			const dropdownType = document.getElementById("dropdowntype");

			const playBtns = popup.querySelectorAll('.duel-play-btn');
			playBtns.forEach(btn => {
				btn.addEventListener('click', function() {
					const duel = btn.getAttribute('data-duel');
					const videoId = duel === 'A' ? 'duel-videoA' : 'duel-videoB';
					const videoUrl = duel === 'A' ? videoA : videoB;
					const videoDiv = popup.querySelector(`#${videoId}`);
					if (videoDiv.innerHTML === '') {
						videoDiv.innerHTML = `<video src='${videoUrl}' style='width:220px;max-width:100%;border-radius:6px;' controls autoplay></video>`;
						const vid = videoDiv.querySelector('video');
						if (vid) vid.volume = 0.5;
					}
					videoDiv.style.display = 'block';
					btn.style.display = 'none';
				});
			});
			if (playBtns.length > 0) {
				playBtns[0].blur();
			}

			imgsInPopup.forEach(imgEl => {
				imgEl.addEventListener('click', event => {
					const tierListType = (dropdownType?.value == ANIME ? TRAILER : dropdownType?.value) ?? OPENING;
					const title = (imgEl === imgsInPopup[0]) ? titleA : titleB;
					const suffix = (imgEl === imgsInPopup[0]) ? suffixA : suffixB;
					let search_type = suffix ? suffix : " " + tierListType;
					if (search_type != "" && title.endsWith(search_type)) {
						search_type = "";
					}

					if (event.ctrlKey && title) {
						if (event.altKey || event.metaKey) {
							window.open(ANIMETHEMES_SEARCH_URL + encodeURIComponent(title), "_blank");
						} else {
							// Try to open a direct YouTube link if possible; fallback to search
							let url = findAnimeObj(imgEl.src)?.url;
							// If no URL from data, try to detect a YouTube id from the thumbnail/embed/img src
							if (!url) {
								const s = String(imgEl.src || '');
								let m = s.match(/youtube\.com\/embed\/([A-Za-z0-9_-]{11})/i) || s.match(/vi\/([A-Za-z0-9_-]{11})\//i) || s.match(/([A-Za-z0-9_-]{11})\.(webp|jpe?g)/i);
								if (m) {
									const id = m[1];
									if (id && id.length === 11) url = `https://www.youtube.com/watch?v=${id}`;
								}
							}
							const isYouTubeUrl = url && /(?:youtube\.com\/watch\?|youtu\.be\/|youtube\.com\/)/i.test(String(url));
							if (isYouTubeUrl) {
								window.open(url, "_blank");
							} else {
								window.open(YOUTUBE_SEARCH_URL + encodeURIComponent(title + search_type), "_blank");
							}
						}
					} else if (event.altKey || event.metaKey) {
						const url = findAnimeObj(imgEl.src).url;
						window.open(url, "_blank");
					} else {
						const chosen = (imgEl.src === imgA.src) ? imgA : imgB;
						const other = (chosen === imgA) ? imgB : imgA;
						Swal.close();
						const better = isBetter(chosen, other);
						showResult(chosen, other, better);
					}
				});
			});
		},
    });
}

document.addEventListener('keydown', e => {
    const active = document.activeElement;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.isContentEditable)) return;
    if (e.shiftKey && (e.key === 'D' || e.key === 'd')) { e.preventDefault(); openDuelModal(); }
});