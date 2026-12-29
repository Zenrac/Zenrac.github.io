// ==UserScript==
// @name         BetterADK
// @namespace    http://adkami.com/
// @version      2.0
// @description  Removes VF from ADKami, also add MAL buttons, Mavanimes links, new fancy icons and cool stuff!
// @author       Zenrac
// @match        https://www.adkami.com/*
// @match        https://m.adkami.com/*
// @match        http://www.adkami.com/*
// @match        http://m.adkami.com/*
// @match        https://adkami.com/*
// @match        http://adkami.com/*
// @match        http://*.adkami.com/*
// @match        https://*.adkami.com/*
// @match        https://www.mavanimes.co/*
// @match        http://www.mavanimes.co/*
// @match        https://franime.fr/*
// @match        http://franime.fr/*
// @downloadURL  https://raw.githubusercontent.com/Zenrac/Zenrac.github.io/main/scripts/BetterADK.user.js
// @updateURL    https://raw.githubusercontent.com/Zenrac/Zenrac.github.io/main/scripts/BetterADK.user.js
// @homepageURL  https://github.com/zenrac/Zenrac.github.io
// @supportURL   https://github.com/zenrac/Zenrac.github.io/issues
// @icon         https://www.google.com/s2/favicons?domain=adkami.com
// @require      https://raw.githubusercontent.com/Zenrac/Zenrac.github.io/main/scripts/gm_config.js
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @connect      nyaa.si
// @connect      graphql.anilist.co
// @license      MIT
// ==/UserScript==
(function() {
    'use strict';

    // statut MAL-Sync -> statut ADKami
    const ADK_STATUS_BY_MAL = { 1: "watching", 2: "finished", 3: "paused", 4: "abandoned", 6: "planned", 23: "watching" };
    const MAGNET_ICON = "https://i.imgur.com/nDFlstE.png";
    const DOWNLOAD_ICON = "https://i.imgur.com/WoWtY7Y.png";
    const NYAA_ICON = "https://i.imgur.com/c8dv9WI.png";
    const BETTER_ADK_LOGO = "https://i.imgur.com/wOQ3Mop.png";
    const NO_RESULT_IMAGE = "https://i.imgur.com/Fg9J6uA.png";
    const ZENRAC_AVATAR = "https://i.imgur.com/7UWLr6t.png";
    const MAV_ICON = "https://i.imgur.com/xSHwElF.png";
    const FRA_ICON = "https://i.imgur.com/f9PElxF.png";
    const VOA_ICON = "https://i.imgur.com/xqi8s1S.png";
    const MAL_ICON = "https://i.imgur.com/S9KpzW5.png";
    const ANILIST_ICON  = "https://i.imgur.com/iiJRTbL.png";
    const NO_RESULT_PLAYER = `<div style="display:flex;justify-content: center;height: 500px;"><img src="${NO_RESULT_IMAGE}"/></div>`;

    const NYAA_URL = "https://nyaa.si";
    const SEARCH_NYAA_URL = `${NYAA_URL}?q=`;
    const EP_10_EXCLUSIONS = Array.from({ length: 15 }, (_, i) => `-${10 + i + 1}`).join(" ");

    /**
    * Allows to wait for an element to exist
    */
    function waitForElm(selector) {
        return new Promise(resolve => {
            if (document.querySelector(selector)) {
                return resolve(document.querySelector(selector));
            }

            const observer = new MutationObserver(mutations => {
                if (document.querySelector(selector)) {
                    resolve(document.querySelector(selector));
                    observer.disconnect();
                }
            });

            observer.observe(document.body, {
                childList: true,
                subtree: true
            });
        });
    }

    function buildSearchUrlNyaa(title, ep, season, newEp, iframe = false) {
        const parts = [];

        if (ep) {
            parts.push(ep);
            if (season) parts.push(`S${season}E${ep}`);
        }

        if (newEp && ep !== newEp) {
            parts.push(newEp);
            if (season) parts.push(`S${season}E${newEp}`);
        }

        const episodePart = parts.length ? `(${parts.join("|")})` : "";

        let query = `${episodePart} ${GM_config.get('customnyaasearch')}`.trim();

        if (ep === "10" || newEp === "10") {
            query += " " + EP_10_EXCLUSIONS;
        }

        let base = `${SEARCH_NYAA_URL}${title}%20${encodeURIComponent(query)}`;

        if (iframe) {
            base += `&adk=true&nyaashortcut=${GM_config.get('nyaashortcut')}&magnetpriority=${encodeURIComponent(GM_config.get('magnetpriority'))}&magnetprioritymaxage=${GM_config.get('magnetprioritymaxage')}`
        }

        return base;
    }

    function triggerMagnetDownloadFromNyaa(urlNyaa) {
        const urlParams = new URLSearchParams(urlNyaa.split('?')[1]);
        const configNyaaShortcut = urlParams.get('nyaashortcut') || "magnet";
        const configMagnet = urlParams.get('magnetpriority');
        const configMagnetMaxAge = parseInt(urlParams.get('magnetprioritymaxage')) || null;

        const searchClass = configNyaaShortcut === "download" ? "fa-download" : "fa-magnet";

        GM_xmlhttpRequest({
            method: "GET",
            url: urlNyaa,
            onload: function(response) {
                const parser = new DOMParser();
                const doc = parser.parseFromString(response.responseText, "text/html");

                const allIcons = doc.querySelectorAll(`i.${searchClass}`);
                if (allIcons.length === 0) {
                    alert("Aucun résultat trouvé sur Nyaa !");
                    return;
                }

                let bestLink = null;

                if (configMagnet) {
                    for (const wordGroup of configMagnet.split(',')) {
                        for (const icon of allIcons) {
                            const row = icon.closest('tr');
                            if (!row) continue;

                            const rowText = row.innerHTML.toLowerCase();
                            let allWordsPresent = true;

                            for (const word of wordGroup.trim().split(' ')) {
                                if (!rowText.includes(word.toLowerCase())) {
                                    allWordsPresent = false;
                                    break;
                                }
                            }

                            if (allWordsPresent && configMagnetMaxAge) {
                                try {
                                    const timestampCell = row.querySelector('td[data-timestamp]');
                                    if (timestampCell) {
                                        const timestamp = parseInt(timestampCell.getAttribute('data-timestamp')) * 1000;
                                        const cutoffDate = Date.now() - configMagnetMaxAge * 24 * 60 * 60 * 1000;
                                        if (timestamp < cutoffDate) {
                                            allWordsPresent = false;
                                        }
                                    }
                                } catch (_) {}
                            }

                            if (allWordsPresent) {
                                bestLink = configNyaaShortcut === "download"
                                    ? row.querySelector("a[href$='.torrent']")
                                : row.querySelector("a[href^='magnet:']");
                                if (bestLink) break;
                            }
                        }
                        if (bestLink) break;
                    }
                }

                if (!bestLink) {
                    const firstIcon = allIcons[0];
                    const row = firstIcon.closest('tr');
                    bestLink = configNyaaShortcut === "download"
                        ? row.querySelector("a[href$='.torrent']")
                    : row.querySelector("a[href^='magnet:']");
                }

                if (bestLink) {
                    const a = document.createElement("a");
                    let href = bestLink.getAttribute('href');
                    if (href.startsWith('/')) {
                        href = NYAA_URL + href;
                    }
                    a.href = href;

                    if (configNyaaShortcut === "download") {
                        a.download = "";
                    }

                    a.style.display = "none";
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                } else {
                    alert("Aucun lien compatible trouvé.");
                }
            },
            onerror: function() {
                alert("Impossible de contacter Nyaa.");
            }
        });
    }

    if (window.location.href.includes("mavanimes") && window.location.href.includes("adk=true")) {
        var r = document.getElementsByTagName('script');

        for (var i = (r.length-1); i >= 0; i--) {

            if(r[i].getAttribute('id') != 'a'){
                r[i].parentNode.removeChild(r[i]);
            }

        }
        let maviframes = document.getElementsByTagName("iframe");
        let text = "";
        if (maviframes.length < 1 || (maviframes.length == 1 && maviframes[0].src.includes("dailymotion"))) {
            document.body.innerHTML = NO_RESULT_PLAYER;
            document.body.parentNode.style.overflow = 'hidden';
            return;
        }
        for (let i = 0; i < maviframes.length; i++) {
            if (!maviframes[i].src.includes("dailymotion")) {
                text += maviframes[i].outerHTML;
            }
        }
        document.body.innerHTML = text;
        let mavframes = document.getElementsByTagName("iframe");
        for (let i = 0; i < mavframes.length; i++) {
            mavframes[i].style.width = "100%";
        }

        return;
    }
    // small part designed for franime only
    else if (window.location.href.includes("franime.fr") && window.location.href.includes("adk=true")) {
        var monTimeout = setTimeout(function() {
            document.body.innerHTML = NO_RESULT_PLAYER;
        }, 3000);

        waitForElm('.flex.items-center.gap-2.rounded-lg.bg-primary-default.px-6.py-3.text-white.transition-all.duration-200').then((elm) => {
            clearTimeout(monTimeout);
            elm.click();
        });
        waitForElm("iframe.aspect-video").then((elm) => {
            document.body.innerHTML = elm.outerHTML;
            let mavframes = document.getElementsByTagName("iframe");
            for (let i = 0; i < mavframes.length; i++) {
                mavframes[i].style.maxHeight = "100vh";
            }
        });
        waitForElm(".art-layer-play").then((elm) => {
            elm.click();
            waitForElm("video.art-video").then((elm) => {
                window.location.href = elm.src;
            });
        });

        return;
    }
    else if (window.location.href.includes("adkami")) {
        const CONFIG_KEY = "betteradkconfiguration";

        // stockage commun à tous les sous-domaines
        GM_config.getValue = (name, def = "") => GM_getValue(name, def);
        GM_config.setValue = (name, value) => GM_setValue(name, value);

        // récupère une seule fois les anciens réglages du www
        if (window.location.hostname === "www.adkami.com" && GM_getValue(CONFIG_KEY) === undefined) {
            const old = localStorage.getItem(CONFIG_KEY);
            if (old) GM_setValue(CONFIG_KEY, old);
        }

        GM_config.init(CONFIG_KEY, {
            "syncadklist" : {
                "label" : "Synchronisation automatique entre liste ADKami et MAL-Sync",
                "type" : "checkbox",
                "default" : true,
                "section" : ["Options Principales"]
            },
            "alreadywatchedonagenda" : {
                "label" : "Affiche par défaut seulement les animés en cours de visionnage dans l'agenda",
                "type" : "select",
                "default" : "yes",
                "options" : {
                    "yes" : "Oui",
                    "no" : "Non",
                    "disable" : "Désactivé"
                }
            },
            "calculateRealEpisodeNumber" : {
                "label" : "Recalcul du numéro d'épisode à partir de 1 à chaque nouvelle saison",
                "type" : "checkbox",
                "default" : true
            },
            "removecomments" : {
                "label" : "Masquer par défaut les commentaires sur les pages d'animé",
                "type" : "select",
                "default" : "current",
                "options" : {
                    "current" : "Seulement si animé en cours de visionnage",
                    "never" : "Jamais",
                    "always" : "Toujours"
                }
            },
            "quickadd" : {
                "label" : "Permettre d'ajouter à sa liste un épisode sur la page d'accueil en cliquant sur \"A voir\"",
                "type" : "checkbox",
                "default" : true
            },
            "agendacounters" : {
                "label" : "Ajoute des compteurs sur l'agenda, sur les jours et un global pour savoir combien d'animés sont affichés avec les filtres",
                "type" : "checkbox",
                "default" : true,
                "section" : ["Ajouts & Suppressions"]
            },
            "addprofiletomenu" : {
                "label" : "Ajoute une option mon profile au menu en haut à droite",
                "type" : "checkbox",
                "default" : true
            },
            "removevfepisode" : {
                "label" : "Retirer les épisodes VF",
                "type" : "checkbox",
                "default" : true
            },
            "removevfagenda" : {
                "label" : "Retirer les épisodes VF sur l'agenda",
                "type" : "checkbox",
                "default" : true
            },
            "removeteamnames" : {
                "label" : "Retirer l'affichage des noms des teams de sub",
                "type" : "checkbox",
                "default" : true
            },
            "removeopedpv" : {
                "label" : "Retirer les ED, OP et PV des listes d'épisodes",
                "type" : "checkbox",
                "default" : true
            },
            "removednswarning" : {
                "label" : "Retire le message rouge d'information sur le blocage DNS des lecteurs",
                "type" : "checkbox",
                "default" : true
            },
            "malicon" : {
                "label" : "Afficher l'icone MAL",
                "type" : "select",
                "default" : "both",
                "options" : {
                    "both" : "Page principale & Page animé",
                    "main" : "Seulement Page principale",
                    "anime" : "Seulement Page animé",
                    "never" : "Jamais"
                },
                "section" : ["Lecteurs & Icones"]
            },
            "aniicon": {
                "label" : "Afficher l'icone Anilist",
                "type" : "select",
                "default" : "both",
                "options" : {
                    "both" : "Page principale & Page animé",
                    "main" : "Seulement Page principale",
                    "anime" : "Seulement Page animé",
                    "never" : "Jamais"
                }
            },
            "nyaaicon" : {
                "label" : "Afficher l'icone Nyaa",
                "type" : "select",
                "default" : "both",
                "options" : {
                    "both" : "Page principale & Page animé",
                    "main" : "Seulement page principale",
                    "anime" : "Seulement page animé",
                    "never" : "Jamais"
                }
            },
            "mavanime" : {
                "label" : "Ajouter Mavanime",
                "type" : "select",
                "default": "both",
                "options" : {
                    "both" : "Icones & Lecteurs",
                    "icon" : "Seulement Icones",
                    "player" : "Seulement Lecteurs",
                    "never" : "Jamais"
                }
            },
            "franime" : {
                "label" : "Ajouter FRAnime",
                "type" : "select",
                "default": "both",
                "options" : {
                    "both" : "Icones & Lecteurs",
                    "icon" : "Seulement Icones",
                    "player" : "Seulement Lecteurs",
                    "never" : "Jamais"
                }
            },
            "voiranime" : {
                "label" : "Ajouter Voiranime",
                "type" : "select",
                "default": "both",
                "options" : {
                    "both" : "Icones & Lecteurs",
                    "icon" : "Seulement Icones",
                    "player" : "Seulement Lecteurs",
                    "never" : "Jamais"
                }
            },
            "nyaashortcut" : {
                "label" : "Raccourci préféré Nyaa",
                "default": "magnet",
                "type" : "select",
                "options" : {
                    "magnet" : "Magnet",
                    "download" : "Téléchargement",
                    "disable" : "Désactivé"
                },
                "section" : ["Nyaa"]
            },
            "customnyaasearch" : {
                "label" : "Filtre recherche Nyaa",
                "type" : "text",
                "default" : "(vostfr|multi) 1080p"
            },
            "magnetpriority" : {
                "label" : "Filtre de mots séparés par une virgule, dans l'odre de priorité, pour le magnet/telechargement",
                "type" : "text",
                "default" : "Tsundere-Raws,vostfr,Erai-Raws,multi"
            },
            "magnetprioritymaxage" : {
                "label" : "Age maximum (en jours) des résultats pour la prise en compte du filtre pour le magnet/telechargement",
                "type" : "text",
                "default" : "100"
            }
        },
                       `
        body {
           background-color: #99aab5 !important;
        }
        #saveBtn, #cancelBtn {
           background-color: white !important;
           color: black !important;
        }
        #header {
            background-image: url(${BETTER_ADK_LOGO});
            background-size: 30%;
            height: 50px;
            filter: brightness(0) saturate(100%) invert(18%) sepia(0%) saturate(52%) hue-rotate(271deg) brightness(98%) contrast(76%);
            font-size: 0;
            background-position: center;
            background-repeat: no-repeat;
        }
        .section_header_holder:not(:first-child) {
            padding-top: 15px;
        }
        .reset_holder a {
            font-size: 0px;
        }
        .reset_holder a::after {
            content: "Rétablir les paramètres par défaut";
            font-size: 14px;
        }
        `,
                       {
            save: function() { location.reload() },
        });

        addGlobalStyle(`
            #GM_config {
              height: 875px !important;
              width: 50% !important;
              opacity: 0.90 !important;

            }`)

        function openSettingPanel(event) {
            if (!event.ctrlKey) {
                event.preventDefault();
                GM_config.open();
            }
        }

        /**
    * Enables to add a custom global css style.
    */
        function addGlobalStyle(css) {
            var head, style;
            head = document.getElementsByTagName('head')[0];
            if (!head) {
                return;
            }
            style = document.createElement('style');
            style.type = 'text/css';
            style.innerHTML = css;
            head.appendChild(style);
        }

        /**
    * Creates an url friendly title for nyaa search
    */
        function createNyaaUrlFromTitle(titleText) {
            let title = titleText.replace(/[,.!?]/g, ' ').replace(/\s+/g, ' ').split(':')[0].split('-')[0].trim()
            let firstBiggerWord = titleText.replace(/[,.]/g, ' ').replace(title, '').replace(':', '').replace('-', '').trim().split(' ')[0]
            if ((firstBiggerWord != "" && firstBiggerWord.includes(title)) || title.length < 3) {
                title = firstBiggerWord
            }
            return encodeURIComponent(title.replace(/[^\p{L}\p{N}\s]/gu, ' '));
        }


        /**
    * Recalculates right episode number starting from 1 at each new season.
    */
        function recalculateEpisodeNumbers(type, adk_id) {
            let animeElement = malContent.filter(el => el["anime_id"] == adk_id && el["saison"] > 1);
            if (animeElement.length == 0) {
                // anime is not more than one season on mal, should not count from 0"
                return;
            }
            let seasonsList = document.getElementsByClassName("ul-episodes");
            if (seasonsList && seasonsList.length > 0) {
                let seasons = seasonsList[0].getElementsByClassName("saison-container");
                if (seasons && seasons.length > 0) {
                    for (let season of seasons) {
                        let seasonName = season.getElementsByClassName("saison")
                        if (seasonName && seasonName.length > 0) {
                            let seasonNameMatch = seasonName[0].innerText.toLowerCase().match(/saison (\d+)/);
                            let saisonNumber = seasonNameMatch ? parseInt(seasonNameMatch[1]) : "01";
                            let episodes = season.getElementsByTagName("a");
                            if (episodes && episodes.length > 0) {
                                let newEpisodeNumber = 1;
                                for (let episode of episodes) {
                                    if (episode.textContent.includes("Episode") && (episode.textContent.includes(type) || (type == "vostfr" && !episode.textContent.includes("vf")))) {
                                        let episodeNameMatch = episode.innerText.toLowerCase().match(/episode (\d+)/);
                                        let episodeNumber = episodeNameMatch ? parseInt(episodeNameMatch[1]) : "01";
                                        let oldEp = episodeNumber.toString().padStart(2, '0');
                                        if (oldEp == "00") {
                                            continue;
                                        }
                                        let newEp = newEpisodeNumber.toString().padStart(2, '0');
                                        episode.innerText = episode.innerText.replace(oldEp, newEp);
                                        if (episode.parentNode.classList.contains("actived")) {
                                            let currentPageTitle = document.getElementsByClassName("title-header-video");
                                            if (currentPageTitle && currentPageTitle.length > 0) {
                                                currentPageTitle[0].innerText = currentPageTitle[0].innerText.replace(episodeNumber, newEpisodeNumber);
                                            }
                                        }
                                        newEpisodeNumber++;
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        function checkIfSeasonsRestartEpisodeNumbering() {
            const seasonsList = document.getElementsByClassName("ul-episodes");
            if (!seasonsList || seasonsList.length === 0) {
                return true;
            }

            const seasons = seasonsList[0].getElementsByClassName("saison-container");
            if (!seasons || seasons.length === 0) {
                return true;
            }

            function getEpisodeNumber(text) {
                const match = text.toLowerCase().match(/episode (\d+)/);
                return match ? parseInt(match[1]) : null;
            }

            function hasValidEpisodes(season) {
                const eps = season.getElementsByTagName("a");
                for (let ep of eps) {
                    if (getEpisodeNumber(ep.innerText) !== null) return true;
                }
                return false;
            }

            for (let i = 0; i < seasons.length - 1; i++) {
                if (!hasValidEpisodes(seasons[i])) {
                    continue;
                }

                let nextIndex = i + 1;
                while (nextIndex < seasons.length && !hasValidEpisodes(seasons[nextIndex])) {
                    nextIndex++;
                }

                if (nextIndex >= seasons.length) {
                    break;
                }

                const currentSeason = seasons[i];
                const nextSeason = seasons[nextIndex];

                const currentEpisodes = currentSeason.getElementsByTagName("a");
                const nextEpisodes = nextSeason.getElementsByTagName("a");

                let lastEpNum = null;
                for (let j = currentEpisodes.length - 1; j >= 0; j--) {
                    let epNum = getEpisodeNumber(currentEpisodes[j].innerText);
                    if (epNum !== null) {
                        lastEpNum = epNum;
                        break;
                    }
                }
                if (lastEpNum === null) {
                    continue;
                }

                let firstEpNum = null;
                for (let ep of nextEpisodes) {
                    let epNum = getEpisodeNumber(ep.innerText);
                    if (epNum === null) continue;
                    if (epNum === 0) continue;
                    firstEpNum = epNum;
                    break;
                }
                if (firstEpNum === null) continue;

                if (firstEpNum >= lastEpNum + 1) return false;

                if (firstEpNum === 1) continue;

            }
            return true;
        }


        // position de l'épisode actif dans sa saison, sans mélanger VF et VOSTFR
        function calculateEpisodeNumberFromActived(activedElement) {
            if (!activedElement) {
                return 0;
            }
            if (!activedElement.previousElementSibling && activedElement.textContent.includes('000')) {
                return 0;
            }
            const isVf = element => /\svf\b/i.test(element.textContent);
            const activedIsVf = isVf(activedElement);
            let i = 1;
            let element = activedElement;
            while ((element = element.previousElementSibling) != null) {
                const text = element.textContent;
                if (text.includes('Episode') && !text.includes('000') && isVf(element) === activedIsVf) {
                    i++;
                }
            }
            return i;
        }

        /**
    * Enables to have a sweet animation on all players thanks to collapsibles.
    */
        function collapsePlayerAnimation() {
            var coll = document.getElementsByClassName("collapsible");
            var collComments = document.getElementsByClassName("collapsible-comments");
            var i;

            for (i = 0; i < coll.length; i++) {
                // évite d'empiler les listeners quand la fonction est rappelée
                if (coll[i].dataset.bound) continue;
                coll[i].dataset.bound = "1";
                coll[i].addEventListener("click", function() {
                    this.classList.toggle("activedPlayer");
                    var content = this.nextElementSibling;
                    if (!content.classList.contains("content") && !content.classList.contains("commentscontent")) {
                        content = content.nextElementSibling;
                    }
                    if (this.classList.contains("collapsibleComments")) {
                        if (content.style.visibility != "hidden"){
                            content.style.visibility = "hidden";
                            content.style.maxHeight = "2500px";
                            let commentTitle = document.getElementById("collapsibleCommentTitle");
                            commentTitle.innerText = commentTitle.innerHTML.replace('Commentaires', 'Commentaires (cachés)');

                        } else {
                            content.style.visibility = "visible";
                            content.style.maxHeight = "initial"
                            let commentTitle = document.getElementById("collapsibleCommentTitle");
                            commentTitle.innerText = commentTitle.innerHTML.replace('Commentaires (cachés)', 'Commentaires');
                        }
                    }
                    else {
                        if (content.style.maxHeight != "0px"){
                            content.style.maxHeight = "0px";
                        } else {
                            content.style.maxHeight = "2500px";
                        }
                    }
                });

                if (GM_config.get('removednswarning')) {
                    if (coll[i].nextElementSibling?.innerText.includes("DNS")) {
                        coll[i].nextElementSibling.remove();
                    }
                }
            }

            if (collapsePlayerAnimation.styled) return;
            collapsePlayerAnimation.styled = true;

            addGlobalStyle(`
			.collapsible {
			  background-color: #777;
			  color: white;
			  cursor: pointer;
			  padding: 18px;
			  width: 100%;
			  border: none;
			  text-align: left;
			  outline: none;
			  font-size: 15px;
			}
			.collapsible:after {
			  content: "\\2212";
			  color: white;
			  font-weight: bold;
			  float: right;
			  margin-left: 5px;
			}
			.activedPlayer:after {
              content: '\\002B';
			}
            .commentscontent {
              padding: 0px !important;
              margin: 0px !important;
			  overflow: hidden;
			  transition: max-height 0.2s ease-out;
			}
			.content {
              padding: 0px !important;
              margin: 0px !important;
			  max-height: 2500px;
			  overflow: hidden;
			  transition: max-height 0.2s ease-out;
			}`);
        }

        // --- Bloc "Ma liste" d'ADKami : on agit comme un utilisateur pour que le site suive ---

        function setAdkNumber(id, value) {
            const input = document.getElementById(id);
            if (!input || Number(input.value) === value) return false;
            input.value = value;
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
            return true;
        }

        function clickRadio(selector) {
            const radio = document.querySelector(`#watchlist-block ${selector}`);
            if (!radio || radio.checked) return false;
            radio.click();
            return true;
        }

        function setAdkStatus(status) {
            return clickRadio(`label[class*="_${status}_"] input[type="radio"]`);
        }

        function setAdkNote(note) {
            return clickRadio(`input[type="radio"][value="${note}"]`);
        }

        function getCounterMax(input) {
            return parseInt(input.parentNode.querySelector("small")?.textContent.replace(/\D/g, "")) || null;
        }

        let saveTimer;
        function saveAdk() {
            clearTimeout(saveTimer);
            saveTimer = setTimeout(() => document.getElementById("watchlist")?.click(), 500);
        }

        // --- CODE ---

        // All pages

        // redirection adkami.com -> www.adkami.com uniquement (pas les sous-domaines)
        if (window.location.hostname === "adkami.com") {
            const { pathname, search, hash } = window.location;
            window.location.replace("https://www.adkami.com" + pathname + search + hash);
            return;
        }

        // Le site change de page sans recharger : on recharge pour repartir sur de bonnes bases
        const pageKey = () => window.location.pathname + "|" + (new URLSearchParams(window.location.search).get("p") || "");
        const initialPage = pageKey();
        const navigationTimer = setInterval(() => {
            if (pageKey() === initialPage) return;
            clearInterval(navigationTimer);
            try {
                // garde-fou contre une boucle si le site réécrit l'URL à chaque chargement
                const last = JSON.parse(sessionStorage.getItem("betteradk-reload") || "null");
                if (last && last.url === window.location.href && Date.now() - last.time < 10000) return;
                sessionStorage.setItem("betteradk-reload", JSON.stringify({ url: window.location.href, time: Date.now() }));
            } catch (_) {}
            window.location.reload();
        }, 200);

        var connected = document.getElementById("headerprofil") != null
        var malContent = null;

        let malPromise;
        function getAdkMal() {
            return malPromise ??= fetch(`https://${window.location.hostname}/api/main?objet=adk-mal-all`, {
                credentials: 'include',
            }).then(response => response.json());
        }

        function fetchPage(url) {
            return fetch(url, { credentials: 'include' })
                .then(response => response.text())
                .then(html => new DOMParser().parseFromString(html, "text/html"));
        }

        function createAniListIcon(malId) {
            const link = document.createElement("a");
            link.style.cursor = "pointer";
            link.dataset.malId = malId;

            const img = document.createElement("img");
            img.style.width = "40px";
            img.src = ANILIST_ICON;
            link.appendChild(img);

            link.addEventListener("click", e => {
                if (link.getAttribute("href")) return;
                e.preventDefault();
                e.stopPropagation();

                // onglet ouvert tout de suite pour éviter le bloqueur de popups
                const tab = window.open("", "_blank");

                GM_xmlhttpRequest({
                    method: "POST",
                    url: "https://graphql.anilist.co",
                    headers: { "Content-Type": "application/json" },
                    data: JSON.stringify({
                        query: "query ($id: Int) { Media(idMal: $id, type: ANIME) { siteUrl } }",
                        variables: { id: parseInt(link.dataset.malId, 10) }
                    }),
                    onload: res => {
                        let url;
                        try {
                            url = JSON.parse(res.responseText)?.data?.Media?.siteUrl;
                        } catch (_) {}
                        if (!url) {
                            tab?.close();
                            alert("Anime introuvable sur AniList.");
                            return;
                        }
                        link.href = url;
                        link.target = "_blank";
                        if (tab) tab.location.href = url;
                    },
                    onerror: () => {
                        tab?.close();
                        alert("Impossible de contacter AniList.");
                    }
                });
            });

            return link;
        }

        // Remove VF animes from lists
        const elems = document.getElementsByClassName("video-item-list");
        let to_remove = [];
        for (let i = 0; i < elems.length; i++) {
            if (elems.item(i).textContent.toLocaleLowerCase().includes(' vf')) {
                to_remove.push(elems.item(i));
            } else if (elems.item(i).textContent.toLocaleLowerCase().includes(' vostfr')) {
                let epVostfr = elems.item(i).getElementsByClassName("episode").item(0);
                if (epVostfr) {
                    epVostfr.innerText = epVostfr.innerText.replace(' vostfr', '')
                }
            } else if (GM_config.get('removevfepisode') && elems.item(i).textContent.toLocaleLowerCase().includes(' multi')) {
                let epMulti = elems.item(i).getElementsByClassName("episode").item(0);
                if (epMulti) {
                    epMulti.innerText = epMulti.innerText.replace(' multi', '')
                }
            }
        }

        if (GM_config.get('removevfepisode')) {
            to_remove.forEach(elem => {
                elem.remove();
            });
        }

        // Remove team name everywhere
        if (GM_config.get('removeteamnames')) {
            const elems_teams = document.getElementsByClassName("team");
            if (!window.location.href.toLowerCase().includes("/anime/")) {
                let to_remove_teams = [];
                for (let i = 0; i < elems_teams.length; i++) {
                    to_remove_teams.push(elems_teams.item(i));
                }
                to_remove_teams.forEach(elem => {
                    elem.remove();
                });
            }
        }

        // Add custom icons (mandatory to have configuration panel)
        // remplace le logo du site (image de fond de #logo) par celui de BetterADK
        addGlobalStyle(`#logo { background: url("${BETTER_ADK_LOGO}") center / contain no-repeat !important; }`);

        let beel = document.getElementById("beelzebub");
        if (beel) beel.style = "background-size: contain; background-repeat: no-repeat;";

        addGlobalStyle(`@media screen and (min-width: 800px) { #beelzebub { background-image: url(${ZENRAC_AVATAR}) !important; }}`);
        addGlobalStyle('@media screen and (min-width: 800px) { #beelzebub:after { content: "EZ EZ EZ EZ" !important; bottom: 7px; }}');
        addGlobalStyle('#video { margin-bottom: 10px; }');

        let zenrac = document.createElement("a");
        zenrac.target = "_blank"
        zenrac.href = "https://zenrac.github.io/"
        zenrac.addEventListener("click", openSettingPanel);

        // display version
        const copyright = document.getElementsByClassName("col-12 copy")[0];
        if (copyright) copyright.textContent += " - BetterADK v" + GM_info.script.version;
        if (beel) {
            beel.parentNode.insertBefore(zenrac, beel.nextSibling);
            zenrac.appendChild(beel);
        }

        document.title = document.title.replace('ADKami', 'BetterADK');


        if (GM_config.get('addprofiletomenu')) {
            var profileElement = document.getElementById("headerprofil");
            if (profileElement) {
                var profileContent = profileElement.getElementsByTagName("ul")[0];
                if (profileContent) {
                    var profileFirstChild = profileContent.getElementsByTagName("li")[0];
                    if (profileFirstChild) {
                        var newProfileElement = profileFirstChild.cloneNode(true);
                        var username = document.head.querySelector("[name~=pseudo_member][content]");
                        if (username) {
                            newProfileElement.firstChild.href = `https://${window.location.hostname}/profil/${username.content}`;
                            newProfileElement.firstChild.innerText = "Mon profile";
                            profileContent.insertBefore(newProfileElement, profileFirstChild)
                        }
                    }
                }
            }
        }

        // on main page
        if (elems.length > 0) {
            if (GM_config.get('quickadd')) {
                for (let i = 0; i < elems.length; i++) {
                    var spans = elems[i].getElementsByTagName("span");
                    for (let span of spans) {
                        if (span.textContent == "A voir") {
                            span.style.cursor = "pointer";
                            span.addEventListener('click', (event) => {
                                event.preventDefault();
                                let img = elems[i].getElementsByClassName("img");
                                if (img && img.length > 0) {
                                    let url = img[0].href;
                                    url += `?updatelist=true`;

                                    if (GM_config.get('syncadklist')) {
                                        window.open(url, '', 'width=1,height=1,top=10000,left=10000');
                                    }
                                    else {
                                        let frameUpdate = document.createElement("iframe");
                                        frameUpdate.src = url;
                                        frameUpdate.classList.add("updateFrame");
                                        elems[i].appendChild(frameUpdate);
                                        frameUpdate.style.display = "none";
                                    }

                                    span.style.display = "none";
                                    let viewed = elems[i].getElementsByClassName("look-now");
                                    if (viewed && viewed.length > 0) {
                                        viewed[0].classList.add("vue");
                                    }
                                }
                            });
                        }
                    }
                }
            }

            const allVideos = document.querySelectorAll('div.video-item-list');

            const elemsWithoutIcon = Array.from(allVideos).filter(div => !div.querySelector('.lecteur-icon'));

            for (let i = 0; i < elemsWithoutIcon.length; i++) {
                let after = elemsWithoutIcon[i].getElementsByClassName(connected ? "right list-edition" : "look")[0];
                let clickable = document.createElement("a");
                clickable.classList.add("lecteur-icon");
                clickable.classList.add("crunchyroll");

                clickable.style.width = "40px";
                clickable.style.height = "40px";
                clickable.style.background = "transparent";
                clickable.style.cursor = "default";

                elemsWithoutIcon[i].insertBefore(clickable, after.nextSibling);
            }

            // add mal icons
            if (["both", "main"].includes(GM_config.get('malicon'))) {
                getAdkMal()
                    .then(data => {
                    if (data.data === undefined) return;
                    malContent = data.data;
                    for (let i = 0; i < elems.length; i++) {
                        let after = elems[i].getElementsByClassName(connected ? "right list-edition" : "look")[0];
                        let title = elems[i].getElementsByClassName("title")[0];
                        let episode = elems[i].getElementsByClassName("episode")[0];
                        let clickableNyaa = document.createElement("a");
                        let ep = episode.innerText.toLowerCase().match(/episode (\d+)/);
                        let saison = episode.innerText.toLowerCase().match(/saison (\d+)/);
                        let id = after.dataset["info"].split(",")[0];
                        let malElement = data.data.filter(el => el["anime_id"] == id);
                        if (saison) {
                            let malElementSeason = malElement.filter(el => el["saison"] == saison[1]);
                            if (malElementSeason && malElementSeason.length > 0) {
                                malElement = malElementSeason;
                            }
                        }
                        malElement = malElement[0];
                        if (malElement !== undefined) {
                            let clickable = document.createElement("a");
                            clickable.target = "_blank"
                            clickable.href = "https://myanimelist.net/anime/" + malElement["mal_id"];
                            clickable.classList.add("lecteur-icon");
                            clickable.classList.add("crunchyroll");
                            let el = document.createElement("img");
                            clickable.appendChild(el);
                            el.style = "width: 40px";
                            el.src = MAL_ICON;
                            elems[i].insertBefore(clickable, after.nextSibling);
                        }
                    }
                })
                    .catch(console.error);
            }

            if (["both", "main"].includes(GM_config.get("aniicon"))) {
                getAdkMal()
                    .then(data => {
                    if (data.data === undefined) return;
                    malContent = data.data;
                    for (let i = 0; i < elems.length; i++) {
                        let after = elems[i].getElementsByClassName(
                            connected ? "right list-edition" : "look"
                        )[0];
                        let episode = elems[i].getElementsByClassName("episode")[0];
                        let saison = episode.innerText.toLowerCase().match(/saison (\d+)/);
                        let id = after.dataset["info"].split(",")[0];
                        let malElement = malContent.filter(el => el["anime_id"] == id);
                        if (saison) {
                            let malElementSeason = malElement.filter(el => el["saison"] == saison[1]);
                            if (malElementSeason && malElementSeason.length > 0) {
                                malElement = malElementSeason;
                            }
                        }
                        malElement = malElement[0];
                        if (!malElement?.mal_id) continue;

                        let clickable = createAniListIcon(malElement.mal_id);
                        clickable.classList.add("lecteur-icon", "crunchyroll");
                        elems[i].insertBefore(clickable, after.nextSibling);
                    }
                })
                    .catch(console.error);
            }

            if (["both", "main"].includes(GM_config.get('nyaaicon'))) {
                // add nyaa icons
                for (let i = 0; i < elems.length; i++) {
                    let after = elems[i].getElementsByClassName(connected ? "right list-edition" : "look")[0];
                    let episode = elems[i].getElementsByClassName("episode")[0];
                    let clickableNyaa = document.createElement("a");
                    let ep = episode.innerText.toLowerCase().match(/episode (\d+)/);
                    let oav = episode.innerText.toLowerCase().match(/oav (\d+)/);
                    let saison = episode.innerText.toLowerCase().match(/saison (\d+)/);
                    let title = createNyaaUrlFromTitle(elems[i].getElementsByClassName("title")[0].textContent)
                    if (ep) {
                        let epStr = parseInt(ep[1]).toString().padStart(2, '0');
                        let saisonStr = saison ? parseInt(saison[1]).toString().padStart(2, '0') : "01";
                        clickableNyaa.href = buildSearchUrlNyaa(title, epStr, saisonStr);
                    }
                    else if (oav) {
                        let epStr = parseInt(oav[1]).toString().padStart(2, '0');
                        let saisonStr = saison ? parseInt(saison[1]).toString().padStart(2, '0') : "01";
                        clickableNyaa.href = buildSearchUrlNyaa(title, epStr, saisonStr);
                    }
                    else {
                        clickableNyaa.href = buildSearchUrlNyaa(title, null, null, null);
                    }
                    clickableNyaa.target = "_blank"
                    let elNyaa = document.createElement("img");
                    clickableNyaa.appendChild(elNyaa);
                    clickableNyaa.classList.add("lecteur-icon");
                    clickableNyaa.classList.add("crunchyroll");
                    elNyaa.style = "width: 40px";
                    elNyaa.src = NYAA_ICON;
                    clickableNyaa.addEventListener('click', (event) => {
                        if (ep && saison) {
                            event.preventDefault();
                            var url = elems[i].getElementsByClassName("img")[0].href;
                            fetchPage(url).then(function(doc) {
                                var actived = doc.querySelector('.actived');
                                if (actived) {
                                    var newEp = calculateEpisodeNumberFromActived(actived);
                                    let newEpStr = newEp.toString().padStart(2, '0');
                                    let epStr = parseInt(ep[1]).toString().padStart(2, '0');
                                    let saisonStr = saison ? parseInt(saison[1]).toString().padStart(2, '0') : "01";
                                    clickableNyaa.href = buildSearchUrlNyaa(title, epStr, saisonStr, newEpStr);
                                }

                                window.open(clickableNyaa.href, '_blank');
                            });
                        }
                    });
                    elems[i].insertBefore(clickableNyaa, after.nextSibling);

                    // Magnet or Download icon
                    let nyaaShortcutMod = GM_config.get('nyaashortcut');
                    if (nyaaShortcutMod != "disable") {
                        let clickableNyaaMagnet = document.createElement("img");
                        clickableNyaaMagnet.addEventListener('click', (event) => {
                            event.preventDefault();

                            let urlNyaa = "";
                            if (ep) {
                                let epBeforeStr = parseInt(ep[1]).toString().padStart(2, '0');
                                let saisonStr = saison ? parseInt(saison[1]).toString().padStart(2, '0') : "01";
                                let epStr = ep[1].toString().padStart(2, '0');

                                if (saison) {
                                    let url = elems[i].getElementsByClassName("img")[0].href;
                                    fetchPage(url).then(function(doc) {
                                        let actived = doc.querySelector('.actived');
                                        if (actived) {
                                            let newEp = calculateEpisodeNumberFromActived(actived);
                                            let newEpStr = newEp.toString().padStart(2, '0');
                                            urlNyaa = buildSearchUrlNyaa(title, epStr, saisonStr, newEpStr, true);
                                        } else {
                                            urlNyaa = buildSearchUrlNyaa(title, epStr, saisonStr, epBeforeStr, true);
                                        }
                                        triggerMagnetDownloadFromNyaa(urlNyaa);
                                    });
                                    return;
                                } else {
                                    urlNyaa = buildSearchUrlNyaa(title, epStr, saisonStr, epBeforeStr, true);
                                }
                            } else if (oav) {
                                let saisonStr = saison ? parseInt(saison[1]).toString().padStart(2, '0') : "01";
                                let epStr = oav[1].padStart(2, '0');
                                urlNyaa = buildSearchUrlNyaa(title, epStr, saisonStr, null, true);
                            } else {
                                urlNyaa = buildSearchUrlNyaa(title, null, null, null, true);
                            }

                            triggerMagnetDownloadFromNyaa(urlNyaa);
                        });

                        clickableNyaaMagnet.classList.add("lecteur-icon");
                        clickableNyaaMagnet.style.marginRight = "5px";
                        clickableNyaaMagnet.style.opacity = ".6";
                        clickableNyaaMagnet.style.float = "right";
                        clickableNyaaMagnet.style.width = "40px";
                        clickableNyaaMagnet.style.cursor = "pointer";
                        clickableNyaaMagnet.src = nyaaShortcutMod == "download" ? DOWNLOAD_ICON : MAGNET_ICON;
                        elems[i].insertBefore(clickableNyaaMagnet, after.nextSibling);
                    }
                }
            }
        }

        // Any anime page
        if (window.location.href.toLowerCase().includes("/anime/")) {
            let res = window.location.href.match(/anime\/(\d+)/);

            if (res) {
                document.title = document.title.replace(' vostfr', '');

                try {
                    let lienNormal = document.getElementsByClassName("normal")
                    let titleLink = lienNormal.item(0).getElementsByTagName("li")
                    let titlevostfr = titleLink.item(titleLink.length - 1);
                    titlevostfr.getElementsByTagName("a").item(0).getElementsByTagName("span").item(0).textContent = titlevostfr.getElementsByTagName("a").item(0).getElementsByTagName("span").item(0).textContent.replace('vostfr', '');
                } catch {}
                try {
                    document.getElementById("find_episode").placeholder = document.getElementById("find_episode").placeholder.replace(' (77 vf)', '');
                } catch {}
                const header = document.querySelector(".title-header-video");
                if (header) header.innerText = header.innerText.replace(' vostfr', '')
                try {
                    document.getElementById("after-video").getElementsByTagName("span")[0].innerText = document.getElementById("after-video").getElementsByTagName("span")[0].innerText.replace(' vostfr', '');
                    document.getElementById("before-video").getElementsByTagName("span")[0].innerText = document.getElementById("before-video").getElementsByTagName("span")[0].innerText.replace(' vostfr', '');
                    document.getElementsByClassName("normal")[0].getElementsByTagName("li")[2].getElementsByTagName("a")[0].getElementsByTagName("span")[0].innerText = document.getElementsByClassName("normal")[0].getElementsByTagName("li")[2].getElementsByTagName("a")[0].getElementsByTagName("span")[0].innerText.replace(' vostfr', '');
                } catch {}

                // Add data to all episode
                let allEpisodes = document.querySelectorAll(".ul-episodes li");
                for (let episodeFromList of allEpisodes) {
                    if (episodeFromList.firstElementChild && episodeFromList.firstElementChild.innerText.includes("Episode")) {
                        let episodeNumber = episodeFromList.firstElementChild.innerText.toLowerCase().match(/episode (\d+)/);
                        episodeFromList.dataset.epnumber = parseInt(episodeNumber[1]);
                    };
                }

                // Masque les VF, OP, ED et PV. On masque au lieu de supprimer,
                // et on repasse si le site réaffiche la liste.
                function cleanEpisodeList() {
                    for (const li of document.querySelectorAll(".ul-episodes li:not(.saison)")) {
                        const link = li.querySelector("a");
                        if (!link) continue;

                        const text = link.textContent;
                        const hide = (GM_config.get('removevfepisode') && /\svf\b/i.test(text)) ||
                              (GM_config.get('removeopedpv') && /\b(PV|Ending|Opening)\s/.test(text));
                        if (hide && li.style.display !== "none") {
                            li.style.display = "none";
                        }
                        if (text.includes(' vostfr')) {
                            link.textContent = text.replace(' vostfr', '');
                        }
                    }
                }
                cleanEpisodeList();
                new MutationObserver(cleanEpisodeList).observe(document.body, { childList: true, subtree: true });

                let adk_id = res[1];
                let mal_id = 0;

                // Mavanime.co
                const headerText = document.querySelector(".title-header-video")?.innerText || "";
                if (!headerText) console.warn("BetterADK : titre de l'épisode introuvable, liens externes désactivés.");
                let nb = headerText.split('-').length - 1;
                let title = headerText.replace(',', ' ').replace('.', ' ').split(':')[0].split('-').slice(0, nb).join('-').trim().toLowerCase().split(' ').join('-');
                let originalTitle = headerText.replace(',', ' ').replace('.', ' ').split('-').slice(0, nb).join(' ').trim();
                originalTitle = createNyaaUrlFromTitle(originalTitle)

                let ep = headerText.split('-')[nb].toLowerCase().match(/episode (\d+)/);
                let oav = headerText.split('-')[nb].toLowerCase().match(/oav (\d+)/);
                let saison = headerText.split('-')[nb].match(/saison (\d+)/i);
                let film = headerText.split('-')[nb].match(/film (\d+)/i);

                title = title.replace(/[^a-zA-Z0-9!?&'":-_]/g, "-");
                title = title.replace(/[^a-zA-Z0-9-]/g, '');

                let activedElement = document.getElementsByClassName("actived")[0];
                let newEpElement = calculateEpisodeNumberFromActived(activedElement);
                let ici = document.getElementsByClassName("anime-information-icon")[0];

                var currentSeason = 1
                if (saison) {
                    currentSeason = saison[1];
                }

                var seasonsRestartEpisodeNumbering = checkIfSeasonsRestartEpisodeNumbering();

                const seasonNumber = document.querySelectorAll(".ul-episodes .saison").length;

                // Build MAV url
                let titleMav = title;
                if (saison) {
                    titleMav += "-" + saison[1];
                }
                if (newEpElement) {
                    titleMav += "-" + (parseInt(newEpElement) > 9 ? parseInt(newEpElement) : "0" + parseInt(newEpElement));
                }
                if (oav) {
                    titleMav += "-oav-" + parseInt(oav[1]);
                }
                if (film) {
                    titleMav += "-film-" + parseInt(film[1]);
                }
                titleMav += "-vostfr";
                let urlNormalMav = "https://www.mavanimes.co/" + titleMav;
                let urlMav = urlNormalMav + "/?adk=true";

                // Build FRAnime url
                let titleFra = title;
                if (oav) {
                    titleFra += `-oav?s=${currentSeason}&ep=` + parseInt(oav[1]);
                }
                else if (film) {
                    titleFra += `-film?s=${currentSeason}&ep=` + parseInt(film[1]);
                }
                else {
                    titleFra += "?s=" + currentSeason;
                    if (newEpElement) {
                        titleFra += "&ep=" + parseInt(newEpElement);
                    }
                }
                titleFra += "&lang=vo"
                let urlNormalFra = "https://franime.fr/anime/" + titleFra;
                let urlFra = urlNormalFra + "&adk=true";

                // Build Voiranime url
                let titleVoa = title;
                if (currentSeason > 1) {
                    titleVoa += `-${currentSeason}/${title}-${currentSeason}`;
                } else {
                    titleVoa += "/" + title;
                }
                if (oav) {
                    titleVoa += `-oav` + parseInt(oav[1]);
                }
                else if (film) {
                    titleVoa += `-film` + parseInt(film[1]);
                }
                else if (newEpElement) {
                    titleVoa += "-" + (parseInt(newEpElement) > 9 ? parseInt(newEpElement) : "0" + parseInt(newEpElement));
                }
                titleVoa += "-vostfr"
                let urlNormalVoa = "https://v5.voiranime.com/anime/" + titleVoa;
                let urlVoa = urlNormalVoa; // + "/?adk=true";

                // Add MAL Icon

                if (["both", "anime"].includes(GM_config.get('malicon')) || ["both", "anime"].includes(GM_config.get('aniicon')) || GM_config.get('calculateRealEpisodeNumber') || GM_config.get('syncadklist')) {
                    getAdkMal()
                        .then(data => {
                        if (data.data === undefined) return;
                        malContent = data.data;
                        // recalculate episode number
                        if (GM_config.get('calculateRealEpisodeNumber')) {
                            if (seasonNumber > 1) {
                                recalculateEpisodeNumbers("vostfr", adk_id);
                                recalculateEpisodeNumbers("vf", adk_id);
                            }
                        }
                        let malElement = data.data.filter(el => el["anime_id"] == adk_id);

                        if (saison) {
                            let malElementSeason = malElement.filter(el => el["saison"] == saison[1]);
                            if (malElementSeason && malElementSeason.length > 0) {
                                malElement = malElementSeason;
                            }
                        }
                        malElement = malElement[0];
                        if (!malElement?.mal_id) return;

                        if (["both", "anime"].includes(GM_config.get('aniicon'))) {
                            const aniIcon = createAniListIcon(malElement.mal_id);
                            aniIcon.id = "aniicon";
                            ici?.appendChild(aniIcon);
                        }

                        if (["both", "anime"].includes(GM_config.get('malicon'))) {
                            let clickable = document.createElement("a");
                            clickable.id = "malicon";
                            clickable.target = "_blank";
                            clickable.href = "https://myanimelist.net/anime/" + malElement["mal_id"];
                            let el = document.createElement("img");
                            clickable.appendChild(el);
                            el.style = "width: 40px";
                            el.src = MAL_ICON;
                            ici?.appendChild(clickable);
                        }
                    })
                        .catch(console.error);
                }

                // Add Nyaa Icon
                if (headerText && ["both", "anime"].includes(GM_config.get('nyaaicon'))) {
                    // Nyaa icon
                    let clickableNyaa = document.createElement("a");
                    if (ep) {
                        let epBeforeStr = parseInt(ep[1]).toString().padStart(2, '0');
                        let saisonStr = saison ? parseInt(saison[1]).toString().padStart(2, '0') : "01";
                        let epStr = newEpElement.toString().padStart(2, '0');
                        clickableNyaa.href = buildSearchUrlNyaa(originalTitle, epStr, saisonStr, epBeforeStr);
                    } else if (oav) {
                        let epBeforeStr = parseInt(oav[1]).toString().padStart(2, '0');
                        let saisonStr = saison ? parseInt(saison[1]).toString().padStart(2, '0') : "01";
                        let epStr = newEpElement.toString().padStart(2, '0');
                        clickableNyaa.href = buildSearchUrlNyaa(originalTitle, epStr, saisonStr);
                    }
                    else {
                        clickableNyaa.href = buildSearchUrlNyaa(originalTitle, null, null, null);
                    }
                    clickableNyaa.target = "_blank"
                    let elNyaa = document.createElement("img");
                    clickableNyaa.appendChild(elNyaa);
                    elNyaa.style = "width: 40px";
                    elNyaa.src = NYAA_ICON;
                    ici?.appendChild(clickableNyaa);

                    // Magnet or Download icon
                    let nyaaShortcutMod = GM_config.get('nyaashortcut');
                    if (nyaaShortcutMod != "disable") {
                        let clickableNyaaMagnet = document.createElement("img");
                        clickableNyaaMagnet.addEventListener('click', function() {
                            var alreadyIframe = clickableNyaaMagnet.getElementsByClassName("nyaaMagnet")[0];
                            var urlNyaa = "";
                            if (ep) {
                                let epBeforeStr = parseInt(ep[1]).toString().padStart(2, '0');
                                let saisonStr = saison ? parseInt(saison[1]).toString().padStart(2, '0') : "01";
                                let epStr = newEpElement.toString().padStart(2, '0');
                                urlNyaa = buildSearchUrlNyaa(originalTitle, epStr, saisonStr, epBeforeStr, true);
                            } else if (oav) {
                                let epBeforeStr = parseInt(oav[1]).toString().padStart(2, '0');
                                let saisonStr = saison ? parseInt(saison[1]).toString().padStart(2, '0') : "01";
                                let epStr = newEpElement.toString().padStart(2, '0');
                                urlNyaa = buildSearchUrlNyaa(originalTitle, epStr, saisonStr, epBeforeStr, true);
                            }
                            else {
                                urlNyaa = buildSearchUrlNyaa(originalTitle, null, null, null, true);
                            }
                            let frameMagnet = document.createElement("iframe");
                            triggerMagnetDownloadFromNyaa(urlNyaa)
                        });

                        clickableNyaaMagnet.style.width = "40px";
                        clickableNyaaMagnet.style.cursor = "pointer";
                        clickableNyaaMagnet.src = nyaaShortcutMod == "download" ? DOWNLOAD_ICON : MAGNET_ICON;
                        ici?.appendChild(clickableNyaaMagnet);
                    }
                }

                function AddPlayer(title, urlNormal, url, openAtStart) {
                    let iframeLink = document.createElement("iframe");
                    let main = document.createElement("p");
                    main.classList.add("h-t-v-a");
                    let link = document.createElement("a");
                    link.target = "_blank"
                    link.href = urlNormal;
                    link.innerText = " " + title;
                    let team = document.createElement("a");
                    team.target = "_blank"
                    team.href = urlNormal;
                    team.innerText = "[BetterADK]";
                    team.classList.add("team");
                    main.appendChild(team);
                    main.appendChild(link);
                    iframeLink.classList.add("lecteur-video");
                    iframeLink.classList.add("row");
                    iframeLink.classList.add("active");
                    iframeLink.classList.add("external-players-betteradk");
                    iframeLink.classList.add("content");
                    iframeLink.setAttribute("allowfullscreen", "true");
                    iframeLink.src = url;
                    iframeLink.style.width = "100%";
                    iframeLink.style.height = "500px";
                    iframeLink.style.border = "none";
                    iframeLink.style.display = "none";
                    iframeLink.addEventListener("load", function() {
                        setTimeout(function() {
                            iframeLink.style.display = "block"; // Ou une autre valeur d'affichage appropriée
                        }, 1000); // 1s
                    });

                    // if 4 players or less and licensed or no player
                    if (openAtStart && (document.getElementsByClassName("h-t-v-a").length < 5 && document.getElementsByClassName("licensier-text")[0] !== undefined) || document.getElementsByClassName("h-t-v-a").length < 1) {
                        iframeLink.style.maxHeight = "2500px";
                    } else {
                        iframeLink.style.maxHeight = "0px";
                        main.classList.add("activedPlayer");
                    }

                    let video = document.getElementById("video");
                    let playerparent = document.createElement("div");
                    playerparent.appendChild(main);
                    playerparent.appendChild(iframeLink);
                    video?.appendChild(playerparent);
                }

                function AddIcon(urlNormal, image) {
                    let clickable = document.createElement("a");
                    clickable.href = urlNormal;
                    clickable.target = "_blank"
                    let el = document.createElement("img");
                    clickable.appendChild(el);
                    el.style = "width: 40px";
                    el.src = image
                    ici?.appendChild(clickable);
                }

                // Add Mav Icon
                if (headerText && ['both', 'icon'].includes(GM_config.get('mavanime'))) {
                    AddIcon(urlNormalMav, MAV_ICON)
                }

                // Add MAV players
                if (headerText && ['both', 'player'].includes(GM_config.get('mavanime'))) {
                    AddPlayer("Mavanimes.co", urlNormalMav, urlMav, true)
                }

                // Add FRAnime Icon
                if (headerText && ['both', 'icon'].includes(GM_config.get('franime'))) {
                    AddIcon(urlNormalFra, FRA_ICON)
                }

                // Add FRAnime players
                if (headerText && ['both', 'player'].includes(GM_config.get('franime'))) {
                    AddPlayer("FRAnime.fr", urlNormalFra, urlFra, true)
                }

                // Add Voiranime Icon
                if (headerText && ['both', 'icon'].includes(GM_config.get('voiranime'))) {
                    AddIcon(urlNormalVoa, VOA_ICON)
                }

                // Add Voiranime players
                if (headerText && ['both', 'player'].includes(GM_config.get('voiranime'))) {
                    AddPlayer("Voiranime.com", urlNormalVoa, urlVoa, !['both', 'player'].includes(GM_config.get('mavanime')) && !['both', 'player'].includes(GM_config.get('franime')))
                }

                const isUpdateList = window.location.href.includes("updatelist=true");

                if (GM_config.get('syncadklist')) {
                    waitForElm('#malEpisodes').then(() => {
                        const segmentsCache = new Map();
                        let lastPushed = "";

                        // convertit la progression MAL vers la numérotation ADKami
                        function toAdkEpisode(malEpisode) {
                            if (mal_id == 0 || !malContent) return malEpisode;

                            let segments = segmentsCache.get(mal_id);
                            if (!segments) {
                                const bySeason = malContent
                                    .filter(a => Number(a.anime_id) == adk_id)
                                    .reduce((acc, curr) => {
                                        const season = Number(curr.saison);
                                        if (!acc[season] || Number(curr.total) > Number(acc[season].total)) {
                                            acc[season] = curr;
                                        }
                                        return acc;
                                    }, {});
                                segments = Object.values(bySeason).sort((a, b) => Number(a.mal_id) - Number(b.mal_id));
                                segmentsCache.set(mal_id, segments);
                            }

                            let offset = 0;
                            const current = segments.find(seg => seg.mal_id == mal_id);
                            if (current && Number(current.saison) != currentSeason) {
                                for (const segment of segments) {
                                    if (segment.mal_id == mal_id) break;
                                    offset += Number(segment.total);
                                }
                            }

                            const container = Array.from(document.querySelectorAll(".saison-container")).find(sc => {
                                const match = sc.querySelector(".saison")?.textContent.match(/\d+/);
                                return match && Number(match[0]) == currentSeason;
                            });
                            if (container) {
                                const epList = Array.from(container.querySelectorAll("li[data-epnumber]"))
                                    .filter(li => Number(li.dataset.epnumber) > 0 && !/\svf\b/i.test(li.textContent) && li.textContent.includes("Episode"));
                                const index = malEpisode + offset - 1;
                                if (index >= 0 && index < epList.length) {
                                    return Number(epList[index].dataset.epnumber);
                                }
                            }
                            return malEpisode + offset;
                        }

                        function sync() {
                            const episodes = document.getElementById("malEpisodes");
                            const status = document.getElementById("malStatus");
                            if (!episodes || !status || !malContent) return;
                            if (document.querySelector("#AddMal")) return;
                            if (document.activeElement === episodes || episodes.value === "") return;

                            const adkStatus = ADK_STATUS_BY_MAL[status.value];
                            if (!adkStatus) return;

                            // pas de retour en arrière sur une saison précédente
                            const seasonInput = document.getElementById("watchlist-saison");
                            if (seasonInput && Number(seasonInput.value) > currentSeason) return;

                            const rating = Number(document.getElementById("malUserRating")?.value) || 0;
                            const wanted = {
                                status: adkStatus,
                                episode: toAdkEpisode(Number(episodes.value)),
                                season: seasonInput ? Math.min(currentSeason, getCounterMax(seasonInput) || currentSeason) : null,
                                note: Math.round(rating > 10 ? rating / 10 : rating),
                            };

                            // on n'écrit que quand MAL change : aucune sauvegarde en boucle
                            const key = JSON.stringify(wanted);
                            if (key === lastPushed || !document.getElementById("watchlist")) return;
                            lastPushed = key;

                            // ni sur une "partie" précédente de la même saison
                            const total = parseInt(document.getElementById("malTotal")?.innerText);
                            const adkEpisode = Number(document.getElementById("watchlist-episode")?.value);
                            const previousPart = Number(episodes.value) === total && adkEpisode > total && seasonsRestartEpisodeNumbering;

                            let changed = false;
                            if (wanted.season !== null) changed = setAdkNumber("watchlist-saison", wanted.season) || changed;
                            changed = setAdkNumber("watchlist-episode", wanted.episode) || changed;
                            if (!previousPart) {
                                changed = setAdkStatus(wanted.status) || changed;
                                if (wanted.note > 0) changed = setAdkNote(wanted.note) || changed;
                            }
                            if (changed) saveAdk();
                        }

                        setTimeout(() => setInterval(sync, 1000), 1000);
                    });

                    function changeMalEpisode(delta) {
                        const episodes = document.getElementById("malEpisodes");
                        if (!episodes) return;
                        const total = parseInt(document.getElementById("malTotal")?.innerText) || Number.MAX_SAFE_INTEGER;
                        const value = Math.max(0, Math.min(total, Number(episodes.value) + delta));
                        if (value === Number(episodes.value)) return;
                        episodes.value = value;
                        episodes.dispatchEvent(new Event('change', { bubbles: true }));

                        const status = document.getElementById("malStatus");
                        if (status && value === total) {
                            status.value = 2;
                            status.dispatchEvent(new Event('change', { bubbles: true }));
                        }
                    }

                    // boutons +1 / -1 reliés à MAL-Sync
                    Promise.all([waitForElm('#malEpisodes'), waitForElm('#watchlist')]).then(([, save]) => {
                        for (const [label, delta] of [["-1 Episode", -1], ["+1 Episode", 1]]) {
                            const button = document.createElement("button");
                            button.type = "button";
                            button.className = save.className;
                            button.innerText = label;
                            button.style.marginBottom = "5px";
                            button.addEventListener('click', () => changeMalEpisode(delta));
                            save.parentNode.insertBefore(button, save);
                        }
                    });

                    // ajout rapide depuis l'accueil
                    if (isUpdateList) {
                        const url = new URL(window.location.href);
                        const alreadyReloaded = url.searchParams.has("alreadyReloaded");
                        const fallback = setTimeout(() => {
                            if (alreadyReloaded) return window.close();
                            url.searchParams.set("alreadyReloaded", "1");
                            window.location.replace(url.toString());
                        }, 10000);

                        waitForElm('#malEpisodes').then(() => {
                            const timer = setInterval(() => {
                                if (!(Number(document.getElementById("malEpisodes")?.value) > 0)) return;
                                clearInterval(timer);
                                clearTimeout(fallback);
                                changeMalEpisode(1);
                                // laisse le temps à la synchro et à la sauvegarde
                                setTimeout(() => window.close(), 5000);
                            }, 200);
                        });
                    }

                    // suit l'anime choisi par MAL-Sync
                    waitForElm('#malRating').then((elm) => {
                        setInterval(() => {
                            const resMal = elm.href?.includes("myanimelist") && elm.href.match(/anime\/(\d+)/);
                            if (!resMal) return;
                            mal_id = resMal[1];

                            const malicon = document.getElementById("malicon");
                            if (malicon && malicon.href !== elm.href) {
                                malicon.href = elm.href;
                            }

                            const aniicon = document.getElementById("aniicon");
                            if (aniicon && aniicon.dataset.malId !== mal_id) {
                                aniicon.dataset.malId = mal_id;
                                aniicon.removeAttribute("href");
                            }
                        }, 500);
                    });
                }

                // ajout rapide sans MAL-Sync
                else if (isUpdateList) {
                    waitForElm('#watchlist').then(() => setTimeout(() => {
                        const episode = document.getElementById("watchlist-episode");
                        if (episode && setAdkNumber("watchlist-episode", Number(episode.value) + 1)) {
                            saveAdk();
                        }
                    }, 1000));
                }

                // collapsible comments : on masque en CSS, sans déplacer les éléments du site
                function transformCommentsToCollapsible() {
                    addGlobalStyle('#comments.betteradk-hidden .comm { display: none !important; }');

                    let touched = false;

                    function setHidden(hidden) {
                        const comments = document.getElementById("comments");
                        const title = document.getElementById("collapsibleCommentTitle");
                        if (!comments || !title) return;
                        comments.classList.toggle("betteradk-hidden", hidden);
                        title.classList.toggle("activedPlayer", hidden);
                        title.textContent = hidden ? "Commentaires (cachés)" : "Commentaires";
                    }

                    waitForElm('#comments .title').then(title => {
                        title.id = "collapsibleCommentTitle";
                        title.classList.add("collapsible");
                        title.style.marginLeft = "0px";
                        // géré ici, pas par l'animation des lecteurs
                        title.dataset.bound = "1";
                        title.addEventListener('click', () => {
                            touched = true;
                            setHidden(!document.getElementById("comments").classList.contains("betteradk-hidden"));
                        });

                        const mode = GM_config.get('removecomments');
                        setHidden(mode === "always");
                        if (mode !== "current") return;

                        // le statut peut arriver après la page : on l'attend (10 s max)
                        let tries = 0;
                        const timer = setInterval(() => {
                            const status = document.getElementById("watchlist_look")?.value;
                            const loaded = status && status !== "listed";
                            if (loaded && !touched) setHidden(status === "watching");
                            if (loaded || touched || ++tries >= 50) clearInterval(timer);
                        }, 200);
                    });
                }

                transformCommentsToCollapsible();

                // collapsible players
                let elemsHeader = document.getElementsByClassName("h-t-v-a");
                for (let u = 0; u < elemsHeader.length; u++) {
                    elemsHeader[u].classList.add("collapsible");
                }
                let videoBlocks = document.getElementsByClassName("video-block");
                for (let u = 0; u < videoBlocks.length; u++) {
                    videoBlocks[u].classList.add("content");
                }
                let redirectionBlocks = document.getElementsByClassName("lecteur-redirection");
                for (let u = 0; u < redirectionBlocks.length; u++) {
                    redirectionBlocks[u].classList.add("content");
                }

                let iframes = document.getElementsByClassName("lecteur-video");
                for (let u = 0; u < iframes.length; u++) {
                    iframes[u].classList.add("content");
                }

                collapsePlayerAnimation();
            }
        }

        // Agenda page
        if (window.location.href.toLowerCase().includes("agenda")) {
            const agenda = document.getElementsByClassName("col-12 episode");
            let to_delete = [];
            for (let u = 0; u < agenda.length; u++) {
                if (agenda.item(u).textContent.toLocaleLowerCase().includes(' vf')) {
                    to_delete.push(agenda.item(u));
                } else if (GM_config.get('removevfagenda') && agenda.item(u).textContent.toLocaleLowerCase().includes(' multi')) {
                    let titleAgendaEp = agenda.item(u).getElementsByClassName("epis");
                    if (titleAgendaEp && titleAgendaEp.length > 0) {
                        titleAgendaEp[0].innerText = titleAgendaEp[0].innerText.replace(' multi', '')
                    }
                }
            }
            if (GM_config.get('removevfagenda')) {
                to_delete.forEach(elem => {
                    elem.remove();
                });
            }

            if (GM_config.get('alreadywatchedonagenda') != "disable") {
                fetch(`https://${window.location.hostname}/api/main?objet=anime-list`, { credentials: 'include' }).then(r => r.json()).then(function(text){
                    if (text && text["data"] && text["data"]["items"]) {
                        var currentAnimes = text["data"]["items"];
                        var currentWatchingAnimes = currentAnimes.filter(m => !["4", "2"].includes(m["genre"]))
                        var currentWatchingAnimesIds = currentWatchingAnimes.map(m => m["anime"]);

                        var checkbox = document.getElementById("agenda-filter-watch").getElementsByTagName("input")[0];
                        checkbox.parentNode.id = "agenda-filter-watch-new";
                        var newCheckbox = checkbox.cloneNode(true);
                        checkbox.parentNode.replaceChild(newCheckbox, checkbox);
                        checkbox = newCheckbox;

                        // already viewed
                        var pannelList = document.getElementById("pannel-list");
                        var legendeDiv = document.getElementsByClassName("legende")[0];
                        var alreadyViewed = checkbox.parentNode.cloneNode(true);
                        alreadyViewed.id = "agenda-filter-watch-one";
                        alreadyViewed.innerHTML = alreadyViewed.innerHTML.replace("En visionnage", "Déjà vu");
                        alreadyViewed.title = "Afficher les épisodes déjà visionnés";
                        alreadyViewed.style.backgroundColor = "#ff7c2b";
                        alreadyViewed.style.display = "inline-flex";
                        alreadyViewed.style.alignItems = "center";
                        legendeDiv.insertBefore(alreadyViewed, pannelList);
                        alreadyViewed = alreadyViewed.firstElementChild;

                        alreadyViewed.addEventListener('change', function() {
                            for (let u = 0; u < agenda.length; u++) {
                                agenda.item(u).style.display = "initial";
                            }
                            var event = new Event('change');
                            checkbox.dispatchEvent(event);
                        });

                        // episode one
                        var epOne = checkbox.parentNode.cloneNode(true);
                        epOne.id = "agenda-filter-watch-first";
                        epOne.innerHTML = epOne.innerHTML.replace("En visionnage", "Premier episode");
                        epOne.title = "Toujours afficher les premiers épisodes (même si filtre)";
                        checkbox.parentNode.parentNode.insertBefore(epOne, checkbox.parentNode);
                        epOne = epOne.firstElementChild;

                        epOne.addEventListener('change', function() {
                            for (let u = 0; u < agenda.length; u++) {
                                agenda.item(u).style.display = "initial";
                            }
                            var event = new Event('change');
                            checkbox.dispatchEvent(event);
                        });

                        epOne.checked = checkbox.checked = GM_config.get('alreadywatchedonagenda') == "yes";
                        alreadyViewed.checked = true;

                        // reverse button
                        var reverseButton = checkbox.parentNode.cloneNode(true);
                        reverseButton.id = "agenda-filter-reverse";
                        reverseButton.innerHTML = reverseButton.innerHTML.replace("En visionnage", "Inverser");
                        reverseButton.title = "Inverser les animés affichés";
                        checkbox.parentNode.parentNode.insertBefore(reverseButton, checkbox.parentNode);
                        reverseButton = reverseButton.firstElementChild;

                        reverseButton.addEventListener('change', function() {
                            var event = new Event('change');
                            checkbox.dispatchEvent(event);
                        });

                        var titleParentElement = document.getElementsByClassName("blocm");
                        if (titleParentElement.length > 0) {
                            var titleElements = titleParentElement[0].getElementsByTagName("h1")
                            if (titleElements.length > 0) {
                                var titleElement = titleElements[0];
                            }
                        }

                        var colones = document.getElementsByClassName("colone");

                        addGlobalStyle('.agenda a .episode.vu .date_hour::before { content: "" !important; }');

                        checkbox.addEventListener('change', function() {

                            // Reset all filters
                            for (let u = 0; u < agenda.length; u++) {
                                agenda.item(u).style.display = "initial";
                            }

                            if (this.checked) {
                                epOne.parentNode.style.display = "flex";
                                for (let u = 0; u < agenda.length; u++) {
                                    var animeId = agenda.item(u).dataset.info.split(',')[0];
                                    if (!currentWatchingAnimesIds.includes(animeId)) {
                                        if (epOne.checked && agenda.item(u).dataset.info.split(',')[1] == 1 && agenda.item(u).dataset.info.split(',')[3] == 1) {
                                            continue;
                                        }
                                        agenda.item(u).style.display = "none";
                                    }
                                    else {
                                        if (agenda.item(u).classList.contains("vu") && !alreadyViewed.checked) {
                                            agenda.item(u).style.display = "none";
                                        }
                                    }
                                }
                            } else {
                                epOne.parentNode.style.display = "none";
                                for (let u = 0; u < agenda.length; u++) {
                                    if (agenda.item(u).classList.contains("vu") && !alreadyViewed.checked) {
                                        agenda.item(u).style.display = "none";
                                    }
                                    else {
                                        agenda.item(u).style.display = "initial";
                                    }
                                }
                            }
                            if (reverseButton.checked) {
                                for (let u = 0; u < agenda.length; u++) {
                                    agenda.item(u).style.display = (agenda.item(u).style.display == "none") ? "initial" : "none";
                                }
                            }

                            if (GM_config.get('agendacounters')) {
                                if (titleElement) {
                                    var agendaArray = Array.from(agenda);
                                    titleElement.innerText = `Agenda - ${agendaArray.filter(m => m.style.display == "initial").length}/${agenda.length}`;
                                }

                                for (let u = 0; u < colones.length; u++) {
                                    var currentCol = colones.item(u);
                                    var titleCols = currentCol.getElementsByTagName("h3")
                                    if (titleCols.length > 0) {
                                        var titleCol = titleCols[0];
                                    }
                                    var allEpCol = currentCol.getElementsByClassName("episode");
                                    var allEpColArray = Array.from(allEpCol);
                                    if (titleCol.innerText.includes("-")) {
                                        titleCol.innerText = `${titleCol.innerText.split('-')[0]} - ${allEpColArray.filter(m => m.style.display == "initial").length}/${allEpColArray.length}`;
                                    }
                                    else {
                                        titleCol.innerText += ` - ${allEpColArray.filter(m => m.style.display == "initial").length}/${allEpColArray.length}`;
                                    }
                                }
                            }

                        });

                        var event = new Event('change');
                        checkbox.dispatchEvent(event);
                    }
                });
            }
        }
    }
})();
