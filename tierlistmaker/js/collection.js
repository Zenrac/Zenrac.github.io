'use strict';

// Seul endroit qui distingue Anime, J-Pop et Vocaloid
(function () {
	const param = new URLSearchParams(window.location.search).get('collection');
	const collection = ['jpop', 'vocaloid'].includes(param) ? param : 'anime';
	const isMusic = collection !== 'anime';
	const label = { anime: 'Anime', jpop: 'J-Pop', vocaloid: 'Vocaloid' }[collection];

	document.title = `Zenrac ${label} TierList`;
	document.getElementById('title-label').textContent = `${label} TierList`;

	for (const link of document.querySelectorAll('#category-tabs a')) {
		const active = link.textContent === label;
		link.classList.toggle('active', active);
		if (active) link.setAttribute('aria-current', 'page');
		else link.removeAttribute('aria-current');
	}

	const unused = isMusic ? 'anime' : 'music';
	document.querySelectorAll(`[data-only="${unused}"]`).forEach((el) => el.remove());

	if (isMusic) {
		document.body.dataset.jpop = '1';
		document.getElementById('seasonPicker').style.display = 'none';
		document.getElementById('dropdowntype').style.display = 'none';
		document.getElementById('load-file-input').accept = 'image/*';
		if (collection === 'vocaloid') document.getElementById('jpopModeSelect').hidden = true;
	}

	const animeData = [2026, 2025, 2024, 2023].flatMap((year) =>
		['fall', 'summer', 'spring', 'winter'].map((season) => `data/animes/${season}${year}.js`));
	const data = {
		anime: animeData,
		jpop: ['data/jpop/kurana.js', 'data/jpop/siita.js', 'data/jpop/ado.js'],
		vocaloid: ['data/vocaloid/2026.js'],
	}[collection];

	// async = false : execution dans l'ordre, avant l'evenement load
	const scripts = [...data, ...(isMusic ? ['js/music.js'] : []), 'js/tiers.js', 'js/selector.js'];
	for (const src of scripts) {
		const script = document.createElement('script');
		script.src = src;
		script.async = false;
		document.body.appendChild(script);
	}
})();
