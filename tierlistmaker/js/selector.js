'use strict';

// Places the pickers next to the title on wide screens, in the right column otherwise
(function () {
	const wide = window.matchMedia('(min-width: 1280px)');
	const column = document.querySelector('.bottom-container');
	const tabs = document.getElementById('category-tabs');
	const pickers = document.getElementById('pickers');

	function place() {
// Le selecteur de saison reste toujours dans la colonne de droite
column.append(pickers);
if (wide.matches) {
document.getElementById('pickers-slot').appendChild(tabs);
} else {
column.append(tabs);
}
}

	wide.addEventListener('change', place);
	place();
})();

// Previous / next season arrows (anime page only). Steps by year when a full year is selected.
window.addEventListener('load', () => {
	const prev = document.getElementById('season-prev');
	const next = document.getElementById('season-next');
	if (!prev || !next) return;

	const dropdown = document.getElementById('dropdown');
	const order = (key) => {
		const [season, year] = key.split(' ');
		return Number(year) * 4 + SEASONS.indexOf(season);
	};
	const seasons = Object.keys(window.dataTierlists).sort((a, b) => order(a) - order(b));
	const years = [...new Set(seasons.map((key) => key.split(' ')[1]))];

	function neighbour(step) {
		const list = isYearSelection(dropdown.value) ? years : seasons;
		const index = list.indexOf(dropdown.value);
		return index < 0 ? undefined : list[index + step];
	}

	function refresh() {
		prev.disabled = !neighbour(-1);
		next.disabled = !neighbour(1);
	}

	function go(step) {
		const target = neighbour(step);
		if (!target) return;
		if (!isYearSelection(target)) {
			const [season, year] = target.split(' ');
			picker.selectDate(new Date(Number(year), SEASONS.indexOf(season) * 3, 1));
		}
		dropdown.value = target;
		dropdown.dispatchEvent(new Event('change', { bubbles: true }));
	}

	prev.addEventListener('click', () => go(-1));
	next.addEventListener('click', () => go(1));
	dropdown.addEventListener('change', refresh);
	// Imports change the selection without firing a change event
	prev.parentNode.addEventListener('pointerenter', refresh);
	refresh();
});
