'use strict';

// Mise au format attendu par tiers.js
window.dataTierlists = window.dataTierlists || {};
(function() {
    const isVocaloid = new URLSearchParams(window.location.search).get('collection') === 'vocaloid';
    const src = isVocaloid ? (window.dataTierlistsVocaloid || {}) : (window.dataTierlistsJpop || {});
    for (const [key, items] of Object.entries(src)) {
        window.dataTierlists[key] = (items || []).map(item => {
            const out = Object.assign({}, item);
            // normalize id -> img/url/opening_video (use full youtube watch URL for compatibility)
            const id = item.id || (item.url && String(item.url).match(/(?:v=|youtu\.be\/)([A-Za-z0-9_-]{11})/)?.[1]);
            if (id) {
                if (!out.img) out.img = `https://img.youtube.com/vi/${id}/maxresdefault.jpg`;
                if (!out.url) out.url = `https://www.youtube.com/watch?v=${id}`;
                // prefer an embed URL for opening_video so tiers.js can load it in an iframe
                if (!out.opening_video) out.opening_video = `https://www.youtube.com/embed/${id}?rel=0&autoplay=1`;
                else if (String(out.opening_video).includes('watch?v=')) {
                    const mid = String(out.opening_video).match(/(?:v=|youtu\.be\/)([A-Za-z0-9_-]{11})/)?.[1];
                    if (mid) out.opening_video = `https://www.youtube.com/embed/${mid}?rel=0&autoplay=1`;
                }
            }
            return out;
        });
    }
})();

// Liste J-Pop / Vocaloid, remplie une fois tiers.js initialise
(function () {
	function populate() {
	    const hidden = document.getElementById('dropdown');
	    const visible = document.getElementById('jpopListSelect');
	    const mode = document.getElementById('jpopModeSelect');
	    if (!hidden || !visible || !mode) return false;

	    const keys = Object.keys(window.dataTierlists || {});
	    if (keys.length === 0) return false;
	    visible.innerHTML = '';
	    for (const key of keys) {
	        const option = document.createElement('option');
	        option.value = key;
	        option.text = key;
	        visible.appendChild(option);
	    }
	    visible.addEventListener('change', () => {
	        const selection = visible.value;
	        if (!Array.from(hidden.options).some(option => option.value === selection)) {
	            const option = document.createElement('option');
	            option.value = selection;
	            option.text = selection;
	            hidden.add(option);
	        }
	        hidden.value = selection;
	        soft_reset_list(true);
	        load_from_anime(getAnimeListForSelection(selection), selection);
	    });
	    mode.addEventListener('change', () => {
	        soft_reset_list(true);
	        load_from_anime(getAnimeListForSelection(visible.value), visible.value);
	    });
	    visible.value = keys[0];
	    visible.dispatchEvent(new Event('change', { bubbles: true }));
	    return true;
	}

	window.addEventListener('load', () => setTimeout(populate, 0));
})();
